/** Deterministic EU/Global Statutory Compliance Engines v3.1 (Single-Pass XML, AABB Sweep EUDR, Full BFSG/DSGVO). */

import { assertSafePublicHttpUrl, createConcurrencyGate, csvSafeCell, fetchJson, findTagEnd, foldAsciiLower, forEachOpenTag, isValidLlmsTxt, parseBlockedAiBots, plainFile, readTagAttr, safeFetchText, safeStr, stripTagBlockLinear, stripTemplateKeepingScripts } from './utils.js';

const EARTH_RADIUS_M = 6_371_008.8;
const SQ_M_PER_HA = 10_000;
const EUDR_POLYGON_THRESHOLD_HA = 4.0;
const EUDR_MIN_DECIMALS = 6;
const MAX_EUDR_VERTICES = 10_000;
const MAX_EPC_AMOUNT_EUR = 999_999_999.99;
const MAX_SAFE_CENTS = BigInt(Number.MAX_SAFE_INTEGER);
const RAD_PER_DEG = Math.PI / 180;
const IBAN_RE = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
const BIC_RE = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/;
const UBL_HEADER_CUT_RE = /<(?:[a-z0-9_-]+:)?(?:orderreference|billingreference|additionaldocumentreference|contractdocumentreference|accountingsupplierparty|accountingcustomerparty|paymentmeans|invoiceline|creditnoteline)[\s>]/;
const SITE_TIMEOUT_MS = 5000;
const TRACKERS = [
  ['Google Analytics / GTM', /googletagmanager\.com|google-analytics\.com/i],
  ['Meta Pixel', /connect\.facebook\.net/i],
  ['TikTok Pixel', /analytics\.tiktok\.com/i],
  ['Hotjar', /static\.hotjar\.com/i],
];

function stripXmlComments(xml) {
  const s = String(xml || '');
  if (!s.includes('<!--')) return s;
  let out = '', pos = 0;
  while (pos < s.length) {
    const open = s.indexOf('<!--', pos);
    if (open < 0) { out += s.slice(pos); break; }
    const close = s.indexOf('-->', open + 4);
    if (close < 0) { out += s.slice(pos); break; }
    out += s.slice(pos, open);
    pos = close + 3;
  }
  return out;
}
function replaceCdata(xml, escape) {
  const s = String(xml || '');
  if (!s.includes('<![CDATA[')) return s;
  let out = '', pos = 0;
  while (pos < s.length) {
    const open = s.indexOf('<![CDATA[', pos);
    if (open < 0) { out += s.slice(pos); break; }
    const close = s.indexOf(']]>', open + 9);
    if (close < 0) { out += s.slice(pos); break; }
    out += s.slice(pos, open);
    const body = s.slice(open + 9, close);
    out += escape ? body.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') : body;
    pos = close + 3;
  }
  return out;
}
const validXmlCode = n => n === 9 || n === 10 || n === 13 ||
  (n >= 32 && n <= 0xd7ff) || (n >= 0xe000 && n <= 0xfffd) || (n >= 0x10000 && n <= 0x10ffff);
const XML_NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeXmlEntities = (str) => {
  const s = safeStr(str);
  if (!s.includes('&')) return s;
  return s.replace(/&(?:(amp|lt|gt|quot|apos)|#[xX]([0-9a-fA-F]+)|#(\d+));/g, (m, name, hex, dec) => {
    if (name) return XML_NAMED_ENTITIES[name];
    const cp = hex ? parseInt(hex, 16) : Number(dec);
    if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return m;
    return String.fromCodePoint(cp);
  });
};

function isValidIbanMod97(iban) {
  if (!IBAN_RE.test(iban)) return false;
  const rearr = iban.slice(4) + iban.slice(0, 4);
  let rem = 0;
  for (let i = 0; i < rearr.length; i++) {
    const code = rearr.charCodeAt(i);
    if (code >= 48 && code <= 57) rem = (rem * 10 + (code - 48)) % 97;
    else { const v = code - 55; rem = (rem * 100 + v) % 97; }
  }
  return rem === 1;
}

/** Linear-time, ReDoS-safe XML attribute matcher for schemeID / ID = "<value>". */
function hasXmlIdAttr(tagLower, targetVal) {
  const tLen = targetVal.length;
  const len = tagLower.length;
  for (const attr of ['schemeid', 'id']) {
    const aLen = attr.length;
    let pos = 0;
    while ((pos = tagLower.indexOf(attr, pos)) !== -1) {
      const prev = pos > 0 ? tagLower.charCodeAt(pos - 1) : 32;
      const boundary = prev <= 32 || prev === 58; // whitespace or ':'
      let i = pos + aLen;
      if (boundary) {
        while (i < len && tagLower.charCodeAt(i) <= 32) i++;
        if (i < len && tagLower.charCodeAt(i) === 61) { // '='
          i++;
          while (i < len && tagLower.charCodeAt(i) <= 32) i++;
          const q = i < len ? tagLower.charCodeAt(i) : 0;
          if ((q === 34 || q === 39) && tagLower.slice(i + 1, i + 1 + tLen) === targetVal && tagLower.charCodeAt(i + 1 + tLen) === q) {
            return true;
          }
        }
      }
      pos += aLen;
    }
  }
  return false;
}

