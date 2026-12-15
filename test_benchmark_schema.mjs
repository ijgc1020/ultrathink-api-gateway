import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOpenApi } from './src/openapi.js';

const path = '/v1/ucp-leaderboard';
const origin = 'https://api.eurocompliancestudio.com';
const spec = buildOpenApi(origin);
const schemas = spec.components.schemas;
const route = spec.paths[path].get;

test('the public benchmark documents snapshot counts, coverage and unknown observations', () => {
  assert.deepEqual(route.security, []);
  assert.equal(route.operationId,'getUcpBenchmarkLeaderboard');
  assert.match(route.description,/measured_at_utc/);
  const schema = route.responses[200].content['application/json'].schema;
  assert.equal(schema.$ref,'#/components/schemas/UcpBenchmark');
  const envelope = schemas.UcpBenchmark.properties;
  assert.equal(envelope.count.const,1);
  assert.equal(envelope.data.items.$ref,'#/components/schemas/UcpBenchmarkSnapshot');
  const snapshot = schemas.UcpBenchmarkSnapshot;
  assert.deepEqual([...snapshot.required].sort(),Object.keys(snapshot.properties).sort());
  assert.deepEqual(snapshot.properties.coverage.required,['ucp','llms_txt','robots','a2a']);
  assert.equal(snapshot.properties.measured_at_utc.format,'date-time');
  assert.equal(snapshot.properties.rows.items.$ref,'#/components/schemas/UcpBenchmarkRow');
  const row = schemas.UcpBenchmarkRow;
  assert.deepEqual([...row.required].sort(),Object.keys(row.properties).sort());
  for (const key of ['score','has_ucp','ucp_version','has_llms_txt','blocked_ai_bots','has_a2a']) {
    assert.ok(row.properties[key].type.includes('null'),key);
  }
});

test('the stored benchmark keeps unavailable probes separate from negative checks',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{ throw new Error('A snapshot must not run a live check'); });
  const {default:worker} = await import('./src/index.js');
  const res = await worker.fetch(new Request(origin+path),{GATEWAY_AUTH_MODE:'open',CACHE_TTL_SEC:0},{});
  assert.equal(res.status,200);
  const body = await res.json();
  assert.equal(body.count,1);
  assert.equal(body.data.length,1);
  const snap = body.data[0];
  const { rows, coverage, brands_audited:total } = snap;
  assert.equal(total,100);
  assert.equal(rows.length,total);
  assert.equal(new Set(rows.map(r=>r.domain)).size,total);
  assert.ok(Number.isFinite(Date.parse(snap.measured_at_utc)));
  const complete = rows.filter(r=>!r.partial);
  assert.equal(snap.complete_count,complete.length);
  assert.equal(snap.partial_count,total-complete.length);
  assert.equal(snap.partial,snap.partial_count>0);
  assert.equal(body.partial ?? false,snap.partial);
  const scores = complete.map(r=>r.score);
  assert.deepEqual(rows.slice(0,complete.length),complete);
  assert.deepEqual(scores,[...scores].sort((a,b)=>b-a));
  assert.ok(scores.every(n=>Number.isInteger(n)&&n>=0&&n<=100));
  assert.equal(snap.avg_score,Math.round(scores.reduce((a,b)=>a+b,0)*10/scores.length)/10);
  for (const row of rows) {
    assert.equal(row.partial,row.unavailable.length>0,row.domain);
    assert.equal(row.score===null,row.partial,row.domain);
    assert.equal(row.ucp_version===null,row.unavailable.includes('ucp'),row.domain);
  }
  for (const [label,signal,key,metric] of [
    ['ucp','has_ucp','ucp','ucp_adopted'],
    ['llms.txt','has_llms_txt','llms_txt','llms_txt'],
    ['robots.txt','blocked_ai_bots','robots','blocking_ai_bots'],
    ['a2a','has_a2a','a2a','a2a_agent_card'],
  ]) {
    for (const row of rows) {
      const value = row[signal];
      if (row.unavailable.includes(label)) assert.equal(value,null,signal);
      else assert.ok(key==='robots' ? Array.isArray(value) : typeof value==='boolean',signal);
    }
    assert.equal(coverage[key],rows.filter(r=>r[signal]!==null).length);
    const detected = rows.filter(r=>key==='robots' ? r[signal]?.length : r[signal]===true).length;
    assert.equal(snap[metric+'_count'],detected);
    assert.equal(snap[metric+'_pct'],Math.round(detected*1000/total)/10);
  }
  assert.equal(globalThis.fetch.mock.callCount(),0);
});
