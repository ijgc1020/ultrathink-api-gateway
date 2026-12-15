import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { buildOpenApi } from './src/openapi.js';
import { cachedDynamic } from './src/ssr_kit.js';

const origin = 'https://check.example.org';
const ctx = {waitUntil(task){ void task; }};

function fixture(t, match = async()=>undefined) {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'caches');
  const counts = {reads:0,writes:0,builds:0};
  const cache = {
    async match(req){ counts.reads++; return match(req); },
    async put(req,res){ counts.writes++; await res.arrayBuffer(); },
  };
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:cache}});
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,'caches',previous);
    else delete globalThis.caches;
  });
  t.mock.method(globalThis,'fetch',async()=>{
    counts.builds++;
    return Response.json({jobs:[{id:1,title:'Staff engineer',absolute_url:'https://example.org/jobs/1'}]});
  });
  return counts;
}
const api = (path,headers={},env={})=>worker.fetch(new Request(origin+path,{headers}),env,ctx);
const jobs = '/v1/ats-jobs?companies=greenhouse:';

test('128 identical requests share the regional read and work, with independent bodies and validators',async t=>{
  let release;
  const waiting=new Promise(done=>{release=done;});
  const counts=fixture(t,()=>waiting);
  const path=jobs+'parallel&keywords=Staff';
  const calls=Array.from({length:128},(_,i)=>api(path,i===1?{'if-none-match':'*'}:{}));
  release();
  const responses=await Promise.all(calls);
  assert.deepEqual(counts,{reads:1,writes:1,builds:1});
  assert.equal(responses[1].status,304);
  assert.equal(await responses[1].text(),'');
  responses[0].headers.set('x-changed','first');
  for (const [i,res] of responses.entries()) {
    if (i===1) continue;
    assert.equal(res.status,200);
    assert.equal(res.headers.get('x-edge-cache'),i?'COALESCED':'MISS');
    assert.equal(res.headers.has('x-changed'),i===0);
    assert.equal((await res.json()).data[0].title,'Staff engineer');
  }
  const hit=await api(path);
  assert.equal(hit.headers.get('x-edge-cache'),'MEM-HIT');
  assert.equal(hit.headers.has('x-changed'),false);
});

test('private API reads bypass both layers even with a public warm entry',async t=>{
  const counts=fixture(t);
  const path=jobs+'private';
  assert.equal((await api(path)).status,200);
  for(const headers of [{cookie:'fixture=1'},{authorization:'fixture'},{'x-api-key':'fixture'},
      {'x-zyla-secret':'fixture'},{'x-zyla-proxy-secret':'fixture'},{'cache-control':'no-store'}]){
    const res=await api(path,headers);
    assert.equal(res.headers.get('x-edge-cache'),'BYPASS');
    assert.match(res.headers.get('cache-control'),/no-store/);
  }
  assert.equal((await api(path,{}, {CACHE_TTL_SEC:0})).headers.get('x-edge-cache'),'BYPASS');
  assert.deepEqual(counts,{reads:1,writes:1,builds:8});
});

test('unknown fields, deep URLs and generated bundles never enter regional keys',async t=>{
  const counts=fixture(t);
  for (const path of ['/v1/ucp-leaderboard?code=marker','/v1/ucp-leaderboard?trial=marker',
    '/v1/seo-geo-audit?url=example.org&reference=marker','/v1/seo-geo-audit?url=https://example.org/page',
    '/v1/woo-ucp-pack?name=marker','/compare?a=https%3A%2F%2Fexample.org%2Fx%3Fid%3Dmarker&b=example.net']){
    const res=await api(path);
    assert.match(res.headers.get('cache-control')||'',/no-store/,path);
    assert.equal(counts.reads,0,path);
    assert.equal(counts.writes,0,path);
  }
});

test('private, invalid or unreadable regional responses fall through to fresh data',async t=>{
  const publicPolicy={'cache-control':'public, max-age=60'};
  const cases=[
    ()=>new Response('unavailable',{status:503,headers:publicPolicy}),
    ()=>new Response('partial',{status:206,headers:publicPolicy}),
    ()=>new Response('truncated',{headers:{...publicPolicy,'content-length':'10000'}}),
    ()=>new Response('private',{headers:{'cache-control':'private, no-store'}}),
    ()=>new Response('cookie',{headers:{...publicPolicy,'set-cookie':'fixture=1'}}),
    ()=>{throw Error('cache offline');},
    ()=>new Response(new ReadableStream({start(c){c.error(Error('unreadable'));}}),{headers:publicPolicy}),
  ];
  const counts=fixture(t,()=>cases[counts.reads-1]());
  for (const i of cases.keys()){
    const res=await api(jobs+'edge'+i);
    assert.equal(res.status,200);
    assert.equal(res.headers.has('set-cookie'),false);
    assert.equal((await res.json()).data[0].title,'Staff engineer');
  }
  assert.equal(counts.builds,cases.length);
});

test('a failed public computation releases all waiters and the next call can recover',async t=>{
  const counts=fixture(t);
  for (const fails of ['error','response']) {
    const key=origin+'/test/'+fails;
    let calls=0;
    const get=()=>cachedDynamic(new Request(key),key,60,0,async()=>{
      if (++calls>1) return {body:'recovered'};
      if (fails==='error') throw Error('offline');
      return {noCache:true,response:Response.json({error:'offline'},{status:503})};
    },ctx,false,true);
    const all=await Promise.allSettled(Array.from({length:16},get));
    assert.equal(calls,1);
    for(const item of all) {
      if(fails==='error') assert.equal(item.reason.message,'offline');
      else {
        assert.equal(item.value.status,503);
        assert.match(item.value.headers.get('cache-control'),/no-store/);
        assert.equal((await item.value.json()).error,'offline');
      }
    }
    assert.equal(await (await get()).text(),'recovered');
    assert.equal(calls,2);
  }
  assert.equal(counts.writes,2);
});

test('generated registry clients must not infer a VAT issuer from a search default',()=>{
  const {paths}=buildOpenApi(origin);
  for (const path of ['/v1/eu-kyb-registry','/v1/x402/company-compliance-dd']) {
    const op=paths[path].get;
    assert.equal(op.parameters.find(p=>p.name==='country').schema.default,undefined);
    assert.match(op.description,/issuer-prefixed/);
  }
});

test('REST and MCP publish the same numeric boundaries for estimates',async()=>{
  const op=buildOpenApi(origin).paths['/v1/import-duty-calc'].get;
  const specs=Object.fromEntries(op.parameters.map(p=>[p.name,p.schema]));
  const res=await worker.fetch(new Request(origin+'/mcp',{method:'POST',body:JSON.stringify({
    jsonrpc:'2.0',id:5,method:'tools/list',
  })}),{},ctx);
  const {properties}=(await res.json()).result.tools.find(t=>t.name==='calculate_import_duty').inputSchema;
  for (const [rest,mcp] of Object.entries({value_usd:'valueUsd',freight_usd:'freightUsd',base_rate_pct:'baseRatePct',qty:'qty'})) {
    assert.deepEqual(specs[rest],properties[mcp]);
  }
  assert.equal(specs.value_usd.exclusiveMaximum,1e12);
  assert.equal(specs.freight_usd.multipleOf,0.01);
  assert.equal(specs.qty.maximum,1000000);
  assert.equal(specs.base_rate_pct.multipleOf,0.000001);
});
