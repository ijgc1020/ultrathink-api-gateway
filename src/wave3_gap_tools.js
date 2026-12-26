/** Wave-3 Pure Engines: Hedged Sentinel-2 EUDR Forest Pre-Screen, EU CBAM XML, EU DPP GS1 (XSS-safe), EN 16931 Generator (v3.1). */

import { validateEinvoiceXml } from './engines_compliance.js';
import { convertAndRepairEudrInput } from './reddit_gap_tools.js';
import { createConcurrencyGate, escXml, fetchJson, hasNonPrintableOrSurrogate, memoSet, round, safeJsonLd } from './utils.js';

const EUDR_HIGH_RISK = new Set(['BY', 'KP', 'MM', 'RU']);
const EUDR_LOW_RISK = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU',
  'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'US', 'CA', 'GB', 'CH', 'NO', 'IS', 'AU', 'NZ', 'JP',
  'KR', 'SG', 'CL', 'UY', 'CR', 'VN', 'CN', 'IN', 'ZA',
]);
const CBAM_RULES = [
  ['72', 'iron_steel', 'Iron & Steel (Crude / Flat / Long)', 1.85, 0.25],
  ['73', 'iron_steel', 'Iron & Steel Articles (Tubes, Structures, Screws)', 2.05, 0.28],
  ['76', 'aluminum', 'Aluminium & Aluminium Articles', 2.15, 6.45],
  ['2523', 'cement', 'Portland / Hydraulic Cement & Clinker', 0.766, 0.055],
  ['2808', 'fertilizers', 'Nitric Acid / Sulphonitric Acids', 2.25, 0.08],
  ['2814', 'fertilizers', 'Ammonia (Anhydrous / Aqueous)', 2.40, 0.12],
  ['3102', 'fertilizers', 'Mineral / Chemical Nitrogenous Fertilizers (Urea, AN)', 2.88, 0.14],
  ['3105', 'fertilizers', 'Mixed Mineral / Chemical Fertilizers (NPK)', 1.95, 0.11],
  ['280410', 'hydrogen', 'Hydrogen (Grey / Steam Methane Reforming Default)', 10.40, 0.35],
  ['2716', 'electricity', 'Electrical Energy (MWh basis)', 0.42, 0.0],
];

const GEO_MEMO = new Map();
const GEO_MEMO_TTL_MS = 6 * 3600_000;

function extractCentroid(geom) {
  if (!geom || typeof geom !== 'object') return null;
  if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) return [Number(geom.coordinates[0]), Number(geom.coordinates[1])];
  const ring = geom.type === 'Polygon' ? geom.coordinates?.[0] : geom.type === 'MultiPolygon' ? geom.coordinates?.[0]?.[0] : null;
  if (!Array.isArray(ring) || !ring.length) return null;
  let sx = 0, sy = 0, cnt = 0;
  for (const pt of ring) if (Array.isArray(pt) && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1]))) { sx += Number(pt[0]); sy += Number(pt[1]); cnt++; }
  return cnt ? [round(sx / cnt, 6), round(sy / cnt, 6)] : null;
}

