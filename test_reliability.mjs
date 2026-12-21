import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './src/index.js';
import { appReviewRows, engineEnrichDomain, FeedUnavailable } from './src/engines_core.js';
import { auditEuSiteCompliance, validateEinvoiceXml } from './src/engines_compliance.js';
import { auditUcpAndAgenticCommerce } from './src/engines_ucp.js';
import { runEdgeCached, clearL1EdgeCache, isCacheablePayload } from './src/edge_cache.js';
import { extractEmailsSafe, stripTagBlockLinear } from './src/utils.js';
import { TOOL_STATE } from './src/tool_state.js';
import { runInNewContext } from 'node:vm';

const call = (path, body) => worker.fetch(new Request('https://api.eurocompliancestudio.com' + path,
  body ? { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body) } : {}), {}, {});
const mcp = async (name, args) => (await (await call('/mcp', {jsonrpc:'2.0', id:1, method:'tools/call',
  params:{name,arguments:args}})).json()).result;

test('warm value cache reuses computations safely without sharing object references or cross-request promises', async () => {
  clearL1EdgeCache();
  let count=0;
  const fill = () => runEdgeCached('one',20,async () => ({rows:[++count]}));
  const first=await fill();
  assert.equal(first.cacheStatus,'MISS');
  assert.equal(count,1);
  const batch=await Promise.all(Array.from({length:128},fill));
  assert.equal(count,1);
  assert.equal(batch.filter(r=>r.cacheStatus === 'L1_HIT').length,128);
  batch[0].data.rows.push(2);
  batch[1].data.rows.push(3);
  assert.deepEqual(batch[2].data.rows,[1]);
  assert.deepEqual((await fill()).data.rows,[1]);
});
test('a rejected or incomplete fill never poisons subsequent requests',async()=>{
  clearL1EdgeCache();
  let count=0;
  const fail=()=>runEdgeCached('retry',30,async()=>{count++; throw Error('offline');});
  const results=await Promise.allSettled([fail(),fail(),fail()]);
  assert.equal(count,3);
  assert(results.every(r=>r.status==='rejected'));
  for (const payload of [{partial:true},{site_compliance:{partial:true}},{error:'bad'}, {sources_checked:['sec_unavailable']}]) {
    assert(!isCacheablePayload(payload));
    assert.equal((await runEdgeCached('retry',30,async()=>payload)).cacheStatus,'MISS');
  }
  assert.equal((await runEdgeCached('retry',30,async()=>({ok:true}))).cacheStatus,'MISS');
});
test('L2 promotion honors original expiration even one millisecond before expiry',async t=>{
  clearL1EdgeCache();
  const old=Object.getOwnPropertyDescriptor(globalThis,'caches');
  let now=1e6, stored, count=0;
  t.mock.method(Date,'now',()=>now);
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{
    async put(_,res){stored=res;}, async match(){return stored?.clone();}
  }}});
  t.after(()=>{if(old) Object.defineProperty(globalThis,'caches',old); else delete globalThis.caches; clearL1EdgeCache();});
  const read=()=>runEdgeCached('ttl',90,async()=>({id:++count}));
  assert.equal((await read()).cacheStatus,'MISS');
  now+=89999;
  assert.equal((await read()).cacheStatus,'L2_HIT');
  now++;
  assert.equal((await read()).data.id,2);
});
test('DNS resolver failure is unknown, NXDOMAIN is absent, fallback handles split TXT',async t=>{
  const ok=text=>({ok:true,status:200,text});
  const render=()=>({page:ok('<html lang="en"><label for="x">X</label><input id="x"><script>"<input>"</script></html>'),
    files:[ok('User-agent: *'),ok('# Web\n\n> A short description.\n\n## Links\n- [Web](https://example.com)')],
    legal:{imprint:ok('Imprint'),privacy:ok('Privacy'),accessibility:ok('Accessibility')}});
  let mode='outage';
  t.mock.method(globalThis,'fetch', async url=>{
    if(String(url).includes('cloudflare-dns')) return Response.json({}, {status:503});
    if(mode==='outage') return Response.json({Status:0,Answer:[{}]});
    if(mode==='absent') return Response.json({Status:3});
    const data=String(url).includes('_dmarc') ? '"v=DMA" "RC1; p=none"' : '"v=spf1 -all"';
    return Response.json({Status:0,Answer:[{type:16,data}]});
  });
  const check=()=>auditEuSiteCompliance('https://example.com',render);
  const offline=await check();
  assert.equal(offline.source,'worker-render');
  assert.equal(offline.bfsg_accessibility.inputs_missing_label,0);
  assert.equal(offline.email_auth.has_dmarc,null);
  assert.equal(offline.email_auth.has_spf,null);
  assert(offline.partial);
  mode='absent';
  const absent=await check();
  assert.equal(absent.email_auth.has_dmarc,false);
  assert.equal(absent.compliance_score,offline.compliance_score-13);
  mode='ok';
  const complete=await check();
  assert.equal(complete.email_auth.has_dmarc,true);
  assert.equal(complete.email_auth.has_spf,true);
  assert.equal(complete.email_auth.resolvers.spf,'google');
  assert.equal(complete.compliance_score,offline.compliance_score);
});
test('Apple parses real Review entries in field-independent order with deduplication',()=>{
  const review={contents:'A "crash" after subscription', title:'Update', id:'a', rating:2, $kind:'Review'};
  const page=data=>'<script id="serialized-server-data">'+JSON.stringify(data)+'</script>';
  const rows=appReviewRows(page([{review},review,{...review,rating:6,id:'b'}]),'42','us');
  assert.equal(rows.length,1);
  assert.equal(rows[0].content,review.contents);
  assert.deepEqual(rows[0].signal_tags,['bug_crash','pricing_paywall']);
  for(const raw of ['<html>blocked</html>',page([]),page([{rating:null}])])
    assert.throws(()=>appReviewRows(raw,'42','us'),FeedUnavailable);
});
for(const [path,empty,nonempty] of [
  ['/v1/substack-posts', {posts:[]}, {posts:[{canonical_url:'https://example.com/p/example',title:'Example'}]}],
  ['/v1/podcast-leads',{results:[]},{results:[{collectionName:'Test'}]}],
  ['/v1/google-news','<rss><channel></channel></rss>','<rss><channel><item><title>T</title><link>https://example.com</link></item></channel></rss>']
]) test(path+' separates malformed, unavailable, empty and legitimate feeds',async t=>{
  let payload={}, status=200;
  t.mock.method(globalThis,'fetch',async()=>typeof payload==='string'?new Response(payload,{status}):Response.json(payload,{status}));
  for(const [value,code,want,n] of [[{},200,503],[{},403,503],[empty,200,200,0],[nonempty,200,200,1]]){
    payload=value; status=code;
    const result=await call(path);
    assert.equal(result.status,want);
    if(!n) assert.match(result.headers.get('cache-control'),/no-store/);
    if(want===200) assert.equal((await result.json()).count,n);
  }
});
test('mixed catalog responses preserve denied storefront and currency uncertainty',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    if(String(url).includes('bad.example.com')) return new Response('',{status:429});
    if(!String(url).includes('products.json')) return new Response('<html></html>');
    return Response.json({products:[{id:1,title:'Test',variants:[{price:'1.00',currency:'GBP'}]}]});
  });
  const denied=await call('/v1/shopify-catalog?store=bad.example.com');
  assert.equal(denied.status,503);
  assert.equal((await denied.json()).upstream_status,429);
  const response=await call('/v1/shopify-catalog?stores=good.example.com,bad.example.com&limit=1');
  assert.match(response.headers.get('cache-control'),/no-store/);
  const mixed=await response.json();
  assert.equal(mixed.partial,true);
  assert.equal(mixed.data[0].price_min_usd,null);
  assert.equal(mixed.data[0].price_min,1);
  assert.equal(mixed.data[1].http_status,429);
});
for (const format of ['xrechnung','factur-x']) test(format+' high-value last item, ambiguous XML and rejected quantity on REST and MCP',async()=>{
  const item={description:'Test',qty:1,unitPrice:1};
  const form={format,invoiceNumber:'QA-77',issueDate:'2026-12-01',sellerName:'Example',buyerName:'Test',buyerReference:'BR-1',
    vatRatePct:19,items:[...Array(50).fill(item),{...item,unitPrice:500}]};
  const res=await call('/v1/einvoice-generate',form);
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control'),/no-store/);
  const a=(await res.json()).data[0];
  const b=JSON.parse((await mcp('generate_einvoice_xml',form)).content[0].text).data[0];
  for(const draft of [a,b]){
    assert.equal(draft.totals.net,550);
    assert.equal(draft.line_count,51);
    assert.equal(draft.draft_checks_passed,true);
    assert.equal(draft.self_validated_en16931,null);
    const usd=validateEinvoiceXml(draft.xml.replaceAll('EUR','USD'));
    assert(usd.valid,JSON.stringify(usd.errors));
    assert(usd.invoice_review_csv.includes('USD'));
    assert(!usd.datev_extf_csv && !usd.epc_girocode_payload);
  }
  const tags=format==='xrechnung'?['cac:AccountingSupplierParty','cac:AccountingCustomerParty','cbc:InvoiceTypeCode','cac:LegalMonetaryTotal']:
    ['rsm:ExchangedDocument','ram:BuyerTradeParty','ram:SellerTradeParty','ram:TypeCode','ram:ID'];
  for(const tag of tags){
    const pos=tag==='ram:ID'?a.xml.indexOf('<rsm:ExchangedDocument>'):0;
    const ix=a.xml.indexOf('<'+tag+'>',pos);
    assert(ix>=0,tag);
    const bad=validateEinvoiceXml(a.xml.slice(0,ix)+'<'+tag+'>381</'+tag+'>'+a.xml.slice(ix));
    assert(!bad.valid && !bad.invoice_review_csv && !bad.epc_girocode_payload,tag);
  }
  const bad={...form,items:[{...item,qty:0}]};
  assert.equal((await call('/v1/einvoice-generate',bad)).status,400);
  assert.equal((await mcp('generate_einvoice_xml',bad)).isError,true);
});

