import assert from 'node:assert/strict';
import test from 'node:test';
import { engineEquityDd } from './src/engines_agent_desk.js';
import { transactionTotals } from './src/sec_transactions.js';
import { isCacheablePayload } from './src/edge_cache.js';

const cik = '0001652044';
const field = (name, value) => value === null ? '' : '<'+name+'><value>'+value+'</value></'+name+'>';
function owner(name, title = '') {
  return '<reportingOwner><reportingOwnerId><rptOwnerName>'+name+'</rptOwnerName></reportingOwnerId>' +
    '<reportingOwnerRelationship><officerTitle>'+title+'</officerTitle></reportingOwnerRelationship></reportingOwner>';
}
function row(code, quantity, price, { derivative = false, side = code === 'S' ? 'D' : 'A',
  date = '2026-12-01', after = '900.12345', title = 'Common A' } = {}) {
  const tag = derivative ? 'derivativeTransaction' : 'nonDerivativeTransaction';
  return '<'+tag+'>'+field('securityTitle', title)+field('transactionDate', date)+
    '<transactionCoding><transactionCode>'+code+'</transactionCode></transactionCoding><transactionAmounts>'+
    field('transactionShares', quantity)+field('transactionPricePerShare', price)+field('transactionAcquiredDisposedCode', side)+
    '</transactionAmounts><postTransactionAmounts>'+field('sharesOwnedFollowingTransaction', after)+
    '</postTransactionAmounts></'+tag+'>';
}
function filing(trades, { derivative = '', owners = owner('Sample Owner', 'CFO'), form = '4' } = {}) {
  return { form, xml:'<?xml version="1.0" encoding="UTF-8"?><ownershipDocument><documentType>'+form+
    '</documentType><issuer><issuerCik>1652044</issuerCik><issuerTradingSymbol>GOOGL</issuerTradingSymbol></issuer>'+
    owners+'<nonDerivativeTable>'+trades+'</nonDerivativeTable><derivativeTable>'+derivative+'</derivativeTable></ownershipDocument>' };
}

function reader(t, files) {
  const seen = new Set();
  const recent = {
    form:files.map(x => x.form),
    primaryDocument:files.map((_,i) => 'xslF345X05/doc'+i+'.xml'),
    accessionNumber:files.map((_,i) => '0001652044-26-00000'+(i+1)),
    filingDate:files.map(() => '2026-12-10'),
  };
  t.mock.method(globalThis,'fetch', async url => {
    const { hostname, pathname } = new URL(url);
    seen.add(hostname);
    if (pathname.endsWith('/company_tickers.json')) return Response.json({0:{ticker:'GOOGL',cik_str:1652044}});
    if (pathname.includes('/submissions/')) return Response.json({cik, name:'Example Inc.',tickers:['GOOG','GOOGL'],filings:{recent}});
    if (pathname.includes('/companyfacts/')) return Response.json({cik,facts:{'us-gaap':{
      Revenues:{units:{USD:[{form:'10-K',val:100,start:'2025-01-01',end:'2025-12-31',filed:'2026-02-10'}]}},
    }}});
    if (hostname === 'api.usaspending.gov') return Response.json({results:[]});
    if (pathname.includes('/Archives/')) return new Response(files[Number(pathname.match(/doc(\d+)\.xml$/)[1])].xml);
    throw new Error('Unexpected fixture request');
  });
  t.after(() => assert.deepEqual([...seen].sort(),['api.usaspending.gov','data.sec.gov','www.sec.gov']));
  return (options = {}) => engineEquityDd({ ticker:'GOOGL', ...options });
}

test('Issuer share class and filing positions persist when only one derivative code is requested', async t => {
  const gifts = row('G',58220,0,{after:37469}) + row('G',58220,0,{after:359101692});
  const read = reader(t,[filing(gifts + row('S',82,'291.67'),{
    derivative:row('C',58220,null,{ derivative:true, title:'Class B', side:'D' }),
  })]);
  const all = await read();
  assert.equal(all.company.ticker,'GOOGL');
  assert.deepEqual(all.insider_trades.map(r => r.filing_row),[1,2,3,4]);
  assert.deepEqual(all.insider_trades.slice(0,2).map(r => r.shares_owned_after),[37469,359101692]);
  assert.equal(all.insider_trades[0].transaction_value_usd,0);
  const filtered = await read({transactionType:'C'});
  assert.deepEqual(filtered.insider_trades,[all.insider_trades[3]]);
  const [entry] = filtered.insider_trades;
  assert.equal(entry.form_type,'4');
  assert.equal(entry.table,'derivative');
  assert.equal(entry.security_title,'Class B');
  assert.equal(entry.transaction_price_per_share,null);
  assert.equal(entry.transaction_value_usd,null);
  assert.equal(entry.acquired_disposed,'D');
  assert.match(entry.filing_url,/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/1652044\/000165204426000001\/0001652044-26-000001-index\.htm$/);
  const s = filtered.cluster_summary;
  assert.equal(s.open_market_sell_usd,23916.94);
  assert.equal(s.derivative_transactions_count,1);
  assert.equal(s.transactions_parsed,4);
  assert.equal(s.transactions_returned,1);
  assert.equal(s.filing_limit,5);
  assert.match(s.totals_scope,/before transaction filtering/);
});