/** Linear-time, ReDoS-safe XML element slice extractor using pre-lowercased string. */
function findElementSlice(xml, lower, localName, attrFilter = '') {
  const target = foldAsciiLower(localName);
  const tLen = target.length;
  const attrTarget = attrFilter ? foldAsciiLower(attrFilter) : '';
  const isNameChar = (c) => (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45 || c === 95;
  const matchTag = (idx, isClose) => {
    const minIdx = isClose ? 1 : 0;
    if (idx <= minIdx) return -1;
    const prev = lower[idx - 1];
    const after = lower[idx + tLen];
    const okAfter = after === '>' || after === ' ' || after === '\t' || after === '\n' || after === '\r' || (!isClose && after === '/');
    if (!okAfter) return -1;
    if (isClose ? prev === '/' : prev === '<') return isClose ? (lower[idx - 2] === '<' ? idx - 2 : -1) : idx - 1;
    if (prev !== ':') return -1;
    const stop = Math.max(minIdx, idx - 24);
    for (let k = idx - 2; k >= stop; k--) {
      if (isClose ? (lower[k] === '/' && lower[k - 1] === '<') : lower[k] === '<') return isClose ? k - 1 : k;
      if (!isNameChar(lower.charCodeAt(k))) return -1;
    }
    return -1;
  };

  let pos = 0;
  while (pos < lower.length) {
    const idx = lower.indexOf(target, pos);
    if (idx < 0) return null;
    const lt = matchTag(idx, false);
    if (lt < 0) { pos = idx + tLen; continue; }
    const gt = findTagEnd(lower, idx + tLen);
    if (gt < 0) return null;
    if (attrTarget && !hasXmlIdAttr(lower.slice(lt, gt), attrTarget)) { pos = gt + 1; continue; }
    if (lower[gt - 1] === '/') return '';
    let depth = 1, scan = gt + 1;
    while (scan < lower.length && depth > 0) {
      const next = lower.indexOf(target, scan);
      if (next < 0) return null;
      const clt = matchTag(next, true);
      if (clt >= scan) {
        if (--depth === 0) return xml.slice(gt + 1, clt);
        scan = next + tLen;
        continue;
      }
      const olt = matchTag(next, false);
      if (olt >= scan) {
        const ogt = findTagEnd(lower, next + tLen);
        if (ogt < 0) return null;
        if (lower[ogt - 1] !== '/') depth += 1;
        scan = ogt + 1;
        continue;
      }
      scan = next + tLen;
    }
    return null;
  }
  return null;
}

/** Linear O(n) XML element matcher for namespaced localName tags (returns openTag + body slices). */
function findLocalElementsLinear(xml, lower, localLower, bodyRequired = true) {
  const tLen = localLower.length;
  const isNameChar = (c) => (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45 || c === 95 || c === 46;
  const matchTag = (idx, isClose) => {
    const minIdx = isClose ? 1 : 0;
    if (idx <= minIdx) return -1;
    const prev = lower[idx - 1];
    const after = lower[idx + tLen];
    const okAfter = after === '>' || after === ' ' || after === '\t' || after === '\n' || after === '\r' || (!isClose && after === '/');
    if (!okAfter) return -1;
    if (isClose ? prev === '/' : prev === '<') return isClose ? (lower[idx - 2] === '<' ? idx - 2 : -1) : idx - 1;
    if (prev !== ':') return -1;
    const stop = Math.max(minIdx, idx - 24);
    for (let k = idx - 2; k >= stop; k--) {
      if (isClose ? (lower[k] === '/' && lower[k - 1] === '<') : lower[k] === '<') return isClose ? k - 1 : k;
      if (!isNameChar(lower.charCodeAt(k))) return -1;
    }
    return -1;
  };
  const out = [];
  const lastGt = xml.lastIndexOf('>');
  if (lastGt < 0) return out;
  let pos = 0;
  while (pos < lastGt) {
    const idx = lower.indexOf(localLower, pos);
    if (idx < 0 || idx >= lastGt) break;
    const lt = matchTag(idx, false);
    if (lt < 0) { pos = idx + tLen; continue; }
    const gt = findTagEnd(xml, lt);
    if (gt < 0) { pos = idx + tLen; continue; }
    const openTag = xml.slice(lt, gt + 1);
    if (!bodyRequired) {
      out.push({ openTag, body: '' });
      pos = gt + 1;
      continue;
    }
    if (xml.charCodeAt(gt - 1) === 47) { pos = gt + 1; continue; }
    let cPos = gt + 1;
    let closeLt = -1;
    let closeGt = -1;
    while (cPos < lastGt) {
      const cIdx = lower.indexOf(localLower, cPos);
      if (cIdx < 0 || cIdx >= lastGt) break;
      const clt = matchTag(cIdx, true);
      if (clt >= gt + 1) {
        const cgt = xml.indexOf('>', cIdx + tLen);
        if (cgt < 0) break;
        closeLt = clt;
        closeGt = cgt;
        break;
      }
      cPos = cIdx + tLen;
    }
    if (closeLt < 0) break;
    out.push({ openTag, body: xml.slice(gt + 1, closeLt) });
    pos = closeGt + 1;
  }
  return out;
}

const slicePair = (xml, lower) => ({ xml, lower: lower ?? foldAsciiLower(xml) });
function extractBlock(ctx, names, attrFilter = '') {
  if (!ctx?.xml) return { xml: '', lower: '' };
  for (const name of names) {
    const found = findElementSlice(ctx.xml, ctx.lower, name, attrFilter);
    if (found !== null) return slicePair(found);
  }
  return { xml: '', lower: '' };
}
function extractTag(ctx, names, attrFilter = '') {
  const raw = extractBlock(ctx, names, attrFilter).xml;
  if (!raw) return '';
  return decodeXmlEntities(replaceCdata(raw, false).replace(/<[^>]*>/g, ' ').replace(/[<>]/g, ' ')).replace(/\s+/g, ' ').trim();
}
function parseCentsBigInt(rawStr) {
  const neg = rawStr.startsWith('-');
  const body = neg ? rawStr.slice(1) : rawStr;
  const dot = body.indexOf('.');
  const wholeRaw = dot < 0 ? body : body.slice(0, dot);
  const fracRaw = dot < 0 ? '' : body.slice(dot + 1);
  if (fracRaw.length > 2 && /[1-9]/.test(fracRaw.slice(2))) return null;
  const wholeTrim = wholeRaw.replace(/^0+/, '') || '0';
  if (wholeTrim.length > 14) return null;
  const frac = fracRaw.slice(0, 2).padEnd(2, '0');
  const absCents = BigInt(wholeTrim) * 100n + BigInt(frac);
  if (absCents > MAX_SAFE_CENTS) return null;
  return neg ? -absCents : absCents;
}
function formatCentsComma(c) {
  const neg = c < 0n;
  const abs = neg ? -c : c;
  return `${neg ? '-' : ''}${abs / 100n},${String(abs % 100n).padStart(2, '0')}`;
}
function parseStrictAmount(raw) {
  const s = String(raw || '').trim();
  if (!s) return { present: false, raw: '', value: NaN, cents: null, badFormat: false };
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) return { present: true, raw: s, value: NaN, cents: null, badFormat: true };
  const exactCents = parseCentsBigInt(s);
  return { present: true, raw: s, value: Number(s), cents: exactCents, badFormat: exactCents === null };
}

// Structural preflight. This deliberately does not claim full schema validation.
function invoiceRoot(xml) {
  const stack = [];
  const singletons = new Set();
  const unique = key => {
    if (singletons.has(key)) return false;
    singletons.add(key);
    return true;
  };
  let root = '', cursor = 0;
  while (cursor < xml.length) {
    const start = xml.indexOf('<', cursor);
    if (!stack.length && xml.slice(cursor, start < 0 ? xml.length : start).trim()) return '';
    if (start < 0) break;
    const end = findTagEnd(xml, start + 1);
    if (end < 0) return '';
    const token = xml.slice(start + 1, end);
    cursor = end + 1;
    if (!root && /^\?[\w.-]+(?:\s[\s\S]*)?\?$/.test(token) && !token.includes('<')) continue;
    const name = /^\/?([\w.:-]+)(?=[\s/]|$)/.exec(token)?.[1];
    if (!name || token.includes('<')) return '';
    if (token.startsWith('/')) {
      if (stack.pop() !== name || token.trimEnd() !== '/' + name) return '';
    } else {
      if (!stack.length && root) return '';
      if (!root) root = name.split(':').pop().toLowerCase();
      // Check identity at the document level only. Lines and supporting
      // documents can legitimately have their own IDs, dates and amounts.
      const field = name.split(':').pop().toLowerCase();
      const parent = stack.at(-1)?.split(':').pop().toLowerCase();
      const cii = root === 'crossindustryinvoice';
      const header = cii ? parent === 'exchangeddocument' : stack.length === 1;
      if (header && ['id','issuedate','issuedatetime','invoicetypecode','creditnotetypecode','typecode'].includes(field)) {
        if (!unique(field.endsWith('typecode') ? 'document-type' : field)) return '';
      }
      if (['exchangeddocument','accountingsupplierparty','accountingcustomerparty','sellertradeparty','buyertradeparty',
        'applicableheadertradesettlement','legalmonetarytotal','specifiedtradesettlementheadermonetarysummation',
        'documentcurrencycode','invoicecurrencycode','payeefinancialaccount','payeepartycreditorfinancialaccount'].includes(field) &&
        !unique(field)) return '';
      if ((parent === 'payeefinancialaccount' || parent === 'payeepartycreditorfinancialaccount') &&
        ['id','ibanid'].includes(field) && !unique('bank-account')) return '';
      if (stack.length >= 128) return '';
      if (!token.endsWith('/')) stack.push(name);
    }
  }
  return stack.length || !singletons.has('id') ? '' : root;
}

function isCalendarDate(text) {
  const iso = text.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  const value = new Date(iso + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(+value) && value.toISOString().startsWith(iso);

}

/** 20A. Deterministic EN 16931 E-Invoice Validator (XRechnung 3.0.2 / ZUGFeRD / Factur-X / Peppol BIS 3.0). */
export function validateEinvoiceXml(xmlRaw) {
  const xml = replaceCdata(stripXmlComments((typeof xmlRaw === 'string' ? xmlRaw : '').trim()), true);
  if (!xml || !xml.startsWith('<')) return { valid: false, syntax: 'UNKNOWN', errors: ['Input is not valid XML'], warnings: [], invoice: null };
  for (const [, ref] of xml.matchAll(/&#(x[\da-f]+|\d+);/gi)) {
    if (!validXmlCode(Number(/^x/i.test(ref) ? '0'+ref : ref))) {
      return { valid:false, syntax:'UNKNOWN', errors:['Invalid XML character reference.'], warnings:[], invoice:null };
    }
  }
  const doc = slicePair(xml);
  const root = invoiceRoot(xml);
  const isUbl = root === 'invoice' || root === 'creditnote';
  const isCii = root === 'crossindustryinvoice';
  const syntax = isUbl ? 'UBL_2.1' : isCii ? 'CII_D16B' : 'UNKNOWN';
  if (syntax === 'UNKNOWN') {
    return {
      valid: false,
      profile_detected: 'UNKNOWN',
      syntax: 'UNKNOWN',
      error_count: 1,
      warning_count: 0,
      errors: ['EN16931-SYNTAX: Check XML structure. Expected one complete UBL Invoice, CreditNote or CII CrossIndustryInvoice.'],
      warnings: [],
      invoice: null,
      epc_girocode_payload: '',
      validation_scope: 'Selected XML, field and amount checks only. Full profile conformance requires independent validation.',
      datev_extf_csv: '',
      invoice_review_csv: '',
    };
  }
  const errors = [], warnings = [];

  const headerScope = isCii ? extractBlock(doc, ['ExchangedDocument']) : (() => {
    const cut = doc.lower.search(UBL_HEADER_CUT_RE);
    return cut >= 0 ? { xml: xml.slice(0, cut), lower: doc.lower.slice(0, cut) } : doc;
  })();
  const ctxBlock = extractBlock(doc, ['ExchangedDocumentContext']);
  const customizationId = isCii ? extractTag(extractBlock(ctxBlock, ['GuidelineSpecifiedDocumentContextParameter']), ['ID']) : extractTag(headerScope, ['CustomizationID']);
  const invoiceNumber = extractTag(headerScope, ['ID']);
  const issueDate = isCii ? extractTag(extractBlock(headerScope, ['IssueDateTime']), ['DateTimeString']) : extractTag(headerScope, ['IssueDate']);
  const dueDate = extractTag(doc, ['DueDate', 'DueDateDateTime']);
  const settlement = isCii ? extractBlock(doc, ['ApplicableHeaderTradeSettlement']) : doc;
  const currency = extractTag(settlement, ['DocumentCurrencyCode', 'InvoiceCurrencyCode']).toUpperCase();
  const buyerReference = extractTag(doc, ['BuyerReference']);

  const seller = extractBlock(doc, ['AccountingSupplierParty', 'SellerTradeParty']);
  const buyer = extractBlock(doc, ['AccountingCustomerParty', 'BuyerTradeParty']);
  const sellerName = extractTag(seller, ['RegistrationName', 'Name']);
  const buyerName = extractTag(buyer, ['RegistrationName', 'Name']);
  const sellerVatBlock = isCii ? (extractBlock(seller, ['SpecifiedTaxRegistration'], 'VA').xml ? extractBlock(seller, ['SpecifiedTaxRegistration'], 'VA') : extractBlock(seller, ['SpecifiedTaxRegistration'])) : extractBlock(seller, ['PartyTaxScheme']);
  const sellerVat = isCii ? extractTag(sellerVatBlock, ['ID']) : extractTag(sellerVatBlock, ['CompanyID']);
  const sellerCountry = extractTag(seller, ['IdentificationCode', 'CountryID']);
  const buyerCountry = extractTag(buyer, ['IdentificationCode', 'CountryID']);

  const totals = extractBlock(settlement, ['LegalMonetaryTotal', 'SpecifiedTradeSettlementHeaderMonetarySummation']);
  const taxHeader = isCii ? totals : extractBlock(doc, ['TaxTotal']);
  const taxAccountingCurrency = extractTag(isCii ? settlement : headerScope, ['TaxCurrencyCode']).toUpperCase();
  const netP = parseStrictAmount(extractTag(totals, ['TaxExclusiveAmount', 'TaxBasisTotalAmount']));
  const ciiTaxMatches = isCii ? findLocalElementsLinear(totals.xml, totals.lower, 'taxtotalamount', true) : [];
  if (ciiTaxMatches.length > 1) {
    const codes = ciiTaxMatches.map(({ openTag }) => readTagAttr(openTag, 'currencyid', true)?.toUpperCase());
    if (codes.length !== 2 || !taxAccountingCurrency || currency === taxAccountingCurrency ||
      !codes.includes(currency) || !codes.includes(taxAccountingCurrency)) errors.push('TAX: Ambiguous tax amounts.');
  }
  if (isUbl) {
    const amounts = findLocalElementsLinear(taxHeader.xml, taxHeader.lower, 'taxamount', false);
    const unit = amounts.length ? readTagAttr(amounts[0].openTag, 'currencyid', true) : null;
    if (unit && unit !== currency) errors.push('TAX: Check the tax currency.');
    const primary = taxHeader.xml.split(/<(?:[\w.-]+:)?TaxSubtotal\b/i)[0];
    if ((primary.match(/<(?:[\w.-]+:)?TaxAmount\b/gi) || []).length > 1) errors.push('TAX: Duplicate tax amount.');
  }
  const ciiTaxRaw = ciiTaxMatches.length > 1
    ? (ciiTaxMatches.find(({ openTag }) => {
      const code = readTagAttr(openTag, 'currencyid', true);
      return code === null || code.toUpperCase() === currency;
    })?.body ?? '')
    : extractTag(taxHeader, ['TaxAmount', 'TaxTotalAmount']);
  const taxP = parseStrictAmount(isCii ? ciiTaxRaw : extractTag(taxHeader, ['TaxAmount', 'TaxTotalAmount']));
  const grossP = parseStrictAmount(extractTag(totals, ['TaxInclusiveAmount', 'GrandTotalAmount']));
  const payableP = parseStrictAmount(extractTag(totals, ['PayableAmount', 'DuePayableAmount']));
  const prepaidP = parseStrictAmount(extractTag(totals, ['PrepaidAmount', 'TotalPrepaidAmount']));
  const roundingP = parseStrictAmount(extractTag(totals, ['PayableRoundingAmount', 'RoundingAmount']));
  const netTotal = netP.value;
  const taxTotal = taxP.present ? taxP.value : 0;
  const prepaid = prepaidP.present ? prepaidP.value : 0;
  const rounding = roundingP.present ? roundingP.value : 0;
  const grossTotal = grossP.value;
  const netCents = netP.cents;
  const taxCents = taxP.present ? taxP.cents : 0n;
  const prepaidCents = prepaidP.present ? prepaidP.cents : 0n;
  const roundingCents = roundingP.present ? roundingP.cents : 0n;
  const grossCents = grossP.cents;
  const payableCents = payableP.cents;
  const expectedDueCents = grossCents !== null && prepaidCents !== null && roundingCents !== null
    ? grossCents - prepaidCents + roundingCents
    : null;
  const amountDue = payableP.value;
  const moneyFields = new Set();
  for (const [, name] of totals.xml.matchAll(/<(?:[\w.-]+:)?(TaxExclusiveAmount|TaxInclusiveAmount|PayableAmount|GrandTotalAmount|DuePayableAmount|TotalPrepaidAmount|TaxBasisTotalAmount|PrepaidAmount|PayableRoundingAmount|RoundingAmount)(?=[\s/>])/gi)) {
    const field = name.toLowerCase();
    if (moneyFields.has(field)) { errors.push('TOTALS: Duplicate monetary total.'); break; }
    moneyFields.add(field);
  }
  let currencyMismatch = false;
  const totalsLastGt = totals.xml.lastIndexOf('>');
  for (let p = 0; p < totalsLastGt;) {
    const lt = totals.xml.indexOf('<', p);
    if (lt === -1 || lt >= totalsLastGt) break;
    const gt = findTagEnd(totals.xml, lt);
    if (gt === -1) { p = lt + 1; continue; }
    const c1 = totals.xml.charCodeAt(lt + 1);
    if (c1 !== 47 && c1 !== 33 && c1 !== 63) {
      const openTag = totals.xml.slice(lt, gt + 1);
      const code = readTagAttr(openTag, 'currencyid', true);
      if (code !== null) {
        let nameEnd = lt + 1;
        while (nameEnd < gt && totals.xml.charCodeAt(nameEnd) > 32 && totals.xml.charCodeAt(nameEnd) !== 47) nameEnd++;
        const rawTag = totals.xml.slice(lt + 1, nameEnd);
        const colon = rawTag.lastIndexOf(':');
        const localTag = (colon >= 0 ? rawTag.slice(colon + 1) : rawTag).toLowerCase();
        if (code !== currency && !(isCii && localTag === 'taxtotalamount' && taxAccountingCurrency && code.toUpperCase() === taxAccountingCurrency)) {
          currencyMismatch = true;
          break;
        }
      }
    }
    p = gt + 1;
  }
  if (currencyMismatch) {
    errors.push('CURRENCY: Inconsistent currency in invoice totals. Review the amounts before exporting.');
  }
  if (!taxP.present) warnings.push('No tax total supplied. Calculations assume zero tax.');
  const creditNote = root === 'creditnote' || extractTag(headerScope, isCii ? ['TypeCode'] : ['InvoiceTypeCode', 'CreditNoteTypeCode']) === '381';

  const payeeAcct = extractBlock(settlement, ['PayeeFinancialAccount', 'PayeePartyCreditorFinancialAccount']);
  const rawIban = extractTag(payeeAcct, ['IBANID', 'ID']).replace(/\s+/g, '').toUpperCase();
  const iban = IBAN_RE.test(rawIban) ? rawIban : '';
  const finInst = extractBlock(settlement, ['PayeeSpecifiedCreditorFinancialInstitution', 'FinancialInstitutionBranch']);
  const rawBic = extractTag(finInst, ['BICID', 'ID']).replace(/\s+/g, '').toUpperCase();
  const bic = BIC_RE.test(rawBic) ? rawBic : '';

  const isXRechnung = /xrechnung/i.test(customizationId);
  const isFacturX = /factur-x|zugferd|en16931/i.test(customizationId);
  const errRules = [
    [!invoiceNumber, 'BR-02: Missing mandatory Invoice Number (BT-1).'],
    [!isCalendarDate(issueDate), 'BR-03: Missing or invalid Issue Date (BT-2).'],
    [!/^[A-Z]{3}$/.test(currency), 'BR-05: Missing or invalid ISO-4217 DocumentCurrencyCode (BT-5).'],
    [!sellerName, 'BR-06: Missing mandatory Seller Name (BT-27).'],
    [!buyerName, 'BR-07: Missing mandatory Buyer Name (BT-44).'],
    [[netP, taxP, grossP, payableP, prepaidP, roundingP].some(p => p.badFormat), 'BR-NUM: Invalid numeric amount syntax (EN 16931 requires dot-decimal numbers).'],
    [!Number.isFinite(grossTotal) || grossTotal < 0 || (grossCents !== null && grossCents < 0n), 'BR-14: Missing or unsupported invoice total. This preview supports non-negative totals.'],
    [!Number.isFinite(amountDue), 'BR-15: Missing or invalid amount due (BT-115).'],
    [amountDue < 0 || prepaid < 0 || (payableCents !== null && payableCents < 0n) || (prepaidCents !== null && prepaidCents < 0n), 'This preview does not support negative prepayments or a negative balance.'],
    [!netP.present, 'BR-13: Missing mandatory Net / TaxExclusiveAmount (BT-109).'],
    [netP.present && netCents !== null && taxCents !== null && grossCents !== null && netCents + taxCents !== grossCents, `BR-CO-15: Arithmetic mismatch — Net (${netP.raw || netTotal}) + Tax (${taxP.present ? taxP.raw : '0'}) != Gross (${grossP.raw || grossTotal}).`],
    [payableP.present && (payableCents === null || expectedDueCents === null || payableCents !== expectedDueCents), 'BR-CO-16: Amount due must equal gross less prepayment plus rounding.'],
    [isXRechnung && !buyerReference, 'BR-DE-15: XRechnung requires BuyerReference / Leitweg-ID (BT-10).'],
  ];
  for (const [cond, msg] of errRules) if (cond) errors.push(msg);
  if (!sellerCountry) warnings.push('BR-09: Seller Country Code (BT-40) not detected.');
  if (!buyerCountry) warnings.push('BR-11: Buyer Country Code (BT-55) not detected.');
  if (isXRechnung && !iban) warnings.push('BR-DE-23: No SEPA IBAN detected in PayeeFinancialAccount.');
  if (iban && !isValidIbanMod97(iban)) warnings.push('BR-IBAN-MOD97: Payee IBAN failed ISO 7064 Mod-97 checksum.');
  if (!customizationId) warnings.push('BR-01: Specification identifier (BT-24 CustomizationID) missing.');

  const epc = !errors.length && !creditNote && payableP.present && iban && isValidIbanMod97(iban) &&
    currency === 'EUR' && amountDue > 0 && amountDue <= MAX_EPC_AMOUNT_EUR
    ? ['BCD', '002', '1', 'SCT', bic, (sellerName || 'Vendor').slice(0, 70), iban, `EUR${amountDue.toFixed(2)}`, '', '', invoiceNumber.slice(0, 140)].join('\n')
    : '';
  // A review worksheet does not determine account numbers or exchange rates.
  const reviewRow = !errors.length ? [
    grossCents !== null ? formatCentsComma(grossCents) : grossTotal.toFixed(2).replace('.', ','), creditNote ? 'H' : 'S', csvSafeCell(currency, 3),
    csvSafeCell(issueDate, 10), csvSafeCell(invoiceNumber, 128), csvSafeCell(sellerName, 256),
    payableCents !== null ? formatCentsComma(payableCents) : (Number.isFinite(amountDue) ? amountDue.toFixed(2).replace('.', ',') : ''),
  ].join(';') : '';

  return {
    valid: errors.length === 0,
    profile_detected: isXRechnung ? 'XRechnung (DE EN 16931)' : isFacturX ? 'ZUGFeRD / Factur-X / EN 16931' : syntax,
    syntax, error_count: errors.length, warning_count: warnings.length, errors, warnings,
    invoice: {
      invoice_number: invoiceNumber, issue_date: issueDate, due_date: dueDate, currency, buyer_reference: buyerReference,
      seller_name: sellerName, seller_vat: sellerVat, seller_country: sellerCountry, buyer_name: buyerName, buyer_country: buyerCountry,
      net_total: Number.isFinite(netTotal) ? netTotal : null, tax_total: Number.isFinite(taxTotal) ? taxTotal : null,
      amount_due: Number.isFinite(amountDue) ? amountDue : null,
      prepaid_amount: prepaid, rounding_amount: rounding, credit_note: creditNote,
      gross_total: Number.isFinite(grossTotal) ? grossTotal : null, iban, bic,
    },
    epc_girocode_payload: epc,
    validation_scope: 'Selected XML, field and amount checks only. Full profile conformance requires independent validation.',
    datev_extf_csv: '',
    invoice_review_csv: reviewRow ? 'Gross;Debit/Credit;Currency;Date;Invoice;Seller;Amount due\n' + reviewRow : '',
  };
}

const isValidLonLat = (pt) => Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number' && Number.isFinite(pt[0]) && Number.isFinite(pt[1]) && Math.abs(pt[0]) <= 180 && Math.abs(pt[1]) <= 90;

function ringSignedAreaRad(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [lon1, lat1] = ring[i], [lon2, lat2] = ring[i + 1];
    let dLon = lon2 - lon1;
    if (dLon > 180) dLon -= 360; else if (dLon < -180) dLon += 360;
    sum += dLon * RAD_PER_DEG * (2 + Math.sin(lat1 * RAD_PER_DEG) + Math.sin(lat2 * RAD_PER_DEG));
  }
  return (-sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2;
}

const _f64Buf = new Float64Array(1);
const _u64Buf = new BigUint64Array(_f64Buf.buffer);
function f64ToDyadic(x) {
  if (x === 0) return [0n, 0];
  _f64Buf[0] = x;
  const bits = _u64Buf[0];
  const sign = bits >> 63n ? -1n : 1n;
  const exp = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & 0xfffffffffffffn;
  return exp === 0 ? [sign * frac, -1074] : [sign * (0x10000000000000n | frac), exp - 1075];
}
function exactOrientSign(p, q, r) {
  const [p0m, p0e] = f64ToDyadic(p[0]), [p1m, p1e] = f64ToDyadic(p[1]);
  const [q0m, q0e] = f64ToDyadic(q[0]), [q1m, q1e] = f64ToDyadic(q[1]);
  const [r0m, r0e] = f64ToDyadic(r[0]), [r1m, r1e] = f64ToDyadic(r[1]);
  const minE = Math.min(p0e, p1e, q0e, q1e, r0e, r1e);
  const p0 = p0m << BigInt(p0e - minE), p1 = p1m << BigInt(p1e - minE);
  const q0 = q0m << BigInt(q0e - minE), q1 = q1m << BigInt(q1e - minE);
  const r0 = r0m << BigInt(r0e - minE), r1 = r1m << BigInt(r1e - minE);
  const v = (q1 - p1) * (r0 - q0) - (q0 - p0) * (r1 - q1);
  return v === 0n ? 0 : v > 0n ? 1 : 2;
}
// Adaptive exact orient2d: 2ns float64 filter outside error band, exact IEEE-754 BigInt dyadic sign inside (and on subnormal products).
const orient = (p, q, r) => {
  const a = (q[1] - p[1]) * (r[0] - q[0]);
  const b = (q[0] - p[0]) * (r[1] - q[1]);
  const v = a - b;
  const sum = Math.abs(a) + Math.abs(b);
  if (sum >= 1e-290 && Math.abs(v) > sum * 1e-13) return v > 0 ? 1 : 2;
  return exactOrientSign(p, q, r);
};
const onSegment = (p, q, r) =>
  q[0] <= Math.max(p[0], r[0]) && q[0] >= Math.min(p[0], r[0]) &&
  q[1] <= Math.max(p[1], r[1]) && q[1] >= Math.min(p[1], r[1]);
function segmentsIntersect(a, b, c, d) {
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  return (o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0 && o1 !== o2 && o3 !== o4)
    || (o1 === 0 && onSegment(a, c, b)) || (o2 === 0 && onSegment(a, d, b))
    || (o3 === 0 && onSegment(c, a, d)) || (o4 === 0 && onSegment(c, b, d));
}

/** AABB X-axis sweep-line self-intersection check with strict work-budget + Y-interval pruning + 180-deg backtrack check. */
function hasSelfIntersection(ring, budget = null) {
  const n = ring.length - 1;
  if (n < 4) return false;
  // Detect 180-degree adjacent-edge backtrack spikes in O(n) exact arithmetic before sweep-line.
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[i + 1], c = ring[((i + 1) % n) + 1];
    if (orient(a, b, c) === 0 && (onSegment(a, c, b) || onSegment(b, a, c))) return true;
  }
  const edges = Array.from({ length: n });
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[i + 1];
    edges[i] = { i, a, b, minX: a[0] < b[0] ? a[0] : b[0], maxX: a[0] > b[0] ? a[0] : b[0], minY: a[1] < b[1] ? a[1] : b[1], maxY: a[1] > b[1] ? a[1] : b[1] };
  }
  edges.sort((u, v) => u.minX - v.minX);
  for (let u = 0; u < n; u++) {
    const e1 = edges[u];
    for (let v = u + 1; v < n; v++) {
      const e2 = edges[v];
      if (e2.minX > e1.maxX) break;
      if (budget && --budget.left < 0) return 'budget_exceeded';
      if (Math.max(e1.minY, e2.minY) > Math.min(e1.maxY, e2.maxY)) continue;
      const diff = Math.abs(e1.i - e2.i);
      if (diff <= 1 || diff === n - 1) continue;
      if (segmentsIntersect(e1.a, e1.b, e2.a, e2.b)) return true;
    }
  }
  return false;
}

function countDecimals(num) {
  if (typeof num !== 'number' || !Number.isFinite(num)) return 0;
  const s = Math.abs(num) < 1e-6 && num !== 0 ? num.toFixed(10).replace(/0+$/, '') : String(num);
  const idx = s.indexOf('.');
  return idx < 0 ? 0 : s.length - idx - 1;
}

function repairRing(rawRing) {
  const clean = [];
  for (const pt of rawRing) {
    if (!isValidLonLat(pt)) continue;
    const [lon, lat] = pt;
    const prev = clean[clean.length - 1];
    if (!prev || prev[0] !== lon || prev[1] !== lat) clean.push([...pt]);
  }
  if (clean.length >= 3) {
    const [f, l] = [clean[0], clean[clean.length - 1]];
    if (f[0] !== l[0] || f[1] !== l[1]) clean.push([...f]);
    if (ringSignedAreaRad(clean) < 0) clean.reverse();
  }
  return clean;
}

function checkRing(rawOuter, errs, warns, fixes, hole, budget = null) {
  if (!Array.isArray(rawOuter)) {
    errs.push('TRACES-EMPTY: Missing polygon coordinates.');
    return { fixedOuter: [], areaHa: 0 };
  }
  if (rawOuter.length < 4) errs.push('TRACES-VERTICES: Polygon ring requires at least 4 coordinates.');
  if (rawOuter.some((p) => !isValidLonLat(p))) { errs.push('TRACES-CRS: Coordinate is non-numeric or exceeds WGS84 lon [-180,180] / lat [-90,90].'); return { fixedOuter: [], areaHa: 0 }; }
  const [first, last] = [rawOuter[0], rawOuter[rawOuter.length - 1]];
  const wasUnclosed = Boolean(first && last && (first[0] !== last[0] || first[1] !== last[1]));
  if (wasUnclosed) { errs.push('TRACES-UNCLOSED: Polygon ring is not closed (first != last).'); fixes.push('Closed polygon ring'); }
  if (rawOuter.some((p) => countDecimals(p[0]) < EUDR_MIN_DECIMALS || countDecimals(p[1]) < EUDR_MIN_DECIMALS)) {
    warns.push('TRACES-PRECISION: Some coordinates serialize with <6 decimal digits (verify GPS survey precision).');
  }
  const closedRaw = wasUnclosed ? [...rawOuter, first] : rawOuter;
  if (closedRaw.length >= 4 && (ringSignedAreaRad(closedRaw) < 0) !== hole) {
    errs.push('RFC7946-WINDING: Incorrect polygon ring direction.');
    fixes.push(hole ? 'Oriented interior ring clockwise' : 'Oriented exterior ring counterclockwise');
  }
  const fixedOuter = repairRing(rawOuter);
  if (hole) fixedOuter.reverse();
  const distinctVertices = new Set(fixedOuter.slice(0, -1).map((p) => `${p[0]},${p[1]}`)).size;
  const areaHa = fixedOuter.length >= 4 ? Math.abs(ringSignedAreaRad(fixedOuter)) / SQ_M_PER_HA : 0;
  if (distinctVertices < 3 || areaHa <= 0) errs.push('TRACES-DEGENERATE: Polygon has fewer than 3 distinct non-collinear vertices or zero area.');
  else {
    const si = hasSelfIntersection(fixedOuter, budget);
    if (si === 'budget_exceeded') errs.push('TRACES-LIMIT: Split this plot for a more detailed topology check.');
    else if (si) errs.push('TRACES-SELF-INTERSECT: Polygon boundary has self-intersecting or overlapping edges.');
  }
  return { fixedOuter, areaHa };
}

// A hole must be strictly inside the shell and disjoint from other holes.
// Exact orient2d ray-casting (immune to float64 division drift).
function inside(pt, ring) {
  const y = pt[1];
  let hit = false;
  for (let i = 1; i < ring.length; i++) {
    const p = ring[i - 1], q = ring[i];
    const b = p[1], d = q[1];
    if ((b > y) !== (d > y)) {
      const o = orient(p, q, pt);
      if (b < d ? o === 2 : o === 1) hit = !hit;
    }
  }
  return hit;
}

function ringBounds(ring) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return [minX, maxX, minY, maxY];
}

