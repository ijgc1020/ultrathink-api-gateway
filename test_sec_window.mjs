import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {clearL1EdgeCache} from './src/edge_cache.js';
import {X402_ENDPOINTS} from './src/x402.js';
import {filingWindow, decodeAtom, validWindowHit} from './src/sec_window.js';
import {page, entry, submission, accession, index} from './test_sec_samples.mjs';

const second='0000112233-26-000124';
const other=entry(100,'Issuer',second,'4/A');
const first=entry();
const base='https://api.eurocompliancestudio.com';
const env={GATEWAY_AUTH_MODE:'open',CACHE_TTL_SEC:180};
const rest=(query='filings=1&min_usd=0',headers={})=>
  worker.fetch(new Request(base+'/v1/sec-form4-buys?'+query,{headers}),env,{});
async function tool(args) {
  const res=await worker.fetch(new Request(base+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'sec_form4_cash_buys',arguments:args}})}),env,{});
  return (await res.json()).result;
}
beforeEach(clearL1EdgeCache);

test('prefer issuer URLs, order distinct filings by time, preserve ties and count amendments',()=>{
  const owner=entry(101,'Reporting');
  const result=filingWindow(page(owner.repeat(10)+other+first));
  assert.equal(result.atom_entries,12);
  assert.deepEqual(result.filings.map(item=>item.form),['4','4/A']);
  assert.equal(result.filings[0].url,'https://www.sec.gov'+index(100));
  assert.equal(filingWindow(page(first.replace('21:58','21:57')+other)).filings[0].accession,second);
  assert.equal(filingWindow(page('<!--'+other+'-->'+first)).atom_entries,1);
});
for (const [reason,xml] of Object.entries({
  clock:page().replaceAll('2026','2999'), empty:page(''), excessive:page(first.repeat(101)), truncated:page().slice(0,-10),
  partial:page().replace('<feed ','<feed partial="true" '), html:'<html>Bad Gateway</html>',
  incomplete:page(first.replace('<entry>','<entry truncated="true">')),
  namespace:page(first.replace('<entry>','<entry xmlns="foreign">')),
  redirect:page(first.replace('alternate','next')), untrusted:page(first.replace('www.sec.gov','mirror.example')),
  missing:page(first.replace(/<id>.*?<\/id>/,'')), ciK:page(first.replace('/100/','/101/')),
  wrongForm:page(first.replace('term="4"','term="5"')), conflict:page(first+entry(102)),
  badId:page(first.replace('number='+accession,'number='+second)),
  mismatch:page(first.replace(accession.replaceAll('-',''),second.replaceAll('-',''))),
  conflictingTime:page(first+first.replace('21:58','21:57')),
  future:page(first.replace('2026-','2999-')), hour:page(first.replace('21:58:30','24:00:00')),
  badDay:page(first.replace('12-14','02-30')), cdata:page('<![CDATA['+first+']]>'),
  duplicateLink:page(first.replace('</entry>','<link href="junk"/></entry>')),
})) test('reject unreliable EDGAR listing · '+reason,()=>assert.throws(()=>filingWindow(xml)));

test('issuer links never hide a conflicting owner on the same accession',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(url.endsWith('output=atom')?
    page(entry(111,'Reporting')+first):submission()));
  assert.equal((await rest()).status,503);
});

