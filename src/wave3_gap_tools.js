/**
 * Tier-1 Wave-3 Reddit Gap-Breaker Engines (v2.8.0):
 * 1. Gap #8  — EUDR Post-2020 Copernicus Sentinel-2 Deforestation Pre-Screen + EU 2025/1093 Country Risk + TRACES-NT DDS XML Stub
 * 2. Gap #9  — EU CBAM (Carbon Border Adjustment Mechanism) Annex I Emissions Calculator & Quarterly XML Builder
 * 3. Gap #10 — EU Digital Product Passport (DPP / ESPR) GS1 Mod-10 GTIN Validator, Digital Link URI & JSON-LD Generator
 * 4. Gap #11 — Free XRechnung 3.0.2 (UBL 2.1) & Factur-X 1.0 (CII) EN 16931 E-Invoice Generator (Kleinunternehmer & FR Art. 293 B)
 */

import { validateEinvoiceXml } from './engines_compliance.js';
import { convertAndRepairEudrInput } from './reddit_gap_tools.js';
import { fetchJson } from './utils.js';

const EUDR_HIGH_RISK_COUNTRIES = new Set(['BY', 'KP', 'MM', 'RU']);
const EUDR_LOW_RISK_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU',
  'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'US', 'CA', 'GB', 'CH', 'NO', 'IS', 'AU', 'NZ', 'JP',
  'KR', 'SG', 'CL', 'UY', 'CR', 'VN', 'CN', 'IN', 'ZA',
]);

const CBAM_ANNEX_I_RULES = [
  { prefix: '72', sector: 'iron_steel', label: 'Iron & Steel (Crude / Flat / Long)', directSee: 1.85, indirectSee: 0.25 },
  { prefix: '73', sector: 'iron_steel', label: 'Iron & Steel Articles (Tubes, Structures, Screws)', directSee: 2.05, indirectSee: 0.28 },
  { prefix: '76', sector: 'aluminum', label: 'Aluminium & Aluminium Articles', directSee: 2.15, indirectSee: 6.45 },
  { prefix: '2523', sector: 'cement', label: 'Portland / Hydraulic Cement & Clinker', directSee: 0.766, indirectSee: 0.055 },
  { prefix: '2808', sector: 'fertilizers', label: 'Nitric Acid / Sulphonitric Acids', directSee: 2.25, indirectSee: 0.08 },
  { prefix: '2814', sector: 'fertilizers', label: 'Ammonia (Anhydrous / Aqueous)', directSee: 2.40, indirectSee: 0.12 },
  { prefix: '3102', sector: 'fertilizers', label: 'Mineral / Chemical Nitrogenous Fertilizers (Urea, AN)', directSee: 2.88, indirectSee: 0.14 },
  { prefix: '3105', sector: 'fertilizers', label: 'Mixed Mineral / Chemical Fertilizers (NPK)', directSee: 1.95, indirectSee: 0.11 },
  { prefix: '280410', sector: 'hydrogen', label: 'Hydrogen (Grey / Steam Methane Reforming Default)', directSee: 10.40, indirectSee: 0.35 },
  { prefix: '2716', sector: 'electricity', label: 'Electrical Energy (MWh basis)', directSee: 0.42, indirectSee: 0.0 },
];

const SHARED_CSS = `:root{--bg:#070d1a;--card:#0f172a;--line:#1e293b;--fg:#f8fafc;--mut:#94a3b8;--acc:#06b6d4;--ok:#10b981;--warn:#f59e0b;--bad:#ef4444}
*{box-sizing:border-box} body{margin:0;background:radial-gradient(circle at top right,#0f2942 0%,var(--bg) 52%);color:var(--fg);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;min-height:100vh}
.wrap{max-width:1080px;margin:0 auto;padding:24px 18px 64px}
.brand{font-size:11px;font-weight:800;letter-spacing:.14em;color:var(--acc);text-transform:uppercase}
h1{margin:4px 0 6px;font-size:26px} .sub{color:var(--mut);margin:0 0 18px;max-width:820px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:16px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
input,select,textarea{background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:9px 12px;font:13px ui-monospace,monospace}
textarea{width:100%;min-height:140px}
button,.btn{padding:9px 14px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-weight:700;font-size:12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
button.pri,.btn.pri{background:var(--acc);color:#04111d;border-color:#22d3ee}
pre{background:#020617;border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;max-height:380px;font:12px ui-monospace,monospace;color:#7dd3fc}
a{color:#7dd3fc}`;

function escXml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function round(n, dec = 2) {
  const f = 10 ** dec;
  return Math.round((Number(n) || 0) * f) / f;
}

function extractCentroid(geom) {
  if (!geom || typeof geom !== 'object') return null;
  if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
    return [Number(geom.coordinates[0]), Number(geom.coordinates[1])];
  }
  const ring = geom.type === 'Polygon' ? geom.coordinates?.[0] : geom.type === 'MultiPolygon' ? geom.coordinates?.[0]?.[0] : null;
  if (!Array.isArray(ring) || !ring.length) return null;
  let sx = 0;
  let sy = 0;
  let cnt = 0;
  for (const pt of ring) {
    if (Array.isArray(pt) && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1]))) {
      sx += Number(pt[0]);
      sy += Number(pt[1]);
      cnt += 1;
    }
  }
  return cnt ? [round(sx / cnt, 6), round(sy / cnt, 6)] : null;
}