test('customs inputs are never clamped, supplied rates are labeled, incomplete codes withhold estimates',async t=>{
  const url='/v1/import-duty-calc?hts=8471300100&';
  let calls=0;
  t.mock.method(globalThis,'fetch', async () => {
    calls++;return Response.json([{htsno:'8471.30.0100',general:'5%'}]);
  });
  for (const args of ['','value_usd=0','value_usd=-1','value_usd=abc','value_usd=0.001','value_usd=',
    ...['origin=','qty=0','qty=2.5','qty=','dest=CA','dest=GB','freight_usd=-1','base_rate_pct='].map(q=>'value_usd=100&'+q)]) {
    assert.equal((await call(url+args)).status,400,args);
  }
  for (const valueUsd of [false,[],0,null,'0',-1,{}]) {
    assert.equal((await mcp('calculate_import_duty',{hts:'8471300100',valueUsd})).isError,true);
  }
  for (const [dest,rate,due] of [['UK',10,12],['US',10,10],['US',0,0]]) {
    const r=await call(url+'value_usd=100&freight_usd=20&dest='+dest+'&base_rate_pct='+rate);
    const data=(await r.json()).data[0];
    assert.equal(data.rate_source,'user_supplied');
    assert.equal(data.breakdown_usd.base_duty_usd,due);
    assert.equal(data.breakdown_usd.total_landed_cost_usd,null);
    assert.equal(data.partial,true);
  }
  assert.equal(calls,0);
  const result=(await (await call(url+'value_usd=0.10')).json()).data[0];
  assert.equal(result.breakdown_usd.base_duty_usd,0.01);
  assert.equal(calls,1);
});
test('edge fetch does not retain redirects, partial responses or errors for a success TTL',async t=>{
  const {fetchText}=await import('./src/utils.js');
  const seen=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    seen.push(init.cf);
    return new Response('',{status:503});
  });
  for (const params of [{cfCacheTtl:180},{},{method:'POST',cfCacheTtl:180}]) {
    const r=await fetchText('https://example.org',params);
    assert.equal(r.status,503);
  }
  assert.deepEqual(seen,[{cacheEverything:true,cacheTtlByStatus:{'200':180,'201-599':-1}},undefined,undefined]);
});
test('CPSC uses a bounded UTC range, preserves search terms and selects recent notices first',async t=>{
  const instant = Date.parse('2027-01-01T00:00:01Z');
  t.mock.method(Date,'now',()=>instant);
  let url;
  t.mock.method(globalThis,'fetch',async u=>{
    url=new URL(u);
    return Response.json([
      {RecallID:11,Title:'Old',RecallDate:'2026-12-19'},
      {RecallID:12,Title:'New',RecallDate:'2026-12-31'},
      {RecallID:13,Title:'Future',RecallDate:'2027-01-02'},
    ]);
  });
  const r=await call('/v1/global-recalls?source=US&q=A%26B&limit=1');
  const doc=await r.json();
  assert.equal(r.status,200);
  assert.equal(url.searchParams.get('RecallDateEnd'),'2027-01-01');
  assert.equal(url.searchParams.get('RecallDateStart'),'2026-07-05');
  assert.equal(url.searchParams.get('RecallDescription'),'A&B');
  assert.deepEqual(doc.coverage,{checked:['US_CPSC'],unavailable:[]});
  assert.deepEqual(doc.data.map(row=>row.reference),['12']);
});
test('a CPSC provider error in a successful response cannot clear a recall screen',async t=>{
  t.mock.method(globalThis,'fetch',async u=>String(u).includes('saferproducts.gov')
    ? Response.json([{RecallID:0,Title:'Error retrieving Recalls'}])
    : String(u).includes('economie.gouv.fr') ? Response.json({results:[]}) : new Response('',{status:503}));
  const r=await call('/v1/global-recalls?source=US');
  assert.equal(r.status,503);
  const all=await call('/v1/global-recalls');
  const doc=await all.json();
  assert(doc.partial && doc.coverage.unavailable.includes('US_CPSC'));
  assert.match(all.headers.get('cache-control'),/no-store/);
});
test('accessibility draft preserves missing DNS coverage and does not claim a manual audit',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:503}));
  const r=await call('/v1/bfsg-statement?url=https://eurocompliancestudio.com&lang=en');
  const doc=await r.json();
  assert(doc.partial && doc.data[0].partial);
  assert.equal(doc.data[0].conformance_status,'not_assessed');
  assert.equal(doc.data[0].manual_review_required,true);
  assert.match(doc.data[0].statement_html,/Complete a manual review/);
  assert.match(r.headers.get('cache-control'),/no-store/);
});

