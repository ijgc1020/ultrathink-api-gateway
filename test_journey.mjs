import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { clearL1EdgeCache } from './src/edge_cache.js';
import { decisionInput,decisionKey } from './src/decision_input.js';
import { X402_ROUTE_MAP } from './src/x402.js';

const origin = 'https://api.eurocompliancestudio.com';
const call = (path,init) => worker.fetch(new Request(origin+path,init),{},{});
async function tool(name,args) {
  const r = await call('/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:73,method:'tools/call',params:{name,arguments:args}})});
  const {id,result}=await r.json();
  assert.equal(id,73);
  return {...JSON.parse(result.content[0].text),isError:result.isError};
}
const parse = (route,params,mode='execute') => decisionInput(X402_ROUTE_MAP.get('/v1/x402/'+route),new URLSearchParams(params),mode);

test('Signed malformed requests stop before verification, upstream fetch or settlement',async t=>{
  const io=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected request');});
  for (const suffix of ['company-compliance-dd?q=mistral&vatCountry=DE','company-compliance-dd?q=one&company=two',
    'web-extract?url=https://example.com&maxChars=501&max_chars=502','web-extract?max_chars=12000',
    'token-verdict?address=a&mint=b','token-verdict?chain=solana','prediction-edge?marketId=1&market_id=2',
    'prediction-edge?market_id=2&slug=a','prediction-edge?market=forgotten','prediction-edge?query=',
    'equity-dd?ticker=AA!PL','insider-trades?ticker=A+AAPL','equity-dd?ticker=NVDA&limit=1.0','insider-trades?ticker=NVDA&formType=4&form_type=4/A']) {
    const res=await call('/v1/x402/'+suffix,{headers:{'payment-signature':'synthetic'}});
    assert.equal(res.status,400,suffix);
    assert.match(res.headers.get('cache-control'),/no-store/);
    const body=await res.json();
    assert.equal(body.charged,false);
    assert.equal(body.settled,false);
  }
  assert.equal(io.mock.callCount(),0);
});
test('Public previews and MCP share identical allowlisted results without sharing request envelopes',async t=>{
  const io=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected fetch');});
  clearL1EdgeCache();
  const url='https://eurocompliancestudio.com';
  const sample=await (await call('/v1/demo/web-extract?url='+url+'&maxChars=500')).json();
  const repeat=await tool('safe_web_extract',{max_chars:500,url});
  assert.equal(sample.cache_status,'MISS');
  assert.equal(repeat.cache_status,'L1_HIT');
  assert.equal(repeat.data[0].markdown,sample.markdown);
  assert(!repeat.data[0].receipt_sha256);
  const larger=await tool('safe_web_extract',{url,max_chars:4000});
  assert.equal(larger.cache_status,'MISS');
  assert(larger.data[0].markdown.length>sample.markdown.length);
  assert.equal((await call('/v1/demo/web-extract?max_chars=12001')).status,400);
  assert.equal((await tool('safe_web_extract',{url,max_chars:12001})).payment_required,true);
  assert.equal(io.mock.callCount(),0);
});
test('MCP rejects wrong argument shape, invalid fields and incomplete VAT requests without revealing inputs',async()=>{
  const malformed = await (await call('/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:73,method:'tools/call',params:{name:'company_compliance_dd',arguments:[]}})})).json();
  assert.equal(malformed.error.code,-32602);
  for(const args of [null,{q:'mistral',vat_country:'DE'},{q:'abc',company:'test'},{q:123},{typo:'PRIVATE_INPUT'}]){
    const err=await tool('company_compliance_dd',args);
    assert.equal(err.isError,true);
    assert.equal(err.charged,false);
    assert.doesNotMatch(JSON.stringify(err),/PRIVATE_INPUT/);
  }
  for(const args of [{ticker:'AAPL',limit:'2'},{ticker:['MSFT']},{ticker:'NVDA',limit:9}]){
    assert.equal((await tool('equity_dd_verdict',args)).isError,true);
  }
  const gate=await tool('prediction_market_edge',{marketId:'202'});
  assert.equal(gate.payment_required,true);
  assert.equal(new URL(gate.request_url).searchParams.get('market_id'),'202');
  for(const path of ['company-compliance-dd?q=ABC&vat=DE123456789','web-extract?url=https://example.org/path?filter=PRIVATE_INPUT']){
    const res=await call('/v1/demo/'+path);
    assert.equal(res.status,402);
    assert.doesNotMatch(await res.text(),/PRIVATE_INPUT|123456789/);
  }
});
test('Accepted selectors and limits reach execution in canonical units and cache keys',()=>{
  const vat=parse('company-compliance-dd','country=DE&vat=123456789');
  assert.equal(vat.args.vat_number,'123456789');
  assert.equal(decisionKey(X402_ROUTE_MAP.get('/v1/x402/company-compliance-dd'),vat.args),'');
  const filters=parse('equity-dd','ticker=nvda&limit=8&transactionType=S&formType=4%2Fa','demo');
  assert.deepEqual({...filters.args},{ticker:'NVDA',limit:8,transaction_type:'s',form_type:'4/A'});
  const eq=X402_ROUTE_MAP.get('/v1/x402/equity-dd');
  const k=params=>decisionKey(eq,parse('equity-dd',params).args);
  assert.equal(k('ticker=nvda'),k('limit=5&ticker=NVDA'));
  assert.notEqual(k('ticker=nvda&transaction_type=P'),k('ticker=nvda&transaction_type=S'));
  for (const [alias,chain] of Object.entries({sol:'solana',8453:'base',eth:'ethereum',1:'ethereum',42161:'arbitrum',137:'polygon',56:'bsc'})){
    const mint=chain==='solana'?'So11111111111111111111111111111111111111112':'0x0011223344556677889900112233445566778899';
    assert.equal(parse('token-verdict','chain='+alias+'&mint='+mint).args.chain,chain);
    assert.match(parse('token-verdict','chain='+alias+'&mint=sample').error,/address/);
  }
});
test('Browser trial loads without contacting a provider, wallet or third-party asset',async t=>{
  const io=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected fetch');});
  const html=await (await call('/benchmarks')).text();
  assert.match(html,/quote insider-trades NVDA --json/);
  assert.match(html,/equity NVDA --free --json/);
  assert.match(html,/credentials:\s*['"]omit/);
  assert.doesNotMatch(html,/<script[^>]+src=|window\.ethereum|payment-signature/i);
  assert.equal(io.mock.callCount(),0);
});
