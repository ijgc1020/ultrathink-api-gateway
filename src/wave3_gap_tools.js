/** Wave-3 Pure Engines: Hedged Sentinel-2 EUDR Forest Pre-Screen, EU CBAM XML, EU DPP GS1 (XSS-safe), EN 16931 Generator (v3.1). */

import { validateEinvoiceXml } from './engines_compliance.js';
import { convertAndRepairEudrInput } from './reddit_gap_tools.js';
import { escXml, fetchJson, memoSet, round, safeJsonLd } from './utils.js';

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

function extractCentroid(geom) {
  if (!geom || typeof geom !== 'object') return null;
  if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) return [Number(geom.coordinates[0]), Number(geom.coordinates[1])];
  const ring = geom.type === 'Polygon' ? geom.coordinates?.[0] : geom.type === 'MultiPolygon' ? geom.coordinates?.[0]?.[0] : null;
  if (!Array.isArray(ring) || !ring.length) return null;
  let sx = 0, sy = 0, cnt = 0;
  for (const pt of ring) if (Array.isArray(pt) && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1]))) { sx += Number(pt[0]); sy += Number(pt[1]); cnt++; }
  return cnt ? [round(sx / cnt, 6), round(sy / cnt, 6)] : null;
}

/** Hedged parallel reverse-geocode (BigDataCloud + Nominatim + Photon) with isolate centroid cache. */
async function reverseGeocodeFast(lat, lon) {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const hit = GEO_MEMO.get(key);
  if (hit) return hit;
  const parseBdc = async () => {
    const r = await fetchJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`, { timeoutMs: 4500, retries: 0, cfCacheTtl: 86400 });
    const cc = String(r.data?.countryCode || '').toUpperCase();
    if (!cc) throw new Error('empty');
    return { cc, country: r.data?.countryName || '', region: r.data?.principalSubdivision || '' };
  };
  const parseNom = async () => {
    await new Promise((r) => setTimeout(r, 450));
    const r = await fetchJson(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=6`, { timeoutMs: 4500, retries: 0, cfCacheTtl: 86400 });
    const cc = String(r.data?.address?.country_code || '').toUpperCase();
    if (!cc) throw new Error('empty');
    return { cc, country: r.data?.address?.country || '', region: r.data?.address?.state || r.data?.address?.region || '' };
  };
  const parsePho = async () => {
    await new Promise((r) => setTimeout(r, 650));
    const r = await fetchJson(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}`, { timeoutMs: 4500, retries: 0, cfCacheTtl: 86400 });
    const p = r.data?.features?.[0]?.properties || {};
    const cc = String(p.countrycode || '').toUpperCase();
    if (!cc) throw new Error('empty');
    return { cc, country: p.country || '', region: p.state || p.county || '' };
  };
  try {
    const res = await Promise.any([parseBdc(), parseNom(), parsePho()]);
    return memoSet(GEO_MEMO, key, res, 128);
  } catch {
    return { cc: '', country: 'Unknown / Ocean', region: '' };
  }
}

export async function screenEudrDeforestationRisk(rawInput, commodity = 'coffee', operatorName = 'EU Operator GmbH') {
  const repaired = convertAndRepairEudrInput(rawInput);
  if (!repaired.repaired_geojson?.features?.length) return { ok: false, error: repaired.errors?.[0] || repaired.diagnostics?.flatMap(d => d.errors || [])[0] || 'Invalid EUDR geometry input.', repaired };
  const feat = repaired.repaired_geojson.features[0];
  const centroid = extractCentroid(feat.geometry);
  if (!centroid) return { ok: false, error: 'Could not extract valid WGS84 centroid.', repaired };
  const [lon, lat] = centroid;
  const declaredCc = String(feat.properties?.ProducerCountry || '').toUpperCase();
  const stacReq = (datetime) => fetchJson('https://earth-search.aws.element84.com/v1/search', {
    method: 'POST', timeoutMs: 6500, retries: 0,
    jsonBody: { collections: ['sentinel-2-l2a'], intersects: { type: 'Point', coordinates: [lon, lat] }, datetime, query: { 'eo:cloud_cover': { lt: 30 } }, limit: 1 },
  });

  const [geo, elevRes, s2020Res, s2026Res] = await Promise.all([
    reverseGeocodeFast(lat, lon),
    fetchJson(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`, { timeoutMs: 5000, retries: 0, cfCacheTtl: 86400 }),
    stacReq('2020-01-01T00:00:00Z/2020-12-31T23:59:59Z'),
    stacReq('2025-11-01T00:00:00Z/2026-12-31T23:59:59Z'),
  ]);
  const resolvedCc = geo.cc, countryName = geo.country || 'Unknown / Ocean', region = geo.region || '';
  const elevationM = Array.isArray(elevRes.data?.elevation) ? elevRes.data.elevation[0] : null;
  const scene2020 = s2020Res.data?.features?.[0] || null, scene2026 = s2026Res.data?.features?.[0] || null;
  const effectiveCc = resolvedCc || declaredCc;
  const euCountryTier = EUDR_HIGH_RISK.has(effectiveCc) ? 'HIGH_RISK_ENHANCED_DD' : EUDR_LOW_RISK.has(effectiveCc) ? 'LOW_RISK_SIMPLIFIED_DD' : 'STANDARD_RISK_FULL_DD';
  const flags = [
    !resolvedCc && 'OCEAN-OR-UNMAPPED: Coordinates do not resolve to a terrestrial sovereign country.',
    declaredCc && resolvedCc && declaredCc !== resolvedCc && `COUNTRY-MISMATCH: Declared ProducerCountry="${declaredCc}" != GPS country="${resolvedCc}" (${countryName}).`,
    Math.abs(lat) <= 23.5 && 'TROPICAL-BIOME-BAND: Plot lies in tropical belt (|lat| <= 23.5°) — verify Dec 31, 2020 canopy via attached Sentinel-2 scenes.',
    !repaired.valid_original && `GEOMETRY-REPAIRED: Fixed ${repaired.total_errors_found} geometry error(s) and ${repaired.pre_fixes_applied.length} schema fix(es).`,
  ].filter(Boolean);

  const ddsXmlStub = `<?xml version="1.0" encoding="UTF-8"?>\n<eudr:DueDiligenceStatement xmlns:eudr="urn:eu:ec:traces:eudr:dds:v2">\n  <eudr:OperatorName>${escXml(operatorName)}</eudr:OperatorName>\n  <eudr:Commodity>${escXml(String(commodity || 'coffee').trim().slice(0, 60))}</eudr:Commodity>\n  <eudr:CountryOfProduction>${escXml(effectiveCc || 'XX')}</eudr:CountryOfProduction>\n  <eudr:EuCountryRiskTier>${escXml(euCountryTier)}</eudr:EuCountryRiskTier>\n  <eudr:CutoffDate>2020-12-31</eudr:CutoffDate>\n  <eudr:PlotCount>${repaired.feature_count}</eudr:PlotCount>\n  <eudr:TotalAreaHa>${repaired.total_area_ha}</eudr:TotalAreaHa>\n  <eudr:CentroidLonLat>${lon},${lat}</eudr:CentroidLonLat>\n  <eudr:BaselineSentinel2Scene2020>${escXml(scene2020?.id || 'UNAVAILABLE')}</eudr:BaselineSentinel2Scene2020>\n  <eudr:VerificationSentinel2Scene2026>${escXml(scene2026?.id || 'UNAVAILABLE')}</eudr:VerificationSentinel2Scene2026>\n</eudr:DueDiligenceStatement>`;

  return {
    ok: true, checked_at_utc: new Date().toISOString(), centroid_lon_lat: [lon, lat], elevation_meters: elevationM,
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

export function buildEuCbamReport({
  cnCode = '72085120', massTonnes = 25, originCountry = 'TR', importerName = 'EuroMetal Import GmbH',
  importerEori = 'DE123456789012345', reportingQuarter = '2026-Q4', directSeeOverride = null,
  indirectSeeOverride = null, carbonPricePaidEurPerT = 0, euEtsPriceEurPerT = 75,
}) {
  const digits = String(cnCode || '').replace(/\D/g, ''), safeMass = Math.max(0.001, Number(massTonnes) || 1);
  const safeCc = String(originCountry || 'TR').trim().toUpperCase().slice(0, 2);
  const safeEts = Math.max(1, Number(euEtsPriceEurPerT) || 75), safePaid = Math.max(0, Number(carbonPricePaidEurPerT) || 0);
  const rule = CBAM_RULES.find(([prefix]) => digits.startsWith(prefix)) || null;
  const warnings = [
    digits.length !== 8 && `CBAM-CN8: CN code "${cnCode}" has ${digits.length} digits (expected 8-digit CN code).`,
    !rule && `CBAM-SCOPE: CN code "${digits}" does not match standard Annex I CBAM prefixes.`,
    !/^[A-Z]{2}[A-Z0-9]{5,15}$/i.test(String(importerEori || '').trim()) && 'CBAM-EORI: Supply a valid EU EORI number.',
  ].filter(Boolean);
  const pickSee = (ovr, fallback) => (ovr !== null && ovr !== undefined && ovr !== '' && Number.isFinite(Number(ovr)) && Number(ovr) >= 0 ? Number(ovr) : fallback);
  const directSee = pickSee(directSeeOverride, rule ? rule[3] : 0), indirectSee = pickSee(indirectSeeOverride, rule ? rule[4] : 0);
  const directTotal = round(safeMass * directSee, 4), indirectTotal = round(safeMass * indirectSee, 4);
  const totalTco2 = round(directTotal + indirectTotal, 4), estimatedCertEur = round(totalTco2 * Math.max(0, safeEts - safePaid), 2);
  const sector = rule ? rule[1] : 'out_of_scope';
  const cbamXml = `<?xml version="1.0" encoding="UTF-8"?>\n<cbam:QReport xmlns:cbam="urn:eu:ec:taxud:cbam:qreport:v1">\n  <cbam:ReportingPeriod>${escXml(reportingQuarter)}</cbam:ReportingPeriod>\n  <cbam:Declarant><cbam:Name>${escXml(importerName)}</cbam:Name><cbam:EORI>${escXml(importerEori)}</cbam:EORI></cbam:Declarant>\n  <cbam:ImportedGoods><cbam:Item><cbam:CNCode>${escXml(digits.padEnd(8, '0').slice(0, 8))}</cbam:CNCode><cbam:Sector>${escXml(sector)}</cbam:Sector><cbam:CountryOfOrigin>${escXml(safeCc)}</cbam:CountryOfOrigin><cbam:NetMassTonnes>${round(safeMass, 4)}</cbam:NetMassTonnes><cbam:DirectEmissionsTCO2e>${directTotal}</cbam:DirectEmissionsTCO2e><cbam:IndirectEmissionsTCO2e>${indirectTotal}</cbam:IndirectEmissionsTCO2e><cbam:TotalEmbeddedEmissionsTCO2e>${totalTco2}</cbam:TotalEmbeddedEmissionsTCO2e><cbam:CarbonPricePaidEURPerT>${round(safePaid, 2)}</cbam:CarbonPricePaidEURPerT><cbam:EstimatedCbamCertificateCostEUR>${estimatedCertEur}</cbam:EstimatedCbamCertificateCostEUR></cbam:Item></cbam:ImportedGoods>\n</cbam:QReport>`;
  return {
    in_cbam_annex_i_scope: Boolean(rule), cn_code_8_digit: digits, sector, sector_label: rule ? rule[2] : 'Not in standard CBAM Annex I list',
    reporting_quarter: reportingQuarter, origin_country: safeCc,
    emissions: { mass_tonnes: round(safeMass, 4), direct_see_tco2_per_t: directSee, indirect_see_tco2_per_t: indirectSee, direct_emissions_tco2e: directTotal, indirect_emissions_tco2e: indirectTotal, total_embedded_emissions_tco2e: totalTco2, eu_ets_reference_eur_per_t: safeEts, third_country_carbon_price_eur_per_t: round(safePaid, 2), estimated_cbam_certificate_cost_eur: estimatedCertEur },
    warnings, cbam_quarterly_xml: cbamXml,
  };
}

export function validateGs1Gtin(rawGtin) {
  const digits = String(rawGtin || '').replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(digits.length)) return { valid: false, digits, gtin14: '', expected_check_digit: null, error: `GTIN must be 8, 12, 13, or 14 digits (got ${digits.length}).` };
  const body = digits.slice(0, -1), actual = Number(digits.slice(-1));
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += Number(body[i]) * ((body.length - i) % 2 === 1 ? 3 : 1);
  const expected = (10 - (sum % 10)) % 10;
  return { valid: actual === expected, digits, gtin14: digits.padStart(14, '0'), expected_check_digit: expected, error: actual === expected ? null : `Invalid GS1 check digit: ends in ${actual}, expected ${expected}.` };
}