/** Hedged parallel reverse-geocode (BigDataCloud + Nominatim + Photon) with AbortController cleanup. */
async function reverseGeocodeFast(lat, lon, gate) {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const now = Date.now();
  const hit = GEO_MEMO.get(key);
  if (hit) {
    if (hit.exp > now) return { ...hit.data };
    GEO_MEMO.delete(key);
  }
  const run = typeof gate === 'function' ? gate : (fn) => fn();
  const ctrl = new AbortController();
  const timers = [];
  let sawValidEmpty = false;
  const waitAbortable = (ms) => new Promise((resolve, reject) => {
    if (ctrl.signal.aborted) return reject(new Error('aborted'));
    const onAbort = () => { clearTimeout(t); reject(new Error('aborted')); };
    const t = setTimeout(() => { ctrl.signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    timers.push(t);
    ctrl.signal.addEventListener('abort', onAbort, { once: true });
  });
  const parseBdc = async () => {
    const r = await run(() => fetchJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`, { timeoutMs: 4500, retries: 0, cfCacheTtl: 86400, signal: ctrl.signal }));
    if (r.ok && r.status === 200 && r.data && typeof r.data === 'object') {
      const cc = String(r.data.countryCode || '').toUpperCase();
      if (!cc) { sawValidEmpty = true; throw new Error('empty'); }
      return { ok: true, cc, country: r.data.countryName || '', region: r.data.principalSubdivision || '' };
    }
    throw new Error('bdc_unavailable');
  };
  const parseNom = async () => {
    await waitAbortable(450);
    const r = await run(() => fetchJson(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=6`, { timeoutMs: 4500, retries: 0, cfCacheTtl: 86400, signal: ctrl.signal }));
    if (r.ok && r.status === 200 && r.data && typeof r.data === 'object') {
      const cc = String(r.data.address?.country_code || '').toUpperCase();
      if (!cc) { sawValidEmpty = true; throw new Error('empty'); }
      return { ok: true, cc, country: r.data.address?.country || '', region: r.data.address?.state || r.data.address?.region || '' };
    }
    throw new Error('nom_unavailable');
  };
  const parsePho = async () => {
    await waitAbortable(650);
    const r = await run(() => fetchJson(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}`, { timeoutMs: 4500, retries: 0, cfCacheTtl: 86400, signal: ctrl.signal }));
    if (r.ok && r.status === 200 && Array.isArray(r.data?.features)) {
      const p = r.data.features[0]?.properties || {};
      const cc = String(p.countrycode || '').toUpperCase();
      if (!cc) { sawValidEmpty = true; throw new Error('empty'); }
      return { ok: true, cc, country: p.country || '', region: p.state || p.county || '' };
    }
    throw new Error('pho_unavailable');
  };
  try {
    const res = await Promise.any([parseBdc(), parseNom(), parsePho()]);
    memoSet(GEO_MEMO, key, { data: res, exp: Date.now() + GEO_MEMO_TTL_MS }, 128);
    return { ...res };
  } catch {
    if (sawValidEmpty) return { ok: true, cc: '', country: 'Unknown / Ocean', region: '' };
    return { ok: false, cc: '', country: null, region: '' };
  } finally {
    ctrl.abort();
    for (const t of timers) clearTimeout(t);
  }
}

export async function screenEudrDeforestationRisk(rawInput, commodity = 'coffee', operatorName = 'EU Operator GmbH', shared = null) {
  const repaired = convertAndRepairEudrInput(rawInput);
  if (!repaired.repaired_geojson?.features?.length) return { ok: false, error: repaired.errors?.[0] || repaired.diagnostics?.flatMap(d => d.errors || [])[0] || 'Invalid EUDR geometry input.', repaired };
  const feat = repaired.repaired_geojson.features[0];
  const centroid = extractCentroid(feat.geometry);
  if (!centroid) return { ok: false, error: 'Could not extract valid WGS84 centroid.', repaired };
  const [lon, lat] = centroid;
  const declaredCc = (typeof feat.properties?.ProducerCountry === 'string' ? feat.properties.ProducerCountry : '').trim().toUpperCase();
  const gate = typeof shared?.gate === 'function' ? shared.gate : createConcurrencyGate(4);
  const stacReq = (datetime) => gate(() => fetchJson('https://earth-search.aws.element84.com/v1/search', {
    method: 'POST', timeoutMs: 6500, retries: 0,
    jsonBody: { collections: ['sentinel-2-l2a'], intersects: { type: 'Point', coordinates: [lon, lat] }, datetime, query: { 'eo:cloud_cover': { lt: 30 } }, limit: 1 },
  }));

  const nowMs = Date.now();
  const recentWindow = `${new Date(nowMs - 420 * 86_400_000).toISOString().slice(0, 19)}Z/${new Date(nowMs).toISOString().slice(0, 19)}Z`;
  const [geo, elevRes, s2020Res, s2026Res] = await Promise.all([
    reverseGeocodeFast(lat, lon, gate),
    gate(() => fetchJson(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`, { timeoutMs: 5000, retries: 0, cfCacheTtl: 86400 })),
    stacReq('2020-01-01T00:00:00Z/2020-12-31T23:59:59Z'),
    stacReq(recentWindow),
  ]);
  const unavailable = [];
  if (!geo.ok) unavailable.push('reverse_geocode');
  if (!elevRes.ok || !Array.isArray(elevRes.data?.elevation)) unavailable.push('elevation');
  if (!s2020Res.ok || !Array.isArray(s2020Res.data?.features)) unavailable.push('sentinel2_2020');
  if (!s2026Res.ok || !Array.isArray(s2026Res.data?.features)) unavailable.push('sentinel2_recent');
  const partial = unavailable.length > 0;
  const resolvedCc = geo.ok ? geo.cc : '';
  const countryName = geo.ok ? (geo.country || 'Unknown / Ocean') : null;
  const region = geo.ok ? (geo.region || '') : '';
  const elevationM = Array.isArray(elevRes.data?.elevation) ? elevRes.data.elevation[0] : null;
  const scene2020 = s2020Res.ok && Array.isArray(s2020Res.data?.features) ? (s2020Res.data.features[0] || null) : null;
  const scene2026 = s2026Res.ok && Array.isArray(s2026Res.data?.features) ? (s2026Res.data.features[0] || null) : null;
  const effectiveCc = geo.ok ? resolvedCc : '';
  const euCountryTier = !geo.ok || !effectiveCc
    ? null
    : EUDR_HIGH_RISK.has(effectiveCc) ? 'HIGH_RISK_ENHANCED_DD'
    : EUDR_LOW_RISK.has(effectiveCc) ? 'LOW_RISK_SIMPLIFIED_DD'
    : 'STANDARD_RISK_FULL_DD';
  const flags = [
    !geo.ok && 'GEOCODE-UNAVAILABLE: Reverse-geocoding upstreams failed; country risk tier withheld.',
    geo.ok && !resolvedCc && 'OCEAN-OR-UNMAPPED: Coordinates do not resolve to a terrestrial sovereign country.',
    (!s2020Res.ok || !s2026Res.ok) && 'SENTINEL2-UNAVAILABLE: Copernicus Sentinel-2 STAC imagery unavailable.',
    declaredCc && resolvedCc && declaredCc !== resolvedCc && `COUNTRY-MISMATCH: Declared ProducerCountry="${declaredCc}" != GPS country="${resolvedCc}" (${countryName}).`,
    Math.abs(lat) <= 23.5 && 'TROPICAL-BIOME-BAND: Plot lies in tropical belt (|lat| <= 23.5°) — verify Dec 31, 2020 canopy via attached Sentinel-2 scenes.',
    !repaired.valid_original && `GEOMETRY-REPAIRED: Fixed ${repaired.total_errors_found} geometry error(s) and ${repaired.pre_fixes_applied.length} schema fix(es).`,
  ].filter(Boolean);

  const safeOperator = (typeof operatorName === 'string' && operatorName.trim() ? operatorName : 'EU Operator GmbH').trim().slice(0, 120);
  const safeCommodity = (typeof commodity === 'string' && commodity.trim() ? commodity : 'coffee').trim().slice(0, 60);
  const ddsXmlStub = `<?xml version="1.0" encoding="UTF-8"?>\n<eudr:DueDiligenceStatement xmlns:eudr="urn:eu:ec:traces:eudr:dds:v2">\n  <eudr:OperatorName>${escXml(safeOperator)}</eudr:OperatorName>\n  <eudr:Commodity>${escXml(safeCommodity)}</eudr:Commodity>\n  <eudr:CountryOfProduction>${escXml(effectiveCc || 'XX')}</eudr:CountryOfProduction>\n  <eudr:EuCountryRiskTier>${escXml(euCountryTier || 'UNAVAILABLE')}</eudr:EuCountryRiskTier>\n  <eudr:CutoffDate>2020-12-31</eudr:CutoffDate>\n  <eudr:PlotCount>${repaired.feature_count}</eudr:PlotCount>\n  <eudr:TotalAreaHa>${repaired.total_area_ha}</eudr:TotalAreaHa>\n  <eudr:CentroidLonLat>${lon},${lat}</eudr:CentroidLonLat>\n  <eudr:BaselineSentinel2Scene2020>${escXml(scene2020?.id || 'UNAVAILABLE')}</eudr:BaselineSentinel2Scene2020>\n  <eudr:VerificationSentinel2Scene2026>${escXml(scene2026?.id || 'UNAVAILABLE')}</eudr:VerificationSentinel2Scene2026>\n</eudr:DueDiligenceStatement>`;

  return {
    ok: true, partial, unavailable, checked_at_utc: new Date().toISOString(), centroid_lon_lat: [lon, lat], elevation_meters: elevationM,
    sovereign_location: { country_code: resolvedCc || null, country_name: countryName, region, declared_country: declaredCc || null },
    eu_commission_2025_1093_tier: euCountryTier,
    satellite_evidence_sentinel2: {
      cutoff_2020_scene_id: scene2020?.id || null, cutoff_2020_datetime: scene2020?.properties?.datetime || null,
      cutoff_2020_cloud_pct: scene2020?.properties?.['eo:cloud_cover'] ?? null, cutoff_2020_thumbnail: scene2020?.assets?.thumbnail?.href || null,
      latest_2026_scene_id: scene2026?.id || null, latest_2026_datetime: scene2026?.properties?.datetime || null,
      latest_2026_cloud_pct: scene2026?.properties?.['eo:cloud_cover'] ?? null, latest_2026_thumbnail: scene2026?.assets?.thumbnail?.href || null,
    },
    risk_flags: flags,
    geometry_summary: { source_format: repaired.source_format, feature_count: repaired.feature_count, total_area_ha: repaired.total_area_ha, pre_fixes_applied: repaired.pre_fixes_applied },
    traces_dds_xml_stub: ddsXmlStub, repaired_geojson: repaired.repaired_geojson,
  };
}

