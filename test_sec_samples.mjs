// Small complete SEC fixtures. One filing can appear under several CIKs.
const stamp='2026-12-14T21:58:30-05:00';
export const accession='0000112233-26-000123';
export const index=(cik,acc=accession)=>'/Archives/edgar/data/'+cik+'/'+acc.replaceAll('-','')+'/'+acc+'-index.htm';
export function entry(cik=100,role='Issuer',acc=accession,form='4') {
  return '<entry><title>'+form+' - Sample ('+String(cik).padStart(10,'0')+') ('+role+')</title>'+
    '<link rel="alternate" href="https://www.sec.gov'+index(cik,acc)+'"/>'+
    '<updated>'+stamp+'</updated><category term="'+form+'"/>'+
    '<id>urn:tag:sec.gov,2008:accession-number='+acc+'</id></entry>';
}
export function page(items=entry()) {
  return '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><updated>'+stamp+'</updated>'+items+'</feed>';
}
const field=(k,v)=>'<'+k+'><value>'+v+'</value></'+k+'>';
export function submission({acc=accession,form='4',quantity=50,price=20,code='P'}={}) {
  const xml='<ownershipDocument><documentType>'+form+'</documentType>'+
    '<issuer><issuerCik>100</issuerCik><issuerName>Sample &amp; Co</issuerName><issuerTradingSymbol>EXAMPLE</issuerTradingSymbol></issuer>'+
    '<reportingOwner><reportingOwnerId><rptOwnerCik>101</rptOwnerCik><rptOwnerName>Sample Person</rptOwnerName></reportingOwnerId></reportingOwner>'+
    '<nonDerivativeTable><nonDerivativeTransaction>'+field('securityTitle','Class A')+field('transactionDate','2026-12-09')+
    '<transactionCoding><transactionCode>'+code+'</transactionCode></transactionCoding>'+
    '<transactionAmounts>'+field('transactionShares',quantity)+field('transactionPricePerShare',price)+
    field('transactionAcquiredDisposedCode',code==='S'?'D':'A')+'</transactionAmounts>'+
    '</nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>';
  return ['<SEC-DOCUMENT>'+acc+'.txt : 20261214','<SEC-HEADER>'+acc+'.hdr.sgml : 20261214',
    'ACCESSION NUMBER: '+acc,'CONFORMED SUBMISSION TYPE: '+form,'REPORTING-OWNER:','  CENTRAL INDEX KEY: 101',
    'ISSUER:','  CENTRAL INDEX KEY: 100','</SEC-HEADER>','<DOCUMENT>','<TYPE>'+form,'<SEQUENCE>1','<FILENAME>sample.xml',
    '<TEXT>','<XML>',xml,'</XML>','</TEXT>','</DOCUMENT>','</SEC-DOCUMENT>'].join('\n');
}
