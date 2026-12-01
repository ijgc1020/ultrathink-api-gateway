/** Deterministic 2026-2027 EU/Global Statutory Compliance Engines (E-Rechnung, EUDR TRACES, EU BFSG/DSGVO/DMARC). */

import { fetchJson, fetchText, parseBlockedAiBots } from './utils.js';

const EARTH_RADIUS_M = 6_371_008.8;
const SQ_METERS_PER_HECTARE = 10_000;
const EUDR_POLYGON_THRESHOLD_HA = 4.0;
const EUDR_MIN_DECIMALS = 6;
const RAD_PER_DEG = Math.PI / 180;

function extractTag(xml, names) {
  for (const name of names) {
    const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${name}>`, 'i');
    const m = xml.match(re);
    if (m) return m[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

function extractBlock(xml, names) {
  for (const name of names) {
    const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${name}>`, 'i');
    const m = xml.match(re);
    if (m) return m[1];
  }
  return '';
}

function formatDatevDdMm(isoDate) {
  const clean = String(isoDate || '').replace(/\D/g, '');
  if (clean.length === 8) return `${clean.slice(6, 8)}${clean.slice(4, 6)}`;
  return '0101';
}

/**
 * 20A. Deterministic EN 16931 E-Invoice Validator (XRechnung 3.0.2 / ZUGFeRD 2.3 / Factur-X / Peppol BIS 3.0).
 * Parses UBL 2.1 & UN/CEFACT CII XML, checks BR-DE/BR-CO rules, builds EPC GiroCode QR string & DATEV EXTF CSV row.
 */
export function validateEinvoiceXml(xmlRaw) {
  const xml = String(xmlRaw || '').trim();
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

  const customizationId = extractTag(xml, ['CustomizationID', 'GuidelineSpecifiedDocumentContextParameter']);
  const invoiceNumber = extractTag(xml, ['ID']);
  const issueDate = extractTag(xml, ['IssueDate', 'DateTimeString']);
  const dueDate = extractTag(xml, ['DueDate', 'DueDateDateTime']);
  const currency = extractTag(xml, ['DocumentCurrencyCode', 'InvoiceCurrencyCode']) || 'EUR';
  const buyerReference = extractTag(xml, ['BuyerReference']);

  const sellerBlock = extractBlock(xml, ['AccountingSupplierParty', 'SellerTradeParty']);
  const buyerBlock = extractBlock(xml, ['AccountingCustomerParty', 'BuyerTradeParty']);
  const sellerName = extractTag(sellerBlock, ['RegistrationName', 'Name']);
  const buyerName = extractTag(buyerBlock, ['RegistrationName', 'Name']);
  const sellerVat = extractTag(sellerBlock, ['CompanyID', 'ID']);
  const sellerCountry = extractTag(sellerBlock, ['IdentificationCode', 'CountryID']);
  const buyerCountry = extractTag(buyerBlock, ['IdentificationCode', 'CountryID']);

  const totalsBlock = extractBlock(xml, ['LegalMonetaryTotal', 'SpecifiedTradeSettlementHeaderMonetarySummation']);
  const netTotal = Number(extractTag(totalsBlock, ['TaxExclusiveAmount', 'TaxBasisTotalAmount', 'LineExtensionAmount']) || 0);
  const taxTotal = Number(extractTag(xml, ['TaxAmount', 'TaxTotalAmount']) || 0);
  const grossTotal = Number(extractTag(totalsBlock, ['PayableAmount', 'GrandTotalAmount', 'TaxInclusiveAmount', 'DuePayableAmount']) || 0);
  const iban = extractTag(xml, ['IBANID', 'ID']).replace(/\s+/g, '').match(/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/)?.[0]
    || (xml.match(/\b([A-Z]{2}\d{2}[A-Z0-9]{11,30})\b/)?.[1] || '');
  const bic = xml.match(/<(?:[a-z0-9_-]+:)?(?:BICID|FinancialInstitutionBranch)[\s\S]{0,80}?([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)/i)?.[1] || '';

  const isXRechnung = /xrechnung/i.test(customizationId);
  const isFacturX = /factur-x|zugferd|en16931/i.test(customizationId);

  if (!invoiceNumber) errors.push('BR-02: Missing mandatory Invoice Number (BT-1).');
  if (!issueDate) errors.push('BR-03: Missing mandatory Issue Date (BT-2).');
  if (!sellerName) errors.push('BR-06: Missing mandatory Seller Name (BT-27).');
  if (!buyerName) errors.push('BR-07: Missing mandatory Buyer Name (BT-44).');
  if (!sellerCountry) warnings.push('BR-09: Seller Country Code (BT-40) not detected.');
  if (!buyerCountry) warnings.push('BR-11: Buyer Country Code (BT-55) not detected.');
  if (grossTotal <= 0) errors.push('BR-14: Payable / Grand Total amount (BT-112/115) must be positive.');
  if (netTotal > 0 && Math.abs(netTotal + taxTotal - grossTotal) > 0.05) {
    errors.push(`BR-CO-15: Arithmetic mismatch — Net (${netTotal}) + Tax (${taxTotal}) != Gross (${grossTotal}).`);
  }
  if (isXRechnung && !buyerReference) {
    errors.push('BR-DE-15: XRechnung requires BuyerReference / Leitweg-ID (BT-10).');
  }
  if (isXRechnung && !iban) {
    warnings.push('BR-DE-23: No SEPA IBAN detected for payment instructions.');
  }
  if (!customizationId) {
    warnings.push('BR-01: Specification identifier (BT-24 CustomizationID) missing.');
  }

  const epcGiroCode = iban && grossTotal > 0
    ? ['BCD', '002', '1', 'SCT', bic, (sellerName || 'Vendor').slice(0, 70), iban, `${currency}${grossTotal.toFixed(2)}`, '', invoiceNumber.slice(0, 35)].join('\n')
    : '';

  const datevHeader = '"EXTF";700;21;"Buchungsstapel";13;;"";"RE";"";;;;;;;;"EUR"';
  const datevCols = 'Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz;Konto;Gegenkonto (ohne BU-Schlüssel);Belegdatum;Belegfeld 1;Buchungstext';
  const datevRow = `${grossTotal.toFixed(2).replace('.', ',')};S;${currency};4400;70000;${formatDatevDdMm(issueDate)};"${invoiceNumber}";"${(sellerName || 'E-Rechnung').slice(0, 40)}"`;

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
      net_total: netTotal,
      tax_total: taxTotal,
      gross_total: grossTotal,
      iban,
      bic,
    },
    epc_girocode_payload: epcGiroCode,
    datev_extf_csv: `${datevHeader}\n${datevCols}\n${datevRow}`,
  };
}