function boxesDisjoint(a, b) {
  return a[1] < b[0] || b[1] < a[0] || a[3] < b[2] || b[3] < a[2];
}

function ringsIntersect(a, b, budget = null) {
  const na = a.length - 1;
  const nb = b.length - 1;
  if (na <= 0 || nb <= 0) return false;
  const edges = [];
  for (let i = 0; i < na; i++) {
    const p = a[i], q = a[i + 1];
    edges.push({ g: 0, a: p, b: q, minX: p[0] < q[0] ? p[0] : q[0], maxX: p[0] > q[0] ? p[0] : q[0], minY: p[1] < q[1] ? p[1] : q[1], maxY: p[1] > q[1] ? p[1] : q[1] });
  }
  for (let i = 0; i < nb; i++) {
    const p = b[i], q = b[i + 1];
    edges.push({ g: 1, a: p, b: q, minX: p[0] < q[0] ? p[0] : q[0], maxX: p[0] > q[0] ? p[0] : q[0], minY: p[1] < q[1] ? p[1] : q[1], maxY: p[1] > q[1] ? p[1] : q[1] });
  }
  const k = edges.length;
  edges.sort((u, v) => u.minX - v.minX);
  for (let u = 0; u < k; u++) {
    const e1 = edges[u];
    const maxX1 = e1.maxX;
    const minY1 = e1.minY;
    const maxY1 = e1.maxY;
    const g1 = e1.g;
    for (let v = u + 1; v < k; v++) {
      const e2 = edges[v];
      if (e2.minX > maxX1) break;
      if (budget && --budget.left < 0) return 'budget_exceeded';
      if (e2.g === g1) continue;
      if (Math.max(minY1, e2.minY) > Math.min(maxY1, e2.maxY)) continue;
      if (segmentsIntersect(e1.a, e1.b, e2.a, e2.b)) return true;
    }
  }
  return false;
}

