// All provider and facilitator I/O is local. Exercise the actual Worker route.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {clearL1EdgeCache} from './src/edge_cache.js';
import {BASE_NETWORK, SOLANA_NETWORK, fromBase64Utf8, toBase64Utf8} from './src/x402.js';

const origin = 'https://api.eurocompliancestudio.com';
const route = '/v1/x402/equity-dd?ticker=0001652044&limit=2';
const cik = 1652044;
const fact = {form:'10-K',filed:'2026-02-10',start:'2025-01-01',end:'2025-12-31',val:100};
const facts = {cik,facts:{'us-gaap':{Revenues:{units:{USD:[fact]}}}}};
const award = {'Award ID':'EX-1','Recipient Name':'Example Landscaping','Award Amount':1030000};
const record = value => () => Response.json(value);

async function setup(t, path = route) {
  clearL1EdgeCache();
  const calls = [];
  const verifyHosts = [];
  const replies = {
    verify:record({isValid:true}),
    submissions:record({name:'Example Inc.',cik,tickers:['GOOGL'],filings:{recent:{form:[]}}}),
    facts:record(facts), awards:record({results:[award]}),
    settle:network => Response.json({success:true,transaction:'offline',network}),
  };
  const issues = [];
  t.mock.method(globalThis,'fetch',async (url, init) => {
    const {hostname,pathname} = new URL(url);
    const source = pathname.endsWith('/verify') ? 'verify' : pathname.endsWith('/settle') ? 'settle'
      : pathname.includes('/submissions/') ? 'submissions' : pathname.includes('/companyfacts/') ? 'facts'
      : hostname === 'api.usaspending.gov' ? 'awards' : 'unexpected';
    calls.push(source);
    if (source === 'verify') verifyHosts.push(hostname);
    if (source === 'unexpected') issues.push('unrecognized request');
    if (source === 'verify' || source === 'settle') {
      const terms = JSON.parse(init.body).paymentRequirements;
      if (init.redirect !== 'manual' || init.method !== 'POST' || terms.amount !== '20000') issues.push('unexpected request terms');
      return replies[source](terms.network);
    }
    return replies[source]();
  });
  t.after(() => assert.deepEqual(issues,[]));
  const quote = await worker.fetch(new Request(origin+path),{},{});
  assert.equal(quote.status,402);
  const terms = (await quote.json()).accepts;
  assert.deepEqual(calls,[]);
  async function run({network=BASE_NETWORK, amount='20000', value='20000'}={}) {
    calls.length = 0;
    verifyHosts.length = 0;
    const accepted = {...terms.find(a=>a.network===network),amount};
    const payload = network === BASE_NETWORK
      ? {signature:'0x'+'aa'.repeat(65),authorization:{to:accepted.payTo,value}}
      : {transaction:'A'.repeat(64)};
    const fixture = toBase64Utf8(JSON.stringify({x402Version:2,accepted,payload}));
    return worker.fetch(new Request(origin+path,{headers:{'payment-signature':fixture}}),{},{});
  }
  return {run,calls,verifyHosts,replies};
}

test('Either chain requires the exact quoted amount before verification. EVM authorization agrees', async t => {
  const {run,calls} = await setup(t);
  for (const network of [BASE_NETWORK,SOLANA_NETWORK]) {
    for (const amount of ['19999','20001','020000',' 20000 ',['20000'],20000]) {
      assert.equal((await run({network,amount})).status,402);
      assert.deepEqual(calls,[]);
    }
    assert.equal((await run({network})).status,200);
    assert.deepEqual(calls.filter(x=>['verify','settle'].includes(x)),['verify','settle']);
  }
  for (const value of ['19999','20001','020000',['20000'],false]) {
    assert.equal((await run({value})).status,402);
    assert.deepEqual(calls,[]);
  }
});

const badResponses = [
  ...[202,206,307].map(status => ok => Response.json(ok,{status})),
  ...[{'content-range':'bytes 0-15/99'},{'content-length':'7000'},{'cf-mitigated':'challenge'}]
    .map(headers => ok => Response.json(ok,{headers})),
  ...[{status:'error'},{status:'pending'},{status:500},{partial:true},{incomplete:true},
    {complete:false},{truncated:true},{ok:false},{errors:['failure']},{errorMessage:'failure'},
    {errorCode:'INVALID'},{error_reason:'failure'}].map(flags => ok => Response.json({...ok,...flags})),
  () => new Response('{'),
];
for (const phase of ['verify','settle']) {
  test('Incomplete '+phase+' response cannot return data, issue a receipt or submit a second time',async t=>{
    const {run,replies,calls,verifyHosts} = await setup(t);
    const verify = phase==='verify';
    const ok = verify ? {isValid:true} : {success:true,transaction:'offline',network:BASE_NETWORK};
    for (const reply of [...badResponses, ...(!verify ? [record({success:false,status:'pending'})] : [])]) {
      replies[phase] = () => reply(ok);
      const response = await run();
      const doc = await response.json();
      assert.equal(response.status,verify ? 503 : 502);
      assert.equal(doc.code,verify ? 'VERIFICATION_UNAVAILABLE' : 'SETTLEMENT_UNKNOWN');
      assert.equal(doc.charged,verify ? false : null);
      assert.equal(doc.settled,verify ? false : null);
      assert.equal(doc.insider_trades,undefined);
      assert.ok(!response.headers.has('payment-response') && !response.headers.has('payment-required'));
      if (verify) {
        // Read-only /verify may fail over across distinct configured facilitators (at most once each), never executing engine or /settle.
        assert.ok(calls.length >= 1 && calls.length <= 2 && calls.every(x => x === 'verify'));
        assert.equal(new Set(verifyHosts).size, verifyHosts.length, 'Never retry /verify on the same facilitator');
      } else {
        assert.deepEqual(calls.filter(x=>x==='verify' || x==='settle'),['verify','settle']);
      }
    }
  });
}

