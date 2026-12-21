import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { buildOpenApi } from './src/openapi.js';
import { cachedDynamic, hasStaticMemoKey } from './src/ssr_kit.js';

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

test('warm public API cache serves 128 subsequent requests from isolate memory with independent bodies and validators',async t=>{
  const counts=fixture(t);
  const path=jobs+'parallel&keywords=Staff';
  const warm=await api(path);
  assert.equal(warm.status,200);
  assert.equal(warm.headers.get('x-edge-cache'),'MISS');
  assert.deepEqual(counts,{reads:1,writes:1,builds:1});
  const calls=Array.from({length:128},(_,i)=>api(path,i===1?{'if-none-match':'*'}:{}));
  const responses=await Promise.all(calls);
  assert.deepEqual(counts,{reads:1,writes:1,builds:1});
  assert.equal(responses[1].status,304);
  assert.equal(await responses[1].text(),'');
  responses[0].headers.set('x-changed','first');
  for (const [i,res] of responses.entries()) {
    if (i===1) continue;
    assert.equal(res.status,200);
    assert.equal(res.headers.get('x-edge-cache'),'MEM-HIT');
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

test('a failed public computation is never cached and the next call recovers cleanly',async t=>{
  const counts=fixture(t);
  for (const fails of ['error','response']) {
    const key=origin+'/test/'+fails;
    let calls=0;
    const get=()=>cachedDynamic(new Request(key),key,60,0,async()=>{
      if (++calls>1) return {body:'recovered'};
      if (fails==='error') throw Error('offline');
      return {noCache:true,response:Response.json({error:'offline'},{status:503})};
    },ctx,false,true);
    const [first]=await Promise.allSettled([get()]);
    assert.equal(calls,1);
    if(fails==='error') assert.equal(first.reason.message,'offline');
    else {
      assert.equal(first.value.status,503);
      assert.match(first.value.headers.get('cache-control'),/no-store/);
      assert.equal((await first.value.json()).error,'offline');
    }
    assert.equal(await (await get()).text(),'recovered');
    assert.equal(calls,2);
    const warm=await Promise.all(Array.from({length:16},get));
    assert.equal(calls,2);
    for (const r of warm) assert.equal(await r.text(),'recovered');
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

test('STATIC_MEMO is immune to /og/*.svg eviction DoS and deduplicates x402 catalog keys', async () => {
  const site = 'https://eurocompliancestudio.com';
  await worker.fetch(new Request(site + '/', { headers: { accept: 'text/html' } }), {}, ctx);
  await worker.fetch(new Request(site + '/openapi.json'), {}, ctx);
  await worker.fetch(new Request(site + '/actors'), {}, ctx);
  assert.equal(hasStaticMemoKey(`home:${site}`), true);
  assert.equal(hasStaticMemoKey(`oa:${site}`), true);
  assert.equal(hasStaticMemoKey(`actors-html:${site}`), true);

  for (let i = 0; i < 380; i++) {
    const r = await worker.fetch(new Request(`${site}/og/random-slug-${i}.svg`), {}, ctx);
    assert.equal(r.status, 200);
  }
  for (let i = 0; i < 80; i++) {
    assert.equal((await worker.fetch(new Request(`${site}/og/audit-rand${i}.example.svg`), {}, ctx)).status, 200);
    assert.equal((await worker.fetch(new Request(`${site}/og/vs.svg?a=r${i}.example&b=s${i}.example`), {}, ctx)).status, 200);
  }
  assert.equal(hasStaticMemoKey(`home:${site}`), true, '/ must survive 380+ random /og/*.svg requests');
  assert.equal(hasStaticMemoKey(`oa:${site}`), true, '/openapi.json must survive 380+ random /og/*.svg requests');
  assert.equal(hasStaticMemoKey(`actors-html:${site}`), true, '/actors must survive 380+ random /og/*.svg requests');
  assert.equal(hasStaticMemoKey('og:default'), true);

  // Deduplicated x402 catalog key across /v1/x402/catalog and /.well-known/x402
  const cat1 = await worker.fetch(new Request('https://api.eurocompliancestudio.com/v1/x402/catalog'), {}, ctx);
  const cat2 = await worker.fetch(new Request('https://api.eurocompliancestudio.com/.well-known/x402'), {}, ctx);
  assert.equal(cat1.headers.get('etag'), cat2.headers.get('etag'));
});

test('cachedDynamic sends null body on HEAD, promotes EDGE-HIT to L1, allows blank X-API-Key, caches Markdown, and canonicalizes apex routes', async t => {
  const store = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  let reads = 0;
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      default: {
        async match(req) { reads++; const hit = store.get(req.url); return hit ? hit.clone() : undefined; },
        async put(req, res) { store.set(req.url, res.clone()); },
      },
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'caches', previous);
    else delete globalThis.caches;
  });

  // 1. EDGE-HIT promotes into EDGE_MEMO -> next request is MEM-HIT with 0 extra cache reads
  const edgeKey = `${origin}/promote-test`;
  store.set(edgeKey, new Response('{"ok":true}', {
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60', etag: 'W/"edge1"' },
  }));
  const rEdge = await cachedDynamic(new Request(edgeKey), edgeKey, 60, 0, async () => { throw Error('should not build'); }, ctx, false, true);
  assert.equal(rEdge.headers.get('x-edge-cache'), 'EDGE-HIT');
  assert.equal(reads, 1);
  const rMem = await cachedDynamic(new Request(edgeKey), edgeKey, 60, 0, async () => { throw Error('should not build'); }, ctx, false, true);
  assert.equal(rMem.headers.get('x-edge-cache'), 'MEM-HIT');
  assert.equal(reads, 1);

  // 2. HEAD on cachedDynamic returns null body on warm hit, fresh miss, and noCache response
  const rHeadWarm = await cachedDynamic(new Request(edgeKey, { method: 'HEAD' }), edgeKey, 60, 0, async () => ({ body: 'x' }), ctx, false, true);
  assert.equal(rHeadWarm.status, 200);
  assert.equal(rHeadWarm.body, null);
  const rHeadMiss = await cachedDynamic(new Request(`${origin}/head-miss`, { method: 'HEAD' }), `${origin}/head-miss`, 60, 0, async () => ({ body: 'hello' }), ctx, false, true);
  assert.equal(rHeadMiss.status, 200);
  assert.equal(rHeadMiss.body, null);
  const rHeadNoCache = await cachedDynamic(new Request(`${origin}/head-nc`, { method: 'HEAD' }), `${origin}/head-nc`, 0, 0, async () => ({ noCache: true, response: new Response('secret', { status: 400 }) }), ctx, true, false);
  assert.equal(rHeadNoCache.status, 400);
  assert.equal(rHeadNoCache.body, null);

  // 3. Blank X-API-Key header does NOT disable public edge caching
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('dns')) {
      const rec = u.includes('_dmarc') ? '"v=DMARC1; p=none"' : '"v=spf1 -all"';
      return Response.json({ Status: 0, Answer: [{ type: 16, data: rec }] });
    }
    return Response.json({ jobs: [{ id: 1, title: 'Engineer', absolute_url: 'https://example.org/j/1' }] });
  });
  const blankPath = jobs + 'blank-key-check';
  const b1 = await api(blankPath, { 'x-api-key': '   ' });
  assert.equal(b1.headers.get('x-edge-cache'), 'MISS');
  assert.match(b1.headers.get('cache-control'), /public/);
  const b2 = await api(blankPath, { 'x-api-key': '' });
  assert.equal(b2.headers.get('x-edge-cache'), 'MEM-HIT');

  // 4. Markdown on /audit/eurocompliancestudio.com caches cleanly with Vary: Accept
  const audMd = await worker.fetch(new Request('https://api.eurocompliancestudio.com/audit/eurocompliancestudio.com', { headers: { accept: 'text/markdown' } }), { GATEWAY_AUTH_MODE: 'open' }, ctx);
  assert.equal(audMd.status, 200);
  assert.match(audMd.headers.get('content-type') || '', /text\/markdown/);
  assert.match(audMd.headers.get('vary') || '', /Accept/i);
  assert.match(audMd.headers.get('cache-control') || '', /public/);
  const audMdText = await audMd.text();
  assert.ok(audMdText.includes('https://eurocompliancestudio.com/audit/eurocompliancestudio.com'), 'API host /audit must canonicalize to apex');

  // 5. /feed.xml on api host canonicalizes to apex & /favicon.ico 301s to /favicon.svg
  const feedXml = await (await worker.fetch(new Request('https://api.eurocompliancestudio.com/feed.xml'), {}, ctx)).text();
  assert.ok(feedXml.includes('<link href="https://eurocompliancestudio.com/feed.xml" rel="self"/>'));
  const favIco = await worker.fetch(new Request('https://eurocompliancestudio.com/favicon.ico'), {}, ctx);
  assert.equal(favIco.status, 301);
  assert.equal(favIco.headers.get('location'), '/favicon.svg');
});