function disjointShells(a, b, budget) {
  if (boxesDisjoint(ringBounds(a), ringBounds(b))) return true;
  if (budget.left < 0) return false;
  if (inside(a[0], b) || inside(b[0], a)) return false;
  return ringsIntersect(a, b, budget) === false;
}

function checkPolygon(poly, errors, warnings, fixes, budget) {
  const rings = [];
  const bounds = [];
  let area = 0;
  if (!Array.isArray(poly) || !poly.length) {
    errors.push('TRACES-EMPTY: Polygon needs an exterior ring.');
    return null;
  }
  for (const raw of poly) {
    const hole = rings.length > 0;
    const { fixedOuter: ring, areaHa } = checkRing(raw, errors, warnings, fixes, hole, budget);
    if (ring.length < 4 || areaHa <= 0 || budget.left < 0) return null;
    const ringBox = ringBounds(ring);
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const other = rings[rIdx];
      if (rIdx > 0 && boxesDisjoint(ringBox, bounds[rIdx])) continue;
      const hit = ringsIntersect(ring, other, budget);
      if (hit === 'budget_exceeded') {
        errors.push('TRACES-LIMIT: Split this plot for a more detailed topology check.');
        return null;
      }
      const invalid = (rIdx === 0 ? !inside(ring[0], other) : inside(ring[0], other) || inside(other[0], ring))
        || hit;
      if (invalid) {
        errors.push('TRACES-INTERIOR: An interior ring crosses, overlaps or lies outside its plot.');
        return null;
      }
    }
    rings.push(ring);
    bounds.push(ringBox);
    area += hole ? -areaHa : areaHa;
  }
  if (rings.length > 1) warnings.push('Interior rings retained and excluded from area. Check destination support before filing.');
  return { rings, area };
}

