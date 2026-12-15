import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {engineEquityDd} from './src/engines_agent_desk.js';
import {isCacheablePayload} from './src/edge_cache.js';

const cik = '0001652044';
const directory = {0:{ticker:'GOOGL',cik_str:1652044,title:'Alphabet Inc.'}};
const submission = {cik,name:'Alphabet Inc.',tickers:['GOOG','GOOGL'],filings:{recent:{
  form:['10-K'],filingDate:['2026-02-10'],reportDate:['2025-12-31'],
  accessionNumber:['0001652044-26-000001'],primaryDocument:['report.htm'],
}}};
const instant = {end:'2025-12-31',filed:'2026-02-10',form:'10-K',fp:'FY'};
const annual = {...instant,start:'2025-01-01'};
const usd = (val, period = annual) => ({units:{USD:[{...period,val}]}});
const facts = (tags,standard = 'us-gaap') => ({cik:1652044,facts:{[standard]:tags}});
const complete = facts({Revenues:usd(100),OperatingIncomeLoss:usd(25)});
const empty = {results:[],page_metadata:{page:1,hasNext:false,hasPrevious:false}};
const hit = {'Award ID':'SAMPLE-1','Recipient Name':'ALPHABET MEDIA GROUP INC',
  'Award Amount':987100,'Awarding Agency':'Example Department','Start Date':'2022-09-14'};
const response = (body,init) => () => Response.json(body,init);
const run = () => engineEquityDd({ticker:cik});
const demo = () => worker.fetch(new Request('https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=GOOGL'),{},{});

function fixture(t) {
  const data = {map:response(directory),filings:response(submission),facts:response(complete),awards:response(empty)};
  const calls = [];
  t.mock.method(globalThis,'fetch', async input => {
    const url = new URL(input);
    const source = url.pathname.endsWith('/company_tickers.json') ? 'map'
      : url.pathname.includes('/submissions/') ? 'filings'
      : url.pathname.includes('/companyfacts/') ? 'facts'
      : url.hostname === 'api.usaspending.gov' ? 'awards' : 'unexpected';
    calls.push(source);
    return data[source]();
  });
  t.after(() => assert.ok(!calls.includes('unexpected')));
  return {data,calls};
}

function incomplete(record, source) {
  assert.equal(record.partial,true);
  assert.equal(record.verdict,'REVIEW');
  assert.equal(isCacheablePayload(record),false);
  assert.ok(record.sources_checked.includes(source.toLowerCase() + '_unavailable'));
  assert.ok(record.risk_flags.includes(source + '_UNAVAILABLE'));
  if (source === 'SEC_XBRL') {
    assert.equal(record.fundamentals.status,'unavailable');
    assert.equal(record.fundamentals.revenue_latest_usd,null);
  } else {
    const awards = record.federal_contracts_12m;
    assert.equal(awards.status,'unavailable');
    assert.equal(awards.count,null);
    assert.equal(awards.total_usd,null);
    assert.equal(awards.top5_awards_usd,null);
    assert.deepEqual(awards.top_awards,[]);
  }
}

test('A failed directory is retryable. Only a healthy directory can prove a ticker absent', async t => {
  const {data,calls} = fixture(t);
  for (data.map of [
    response({}, {status:503}), response(directory, {status:206}),
    response(directory,{headers:{'Content-Range':'bytes 0-10/100'}}),
    response({error:'temporarily unavailable'}), response({}), response({partial:true,...directory}),
    response({0:{ticker:'GOOGL',cik_str:0}}), response({0:{ticker:'GOOGL',cik_str:'unusable'}}),
    response({...directory,1:{ticker:'GOOGL',cik_str:12345}}),
  ]) {
    const result = await demo();
    assert.equal(result.status,503);
    assert.match((await result.json()).error,/ticker directory unavailable/i);
  }
  assert.ok(calls.every(source => source === 'map'));
  assert.equal((await run()).company.cik,cik); // Known CIK bypasses the directory.
  data.map = response(directory);
  const missing = await engineEquityDd({ticker:'ABSENT'});
  assert.equal(missing.status,400);
  assert.equal((await engineEquityDd({ticker:'GOOGL'})).company.cik,cik);
});