test('A derivative P remains a separate row with no effect on non-derivative purchase totals', async t => {
  const read = reader(t,[filing(row('P',1,3),{derivative:row('P',7,6,{derivative:true})})]);
  const result = await read({transactionType:'P'});
  assert.deepEqual(result.insider_trades.map(x => x.transaction_value_usd),[3,42]);
  assert.equal(result.cluster_summary.open_market_buy_count,1);
  assert.equal(result.cluster_summary.open_market_buy_usd,3);
});

test('Round the transaction and the aggregate independently in decimal, retaining fractional shares', async t => {
  const sales = row('S',861,'130.8437') + row('S',5691,'131.6692') + row('S',899,'132.2792');
  const result = await reader(t,[filing(sales + row('F',1,'1.005') + row('A','0.0125',0,{after:0}))])();
  assert.deepEqual(result.insider_trades.map(r => r.transaction_value_usd),[112656.43,749329.42,118919,1.01,0]);
  assert.equal(result.cluster_summary.open_market_sell_usd,980904.84);
  assert.equal(result.insider_trades[0].shares_owned_after,900.12345);
  assert.equal(result.insider_trades[4].transaction_shares,0.0125);
  assert.equal(result.insider_trades[4].shares_owned_after,0);
});

test('Footnoted or blank optional fields are unknown, while genuine zero stays zero', async t => {
  const blank = row('F',1,'  ',{after:' ', side:null});
  const footnote = row('G',2,3).replace('<value>3</value>','<footnoteId id="F1"/>');
  const result = await reader(t,[filing(blank + footnote + row('A',1,0))])();
  assert.deepEqual(result.insider_trades.map(r => r.transaction_price_per_share),[null,null,0]);
  assert.deepEqual(result.insider_trades.map(r => r.transaction_value_usd),[null,null,0]);
  assert.equal(result.insider_trades[0].shares_owned_after,null);
  assert.equal(result.insider_trades[0].acquired_disposed,null);
  assert.equal(isCacheablePayload(result),true);
});

test('Joint filing names are decoded once and one officer title is never applied to all', async t => {
  const owners = owner('Alpha &amp; Co') + owner('&#66;eta','CEO');
  const result = await reader(t,[filing(row('P',1000,100),{owners})])();
  assert.deepEqual(result.insider_trades[0].reporting_owner_names,['Alpha & Co','Beta']);
  assert.equal(result.insider_trades[0].title,'Joint filing');
  assert.equal(result.insider_trades[0].name,'Alpha & Co / Beta');
  assert.equal(result.cluster_summary.open_market_buy_usd,100000);
  assert.equal(result.cluster_summary.unique_buyers,0);
  assert.equal(result.cluster_summary.cluster_buy_signal,false);
  assert(result.risk_flags.includes('JOINT_REPORTING_OWNERS'));
});

test('Amendments retain separate sources, flag possible overlap and cannot trigger a cluster', async t => {
  const purchase = row('P',1000,30);
  const result = await reader(t,[filing(purchase,{form:'5/A'}),filing(purchase,{form:'5',owners:owner('Second Owner')})])();
  assert.deepEqual(result.insider_trades.map(r => [r.form_type,r.filing_row]),[['5/A',1],['5',1]]);
  assert.notEqual(result.insider_trades[0].filing_url,result.insider_trades[1].filing_url);
  assert.equal(result.cluster_summary.filings_with_amendments,1);
  assert.equal(result.cluster_summary.cluster_buy_signal,false);
  assert(result.risk_flags.includes('AMENDMENTS_NOT_RECONCILED'));
  assert.equal(result.verdict,'REVIEW');
  assert(!result.bull_flags.some(s => s.includes('FORM4')));
});

