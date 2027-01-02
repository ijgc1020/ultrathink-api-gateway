/** Wave-1 Gap-Breaker Pure Engines: EUDR CSV/KML->TRACES Healer, Localized BFSG Statement, US/UK HTS Duty Calc (v3.1). */

import { auditEuSiteCompliance, validateAndRepairEudrGeoJson } from './engines_compliance.js';
import { engineTariffLookup } from './engines_global.js';
import { escHtml, extractAllTagBodiesLinear, extractFirstTagBodyLinear, foldAsciiLower, parseCsvLine } from './utils.js';

const ISO3_TO_ISO2 = {
  BRA: 'BR', COL: 'CO', IDN: 'ID', CIV: 'CI', GHA: 'GH', PER: 'PE', ETH: 'ET', VNM: 'VN', MYS: 'MY', ECU: 'EC',
  HND: 'HN', GTM: 'GT', MEX: 'MX', CRI: 'CR', NIC: 'NI', UGA: 'UG', KEN: 'KE', CMR: 'CM', NGA: 'NG', PRY: 'PY',
  ARG: 'AR', URY: 'UY', BOL: 'BO', CHL: 'CL', IND: 'IN', CHN: 'CN', THA: 'TH', PNG: 'PG', COD: 'CD', COG: 'CG',
  GAB: 'GA', TZA: 'TZ', RWA: 'RW', BDI: 'BI', DEU: 'DE', FRA: 'FR', ESP: 'ES', ITA: 'IT', NLD: 'NL', BEL: 'BE',
  POL: 'PL', AUT: 'AT', CHE: 'CH', SWE: 'SE', USA: 'US', GBR: 'GB', CAN: 'CA', AUS: 'AU',
};

function parseKmlToGeoJson(kml) {
  const features = [];
  if (/<(?:\w+:)?(?:innerBoundaryIs|LineString|MultiGeometry)\b/i.test(kml)) {
    return { error:'KML with holes, lines or multiple geometries needs GeoJSON input to preserve boundaries.' };
  }
  const kmlLow = foldAsciiLower(kml);
  const blocks = extractAllTagBodiesLinear(kml, kmlLow, 'placemark');
  const useWhole = !blocks.length;
  if (useWhole) blocks.push(kml);
  for (const [i, block] of blocks.entries()) {
    const blockLow = useWhole ? kmlLow : foldAsciiLower(block);
    const name = extractFirstTagBodyLinear(block, blockLow, 'name').replace(/<!\[CDATA\[|\]\]>/g, '').trim() || `KML Plot #${i + 1}`;
    for (const coordRaw of extractAllTagBodiesLinear(block, blockLow, 'coordinates')) {
      const tuples = coordRaw.trim().split(/\s+/).map(tok => tok.split(','));
      if (tuples.length === 2 || tuples.some(pair => pair.length < 2 || pair.slice(0,2).some(n => !n || !Number.isFinite(Number(n))))) {
        return { error:'Incomplete or nonnumeric KML coordinates.' };
      }
      const pts = tuples.map(([lon,lat]) => [Number(lon),Number(lat)]);
      if (pts.length === 1) features.push({ type: 'Feature', properties: { ProducerName: name, ProductionPlace: name }, geometry: { type: 'Point', coordinates: pts[0] } });
      else if (pts.length >= 3) features.push({ type: 'Feature', properties: { ProducerName: name, ProductionPlace: name }, geometry: { type: 'Polygon', coordinates: [pts] } });
    }
  }
  if (features.length !== (kml.match(/<coordinates\b/gi) || []).length || features.length < blocks.length) {
    return { error:'A KML placemark or coordinate block is incomplete.' };
  }
  return { type: 'FeatureCollection', features };
}