test('Name-only award matches retain source details without issuer credit or points', async t => {
  const {data} = fixture(t);
  const baseline = await run();
  assert.equal(baseline.federal_contracts_12m.status,'ok');
  assert.equal(baseline.federal_contracts_12m.count,0);
  assert.equal(baseline.federal_contracts_12m.total_usd,0);
  assert.equal(isCacheablePayload(baseline),true);
  const landscaping = {...hit,'Recipient Name':'ALPHABET LANDSCAPING AND MAINTENANCE, LLC'};
  data.awards = response({...empty, results:[hit,
    {...landscaping,'Award ID':'SAMPLE-2','Award Amount':'21702.00'},
    {...landscaping,'Award ID':'SAMPLE-3','Award Amount':18972}]});
  const result = await run();
  const awards = result.federal_contracts_12m;
  assert.equal(awards.match_basis,'recipient_name_search');
  assert.equal(awards.recipient_identity_verified,false);
  assert.equal(awards.count,3);
  assert.equal(awards.top5_awards_usd,1027774);
  assert.equal(awards.top_awards[0].recipient, hit['Recipient Name']);
  assert.deepEqual(result.bull_flags,baseline.bull_flags);
  assert.equal(result.signal_score,baseline.signal_score);
  assert.equal(isCacheablePayload(result),true);
  data.awards = response({results:[{...hit,'Award Amount':0}]});
  assert.equal((await run()).federal_contracts_12m.top_awards[0].amount_usd,0);
});

test('Incomplete USAspending pages cannot masquerade as zero awards or a paid-ready result', async t => {
  const {data} = fixture(t);
  for (data.awards of [
    response({results:[hit]},{status:206}), response(empty,{headers:{'Content-Range':'bytes 1-5/100'}}),
    response({error:'source failure'}), response({partial:true,...empty}), response({success:false,...empty}),
    response({}), response({results:{}}), response({results:[{}]}), response({results:[hit,null]}),
    response({results:[],page_metadata:{hasNext:true}}), response({results:[{...hit,'Recipient Name':''}]}),
    ...[null,false,'','invalid',[]].map(amount => response({results:[{...hit,'Award Amount':amount}]})),
  ]) {
    const result = await run();
    incomplete(result,'USASPENDING');
    assert.equal(result.fundamentals.operating_margin_pct,25);
  }
});

test('XBRL requires a complete matching response and a usable metric, without inventing zeros', async t => {
  const {data} = fixture(t);
  for (data.facts of [
    response(complete,{status:206}), response(complete,{headers:{'Content-Range':'bytes 0-11/100'}}),
    response({...complete,cik:12345}),response({...complete,success:false}),
    response({facts:{...complete.facts,partial:true}}), response(facts({})), response(facts([])),
    response(facts({Revenues:usd(100,{...annual,end:'2025-02-30'})})),
    ...[null,false,'',[],{},'n/a'].map(value => response(facts({Revenues:usd(value)}))),
  ]) {
    const result = await run();
    incomplete(result,'SEC_XBRL');
    assert.equal(result.federal_contracts_12m.count,0);
  }
});