test('A complete decline remains distinct from an uncertain settlement',async t=>{
  const {run,replies,calls} = await setup(t);
  replies.settle = () => Response.json({success:false,status:'declined',errorReason:'declined'},{status:402});
  const response = await run();
  assert.equal(response.status,402);
  assert.ok(response.headers.has('payment-required') && !response.headers.has('payment-response'));
  assert.equal(calls.filter(x=>x==='settle').length,1);
});

for (const product of ['equity-dd','insider-trades']) {
  test(product+' verifies first, withholds incomplete coverage, and settles once after recovery',async t=>{
    const {run,replies,calls} = await setup(t,route.replace('equity-dd',product));
    const good = {...replies};
    for (const scenario of [
      {awards:record({status:'error',results:[]})}, {awards:record({error_code:'timeout',results:[]})},
      {awards:record({results:[{...award,errorMessage:'incomplete'}]})}, {awards:record({results:[{}]})},
      {awards:()=>Response.json({results:[award]},{status:206})},
      {facts:()=>Response.json(facts,{headers:{'Content-Range':'bytes 0-20/100'}})},
      {facts:record({...facts,cik:987654})}, {facts:record({...facts,status:500})},
      {facts:record({facts:{'us-gaap':{}}}),awards:record({error:'failed'})},
    ]) {
      Object.assign(replies,good,scenario);
      const response = await run();
      const doc = await response.json();
      assert.equal(response.status,503);
      assert.equal(doc.charged,false);
      assert.equal(doc.settled,false);
      assert.deepEqual(calls,['verify','submissions','facts','awards']);
      assert.ok(!response.headers.has('payment-response'));
    }
    Object.assign(replies,good);
    const recovered = await run();
    const doc = await recovered.json();
    assert.equal(recovered.status,200);
    assert.deepEqual(calls,['verify','submissions','facts','awards','settle']);
    assert.equal(doc.federal_contracts_12m.total_usd,1030000);
    assert.equal(doc.federal_contracts_12m.recipient_identity_verified,false);
    assert.equal(JSON.parse(fromBase64Utf8(recovered.headers.get('payment-response'))).amount_usdc,'0.0200');
  });
}

test('Short-name SEC issuers (3M CO and RH) settle cleanly on paid x402 routes', async t => {
  const {run, replies, calls} = await setup(t);
  for (const [name, expectedStatus] of [['3M CO', 'ok'], ['RH', 'not_applicable']]) {
    clearL1EdgeCache();
    replies.submissions = record({ name, cik, tickers: ['SHORT'], filings: { recent: { form: [] } } });
    const res = await run();
    assert.equal(res.status, 200, name);
    const doc = await res.json();
    assert.equal(doc.federal_contracts_12m.status, expectedStatus);
    assert.equal(doc.partial, undefined);
    assert.ok(res.headers.has('payment-response'));
    assert.deepEqual(calls.filter(x => x === 'verify' || x === 'settle'), ['verify', 'settle']);
  }
});

test('Facilitator HTTP 5xx on /verify fails over to secondary facilitator, while /settle never retries', async t => {
  clearL1EdgeCache();
  const facCalls = [];
  let settle503 = false;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/verify')) {
      facCalls.push(`${u.hostname}/verify`);
      if (u.hostname.includes('payai')) return new Response('unavailable', { status: 503 });
      return Response.json({ isValid: true });
    }
    if (u.pathname.endsWith('/settle')) {
      facCalls.push(`${u.hostname}/settle`);
      if (settle503) return new Response('unavailable', { status: 503 });
      const terms = JSON.parse(init.body).paymentRequirements;
      return Response.json({ success: true, transaction: 'offline-dexter', network: terms.network });
    }
    if (u.pathname.includes('/submissions/')) return Response.json({ name: 'Example Inc.', cik, tickers: ['GOOGL'], filings: { recent: { form: [] } } });
    if (u.pathname.includes('/companyfacts/')) return Response.json(facts);
    if (u.hostname === 'api.usaspending.gov') return Response.json({ results: [award] });
    throw new Error('unexpected ' + url);
  });
  const quote = await worker.fetch(new Request(origin + route), {}, {});
  const terms = (await quote.json()).accepts;
  const accepted = terms.find(a => a.network === BASE_NETWORK);
  const sig = toBase64Utf8(JSON.stringify({ x402Version: 2, accepted, payload: { signature: '0x' + 'bb'.repeat(65), authorization: { to: accepted.payTo, value: accepted.amount } } }));

  const okRes = await worker.fetch(new Request(origin + route, { headers: { 'payment-signature': sig } }), {}, {});
  assert.equal(okRes.status, 200);
  assert.equal(facCalls.length, 3);
  assert.ok(facCalls[0].endsWith('/verify') && facCalls[1].endsWith('/verify') && facCalls[0] !== facCalls[1]);
  assert.equal(facCalls[2], facCalls[1].replace('/verify', '/settle'));

  facCalls.length = 0;
  settle503 = true;
  const failRes = await worker.fetch(new Request(origin + route, { headers: { 'payment-signature': sig } }), {}, {});
  assert.equal(failRes.status, 502);
  assert.equal((await failRes.json()).code, 'SETTLEMENT_UNKNOWN');
  assert.equal(facCalls.filter(c => c.endsWith('/settle')).length, 1);
});