function parseCsvToGeoJson(csv) {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { type: 'FeatureCollection', features: [] };
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const hdr = parseCsvLine(lines[0], sep).map((h) => h.trim().toLowerCase());
  const latIdx = hdr.findIndex((h) => /^(lat|latitude|y)$/.test(h));
  const lonIdx = hdr.findIndex((h) => /^(lon|lng|long|longitude|x)$/.test(h));
  if (latIdx < 0 || lonIdx < 0) return { type: 'FeatureCollection', features: [] };
  const nameIdx = hdr.findIndex((h) => /producer|name|farm|plot|place/.test(h));
  const ccIdx = hdr.findIndex((h) => /country|iso|cc/.test(h));
  const areaIdx = hdr.findIndex((h) => /area|hectare|ha/.test(h));
  const features = [];
  if (lines.length > 501) return { error:'CSV limit is 500 rows. Split the file before import.' };
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i], sep).map((c) => c.trim());
    const lat = Number(cols[latIdx]), lon = Number(cols[lonIdx]);
    if (!cols[latIdx] || !cols[lonIdx] || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      return { error:'Missing or invalid coordinates in CSV row '+(i+1)+'. No rows were imported.' };
    }
    const label = (nameIdx >= 0 && cols[nameIdx]) || `Plot #${i}`;
    const props = { ProducerName: label, ProductionPlace: label };
    if (ccIdx >= 0 && cols[ccIdx]) props.ProducerCountry = cols[ccIdx];
    if (areaIdx >= 0 && cols[areaIdx]) props.Area = cols[areaIdx];
    features.push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [lon, lat] } });
  }
  return { type: 'FeatureCollection', features };
}

const isFiniteNum = (v) => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)));
const isInvertedPt = (p) => Array.isArray(p) && p.length >= 2 && isFiniteNum(p[0]) && isFiniteNum(p[1]) && Math.abs(Number(p[1])) > 90 && Math.abs(Number(p[0])) <= 90 && Math.abs(Number(p[1])) <= 180;
const swapRing = (ring) => (Array.isArray(ring) ? ring.map((p) => (Array.isArray(p) && p.length >= 2 && isFiniteNum(p[0]) && isFiniteNum(p[1]) ? [Number(p[1]), Number(p[0])] : p)) : ring);

function healTracesFeature(feat, idx, preFixes) {
  const props = feat?.properties && typeof feat.properties === 'object' ? { ...feat.properties } : {};
  const geom = feat?.geometry && typeof feat.geometry === 'object' ? { ...feat.geometry } : {};
  if (typeof props.Area === 'string') {
    const num = parseFloat(props.Area);
    if (Number.isFinite(num)) { props.Area = num; preFixes.push(`Feature #${idx + 1}: Coerced string Area "${feat.properties.Area}" -> numeric ${num}`); }
  }
  const safeStr = (v) => (typeof v === 'string' ? v : (typeof v === 'number' || typeof v === 'boolean') ? String(v) : '');
  const rawCc = (safeStr(props.ProducerCountry) || safeStr(props.country) || safeStr(props.Country)).trim().toUpperCase();
  if (rawCc.length === 3 && ISO3_TO_ISO2[rawCc]) {
    props.ProducerCountry = ISO3_TO_ISO2[rawCc];
    preFixes.push(`Feature #${idx + 1}: Converted 3-letter ISO country "${rawCc}" -> TRACES 2-letter "${ISO3_TO_ISO2[rawCc]}"`);
  } else if (rawCc.length === 2 && !props.ProducerCountry) props.ProducerCountry = rawCc;
  const fallbackName = safeStr(props.name) || safeStr(props.FarmName);
  if (!props.ProducerName && fallbackName) props.ProducerName = fallbackName;
  if (!props.ProductionPlace && typeof props.ProducerName === 'string' && props.ProducerName) props.ProductionPlace = props.ProducerName;

  if (geom.type === 'Point' && isInvertedPt(geom.coordinates)) {
    preFixes.push('TRACES-SWAP-LATLON: Detected inverted [lat, lon] order and swapped to WGS84 [lon, lat]');
    geom.coordinates = [Number(geom.coordinates[1]), Number(geom.coordinates[0])];
  } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0]) && geom.coordinates[0].some(isInvertedPt)) {
    preFixes.push(`Feature #${idx + 1}: TRACES-SWAP-LATLON swapped inverted [lat, lon] polygon vertices to WGS84 [lon, lat]`);
    geom.coordinates = geom.coordinates.map(swapRing);
  } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
    let swapped = false;
    geom.coordinates = geom.coordinates.map((poly) => {
      if (Array.isArray(poly?.[0]) && poly[0].some(isInvertedPt)) { swapped = true; return poly.map(swapRing); }
      return poly;
    });
    if (swapped) preFixes.push(`Feature #${idx + 1}: TRACES-SWAP-LATLON swapped inverted [lat, lon] MultiPolygon vertices to WGS84 [lon, lat]`);
  }
  return { type: 'Feature', ...(feat?.id != null ? { id: feat.id } : {}), properties: props, geometry: geom };
}