function ringSignedAreaRad(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[i + 1];
    sum += (lon2 - lon1) * RAD_PER_DEG * (2 + Math.sin(lat1 * RAD_PER_DEG) + Math.sin(lat2 * RAD_PER_DEG));
  }
  return (sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2;
}

function segmentsIntersect(a, b, c, d) {
  const ccw = (p1, p2, p3) => (p3[1] - p1[1]) * (p2[0] - p1[0]) > (p2[1] - p1[1]) * (p3[0] - p1[0]);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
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
  const s = String(num);
  const idx = s.indexOf('.');
  return idx < 0 ? 0 : s.length - idx - 1;
}

function repairRing(rawRing) {
  const clean = [];
  for (const pt of rawRing) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lon = Number(Number(pt[0]).toFixed(EUDR_MIN_DECIMALS));
    const lat = Number(Number(pt[1]).toFixed(EUDR_MIN_DECIMALS));
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    const prev = clean[clean.length - 1];
    if (!prev || prev[0] !== lon || prev[1] !== lat) clean.push([lon, lat]);
  }
  if (clean.length >= 3) {
    const first = clean[0];
    const last = clean[clean.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) clean.push([first[0], first[1]]);
    // RFC 7946 exterior rings must be counter-clockwise (positive signed area)
    if (ringSignedAreaRad(clean) < 0) clean.reverse();
  }
  return clean;
}

/**
 * 20B. Deterministic EU EUDR TRACES-NT GeoJSON Validator & Auto-Repairer (Dec 30, 2026 cliff).
 * Validates WGS84 bounds, >=6 decimals, closed rings, CCW winding, <4ha Point vs >=4ha Polygon, holes, self-intersections.
 */