export function buildEuDppPassport({
  productName = 'EcoCell Li-Ion Battery Pack 48V', brand = 'NordicPower GmbH', gtin = '4006381333931',
  serial = 'SN-2026-0001', domain = 'eurocompliancestudio.com', category = 'industrial_battery',
  carbonFootprintKg = 14.2, recycledContentPct = 38, repairabilityScore = 8.4, sparePartsYears = 7, countryOfOrigin = 'DE',
}) {
  const gtinCheck = validateGs1Gtin(gtin);
  const cleanDom = String(domain || 'eurocompliancestudio.com').trim().replace(/^https?:\/\//i, '').replace(/[^A-Za-z0-9.-]/g, '').slice(0, 120) || 'eurocompliancestudio.com';
  const cleanSerial = String(serial || 'SN-2026-0001').trim().replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40);
  const digitalLinkUri = `https://${cleanDom}/01/${gtinCheck.gtin14 || '00000000000000'}/21/${encodeURIComponent(cleanSerial)}`;
  const jsonLd = {
    '@context': ['https://schema.org', 'https://vocabulary.uncefact.org/untp/dpp/0.5.0/'],
    '@type': ['Product', 'DigitalProductPassport'],
    name: String(productName).slice(0, 140), brand: { '@type': 'Brand', name: String(brand).slice(0, 100) },
    gtin14: gtinCheck.gtin14 || gtinCheck.digits, serialNumber: cleanSerial, category: String(category).slice(0, 60),
    countryOfOrigin: String(countryOfOrigin || 'DE').toUpperCase().slice(0, 2), url: digitalLinkUri,
    sustainability: {
      regulation: 'Regulation (EU) 2024/1781 (ESPR) / (EU) 2023/1542', carbonFootprintKgCO2e: round(carbonFootprintKg, 2),
      recycledMaterialPercent: Math.max(0, Math.min(100, round(recycledContentPct, 1))),
      repairabilityIndexOutOf10: Math.max(0, Math.min(10, round(repairabilityScore, 1))),
      sparePartsAvailabilityYears: Math.max(0, Math.round(Number(sparePartsYears) || 0)),
    },
  };
  return {
    gtin_validation: gtinCheck, gs1_digital_link_uri: digitalLinkUri,
    qr_preview_url: `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(digitalLinkUri)}`,
    passport_json_ld: jsonLd,
    shopify_metafield_json: { namespace: 'eu_dpp', key: 'digital_product_passport', type: 'json', value: JSON.stringify(jsonLd) },
    embed_script_tag: `<script type="application/ld+json">\n${safeJsonLd(jsonLd)}\n</script>`,
  };
}

