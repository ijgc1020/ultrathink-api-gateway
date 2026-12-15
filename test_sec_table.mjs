import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {secTableScript} from './src/sec_table.js';
import {decisionKey} from './src/decision_input.js';
import {X402_ROUTE_MAP} from './src/x402.js';

const exportTable=runInNewContext(secTableScript+'\nprepareSecTable');
const source='https://www.sec.gov/Archives/edgar/data/1045810/000124382126000011/0001243821-26-000011-index.htm';
function sample() {
  return {
    engine:'demo-equity-dd',company:{name:'Company, Inc.',cik:'0001045810',ticker:'NVDA'},
    timestamp_utc:'2026-12-15T00:00:00.000Z',receipt_sha256:'a'.repeat(64),
    cluster_summary:{filings_parsed:1,filings_unavailable:0,filing_limit:5,transactions_returned:1,transactions_parsed:3},
    insider_trades:[{ticker:'NVDA',name:'Lee "J"',title:'Director',table:'non_derivative',
      transaction_type:'Sale',transaction_code:'S',transaction_shares:1,transaction_price_per_share:1.005,
      transaction_value_usd:1.01,shares_owned_after:0,transaction_date:'2026-12-09',
      filing_date:'2026-12-11',filing_url:source,filing_row:3,form_type:'4/A',acquired_disposed:'D'}],
  };
}
test('CSV keeps source positions after filtering, quoted text, real zero and pre-rounded amount',()=>{
  const result=exportTable(sample());
  assert.equal(result.sources,1);
  assert.equal(result.rows,1);
  assert.equal(result.partial,false);
  const lines=result.csv.split('\r\n');
  assert.equal(lines[0].split(',').length,27);
  assert.equal(lines.length,3);
  assert.equal(lines[2],'');
  assert.ok(lines[1].includes('"0001045810","Company, Inc."'));
  assert.ok(lines[1].includes('"4/A",3,"2026-12-09","Lee ""J"""'));
  assert.ok(lines[1].includes('1,1.005,1.01,0,"0001243821-26-000011"'));
});
test('A text field cannot create another physical row or start a spreadsheet expression',()=>{
  for(const prefix of ['=','@','+','-','\t=','\n\r@',' ＋','\uFEFF=','\u200B＠']) {
    const record=sample();
    record.insider_trades[0].name=prefix+'text';
    const result=exportTable(record).csv;
    assert.equal(result.split('\n').length,3);
    assert.ok(result.includes(',"\''));
    assert.ok(!result.includes('\t'));
  }
});
test('Legacy records may lack row number, amendment type or price',()=>{
  const r=sample(), t=r.insider_trades[0];
  delete t.filing_row;
  delete t.form_type;
  Object.assign(t,{transaction_code:'F',transaction_price_per_share:null,transaction_value_usd:null});
  r.cluster_summary.filings_unavailable=1;
  const result=exportTable(r);
  assert.ok(result.partial);
  assert.ok(result.csv.includes('"D",1,,,0,'));
  assert.ok(result.csv.includes('"partial",1,'));
});
for (const [field,value] of [
  ['filing_url',source.replace('1045810','1652044')],
  ['filing_url',source.replace('000011-index','000012-index')],
  ['filing_url',source+'?query'],
  ['transaction_value_usd',1.02],['transaction_shares','4'],['transaction_shares',0],
  ['form_type','3'],['filing_row',0],['transaction_date','2025-02-29'],
  ['acquired_disposed','A'],['table','other'],['shares_owned_after',-1],
]) test('Reject malformed exported field '+field+' ('+String(value).slice(-16)+')',()=>{
  const r=sample();
  r.insider_trades[0][field]=value;
  assert.throws(()=>exportTable(r),{code:'SEC_TABLE_INVALID'});
});
test('Distinct source positions are mandatory when given and filings cannot exceed the requested count',()=>{
  for (const update of [{filings_parsed:0},{transactions_returned:3},{filings_unavailable:5},{filing_limit:0}]) {
    const r=sample();
    Object.assign(r.cluster_summary,update);
    assert.throws(()=>exportTable(r),{code:'SEC_TABLE_INVALID'});
  }
  const r=sample();
  r.insider_trades.push({...r.insider_trades[0]});
  r.cluster_summary.transactions_returned++;
  assert.throws(()=>exportTable(r),{code:'SEC_TABLE_INVALID'});
});
test('Pre-parser cache keys cannot serve an old paid SEC report',()=>{
  for (const name of ['equity-dd','insider-trades','prediction-edge']) {
    const spec=X402_ROUTE_MAP.get('/v1/x402/'+name);
    const key=JSON.parse(decisionKey(spec,{}));
    assert.equal(key[0],name==='prediction-edge'?'paid':'paid-sec-440');
  }
});