class InvalidDocumentInput extends Error {}

function requireField(condition, message) {
  if (!condition) throw new InvalidDocumentInput(message);
}

function documentResult(input, build) {
  try {
    requireField(input && typeof input === 'object' && !Array.isArray(input), 'Supply a JSON object.');
    return build(input);
  } catch (error) {
    if (!(error instanceof InvalidDocumentInput)) throw error;
    return { __httpError: true, status: 400, code: 'INVALID_DOCUMENT_INPUT', error: error.message };
  }
}

function textField(value, label, max, required = true) {
  if (!required && value === undefined) return '';
  requireField(typeof value === 'string' && value.length <= max && !hasNonPrintableOrSurrogate(value, true),
    `${label} must contain up to ${max} printable characters.`);
  const text = value.trim();
  requireField(!required || text, `${label} is required.`);
  return text;
}

// Preserve the decimal representation through line rounding and tax aggregation.
// Bound both the submitted precision and scale before performing BigInt arithmetic.
function decimalUnits(value, scale, field, positive = false) {
  const raw = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';
  requireField(/^\d{1,14}(?:\.\d{1,12})?$/.test(raw), `${field} must be a non-negative decimal.`);
  const [whole, fractional = ''] = raw.split('.');
  const fraction = fractional.replace(/0+$/, '');
  requireField(fraction.length <= scale, `${field} supports at most ${scale} decimal places.`);
  const units = BigInt(whole + fraction.padEnd(scale, '0'));
  requireField(!positive || units > 0n, `${field} must be greater than zero.`);
  return units;
}