export function validateAndRepairEudrGeoJson(input) {
  let obj = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch {
      return { valid: false, errors: ['Invalid JSON payload'], repaired_geojson: null };
    }
  }
  const features =
    obj?.type === 'FeatureCollection'
      ? obj.features || []
      : obj?.type === 'Feature'
        ? [obj]
        : obj?.type && obj?.coordinates
          ? [{ type: 'Feature', properties: {}, geometry: obj }]
          : [];

  if (!features.length) {
    return { valid: false, errors: ['No GeoJSON Feature or Geometry found'], repaired_geojson: null };
  }

  const diagnostics = [];
  const repairedFeatures = [];
  let totalErrors = 0;
  let totalAreaHa = 0;

  features.forEach((feat, idx) => {
    const geom = feat?.geometry || {};
    const errs = [];
    const fixes = [];
    const props = { ...(feat?.properties || {}) };
    let areaHa = 0;
    let repairedGeom = geom;

    if (geom.type === 'Point') {
      const [lon, lat] = geom.coordinates || [];
      if (Math.abs(lon) > 180 || Math.abs(lat) > 90) errs.push('TRACES-CRS: Point coordinates outside WGS84 bounds.');
      if (countDecimals(lon) < EUDR_MIN_DECIMALS || countDecimals(lat) < EUDR_MIN_DECIMALS) {
        errs.push('TRACES-PRECISION: Coordinates should provide >=6 decimal places.');
        fixes.push('Normalized to 6 decimal places');
      }
      const declaredHa = Number(props.Area || props.area_ha || 0);
      if (declaredHa >= EUDR_POLYGON_THRESHOLD_HA) {
        errs.push(`TRACES-4HA: Declared area (${declaredHa} ha) >= 4 ha requires a Polygon, not a Point.`);
      }
      repairedGeom = { type: 'Point', coordinates: [Number(Number(lon).toFixed(6)), Number(Number(lat).toFixed(6))] };
    } else if (geom.type === 'Polygon' || geom.type === 'MultiPolygon') {
      const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
      const fixedPolys = [];
      for (const poly of polys) {
        if (!Array.isArray(poly) || !poly.length) {
          errs.push('TRACES-EMPTY: Empty polygon coordinates.');
          continue;
        }
        if (poly.length > 1) {
          errs.push(`TRACES-HOLES: Polygon has ${poly.length - 1} interior hole(s) — EU TRACES rejects doughnut polygons.`);
          fixes.push(`Stripped ${poly.length - 1} interior hole ring(s)`);
        }
        const rawOuter = poly[0] || [];
        if (rawOuter.length < 4) errs.push('TRACES-VERTICES: Polygon ring requires at least 4 coordinates.');
        const first = rawOuter[0];
        const last = rawOuter[rawOuter.length - 1];
        if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
          errs.push('TRACES-UNCLOSED: Exterior polygon ring is not closed (first != last).');
          fixes.push('Auto-closed exterior ring');
        }
        if (rawOuter.some((p) => !Array.isArray(p) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)) {
          errs.push('TRACES-CRS: Coordinate exceeds WGS84 lon [-180,180] or lat [-90,90] (check lon/lat swap!).');
        }
        if (rawOuter.some((p) => countDecimals(p[0]) < EUDR_MIN_DECIMALS || countDecimals(p[1]) < EUDR_MIN_DECIMALS)) {
          errs.push('TRACES-PRECISION: One or more vertices have <6 decimal places.');
          fixes.push('Normalized all vertices to 6 decimals');
        }
        if (rawOuter.length >= 4 && ringSignedAreaRad(rawOuter) < 0) {
          errs.push('RFC7946-WINDING: Exterior ring is clockwise; RFC 7946 / TRACES requires counter-clockwise.');
          fixes.push('Reversed ring to CCW winding order');
        }
        const fixedOuter = repairRing(rawOuter);
        if (hasSelfIntersection(fixedOuter)) {
          errs.push('TRACES-SELF-INTERSECT: Polygon boundary has self-intersecting edges.');
        }
        areaHa += Math.abs(ringSignedAreaRad(fixedOuter)) / SQ_METERS_PER_HECTARE;
        fixedPolys.push([fixedOuter]);
      }
      repairedGeom =
        geom.type === 'Polygon'
          ? { type: 'Polygon', coordinates: fixedPolys[0] || [] }
          : { type: 'MultiPolygon', coordinates: fixedPolys };
    } else {
      errs.push(`TRACES-GEOM: Unsupported geometry type "${geom.type}" (must be Point, Polygon, or MultiPolygon).`);
    }

    totalErrors += errs.length;
    totalAreaHa += areaHa;
    diagnostics.push({
      feature_index: idx,
      plot_name: props.ProducerName || props.name || `Plot #${idx + 1}`,
      geometry_type: geom.type || 'UNKNOWN',
      computed_area_ha: Math.round(areaHa * 1000) / 1000,
      traces_compliant_before_repair: errs.length === 0,
      errors: errs,
      auto_fixes_applied: fixes,
    });
    repairedFeatures.push({
      type: 'Feature',
      properties: { ...props, computed_area_ha: Math.round(areaHa * 1000) / 1000 },
      geometry: repairedGeom,
    });
  });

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
 * 20C. EU/DACH Multi-Compliance Website Scanner (BFSG/EAA + LG München Google Fonts DSGVO + § 5 DDG Impressum + DMARC/SPF + /llms.txt GEO).
 */
export async function auditEuSiteCompliance(rawUrl) {
  const u = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
  const parsed = new URL(u);
  const origin = parsed.origin;
  const domain = parsed.hostname.replace(/^www\./i, '');

  const [page, rob, llms, imp, dat, bar, dmarc, spf] = await Promise.all([
    fetchText(u),
    fetchText(`${origin}/robots.txt`, { timeoutMs: 5000 }),
    fetchText(`${origin}/llms.txt`, { timeoutMs: 5000 }),
    fetchText(`${origin}/impressum`, { timeoutMs: 5000 }),
    fetchText(`${origin}/datenschutz`, { timeoutMs: 5000 }),
    fetchText(`${origin}/barrierefreiheit`, { timeoutMs: 5000 }),
    fetchJson(`https://cloudflare-dns.com/dns-query?name=_dmarc.${encodeURIComponent(domain)}&type=TXT`, {
      headers: { accept: 'application/dns-json' },
      timeoutMs: 5000,
    }),
    fetchJson(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=TXT`, {
      headers: { accept: 'application/dns-json' },
      timeoutMs: 5000,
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