test('Long-term debt, cash and shares use their own metrics and preserve reported zeros', async t => {
  const {data} = fixture(t);
  data.facts = response(facts({Revenues:usd(0),DebtCurrent:usd(177000,instant),
    NoncurrentFinancialLiabilities:usd(1234,instant),
    CashCashEquivalentsAndShortTermInvestments:usd(7777,instant),
    WeightedAverageNumberOfDilutedSharesOutstanding:{units:{shares:[{...annual,val:800}]}}}));
  let record = await run();
  assert.equal(record.fundamentals.status,'ok');
  assert.equal(record.fundamentals.revenue_latest_usd,0);
  assert.equal(record.fundamentals.long_term_debt_usd,null);
  assert.equal(record.fundamentals.cash_and_equivalents_usd,null);
  assert.equal(record.fundamentals.shares_outstanding,null);
  assert.equal(record.fundamentals.operating_margin_pct,null);
  data.facts = response(facts({Revenue:usd(120),ProfitLossFromOperatingActivities:usd(30),
    NoncurrentBorrowings:usd(0,instant),CashAndCashEquivalents:usd('16.40',instant)},'ifrs-full'));
  record = await run();
  assert.equal(record.fundamentals.accounting_standard,'IFRS');
  assert.equal(record.fundamentals.operating_margin_pct,25);
  assert.equal(record.fundamentals.long_term_debt_usd,0);
  assert.equal(record.fundamentals.cash_and_equivalents_usd,16.4);
  data.facts = response(facts({LongTermDebtNoncurrent:usd(42,instant),DebtCurrent:usd(5,instant)}));
  const debtOnly = await run();
  assert.equal(debtOnly.fundamentals.long_term_debt_usd,42);
  assert.equal(debtOnly.fundamentals.period_end,instant.end);
  assert.equal(debtOnly.fundamentals.xbrl_data_stale,null);
});

test('Both coverage failures reach the REST preview, remain uncached and can recover', async t => {
  const {data,calls} = fixture(t);
  data.facts = response(facts({}));
  data.awards = response({results:[{}]});
  const first = await demo();
  assert.equal(first.status,200);
  assert.match(first.headers.get('cache-control'),/no-store/);
  const record = await first.json();
  incomplete(record,'SEC_XBRL');
  incomplete(record,'USASPENDING');
  assert.equal(record.company.ticker,'GOOGL');
  data.facts = response(complete);
  data.awards = response(empty);
  const recovered = await (await demo()).json();
  assert.equal(recovered.fundamentals.operating_margin_pct,25);
  assert.equal(isCacheablePayload(recovered),true);
  assert.equal(calls.filter(s => s === 'facts').length,2);
  assert.equal(calls.filter(s => s === 'awards').length,2);
});

test('Short-name SEC issuers fall back to unstripped legal name or mark USAspending not_applicable without failing coverage', async t => {
  const queries = [];
  let companyName = '3M CO';
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input);
    if (url.pathname.includes('/submissions/')) return Response.json({ ...submission, name: companyName, tickers: ['MMM'] });
    if (url.pathname.includes('/companyfacts/')) return Response.json(complete);
    if (url.hostname === 'api.usaspending.gov') {
      queries.push(JSON.parse(init.body).filters.recipient_search_text);
      return Response.json(empty);
    }
    throw new Error('unexpected ' + input);
  });
  const mmm = await engineEquityDd({ ticker: cik });
  assert.deepEqual(queries, [['3M CO']]);
  assert.equal(mmm.federal_contracts_12m.status, 'ok');
  assert.equal(mmm.partial, undefined);
  assert.equal(isCacheablePayload(mmm), true);
  assert.ok(!mmm.risk_flags.includes('USASPENDING_UNAVAILABLE'));

  companyName = 'RH';
  queries.length = 0;
  const rh = await engineEquityDd({ ticker: cik });
  assert.deepEqual(queries, []);
  assert.equal(rh.federal_contracts_12m.status, 'not_applicable');
  assert.equal(rh.federal_contracts_12m.count, 0);
  assert.equal(rh.federal_contracts_12m.match_basis, 'recipient_name_search');
  assert.equal(rh.federal_contracts_12m.recipient_identity_verified, false);
  assert.equal(rh.partial, undefined);
  assert.equal(isCacheablePayload(rh), true);
  assert.ok(rh.sources_checked.includes('usaspending_not_applicable'));
  assert.ok(!rh.risk_flags.includes('USASPENDING_UNAVAILABLE'));
});