test('public REST still works when both regional cache operations fail',async t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'caches');
  const fail=async()=>{throw Error('temporarily unavailable');};
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{match:fail,put:fail}}});
  t.after(()=>{if(old) Object.defineProperty(globalThis,'caches',old); else delete globalThis.caches;});
  t.mock.method(globalThis,'fetch',async()=>Response.json({posts:[{canonical_url:'https://example.com/fallback'}]}));
  const writes=[];
  const response=await worker.fetch(new Request('https://api.eurocompliancestudio.com/v1/substack-posts?pub=fallback.example.com'),{},
    {waitUntil:promise=>writes.push(promise)});
  assert.equal(response.status,200);
  assert.equal((await response.json()).count,1);
  assert.equal(writes.length,1);
  await Promise.all(writes);
});

test('MCP sample cache respects RPC identifiers, field order, character limits and private inputs', async t=>{
  clearL1EdgeCache();
  t.mock.method(globalThis,'fetch',async()=>{throw Error('Offline: use Worker-rendered Studio homepage');});
  const url='https://eurocompliancestudio.com';
  async function read(id,args) {
    const res=await call('/mcp',{jsonrpc:'2.0',id,method:'tools/call',params:{name:'safe_web_extract',arguments:args}});
    assert.match(res.headers.get('cache-control'),/no-store/);
    const body=await res.json();
    assert.equal(body.id,id);
    assert(!body.result.isError);
    return JSON.parse(body.result.content[0].text);
  }
  const first=await read(7,{url,max_chars:500});
  const repeat=await read('independent',{max_chars:500,url});
  assert.equal(first.cache_status,'MISS');
  assert.equal(repeat.cache_status,'L1_HIT');
  assert.deepEqual(first.data,repeat.data);
  const longer=await read(9,{url,max_chars:4000});
  assert.equal(longer.cache_status,'MISS');
  assert(longer.data[0].markdown.length>first.data[0].markdown.length);
  assert.equal((await mcp('safe_web_extract',{url,other:'ignored'})).isError,true);
  globalThis.fetch.mock.mockImplementation(async () => new Response('<!doctype html><title>Query</title><main><p>Public content for a page with query parameters.</p></main>',{headers:{'content-type':'text/html'}}));
  assert.equal((await read(10,{url:url+'?variant=private'})).cache_status,'BYPASS');
  const gate=await mcp('company_compliance_dd',{q:'mistral',vat_number:'DE123456789'});
  assert.equal(JSON.parse(gate.content[0].text).payment_required,true);
});
test('x402 discovery uses live XBRL names and both sides of the depth curve',async()=>{
  const body=await (await call('/.well-known/x402')).json();
  const examples=body.endpoints.map(e=>e.challenge_preview.extensions.bazaar.info.output.example);
  for(const e of examples.slice(0,2)){
    assert(Number.isFinite(e.fundamentals.revenue_latest_usd));
    assert(!Object.hasOwn(e.fundamentals,'revenue_usd'));
  }
  for(const side of ['yes','no']) for(const dir of ['buy_slippage','sell_slippage']) {
    const rows=examples[2].orderbooks[side][dir];
    assert.deepEqual(rows.map(r=>r.size_usd),[100,500,1000,5000,10000]);
    assert(rows.every(r=>r.full_fill && r.contracts>0));
  }
  assert.equal(examples[2].kalshi_cross_venue.executable_arbitrage_detected,false);
});