/** 20B. Deterministic EU EUDR TRACES-NT GeoJSON Validator & Auto-Repairer. */
export function validateAndRepairEudrGeoJson(input) {
  let obj = input;
  if (typeof input === 'string') {
    try { obj = JSON.parse(input); }
    catch { return { valid_original: false, errors: ['Invalid JSON payload'], repaired_geojson: null }; }
  }
  if (!obj || typeof obj !== 'object') return { valid_original: false, errors: ['GeoJSON root must be an object'], repaired_geojson: null };
  const features = obj.type === 'FeatureCollection' ? (Array.isArray(obj.features) ? obj.features : []) : obj.type === 'Feature' ? [obj] : obj.type && obj.coordinates ? [{ type: 'Feature', properties: {}, geometry: obj }] : [];
  if (!features.length) return { valid_original: false, errors: ['No valid GeoJSON Feature or Geometry found'], repaired_geojson: null };

  let vertexCount = 0, totalErrors = 0, totalAreaHa = 0;
  const diagnostics = [], repairedFeatures = [], budget = { left: 500000 };
  for (let idx = 0; idx < features.length; idx++) {
    const feat = features[idx];
    const geom = feat?.geometry && typeof feat.geometry === 'object' ? feat.geometry : {};
    const props = feat?.properties && typeof feat.properties === 'object' ? { ...feat.properties } : {};
    const errs = [], warns = [], fixes = [];
    let areaHa = 0, repairedGeom = geom;

    if (geom.type === 'Point') {
      vertexCount += 1;
      if (vertexCount > MAX_EUDR_VERTICES) return { valid_original: false, errors: ['Too many vertices.'], repaired_geojson: null };
      const pt = geom.coordinates;
      if (!isValidLonLat(pt)) errs.push('TRACES-CRS: Point coordinates must be finite numbers within WGS84 bounds [-180..180, -90..90].');
      else {
        if (countDecimals(pt[0]) < EUDR_MIN_DECIMALS || countDecimals(pt[1]) < EUDR_MIN_DECIMALS) warns.push('TRACES-PRECISION: Point serializes with <6 decimal digits.');
        const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' || typeof v === 'boolean') ? String(v) : '');
        const declaredHa = parseFloat(safeStr(props.Area ?? props.area_ha ?? 0));
        const cattle = /^cattle$/i.test((safeStr(props.commodity) || safeStr(props.Commodity)).trim());
        if (!cattle && Number.isFinite(declaredHa) && declaredHa > EUDR_POLYGON_THRESHOLD_HA) errs.push(`TRACES-4HA: Declared area (${declaredHa} ha) exceeds 4 ha. Supply a polygon or confirm the cattle exception.`);
        repairedGeom = { type: 'Point', coordinates: [...pt] };
      }
    } else if (geom.type === 'Polygon' || geom.type === 'MultiPolygon') {
      const polys = geom.type === 'Polygon' ? [geom.coordinates] : Array.isArray(geom.coordinates) ? geom.coordinates : [];
      const fixedPolys = [];
      if (!polys.length) errs.push('TRACES-EMPTY: Empty MultiPolygon.');
      for (const poly of polys) {
        vertexCount += Array.isArray(poly) ? poly.reduce((n, r) => n + (Array.isArray(r) ? r.length : 0), 0) : 0;
        if (vertexCount > MAX_EUDR_VERTICES) return { valid_original: false, errors: [`TRACES-LIMIT: Exceeded maximum vertex cap (${MAX_EUDR_VERTICES}).`], repaired_geojson: null };
        const checked = checkPolygon(poly, errs, warns, fixes, budget);
        if (checked) {
          if (fixedPolys.some(([shell]) => !disjointShells(shell, checked.rings[0], budget))) {
            errs.push('TRACES-OVERLAP: Review overlapping or complex MultiPolygon boundaries.');
            break;
          }
          fixedPolys.push(checked.rings);
          areaHa += checked.area;
        }
      }
      repairedGeom = geom.type === 'Polygon' ? { type: 'Polygon', coordinates: fixedPolys[0] || [] } : { type: 'MultiPolygon', coordinates: fixedPolys };
    } else {
      const geomTypeLabel = typeof geom.type === 'string' && geom.type ? geom.type : 'UNKNOWN';
      errs.push(`TRACES-GEOM: Unsupported geometry type "${geomTypeLabel}" (must be Point, Polygon, or MultiPolygon).`);
    }
    totalErrors += errs.length;
    totalAreaHa += areaHa;
    const areaRounded = Math.round(areaHa * 1000) / 1000;
    const safePropStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' || typeof v === 'boolean') ? String(v) : '');
    const plotName = safePropStr(props.ProducerName) || safePropStr(props.name) || `Plot #${idx + 1}`;
    const geomTypeOut = typeof geom.type === 'string' && geom.type ? geom.type : 'UNKNOWN';
    diagnostics.push({ feature_index: idx, plot_name: plotName, geometry_type: geomTypeOut, computed_area_ha: areaRounded, traces_compliant_before_repair: errs.length === 0, errors: errs, warnings: warns, auto_fixes_applied: fixes });
    repairedFeatures.push({ type: 'Feature', ...(feat?.id != null ? { id: feat.id } : {}), properties: { ...props, computed_area_ha: areaRounded }, geometry: repairedGeom });
  }
  const unresolved = diagnostics.some(d => d.errors.some(e =>
    !/^(TRACES-UNCLOSED|TRACES-VERTICES|RFC7946-WINDING):/.test(e)));
  return { valid_original: totalErrors === 0, repair_complete: !unresolved, feature_count: features.length, total_area_ha: unresolved ? null : Math.round(totalAreaHa * 1000) / 1000, total_errors_found: totalErrors, diagnostics, repaired_geojson: unresolved ? null : { type: 'FeatureCollection', features: repairedFeatures } };
}