export function preprocessEudrInput(rawInput) {
  const preFixes = [];
  let sourceFormat = 'geojson', obj = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (trimmed.startsWith('<') && /<kml|<Placemark|<coordinates/i.test(trimmed)) {
      sourceFormat = 'kml'; obj = parseKmlToGeoJson(trimmed);
      if (obj.error) return {error:obj.error, sourceFormat, preFixes:[]};
      preFixes.push(`Converted Google Earth KML into RFC 7946 GeoJSON (${obj.features.length} feature(s))`);
    } else if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      sourceFormat = 'csv'; obj = parseCsvToGeoJson(trimmed);
      if (obj.error) return {error:obj.error, sourceFormat, preFixes:[]};
      preFixes.push(`Converted CSV/TSV coordinate table into RFC 7946 GeoJSON (${obj.features.length} plot(s))`);
    } else {
      try { obj = JSON.parse(trimmed); }
      catch { return { error: 'Invalid JSON, CSV, or KML payload.', sourceFormat, preFixes }; }
    }
  }
  if (!obj || typeof obj !== 'object') return { error: 'Input must be a GeoJSON object, KML document, or lat/lon CSV table.', sourceFormat, preFixes };
  const features = obj.type === 'FeatureCollection' ? (Array.isArray(obj.features) ? obj.features : []) : obj.type === 'Feature' ? [obj] : obj.type && obj.coordinates ? [{ type: 'Feature', properties: {}, geometry: obj }] : [];
  if (!features.length) return { error: 'No valid GeoJSON features, KML placemarks, or CSV coordinate rows found.', sourceFormat, preFixes };
  return { sourceFormat, preFixes, geojson: { type: 'FeatureCollection', features: features.map((f, i) => healTracesFeature(f, i, preFixes)) } };
}

export function convertAndRepairEudrInput(rawInput) {
  const prep = preprocessEudrInput(rawInput);
  if (prep.error) return { valid_original: false, source_format: prep.sourceFormat, pre_fixes_applied: prep.preFixes, errors: [prep.error], repaired_geojson: null };
  const res = validateAndRepairEudrGeoJson(prep.geojson);
  return { ...res, valid_original: Boolean(res.valid_original) && prep.preFixes.length === 0, source_format: prep.sourceFormat, pre_fixes_applied: prep.preFixes };
}