test('extractEmailsSafe and engineEnrichDomain are O(n) ReDoS-safe on 80k unbroken input', async t => {
  const evil = 'a'.repeat(80_000);
  const t0 = performance.now();
  const empty = extractEmailsSafe(evil);
  const ms1 = performance.now() - t0;
  assert.deepEqual(empty, []);
  assert.ok(ms1 < 50, `extractEmailsSafe ReDoS regression: ${ms1.toFixed(1)}ms`);

  assert.deepEqual(
    extractEmailsSafe('Contact ops@example.com or ignore logo@2x.png and sales@sub.example.org!'),
    ['ops@example.com', 'sales@sub.example.org'],
  );

  t.mock.method(globalThis, 'fetch', async () => new Response(`${evil} hello@example.com`, { headers: { 'content-type': 'text/html' } }));
  const t1 = performance.now();
  const [res] = await engineEnrichDomain({ domains: ['example.com'] });
  const ms2 = performance.now() - t1;
  assert.ok(ms2 < 50, `engineEnrichDomain ReDoS regression: ${ms2.toFixed(1)}ms`);
  assert.deepEqual(res.emails, ['hello@example.com']);
});

test('stripTagBlockLinear and auditEuSiteCompliance are O(n) ReDoS-safe on 6000 unclosed script tags', async t => {
  const evil = '<script>'.repeat(6000);
  const t0 = performance.now();
  stripTagBlockLinear(evil, ['script', 'style', 'template']);
  const ms1 = performance.now() - t0;
  assert.ok(ms1 < 50, `stripTagBlockLinear ReDoS regression: ${ms1.toFixed(1)}ms`);

  t.mock.method(globalThis, 'fetch', async (url) => {
    if (String(url).includes('dns')) return Response.json({ Status: 3 });
    if (String(url) === 'https://redos-site.example/') return new Response(evil, { headers: { 'content-type': 'text/html' } });
    return new Response('', { status: 404 });
  });
  const t1 = performance.now();
  const report = await auditEuSiteCompliance('https://redos-site.example/');
  const ms2 = performance.now() - t1;
  assert.ok(ms2 < 50, `auditEuSiteCompliance ReDoS regression: ${ms2.toFixed(1)}ms`);
  assert.equal(report.http_status, 200);
});

