import test from 'node:test';
import assert from 'node:assert/strict';
import { parseXml } from './src/sec_transactions.js';
import { purchaseFiling } from './src/sec_submission.js';

const accession = '0001234567-26-000012';
const issuer = '0001111111';
const owner = '0002222222';
const expected = { accession, form:'4', cik:issuer };
const val = (key, value) => value === null ? '' : '<'+key+'><value>'+value+'</value></'+key+'>';
const trade = ({ code='P', side=code==='S' ? 'D' : 'A', security='Class A', qty=10, price=100,
  date='2026-12-10', derivative=false } = {}) => {
  const tag = derivative ? 'derivativeTransaction' : 'nonDerivativeTransaction';
  return '<'+tag+'>'+val('securityTitle',security)+val('transactionDate',date)+
    '<transactionCoding><transactionCode>'+code+'</transactionCode></transactionCoding><transactionAmounts>'+
    val('transactionShares',qty)+val('transactionPricePerShare',price)+val('transactionAcquiredDisposedCode',side)+
    '</transactionAmounts></'+tag+'>';
};
const attachment = ['<DOCUMENT>','<TYPE>EX-24','<SEQUENCE>2','<FILENAME>exhibit.htm','<TEXT>',
  '<html><p>Power of attorney</p></html>','</TEXT>','</DOCUMENT>'];
function filing({ body=trade(), derivatives='', form='4', joint=false, exhibit=false }={}) {
  const owners = [[owner,'A &amp; B','Director']];
  if (joint) owners.push(['0003333333','Second Owner','CEO']);
  const xml = '<ownershipDocument><documentType>'+form+'</documentType>'+
    '<issuer><issuerCik>'+Number(issuer)+'</issuerCik><issuerName>Test &#38; Co</issuerName><issuerTradingSymbol>EXAMPLE</issuerTradingSymbol></issuer>'+
    owners.map(([id,name,role]) => '<reportingOwner><reportingOwnerId><rptOwnerCik>'+id+'</rptOwnerCik><rptOwnerName>'+
      name+'</rptOwnerName></reportingOwnerId><reportingOwnerRelationship><officerTitle>'+role+
      '</officerTitle></reportingOwnerRelationship></reportingOwner>').join('')+
    '<nonDerivativeTable>'+body+'</nonDerivativeTable><derivativeTable>'+derivatives+'</derivativeTable></ownershipDocument>';
  return ['<SEC-DOCUMENT>'+accession+'.txt : 20261214','<SEC-HEADER>'+accession+'.hdr.sgml : 20261214',
    '<ACCEPTANCE-DATETIME>20261214183414','ACCESSION NUMBER:\t'+accession,'CONFORMED SUBMISSION TYPE: '+form,
    'PUBLIC DOCUMENT COUNT: '+(exhibit ? 2 : 1),
    ...[...owners].reverse().flatMap(([id]) => ['REPORTING-OWNER:', '\tCENTRAL INDEX KEY: '+id]),
    'ISSUER:', '\tCENTRAL INDEX KEY: '+issuer,'</SEC-HEADER>', '<DOCUMENT>', '<TYPE>'+form,
    '<SEQUENCE>1','<FILENAME>primary.xml','<DESCRIPTION>FORM '+form,'<TEXT>','<XML>',
    '<?xml version="1.0"?>',xml,'</XML>','</TEXT>','</DOCUMENT>',...(exhibit ? attachment : []),'</SEC-DOCUMENT>'].join('\n');
}

test('Atom attributes remain data and XML text is decoded exactly once', () => {
  const xml = '<feed xmlns="urn:atom"><entry><link __proto__="x" href="a&amp;b&amp;amp;c"/></entry></feed>';
  const link = parseXml(xml,true).children[0].children[0].children[0];
  assert.equal(Object.getPrototypeOf(link.attrs),null);
  assert.equal(link.attrs.__proto__,'x');
  assert.equal(link.attrs.href,'a&b&amp;c');
  assert.equal(Object.hasOwn(parseXml(xml).children[0],'attrs'),false);
  assert.throws(() => parseXml('<link href="a" href="b"/>',true));
});

test('The same joint filing can be indexed under any reporting owner or the issuer', () => {
  const input = filing({joint:true,exhibit:true,form:'4/A'}).replaceAll('\n','\r\n');
  const identity = { ...expected, form:'4/A' };
  const result = purchaseFiling(input,identity);
  for (const cik of [owner,'0003333333']) assert.deepEqual(purchaseFiling(input,{...identity,cik}),result);
  assert.equal(result.form_type,'4/A');
  assert.equal(result.accession,accession);
  assert.equal(result.issuer_cik,issuer);
  assert.equal(result.issuer_name,'Test & Co');
  assert.equal(result.insider_name,'A & B / Second Owner');
  assert.equal(result.insider_role,'Joint filing');
  assert.deepEqual(result.reporting_owner_names,['A & B','Second Owner']);
  assert.equal(result.total_usd,1000);
  assert.equal(result.purchase_transactions,1);
});

