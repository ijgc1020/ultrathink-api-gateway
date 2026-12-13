/** Wave-1 Gap-Breaker Pure Engines: EUDR CSV/KML->TRACES Healer, Localized BFSG Statement, US/UK HTS Duty Calc (v3.1). */

import { auditEuSiteCompliance, validateAndRepairEudrGeoJson } from './engines_compliance.js';
import { engineTariffLookup } from './engines_global.js';
import { clampInt, escHtml, parseCsvLine, round } from './utils.js';

const ISO3_TO_ISO2 = {
  BRA: 'BR', COL: 'CO', IDN: 'ID', CIV: 'CI', GHA: 'GH', PER: 'PE', ETH: 'ET', VNM: 'VN', MYS: 'MY', ECU: 'EC',
  HND: 'HN', GTM: 'GT', MEX: 'MX', CRI: 'CR', NIC: 'NI', UGA: 'UG', KEN: 'KE', CMR: 'CM', NGA: 'NG', PRY: 'PY',
  ARG: 'AR', URY: 'UY', BOL: 'BO', CHL: 'CL', IND: 'IN', CHN: 'CN', THA: 'TH', PNG: 'PG', COD: 'CD', COG: 'CG',
  GAB: 'GA', TZA: 'TZ', RWA: 'RW', BDI: 'BI', DEU: 'DE', FRA: 'FR', ESP: 'ES', ITA: 'IT', NLD: 'NL', BEL: 'BE',
  POL: 'PL', AUT: 'AT', CHE: 'CH', SWE: 'SE', USA: 'US', GBR: 'GB', CAN: 'CA', AUS: 'AU',
};

const US_MPF_RATE = 0.003464, US_MPF_MIN_USD = 32.71, US_MPF_MAX_USD = 634.62, US_INFORMAL_MPF_USD = 2.62, US_FORMAL_THRESHOLD = 2500;