test('A holdings-only document is distinct from a missing table', async t => {
  const holding = '<nonDerivativeHolding>'+field('securityTitle','Issuer class C')+'</nonDerivativeHolding>';
  const result = await reader(t,[filing(holding),filing('')])();
  assert.equal(result.cluster_summary.filings_parsed,1);
  assert.equal(result.cluster_summary.filings_unavailable,1);
  assert.equal(result.partial,true);
  assert.deepEqual(result.insider_trades,[]);
});

test('Only genuine transactions count, never XML in comments, text or footnotes', async t => {
  const hidden = row('P',100,600);
  const data = filing('<!--'+hidden+'-->'+row('P',4,2));
  data.xml = data.xml.replace('</ownershipDocument>','<footnotes><footnote id="F1"><![CDATA['+hidden+']]></footnote></footnotes></ownershipDocument>');
  const result = await reader(t,[data])();
  assert.equal(result.cluster_summary.open_market_buy_usd,8);
  assert.equal(transactionTotals(data.xml).total_usd,8);
  assert.equal(result.insider_trades.length,1);
});

const purchase = row('P',1,2);
const duplicateIssuer = filing(purchase);
duplicateIssuer.xml = duplicateIssuer.xml.replace('<issuer>','<issuerCik>123</issuerCik><issuer>');
const bad = [
  ['comment instead of transaction', filing('<!--'+purchase+'-->')],
  ['CDATA instead of transaction', filing('<![CDATA['+purchase+']]>')],
  ['unknown XML entity',filing(purchase,{owners:owner('A &private;')})],
  ['missing trade date',filing(row('P',1,2,{date:null}))],
  ['missing share count',filing(row('G',null,2)+purchase)],
  ['malformed share count',filing(row('F','0x10',2)+purchase)],
  ['empty SIDE field',filing(row('P',1,2,{side:' '}))],
  ['unscoped transaction code',filing(purchase.replace('</transactionAmounts>','<transactionCode>S</transactionCode></transactionAmounts>'))],
  ['invalid derivative',filing(purchase,{derivative:row('A',null,0,{derivative:true})})],
  ['contradictory derivative side',filing(purchase,{derivative:row('P',1,0,{derivative:true,side:'D'})})],
  ['duplicate shares',filing(row('A',1,2).replace('</transactionAmounts>',field('transactionShares',3)+'</transactionAmounts>'))],
  ['extra closing tag',filing(purchase.replace('</transactionShares>','</transactionShares></transactionShares>'))],
  ['unknown element prefix',filing(purchase.replaceAll('nonDerivativeTransaction','sec:nonDerivativeTransaction'))],
  ['missing purchase price',filing(row('P',2,null)+row('S',2,1))],
  ['blank sale price',filing(row('S',3,' '))],
  ['nondecimal award price',filing(row('A',3,'0x10'))],
  ['negative price',filing(row('G',3,-1))],
  ['duplicate issuer',duplicateIssuer],
];
for (const [reason, fixture] of bad) {
  test('A filing cannot pass with ' + reason, async t => {
    const result = await reader(t,[fixture])();
    assert.equal(result.partial,true);
    assert.equal(result.cluster_summary.filings_parsed,0);
    assert.equal(result.cluster_summary.filings_unavailable,1);
    assert.equal(isCacheablePayload(result),false);
    assert.equal(result.verdict,'REVIEW');
    assert.deepEqual(result.insider_trades,[]);
  });
}

test('Parsed data is isolated by exact source bytes, issuer, and form and reused without sharing rows',async t=>{
  const files=[filing(row('P',3,'1.005'))];
  const read=reader(t,files);
  const a=await read();
  a.insider_trades[0].name='changed';
  a.insider_trades[0].reporting_owner_names.length=0;
  const b=await read({transactionType:'P'});
  assert.equal(b.insider_trades[0].name,'Sample Owner');
  assert.deepEqual(b.insider_trades[0].reporting_owner_names,['Sample Owner']);
  files[0]=filing(row('P',5,'1.005'));
  assert.equal((await read()).cluster_summary.open_market_buy_usd,5.03);
  files[0].xml=files[0].xml.replace('1652044','1045810');
  assert.equal((await read()).partial,true);
  files[0]=filing(row('P',6,'1.005'),{form:'4/A'});
  assert.equal((await read()).partial,true);
  files[0]=filing(row('P',3,'1.005'));
  assert.equal((await read()).cluster_summary.open_market_buy_usd,3.02);
});