test('Aggregate P amounts once across dates. Never include comments, derivative P or non-P rows', () => {
  const body = '<!--'+trade()+'-->'+trade({date:'2026-12-11',price:'1.005',qty:1})+
    trade({price:'1.005',qty:1})+trade({code:'S'})+trade({code:'G',price:null});
  const result = purchaseFiling(filing({body,derivatives:trade({derivative:true})}),expected);
  assert.equal(result.purchase_transactions,2);
  assert.equal(result.shares_bought,2);
  assert.equal(result.price_per_share_usd,1.01);
  assert.equal(result.total_usd,2.01);
  assert.equal(result.transaction_date,'');
  assert.deepEqual(result.transaction_dates,['2026-12-10','2026-12-11']);
  assert.equal(result.security_title,'Class A');
  assert.equal(result.mixed_security_classes,false);
});

test('Different security classes retain individual quantities and prices', () => {
  const result = purchaseFiling(filing({body:trade()+trade({security:'Preferred B',qty:'1.25',price:'8'})}),expected);
  assert.equal(result.security_count,2);
  assert.equal(result.mixed_security_classes,true);
  assert.equal(result.security_title,null);
  assert.equal(result.shares_bought,null);
  assert.equal(result.price_per_share_usd,null);
  assert.equal(result.total_usd,1010);
  assert.deepEqual(result.securities.map(r=>[r.security_title,r.shares_bought,r.price_per_share_usd]),[['Class A',10,100],['Preferred B',1.25,8]]);
});

test('Valid sales, holdings or derivative-only filings are nonmatches', () => {
  for (const input of [filing({body:trade({code:'S'})}), filing({body:'',derivatives:trade({derivative:true})}),
    filing({body:'<nonDerivativeHolding>'+val('securityTitle','Class A')+'</nonDerivativeHolding>'})]) {
    assert.equal(purchaseFiling(input,expected),null);
  }
});

const valid = filing();
const mutations = [
  ['wrong accession in request',valid,{accession:'0001234567-26-000013'}],
  ['unrelated Atom CIK',valid,{cik:'0009999999'}],
  ['issuer link carrying a reporting CIK',valid,{cik:owner,issuer:true}],
  ['reporting link carrying an issuer CIK',valid,{issuer:false}],
  ['wrong requested form',valid,{form:'4/A'}],
  ['not Form 4',filing({form:'5'}),{form:'5'}],
  ['inconsistent accession',valid.replace(accession+'.hdr','0001234567-26-000019.hdr')],
  ['invalid header date',valid.replaceAll(' : 20261214',' : 20260230')],
  ['missing header accession',valid.replace('ACCESSION NUMBER:', 'NO ACCESSION:')],
  ['inconsistent submission type',valid.replace('TYPE: 4','TYPE: 5')],
  ['file count mismatch',valid.replace('COUNT: 1','COUNT: 2')],
  ['conflicting header CIK',valid.replace('KEY: '+owner,'KEY: 4444444')],
  ['duplicate owner identity',filing({joint:true}).replaceAll('0003333333',owner)],
  ['wrong document type',valid.replace('<TYPE>4','<TYPE>4/A')],
  ['mismatched XML form',valid.replace('<documentType>4','<documentType>5')],
  ['mismatched issuer',valid.replace('<issuerCik>1111111','<issuerCik>1111112')],
  ['no owner',valid.replace(/<reportingOwner>.*?<\/reportingOwner>/,'')],
  ['missing name',valid.replace('A &amp; B','')],
  ['wrong issuer name shape',valid.replace('Test &#38; Co','<value>Test</value>')],
  ['duplicate ticker',valid.replace('<issuerTradingSymbol>','<issuerTradingSymbol>OTHER</issuerTradingSymbol><issuerTradingSymbol>')],
  ['truncated wrapper',valid.slice(0,-3)],
  ['second ownership document',valid.replace('</ownershipDocument>','</ownershipDocument><ownershipDocument/>')],
  ['XML only',valid.split('<XML>')[1].split('</XML>')[0]],
  ['HTML error page', '<html>'+valid+'</html>'],
  ['duplicate primary',filing({exhibit:true}).replace('<TYPE>EX-24','<TYPE>4')],
  ['ownership data hidden in attachment',filing({exhibit:true}).replace('Power of attorney','<ownershipDocument/>')],
  ['invalid exhibit',filing({exhibit:true}).replace('</TEXT>\n</DOCUMENT>\n</SEC-DOCUMENT>','</SEC-DOCUMENT>')],
  ['empty ownership tables',filing({body:''})],
  ['missing security title',filing({body:trade({security:null})})],
  ['missing transaction date',filing({body:trade({date:null})})],
  ['missing shares',filing({body:trade({qty:null})})],
  ['one malformed trade among valid purchases',filing({body:trade()+trade({price:null})})],
  ['missing side',filing({body:trade({side:null})})],
  ['wrong side',filing({body:trade({side:'D'})})],
];
for (const [description, input, changes] of mutations) {
  test('Reject '+description+' before returning a purchase or empty result', () => {
    assert.throws(() => purchaseFiling(input,{...expected,...changes}), /SEC (filing|submission)/);
  });
}
