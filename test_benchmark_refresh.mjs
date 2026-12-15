import {test} from 'node:test';
import assert from 'node:assert/strict';
import bundled from './data/ucp.json' with {type:'json'};
import {clearL1EdgeCache} from './src/edge_cache.js';
import {checkBenchmark, refreshBenchmark, UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS, BENCHMARK_BY_DOMAIN} from './src/ucp_top100_data.js';

const date=Date.parse(bundled.meta.measured_at_utc);
const day=86400000;
const copy=()=>structuredClone(bundled);

test('all scores and the denominator come from complete observations',()=>{
  const verified=checkBenchmark(bundled,date);
  assert.deepEqual(verified,bundled);
  assert.equal(verified.rows.length,100);
  assert.equal(verified.meta.partial_count,5);
  assert.equal(verified.meta.complete_count,95);
  assert.equal(verified.meta.avg_score,53);
  assert.equal(verified.rows.slice(0,95).reduce((n,r)=>n+r.score,0),5039);
  for (const row of verified.rows.slice(95)){
    assert.equal(row.partial,true);
    assert.equal(row.unavailable.length,4);
    for (const k of ['score','has_ucp','has_llms_txt','has_a2a','ucp_version','blocked_ai_bots']) assert.equal(row[k],null);
  }
  assert.equal(verified.meta.ucp_adopted_count,19);
  assert.equal(verified.meta.llms_txt_count,51);
  assert.equal(verified.meta.a2a_agent_card_count,2);
  assert.equal(verified.meta.blocking_ai_bots_count,6);
});

const invalidate={
  missing:x=>x.rows.pop(), duplicate:x=>x.rows[4]=x.rows[3],
  altered:x=>x.rows[3].brand='untrusted', url:x=>x.rows[4].domain='example.org',
  override:x=>x.rows[0].ucp_version='<link>', badtype:x=>x.rows[1].has_ucp=1,
  fabricated:x=>x.rows.at(-1).score=35, unknown:x=>x.rows.at(-1).has_ucp=false,
  flags:x=>x.rows[2].partial=true, future:x=>x.meta.measured_at_utc='2999-01-01T00:00:00Z',
  date:x=>x.meta.measured_at_utc='2026-02-30T00:00:00Z', signal:x=>x.rows.at(-1).unavailable[3]='other',
  robot:x=>x.rows.at(-2).blocked_ai_bots=[], duplicateBot:x=>x.rows[94].blocked_ai_bots.push('gptbot'),
  mean:x=>x.meta.avg_score=52.1, denom:x=>x.meta.coverage.ucp=100, count:x=>x.meta.ucp_adopted_count++,
  score:x=>x.rows[2].score++, inconsistent:x=>x.meta.partial=false,
  insufficient:x=>{for(let i=0;i<21;i++) Object.assign(x.rows[i],{partial:true,score:null,unavailable:['ucp'],has_ucp:null,ucp_version:null});},
};
for(const [name,change] of Object.entries(invalidate)) test('reject bad benchmark · '+name,()=>{
  const draft=copy();change(draft);assert.throws(()=>checkBenchmark(draft,date));
});

test('refresh uses a fixed public URL and only adopts a newer, complete file with supported coverage',async t=>{
  clearL1EdgeCache();
  const ctx={waitUntil(){}};
  const calls=[];
  const draft=copy();
  draft.meta.measured_at_utc=new Date(date+7*day).toISOString().replace('.000Z','Z');
  // A different observation for an unchanged roster. A2A does not affect score.
  const idx=draft.rows.findIndex(r=>r.has_a2a===false);
  draft.rows[idx].has_a2a=true;
  draft.meta.a2a_agent_card_count++;
  draft.meta.a2a_agent_card_pct++;
  const broken=structuredClone(draft);
  broken.meta.avg_score=0;
  let make=()=>Response.json(broken);
  t.mock.method(globalThis,'fetch',async(url,init)=>{calls.push({url,init});return make();});
  await refreshBenchmark(ctx,date+5*day);
  await refreshBenchmark({},date+7*day);
  assert.equal(calls.length,0);
  let now=date+7*day;
  for(const reply of [()=>Response.json(broken),()=>new Response('slow',{status:429}),()=>new Response('bad',{status:206}),
    ()=>new Response('moved',{status:302}),()=>new Response('a'.repeat(96001)),()=>new Response('{"rows":')]){
    make=reply;
    const prior=calls.length;
    await Promise.all(Array.from({length:12},()=>refreshBenchmark(ctx,now)));
    await refreshBenchmark(ctx,now+5000);
    assert.equal(calls.length,prior+1);
    assert.equal(UCP_BENCHMARK_META.measured_at_utc,bundled.meta.measured_at_utc);
    now+=610000;
  }
  make=()=>Response.json(draft);
  await Promise.all(Array.from({length:12},()=>refreshBenchmark(ctx,now)));
  assert.equal(calls.length,7);
  assert.equal(UCP_BENCHMARK_META.measured_at_utc,draft.meta.measured_at_utc);
  assert.equal(UCP_BENCHMARK_META.a2a_agent_card_count,3);
  assert.equal(BENCHMARK_BY_DOMAIN.get(draft.rows[idx].domain).has_a2a,true);
  assert.deepEqual(UCP_BENCHMARK_ROWS,draft.rows);
  await refreshBenchmark(ctx,now+3599000);
  assert.equal(calls.length,7);
  clearL1EdgeCache();
  make=()=>Response.json(bundled);
  await refreshBenchmark(ctx,now+3600001);
  assert.equal(calls.length,8);
  assert.equal(UCP_BENCHMARK_META.measured_at_utc,draft.meta.measured_at_utc);
  for(const {url,init} of calls) {
    assert.equal(url,'https://raw.githubusercontent.com/ijgc1020/ultrathink-labs-hub/main/data/ucp_geo_benchmark_top100.json');
    assert.equal(init.redirect,'manual');
    assert.deepEqual(Object.keys(init.headers),['user-agent']);
  }
});