test('validate REST and MCP inputs before contacting SEC',async t=>{
  const f=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected network');});
  for(const q of ['filings=0','filings=1&filings=1','filings=41','filings=2.5','filings=','min_usd=1&min_usd=0',
    'minUsd=20','min_usd=-1','min_usd=100000001','min_usd=1.001','filing=1','min_usd=1e8']) {
    assert.equal((await rest(q)).status,400,q);
  }
  for(const args of [{limit:0},{limit:1.1},{limit:'1'},{limit:null},{minUsd:'0'},{minUsd:null},{min_usd:0},{filings:1}]) {
    assert.equal((await tool(args)).isError,true,JSON.stringify(args));
  }
  assert.equal(f.mock.callCount(),0);
});
test('share the same complete observation across thresholds and protocols, preserve caller filters',async t=>{
  const seen=[];
  const bytes=Buffer.from(page(entry(101,'Reporting').repeat(10)+first+other)
    .replace('1.0"','1.0" encoding="ISO-8859-1"').replaceAll('Sample','Société'),'latin1');
  assert.match(decodeAtom(bytes),/Société/);
  assert.throws(()=>decodeAtom(Uint8Array.of(254)));
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    seen.push(url);
    if (init.redirect!=='manual' || init.cf) return new Response('invalid',{status:400});
    if(url.endsWith('output=atom')) return new Response(bytes);
    return new Response(url.includes(second)?submission({acc:second,form:'4/A',quantity:4}):submission());
  });
  const a=await rest('filings=2&min_usd=1000.01').then(r=>r.json());
  const [b,c]=await Promise.all([
    tool({limit:2,minUsd:80}).then(r=>JSON.parse(r.content[0].text)),rest('filings=2&min_usd=1000').then(r=>r.json())]);
  assert.deepEqual([a.count,b.count,c.count],[0,2,1]);
  assert.deepEqual([a,b,c].map(r=>r.scan.below_threshold),[2,0,1]);
  assert.equal(b.scan.amendments_checked,1);
  assert.equal(b.scan.atom_entries,12);
  assert.equal(b.scan.filings_checked,2);
  assert.equal(b.scan.complete,true);
  assert.equal(b.data[0].filing_url,'https://www.sec.gov'+index(100));
  assert.equal((await (await rest('filings=2&min_usd=0')).json()).count,2);
  assert.equal(seen.length,3);
  for(const headers of [{'cache-control':'no-store'},{cookie:'sample=local'}]) {
    const fresh=await (await rest('filings=2&min_usd=0',headers)).json();
    assert.equal(fresh.count,2);
    assert.equal(fresh.feed,undefined);
  }
  assert.equal(seen.length,9);
  const saved={partial:false,scan:b.scan,rows:b.data};
  assert.equal(validWindowHit(saved,2),true);
  assert.equal(validWindowHit(saved,1),false);
  for(const rows of [[],[b.data[0]],[b.data[0],b.data[0]],[{...b.data[0],total_usd:null},b.data[1]],
    [{...b.data[0],filing_url:'https://wrong.example/'},b.data[1]]]) {
    assert.equal(validWindowHit({...saved,rows},2),false);
  }
});
test('short and no-purchase windows remain uncached and expose their actual coverage',async t=>{
  let count=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('output=atom')){ count++; return new Response(page()); }
    return new Response(submission({code:count===3?'S':'P'}));
  });
  for(const expected of [1,2,3,4,4]){
    const r=await rest(expected<=2?'filings=2&min_usd=0':undefined);
    assert.equal(r.status,200);
    const doc=await r.json();
    assert.equal(count,expected);
    assert.equal(doc.scan.filings_checked,1);
    assert.equal(doc.scan.complete,expected>2);
    assert.equal(!!doc.partial,expected<=2);
    assert.equal(doc.count,expected===3?0:1);
    if(expected<4)assert.equal(doc.feed,undefined);
  }
});
test('an unreadable feed, interrupted filing or wrong SGML identity cannot produce zero purchases',async t=>{
  let count=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('output=atom')) return new Response(++count===1 ? page('') : page());
    if(count===2) return new Response(submission(),{status:206});
    return new Response(submission({acc:count===3?second:accession}));
  });
  for(const expected of [503,503,503,200]){
    const r=await rest();
    assert.equal(r.status,expected);
    assert.match(r.headers.get('cache-control'),/no-store/);
    if(expected===503) assert.equal((await r.json()).count,undefined);
  }
});
test('both SEC quote examples tie to the stated filing and use consistent P/S totals',()=>{
  for(const kind of ['equity-dd','insider-trades']){
    const spec=X402_ENDPOINTS.find(s=>s.path==='/v1/x402/'+kind);
    const {cluster_summary:s,insider_trades:[row],example_notice}=spec.outputExample;
    assert.match(example_notice,/Illustration/);
    assert.equal(spec.inputExample.limit,s.filings_parsed);
    assert.match(row.filing_url,/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/\d{10}-\d\d-\d{6}-index\.htm$/);
    assert.equal(s.open_market_sell_usd,row.transaction_code==='S'?row.transaction_value_usd:0);
    assert.equal(row.transaction_value_usd,Number((row.transaction_shares*row.transaction_price_per_share).toFixed(2)));
    assert.equal(s.net_insider_usd,s.open_market_buy_usd-s.open_market_sell_usd);
  }
});