function roundedRatio(numerator, denominator) {
  return (numerator + denominator / 2n) / denominator;
}

function decimalString(units, scale, minDecimals = 0) {
  const digits = units.toString().padStart(scale + 1, '0');
  if (!scale) return digits;
  const fraction = digits.slice(-scale).replace(/0+$/, '').padEnd(minDecimals, '0');
  return digits.slice(0, -scale) + (fraction ? '.' + fraction : '');
}

function decimalNumber(units, scale, field) {
  // JSON numbers must round-trip without losing units. Keep a spare digit for
  // products such as CSV and payment displays that reformat via toFixed().
  requireField(units <= 999999999999999n, `${field} exceeds the supported precision.`);
  const asNumber = Number(decimalString(units, scale));
  requireField(asNumber.toFixed(scale) === decimalString(units, scale, scale), `${field} cannot be represented safely.`);
  return asNumber;
}

export function buildEuCbamReport(input) {
  return documentResult(input, cbamEstimate);
}

function cbamEstimate(data) {
  const digits = textField(data.cnCode, 'cnCode', 8);
  requireField(/^\d{8}$/.test(digits), 'cnCode must contain exactly eight digits.');
  const origin = textField(data.originCountry, 'originCountry', 2).toUpperCase();
  requireField(/^[A-Z]{2}$/.test(origin), 'originCountry must be a two-letter country code.');
  const mass = decimalUnits(data.massTonnes, 4, 'massTonnes', true);
  const tonnes = decimalNumber(mass, 4, 'massTonnes');
  const name = textField(data.importerName, 'importerName', 200, false);
  const eori = textField(data.importerEori, 'importerEori', 17, false).toUpperCase();
  const quarter = textField(data.reportingQuarter, 'reportingQuarter', 7, false);
  requireField(!eori || /^[A-Z]{2}[A-Z0-9]{5,15}$/.test(eori), 'importerEori has an invalid format.');
  requireField(!quarter || /^\d{4}-Q[1-4]$/.test(quarter), 'Use YYYY-Q1 through YYYY-Q4 for reportingQuarter.');

  const rule = CBAM_RULES.find(([prefix]) => digits.startsWith(prefix));
  requireField(rule?.[1] !== 'electricity', 'Electricity uses MWh, which this mass-based estimate does not support.');
  const sector = rule?.[1] || 'unmatched';
  const warnings = [
    'This is a prefix-based estimate and an internal XML draft. Verify actual coverage and reporting requirements before use.',
  ];
  if (!rule) warnings.push('No sector match. Scope and certificate cost cannot be established.');
  if (!name || !eori || !quarter) warnings.push('Supply importerName, importerEori and reportingQuarter for an XML draft.');
  const price = data.euEtsPriceEurPerT === undefined ? null : decimalUnits(data.euEtsPriceEurPerT, 2, 'euEtsPriceEurPerT');
  const paid = decimalUnits(data.carbonPricePaidEurPerT === undefined ? 0 : data.carbonPricePaidEurPerT, 2, 'carbonPricePaidEurPerT');
  if (price === null) warnings.push('No ETS reference price supplied. Certificate cost is unavailable.');
  if (data.carbonPricePaidEurPerT === undefined) warnings.push('Estimate assumes no carbon price paid in the country of origin.');

  function factor(field, defaultValue) {
    if (data[field] !== undefined && data[field] !== null) return decimalUnits(data[field], 6, field);
    if (defaultValue === undefined) return null;
    warnings.push(`${field} was omitted. The estimate uses an illustrative sector factor.`);
    return decimalUnits(defaultValue, 6, field);
  }
  const direct = factor('directSeeOverride', rule?.[3]);
  const indirect = factor('indirectSeeOverride', rule?.[4]);
  const amount = rate => rate === null ? null : roundedRatio(mass * rate, 1000000n);
  const directTotal = amount(direct), indirectTotal = amount(indirect);
  const total = directTotal === null || indirectTotal === null ? null : directTotal + indirectTotal;
  const estimate = !rule || total === null || price === null ? null : roundedRatio(total * (price > paid ? price - paid : 0n), 10000n);
  const asNumber = (units, scale) => units === null ? null : decimalNumber(units, scale, 'Emission or price');
  const emissions = {
    mass_tonnes: tonnes,
    direct_see_tco2_per_t: asNumber(direct, 6), indirect_see_tco2_per_t: asNumber(indirect, 6),
    direct_emissions_tco2e: asNumber(directTotal, 4), indirect_emissions_tco2e: asNumber(indirectTotal, 4),
    total_embedded_emissions_tco2e: asNumber(total, 4), eu_ets_reference_eur_per_t: asNumber(price, 2),
    third_country_carbon_price_eur_per_t: asNumber(paid, 2), estimated_cbam_certificate_cost_eur: asNumber(estimate, 2),
  };
  const draft = name && eori && quarter && estimate !== null
    ? `<?xml version="1.0" encoding="UTF-8"?>
<!-- Internal estimate only. Not a validated registry submission. -->
<cbam:QReport xmlns:cbam="urn:eu:ec:taxud:cbam:qreport:v1">
  <cbam:ReportingPeriod>${quarter}</cbam:ReportingPeriod>
  <cbam:Declarant><cbam:Name>${escXml(name)}</cbam:Name><cbam:EORI>${eori}</cbam:EORI></cbam:Declarant>
  <cbam:ImportedGoods><cbam:Item>
    <cbam:CNCode>${digits}</cbam:CNCode><cbam:Sector>${sector}</cbam:Sector><cbam:CountryOfOrigin>${origin}</cbam:CountryOfOrigin>
    <cbam:NetMassTonnes>${tonnes}</cbam:NetMassTonnes>
    <cbam:DirectEmissionsTCO2e>${emissions.direct_emissions_tco2e}</cbam:DirectEmissionsTCO2e>
    <cbam:IndirectEmissionsTCO2e>${emissions.indirect_emissions_tco2e}</cbam:IndirectEmissionsTCO2e>
    <cbam:TotalEmbeddedEmissionsTCO2e>${emissions.total_embedded_emissions_tco2e}</cbam:TotalEmbeddedEmissionsTCO2e>
    <cbam:CarbonPricePaidEURPerT>${emissions.third_country_carbon_price_eur_per_t}</cbam:CarbonPricePaidEURPerT>
    <cbam:EstimatedCbamCertificateCostEUR>${emissions.estimated_cbam_certificate_cost_eur}</cbam:EstimatedCbamCertificateCostEUR>
  </cbam:Item></cbam:ImportedGoods>
</cbam:QReport>` : null;
  return {
    in_cbam_annex_i_scope: Boolean(rule), cn_code_8_digit: digits, sector, sector_label: rule?.[2] || 'Unmatched CN prefix',
    reporting_quarter: quarter || null, origin_country: origin, emissions, warnings,
    assessment_basis: 'indicative_prefix_match', cbam_quarterly_xml: draft,
  };
}

