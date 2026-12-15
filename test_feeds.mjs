import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {clearL1EdgeCache} from './src/edge_cache.js';

const api = 'https://api.eurocompliancestudio.com';
const env = {GATEWAY_AUTH_MODE:'open',CACHE_TTL_SEC:'180'};
const newsletter = 'https://newsletter.example.com';
const path = '/v1/substack-posts?pub='+encodeURIComponent(newsletter)+'&limit=1';
const fetchLocal = (url, init={}, options=env) => worker.fetch(new Request(api+url,init),options,{});
const post = {canonical_url:newsletter+'/p/sample',title:'Sample'};
async function tool(name,args,id=1) {
  const res=await fetchLocal('/mcp',{method:'POST',body:JSON.stringify({id,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})});
  const doc=await res.json();
  assert.equal(doc.id,id);
  assert.ok(!doc.result.isError);
  return JSON.parse(doc.result.content[0].text);
}
beforeEach(clearL1EdgeCache);

test('coalesces only identical public feed reads across REST and MCP',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json([post]));
  const requests=Array.from({length:64},(_,i)=>i%2===0 ? fetchLocal(path).then(r=>r.json()) :
    tool('substack_archive',{publications:newsletter,limit:1},i));
  const results=await Promise.all(requests);
  assert.equal(fetch.mock.callCount(),1);
  assert.equal(results.filter(r=>r.feed.cache_status==='MISS').length,1);
  assert.equal(new Set(results.map(r=>r.feed.fetched_at)).size,1);
  assert.ok(results.every(r=>r.count===1 && r.data[0].title==='Sample'));
  await tool('substack_archive',{publications:newsletter,limit:2});
  await tool('substack_archive',{publications:'https://another.example.com',limit:1});
  assert.equal(fetch.mock.callCount(),3);
});
test('no cached feed after a rejection or a genuinely empty archive',async t=>{
  let round=0;
  const fetch=t.mock.method(globalThis,'fetch',async()=>{
    round++;
    return round===1 ? new Response('Busy',{status:429}) : Response.json(round===2?[]:[post]);
  });
  for (const expected of [503,200,200,200]) {
    const r=await fetchLocal(path);
    assert.equal(r.status,expected);
    assert.match(r.headers.get('cache-control'),/no-store/);
    const doc=await r.json();
    if(round===1)assert.equal(doc.upstream_status,429);
    if(round===2)assert.equal(doc.count,0);
    if(round===3)assert.equal(doc.count,1);
  }
  assert.equal(fetch.mock.callCount(),3);
});
test('private headers, custom URLs and disabled caches always bypass anonymous results',async t=>{
  let i=0;
  t.mock.method(globalThis,'fetch',async()=>Response.json([{...post,title:String(++i)}]));
  const first=await (await fetchLocal(path)).json();
  assert.equal(first.data[0].title,'1');
  for(const [url,opts,config] of [
    [path,{headers:{'authorization':'Bearer synthetic-fixture'}}],
    [path,{headers:{'x-api-key':'synthetic-fixture'}}],
    [path,{}, {...env,CACHE_TTL_SEC:'0'}],
    [path.replace('example.com','example.com%2Fsegment')],
    [path.replace('example.com','example.com%3Fextra%3D1')],
  ]) {
    const res=await fetchLocal(url,opts,config);
    const doc=await res.json();
    assert.equal(doc.feed,undefined);
    assert.notEqual(doc.data[0].title,'1');
    assert.match(res.headers.get('cache-control'),/no-store/);
  }
  assert.equal((await (await fetchLocal(path)).json()).data[0].title,'1');
  assert.equal(i,6);
});
test('filing samples match between interfaces and isolate the threshold',async t=>{
  const index='/Archives/edgar/data/1/000011223326000123/0000112233-26-000123-index.htm';
  const atom='<feed><entry><link href="'+index+'"/></entry></feed>';
  const xml='<ownershipDocument><nonDerivativeTransaction><transactionCode>P</transactionCode><transactionShares><value>50</value></transactionShares><transactionPricePerShare><value>20</value></transactionPricePerShare></nonDerivativeTransaction></ownershipDocument>';
  const fetch=t.mock.method(globalThis,'fetch',async url=>new Response(url.includes('browse-edgar')?atom:xml));
  const r=await fetchLocal('/v1/sec-form4-buys?min_usd=1000&filings=1');
  assert.equal((await r.json()).data[0].total_usd,1000);
  const match=await tool('sec_form4_cash_buys',{minUsd:1000,limit:1});
  assert.equal(match.feed.cache_status,'L1_HIT');
  assert.equal(match.data[0].total_usd,1000);
  assert.equal((await tool('sec_form4_cash_buys',{minUsd:1000.01,limit:1})).count,0);
  assert.equal(fetch.mock.callCount(),4);
});

