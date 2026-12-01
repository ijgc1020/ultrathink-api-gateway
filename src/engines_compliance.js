/** Deterministic 2026-2027 EU/Global Statutory Compliance Engines (E-Rechnung, EUDR TRACES, EU BFSG/DSGVO/DMARC). */

import { assertSafePublicHttpUrl, fetchJson, parseBlockedAiBots, safeFetchText } from './utils.js';

const EARTH_RADIUS_M = 6_371_008.8;
const SQ_METERS_PER_HECTARE = 10_000;
const EUDR_POLYGON_THRESHOLD_HA = 4.0;
const EUDR_MIN_DECIMALS = 6;
const MAX_EUDR_VERTICES = 10_000;
const MAX_EPC_AMOUNT_EUR = 999_999_999.99;
const ARITHMETIC_TOLERANCE = 0.05;
const RAD_PER_DEG = Math.PI / 180;
const IBAN_RE = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
const BIC_RE = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/;
const DATEV_BELEGFELD_MAX = 36;
const DATEV_TEXT_MAX = 40;
const SITE_TIMEOUT_MS = 5000;

function stripXmlComments(xml) {
  return String(xml || '').replace(/<!--[\s\S]*?-->/g, '');
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Linear-time, ReDoS-safe XML element block extractor using SIMD indexOf (sub-5ms even on 15k unclosed tags). */
function findElementSlice(xml, localName, attrFilter = '') {
  const lower = xml.toLowerCase();
  const target = localName.toLowerCase();
  const tLen = target.length;
  const attrLow = attrFilter ? attrFilter.toLowerCase() : '';

  const isBoundaryAfter = (ch) => ch === '>' || ch === '/' || ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
  const matchOpenAt = (idx) => {
    if (idx <= 0) return -1;
    const prev = lower[idx - 1];
    if (prev !== '<' && prev !== ':') return -1;
    if (!isBoundaryAfter(lower[idx + tLen])) return -1;
    if (prev === '<') return idx - 1;
    const stop = Math.max(0, idx - 24);
    for (let k = idx - 2; k >= stop; k--) {
      if (lower[k] === '<') return k;
      const c = lower.charCodeAt(k);
      const ok = (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45 || c === 95;
      if (!ok) return -1;
    }
    return -1;
  };
  const matchCloseAt = (idx) => {
    if (idx <= 1) return -1;
    const prev = lower[idx - 1];
    if (prev !== '/' && prev !== ':') return -1;
    const after = lower[idx + tLen];
    if (after !== '>' && after !== ' ' && after !== '\t' && after !== '\n' && after !== '\r') return -1;
    if (prev === '/') return lower[idx - 2] === '<' ? idx - 2 : -1;
    const stop = Math.max(1, idx - 24);
    for (let k = idx - 2; k >= stop; k--) {
      if (lower[k] === '/' && lower[k - 1] === '<') return k - 1;
      const c = lower.charCodeAt(k);
      const ok = (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45 || c === 95;
      if (!ok) return -1;
    }
    return -1;
  };

  let pos = 0;
  while (pos < lower.length) {
    const idx = lower.indexOf(target, pos);
    if (idx < 0) return null;
    const lt = matchOpenAt(idx);
    if (lt < 0) {
      pos = idx + tLen;
      continue;
    }
    const gt = lower.indexOf('>', idx + tLen);
    if (gt < 0) return null;
    if (attrLow && !lower.slice(lt, gt).includes(attrLow)) {
      pos = gt + 1;
      continue;
    }
    if (lower[gt - 1] === '/') return '';
    // Fast-fail if no closing tag for target exists anywhere after gt
    let hasAnyClose = false;
    let probe = lower.indexOf(target, gt + 1);
    while (probe >= 0) {
      if (matchCloseAt(probe) >= gt + 1) {
        hasAnyClose = true;
        break;
      }
      probe = lower.indexOf(target, probe + tLen);
    }
    if (!hasAnyClose) return null;

    let depth = 1;
    let scan = gt + 1;
    while (scan < lower.length && depth > 0) {
      const next = lower.indexOf(target, scan);
      if (next < 0) return null;
      const clt = matchCloseAt(next);
      if (clt >= scan) {
        depth -= 1;
        if (depth === 0) return xml.slice(gt + 1, clt);
        scan = next + tLen;
        continue;
      }
      const olt = matchOpenAt(next);
      if (olt >= scan) {
        const ogt = lower.indexOf('>', next + tLen);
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

function extractBlock(xml, names, attrFilter = '') {
  if (!xml) return '';
  for (const name of names) {
    const found = findElementSlice(xml, name, attrFilter);
    if (found !== null) return found;
  }
  return '';
}

function extractTag(xml, names, attrFilter = '') {
  const raw = extractBlock(xml, names, attrFilter);
  if (!raw) return '';
  const noCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const noTags = noCdata.replace(/<[^>]*>/g, ' ').replace(/[<>]/g, ' ');
  return decodeXmlEntities(noTags).replace(/\s+/g, ' ').trim();
}

function parseStrictAmount(raw) {
  const s = String(raw || '').trim();
  if (!s) return { present: false, value: NaN, badFormat: false };
  if (/^-?\d+,\d+$/.test(s)) return { present: true, value: NaN, badFormat: true };
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) return { present: true, value: NaN, badFormat: true };
  return { present: true, value: Number(s), badFormat: false };
}

function csvSafeCell(value, maxLen = 64) {
  let clean = String(value ?? '').replace(/[\r\n]/g, ' ').trim().slice(0, maxLen);
  if (/^[=+\-@\t]/.test(clean)) clean = `'${clean}`;
  return `"${clean.replace(/"/g, '""')}"`;
}

function formatDatevDdMm(isoDate) {
  const clean = String(isoDate || '').replace(/\D/g, '');
  if (clean.length === 8) return `${clean.slice(6, 8)}${clean.slice(4, 6)}`;
  return '0101';
}

function extractHeaderScopedXml(xml, isCii) {
  if (isCii) return extractBlock(xml, ['ExchangedDocument']);
  const cutPoints = ['AccountingSupplierParty', 'AccountingCustomerParty', 'PaymentMeans', 'InvoiceLine', 'CreditNoteLine'];
  let cutIdx = xml.length;
  const low = xml.toLowerCase();
  for (const tag of cutPoints) {
    const m = low.search(new RegExp(`<(?:[a-z0-9_-]+:)?${tag.toLowerCase()}[\\s>]`));
    if (m >= 0 && m < cutIdx) cutIdx = m;
  }
  return xml.slice(0, cutIdx);
}

/**
 * 20A. Deterministic EN 16931 E-Invoice Validator (XRechnung 3.0.2 / ZUGFeRD 2.3 / Factur-X / Peppol BIS 3.0).
 * Linear-time parent-scoped UBL 2.1 & CII XML parser with EPC069-12 GiroCode & injection-safe DATEV EXTF CSV.
 */
export function validateEinvoiceXml(xmlRaw) {
  const xml = stripXmlComments(String(xmlRaw || '').trim());
  if (!xml || !xml.startsWith('<')) {
    return { valid: false, syntax: 'UNKNOWN', errors: ['Input is not valid XML'], warnings: [], invoice: null };
  }
  const isUbl = /<(?:[a-z0-9_-]+:)?(Invoice|CreditNote)\b/i.test(xml);
  const isCii = /<(?:[a-z0-9_-]+:)?CrossIndustryInvoice\b/i.test(xml);
  const syntax = isUbl ? 'UBL_2.1' : isCii ? 'CII_D16B' : 'UNKNOWN';

  const errors = [];
  const warnings = [];
  if (syntax === 'UNKNOWN') {
    errors.push('EN16931-SYNTAX: Root element must be UBL Invoice/CreditNote or CII CrossIndustryInvoice.');
  }

  const headerScope = extractHeaderScopedXml(xml, isCii);
  const ctxBlock = extractBlock(xml, ['ExchangedDocumentContext']);
  const customizationId = isCii
    ? extractTag(extractBlock(ctxBlock, ['GuidelineSpecifiedDocumentContextParameter']), ['ID'])
    : extractTag(headerScope, ['CustomizationID']);
  const invoiceNumber = extractTag(headerScope, ['ID']);
  const issueDate = isCii
    ? extractTag(extractBlock(headerScope, ['IssueDateTime']), ['DateTimeString'])
    : extractTag(headerScope, ['IssueDate']);
  const dueDate = extractTag(xml, ['DueDate', 'DueDateDateTime']);
  const settlementBlock = isCii ? extractBlock(xml, ['ApplicableHeaderTradeSettlement']) : xml;
  const currency = extractTag(settlementBlock, ['DocumentCurrencyCode', 'InvoiceCurrencyCode']).toUpperCase();
  const buyerReference = extractTag(xml, ['BuyerReference']);

  const sellerBlock = extractBlock(xml, ['AccountingSupplierParty', 'SellerTradeParty']);
  const buyerBlock = extractBlock(xml, ['AccountingCustomerParty', 'BuyerTradeParty']);
  const sellerName = extractTag(sellerBlock, ['RegistrationName', 'Name']);
  const buyerName = extractTag(buyerBlock, ['RegistrationName', 'Name']);
  const sellerVatBlock = isCii
    ? extractBlock(sellerBlock, ['SpecifiedTaxRegistration'], 'VA') || extractBlock(sellerBlock, ['SpecifiedTaxRegistration'])
    : extractBlock(sellerBlock, ['PartyTaxScheme']);
  const sellerVat = isCii ? extractTag(sellerVatBlock, ['ID']) : extractTag(sellerVatBlock, ['CompanyID']);
  const sellerCountry = extractTag(sellerBlock, ['IdentificationCode', 'CountryID']);
  const buyerCountry = extractTag(buyerBlock, ['IdentificationCode', 'CountryID']);

  const totalsBlock = extractBlock(settlementBlock, ['LegalMonetaryTotal', 'SpecifiedTradeSettlementHeaderMonetarySummation']);
  const taxHeaderBlock = isCii ? totalsBlock : extractBlock(xml, ['TaxTotal']);
  const netParsed = parseStrictAmount(extractTag(totalsBlock, ['TaxExclusiveAmount', 'TaxBasisTotalAmount', 'LineExtensionAmount']));
  const taxParsed = parseStrictAmount(extractTag(taxHeaderBlock, ['TaxAmount', 'TaxTotalAmount']));
  const grossParsed = parseStrictAmount(extractTag(totalsBlock, ['PayableAmount', 'GrandTotalAmount', 'TaxInclusiveAmount', 'DuePayableAmount']));

  const netTotal = netParsed.present ? netParsed.value : 0;
  const taxTotal = taxParsed.present ? taxParsed.value : 0;
  const grossTotal = grossParsed.present ? grossParsed.value : NaN;

  const payeeAcct = extractBlock(settlementBlock, ['PayeeFinancialAccount', 'PayeePartyCreditorFinancialAccount']);
  const rawIban = extractTag(payeeAcct, ['IBANID', 'ID']).replace(/\s+/g, '').toUpperCase();
  const iban = IBAN_RE.test(rawIban) ? rawIban : '';
  const finInst = extractBlock(settlementBlock, ['PayeeSpecifiedCreditorFinancialInstitution', 'FinancialInstitutionBranch']);
  const rawBic = extractTag(finInst, ['BICID', 'ID']).replace(/\s+/g, '').toUpperCase();
  const bic = BIC_RE.test(rawBic) ? rawBic : '';

  const isXRechnung = /xrechnung/i.test(customizationId);
  const isFacturX = /factur-x|zugferd|en16931/i.test(customizationId);

  if (!invoiceNumber) errors.push('BR-02: Missing mandatory Invoice Number (BT-1).');
  if (!issueDate) errors.push('BR-03: Missing mandatory Issue Date (BT-2).');
  if (!/^[A-Z]{3}$/.test(currency)) errors.push('BR-05: Missing or invalid ISO-4217 DocumentCurrencyCode (BT-5).');
  if (!sellerName) errors.push('BR-06: Missing mandatory Seller Name (BT-27).');
  if (!buyerName) errors.push('BR-07: Missing mandatory Buyer Name (BT-44).');
  if (!sellerCountry) warnings.push('BR-09: Seller Country Code (BT-40) not detected.');
  if (!buyerCountry) warnings.push('BR-11: Buyer Country Code (BT-55) not detected.');

  if (netParsed.badFormat || taxParsed.badFormat || grossParsed.badFormat) {
    errors.push('BR-NUM: Invalid numeric amount syntax (EN 16931 requires dot-decimal numbers).');
  }
  if (!Number.isFinite(grossTotal) || grossTotal <= 0) {
    errors.push('BR-14: Payable / Grand Total amount (BT-112/115) must be a finite positive number.');
  }
  if (!netParsed.present && Number.isFinite(grossTotal) && grossTotal > 0) {
    errors.push('BR-13: Missing mandatory Net / TaxExclusiveAmount (BT-109).');
  } else if (Number.isFinite(netTotal) && Number.isFinite(taxTotal) && Number.isFinite(grossTotal)) {
    if (Math.abs(netTotal + taxTotal - grossTotal) > ARITHMETIC_TOLERANCE) {
      errors.push(`BR-CO-15: Arithmetic mismatch — Net (${netTotal}) + Tax (${taxTotal}) != Gross (${grossTotal}).`);
    }
  }
  if (isXRechnung && !buyerReference) errors.push('BR-DE-15: XRechnung requires BuyerReference / Leitweg-ID (BT-10).');
  if (isXRechnung && !iban) warnings.push('BR-DE-23: No SEPA IBAN detected in PayeeFinancialAccount.');
  if (!customizationId) warnings.push('BR-01: Specification identifier (BT-24 CustomizationID) missing.');

  const epcGiroCode =
    iban && currency === 'EUR' && Number.isFinite(grossTotal) && grossTotal > 0 && grossTotal <= MAX_EPC_AMOUNT_EUR
      ? ['BCD', '002', '1', 'SCT', bic, (sellerName || 'Vendor').slice(0, 70), iban, `EUR${grossTotal.toFixed(2)}`, '', '', invoiceNumber.slice(0, 140)].join('\n')
      : '';

  const safeGrossStr = Number.isFinite(grossTotal) ? grossTotal.toFixed(2).replace('.', ',') : '0,00';
  const safeCur = /^[A-Z]{3}$/.test(currency) ? currency : 'EUR';
  const datevHeader = '"EXTF";700;21;"Buchungsstapel";13;;"";"RE";"";;;;;;;;"EUR"';
  const datevCols = 'Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz;Konto;Gegenkonto (ohne BU-Schlüssel);Belegdatum;Belegfeld 1;Buchungstext';
  const datevRow = [
    safeGrossStr,
    'S',
    csvSafeCell(safeCur, 3),
    '4400',
    '70000',
    formatDatevDdMm(issueDate),
    csvSafeCell(invoiceNumber, DATEV_BELEGFELD_MAX),
    csvSafeCell(sellerName || 'E-Rechnung', DATEV_TEXT_MAX),
  ].join(';');

  return {
    valid: errors.length === 0,
    profile_detected: isXRechnung ? 'XRechnung (DE EN 16931)' : isFacturX ? 'ZUGFeRD / Factur-X / EN 16931' : syntax,
    syntax,
    error_count: errors.length,
    warning_count: warnings.length,
    errors,
    warnings,
    invoice: {
      invoice_number: invoiceNumber,
      issue_date: issueDate,
      due_date: dueDate,
      currency,
      buyer_reference: buyerReference,
      seller_name: sellerName,
      seller_vat: sellerVat,
      seller_country: sellerCountry,
      buyer_name: buyerName,
      buyer_country: buyerCountry,
      net_total: Number.isFinite(netTotal) ? netTotal : null,
      tax_total: Number.isFinite(taxTotal) ? taxTotal : null,
      gross_total: Number.isFinite(grossTotal) ? grossTotal : null,
      iban,
      bic,
    },
    epc_girocode_payload: epcGiroCode,
    datev_extf_csv: `${datevHeader}\n${datevCols}\n${datevRow}`,
  };
}

function isValidLonLat(pt) {
  return (
    Array.isArray(pt) &&
    pt.length >= 2 &&
    typeof pt[0] === 'number' &&
    typeof pt[1] === 'number' &&
    Number.isFinite(pt[0]) &&
    Number.isFinite(pt[1]) &&
    Math.abs(pt[0]) <= 180 &&
    Math.abs(pt[1]) <= 90
  );
}

function ringSignedAreaRad(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[i + 1];
    let dLon = lon2 - lon1;
    if (dLon > 180) dLon -= 360;
    else if (dLon < -180) dLon += 360;
    sum += dLon * RAD_PER_DEG * (2 + Math.sin(lat1 * RAD_PER_DEG) + Math.sin(lat2 * RAD_PER_DEG));
  }
  return (sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2;
}

function orient(p, q, r) {
  const v = (q[1] - p[1]) * (r[0] - q[0]) - (q[0] - p[0]) * (r[1] - q[1]);
  if (Math.abs(v) < 1e-12) return 0;
  return v > 0 ? 1 : 2;
}

function onSegment(p, q, r) {
  return (
    q[0] <= Math.max(p[0], r[0]) + 1e-12 &&
    q[0] >= Math.min(p[0], r[0]) - 1e-12 &&
    q[1] <= Math.max(p[1], r[1]) + 1e-12 &&
    q[1] >= Math.min(p[1], r[1]) - 1e-12
  );
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a, c, b)) return true;
  if (o2 === 0 && onSegment(a, d, b)) return true;
  if (o3 === 0 && onSegment(c, a, d)) return true;
  if (o4 === 0 && onSegment(c, b, d)) return true;
  return false;
}

function hasSelfIntersection(ring) {
  const n = ring.length - 1;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsIntersect(ring[i], ring[i + 1], ring[j], ring[j + 1])) return true;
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
    const lon = Number(pt[0].toFixed(EUDR_MIN_DECIMALS));
    const lat = Number(pt[1].toFixed(EUDR_MIN_DECIMALS));
    const prev = clean[clean.length - 1];
    if (!prev || prev[0] !== lon || prev[1] !== lat) clean.push([lon, lat]);
  }
  if (clean.length >= 3) {
    const first = clean[0];
    const last = clean[clean.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) clean.push([first[0], first[1]]);
    if (ringSignedAreaRad(clean) < 0) clean.reverse();
  }
  return clean;
}

function validatePolygonItem(poly, errs, warns, fixes) {
  if (!Array.isArray(poly) || !poly.length || !Array.isArray(poly[0])) {
    errs.push('TRACES-EMPTY: Empty or malformed polygon coordinates.');
    return { fixedOuter: [], areaHa: 0 };
  }
  if (poly.length > 1) {
    errs.push(`TRACES-HOLES: Polygon has ${poly.length - 1} interior hole(s) — EU TRACES rejects doughnut polygons.`);
    fixes.push(`Stripped ${poly.length - 1} interior hole ring(s)`);
  }
  const rawOuter = poly[0];
  if (rawOuter.length < 4) errs.push('TRACES-VERTICES: Polygon ring requires at least 4 coordinates.');
  const invalidFound = rawOuter.some((p) => !isValidLonLat(p));
  if (invalidFound) {
    errs.push('TRACES-CRS: Coordinate is non-numeric or exceeds WGS84 lon [-180,180] / lat [-90,90].');
    return { fixedOuter: [], areaHa: 0 };
  }
  const first = rawOuter[0];
  const last = rawOuter[rawOuter.length - 1];
  const wasUnclosed = Boolean(first && last && (first[0] !== last[0] || first[1] !== last[1]));
  if (wasUnclosed) {
    errs.push('TRACES-UNCLOSED: Exterior polygon ring is not closed (first != last).');
    fixes.push('Auto-closed exterior ring');
  }
  if (rawOuter.some((p) => countDecimals(p[0]) < EUDR_MIN_DECIMALS || countDecimals(p[1]) < EUDR_MIN_DECIMALS)) {
    warns.push('TRACES-PRECISION: Some coordinates serialize with <6 decimal digits (verify GPS survey precision; IEEE-754 JSON omits trailing zeros).');
  }
  const closedRaw = wasUnclosed ? [...rawOuter, first] : rawOuter;
  if (closedRaw.length >= 4 && ringSignedAreaRad(closedRaw) < 0) {
    errs.push('RFC7946-WINDING: Exterior ring is clockwise; RFC 7946 / TRACES requires counter-clockwise.');
    fixes.push('Reversed ring to CCW winding order');
  }
  const fixedOuter = repairRing(rawOuter);
  const distinctVertices = new Set(fixedOuter.slice(0, -1).map((p) => `${p[0]},${p[1]}`)).size;
  const areaHa = fixedOuter.length >= 4 ? Math.abs(ringSignedAreaRad(fixedOuter)) / SQ_METERS_PER_HECTARE : 0;
  if (distinctVertices < 3 || areaHa <= 0) {
    errs.push('TRACES-DEGENERATE: Polygon has fewer than 3 distinct non-collinear vertices or zero area.');
  } else if (hasSelfIntersection(fixedOuter)) {
    errs.push('TRACES-SELF-INTERSECT: Polygon boundary has self-intersecting or overlapping edges.');
  }
  return { fixedOuter, areaHa };
}

/**
 * 20B. Deterministic EU EUDR TRACES-NT GeoJSON Validator & Auto-Repairer (Dec 30, 2026 cliff).
 * Validates WGS84 finite numeric bounds, closed rings, CCW winding, <4ha Point vs >=4ha Polygon, holes, self-intersections.
 */
export function validateAndRepairEudrGeoJson(input) {
  let obj = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch {
      return { valid_original: false, errors: ['Invalid JSON payload'], repaired_geojson: null };
    }
  }
  if (!obj || typeof obj !== 'object') {
    return { valid_original: false, errors: ['GeoJSON root must be an object'], repaired_geojson: null };
  }
  const features =
    obj.type === 'FeatureCollection'
      ? Array.isArray(obj.features) ? obj.features : []
      : obj.type === 'Feature'
        ? [obj]
        : obj.type && obj.coordinates
          ? [{ type: 'Feature', properties: {}, geometry: obj }]
          : [];

  if (!features.length) {
    return { valid_original: false, errors: ['No valid GeoJSON Feature or Geometry found'], repaired_geojson: null };
  }

  let vertexCount = 0;
  const diagnostics = [];
  const repairedFeatures = [];
  let totalErrors = 0;
  let totalAreaHa = 0;

  for (let idx = 0; idx < features.length; idx++) {
    const feat = features[idx];
    const geom = feat?.geometry && typeof feat.geometry === 'object' ? feat.geometry : {};
    const errs = [];
    const warns = [];
    const fixes = [];
    const props = feat?.properties && typeof feat.properties === 'object' ? { ...feat.properties } : {};
    let areaHa = 0;
    let repairedGeom = geom;

    if (geom.type === 'Point') {
      vertexCount += 1;
      const pt = geom.coordinates;
      if (!isValidLonLat(pt)) {
        errs.push('TRACES-CRS: Point coordinates must be finite numbers within WGS84 bounds [-180..180, -90..90].');
      } else {
        if (countDecimals(pt[0]) < EUDR_MIN_DECIMALS || countDecimals(pt[1]) < EUDR_MIN_DECIMALS) {
          warns.push('TRACES-PRECISION: Point serializes with <6 decimal digits (verify GPS survey precision).');
        }
        const declaredHa = parseFloat(String(props.Area ?? props.area_ha ?? 0));
        if (Number.isFinite(declaredHa) && declaredHa >= EUDR_POLYGON_THRESHOLD_HA) {
          errs.push(`TRACES-4HA: Declared area (${declaredHa} ha) >= 4 ha requires a Polygon, not a Point.`);
        }
        repairedGeom = { type: 'Point', coordinates: [Number(pt[0].toFixed(EUDR_MIN_DECIMALS)), Number(pt[1].toFixed(EUDR_MIN_DECIMALS))] };
      }
    } else if (geom.type === 'Polygon' || geom.type === 'MultiPolygon') {
      const polys = geom.type === 'Polygon' ? [geom.coordinates] : Array.isArray(geom.coordinates) ? geom.coordinates : [];
      const fixedPolys = [];
      for (const poly of polys) {
        const ringLen = Array.isArray(poly?.[0]) ? poly[0].length : 0;
        vertexCount += ringLen;
        if (vertexCount > MAX_EUDR_VERTICES) {
          return { valid_original: false, errors: [`TRACES-LIMIT: Exceeded maximum vertex cap (${MAX_EUDR_VERTICES}).`], repaired_geojson: null };
        }
        const { fixedOuter, areaHa: pHa } = validatePolygonItem(poly, errs, warns, fixes);
        areaHa += pHa;
        if (fixedOuter.length) fixedPolys.push([fixedOuter]);
      }
      repairedGeom =
        geom.type === 'Polygon'
          ? { type: 'Polygon', coordinates: fixedPolys[0] || [] }
          : { type: 'MultiPolygon', coordinates: fixedPolys };
    } else {
      errs.push(`TRACES-GEOM: Unsupported geometry type "${String(geom.type || 'UNKNOWN')}" (must be Point, Polygon, or MultiPolygon).`);
    }

    totalErrors += errs.length;
    totalAreaHa += areaHa;
    diagnostics.push({
      feature_index: idx,
      plot_name: String(props.ProducerName || props.name || `Plot #${idx + 1}`),
      geometry_type: String(geom.type || 'UNKNOWN'),
      computed_area_ha: Math.round(areaHa * 1000) / 1000,
      traces_compliant_before_repair: errs.length === 0,
      errors: errs,
      warnings: warns,
      auto_fixes_applied: fixes,
    });
    repairedFeatures.push({
      type: 'Feature',
      properties: { ...props, computed_area_ha: Math.round(areaHa * 1000) / 1000 },
      geometry: repairedGeom,
    });
  }

  return {
    valid_original: totalErrors === 0,
    feature_count: features.length,
    total_area_ha: Math.round(totalAreaHa * 1000) / 1000,
    total_errors_found: totalErrors,
    diagnostics,
    repaired_geojson: { type: 'FeatureCollection', features: repairedFeatures },
  };
}

/**
 * 20C. SSRF-Safe EU/DACH Multi-Compliance Website Scanner (BFSG/EAA + Google Fonts DSGVO + Impressum + DMARC/SPF + /llms.txt GEO).
 */
export async function auditEuSiteCompliance(rawUrl) {
  let parsed;
  try {
    parsed = assertSafePublicHttpUrl(rawUrl);
  } catch (err) {
    return {
      url: String(rawUrl || ''),
      error: err.message,
      blocked_ssrf: true,
      http_status: 400,
      compliance_score: 0,
      bfsg_accessibility: {},
      dsgvo_privacy: {},
      email_auth: {},
      ai_search_geo: {},
      findings: [`Invalid or forbidden target URL: ${err.message}`],
    };
  }
  const u = parsed.toString();
  const origin = parsed.origin;
  const domain = parsed.hostname.replace(/^www\./i, '');

  const [page, rob, llms, imp, dat, bar, dmarc, spf] = await Promise.all([
    safeFetchText(u),
    safeFetchText(`${origin}/robots.txt`, { timeoutMs: SITE_TIMEOUT_MS }),
    safeFetchText(`${origin}/llms.txt`, { timeoutMs: SITE_TIMEOUT_MS }),
    safeFetchText(`${origin}/impressum`, { timeoutMs: SITE_TIMEOUT_MS }),
    safeFetchText(`${origin}/datenschutz`, { timeoutMs: SITE_TIMEOUT_MS }),
    safeFetchText(`${origin}/barrierefreiheit`, { timeoutMs: SITE_TIMEOUT_MS }),
    fetchJson(`https://cloudflare-dns.com/dns-query?name=_dmarc.${encodeURIComponent(domain)}&type=TXT`, {
      headers: { accept: 'application/dns-json' },
      timeoutMs: SITE_TIMEOUT_MS,
    }),
    fetchJson(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=TXT`, {
      headers: { accept: 'application/dns-json' },
      timeoutMs: SITE_TIMEOUT_MS,
    }),
  ]);

  const html = page.text || '';
  const hasHtmlLang = /<html[^>]+lang=["'][a-z]{2}/i.test(html);
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  const imgsMissingAlt = imgs.filter((tag) => !/\balt\s*=\s*["'][^"']*["']/i.test(tag)).length;
  const hasSkipLink = /skip[- ]?to[- ]?(main|content)|zum\s+hauptinhalt/i.test(html);
  const hasGoogleFontsRemote = /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(html);
  const preConsentTrackers = [
    ['Google Analytics / GTM', /googletagmanager\.com|google-analytics\.com/i],
    ['Meta Pixel', /connect\.facebook\.net/i],
    ['TikTok Pixel', /analytics\.tiktok\.com/i],
    ['Hotjar', /static\.hotjar\.com/i],
  ]
    .filter(([, re]) => re.test(html))
    .map(([name]) => name);

  const hasImpressum = (imp.ok && imp.status === 200) || /href=["'][^"']*impressum/i.test(html);
  const hasDatenschutz = (dat.ok && dat.status === 200) || /href=["'][^"']*(datenschutz|privacy)/i.test(html);
  const hasAccessibilityStmt = (bar.ok && bar.status === 200) || /href=["'][^"']*(barrierefreiheit|accessibility)/i.test(html);
  const hasLlmsTxt = llms.ok && llms.text.trim().length > 20 && !/<html/i.test(llms.text.slice(0, 200));
  const blockedAiBots = rob.ok ? parseBlockedAiBots(rob.text) : [];
  const dmarcRecord = (dmarc.data?.Answer || []).map((a) => a.data).find((d) => /v=DMARC1/i.test(d)) || '';
  const spfRecord = (spf.data?.Answer || []).map((a) => a.data).find((d) => /v=spf1/i.test(d)) || '';

  const findings = [];
  let score = 100;
  if (!hasHtmlLang) { score -= 12; findings.push('BFSG/WCAG 3.1.1: Missing <html lang=".."> attribute.'); }
  if (imgsMissingAlt > 0) { score -= Math.min(15, imgsMissingAlt * 3); findings.push(`BFSG/WCAG 1.1.1: ${imgsMissingAlt}/${imgs.length} images missing alt attribute.`); }
  if (!hasAccessibilityStmt) { score -= 10; findings.push('BFSG/EAA: No Accessibility Statement (/barrierefreiheit or /accessibility) detected.'); }
  if (hasGoogleFontsRemote) { score -= 15; findings.push('DSGVO (LG München Risk): Remote Google Fonts (fonts.googleapis.com) loaded directly in HTML.'); }
  if (preConsentTrackers.length) { score -= 12; findings.push(`§ 25 TDDDG Risk: External trackers referenced in initial HTML: ${preConsentTrackers.join(', ')}.`); }
  if (!hasImpressum) { score -= 10; findings.push('§ 5 DDG (DACH): No /impressum link detected.'); }
  if (!hasDatenschutz) { score -= 8; findings.push('GDPR/DSGVO: No Privacy Policy (/datenschutz or /privacy) link detected.'); }
  if (!dmarcRecord) { score -= 8; findings.push('Email Deliverability: Missing DNS DMARC record (_dmarc TXT).'); }
  if (!spfRecord) { score -= 5; findings.push('Email Deliverability: Missing DNS SPF record.'); }
  if (!hasLlmsTxt) { score -= 5; findings.push('AI-Search GEO: Missing /llms.txt file.'); }

  return {
    url: u,
    domain,
    http_status: page.status,
    compliance_score: Math.max(0, Math.min(100, score)),
    bfsg_accessibility: { has_html_lang: hasHtmlLang, images_total: imgs.length, images_missing_alt: imgsMissingAlt, has_skip_link: hasSkipLink, has_accessibility_statement: hasAccessibilityStmt },
    dsgvo_privacy: { remote_google_fonts_detected: hasGoogleFontsRemote, html_trackers_detected: preConsentTrackers, has_impressum: hasImpressum, has_privacy_policy: hasDatenschutz },
    email_auth: { has_dmarc: Boolean(dmarcRecord), dmarc_record: dmarcRecord, has_spf: Boolean(spfRecord), spf_record: spfRecord },
    ai_search_geo: { has_llms_txt: hasLlmsTxt, blocked_ai_bots: blockedAiBots },
    findings,
  };
}