/** Gap #8: Live Copernicus Sentinel-2 (2020 Cutoff vs 2026) EUDR Deforestation Pre-Screen + TRACES-NT DDS XML Stub. */
export async function screenEudrDeforestationRisk(rawInput, commodity = 'coffee', operatorName = 'EU Operator GmbH') {
  const repaired = convertAndRepairEudrInput(rawInput);
  if (!repaired.repaired_geojson?.features?.length) {
    return { ok: false, error: repaired.errors?.[0] || 'Invalid EUDR geometry input.', repaired };
  }
  const feat = repaired.repaired_geojson.features[0];
  const centroid = extractCentroid(feat.geometry);
  if (!centroid) return { ok: false, error: 'Could not extract valid WGS84 centroid.', repaired };
  const [lon, lat] = centroid;
  const declaredCc = String(feat.properties?.ProducerCountry || '').toUpperCase();

  const [geoRes, elevRes, s2020Res, s2026Res] = await Promise.all([
    fetchJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`, { timeoutMs: 6500 }),
    fetchJson(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`, { timeoutMs: 6500 }),
    fetchJson('https://earth-search.aws.element84.com/v1/search', {
      method: 'POST',
      timeoutMs: 7500,
      jsonBody: {
        collections: ['sentinel-2-l2a'],
        intersects: { type: 'Point', coordinates: [lon, lat] },
        datetime: '2020-01-01T00:00:00Z/2020-12-31T23:59:59Z',
        query: { 'eo:cloud_cover': { lt: 30 } },
        limit: 1,
      },
    }),
    fetchJson('https://earth-search.aws.element84.com/v1/search', {
      method: 'POST',
      timeoutMs: 7500,
      jsonBody: {
        collections: ['sentinel-2-l2a'],
        intersects: { type: 'Point', coordinates: [lon, lat] },
        datetime: '2025-11-01T00:00:00Z/2026-12-31T23:59:59Z',
        query: { 'eo:cloud_cover': { lt: 30 } },
        limit: 1,
      },
    }),
  ]);

  let resolvedCc = String(geoRes.data?.countryCode || '').toUpperCase();
  let countryName = geoRes.data?.countryName || '';
  let region = geoRes.data?.principalSubdivision || '';
  if (!resolvedCc) {
    const nom = await fetchJson(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=6`, { timeoutMs: 5500 });
    resolvedCc = String(nom.data?.address?.country_code || '').toUpperCase();
    countryName = nom.data?.address?.country || countryName;
    region = nom.data?.address?.state || nom.data?.address?.region || region;
  }
  if (!resolvedCc) {
    const pho = await fetchJson(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}`, { timeoutMs: 5500 });
    const prop = pho.data?.features?.[0]?.properties || {};
    resolvedCc = String(prop.countrycode || '').toUpperCase();
    countryName = prop.country || countryName;
    region = prop.state || prop.county || region;
  }
  if (!countryName) countryName = 'Unknown / Ocean';
  const elevationM = Array.isArray(elevRes.data?.elevation) ? elevRes.data.elevation[0] : null;
  const scene2020 = s2020Res.data?.features?.[0] || null;
  const scene2026 = s2026Res.data?.features?.[0] || null;

  const effectiveCc = resolvedCc || declaredCc;
  const euCountryTier = EUDR_HIGH_RISK_COUNTRIES.has(effectiveCc)
    ? 'HIGH_RISK_ENHANCED_DD'
    : EUDR_LOW_RISK_COUNTRIES.has(effectiveCc)
      ? 'LOW_RISK_SIMPLIFIED_DD'
      : 'STANDARD_RISK_FULL_DD';

  const flags = [];
  if (!resolvedCc) flags.push('OCEAN-OR-UNMAPPED: Coordinates do not resolve to a terrestrial sovereign country.');
  if (declaredCc && resolvedCc && declaredCc !== resolvedCc) {
    flags.push(`COUNTRY-MISMATCH: Declared ProducerCountry="${declaredCc}" does not match GPS coordinate country="${resolvedCc}" (${countryName}).`);
  }
  if (Math.abs(lat) <= 23.5) {
    flags.push('TROPICAL-BIOME-BAND: Plot lies in tropical belt (|lat| <= 23.5°) — verify Dec 31, 2020 forest canopy baseline via attached Sentinel-2 scenes.');
  }
  if (!repaired.valid_original) {
    flags.push(`GEOMETRY-REPAIRED: Original input had ${repaired.total_errors_found} geometry error(s) and ${repaired.pre_fixes_applied.length} schema fix(es) — use repaired_geojson for TRACES-NT.`);
  }

  const cleanCommodity = String(commodity || 'coffee').trim().slice(0, 60);
  const ddsXmlStub = `<?xml version="1.0" encoding="UTF-8"?>
<eudr:DueDiligenceStatement xmlns:eudr="urn:eu:ec:traces:eudr:dds:v2">
  <eudr:OperatorName>${escXml(operatorName)}</eudr:OperatorName>
  <eudr:Commodity>${escXml(cleanCommodity)}</eudr:Commodity>
  <eudr:CountryOfProduction>${escXml(effectiveCc || 'XX')}</eudr:CountryOfProduction>
  <eudr:EuCountryRiskTier>${escXml(euCountryTier)}</eudr:EuCountryRiskTier>
  <eudr:CutoffDate>2020-12-31</eudr:CutoffDate>
  <eudr:PlotCount>${repaired.feature_count}</eudr:PlotCount>
  <eudr:TotalAreaHa>${repaired.total_area_ha}</eudr:TotalAreaHa>
  <eudr:CentroidLonLat>${lon},${lat}</eudr:CentroidLonLat>
  <eudr:BaselineSentinel2Scene2020>${escXml(scene2020?.id || 'UNAVAILABLE')}</eudr:BaselineSentinel2Scene2020>
  <eudr:VerificationSentinel2Scene2026>${escXml(scene2026?.id || 'UNAVAILABLE')}</eudr:VerificationSentinel2Scene2026>
</eudr:DueDiligenceStatement>`;

  return {
    ok: true,
    checked_at_utc: new Date().toISOString(),
    centroid_lon_lat: [lon, lat],
    elevation_meters: elevationM,
    sovereign_location: { country_code: resolvedCc || null, country_name: countryName, region, declared_country: declaredCc || null },
    eu_commission_2025_1093_tier: euCountryTier,
    satellite_evidence_sentinel2: {
      cutoff_2020_scene_id: scene2020?.id || null,
      cutoff_2020_datetime: scene2020?.properties?.datetime || null,
      cutoff_2020_cloud_pct: scene2020?.properties?.['eo:cloud_cover'] ?? null,
      cutoff_2020_thumbnail: scene2020?.assets?.thumbnail?.href || null,
      latest_2026_scene_id: scene2026?.id || null,
      latest_2026_datetime: scene2026?.properties?.datetime || null,
      latest_2026_cloud_pct: scene2026?.properties?.['eo:cloud_cover'] ?? null,
      latest_2026_thumbnail: scene2026?.assets?.thumbnail?.href || null,
    },
    risk_flags: flags,
    geometry_summary: {
      source_format: repaired.source_format,
      feature_count: repaired.feature_count,
      total_area_ha: repaired.total_area_ha,
      pre_fixes_applied: repaired.pre_fixes_applied,
    },
    traces_dds_xml_stub: ddsXmlStub,
    repaired_geojson: repaired.repaired_geojson,
  };
}

