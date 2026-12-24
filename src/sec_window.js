import {parseXml} from './sec_transactions.js';

// EDGAR's Atom feed declares ISO-8859-1. The filing XML and other
// providers keep their own encoding. Inspect the declaration only.
const UTF8_FATAL_DEC = new TextDecoder('utf-8', { fatal: true });
const UTF8_HEADER_DEC = new TextDecoder();
const LATIN1_DEC = new TextDecoder('iso-8859-1');

export function decodeAtom(bytes) {
  const header = UTF8_HEADER_DEC.decode(bytes.subarray(0, 160));
  return /^<\?xml\s+[^?>]*\bencoding\s*=\s*['"]iso-8859-1['"]/i.test(header)
    ? LATIN1_DEC.decode(bytes) : UTF8_FATAL_DEC.decode(bytes);
}
function reject() { throw new Error('Invalid SEC Atom filing feed.'); }
function one(parent,name) {
  const nodes=parent.children.filter(n=>n.name===name);
  if (nodes.length!==1 || nodes[0].children.length) reject();
  return nodes[0];
}
function stamp(node) {
  const date=one(node,'updated').text.trim();
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(date) ||
      Number(date.slice(11,13))>23 || !Number.isFinite(Date.parse(date)) || new Date(date.slice(0,10)).toISOString().slice(0,10)!==date.slice(0,10)) reject();
  return date;
}
const index=/^(?:https:\/\/www\.sec\.gov)?(\/Archives\/edgar\/data\/([1-9]\d{0,9})\/(\d{18})\/(\d{10}-\d{2}-\d{6})-index\.html?)$/;
const feedTags=new Set(['title','link','id','author','updated','entry']);
const entryTags=new Set(['title','link','summary','updated','category','id']);

// One accession appears under several reporting owners and its issuer. Read
// the whole bounded page before selecting a filing so an issuer link wins even
// when it follows the user's requested number of unique accessions.
export function filingWindow(xml) {
  const doc=parseXml(xml,true);
  const feed=doc.children[0];
  if (doc.children.length!==1 || feed.name!=='feed' || feed.text.trim() ||
      feed.attrs.xmlns!=='http://www.w3.org/2005/Atom' ||
      feed.children.some(n=>!feedTags.has(n.name))) reject();
  const asOf=Date.parse(stamp(feed));
  if (asOf>Date.now()+300_000) reject();
  // Do not read a partial feed or a foreign namespace as a clean window.
  for (const node of [feed,...feed.children,...feed.children.flatMap(n=>n.children)]) {
    if (node.attrs.xmlns!==undefined && node.attrs.xmlns!==feed.attrs.xmlns) reject();
    if (['partial','truncated','error'].some(key=>Object.hasOwn(node.attrs,key))) reject();
  }
  const entries=feed.children.filter(n=>n.name==='entry');
  if (!entries.length || entries.length>100) reject();
  const unique=new Map();
  const times=new Map();
  for (const entry of entries) {
    if (entry.text.trim() || entry.children.some(n=>!entryTags.has(n.name)||n.children.length)) reject();
    const {href,rel='alternate'}=one(entry,'link').attrs;
    if (rel!=='alternate') reject();
    const match=typeof href==='string' && index.exec(href);
    if (!match || match[3]!==match[4].replaceAll('-','')) reject();
    const accession=match[4], cik=match[2].padStart(10,'0');
    const form=one(entry,'category').attrs.term;
    if (!['4','4/A'].includes(form) ||
        one(entry,'id').text.trim()!=='urn:tag:sec.gov,2008:accession-number='+accession) reject();
    const title=one(entry,'title').text.trim();
    const role=/\((\d{10})\)\s+\((Issuer|Reporting)\)$/.exec(title);
    if (!role || role[1]!==cik || !title.startsWith(form+' - ')) reject();
    const updated=stamp(entry);
    if (Date.parse(updated)>asOf || (times.has(accession) && times.get(accession)!==updated)) reject();
    times.set(accession,updated);
    const issuer=role[2]==='Issuer';
    const prev=unique.get(accession);
    if (prev && (prev.form!==form || (issuer && prev.issuer && prev.cik!==cik))) reject();
    const reporting=prev?.reporting ?? new Set();
    if (!issuer) reporting.add(cik);
    if (!prev || issuer) unique.set(accession,{accession,cik,issuer,form,reporting,url:'https://www.sec.gov'+match[1]});
  }
  const filings=[...unique.values()].sort((a,b)=>Date.parse(times.get(b.accession))-Date.parse(times.get(a.accession)));
  return {filings,atom_entries:entries.length,newest_entry_at:times.get(filings[0].accession)};
}

export function validWindowHit(data,limit) {
  const {scan,rows}=data ?? {};
  if (data?.partial!==false || !Array.isArray(rows) || !rows.length || rows.length>limit ||
      scan?.complete!==true || scan.filings_requested!==limit || scan.filings_checked!==limit ||
      !Number.isInteger(scan.atom_entries) || !Number.isInteger(scan.unique_filings) ||
      scan.atom_entries>100 || scan.atom_entries<scan.unique_filings || scan.unique_filings<limit ||
      scan.with_purchases!==rows.length || !Number.isInteger(scan.amendments_checked) ||
      scan.amendments_checked<0 || scan.amendments_checked>limit ||
      !Number.isFinite(Date.parse(scan.checked_at)) || !Number.isFinite(Date.parse(scan.newest_entry_at))) return false;
  const seen=new Set();
  for(const row of rows) {
    const link=typeof row?.filing_url==='string' && index.exec(row.filing_url);
    if (!link || !row.filing_url.startsWith('https://www.sec.gov/') || link[4]!==row.accession ||
        link[3]!==row.accession.replaceAll('-','') || seen.has(row.accession) ||
        !['4','4/A'].includes(row.form_type) || row.transaction_code!=='P' ||
        !Number.isFinite(row.total_usd) || row.total_usd<0 || !Number.isInteger(row.purchase_transactions) ||
        row.purchase_transactions<1 || !Array.isArray(row.securities) || row.securities.length!==row.security_count ||
        !row.security_count || !Array.isArray(row.reporting_owner_names) || !row.reporting_owner_names.length) return false;
    seen.add(row.accession);
  }
  return true;
}