export function generateEn16931Invoice({
  format = 'xrechnung', invoiceNumber = 'RE-2026-1001', issueDate = '2026-12-01', currency = 'EUR',
  buyerReference = '04011000-12345-03', sellerName = 'Muster Consulting GmbH', sellerVat = 'DE123456789',
  sellerIban = 'DE89370400440532013000', buyerName = 'Kunde AG', taxScheme = 'standard', vatRatePct = 19,
  items = [{ description: 'Compliance & Technical Consulting', qty: 10, unitPrice: 120 }],
}) {
  const safeFmt = String(format || 'xrechnung').toLowerCase() === 'factur-x' ? 'factur-x' : 'xrechnung';
  const safeCur = String(currency || 'EUR').trim().toUpperCase().slice(0, 3) || 'EUR';
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(issueDate || '')) ? String(issueDate) : '2026-12-01';
  const isExempt = taxScheme === 'kleinunternehmer_de' || taxScheme === 'franchise_tva_fr';
  const effectiveVat = isExempt ? 0 : Math.max(0, Math.min(30, Number(vatRatePct) || 0));
  const taxCatCode = isExempt ? 'E' : effectiveVat === 0 ? 'Z' : 'S';
  const exemptReason = taxScheme === 'kleinunternehmer_de' ? 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).' : taxScheme === 'franchise_tva_fr' ? 'TVA non applicable, art. 293 B du CGI.' : '';
  const safeItems = (Array.isArray(items) && items.length ? items : [{ description: 'Service', qty: 1, unitPrice: 100 }]).slice(0, 50).map((it, i) => {
    const q = Math.max(0.01, Number(it.qty) || 1), up = Math.max(0, Number(it.unitPrice) || 0);
    return { id: i + 1, description: String(it.description || `Item ${i + 1}`).slice(0, 180), qty: q, unitPrice: round(up, 2), lineTotal: round(q * up, 2) };
  });
  const netTotal = round(safeItems.reduce((s, it) => s + it.lineTotal, 0), 2);
  const taxTotal = round((netTotal * effectiveVat) / 100, 2), grossTotal = round(netTotal + taxTotal, 2);

  const xml = safeFmt === 'factur-x'
    ? `<?xml version="1.0" encoding="UTF-8"?>\n<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"><rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:en16931</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext><rsm:ExchangedDocument><ram:ID>${escXml(invoiceNumber)}</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">${safeDate.replace(/-/g, '')}</udt:DateTimeString></ram:IssueDateTime>${exemptReason ? `<ram:IncludedNote><ram:Content>${escXml(exemptReason)}</ram:Content></ram:IncludedNote>` : ''}</rsm:ExchangedDocument><rsm:SupplyChainTradeTransaction>${safeItems.map((it) => `<ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>${it.id}</ram:LineID></ram:AssociatedDocumentLineDocument><ram:SpecifiedTradeProduct><ram:Name>${escXml(it.description)}</ram:Name></ram:SpecifiedTradeProduct><ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${it.unitPrice.toFixed(2)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement><ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="HUR">${it.qty}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery><ram:SpecifiedLineTradeSettlement><ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${taxCatCode}</ram:CategoryCode><ram:RateApplicablePercent>${effectiveVat.toFixed(2)}</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${it.lineTotal.toFixed(2)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>`).join('')}<ram:ApplicableHeaderTradeAgreement><ram:BuyerReference>${escXml(buyerReference)}</ram:BuyerReference><ram:SellerTradeParty><ram:Name>${escXml(sellerName)}</ram:Name><ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${escXml(sellerVat)}</ram:ID></ram:SpecifiedTaxRegistration></ram:SellerTradeParty><ram:BuyerTradeParty><ram:Name>${escXml(buyerName)}</ram:Name></ram:BuyerTradeParty></ram:ApplicableHeaderTradeAgreement><ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>${escXml(safeCur)}</ram:InvoiceCurrencyCode><ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${escXml(sellerIban)}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans><ram:ApplicableTradeTax><ram:CalculatedAmount>${taxTotal.toFixed(2)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>${exemptReason ? `<ram:ExemptionReason>${escXml(exemptReason)}</ram:ExemptionReason>` : ''}<ram:BasisAmount>${netTotal.toFixed(2)}</ram:BasisAmount><ram:CategoryCode>${taxCatCode}</ram:CategoryCode><ram:RateApplicablePercent>${effectiveVat.toFixed(2)}</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>${netTotal.toFixed(2)}</ram:LineTotalAmount><ram:TaxBasisTotalAmount>${netTotal.toFixed(2)}</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</ram:TaxTotalAmount><ram:GrandTotalAmount>${grossTotal.toFixed(2)}</ram:GrandTotalAmount><ram:DuePayableAmount>${grossTotal.toFixed(2)}</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`
    : `<?xml version="1.0" encoding="UTF-8"?>\n<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"><cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID><cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID><cbc:ID>${escXml(invoiceNumber)}</cbc:ID><cbc:IssueDate>${safeDate}</cbc:IssueDate><cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>${exemptReason ? `<cbc:Note>${escXml(exemptReason)}</cbc:Note>` : ''}<cbc:DocumentCurrencyCode>${escXml(safeCur)}</cbc:DocumentCurrencyCode><cbc:BuyerReference>${escXml(buyerReference)}</cbc:BuyerReference><cac:AccountingSupplierParty><cac:Party><cac:PartyTaxScheme><cbc:CompanyID>${escXml(sellerVat)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>${escXml(sellerName)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty><cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>${escXml(buyerName)}</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty><cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode><cac:PayeeFinancialAccount><cbc:ID>${escXml(sellerIban)}</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans><cac:TaxTotal><cbc:TaxAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${escXml(safeCur)}">${taxTotal.toFixed(2)}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>${taxCatCode}</cbc:ID><cbc:Percent>${effectiveVat.toFixed(2)}</cbc:Percent>${exemptReason ? `<cbc:TaxExemptionReason>${escXml(exemptReason)}</cbc:TaxExemptionReason>` : ''}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal><cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="${escXml(safeCur)}">${netTotal.toFixed(2)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="${escXml(safeCur)}">${grossTotal.toFixed(2)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="${escXml(safeCur)}">${grossTotal.toFixed(2)}</cbc:PayableAmount></cac:LegalMonetaryTotal>${safeItems.map((it) => `<cac:InvoiceLine><cbc:ID>${it.id}</cbc:ID><cbc:InvoicedQuantity unitCode="HUR">${it.qty}</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="${escXml(safeCur)}">${it.lineTotal.toFixed(2)}</cbc:LineExtensionAmount><cac:Item><cbc:Name>${escXml(it.description)}</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>${taxCatCode}</cbc:ID><cbc:Percent>${effectiveVat.toFixed(2)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="${escXml(safeCur)}">${it.unitPrice.toFixed(2)}</cbc:PriceAmount></cac:Price></cac:InvoiceLine>`).join('')}</ubl:Invoice>`;

  const selfCheck = validateEinvoiceXml(xml);
  return {
    format: safeFmt, tax_scheme: taxScheme, self_validated_en16931: selfCheck.valid,
    totals: { net: netTotal, tax: taxTotal, gross: grossTotal, currency: safeCur, vat_rate_pct: effectiveVat },
    xml, epc_girocode_payload: selfCheck.epc_girocode_payload, datev_extf_csv: selfCheck.datev_extf_csv, validation_errors: selfCheck.errors,
  };
}