// An outage is different from an authoritative negative TXT response.
async function emailPolicy(name, marker, signal = null) {
  for (const [provider, endpoint] of [['cloudflare', 'https://cloudflare-dns.com/dns-query'], ['google', 'https://dns.google/resolve']]) {
    const r = await fetchJson(endpoint + '?name=' + encodeURIComponent(name) + '&type=TXT', {
      headers: { accept: 'application/dns-json' }, timeoutMs: 1800, retries: 0, cfCacheTtl: 300, signal,
    });
    if (!r.ok || ![0, 3].includes(r.data?.Status) || r.data.TC || (r.data.Answer != null && !Array.isArray(r.data.Answer))) continue;
    const answers = r.data.Answer || [];
    if (answers.some(a => !a || typeof a.data !== 'string' || !a.data.trim())) continue;
    const records = answers.filter(a => a.type === 16 || a.type == null)
      .map(a => String(a?.data || '').replace(/"\s*"/g, '').replace(/^"|"$/g, '').trim()).filter(marker.test.bind(marker));
    if (records.length > 1 || (r.data.Status === 3 && records.length)) return { present: null, provider, reason: 'conflicting records' };
    return { present: records.length === 1, record: records[0] || '', provider };
  }
  return { present: null, provider: null, reason: 'lookup unavailable' };
}