export function validateGs1Gtin(rawGtin) {
  const digits = typeof rawGtin === 'string' || Number.isSafeInteger(rawGtin) ? String(rawGtin).trim() : '';
  const invalid = (error, expected = null) => ({ valid: false, digits: digits.slice(0, 32), gtin14: '', expected_check_digit: expected, error });
  if (!/^(?:\d{8}|\d{12,14})$/.test(digits) || /^0+$/.test(digits)) {
    return invalid('GTIN must contain 8, 12, 13 or 14 digits and cannot be all zeros.');
  }
  const body = digits.slice(0, -1);
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += Number(body[i]) * ((body.length - i) % 2 ? 3 : 1);
  const expected = (10 - (sum % 10)) % 10;
  if (Number(digits.slice(-1)) !== expected) return invalid(`Invalid GS1 check digit. Expected ${expected}.`, expected);
  return { valid: true, digits, gtin14: digits.padStart(14, '0'), expected_check_digit: expected, error: null };
}

export function buildEuDppPassport(input) {
  return documentResult(input, passportDraft);
}

function passportDraft(data) {
  const gtinCheck = validateGs1Gtin(data.gtin);
  const withheld = {
    gtin_validation: gtinCheck, gs1_digital_link_uri: null, qr_preview_url: null,
    passport_json_ld: null, shopify_metafield_json: null, embed_script_tag: null,
  };
  if (!gtinCheck.valid) return { ...withheld, warnings: [gtinCheck.error] };
  const domain = textField(data.domain, 'domain', 264, false).replace(/^https:\/\//i, '').replace(/\/$/, '').toLowerCase();
  const serial = textField(data.serial, 'serial', 40, false);
  requireField(!domain || (domain.length <= 253 && domain.includes('.') &&
    domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))),
  'domain must be a hostname without a path, port or credentials.');
  requireField(!serial || (/^[\w.-]+$/.test(serial) && !/^\.\.?$/.test(serial)), 'Unsupported serial format.');
  const link = domain ? `https://${domain}/01/${gtinCheck.gtin14}${serial ? '/21/' + serial : ''}` : null;
  const jsonLd = {
    '@context': ['https://schema.org', 'https://vocabulary.uncefact.org/untp/dpp/0.5.0/'],
    '@type': ['Product', 'DigitalProductPassport'], gtin14: gtinCheck.gtin14,
  };
  const product = textField(data.productName, 'productName', 140, false);
  const brand = textField(data.brand, 'brand', 100, false);
  const category = textField(data.category, 'category', 60, false);
  const country = textField(data.countryOfOrigin, 'countryOfOrigin', 2, false).toUpperCase();
  requireField(!country || /^[A-Z]{2}$/.test(country), 'countryOfOrigin must be a two-letter country code.');
  if (product) jsonLd.name = product;
  if (brand) jsonLd.brand = { '@type': 'Brand', name: brand };
  if (category) jsonLd.category = category;
  if (country) jsonLd.countryOfOrigin = country;
  if (serial) jsonLd.serialNumber = serial;
  if (link) jsonLd.url = link;

  const sustainability = {};
  for (const [field, key, scale, limit] of [
    ['carbonFootprintKg', 'carbonFootprintKgCO2e', 6, Infinity],
    ['recycledContentPct', 'recycledMaterialPercent', 4, 100],
    ['repairabilityScore', 'repairabilityIndexOutOf10', 4, 10],
    ['sparePartsYears', 'sparePartsAvailabilityYears', 0, Infinity],
  ]) {
    if (data[field] === undefined) continue;
    const value = decimalNumber(decimalUnits(data[field], scale, field), scale, field);
    requireField(value <= limit, `${field} cannot exceed ${limit}.`);
    sustainability[key] = value;
  }
  if (Object.keys(sustainability).length) jsonLd.sustainability = sustainability;
  return {
    gtin_validation: gtinCheck, gs1_digital_link_uri: link,
    qr_preview_url: link ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(link)}` : null,
    warnings: ['Draft based on supplied fields. A checksum does not verify ownership or registry status.',
      ...(!link ? ['Supply a domain to construct a Digital Link.'] : [])],
    passport_json_ld: jsonLd,
    shopify_metafield_json: { namespace: 'eu_dpp', key: 'digital_product_passport', type: 'json', value: JSON.stringify(jsonLd) },
    embed_script_tag: `<script type="application/ld+json">\n${safeJsonLd(jsonLd)}\n</script>`,
  };
}

const MAX_INVOICE_LINES = 100;
const INVOICE_EXEMPTIONS = new Map([
  ['kleinunternehmer_de', 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).'],
  ['franchise_tva_fr', 'TVA non applicable, art. 293 B du CGI.'],
]);

function invoiceLine(item, i) {
  const label = `items[${i}]`;
  requireField(item && typeof item === 'object' && !Array.isArray(item), `${label} must be an object.`);
  requireField(Object.keys(item).every(key => ['description', 'qty', 'unitPrice', 'unitCode'].includes(key)),
    `${label} supports only description, qty, unitPrice and unitCode. Apply one invoice-wide VAT rate.`);
  const description = textField(item.description, `${label}.description`, 180);
  const unitCode = item.unitCode === undefined ? 'C62' : textField(item.unitCode, `${label}.unitCode`, 3);
  requireField(/^[A-Z0-9]{2,3}$/.test(unitCode), `${label}.unitCode must be a two- or three-character unit code.`);
  const qty = decimalUnits(item.qty, 6, `${label}.qty`, true);
  const price = decimalUnits(item.unitPrice, 6, `${label}.unitPrice`);
  const cents = roundedRatio(qty * price, 10000000000n);
  requireField(price === 0n || cents > 0n, `${label} is below one half cent. Increase the quantity or use a different unit.`);
  return {
    id: i + 1, description, unitCode, qty: decimalString(qty, 6), unitPrice: decimalString(price, 6, 2),
    cents, lineTotal: decimalNumber(cents, 2, `${label}.lineTotal`),
  };
}

export function generateEn16931Invoice(input) {
  return documentResult(input, invoiceDraft);
}

function invoiceDraft(data) {
  const { format = 'xrechnung', currency = 'EUR', taxScheme = 'standard', items } = data;
  requireField(Array.isArray(items) && items.length > 0 && items.length <= MAX_INVOICE_LINES,
    `Supply 1 to ${MAX_INVOICE_LINES} items. No rows were exported.`);
  const safeItems = Array.from(items, invoiceLine);
  const safeFmt = textField(format, 'format', 12).toLowerCase();
  requireField(['xrechnung', 'factur-x'].includes(safeFmt), 'Use xrechnung or factur-x for format.');
  const safeCur = textField(currency, 'currency', 3).toUpperCase();
  const currencies = Intl.supportedValuesOf?.('currency') || ['EUR', 'USD', 'GBP', 'CHF'];
  requireField(currencies.includes(safeCur) && new Intl.NumberFormat('en', {
    style: 'currency', currency: safeCur,
  }).resolvedOptions().maximumFractionDigits === 2, 'Use a supported currency with two decimal places.');
  const isExempt = INVOICE_EXEMPTIONS.has(taxScheme);
  requireField(taxScheme === 'standard' || isExempt, 'Unsupported taxScheme.');
  const rate = decimalUnits(isExempt && data.vatRatePct === undefined ? 0 : data.vatRatePct, 2, 'vatRatePct');
  requireField(rate <= 3000n, 'Supported VAT rates range from 0 to 30 percent.');
  requireField(!isExempt || rate === 0n, 'Tax-exempt invoices require a zero VAT rate.');
  const effectiveVat = decimalNumber(rate, 2, 'vatRatePct');
  const taxCatCode = isExempt ? 'E' : rate === 0n ? 'Z' : 'S';
  const exemptReason = INVOICE_EXEMPTIONS.get(taxScheme) || '';
  const invoiceNumber = textField(data.invoiceNumber, 'invoiceNumber', 140);
  const safeDate = textField(data.issueDate, 'issueDate', 10);
  const parsed = new Date(`${safeDate}T00:00:00Z`);
  requireField(/^\d{4}-\d{2}-\d{2}$/.test(safeDate) && !safeDate.startsWith('0000') &&
    Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(safeDate), 'issueDate must be an actual YYYY-MM-DD date.');
  const sellerName = textField(data.sellerName, 'sellerName', 200);
  const sellerVat = textField(data.sellerVat, 'sellerVat', 40, false);
  const sellerIban = textField(data.sellerIban, 'sellerIban', 48, false).replace(/ /g, '').toUpperCase();
  const buyerName = textField(data.buyerName, 'buyerName', 200);
  const buyerReference = textField(data.buyerReference, 'buyerReference', 140, safeFmt === 'xrechnung');

  const netCents = safeItems.reduce((sum, row) => sum + row.cents, 0n);
  const taxCents = roundedRatio(netCents * rate, 10000n);
  const netTotal = decimalNumber(netCents, 2, 'Invoice net');
  const taxTotal = decimalNumber(taxCents, 2, 'Invoice tax');
  const grossTotal = decimalNumber(netCents + taxCents, 2, 'Invoice gross');
  const xml = safeFmt === 'factur-x'
    ? `<?xml version="1.0" encoding="UTF-8"?>\n<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"><rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:en16931</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext><rsm:ExchangedDocument><ram:ID>${escXml(invoiceNumber)}</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">${safeDate.replace(/-/g, '')}</udt:DateTimeString></ram:IssueDateTime>${exemptReason ? `<ram:IncludedNote><ram:Content>${escXml(exemptReason)}</ram:Content></ram:IncludedNote>` : ''}</rsm:ExchangedDocument><rsm:SupplyChainTradeTransaction>${safeItems.map((it) => `<ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>${it.id}</ram:LineID></ram:AssociatedDocumentLineDocument><ram:SpecifiedTradeProduct><ram:Name>${escXml(it.description)}</ram:Name></ram:SpecifiedTradeProduct><ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${it.unitPrice}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement><ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${it.unitCode}">${it.qty}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery><ram:SpecifiedLineTradeSettlement><ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${taxCatCode}</ram:CategoryCode><ram:RateApplicablePercent>${effectiveVat.toFixed(2)}</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${it.lineTotal.toFixed(2)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>`).join('')}<ram:ApplicableHeaderTradeAgreement>${buyerReference ? `<ram:BuyerReference>${escXml(buyerReference)}</ram:BuyerReference>` : ''}<ram:SellerTradeParty><ram:Name>${escXml(sellerName)}</ram:Name>${sellerVat ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${escXml(sellerVat)}</ram:ID></ram:SpecifiedTaxRegistration>` : ''}</ram:SellerTradeParty><ram:BuyerTradeParty><ram:Name>${escXml(buyerName)}</ram:Name></ram:BuyerTradeParty></ram:ApplicableHeaderTradeAgreement><ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>${escXml(safeCur)}</ram:InvoiceCurrencyCode>${sellerIban ? `<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${escXml(sellerIban)}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>` : ''}<ram:ApplicableTradeTax><ram:CalculatedAmount>${taxTotal.toFixed(2)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>${exemptReason ? `<ram:ExemptionReason>${escXml(exemptReason)}</ram:ExemptionReason>` : ''}<ram:BasisAmount>${netTotal.toFixed(2)}</ram:BasisAmount><ram:CategoryCode>${taxCatCode}</ram:CategoryCode><ram:RateApplicablePercent>${effectiveVat.toFixed(2)}</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>${netTotal.toFixed(2)}</ram:LineTotalAmount><ram:TaxBasisTotalAmount>${netTotal.toFixed(2)}</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</ram:TaxTotalAmount><ram:GrandTotalAmount>${grossTotal.toFixed(2)}</ram:GrandTotalAmount><ram:DuePayableAmount>${grossTotal.toFixed(2)}</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`
    : `<?xml version="1.0" encoding="UTF-8"?>\n<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"><cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID><cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID><cbc:ID>${escXml(invoiceNumber)}</cbc:ID><cbc:IssueDate>${safeDate}</cbc:IssueDate><cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>${exemptReason ? `<cbc:Note>${escXml(exemptReason)}</cbc:Note>` : ''}<cbc:DocumentCurrencyCode>${escXml(safeCur)}</cbc:DocumentCurrencyCode><cbc:BuyerReference>${escXml(buyerReference)}</cbc:BuyerReference><cac:AccountingSupplierParty><cac:Party>${sellerVat ? `<cac:PartyTaxScheme><cbc:CompanyID>${escXml(sellerVat)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ''}<cac:PartyLegalEntity><cbc:RegistrationName>${escXml(sellerName)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty><cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>${escXml(buyerName)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>${sellerIban ? `<cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode><cac:PayeeFinancialAccount><cbc:ID>${escXml(sellerIban)}</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans>` : ''}<cac:TaxTotal><cbc:TaxAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>${taxCatCode}</cbc:ID><cbc:Percent>${effectiveVat.toFixed(2)}</cbc:Percent>${exemptReason ? `<cbc:TaxExemptionReason>${escXml(exemptReason)}</cbc:TaxExemptionReason>` : ''}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal><cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="${escXml(safeCur)}">${grossTotal.toFixed(2)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="${escXml(safeCur)}">${grossTotal.toFixed(2)}</cbc:PayableAmount></cac:LegalMonetaryTotal>${safeItems.map((it) => `<cac:InvoiceLine><cbc:ID>${it.id}</cbc:ID><cbc:InvoicedQuantity unitCode="${it.unitCode}">${it.qty}</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="${escXml(safeCur)}">${it.lineTotal.toFixed(2)}</cbc:LineExtensionAmount><cac:Item><cbc:Name>${escXml(it.description)}</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>${taxCatCode}</cbc:ID><cbc:Percent>${effectiveVat.toFixed(2)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="${escXml(safeCur)}">${it.unitPrice}</cbc:PriceAmount></cac:Price></cac:InvoiceLine>`).join('')}</ubl:Invoice>`;
  const selfCheck = validateEinvoiceXml(xml);
  requireField(selfCheck.valid && selfCheck.invoice?.net_total === netTotal &&
    selfCheck.invoice.tax_total === taxTotal && selfCheck.invoice.gross_total === grossTotal &&
    selfCheck.invoice.amount_due === grossTotal, 'Generated XML failed consistency checks. No document exported.');
  requireField(!sellerIban || (selfCheck.invoice.iban === sellerIban && !selfCheck.warnings.some(msg => msg.includes('IBAN-MOD97'))),
    'sellerIban must have a valid format and checksum.');
  return {
    format: safeFmt, tax_scheme: taxScheme, draft_checks_passed: true, self_validated_en16931: null, line_count: safeItems.length,
    validation_scope: 'Selected structural and arithmetic checks only. Review before issue.',
    validation_warnings: [
      ...selfCheck.warnings,
      'Draft only. Full EN 16931, XRechnung and Factur-X validation has not been run. Complete postal addresses and payment terms before issue.',
    ],
    totals: { net: netTotal, tax: taxTotal, gross: grossTotal, currency: safeCur, vat_rate_pct: effectiveVat },
    xml, epc_girocode_payload: selfCheck.epc_girocode_payload, invoice_review_csv: selfCheck.invoice_review_csv || '',
    datev_extf_csv: '', validation_errors: selfCheck.errors,
  };
}