test('auxiliary redirects to private hosts trigger blocked_ssrf in both UCP and EU compliance audits', async t => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('agent-card.json') || u.endsWith('/impressum')) {
      return new Response('', { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data/' } });
    }
    if (u.includes('dns')) return Response.json({ Status: 3 });
    return new Response('<!doctype html><html lang="en"><main><h1>Ok</h1></main></html>', { headers: { 'content-type': 'text/html' } });
  });
  const ucp = await auditUcpAndAgenticCommerce('https://aux-ssrf-ucp.example');
  assert.equal(ucp.blocked_ssrf, true, 'a2aResp redirect to private host must trigger blocked_ssrf');
  const eu = await auditEuSiteCompliance('https://aux-ssrf-eu.example');
  assert.equal(eu.blocked_ssrf, true, 'impressum redirect to private host must trigger blocked_ssrf');
});

test('TOOL_STATE auto-wires .dropzone drop events to nested file input change handlers', () => {
  let changedFiles = null;
  const listeners = {};
  const classes = new Set();
  const fileInput = {
    multiple: true,
    files: null,
    dispatchEvent(ev) { if (ev.type === 'change') changedFiles = this.files; },
  };
  const dropzone = {
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
    querySelector: (sel) => (sel === 'input[type="file"]' ? fileInput : null),
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
  };
  const main = {
    querySelector: () => null,
    querySelectorAll: (sel) => (sel === '.dropzone' ? [dropzone] : []),
    addEventListener() {},
  };
  runInNewContext(TOOL_STATE, {
    document: { getElementById: () => main },
    Event: class { constructor(type) { this.type = type; } },
    DataTransfer: class {
      constructor() { this._f = []; this.items = { add: (f) => this._f.push(f) }; }
      get files() { return this._f; }
    },
    AbortController, setTimeout, clearTimeout,
  });
  for (const fn of listeners.dragover) fn({ preventDefault() {} });
  assert.equal(classes.has('drag'), true);
  for (const fn of listeners.drop) fn({ preventDefault() {}, dataTransfer: { files: [{ name: 'inv1.xml' }, { name: 'inv2.xml' }] } });
  assert.equal(classes.has('drag'), false);
  assert.deepEqual(changedFiles, [{ name: 'inv1.xml' }, { name: 'inv2.xml' }]);
});