/** Create shared /robots.txt and /llms.txt fetch promises when both compliance & UCP audits inspect the same origin. */
export function createSharedSiteProbes(rawUrl, signal = null, gate = null) {
  let parsed;
  try { parsed = assertSafePublicHttpUrl(rawUrl); } catch { return null; }
  const domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (domain === 'eurocompliancestudio.com' || domain === 'api.eurocompliancestudio.com') return null;
  const origin = parsed.origin;
  const run = typeof gate === 'function' ? gate : (fn) => fn();
  const robots = run(() => safeFetchText(origin + '/robots.txt', { timeoutMs: SITE_TIMEOUT_MS, maxBytes: 524_288, requireFull200: true, signal }));
  const llms = run(() => safeFetchText(origin + '/llms.txt', { timeoutMs: SITE_TIMEOUT_MS, maxBytes: 524_288, requireFull200: true, signal }));
  robots.catch(() => {});
  llms.catch(() => {});
  return { origin, robots, llms, gate: typeof gate === 'function' ? gate : null };
}

export async function auditEuSiteCompliance(rawUrl, renderOwnHomepage, shared = null, signal = null) {
  let parsed;
  try { parsed = assertSafePublicHttpUrl(rawUrl); }
  catch (err) {
    return { url: String(rawUrl || ''), error: err.message, blocked_ssrf: true, http_status: 400, compliance_score: 0, bfsg_accessibility: {}, dsgvo_privacy: {}, email_auth: {}, ai_search_geo: {}, findings: [`Invalid or forbidden target URL: ${err.message}`] };
  }
  const u = parsed.toString(), origin = parsed.origin, domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const local = renderOwnHomepage?.(u);
  const sharedHit = shared?.origin === origin ? shared : null;
  const run = typeof shared?.gate === 'function' ? shared.gate : createConcurrencyGate(4);
  const aux = (path, maxBytes = 16384) => run(() => safeFetchText(origin + path, { timeoutMs: SITE_TIMEOUT_MS, maxBytes, requireFull200: path.endsWith('.txt'), signal }));
  const [page, rob, llms, dmarc, spf] = await Promise.all([
    local?.page || run(() => safeFetchText(u, { timeoutMs: 4500, maxBytes: 512_000, signal })),
    local?.files[0] || sharedHit?.robots || aux('/robots.txt', 524288),
    local?.files[1] || sharedHit?.llms || aux('/llms.txt', 524288),
    run(() => emailPolicy('_dmarc.' + domain, /^v=DMARC1(?:;|\s|$)/i, signal)),
    run(() => emailPolicy(domain, /^v=spf1(?:\s|$)/i, signal)),
  ]);
  const ssrfHit1 = [page, rob, llms].find((r) => r?.blocked_ssrf);
  if (ssrfHit1) {
    return { url: u, domain, blocked_ssrf: true, error: ssrfHit1.error, http_status: 400, compliance_score: 0, bfsg_accessibility: {}, dsgvo_privacy: {}, email_auth: {}, ai_search_geo: {}, findings: [ssrfHit1.error || 'Redirect blocked by SSRF guard'] };
  }
  const partialResponse = r => r.headers?.has('content-range') || r.headers?.get('cf-mitigated')==='challenge';
  const received = r => r.ok && r.status===200 && !partialResponse(r);
  if (!received(page) || !page.text?.trim()) {
    return { url: u, domain, http_status: page.status, error: 'Page unavailable for analysis.', partial: true,
      compliance_score: null, bfsg_accessibility: {}, dsgvo_privacy: {}, email_auth: {}, ai_search_geo: {}, findings: [] };
  }
  // Keep <script>/<style>/<link> intact when scanning remote Google Fonts & pre-consent trackers,
  // while stripping HTML comments and inactive (including nested) <template> blocks ONLY outside raw-text <script>/<style> elements.
  const activeMarkup = stripTemplateKeepingScripts(page.text, { stripComments: true });
  // Scripts, styles, comments and templates may contain HTML snippets that are not page controls.
  const html = stripTagBlockLinear(activeMarkup, ['script', 'style']);
  const hasImpLink = /href=["'][^"']*impressum/i.test(html);
  const hasDatLink = /href=["'][^"']*(datenschutz|privacy)/i.test(html);
  const hasBarLink = /href=["'][^"']*(barrierefreiheit|accessibility)/i.test(html);
  const skippedLegal = { ok: false, status: 404, text: '' };
  const [imp, dat, bar] = await Promise.all([
    local?.legal?.imprint || (hasImpLink ? skippedLegal : aux('/impressum')),
    local?.legal?.privacy || (hasDatLink ? skippedLegal : aux('/datenschutz')),
    local?.legal?.accessibility || (hasBarLink ? skippedLegal : aux('/barrierefreiheit')),
  ]);
  const ssrfHit2 = [imp, dat, bar].find((r) => r?.blocked_ssrf);
  if (ssrfHit2) {
    return { url: u, domain, blocked_ssrf: true, error: ssrfHit2.error, http_status: 400, compliance_score: 0, bfsg_accessibility: {}, dsgvo_privacy: {}, email_auth: {}, ai_search_geo: {}, findings: [ssrfHit2.error || 'Redirect blocked by SSRF guard'] };
  }
  const htmlLow = foldAsciiLower(html);
  let hasHtmlLang = false;
  forEachOpenTag(html, 'html', (tag) => {
    const langVal = readTagAttr(tag, 'lang', true);
    if (langVal && /^[a-z]{2}/i.test(langVal)) { hasHtmlLang = true; return false; }
  }, htmlLow);
  const hasMainLandmark = /<main[\s>]|role=["']main["']/i.test(html);
  const hasH1 = /<h1[\s>]/i.test(html);
  let imgsTotal = 0;
  let imgsMissingAlt = 0;
  forEachOpenTag(html, 'img', (tag) => {
    imgsTotal++;
    if (readTagAttr(tag, 'alt', true) === null) imgsMissingAlt++;
  }, htmlLow);
  const labels = new Set();
  forEachOpenTag(html, 'label', (tag) => {
    const forId = readTagAttr(tag, 'for', true);
    if (forId) labels.add(forId);
  }, htmlLow);
  let inputsMissingLabel = 0;
  forEachOpenTag(html, 'input', (tag) => {
    const typeVal = readTagAttr(tag, 'type', true);
    if (typeVal && /^(?:hidden|submit|button)$/i.test(typeVal)) return;
    const hasAria = Boolean(readTagAttr(tag, 'aria-label', true) || readTagAttr(tag, 'aria-labelledby', true) || readTagAttr(tag, 'title', true));
    if (!hasAria && !labels.has(readTagAttr(tag, 'id', true))) inputsMissingLabel++;
  }, htmlLow);
  const hasSkipLink = /skip[- ]?to[- ]?(main|content)|zum\s+hauptinhalt/i.test(html);
  const hasGoogleFontsRemote = /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(activeMarkup);
  const preConsentTrackers = TRACKERS.filter(([, re]) => re.test(activeMarkup)).map(([name]) => name);
  const hasImpressum = hasImpLink || (received(imp) && !!imp.text?.trim());
  const hasDatenschutz = hasDatLink || (received(dat) && !!dat.text?.trim());
  const hasAccessibilityStmt = hasBarLink || (received(bar) && !!bar.text?.trim());
  // A challenge page or a truncated file cannot establish a negative.
  const plain = r => received(r) && plainFile(r);
  const hasLlmsTxt = plain(llms) && isValidLlmsTxt(llms);
  const robotsChecked = plain(rob) && (!rob.text.trim() || /^\s*(?:user-agent|sitemap)\s*:/im.test(rob.text));
  const blockedAiBots = robotsChecked ? parseBlockedAiBots(rob.text) : [];
  const unavailable = [];
  if (dmarc.present === null) unavailable.push('DMARC');
  if (spf.present === null) unavailable.push('SPF');
  for (const [label, response, found] of [
    ['robots.txt', rob, robotsChecked], ['llms.txt', llms, hasLlmsTxt], ['imprint', imp, hasImpressum],
    ['privacy', dat, hasDatenschutz], ['accessibility', bar, hasAccessibilityStmt],
  ]) {
    if (!found && (partialResponse(response) || ![404, 410].includes(response.status))) unavailable.push(label);
  }
  const observed = (label,value) => unavailable.includes(label) ? null : value;
  const findings = unavailable.map(name => name + ' could not be checked. No points deducted.');
  let score = 100;
  const rules = [
    [!hasHtmlLang, 12, 'BFSG/WCAG 3.1.1: Missing <html lang=".."> attribute.'],
    [imgsMissingAlt > 0, Math.min(15, imgsMissingAlt * 3), `BFSG/WCAG 1.1.1: ${imgsMissingAlt}/${imgsTotal} images missing alt attribute.`],
    [!hasAccessibilityStmt && !unavailable.includes('accessibility'), 10, 'BFSG/EAA: No Accessibility Statement (/barrierefreiheit or /accessibility) detected.'],
    [hasGoogleFontsRemote, 15, 'DSGVO (LG München Risk): Remote Google Fonts (fonts.googleapis.com) loaded directly in HTML.'],
    [preConsentTrackers.length > 0, 12, `§ 25 TDDDG Risk: External trackers referenced in initial HTML: ${preConsentTrackers.join(', ')}.`],
    [!hasImpressum && !unavailable.includes('imprint'), 10, '§ 5 DDG (DACH): No /impressum link detected.'],
    [!hasDatenschutz && !unavailable.includes('privacy'), 8, 'GDPR/DSGVO: No Privacy Policy (/datenschutz or /privacy) link detected.'],
    [dmarc.present === false, 8, 'Email Deliverability: Missing DNS DMARC record (_dmarc TXT).'],
    [spf.present === false, 5, 'Email Deliverability: Missing DNS SPF record.'],
    [!hasLlmsTxt && !unavailable.includes('llms.txt'), 5, 'AI-Search GEO: Missing /llms.txt file.'],
  ];
  for (const [bad, pen, msg] of rules) if (bad) { score -= pen; findings.push(msg); }

  const out = {
    url: u, domain, source: local ? 'worker-render' : 'http', partial: unavailable.length > 0, unavailable, http_status: page.status, compliance_score: Math.max(0, Math.min(100, score)),
    bfsg_accessibility: { has_html_lang: hasHtmlLang, has_main_landmark: hasMainLandmark, has_h1: hasH1, images_total: imgsTotal, images_missing_alt: imgsMissingAlt, inputs_missing_label: inputsMissingLabel, has_skip_link: hasSkipLink, has_accessibility_statement: observed('accessibility',hasAccessibilityStmt) },
    dsgvo_privacy: { remote_google_fonts_detected: hasGoogleFontsRemote, html_trackers_detected: preConsentTrackers, has_impressum: observed('imprint',hasImpressum), has_privacy_policy: observed('privacy',hasDatenschutz) },
    email_auth: { has_dmarc: dmarc.present, dmarc_record: dmarc.record ?? null, has_spf: spf.present, spf_record: spf.record ?? null, resolvers: { dmarc: dmarc.provider, spf: spf.provider } },
    ai_search_geo: { has_llms_txt: observed('llms.txt',hasLlmsTxt), blocked_ai_bots: observed('robots.txt',blockedAiBots) },
    findings,
  };
  const upstreamNoStore = !local && [page, rob, llms, imp, dat, bar].some((r) => /\b(no-store|private)\b/i.test(r?.headers?.get?.('cache-control') || ''));
  if (upstreamNoStore) Object.defineProperty(out, '__privateUpstream', { value: true, enumerable: false });
  return out;
}