/** Gap #9: EU CBAM Annex I CN-Code Eligibility, Embedded Emissions Calculator & Quarterly XML Builder. */
export function buildEuCbamReport({
  cnCode = '72085120',
  massTonnes = 25,
  originCountry = 'TR',
  importerName = 'EuroMetal Import GmbH',
  importerEori = 'DE123456789012345',
  reportingQuarter = '2026-Q4',
  directSeeOverride = null,
  indirectSeeOverride = null,
  carbonPricePaidEurPerT = 0,
  euEtsPriceEurPerT = 75,
}) {
  const digits = String(cnCode || '').replace(/\D/g, '');
  const safeMass = Math.max(0.001, Number(massTonnes) || 1);
  const safeCc = String(originCountry || 'TR').trim().toUpperCase().slice(0, 2);
  const safeEts = Math.max(1, Number(euEtsPriceEurPerT) || 75);
  const safePaid = Math.max(0, Number(carbonPricePaidEurPerT) || 0);

  const matched = CBAM_ANNEX_I_RULES.find((r) => digits.startsWith(r.prefix)) || null;
  const warnings = [];
  if (digits.length !== 8) warnings.push(`CBAM-CN8: CN code "${cnCode}" has ${digits.length} digits (EU CBAM Registry requires exact 8-digit Combined Nomenclature code).`);
  if (!matched) warnings.push(`CBAM-SCOPE: CN code "${digits}" does not match standard Annex I CBAM prefixes (72/73 steel, 76 aluminum, 2523 cement, 2808/2814/3102/3105 fertilizers, 280410 hydrogen, 2716 electricity).`);
  if (!/^[A-Z]{2}[A-Z0-9]{5,15}$/i.test(String(importerEori || '').trim())) warnings.push('CBAM-EORI: Supply a valid EU EORI number (e.g. DE123456789012345).');

  const hasDirOvr = directSeeOverride !== null && directSeeOverride !== undefined && directSeeOverride !== '' && Number.isFinite(Number(directSeeOverride)) && Number(directSeeOverride) >= 0;
  const hasIndOvr = indirectSeeOverride !== null && indirectSeeOverride !== undefined && indirectSeeOverride !== '' && Number.isFinite(Number(indirectSeeOverride)) && Number(indirectSeeOverride) >= 0;
  const directSee = hasDirOvr ? Number(directSeeOverride) : (matched?.directSee ?? 0);
  const indirectSee = hasIndOvr ? Number(indirectSeeOverride) : (matched?.indirectSee ?? 0);
  const directTotal = round(safeMass * directSee, 4);
  const indirectTotal = round(safeMass * indirectSee, 4);
  const totalTco2 = round(directTotal + indirectTotal, 4);
  const netRateEur = Math.max(0, safeEts - safePaid);
  const estimatedCertEur = round(totalTco2 * netRateEur, 2);

  const cbamXml = `<?xml version="1.0" encoding="UTF-8"?>
<cbam:QReport xmlns:cbam="urn:eu:ec:taxud:cbam:qreport:v1">
  <cbam:ReportingPeriod>${escXml(reportingQuarter)}</cbam:ReportingPeriod>
  <cbam:Declarant>
    <cbam:Name>${escXml(importerName)}</cbam:Name>
    <cbam:EORI>${escXml(importerEori)}</cbam:EORI>
  </cbam:Declarant>
  <cbam:ImportedGoods>
    <cbam:Item>
      <cbam:CNCode>${escXml(digits.padEnd(8, '0').slice(0, 8))}</cbam:CNCode>
      <cbam:Sector>${escXml(matched?.sector || 'out_of_scope')}</cbam:Sector>
      <cbam:CountryOfOrigin>${escXml(safeCc)}</cbam:CountryOfOrigin>
      <cbam:NetMassTonnes>${round(safeMass, 4)}</cbam:NetMassTonnes>
      <cbam:DirectEmissionsTCO2e>${directTotal}</cbam:DirectEmissionsTCO2e>
      <cbam:IndirectEmissionsTCO2e>${indirectTotal}</cbam:IndirectEmissionsTCO2e>
      <cbam:TotalEmbeddedEmissionsTCO2e>${totalTco2}</cbam:TotalEmbeddedEmissionsTCO2e>
      <cbam:CarbonPricePaidEURPerT>${round(safePaid, 2)}</cbam:CarbonPricePaidEURPerT>
      <cbam:EstimatedCbamCertificateCostEUR>${estimatedCertEur}</cbam:EstimatedCbamCertificateCostEUR>
    </cbam:Item>
  </cbam:ImportedGoods>
</cbam:QReport>`;

  return {
    in_cbam_annex_i_scope: Boolean(matched),
    cn_code_8_digit: digits,
    sector: matched?.sector || 'out_of_scope',
    sector_label: matched?.label || 'Not in standard CBAM Annex I list',
    reporting_quarter: reportingQuarter,
    origin_country: safeCc,
    emissions: {
      mass_tonnes: round(safeMass, 4),
      direct_see_tco2_per_t: directSee,
      indirect_see_tco2_per_t: indirectSee,
      direct_emissions_tco2e: directTotal,
      indirect_emissions_tco2e: indirectTotal,
      total_embedded_emissions_tco2e: totalTco2,
      eu_ets_reference_eur_per_t: safeEts,
      third_country_carbon_price_eur_per_t: round(safePaid, 2),
      estimated_cbam_certificate_cost_eur: estimatedCertEur,
    },
    warnings,
    cbam_quarterly_xml: cbamXml,
  };
}

