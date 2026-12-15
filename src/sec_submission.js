import { ownershipFiling, purchaseTotals } from './sec_transactions.js';

function invalid() { throw new Error('SEC submission unavailable or inconsistent.'); }
function paddedCik(value) {
  if (!/^\d{1,10}$/.test(value) || !Number(value)) invalid();
  return value.padStart(10, '0');
}

function identity(header, expected) {
  let accession, form, issuer, party, count;
  const owners = [];
  for (const raw of header) {
    const line = raw.trim();
    if (/^ACCESSION NUMBER:/i.test(line)) {
      if (accession) invalid();
      accession = line.slice(line.indexOf(':') + 1).trim();
      if (accession !== expected.accession) invalid();
    } else if (/^CONFORMED SUBMISSION TYPE:/i.test(line)) {
      if (form) invalid();
      form = line.slice(line.indexOf(':') + 1).trim();
      if (form !== expected.form) invalid();
    } else if (/^PUBLIC DOCUMENT COUNT:/i.test(line)) {
      if (count || !/^PUBLIC DOCUMENT COUNT:\s*[1-9]\d*$/i.test(line)) invalid();
      count = Number(line.split(':')[1]);
    } else if (/^(ISSUER|REPORTING-OWNER):$/i.test(line)) {
      if (party) invalid();
      party = line.toUpperCase();
    } else if (/^CENTRAL INDEX KEY:/i.test(line)) {
      if (!party) invalid();
      const id = paddedCik(line.slice(line.indexOf(':') + 1).trim());
      if (party === 'ISSUER:') {
        if (issuer) invalid();
        issuer = id;
      } else owners.push(id);
      party = null;
    } else if (/^<\/?(?:SEC-HEADER|SEC-DOCUMENT|DOCUMENT|TEXT|XML)>/i.test(line)) invalid();
  }
  // The accession identifies the document, not necessarily the issuer. Atom
  // links for a single filing can be indexed under a reporting owner's CIK.
  if (party || !accession || !form || !issuer || !owners.length ||
      (expected.cik !== issuer && !owners.includes(expected.cik))) invalid();
  if ((expected.issuer === true && expected.cik !== issuer) ||
      (expected.issuer === false && !owners.includes(expected.cik))) invalid();
  // Cross-check even the reporting-owner links displaced by an issuer URL.
  for (const cik of expected.reporting ?? []) if (!owners.includes(cik)) invalid();
  return { issuer, owners, count };
}

// The EDGAR complete submission has line-delimited SGML wrappers around the
// primary XML and optional attachments. Never search an exhibit for trades.
function readSubmission(text, expected) {
  if (typeof text !== 'string' || typeof expected?.accession !== 'string' ||
      !/^\d{10}-\d\d-\d{6}$/.test(expected.accession) || !['4','4/A'].includes(expected.form) ||
      typeof expected.cik !== 'string' || expected.cik !== paddedCik(expected.cik)) invalid();
  const lines = text.trim().split(/\r?\n/);
  let pos = 0;
  function next() {
    while (pos < lines.length && !lines[pos].trim()) pos++;
    return lines[pos++]?.trim() ?? '';
  }
  function requireLine(value) {
    if (next() !== value) invalid();
  }
  function until(close) {
    const start = pos;
    while (pos < lines.length && lines[pos].trim() !== close) pos++;
    if (pos === lines.length) invalid();
    const body = lines.slice(start, pos);
    pos++;
    return body;
  }
  const doc = /^<SEC-DOCUMENT>(\d{10}-\d\d-\d{6})\.txt\s*:\s*(\d{8})$/.exec(next());
  const header = /^<SEC-HEADER>(\d{10}-\d\d-\d{6})\.hdr\.sgml\s*:\s*(\d{8})$/.exec(next());
  if (!doc || !header || doc[1] !== expected.accession || header[1] !== doc[1] || header[2] !== doc[2]) invalid();
  const day = doc[2].slice(0,4) + '-' + doc[2].slice(4,6) + '-' + doc[2].slice(6);
  if (!Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10) !== day) invalid();
  const { issuer, owners, count } = identity(until('</SEC-HEADER>'), expected);
  let xml;
  let documents = 0;
  for (;;) {
    const marker = next();
    if (marker === '</SEC-DOCUMENT>') break;
    if (marker !== '<DOCUMENT>') invalid();
    const type = /^<TYPE>(\S+)$/.exec(next())?.[1];
    const sequence = /^<SEQUENCE>([1-9]\d*)$/.exec(next())?.[1];
    const file = /^<FILENAME>([^<>]+)$/.exec(next())?.[1];
    documents++;
    if (!type || Number(sequence) !== documents || !file) invalid();
    const desc = next();
    if (desc.startsWith('<DESCRIPTION>')) requireLine('<TEXT>');
    else if (desc !== '<TEXT>') invalid();
    if (documents === 1) {
      if (type !== expected.form || !/\.xml$/i.test(file)) invalid();
      requireLine('<XML>');
      xml = until('</XML>').join('\n');
      requireLine('</TEXT>');
    } else {
      if (!/^(?:EX-\d+[\w.-]*|GRAPHIC)$/i.test(type)) invalid();
      const attachment = until('</TEXT>');
      if (!attachment.some(line => line.trim()) ||
          attachment.some(line => /<\/?(?:DOCUMENT|SEC-DOCUMENT|XML|ownershipDocument)\b/i.test(line))) invalid();
    }
    requireLine('</DOCUMENT>');
  }
  if (!xml || pos !== lines.length || (count && documents !== count)) invalid();
  return { issuer, ...ownershipFiling(xml, issuer, expected.form, owners) };
}

export function purchaseFiling(text, expected) {
  const { issuer, issuerName, ticker, names, title, rows } = readSubmission(text, expected);
  if (rows.some(r => !r.side || !r.securityTitle)) invalid();
  const purchases = rows.filter(r => r.table === 'non_derivative' && r.code === 'P');
  if (!purchases.length) return null;
  const classes = new Map();
  for (const trade of purchases) {
    if (!classes.has(trade.securityTitle)) classes.set(trade.securityTitle, []);
    classes.get(trade.securityTitle).push(trade);
  }
  const securities = Array.from(classes, ([security_title, group]) => ({
    security_title, purchase_transactions:group.length, ...purchaseTotals(group),
  }));
  // Round dollars once at the filing level. Blending units or prices across
  // securities would create an average that no security actually traded at.
  const mixed = securities.length > 1;
  const totals = mixed ? purchaseTotals(purchases) : securities[0];
  return {
    accession:expected.accession, form_type:expected.form,
    ticker, issuer_name:issuerName, issuer_cik:issuer,
    insider_name:names.join(' / '), insider_role:title, reporting_owner_names:names,
    transaction_code:'P', transaction_date:totals.transaction_date, transaction_dates:totals.transaction_dates,
    purchase_transactions:purchases.length, total_usd:totals.total_usd,
    shares_bought:mixed ? null : totals.shares_bought,
    price_per_share_usd:mixed ? null : totals.price_per_share_usd,
    security_title:mixed ? null : securities[0].security_title,
    mixed_security_classes:mixed, security_count:securities.length, securities,
  };
}