function mdToCleanHtml(md) {
  const inline = (s) => escHtml(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const out = [];
  let inList = false;
  const closeList = () => { if (inList) { out.push('</ul>'); inList = false; } };
  for (const line of String(md || '').split('\n')) {
    const t = line.trim();
    if (!t) { closeList(); continue; }
    if (t.startsWith('# ')) { closeList(); out.push(`<h1>${inline(t.slice(2))}</h1>`); }
    else if (t.startsWith('## ')) { closeList(); out.push(`<h2>${inline(t.slice(3))}</h2>`); }
    else if (t.startsWith('- ')) { if (!inList) { out.push('<ul>'); inList = true; } out.push(`<li>${inline(t.slice(2))}</li>`); }
    else { closeList(); out.push(`<p>${inline(t)}</p>`); }
  }
  closeList();
  return out.join('\n');
}

export async function generateBfsgStatement({ url = 'https://eurocompliancestudio.com', company = 'Your Company GmbH', email = 'accessibility@example.com', lang = 'de' }, renderOwnHomepage) {
  const safeUrlIn = typeof url === 'string' && url.trim() ? url : 'https://eurocompliancestudio.com';
  const rawLang = typeof lang === 'string' ? lang.toLowerCase() : '';
  const safeLang = ['en', 'de', 'fr', 'es'].includes(rawLang) ? rawLang : 'de';
  const scan = await auditEuSiteCompliance(safeUrlIn, renderOwnHomepage);
  if (scan.error && !scan.blocked_ssrf) return { error: scan.error, partial: true, http_status: scan.http_status };
  if (scan.blocked_ssrf) return { blocked_ssrf: true, error: scan.error || 'Private or forbidden target URL.' };
  const today = new Date().toISOString().slice(0, 10);
  const safeComp = (typeof company === 'string' && company.trim() ? company : 'Your Company').trim().slice(0, 120);
  const safeEmail = (typeof email === 'string' && email.trim() ? email : 'accessibility@example.com').trim().slice(0, 120);
  const safeUrl = scan.url || safeUrlIn;
  const b = scan.bfsg_accessibility || {};
  const gaps = [
    b.images_missing_alt > 0 && `${b.images_missing_alt} image(s) missing descriptive alt text (WCAG 1.1.1)`,
    b.inputs_missing_label > 0 && `${b.inputs_missing_label} form control(s) missing accessible labels (WCAG 1.3.1 / 3.3.2)`,
    !b.has_html_lang && 'Missing primary language attribute on <html> element (WCAG 3.1.1)',
    !b.has_main_landmark && 'Missing <main> semantic landmark for screen-reader navigation (WCAG 1.3.1)',
    !b.has_h1 && 'Missing primary <h1> page heading (WCAG 2.4.6)',
  ].filter(Boolean);
  const [heading, status, note, empty, review, contact] = {
    de: ['Erklärung zur Barrierefreiheit', 'Entwurf', 'Automatisierte Stichprobe', 'Bei den geprüften Merkmalen wurden keine Auffälligkeiten festgestellt.', 'Bitte prüfen Sie die Barrierefreiheit manuell. Ergänzen Sie den Stand der Konformität, bestätigte Barrieren, Maßnahmen und den zuständigen Beschwerdeweg.', 'Kontakt prüfen'],
    en: ['Accessibility Statement', 'Draft', 'Automated checks', 'No issues detected in these selected checks.', 'Complete a manual review. Record the scope, conformance decision, confirmed barriers, planned actions and escalation route before publication.', 'Confirm contact'],
    fr: ['Déclaration d’accessibilité', 'Projet', 'Contrôles automatisés', 'Aucun problème détecté parmi les critères examinés.', 'Vérifiez manuellement la conformité, les obstacles, les mesures et les voies de recours avant publication.', 'Contact à confirmer'],
    es: ['Declaración de accesibilidad', 'Borrador', 'Comprobaciones automáticas', 'No se detectaron problemas en las comprobaciones realizadas.', 'Revise manualmente la conformidad, las barreras, las medidas y las vías de reclamación antes de publicar.', 'Confirmar contacto'],
  }[safeLang];
  const title = [heading, safeComp, status].join(' — ');
  const md = ['# '+title, safeUrl+' · '+today, '## '+note,
    ...(gaps.length ? gaps.map(gap => '- '+gap) : [empty]),
    ...(scan.partial ? ['⚠ '+scan.unavailable.join(', ')+' (N/A)'] : []),
    review, '## '+contact, safeEmail].join('\n\n');
  return {
    url: safeUrl, lang: safeLang, company: safeComp, email: safeEmail, audit_date: today,
    partial: scan.partial, unavailable: scan.unavailable, draft:true, manual_review_required:true,
    compliance_score: scan.compliance_score, conformance_status:'not_assessed', detected_gaps: gaps,
    title, statement_markdown: md,
    statement_html: `<section aria-label="${escHtml(title)}">\n${mdToCleanHtml(md)}\n</section>`,
  };
}

export function parseDutyRatePct(dutyStr) {
  if (typeof dutyStr !== 'string') return null;
  const s = dutyStr.trim();
  if (/^free$/i.test(s)) return 0;
  // Check precision before numeric conversion so a tiny rate cannot become "Free".
  const m = s.match(/^(\d+(?:\.\d{1,6})?|\.\d{1,6})\s*%$/);
  return m && Number(m[1]) <= 1000 ? Number(m[1]) : null;
}

// U.S. origin codes and HTS General Note 3(b), checked 2026-12-14.
// https://www.census.gov/foreign-trade/schedules/c/countrycodes.html
// https://www.usitc.gov/harmonized_tariff_information/frequently_asked_questions
// Recheck both lists when refreshing the tariff schedule.
const US_ORIGINS = new Set([
  'AD AE AF AG AI AL AM AO AR AS AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ',
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI',
  'FJ FK FM FO FR GA GB GD GE GF GH GI GL GM GN GP GQ GR GT GU GW GY GZ HK HM HN HR HT HU ID IE IL',
  'IN IO IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KV KW KY KZ LA LB LC LI LK LR LS LT LU LV LY',
  'MA MC MD ME MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR',
  'NU NZ OM PA PE PF PG PH PK PL PM PN PR PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK',
  'SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY',
  'UZ VA VC VE VG VI VN VU WE WF WS YE YT ZA ZM ZW',
].join(' ').split(' '));
const COLUMN_TWO = new Set(['BY','CU','KP','RU']);

// Decimal strings preserve cents and distinguish blank fields from explicit zero.
function dutyInputError(message) {
  throw Object.assign(new TypeError(message), { statusCode:400 });
}
function fixedUnits(raw, places, name) {
  const s = ['number', 'string'].includes(typeof raw) ? String(raw).trim() : '';
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) {
    dutyInputError('Enter a nonnegative decimal for ' + name + '.');
  }
  const dot = s.indexOf('.');
  const units = dot < 0 ? s : (s.slice(0, dot) || '0');
  const fraction = dot < 0 ? '' : s.slice(dot + 1).replace(/0+$/, '');
  if (units.length > 12 || fraction.length > places) dutyInputError('Invalid precision for ' + name + '.');
  return BigInt(units + fraction.padEnd(places, '0'));
}