test('unconfigured TTL still isolates private reads, root aliases share one public key',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json([post]));
  const first=await (await fetchLocal(path,{},{})).json();
  assert.equal(first.feed.cache_status,'MISS');
  const key='/v1/substack-posts?pub=Newsletter.Example.Com%2F&limit=1';
  assert.equal((await (await fetchLocal(key,{},{})).json()).feed.cache_status,'L1_HIT');
  assert.equal((await (await fetchLocal(path,{headers:{'x-api-key':'synthetic'}},{})).json()).feed,undefined);
  assert.equal(fetch.mock.callCount(),2);
});

test('invalid counts and a truncated second filing never become cached success',async t=>{
  const malformed='<feed><entry><link href="/Archives/edgar/data/1/000011223326000123/0000112233-26-000123-index.htm"/></entry><entry></feed>';
  t.mock.method(globalThis,'fetch',async url=>url.includes('www.sec.gov')?new Response(malformed):Response.json([{...post,comment_count:'broken'}]));
  for(const endpoint of [path,'/v1/sec-form4-buys?filings=1']) {
    const result=await fetchLocal(endpoint);
    assert.equal(result.status,503);
    assert.match(result.headers.get('cache-control'),/no-store/);
  }
});

test('an invalid filing threshold cannot silently select a different sample',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('no lookup expected');});
  for(const v of ['invalid','0.001','-1','100000001','']) {
    const r=await fetchLocal('/v1/sec-form4-buys?min_usd='+v);
    assert.equal(r.status,400,v);
  }
  assert.equal(fetch.mock.callCount(),0);
});

import {transactionTotals} from './src/sec_transactions.js';
import {engineEquityDd} from './src/engines_agent_desk.js';
import {isCacheablePayload} from './src/edge_cache.js';
const trade = (price='1.005',shares='1') => '<nonDerivativeTransaction ><transactionCode>P</transactionCode>'
  + '<transactionDate><value>2026-12-01</value></transactionDate><transactionShares><value>'+shares+'</value></transactionShares>'
  + '<transactionPricePerShare><value>'+price+'</value></transactionPricePerShare></nonDerivativeTransaction>';
test('Form 4 keeps precision until the final sum and rejects incomplete or contradictory data',()=>{
  assert.equal(transactionTotals(trade()).total_usd,1.01);
  assert.equal(transactionTotals(trade('0.004')+trade('0.004')).total_usd,0.01);
  for (const bad of [trade('1','0x10'),trade('-1'),trade().replace('12-01','02-30'),
    trade().replace('1.005</value>','1.005'),trade().replace('</transactionCode>','</transactionCode><transactionCode>S</transactionCode>')]) {
    assert.throws(()=>transactionTotals(trade()+bad));
  }
});
test('equity checks distinguish absent filings from inaccessible or mismatched filings',async t=>{
  const company={cik:'0000123456',name:'Sample',tickers:['SAMPLE']};
  const recent={form:['4'],accessionNumber:['0000123456-26-000001'],primaryDocument:['sample.xml'],filingDate:['2026-12-13']};
  let form=recent;
  const doc='<ownershipDocument><issuerCik>123456</issuerCik><documentType>4</documentType><issuerTradingSymbol>SAMPLE</issuerTradingSymbol><rptOwnerName>Owner</rptOwnerName>'+trade()+'</ownershipDocument>';
  let xml=doc;
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/submissions/'))return Response.json({...company,filings:{recent:form}});
    if(url.includes('/Archives/'))return xml ? new Response(xml) : new Response('',{status:503});
    return Response.json(url.includes('companyfacts')?{facts:{}}:{results:[]});
  });
  const run=()=>engineEquityDd({ticker:company.cik});
  const valid=await run();
  assert.equal(valid.cluster_summary.filings_parsed,1);
  assert.equal(valid.cluster_summary.open_market_buy_usd,1.01);
  assert.match(valid.insider_trades[0].transaction_type,/private/i);
  for (xml of ['',doc.replace('123456','765432'),doc.replace('Type>4','Type>5'),doc.slice(0,-12)]) {
    const record=await run();
    assert.equal(record.cluster_summary.filings_parsed,0);
    assert.equal(record.cluster_summary.filings_unavailable,1);
    assert.equal(record.partial,true);
    assert.notEqual(record.verdict,'CLEAR');
    assert.equal(isCacheablePayload(record),false);
  }
  xml=doc;
  form={...recent,filingDate:['2026-02-30']};
  assert.equal((await run()).partial,true);
  form={form:[]};
  assert.equal((await run()).cluster_summary.filings_unavailable,0);
  form={};
  await assert.rejects(run,{statusCode:503});
});