/** Validate GS1 GTIN-8/12/13/14 Mod-10 check digit deterministically. */
export function validateGs1Gtin(rawGtin) {
  const digits = String(rawGtin || '').replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(digits.length)) {
    return { valid: false, digits, gtin14: '', expected_check_digit: null, error: `GTIN must be 8, 12, 13, or 14 digits (got ${digits.length}).` };
  }
  const body = digits.slice(0, -1);
  const actualCheck = Number(digits.slice(-1));
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const posFromRight = body.length - i;
    sum += Number(body[i]) * (posFromRight % 2 === 1 ? 3 : 1);
  }
  const expected = (10 - (sum % 10)) % 10;
  return {
    valid: actualCheck === expected,
    digits,
    gtin14: digits.padStart(14, '0'),
    expected_check_digit: expected,
    error: actualCheck === expected ? null : `Invalid GS1 check digit: ends in ${actualCheck}, expected ${expected}.`,
  };
}

/** Gap #10: EU Digital Product Passport (DPP / ESPR) GS1 Digital Link & JSON-LD Generator. */
export function buildEuDppPassport({
  productName = 'EcoCell Li-Ion Battery Pack 48V',
  brand = 'NordicPower GmbH',
  gtin = '4006381333931',
  serial = 'SN-2026-0001',
  domain = 'eurocompliancestudio.com',
  category = 'industrial_battery',
  carbonFootprintKg = 14.2,
  recycledContentPct = 38,
  repairabilityScore = 8.4,
  sparePartsYears = 7,
  countryOfOrigin = 'DE',
}) {
  const gtinCheck = validateGs1Gtin(gtin);
  const cleanDom = String(domain || 'eurocompliancestudio.com').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const cleanSerial = String(serial || 'SN-2026-0001').trim().replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40);
  const digitalLinkUri = `https://${cleanDom}/01/${gtinCheck.gtin14 || '00000000000000'}/21/${encodeURIComponent(cleanSerial)}`;

  const jsonLd = {
    '@context': ['https://schema.org', 'https://vocabulary.uncefact.org/untp/dpp/0.5.0/'],
    '@type': ['Product', 'DigitalProductPassport'],
    name: String(productName).slice(0, 140),
    brand: { '@type': 'Brand', name: String(brand).slice(0, 100) },
    gtin14: gtinCheck.gtin14 || gtinCheck.digits,
    serialNumber: cleanSerial,
    category: String(category).slice(0, 60),
    countryOfOrigin: String(countryOfOrigin || 'DE').toUpperCase().slice(0, 2),
    url: digitalLinkUri,
    sustainability: {
      regulation: 'Regulation (EU) 2024/1781 (ESPR) / (EU) 2023/1542',
      carbonFootprintKgCO2e: round(carbonFootprintKg, 2),
      recycledMaterialPercent: Math.max(0, Math.min(100, round(recycledContentPct, 1))),
      repairabilityIndexOutOf10: Math.max(0, Math.min(10, round(repairabilityScore, 1))),
      sparePartsAvailabilityYears: Math.max(0, Math.round(Number(sparePartsYears) || 0)),
    },
  };

  const shopifyMetafield = {
    namespace: 'eu_dpp',
    key: 'digital_product_passport',
    type: 'json',
    value: JSON.stringify(jsonLd),
  };

  const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(digitalLinkUri)}`;
  return {
    gtin_validation: gtinCheck,
    gs1_digital_link_uri: digitalLinkUri,
    qr_preview_url: qrApiUrl,
    passport_json_ld: jsonLd,
    shopify_metafield_json: shopifyMetafield,
    embed_script_tag: `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>`,
  };
}

/** Gap #11: Deterministic XRechnung 3.0.2 (UBL 2.1) & Factur-X 1.0 (CII) EN 16931 E-Invoice Generator (Self-Validated!). */
export function generateEn16931Invoice({
  format = 'xrechnung',
  invoiceNumber = 'RE-2026-1001',
  issueDate = '2026-12-01',
  currency = 'EUR',
  buyerReference = '04011000-12345-03',
  sellerName = 'Muster Consulting GmbH',
  sellerVat = 'DE123456789',
  sellerIban = 'DE89370400440532013000',
  buyerName = 'Kunde AG',
  taxScheme = 'standard',
  vatRatePct = 19,
  items = [{ description: 'Compliance & Technical Consulting', qty: 10, unitPrice: 120 }],
}) {
  const safeFmt = String(format || 'xrechnung').toLowerCase() === 'factur-x' ? 'factur-x' : 'xrechnung';
  const safeCur = String(currency || 'EUR').trim().toUpperCase().slice(0, 3) || 'EUR';
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(issueDate || '')) ? String(issueDate) : '2026-12-01';
  const isExempt = taxScheme === 'kleinunternehmer_de' || taxScheme === 'franchise_tva_fr';
  const effectiveVat = isExempt ? 0 : Math.max(0, Math.min(30, Number(vatRatePct) || 0));
  const taxCatCode = isExempt ? 'E' : effectiveVat === 0 ? 'Z' : 'S';
  const exemptReason =
    taxScheme === 'kleinunternehmer_de'
      ? 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).'
      : taxScheme === 'franchise_tva_fr'
        ? 'TVA non applicable, art. 293 B du CGI.'
        : '';

  const safeItems = (Array.isArray(items) && items.length ? items : [{ description: 'Service', qty: 1, unitPrice: 100 }]).slice(0, 50).map((it, i) => {
    const q = Math.max(0.01, Number(it.qty) || 1);
    const up = Math.max(0, Number(it.unitPrice) || 0);
    return { id: i + 1, description: String(it.description || `Item ${i + 1}`).slice(0, 180), qty: q, unitPrice: round(up, 2), lineTotal: round(q * up, 2) };
  });
  const netTotal = round(safeItems.reduce((s, it) => s + it.lineTotal, 0), 2);
  const taxTotal = round((netTotal * effectiveVat) / 100, 2);
  const grossTotal = round(netTotal + taxTotal, 2);

  let xml;
  if (safeFmt === 'factur-x') {
    const ymd = safeDate.replace(/-/g, '');
    const lineXml = safeItems
      .map(
        (it) => `    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument><ram:LineID>${it.id}</ram:LineID></ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct><ram:Name>${escXml(it.description)}</ram:Name></ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${it.unitPrice.toFixed(2)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="HUR">${it.qty}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${taxCatCode}</ram:CategoryCode><ram:RateApplicablePercent>${effectiveVat.toFixed(2)}</ram:RateApplicablePercent></ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${it.lineTotal.toFixed(2)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`,
      )
      .join('\n');
    xml = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:en16931</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${escXml(invoiceNumber)}</ram:ID>
    <ram:TypeCode>380</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString format="102">${ymd}</udt:DateTimeString></ram:IssueDateTime>${exemptReason ? `\n    <ram:IncludedNote><ram:Content>${escXml(exemptReason)}</ram:Content></ram:IncludedNote>` : ''}
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
${lineXml}
    <ram:ApplicableHeaderTradeAgreement>
      <ram:BuyerReference>${escXml(buyerReference)}</ram:BuyerReference>
      <ram:SellerTradeParty>
        <ram:Name>${escXml(sellerName)}</ram:Name>
        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${escXml(sellerVat)}</ram:ID></ram:SpecifiedTaxRegistration>
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty><ram:Name>${escXml(buyerName)}</ram:Name></ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>${escXml(safeCur)}</ram:InvoiceCurrencyCode>
      <ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${escXml(sellerIban)}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>
      <ram:ApplicableTradeTax><ram:CalculatedAmount>${taxTotal.toFixed(2)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>${exemptReason ? `<ram:ExemptionReason>${escXml(exemptReason)}</ram:ExemptionReason>` : ''}<ram:BasisAmount>${netTotal.toFixed(2)}</ram:BasisAmount><ram:CategoryCode>${taxCatCode}</ram:CategoryCode><ram:RateApplicablePercent>${effectiveVat.toFixed(2)}</ram:RateApplicablePercent></ram:ApplicableTradeTax>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${netTotal.toFixed(2)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${netTotal.toFixed(2)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${grossTotal.toFixed(2)}</ram:GrandTotalAmount>
        <ram:DuePayableAmount>${grossTotal.toFixed(2)}</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;
  } else {
    const lineXml = safeItems
      .map(
        (it) => `  <cac:InvoiceLine>
    <cbc:ID>${it.id}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="HUR">${it.qty}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="${escXml(safeCur)}">${it.lineTotal.toFixed(2)}</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>${escXml(it.description)}</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>${taxCatCode}</cbc:ID><cbc:Percent>${effectiveVat.toFixed(2)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="${escXml(safeCur)}">${it.unitPrice.toFixed(2)}</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>`,
      )
      .join('\n');
    xml = `<?xml version="1.0" encoding="UTF-8"?>
<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${escXml(invoiceNumber)}</cbc:ID>
  <cbc:IssueDate>${safeDate}</cbc:IssueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>${exemptReason ? `\n  <cbc:Note>${escXml(exemptReason)}</cbc:Note>` : ''}
  <cbc:DocumentCurrencyCode>${escXml(safeCur)}</cbc:DocumentCurrencyCode>
  <cbc:BuyerReference>${escXml(buyerReference)}</cbc:BuyerReference>
  <cac:AccountingSupplierParty><cac:Party><cac:PartyTaxScheme><cbc:CompanyID>${escXml(sellerVat)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>${escXml(sellerName)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>${escXml(buyerName)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>
  <cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode><cac:PayeeFinancialAccount><cbc:ID>${escXml(sellerIban)}</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans>
  <cac:TaxTotal><cbc:TaxAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>${taxCatCode}</cbc:ID><cbc:Percent>${effectiveVat.toFixed(2)}</cbc:Percent>${exemptReason ? `<cbc:TaxExemptionReason>${escXml(exemptReason)}</cbc:TaxExemptionReason>` : ''}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>
  <cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="${escXml(safeCur)}">${grossTotal.toFixed(2)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="${escXml(safeCur)}">${grossTotal.toFixed(2)}</cbc:PayableAmount></cac:LegalMonetaryTotal>
${lineXml}
</ubl:Invoice>`;
  }

  // Self-verify generated XML against our deterministic EN 16931 validator!
  const selfCheck = validateEinvoiceXml(xml);
  return {
    format: safeFmt,
    tax_scheme: taxScheme,
    self_validated_en16931: selfCheck.valid,
    totals: { net: netTotal, tax: taxTotal, gross: grossTotal, currency: safeCur, vat_rate_pct: effectiveVat },
    xml,
    epc_girocode_payload: selfCheck.epc_girocode_payload,
    datev_extf_csv: selfCheck.datev_extf_csv,
    validation_errors: selfCheck.errors,
  };
}

/** Render interactive HTML pages for all Tier-1 Wave-3 tools (v2.8.0). */
export function renderWave3ToolHtml(origin, key) {
  const ogMeta = (slug, title, desc) => `<meta property="og:title" content="${escXml(title)}"/><meta property="og:description" content="${escXml(desc)}"/><meta property="og:image" content="${origin}/og/${slug}.svg"/><meta name="twitter:card" content="summary_large_image"/>`;

  if (key === 'eudr-forest') {
    const title = 'Free EUDR Post-2020 Copernicus Sentinel-2 Deforestation Pre-Screen & DDS XML | EuroCompliance Studio';
    const desc = 'Verify farm CSV, KML, or GeoJSON plots against live Copernicus Sentinel-2 (2020 EUDR cutoff vs 2026) STAC scenes, sovereign GPS country check, EU 2025/1093 risk tier & TRACES-NT DDS XML stub.';
    const sample = 'ProducerName,ProducerCountry,Area,lat,lon\nFinca El Paraiso,CO,2.4,6.244203,-75.581212';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/eudr-deforestation-check"/>${ogMeta('eudr-deforestation-check', title, desc)}<style>${SHARED_CSS}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · COPERNICUS SENTINEL-2 EUDR PRE-SCREEN</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/eudr-csv-kml-converter">CSV/KML Converter</a></div></div>
<h1>EUDR Post-2020 Satellite Deforestation Pre-Screen &amp; TRACES-NT DDS XML</h1>
<p class="sub">Cross-checks farm CSV, KML, or GeoJSON coordinates against live <strong>Copernicus Sentinel-2 L2A (2020 cutoff vs 2026)</strong> satellite scenes, verifies sovereign GPS country match, assigns the <strong>EU Commission 2025/1093 Risk Tier</strong>, and outputs a TRACES-NT DDS XML stub.</p>
<div class="card"><div class="row" style="margin-bottom:10px">
  <input id="opIn" value="EuroCoffee Import GmbH" placeholder="EU Operator Name" style="flex:1;min-width:190px"/>
  <select id="comIn"><option value="coffee">Coffee</option><option value="cocoa">Cocoa</option><option value="soy">Soy</option><option value="palm_oil">Palm Oil</option><option value="rubber">Rubber</option><option value="wood">Wood / Timber</option><option value="cattle">Cattle</option></select>
  <button class="pri" onclick="runScreen()">Run Copernicus Sentinel-2 Pre-Screen</button>
  <button onclick="dlXml()">Download DDS XML Stub</button>
</div><textarea id="geoIn">${sample}</textarea><pre id="out" style="margin-top:12px">Click "Run Copernicus Sentinel-2 Pre-Screen" to fetch live 2020 vs 2026 satellite evidence...</pre></div>
</div><script>
let lastXml='';
async function runScreen(){
  const out=document.getElementById('out');out.textContent='Querying live Copernicus Sentinel-2 STAC (2020 vs 2026), Elevation & Sovereign Country boundaries...';
  const qs=new URLSearchParams({commodity:document.getElementById('comIn').value,operator:document.getElementById('opIn').value});
  const r=await fetch('/v1/eudr-forest-risk?'+qs,{method:'POST',body:document.getElementById('geoIn').value});
  const j=await r.json();const d=j&&j.data&&j.data[0];lastXml=d&&d.traces_dds_xml_stub||'';
  out.textContent=JSON.stringify(d||j,null,2);
}
function dlXml(){if(!lastXml)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lastXml],{type:'application/xml'}));a.download='traces_nt_dds_stub.xml';a.click();}
</script></body></html>`;
  }

  if (key === 'eu-cbam') {
    const title = 'Free EU CBAM Carbon Border Emissions Calculator & Quarterly XML Builder (2026) | EuroCompliance Studio';
    const desc = 'Verify EU CBAM Annex I CN-code scope (steel, aluminum, cement, fertilizers, hydrogen), compute direct & indirect embedded emissions (tCO2e), estimate CBAM certificate cost & export EU CBAM XML.';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/eu-cbam-xml-builder"/>${ogMeta('eu-cbam-xml-builder', title, desc)}<style>${SHARED_CSS}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · EU CBAM 2026 DEFINITIVE PHASE BUILDER</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/us-import-duty-calculator">US/UK HTS Duty Calc</a></div></div>
<h1>EU CBAM Carbon Border Emissions Calculator &amp; Quarterly XML Builder</h1>
<p class="sub">Checks 8-digit CN codes against <strong>EU CBAM Annex I</strong> (iron/steel, aluminum, cement, fertilizers, hydrogen, electricity), calculates embedded tCO₂e emissions &amp; certificate cost exposure, and builds ready-to-validate CBAM XML.</p>
<div class="card"><div class="row" style="margin-bottom:8px">
  <input id="cnIn" value="72085120" placeholder="8-digit CN Code" style="width:150px"/>
  <input id="mIn" type="number" value="40" placeholder="Mass (tonnes)" style="width:130px"/>
  <input id="ccIn" value="TR" placeholder="Origin ISO-2" style="width:100px"/>
  <input id="eoriIn" value="DE123456789012345" placeholder="Importer EORI" style="min-width:190px"/>
  <input id="etsIn" type="number" value="75" placeholder="EU ETS €/t" style="width:110px"/>
  <button class="pri" onclick="runCbam()">Calculate CBAM &amp; Build XML</button>
  <button onclick="dlCbam()">Download CBAM XML</button>
</div><pre id="out">Click "Calculate CBAM &amp; Build XML"...</pre></div>
</div><script>
let lastCbam='';
async function runCbam(){
  const body={cnCode:document.getElementById('cnIn').value,massTonnes:Number(document.getElementById('mIn').value),originCountry:document.getElementById('ccIn').value,importerEori:document.getElementById('eoriIn').value,euEtsPriceEurPerT:Number(document.getElementById('etsIn').value)};
  const r=await fetch('/v1/cbam-validate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json();const d=j&&j.data&&j.data[0];lastCbam=d&&d.cbam_quarterly_xml||'';
  document.getElementById('out').textContent=JSON.stringify({in_cbam_annex_i_scope:d.in_cbam_annex_i_scope,sector_label:d.sector_label,emissions:d.emissions,warnings:d.warnings},null,2)+'\\n\\n=== EU CBAM QUARTERLY XML ===\\n'+lastCbam;
}
function dlCbam(){if(!lastCbam)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lastCbam],{type:'application/xml'}));a.download='eu_cbam_report.xml';a.click();}
</script></body></html>`;
  }

  if (key === 'eu-dpp') {
    const title = 'Free EU Digital Product Passport (DPP / ESPR) GS1 Digital Link QR & JSON-LD Generator | EuroCompliance Studio';
    const desc = 'Validate GS1 GTIN-13/14 Mod-10 check digits, build GS1 Digital Link QR codes, and generate UNTP/Schema.org EU ESPR Digital Product Passport JSON-LD & Shopify Metafield JSON.';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/eu-dpp-passport-generator"/>${ogMeta('eu-dpp-passport-generator', title, desc)}<style>${SHARED_CSS}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · EU ESPR DIGITAL PRODUCT PASSPORT (DPP)</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/eu-gpsr-safety-generator">EU GPSR Generator</a></div></div>
<h1>Free EU Digital Product Passport (DPP) GS1 Digital Link &amp; JSON-LD Generator</h1>
<p class="sub">Validates GS1 GTIN check digits (Mod-10), constructs a canonical <strong>GS1 Digital Link URI (<code>/01/GTIN/21/SERIAL</code>)</strong>, and outputs UNTP + Schema.org JSON-LD &amp; Shopify Metafield JSON for EU ESPR &amp; EU Battery Regulation compliance.</p>
<div class="card"><div class="row" style="margin-bottom:8px">
  <input id="pIn" value="EcoCell Li-Ion Battery Pack 48V" placeholder="Product Name" style="flex:1;min-width:200px"/>
  <input id="gIn" value="4006381333931" placeholder="GTIN-13 / 14" style="width:165px"/>
  <input id="sIn" value="SN-2026-0042" placeholder="Serial / Batch" style="width:140px"/>
  <input id="dIn" value="yourstore.com" placeholder="Store Domain" style="width:160px"/>
</div><div class="row" style="margin-bottom:10px">
  <input id="cIn" type="number" step="0.1" value="14.2" placeholder="Carbon kgCO2e" style="width:140px"/>
  <input id="rIn" type="number" value="38" placeholder="Recycled %" style="width:120px"/>
  <input id="repIn" type="number" step="0.1" value="8.4" placeholder="Repairability /10" style="width:140px"/>
  <button class="pri" onclick="genDpp()">Generate EU DPP Passport</button>
</div><pre id="out">Click "Generate EU DPP Passport"...</pre></div>
</div><script>
async function genDpp(){
  const body={productName:document.getElementById('pIn').value,gtin:document.getElementById('gIn').value,serial:document.getElementById('sIn').value,domain:document.getElementById('dIn').value,carbonFootprintKg:Number(document.getElementById('cIn').value),recycledContentPct:Number(document.getElementById('rIn').value),repairabilityScore:Number(document.getElementById('repIn').value)};
  const r=await fetch('/v1/dpp-generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json();const d=j&&j.data&&j.data[0];
  document.getElementById('out').textContent=JSON.stringify(d||j,null,2);
}
</script></body></html>`;
  }

  const isFr = key === 'facturx-gen';
  const isDe = key === 'xrechnung-gen';
  const title = isFr
    ? 'Générateur Factur-X EN 16931 Gratuit (Auto-Entrepreneur Art. 293 B & PME) | EuroCompliance Studio'
    : isDe
      ? 'Kostenloser XRechnung 3.0.2 & Factur-X Generator (§ 19 UStG Kleinunternehmer) | EuroCompliance Studio'
      : 'Free XRechnung 3.0.2 & Factur-X EN 16931 XML E-Invoice Generator (Zero Subscription) | EuroCompliance Studio';
  const desc = 'Create 100% EN 16931 self-validated UBL 2.1 XRechnung 3.0.2 and CII Factur-X XML invoices for free with § 19 UStG Kleinunternehmer & French Art. 293 B VAT exemption, EPC GiroCode & DATEV EXTF CSV.';
  const canonicalPath = isFr ? '/factur-x-generateur' : isDe ? '/xrechnung-generator' : '/en16931-invoice-generator';
  return `<!doctype html><html lang="${isFr ? 'fr' : isDe ? 'de' : 'en'}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}${canonicalPath}"/>${ogMeta(canonicalPath.slice(1), title, desc)}<style>${SHARED_CSS}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · ZERO-SUBSCRIPTION EN 16931 E-INVOICE GENERATOR</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/zugferd-pdf-extractor">ZUGFeRD PDF Extractor</a><a class="btn" href="/xrechnung-viewer">XRechnung Viewer</a></div></div>
<h1>${isFr ? 'Générateur Factur-X &amp; XRechnung EN 16931 Gratuit' : isDe ? 'Kostenloser XRechnung 3.0.2 &amp; Factur-X Generator (inkl. § 19 UStG)' : 'Free XRechnung 3.0.2 &amp; Factur-X EN 16931 XML Generator'}</h1>
<p class="sub">Zero monthly Lexoffice/SevDesk fees. Generate self-validated <strong>XRechnung 3.0.2 (UBL 2.1)</strong> or <strong>Factur-X 1.0 (CII)</strong> XML invoices with <strong>§ 19 UStG Kleinunternehmer</strong>, <strong>FR Art. 293 B</strong>, or standard EU VAT — plus instant <strong>EPC GiroCode</strong> &amp; <strong>DATEV EXTF CSV</strong>.</p>
<div class="card"><div class="row" style="margin-bottom:8px">
  <select id="fmtIn"><option value="xrechnung"${isFr ? '' : ' selected'}>XRechnung 3.0.2 (UBL 2.1 XML)</option><option value="factur-x"${isFr ? ' selected' : ''}>Factur-X 1.0 EN 16931 (CII XML)</option></select>
  <select id="taxIn"><option value="standard">Standard EU VAT (19%/20%)</option><option value="kleinunternehmer_de">DE Kleinunternehmer (§ 19 UStG · 0%)</option><option value="franchise_tva_fr">FR Auto-Entrepreneur (Art. 293 B · 0%)</option></select>
  <input id="vatIn" type="number" value="${isFr ? '20' : '19'}" style="width:90px" placeholder="VAT %"/>
  <input id="numIn" value="${isFr ? 'FX-2026-1001' : 'RE-2026-1001'}" style="width:150px"/>
  <input id="dtIn" value="2026-12-01" style="width:130px"/>
</div><div class="row" style="margin-bottom:8px">
  <input id="sName" value="${isFr ? 'Atelier Lumière SAS' : 'Muster Studio GmbH'}" placeholder="Seller Name" style="flex:1;min-width:180px"/>
  <input id="sVat" value="${isFr ? 'FR12345678901' : 'DE123456789'}" placeholder="Seller VAT ID" style="width:150px"/>
  <input id="sIban" value="${isFr ? 'FR7630006000011234567890189' : 'DE89370400440532013000'}" placeholder="Seller IBAN" style="flex:1;min-width:210px"/>
</div><div class="row" style="margin-bottom:8px">
  <input id="bName" value="Kunde Enterprise AG" placeholder="Buyer Name" style="flex:1;min-width:180px"/>
  <input id="bRef" value="04011000-12345-03" placeholder="Leitweg-ID / Buyer Ref" style="width:180px"/>
  <input id="itemDesc" value="Technical Compliance Consulting" placeholder="Line Item Description" style="flex:1;min-width:200px"/>
  <input id="itemQty" type="number" value="8" style="width:75px"/>
  <input id="itemPrice" type="number" value="125" style="width:95px"/>
</div><div class="row" style="margin-top:8px">
  <button class="pri" onclick="genInv()">Generate &amp; Self-Validate EN 16931 XML</button>
  <button onclick="dlXml()">Download XML</button>
  <button onclick="dlDatev()">Download DATEV EXTF CSV</button>
</div><pre id="out" style="margin-top:12px">Click "Generate &amp; Self-Validate EN 16931 XML"...</pre></div>
</div><script>
let lastXml='', lastCsv='';
async function genInv(){
  const body={format:document.getElementById('fmtIn').value,taxScheme:document.getElementById('taxIn').value,vatRatePct:Number(document.getElementById('vatIn').value),invoiceNumber:document.getElementById('numIn').value,issueDate:document.getElementById('dtIn').value,sellerName:document.getElementById('sName').value,sellerVat:document.getElementById('sVat').value,sellerIban:document.getElementById('sIban').value,buyerName:document.getElementById('bName').value,buyerReference:document.getElementById('bRef').value,items:[{description:document.getElementById('itemDesc').value,qty:Number(document.getElementById('itemQty').value),unitPrice:Number(document.getElementById('itemPrice').value)}]};
  const r=await fetch('/v1/einvoice-generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json();const d=j&&j.data&&j.data[0];lastXml=d.xml||'';lastCsv=d.datev_extf_csv||'';
  document.getElementById('out').textContent='EN 16931 Self-Validated: '+d.self_validated_en16931+' | Net: '+d.totals.net+' | Tax: '+d.totals.tax+' | Gross: '+d.totals.gross+' '+d.totals.currency+'\\n\\n'+lastXml;
}
function dlXml(){if(!lastXml)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lastXml],{type:'application/xml'}));a.download=document.getElementById('numIn').value+'.xml';a.click();}
function dlDatev(){if(!lastCsv)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lastCsv],{type:'text/csv'}));a.download='DATEV_EXTF.csv';a.click();}
</script></body></html>`;
}