export async function calculateImportDuty({ hts='', keyword='', valueUsd, freightUsd=0, qty=10,
  origin, dest='US', baseRatePct }, source, assets, ctx = null) {
  const goods = fixedUnits(valueUsd,2,'goods value'), freight = fixedUnits(freightUsd,2,'freight');
  const quantity = fixedUnits(qty,0,'quantity');
  if (!goods || !quantity || quantity > 1000000n) dutyInputError('Use a positive goods value and 1 to 1,000,000 whole units.');
  const entered = origin === undefined ? 'CN' : typeof origin === 'string' ? origin.trim().toUpperCase() : '';
  const safeOrigin = entered === 'UK' ? 'GB' : entered;
  const safeDest = typeof dest === 'string' ? dest.trim().toUpperCase() : '';
  if (!['US','UK'].includes(safeDest) || !/^[A-Z]{2}$/.test(safeOrigin)) dutyInputError('Choose US or UK and supply a two-letter origin.');
  if (typeof hts !== 'string' || typeof keyword !== 'string') dutyInputError('Use a tariff code or search keyword.');
  const code = hts.trim(), digits = code.replace(/[. ]/g,''), term = code || keyword.trim();
  if (!term || (code && keyword.trim()) || (code && (!/^\d{4,10}$/.test(digits) || /^0+$/.test(digits) || !/^\d+(?:[. ]\d+)*$/.test(code)))) dutyInputError('Enter one tariff code or one search keyword.');
  const exact = digits.length === 10, manual = baseRatePct !== undefined;
  if (manual && !exact) dutyInputError('A supplied rate requires a complete 10-digit commodity code.');
  const official = safeDest === 'US' ? 'https://hts.usitc.gov/' : 'https://www.trade-tariff.service.gov.uk/';
  const warnings = [];
  const columnTwo = safeDest === 'US' && COLUMN_TWO.has(safeOrigin);
  const unknownOrigin = safeDest === 'US' && !US_ORIGINS.has(safeOrigin);
  if (origin === undefined) warnings.push('Origin omitted. This example assumes China (CN).');
  if (columnTwo) warnings.push('HTS General Note 3(b) lists this origin under Column 2. Do not apply the Column 1 general rate. Check current restrictions and applicable measures.');
  if (unknownOrigin) warnings.push('This origin is outside the supported U.S. Schedule C code list. Use a specific country of origin.');
  if (digits.length === 9) warnings.push('SHOPIFY-CSV-ZERO-STRIP: Check the original product code for a missing leading zero.');
  if (!exact) warnings.push('Select and verify a 10-digit commodity code before estimating duty.');
  const matches = manual ? [] : await engineTariffLookup({ keyword:digits || term, country:safeDest, limit:8 }, source, assets, ctx);
  const candidates = matches.filter(m => String(m.hts_code || m.code || '').replace(/[. ]/g,'') === digits);
  const best = exact && candidates.length === 1 ? candidates[0] : null;
  const specialChapter = safeDest==='US' && /^(98|99)/.test(digits);
  const schedule = matches.schedule;
  if (schedule) warnings.push('USITC ' + schedule.edition + ' published ' + schedule.published + '. Verify current applicability before filing.');
  if (specialChapter) warnings.push('Chapters 98 and 99 have special conditions. No automatic duty estimate.');
  if (schedule && schedule.status!=='confirmed') warnings.push('The published edition could not be confirmed as the latest listed. Check the official schedule.');
  const unsupported = columnTwo ? 'column_2_origin'
    : unknownOrigin ? 'unsupported_origin'
    : !exact ? 'code_required'
    : specialChapter ? 'special_chapter'
    : schedule && schedule.status!=='confirmed' ? 'schedule_unconfirmed'
    : !best ? 'no_unique_match'
    : safeDest === 'UK' ? 'uk_rate_required' : null;
  const pct = manual ? baseRatePct : unsupported ? null : parseDutyRatePct(best.general_duty);
  if (!manual && exact && safeDest === 'UK') warnings.push('UK lookup supplies codes only. Check the UK Trade Tariff and enter a confirmed percentage for a scenario.');
  if (best?.has_section_301_ch99_note) warnings.push('Chapter 99 reference detected. Check applicable measures separately.');
  const report = {
    destination:safeDest, origin_country:safeOrigin, origin_defaulted:origin === undefined, query:term, official_url:official,
    hts_validation:{ supplied_code:code || null, digits_count:digits.length, is_valid_10_digit:exact, warnings },
    ...(schedule ? {schedule} : {}), matched_tariff:best, alternatives:matches.filter(m=>m!==best).slice(0,5), estimate_available:false, breakdown_usd:null,
    rate_source:manual ? 'user_supplied' : pct!==null ? best?.jurisdiction || null : null,
    estimate_scope:'base_duty_only', partial:true, partial_reason:'base_duty_only',
    estimate_status:manual ? 'user_scenario' : unsupported || (pct===null ? 'rate_unavailable' : 'base_estimate'),
    valuation_assumption:safeDest === 'UK'
      ? 'Goods plus separate freight and insurance to the UK border. No conversion to GBP.'
      : 'Goods only. Separately entered international freight and insurance are excluded from the duty basis.',
    disclaimer:'Illustrative base duty in USD only. Check classification, valuation, origin, preferences, additional tariffs, taxes and fees separately. This calculation does not authorize trade.',
  };
  if (pct === null && !manual) {
    if (!unsupported) warnings.push('No unique simple rate. Verify the official schedule and enter a confirmed percentage to calculate a scenario.');
    if (unsupported === 'no_unique_match') warnings.push('No unique matching code. Check the classification against the official schedule.');
    return report;
  }
  const rate = fixedUnits(pct,6,'rate percentage');
  if (rate > 1000000000n) dutyInputError('Specify a rate between 0 and 1,000 percent.');
  // This is an explicit scenario. Never infer a Chapter 99 rate or filing fee from a note.
  const basis = safeDest === 'UK' ? goods+freight : goods;
  const duty = (basis*rate + 50000000n) / 100000000n;
  const subtotal = goods+freight+duty;
  if (manual) warnings.push('User-supplied rate. The gateway did not verify the code or rate.');
  const usd = cents => Number(cents)/100;
  return {...report,estimate_available:true,breakdown_usd:{
    declared_goods_value_usd:usd(goods), freight_insurance_usd:usd(freight), customs_basis_usd:usd(basis),
    base_mfn_rate_pct:manual ? null : pct, applied_base_rate_pct:Number(rate)/1000000, base_mfn_duty_usd:manual ? null : usd(duty),
    base_duty_usd:usd(duty), quantity:Number(quantity), subtotal_usd:usd(subtotal),
    subtotal_per_unit_usd:usd((subtotal+quantity/2n)/quantity),
    section_301_estimated_pct:null, section_301_estimated_usd:null, us_mpf_fee_usd:null,
    total_duties_and_fees_usd:null, total_landed_cost_usd:null, effective_duty_pct:null, landed_cost_per_unit_usd:null,
  }};
}