function parseKmlToGeoJson(kml) {
  const features = [];
  if (/<(?:\w+:)?(?:innerBoundaryIs|LineString|MultiGeometry)\b/i.test(kml)) {
    return { error:'KML with holes, lines or multiple geometries needs GeoJSON input to preserve boundaries.' };
  }
  const blocks = [...kml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi)].map((m) => m[1]);
  if (!blocks.length) blocks.push(kml);
  for (const [i, block] of blocks.entries()) {
    const name = (block.match(/<name[^>]*>([\s\S]*?)<\/name>/i)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim() || `KML Plot #${i + 1}`;
    for (const cm of block.matchAll(/<coordinates[^>]*>([\s\S]*?)<\/coordinates>/gi)) {
      const tuples = cm[1].trim().split(/\s+/).map(tok => tok.split(','));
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

const isInvertedPt = (p) => Array.isArray(p) && p.length >= 2 && Math.abs(Number(p[1])) > 90 && Math.abs(Number(p[0])) <= 90 && Math.abs(Number(p[1])) <= 180;
const swapRing = (ring) => (Array.isArray(ring) ? ring.map((p) => (Array.isArray(p) && p.length >= 2 ? [Number(p[1]), Number(p[0])] : p)) : ring);

function healTracesFeature(feat, idx, preFixes) {
  const props = feat?.properties && typeof feat.properties === 'object' ? { ...feat.properties } : {};
  const geom = feat?.geometry && typeof feat.geometry === 'object' ? { ...feat.geometry } : {};
  if (typeof props.Area === 'string') {
    const num = parseFloat(props.Area);
    if (Number.isFinite(num)) { props.Area = num; preFixes.push(`Feature #${idx + 1}: Coerced string Area "${feat.properties.Area}" -> numeric ${num}`); }
  }
  const rawCc = String(props.ProducerCountry || props.country || props.Country || '').trim().toUpperCase();
  if (rawCc.length === 3 && ISO3_TO_ISO2[rawCc]) {
    props.ProducerCountry = ISO3_TO_ISO2[rawCc];
    preFixes.push(`Feature #${idx + 1}: Converted 3-letter ISO country "${rawCc}" -> TRACES 2-letter "${ISO3_TO_ISO2[rawCc]}"`);
  } else if (rawCc.length === 2 && !props.ProducerCountry) props.ProducerCountry = rawCc;
  if (!props.ProducerName && (props.name || props.FarmName)) props.ProducerName = String(props.name || props.FarmName);
  if (!props.ProductionPlace && props.ProducerName) props.ProductionPlace = props.ProducerName;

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

export async function generateBfsgStatement({ url = 'https://eurocompliancestudio.com', company = 'Your Company GmbH', email = 'accessibility@example.com', lang = 'de' }) {
  const safeLang = ['en', 'de', 'fr', 'es'].includes(String(lang || '').toLowerCase()) ? String(lang).toLowerCase() : 'de';
  const scan = await auditEuSiteCompliance(url);
  if (scan.blocked_ssrf) return { blocked_ssrf: true, error: scan.error || 'Private or forbidden target URL.' };
  const today = new Date().toISOString().slice(0, 10);
  const safeComp = String(company || 'Your Company').trim().slice(0, 120);
  const safeEmail = String(email || 'accessibility@example.com').trim().slice(0, 120);
  const safeUrl = scan.url || String(url);
  const b = scan.bfsg_accessibility || {};
  const gaps = [
    b.images_missing_alt > 0 && `${b.images_missing_alt} image(s) missing descriptive alt text (WCAG 1.1.1)`,
    b.inputs_missing_label > 0 && `${b.inputs_missing_label} form control(s) missing accessible labels (WCAG 1.3.1 / 3.3.2)`,
    !b.has_html_lang && 'Missing primary language attribute on <html> element (WCAG 3.1.1)',
    !b.has_main_landmark && 'Missing <main> semantic landmark for screen-reader navigation (WCAG 1.3.1)',
    !b.has_h1 && 'Missing primary <h1> page heading (WCAG 2.4.6)',
  ].filter(Boolean);
  const conformance = gaps.length === 0 ? 'partially_or_substantially_conformant_automated' : 'partially_conformant_remediation_planned';
  const bullets = (fallback) => (gaps.length ? gaps.map((g) => `- ${g}`).join('\n') : `- ${fallback}`);

  const templates = {
    de: {
      title: `Erklärung zur Barrierefreiheit (BFSG / EAA) — ${safeComp}`,
      md: `# Erklärung zur Barrierefreiheit\n\n**${safeComp}** ist bemüht, die Website **${safeUrl}** im Einklang mit dem **Barrierefreiheitsstärkungsgesetz (BFSG)**, der BFSGV sowie **EN 301 549** und **WCAG 2.1 (Stufe AA)** barrierefrei zugänglich zu machen.\n\n## Stand der Vereinbarkeit\nAutomatisierte Vorprüfung am **${today}** (Score: **${scan.compliance_score}/100**). Status: **${gaps.length ? 'Teilweise vereinbar (Nachbesserung in Arbeit)' : 'Keine automatisierten BFSG-Grundmängel erkannt (manuelle Prüfung empfohlen)'}**.\n\n## Nicht barrierefreie Inhalte\n${bullets('Keine fehlenden Alt-Texte, Formular-Labels, Landmarks oder Sprachattribute erkannt; laufende manuelle Prüfung erfolgt.')}\n\n## Feedback und Kontakt\n- **Unternehmen:** ${safeComp}\n- **E-Mail:** ${safeEmail}\n\n## Marktüberwachungsbehörde\nMarktüberwachungsstelle der Länder für die Barrierefreiheit von Produkten und Dienstleistungen (MLBF), Magdeburg, Deutschland.\n\n*Erstellt am ${today} mit EuroCompliance Studio (automatisierte Vorlage, keine Rechtsberatung).*`,
    },
    en: {
      title: `Accessibility Statement (EU EAA / WCAG 2.1 AA) — ${safeComp}`,
      md: `# Accessibility Statement\n\n**${safeComp}** is committed to digital accessibility for **${safeUrl}** under the **European Accessibility Act (Directive (EU) 2019/882)**, **EN 301 549**, and **WCAG 2.1 Level AA**.\n\n## Conformance Status\nAutomated pre-audit completed **${today}** (Score: **${scan.compliance_score}/100**). Status: **${gaps.length ? 'Partially conformant (remediation underway)' : 'No automated baseline WCAG defects detected (manual testing ongoing)'}**.\n\n## Known Limitations & Remediation\n${bullets('Automated scan detected valid language metadata, landmarks, heading hierarchy, and image/form attributes. Manual keyboard & screen-reader testing is ongoing.')}\n\n## Feedback & Contact\n- **Organization:** ${safeComp}\n- **Email:** ${safeEmail}\n\n## Enforcement Procedure\nIf you do not receive a satisfactory response within 14 business days, contact your national EAA market surveillance authority.\n\n*Generated ${today} via EuroCompliance Studio (automated starter statement; not legal advice).*`,
    },
    fr: {
      title: `Déclaration d'accessibilité (EAA / RGAA) — ${safeComp}`,
      md: `# Déclaration d'accessibilité\n\n**${safeComp}** s'engage à rendre **${safeUrl}** accessible conformément à l'**EAA (Directive (UE) 2019/882)**, **EN 301 549** et **WCAG 2.1 AA / RGAA**.\n\n## État de conformité\nPré-audit automatisé le **${today}** (Score : **${scan.compliance_score}/100**).\n\n## Contenus non accessibles\n${bullets('Aucun défaut automatisé critique détecté (alt, labels, landmarks, langue HTML). Tests manuels en cours.')}\n\n## Contact\n- **Organisation :** ${safeComp}\n- **E-mail :** ${safeEmail}\n\n*Généré le ${today} avec EuroCompliance Studio (modèle automatisé, ne constitue pas un conseil juridique).*`,
    },
    es: {
      title: `Declaración de Accesibilidad (EAA / UNE-EN 301 549) — ${safeComp}`,
      md: `# Declaración de Accesibilidad\n\n**${safeComp}** se compromete a hacer accesible **${safeUrl}** conforme a la **Ley Europea de Accesibilidad (Directiva (UE) 2019/882)**, **UNE-EN 301 549** y **WCAG 2.1 AA**.\n\n## Situación de cumplimiento\nPre-auditoría automatizada el **${today}** (Puntuación: **${scan.compliance_score}/100**).\n\n## Limitaciones conocidas\n${bullets('No se detectaron errores automatizados críticos de alt, etiquetas, landmarks o idioma HTML. Pruebas manuales periódicas.')}\n\n## Contacto\n- **Empresa:** ${safeComp}\n- **Correo electrónico:** ${safeEmail}\n\n*Generado el ${today} con EuroCompliance Studio (plantilla automatizada; no constituye asesoramiento legal).*`,
    },
  };
  const tpl = templates[safeLang];
  return {
    url: safeUrl, lang: safeLang, company: safeComp, email: safeEmail, audit_date: today,
    compliance_score: scan.compliance_score, conformance_status: conformance, detected_gaps: gaps,
    title: tpl.title, statement_markdown: tpl.md,
    statement_html: `<section aria-label="${escHtml(tpl.title)}">\n${mdToCleanHtml(tpl.md)}\n</section>`,
  };
}

export function parseDutyRatePct(dutyStr) {
  const s = String(dutyStr || '').trim();
  if (/^free$/i.test(s)) return 0;
  const m = s.match(/^(\d+(?:\.\d+)?|\.\d+)\s*%$/);
  return m && Number.isFinite(Number(m[1])) ? Number(m[1]) : null;
}

export async function calculateImportDuty({ hts = '', keyword = '', valueUsd = 1000, freightUsd = 0, qty = 10, origin = 'CN', dest = 'US' }) {
  const cleanCode = String(hts || '').trim(), digitsOnly = cleanCode.replace(/\D/g, '');
  const safeVal = Math.max(0.01, Number(valueUsd) || 1000), safeFreight = Math.max(0, Number(freightUsd) || 0);
  const safeQty = clampInt(qty, 10, 1, 1_000_000), safeOrigin = String(origin || 'CN').trim().toUpperCase().slice(0, 8);
  const safeDest = String(dest || 'US').trim().toUpperCase() === 'UK' ? 'UK' : 'US';
  const htsWarnings = [];
  if (cleanCode) {
    if (digitsOnly.length === 9) htsWarnings.push(`SHOPIFY-CSV-ZERO-STRIP: "${cleanCode}" has 9 digits — Excel/Shopify CSV likely stripped a leading "0" (try "0${digitsOnly}").`);
    else if (digitsOnly.length === 6) htsWarnings.push(`HTS-6-DIGIT-TRUNCATED: "${cleanCode}" is a 6-digit global HS heading; US CBP & Shopify Duty calculation require the full 10-digit USITC statistical code.`);
    else if (digitsOnly.length > 0 && digitsOnly.length !== 10 && digitsOnly.length !== 8) htsWarnings.push(`HTS-LENGTH-WARN: "${cleanCode}" has ${digitsOnly.length} digits (expected 10-digit HTS for US/UK customs).`);
  }
  const searchTerm = cleanCode || String(keyword || 'laptop').trim();
  const matches = await engineTariffLookup({ keyword: searchTerm, country: safeDest, limit: 8 });
  const best = digitsOnly
    ? matches.find(m => String(m.hts_code || '').replace(/\D/g, '') === digitsOnly) || null
    : matches.find(m => m.hts_code && m.hts_code.replace(/\D/g, '').length >= 8) || matches[0] || null;
  const baseDutyPct = parseDutyRatePct(best?.general_duty);
  if (baseDutyPct === null) {
    htsWarnings.push(best ? 'The matched record has no simple percentage or explicit free rate.' : 'No matching tariff record.');
    return {
      destination: safeDest, origin_country: safeOrigin, query: searchTerm,
      hts_validation: { supplied_code: cleanCode || null, digits_count: digitsOnly.length, is_valid_10_digit: digitsOnly.length === 10, warnings: htsWarnings },
      matched_tariff: best, alternatives: matches.slice(0, 5),
      partial: true, estimate_available: false, breakdown_usd: null,
      disclaimer: 'No duty estimate is available. Check the official tariff record for the applicable rate.',
    };
  }
  const section301Pct = safeDest === 'US' && safeOrigin === 'CN' && Boolean(best?.has_section_301_ch99_note) ? 25.0 : 0;
  const customsValue = safeDest === 'UK' ? safeVal + safeFreight : safeVal;
  const baseDutyUsd = round((customsValue * baseDutyPct) / 100), section301Usd = round((customsValue * section301Pct) / 100);
  const mpfUsd = safeDest === 'US' ? (customsValue > US_FORMAL_THRESHOLD ? round(Math.max(US_MPF_MIN_USD, Math.min(US_MPF_MAX_USD, customsValue * US_MPF_RATE))) : US_INFORMAL_MPF_USD) : 0;
  const totalDutyFeesUsd = round(baseDutyUsd + section301Usd + mpfUsd), totalLandedUsd = round(safeVal + safeFreight + totalDutyFeesUsd);
  if (safeDest === 'US' && safeOrigin === 'CN' && safeVal <= 800) htsWarnings.push('POST-SECTION-321: US de minimis ($800) exemption is restricted for China-origin goods — full HTS + Ch. 99 duties apply.');
  return {
    destination: safeDest, origin_country: safeOrigin, query: searchTerm,
    hts_validation: { supplied_code: cleanCode || null, digits_count: digitsOnly.length, is_valid_10_digit: digitsOnly.length === 10, warnings: htsWarnings },
    matched_tariff: best, alternatives: matches.slice(0, 5),
    estimate_available: true, breakdown_usd: {
      declared_goods_value_usd: round(safeVal), freight_insurance_usd: round(safeFreight), customs_basis_usd: round(customsValue),
      base_mfn_rate_pct: baseDutyPct, base_mfn_duty_usd: baseDutyUsd, section_301_estimated_pct: section301Pct, section_301_estimated_usd: section301Usd,
      us_mpf_fee_usd: mpfUsd, total_duties_and_fees_usd: totalDutyFeesUsd, total_landed_cost_usd: totalLandedUsd,
      effective_duty_pct: round((totalDutyFeesUsd / safeVal) * 100), quantity: safeQty, landed_cost_per_unit_usd: round(totalLandedUsd / safeQty),
    },
    disclaimer: 'Deterministic estimate from live USITC/HMRC tariff tables; verify final Chapter 99 duties with a licensed customs broker.',
  };
}
