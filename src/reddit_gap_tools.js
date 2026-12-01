/**
 * Reddit OSINT Gap-Breaker Suite (v2.6):
 * 1. EUDR CSV / KML -> TRACES-NT GeoJSON Converter & Strict Schema Healer (r/eudr Dec 30, 2026 crisis)
 * 2. EU EAA / German BFSG Accessibility Statement Generator EN/DE/FR/ES (r/ShopifyeCommerce & r/accessibility)
 * 3. US/UK 10-Digit HTS Truncation Validator & Post-De-Minimis / Section 301 Landed Duty Calculator (r/shopify)
 */

import { auditEuSiteCompliance, validateAndRepairEudrGeoJson } from './engines_compliance.js';
import { engineTariffLookup } from './engines_global.js';
import { clampInt } from './utils.js';

const ISO3_TO_ISO2 = {
  BRA: 'BR', COL: 'CO', IDN: 'ID', CIV: 'CI', GHA: 'GH', PER: 'PE', ETH: 'ET', VNM: 'VN', MYS: 'MY',
  ECU: 'EC', HND: 'HN', GTM: 'GT', MEX: 'MX', CRI: 'CR', NIC: 'NI', UGA: 'UG', KEN: 'KE', CMR: 'CM',
  NGA: 'NG', PRY: 'PY', ARG: 'AR', URY: 'UY', BOL: 'BO', CHL: 'CL', IND: 'IN', CHN: 'CN', THA: 'TH',
  PNG: 'PG', COD: 'CD', COG: 'CG', GAB: 'GA', TZA: 'TZ', RWA: 'RW', BDI: 'BI', DEU: 'DE', FRA: 'FR',
  ESP: 'ES', ITA: 'IT', NLD: 'NL', BEL: 'BE', POL: 'PL', AUT: 'AT', CHE: 'CH', SWE: 'SE', USA: 'US',
  GBR: 'GB', CAN: 'CA', AUS: 'AU',
};

const US_MPF_RATE = 0.003464;
const US_MPF_MIN_USD = 32.71;
const US_MPF_MAX_USD = 634.62;
const US_INFORMAL_MPF_USD = 2.62;
const US_FORMAL_ENTRY_THRESHOLD_USD = 2500;

function escHtml(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/** Normalize a CSV, Google Earth KML, or GeoJSON input into a TRACES-NT GeoJSON FeatureCollection with schema healing notes. */
export function preprocessEudrInput(rawInput) {
  const preFixes = [];
  let sourceFormat = 'geojson';
  let obj = rawInput;

  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (trimmed.startsWith('<') && /<kml|<Placemark|<coordinates/i.test(trimmed)) {
      sourceFormat = 'kml';
      obj = parseKmlToGeoJson(trimmed);
      preFixes.push(`Converted Google Earth KML into RFC 7946 GeoJSON (${obj.features.length} feature(s))`);
    } else if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      sourceFormat = 'csv';
      obj = parseCsvToGeoJson(trimmed);
      preFixes.push(`Converted CSV/TSV coordinate table into RFC 7946 GeoJSON (${obj.features.length} plot(s))`);
    } else {
      try {
        obj = JSON.parse(trimmed);
      } catch {
        return { error: 'Invalid JSON, CSV, or KML payload.', sourceFormat, preFixes };
      }
    }
  }

  if (!obj || typeof obj !== 'object') {
    return { error: 'Input must be a GeoJSON object, KML document, or lat/lon CSV table.', sourceFormat, preFixes };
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
    return { error: 'No valid GeoJSON features, KML placemarks, or CSV coordinate rows found.', sourceFormat, preFixes };
  }

  const healedFeatures = features.map((feat, idx) => healTracesFeature(feat, idx, preFixes));
  return {
    sourceFormat,
    preFixes,
    geojson: { type: 'FeatureCollection', features: healedFeatures },
  };
}

function parseKmlToGeoJson(kml) {
  const features = [];
  const pmRegex = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
  let m;
  let idx = 0;
  const blocks = [];
  while ((m = pmRegex.exec(kml)) !== null) blocks.push(m[1]);
  if (!blocks.length) blocks.push(kml);

  for (const block of blocks) {
    idx += 1;
    const nameMatch = block.match(/<name[^>]*>([\s\S]*?)<\/name>/i);
    const name = nameMatch ? nameMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : `KML Plot #${idx}`;
    const coordRegex = /<coordinates[^>]*>([\s\S]*?)<\/coordinates>/gi;
    let cm;
    while ((cm = coordRegex.exec(block)) !== null) {
      const pts = cm[1]
        .trim()
        .split(/\s+/)
        .map((tok) => tok.split(',').map(Number))
        .filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map((p) => [p[0], p[1]]);
      if (pts.length === 1) {
        features.push({
          type: 'Feature',
          properties: { ProducerName: name, ProductionPlace: name },
          geometry: { type: 'Point', coordinates: pts[0] },
        });
      } else if (pts.length >= 3) {
        features.push({
          type: 'Feature',
          properties: { ProducerName: name, ProductionPlace: name },
          geometry: { type: 'Polygon', coordinates: [pts] },
        });
      }
    }
  }
  return { type: 'FeatureCollection', features };
}

function parseCsvToGeoJson(csv) {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { type: 'FeatureCollection', features: [] };
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const hdr = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
  const latIdx = hdr.findIndex((h) => /^(lat|latitude|y)$/.test(h));
  const lonIdx = hdr.findIndex((h) => /^(lon|lng|long|longitude|x)$/.test(h));
  if (latIdx < 0 || lonIdx < 0) return { type: 'FeatureCollection', features: [] };
  const nameIdx = hdr.findIndex((h) => /producer|name|farm|plot|place/.test(h));
  const ccIdx = hdr.findIndex((h) => /country|iso|cc/.test(h));
  const areaIdx = hdr.findIndex((h) => /area|hectare|ha/.test(h));

  const features = [];
  for (let i = 1; i < lines.length && features.length < 500; i++) {
    const cols = lines[i].split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    const lat = Number(cols[latIdx]);
    const lon = Number(cols[lonIdx]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const props = {
      ProducerName: nameIdx >= 0 && cols[nameIdx] ? cols[nameIdx] : `Plot #${i}`,
      ProductionPlace: nameIdx >= 0 && cols[nameIdx] ? cols[nameIdx] : `Plot #${i}`,
    };
    if (ccIdx >= 0 && cols[ccIdx]) props.ProducerCountry = cols[ccIdx];
    if (areaIdx >= 0 && cols[areaIdx]) props.Area = cols[areaIdx];
    features.push({
      type: 'Feature',
      properties: props,
      geometry: { type: 'Point', coordinates: [lon, lat] },
    });
  }
  return { type: 'FeatureCollection', features };
}

function maybeSwapLatLonPoint(pt, fixes) {
  if (!Array.isArray(pt) || pt.length < 2) return pt;
  const x = Number(pt[0]);
  const y = Number(pt[1]);
  if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(y) > 90 && Math.abs(x) <= 90 && Math.abs(y) <= 180) {
    fixes.push('TRACES-SWAP-LATLON: Detected inverted [lat, lon] order and swapped to WGS84 [lon, lat]');
    return [y, x];
  }
  return pt;
}

function healTracesFeature(feat, idx, preFixes) {
  const props = feat?.properties && typeof feat.properties === 'object' ? { ...feat.properties } : {};
  const geom = feat?.geometry && typeof feat.geometry === 'object' ? { ...feat.geometry } : {};

  // Heal string Area -> numeric Area (TRACES-NT rejects "Area": "3")
  if (typeof props.Area === 'string') {
    const num = parseFloat(props.Area);
    if (Number.isFinite(num)) {
      props.Area = num;
      preFixes.push(`Feature #${idx + 1}: Coerced string Area "${feat.properties.Area}" -> numeric ${num}`);
    }
  }
  // Heal 3-letter ISO country codes -> 2-letter ISO-3166-1 alpha-2
  const rawCc = String(props.ProducerCountry || props.country || props.Country || '').trim().toUpperCase();
  if (rawCc.length === 3 && ISO3_TO_ISO2[rawCc]) {
    props.ProducerCountry = ISO3_TO_ISO2[rawCc];
    preFixes.push(`Feature #${idx + 1}: Converted 3-letter ISO country "${rawCc}" -> TRACES 2-letter "${ISO3_TO_ISO2[rawCc]}"`);
  } else if (rawCc.length === 2 && !props.ProducerCountry) {
    props.ProducerCountry = rawCc;
  }
  if (!props.ProducerName && (props.name || props.FarmName)) {
    props.ProducerName = String(props.name || props.FarmName);
  }
  if (!props.ProductionPlace && props.ProducerName) {
    props.ProductionPlace = props.ProducerName;
  }

  // Heal inverted [lat, lon] on Point or Polygon outer ring
  if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
    geom.coordinates = maybeSwapLatLonPoint(geom.coordinates, preFixes);
  } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
    const outer = geom.coordinates[0];
    const inverted = outer.some((p) => Array.isArray(p) && Math.abs(Number(p[1])) > 90 && Math.abs(Number(p[0])) <= 90 && Math.abs(Number(p[1])) <= 180);
    if (inverted) {
      preFixes.push(`Feature #${idx + 1}: TRACES-SWAP-LATLON swapped inverted [lat, lon] polygon vertices to WGS84 [lon, lat]`);
      geom.coordinates = geom.coordinates.map((ring) => (Array.isArray(ring) ? ring.map((p) => (Array.isArray(p) && p.length >= 2 ? [Number(p[1]), Number(p[0])] : p)) : ring));
    }
  }
  return { type: 'Feature', properties: props, geometry: geom };
}

/** Full CSV / KML / GeoJSON EUDR TRACES-NT converter, schema healer & geometric auto-repairer. */
export function convertAndRepairEudrInput(rawInput) {
  const prep = preprocessEudrInput(rawInput);
  if (prep.error) {
    return { valid_original: false, source_format: prep.sourceFormat, pre_fixes_applied: prep.preFixes, errors: [prep.error], repaired_geojson: null };
  }
  const res = validateAndRepairEudrGeoJson(prep.geojson);
  return {
    ...res,
    valid_original: Boolean(res.valid_original) && prep.preFixes.length === 0,
    source_format: prep.sourceFormat,
    pre_fixes_applied: prep.preFixes,
  };
}

/** Generate a localized EU EAA / German BFSG Accessibility Statement pre-populated from a live site scan. */
export async function generateBfsgStatement({ url = 'https://eurocompliancestudio.com', company = 'Your Company GmbH', email = 'accessibility@example.com', lang = 'de' }) {
  const safeLang = ['en', 'de', 'fr', 'es'].includes(String(lang || '').toLowerCase()) ? String(lang).toLowerCase() : 'de';
  const scan = await auditEuSiteCompliance(url);
  if (scan.blocked_ssrf) return { blocked_ssrf: true, error: scan.error || 'Private or forbidden target URL.' };
  const today = new Date().toISOString().slice(0, 10);
  const safeComp = String(company || 'Your Company').trim().slice(0, 120);
  const safeEmail = String(email || 'accessibility@example.com').trim().slice(0, 120);
  const safeUrl = scan.url || String(url);
  const bfsg = scan.bfsg_accessibility || {};
  const gaps = [];
  if (bfsg.images_missing_alt > 0) gaps.push(`${bfsg.images_missing_alt} image(s) missing descriptive alt text (WCAG 1.1.1)`);
  if (bfsg.inputs_missing_label > 0) gaps.push(`${bfsg.inputs_missing_label} form control(s) missing accessible labels (WCAG 1.3.1 / 3.3.2)`);
  if (!bfsg.has_html_lang) gaps.push('Missing primary language attribute on <html> element (WCAG 3.1.1)');
  if (!bfsg.has_main_landmark) gaps.push('Missing <main> semantic landmark for screen-reader navigation (WCAG 1.3.1)');
  if (!bfsg.has_h1) gaps.push('Missing primary <h1> page heading (WCAG 2.4.6)');
  const conformance = gaps.length === 0 ? 'partially_or_substantially_conformant_automated' : 'partially_conformant_remediation_planned';

  const templates = {
    de: {
      title: `Erklärung zur Barrierefreiheit (BFSG / EAA) — ${safeComp}`,
      md: `# Erklärung zur Barrierefreiheit\n\n**${safeComp}** ist bemüht, die Website **${safeUrl}** im Einklang mit dem **Barrierefreiheitsstärkungsgesetz (BFSG)**, der BFSGV sowie der europäischen Norm **EN 301 549** und den **WCAG 2.1 (Stufe AA)** barrierefrei zugänglich zu machen.\n\n## Stand der Vereinbarkeit mit den Anforderungen\nAutomatisierte Vorprüfung am **${today}** (EuroCompliance Studio Score: **${scan.compliance_score}/100**). Status: **${gaps.length ? 'Teilweise vereinbar (Nachbesserung in Arbeit)' : 'Keine automatisierten BFSG-Grundmängel erkannt (manuelle Prüfung empfohlen)'}**.\n\n## Nicht barrierefreie Inhalte / Bekannte Einschränkungen\n${gaps.length ? gaps.map((g) => `- ${g}`).join('\n') : '- Bei der automatisierten Vorprüfung wurden keine fehlenden Alt-Texte, Formular-Labels oder Sprachattribute erkannt. Eine ergänzende manuelle Tastatur- und Kontrastprüfung erfolgt laufend.'}\n\n## Feedback und Kontakt\nSollten Ihnen Barrieren auf unserer Website auffallen, kontaktieren Sie uns bitte:\n- **Unternehmen:** ${safeComp}\n- **E-Mail:** ${safeEmail}\n\n## Marktüberwachungsbehörde\nMarktüberwachungsstelle der Länder für die Barrierefreiheit von Produkten und Dienstleistungen (MLBF), Magdeburg, Deutschland.\n\n*Erstellt am ${today} mit EuroCompliance Studio (automatisierte Vorlage, keine Rechtsberatung).*`,
    },
    en: {
      title: `Accessibility Statement (EU EAA / WCAG 2.1 AA) — ${safeComp}`,
      md: `# Accessibility Statement\n\n**${safeComp}** is committed to ensuring digital accessibility for **${safeUrl}** in accordance with the **European Accessibility Act (Directive (EU) 2019/882)**, **EN 301 549**, and **WCAG 2.1 Level AA**.\n\n## Conformance Status\nAutomated pre-audit completed on **${today}** (EuroCompliance Studio Score: **${scan.compliance_score}/100**). Status: **${gaps.length ? 'Partially conformant (remediation underway)' : 'No automated baseline WCAG defects detected (manual testing ongoing)'}**.\n\n## Known Limitations & Remediation\n${gaps.length ? gaps.map((g) => `- ${g}`).join('\n') : '- Automated scan detected valid language metadata, landmarks, and image/form accessibility attributes. Ongoing manual keyboard and screen-reader testing is performed on new releases.'}\n\n## Feedback & Contact\nIf you encounter accessibility barriers, please contact:\n- **Organization:** ${safeComp}\n- **Email:** ${safeEmail}\n\n## Enforcement Procedure\nIf you do not receive a satisfactory response within 14 business days, you may contact your national European Accessibility Act (EAA) market surveillance authority.\n\n*Generated ${today} via EuroCompliance Studio (automated starter statement; not formal legal advice).*`,
    },
    fr: {
      title: `Déclaration d'accessibilité (EAA / RGAA) — ${safeComp}`,
      md: `# Déclaration d'accessibilité\n\n**${safeComp}** s'engage à rendre son site **${safeUrl}** accessible conformément à l'**Acte législatif européen sur l'accessibilité (EAA — Directive (UE) 2019/882)**, à la norme **EN 301 549** et aux critères **WCAG 2.1 niveau AA / RGAA**.\n\n## État de conformité\nPré-audit automatisé effectué le **${today}** (Score EuroCompliance Studio : **${scan.compliance_score}/100**).\n\n## Contenus non accessibles / Plan de correction\n${gaps.length ? gaps.map((g) => `- ${g}`).join('\n') : '- Aucun défaut automatisé critique détecté (attributs alt, labels de formulaires, langue HTML). Des tests manuels clavier/lecteur d\'écran complètent ce suivi.'}\n\n## Retour d'information et contact\n- **Organisation :** ${safeComp}\n- **E-mail :** ${safeEmail}\n\n*Généré le ${today} avec EuroCompliance Studio (modèle automatisé, ne constitue pas un conseil juridique).*`,
    },
    es: {
      title: `Declaración de Accesibilidad (EAA / UNE-EN 301 549) — ${safeComp}`,
      md: `# Declaración de Accesibilidad\n\n**${safeComp}** se compromete a hacer accesible el sitio web **${safeUrl}** de conformidad con la **Ley Europea de Accesibilidad (Directiva (UE) 2019/882)**, la norma **UNE-EN 301 549** y **WCAG 2.1 Nivel AA**.\n\n## Situación de cumplimiento\nPre-auditoría automatizada realizada el **${today}** (Puntuación EuroCompliance Studio: **${scan.compliance_score}/100**).\n\n## Limitaciones conocidas y plan de mejora\n${gaps.length ? gaps.map((g) => `- ${g}`).join('\n') : '- No se detectaron errores automatizados críticos de texto alternativo, etiquetas de formulario o idioma HTML. Se realizan pruebas manuales periódicas.'}\n\n## Contacto y comentarios\n- **Empresa:** ${safeComp}\n- **Correo electrónico:** ${safeEmail}\n\n*Generado el ${today} con EuroCompliance Studio (plantilla automatizada; no constituye asesoramiento legal).*`,
    },
  };

  const tpl = templates[safeLang];
  const htmlBody = tpl.md
    .split('\n\n')
    .map((blk) => {
      if (blk.startsWith('# ')) return `<h1>${escHtml(blk.slice(2))}</h1>`;
      if (blk.startsWith('## ')) return `<h2>${escHtml(blk.slice(3))}</h2>`;
      if (blk.startsWith('- ')) return `<ul>${blk.split('\n').map((li) => `<li>${escHtml(li.replace(/^- /, ''))}</li>`).join('')}</ul>`;
      return `<p>${escHtml(blk)}</p>`;
    })
    .join('\n');

  return {
    url: safeUrl,
    lang: safeLang,
    company: safeComp,
    email: safeEmail,
    audit_date: today,
    compliance_score: scan.compliance_score,
    conformance_status: conformance,
    detected_gaps: gaps,
    title: tpl.title,
    statement_markdown: tpl.md,
    statement_html: `<section aria-label="${escHtml(tpl.title)}">\n${htmlBody}\n</section>`,
  };
}

/** Parse first ad-valorem percentage from a USITC duty string (e.g. "16.5%", "Free", "5.3% + 2¢/kg"). */
export function parseDutyRatePct(dutyStr) {
  const s = String(dutyStr || '').trim();
  if (!s || /^free$/i.test(s)) return 0;
  const m = s.match(/(\d+(?:\.\d+)?)\s*%/);
  return m ? Number(m[1]) : 0;
}

/** Validate 10-digit HTS format (catching Shopify CSV truncation / stripped leading zeros) + calculate US/UK landed duty. */
export async function calculateImportDuty({ hts = '', keyword = '', valueUsd = 1000, freightUsd = 0, qty = 10, origin = 'CN', dest = 'US' }) {
  const cleanCode = String(hts || '').trim();
  const digitsOnly = cleanCode.replace(/\D/g, '');
  const safeVal = Math.max(0.01, Number(valueUsd) || 1000);
  const safeFreight = Math.max(0, Number(freightUsd) || 0);
  const safeQty = clampInt(qty, 10, 1, 1_000_000);
  const safeOrigin = String(origin || 'CN').trim().toUpperCase().slice(0, 8);
  const safeDest = String(dest || 'US').trim().toUpperCase() === 'UK' ? 'UK' : 'US';

  const htsWarnings = [];
  if (cleanCode) {
    if (digitsOnly.length === 9) {
      htsWarnings.push(`SHOPIFY-CSV-ZERO-STRIP: "${cleanCode}" has 9 digits — Excel/Shopify CSV likely stripped a leading "0" (try "0${digitsOnly}").`);
    } else if (digitsOnly.length === 6) {
      htsWarnings.push(`HTS-6-DIGIT-TRUNCATED: "${cleanCode}" is a 6-digit global HS heading; US CBP & Shopify Duty calculation require the full 10-digit USITC statistical code.`);
    } else if (digitsOnly.length > 0 && digitsOnly.length !== 10 && digitsOnly.length !== 8) {
      htsWarnings.push(`HTS-LENGTH-WARN: "${cleanCode}" has ${digitsOnly.length} digits (expected 10-digit HTS for US/UK customs declarations).`);
    }
  }

  const searchTerm = cleanCode || String(keyword || 'laptop').trim();
  const matches = await engineTariffLookup({ keyword: searchTerm, country: safeDest, limit: 8 });
  const best = matches.find((m) => m.hts_code && m.hts_code.replace(/\D/g, '').length >= 8) || matches[0] || null;

  const baseDutyPct = best ? parseDutyRatePct(best.general_duty) : 0;
  const hasSec301Note = Boolean(best?.has_section_301_ch99_note);
  const section301Pct = safeDest === 'US' && safeOrigin === 'CN' && hasSec301Note ? 25.0 : 0;
  const customsValue = safeDest === 'UK' ? safeVal + safeFreight : safeVal;
  const baseDutyUsd = round2((customsValue * baseDutyPct) / 100);
  const section301Usd = round2((customsValue * section301Pct) / 100);
  const mpfUsd =
    safeDest === 'US'
      ? customsValue > US_FORMAL_ENTRY_THRESHOLD_USD
        ? round2(Math.max(US_MPF_MIN_USD, Math.min(US_MPF_MAX_USD, customsValue * US_MPF_RATE)))
        : US_INFORMAL_MPF_USD
      : 0;
  const totalDutyFeesUsd = round2(baseDutyUsd + section301Usd + mpfUsd);
  const totalLandedUsd = round2(safeVal + safeFreight + totalDutyFeesUsd);

  if (safeDest === 'US' && safeOrigin === 'CN' && safeVal <= 800) {
    htsWarnings.push('POST-SECTION-321: US de minimis ($800) exemption is eliminated/restricted for China-origin goods — full HTS + Ch. 99 duties apply even on small parcels.');
  }

  return {
    destination: safeDest,
    origin_country: safeOrigin,
    query: searchTerm,
    hts_validation: {
      supplied_code: cleanCode || null,
      digits_count: digitsOnly.length,
      is_valid_10_digit: digitsOnly.length === 10,
      warnings: htsWarnings,
    },
    matched_tariff: best,
    alternatives: matches.slice(0, 5),
    breakdown_usd: {
      declared_goods_value_usd: round2(safeVal),
      freight_insurance_usd: round2(safeFreight),
      customs_basis_usd: round2(customsValue),
      base_mfn_rate_pct: baseDutyPct,
      base_mfn_duty_usd: baseDutyUsd,
      section_301_estimated_pct: section301Pct,
      section_301_estimated_usd: section301Usd,
      us_mpf_fee_usd: mpfUsd,
      total_duties_and_fees_usd: totalDutyFeesUsd,
      total_landed_cost_usd: totalLandedUsd,
      effective_duty_pct: round2((totalDutyFeesUsd / safeVal) * 100),
      quantity: safeQty,
      landed_cost_per_unit_usd: round2(totalLandedUsd / safeQty),
    },
    disclaimer: 'Deterministic estimate from live USITC/HMRC tariff tables; verify final Chapter 99 reciprocal/antidumping duties with a licensed customs broker.',
  };
}

/** Render interactive dedicated HTML pages for the 3 Reddit-OSINT Gap-Breaker tools. */
export function renderGapToolHtml(origin, toolKey) {
  const SHARED = `:root{--bg:#070d1a;--card:#0f172a;--line:#1e293b;--fg:#f8fafc;--mut:#94a3b8;--acc:#06b6d4}
*{box-sizing:border-box} body{margin:0;background:radial-gradient(circle at top right,#0f2942 0%,var(--bg) 52%);color:var(--fg);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;min-height:100vh}
.wrap{max-width:1040px;margin:0 auto;padding:24px 18px 64px}
.brand{font-size:11px;font-weight:800;letter-spacing:.14em;color:var(--acc);text-transform:uppercase}
h1{margin:4px 0 6px;font-size:26px} .sub{color:var(--mut);margin:0 0 18px;max-width:780px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:16px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
input,select,textarea{background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:9px 12px;font:13px ui-monospace,monospace}
textarea{width:100%;min-height:160px}
button,.btn{padding:9px 14px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-weight:700;font-size:12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
button.pri,.btn.pri{background:var(--acc);color:#04111d;border-color:#22d3ee}
pre{background:#020617;border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;max-height:360px;font:12px ui-monospace,monospace;color:#7dd3fc}
.ok{color:#34d399} .warn{color:#fbbf24} .bad{color:#f87171} a{color:#7dd3fc}`;

  if (toolKey === 'eudr-csv-kml') {
    const title = 'Free EUDR CSV & KML to TRACES-NT GeoJSON Converter & Auto-Repairer (Dec 2026) | EuroCompliance Studio';
    const desc = 'Convert smallholder CSV/Excel lat-lon tables and Google Earth KML files into valid EU EUDR TRACES-NT GeoJSON. Auto-fixes inverted [lat,lon], 3-letter ISO country codes, string Area, unclosed rings & CCW winding with zero server storage.';
    const sampleCsv = 'ProducerName,ProducerCountry,Area,lat,lon\nFinca El Paraiso,COL,2.4,6.244203,-75.581212\nCooperativa Sul,BRA,3.1,-21.248511,-44.999722';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/eudr-csv-kml-converter"/><style>${SHARED}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · EUDR TRACES-NT CONVERTER (ZERO STORAGE)</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/eudr-geojson-validator">GeoJSON Validator</a><a class="btn" href="/ucp-leaderboard">UCP Leaderboard</a></div></div>
<h1>EUDR CSV / Google Earth KML → TRACES-NT GeoJSON Converter &amp; Healer</h1>
<p class="sub">Paste or upload a smallholder <strong>CSV spreadsheet</strong>, <strong>Google Earth KML</strong>, or broken <strong>GeoJSON</strong>. Automatically heals inverted <code>[lat, lon]</code>, converts 3-letter ISO codes (<code>COL→CO</code>, <code>BRA→BR</code>), coerces string <code>Area</code> to numbers, closes rings, strips interior holes, and fixes CCW winding for EU TRACES-NT.</p>
<div class="card"><div class="row" style="margin-bottom:10px"><input type="file" id="fIn" accept=".csv,.kml,.geojson,.json,.txt" onchange="loadFile(this)"/><button class="pri" onclick="runConv()">Convert &amp; Repair for TRACES-NT</button><button onclick="dlGeo()">Download Repaired .geojson</button></div>
<textarea id="rawIn">${escHtml(sampleCsv)}</textarea><pre id="out" style="margin-top:12px">Click "Convert &amp; Repair for TRACES-NT" to generate a compliant GeoJSON FeatureCollection...</pre></div>
</div><script>
let lastGeo=null;
function loadFile(el){const f=el.files&&el.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{document.getElementById('rawIn').value=String(r.result||'');};r.readAsText(f);}
async function runConv(){
  const out=document.getElementById('out');out.textContent='Converting & validating against EU TRACES-NT rules...';
  const r=await fetch('/v1/compliance-validate?mode=eudr',{method:'POST',body:document.getElementById('rawIn').value});
  const j=await r.json();const d=j&&j.data&&j.data[0];
  if(!d){out.textContent=JSON.stringify(j,null,2);return;}
  lastGeo=d.repaired_geojson||null;
  out.textContent=JSON.stringify({source_format:d.source_format,feature_count:d.feature_count,total_area_ha:d.total_area_ha,pre_fixes_applied:d.pre_fixes_applied,diagnostics:d.diagnostics,repaired_geojson:d.repaired_geojson},null,2);
}
function dlGeo(){if(!lastGeo)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(lastGeo,null,2)],{type:'application/geo+json'}));a.download='traces_nt_repaired.geojson';a.click();}
</script></body></html>`;
  }

  if (toolKey === 'bfsg-statement') {
    const title = 'Free EU EAA & German BFSG Accessibility Statement Generator (EN/DE/FR/ES) | EuroCompliance Studio';
    const desc = 'Scan your website live and instantly generate a localized EU European Accessibility Act (EAA) & German BFSG Barrierefreiheitserklärung in HTML and Markdown — zero signup, zero storage.';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/bfsg-statement-generator"/><style>${SHARED}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · EU EAA / GERMAN BFSG GENERATOR</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/bfsg-accessibility-check">BFSG Site Scanner</a></div></div>
<h1>Free EU EAA &amp; German BFSG Accessibility Statement Generator</h1>
<p class="sub">Automatically scans your live website for WCAG 2.1 AA / BFSG baseline issues (alt text, form labels, HTML lang, semantic landmarks) and drafts a localized <strong>Barrierefreiheitserklärung / Accessibility Statement</strong> in <strong>DE, EN, FR, or ES</strong> (HTML + Markdown).</p>
<div class="card"><div class="row" style="margin-bottom:10px">
  <input id="uIn" value="https://eurocompliancestudio.com" placeholder="https://yourstore.com" style="flex:1;min-width:220px"/>
  <input id="cIn" value="MusterShop GmbH" placeholder="Company Legal Name" style="min-width:180px"/>
  <input id="eIn" value="accessibility@yourstore.com" placeholder="Contact Email" style="min-width:190px"/>
  <select id="lIn"><option value="de">Deutsch (BFSG)</option><option value="en">English (EU EAA)</option><option value="fr">Français (RGAA/EAA)</option><option value="es">Español (EAA)</option></select>
  <button class="pri" onclick="genStmt()">Scan &amp; Generate Statement</button>
  <button onclick="copyHtml()">Copy HTML</button>
</div><pre id="out">Enter your store URL and click "Scan &amp; Generate Statement"...</pre></div>
</div><script>
let lastHtml='';
async function genStmt(){
  const out=document.getElementById('out');out.textContent='Scanning live site & drafting statutory accessibility statement...';
  const qs=new URLSearchParams({url:document.getElementById('uIn').value,company:document.getElementById('cIn').value,email:document.getElementById('eIn').value,lang:document.getElementById('lIn').value});
  const r=await fetch('/v1/bfsg-statement?'+qs);const j=await r.json();const d=j&&j.data&&j.data[0];
  if(!d||d.blocked_ssrf){out.textContent=JSON.stringify(j,null,2);return;}
  lastHtml=d.statement_html||'';
  out.textContent='=== MARKDOWN ===\\n\\n'+d.statement_markdown+'\\n\\n=== READY-TO-PASTE HTML ===\\n\\n'+d.statement_html;
}
function copyHtml(){if(lastHtml&&navigator.clipboard)navigator.clipboard.writeText(lastHtml);}
</script></body></html>`;
  }

  const title = 'Free US & UK 10-Digit HTS Validator & Section 301 Import Duty Calculator | EuroCompliance Studio';
  const desc = 'Catch Shopify CSV 10-digit HTS code truncation & stripped leading zeros, query live USITC / UK HMRC tariff rates, and estimate US MFN duty + Section 301 China surcharge + CBP MPF landed cost.';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/us-import-duty-calculator"/><style>${SHARED}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · LIVE USITC &amp; UK HMRC TARIFF ENGINE</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/us-hts-tariff-checker">HTS Tariff Checker</a></div></div>
<h1>US &amp; UK 10-Digit HTS Validator &amp; Post-De-Minimis Import Duty Calculator</h1>
<p class="sub">Detects <strong>Shopify CSV 6-digit truncation &amp; stripped leading zeros</strong>, looks up live official <strong>USITC HTS / UK HMRC</strong> tariff lines, flags <strong>Section 301 (Ch. 99) &amp; post-Section-321</strong> surcharges, and calculates total landed cost + per-unit margin impact.</p>
<div class="card"><div class="row" style="margin-bottom:10px">
  <input id="hIn" value="8471.30.0100" placeholder="10-digit HTS or product keyword" style="flex:1;min-width:200px"/>
  <input id="vIn" type="number" value="3500" placeholder="Goods Value USD" style="width:130px"/>
  <input id="fIn" type="number" value="250" placeholder="Freight USD" style="width:120px"/>
  <input id="qIn" type="number" value="50" placeholder="Qty" style="width:90px"/>
  <select id="oIn"><option value="CN">Origin: China (CN)</option><option value="VN">Origin: Vietnam (VN)</option><option value="EU">Origin: EU</option><option value="MX">Origin: Mexico (MX)</option><option value="IN">Origin: India (IN)</option></select>
  <select id="dIn"><option value="US">Dest: US (USITC)</option><option value="UK">Dest: UK (HMRC)</option></select>
  <button class="pri" onclick="calcDuty()">Calculate Landed Duty</button>
</div><pre id="out">Enter a 10-digit HTS code (or product keyword like "cotton t-shirt" or "laptop") and click Calculate...</pre></div>
</div><script>
async function calcDuty(){
  const out=document.getElementById('out');out.textContent='Querying live USITC/HMRC tariff schedule...';
  const raw=document.getElementById('hIn').value.trim();
  const isCode=/^[0-9.]{4,14}$/.test(raw);
  const qs=new URLSearchParams({[isCode?'hts':'keyword']:raw,value_usd:document.getElementById('vIn').value,freight_usd:document.getElementById('fIn').value,qty:document.getElementById('qIn').value,origin:document.getElementById('oIn').value,dest:document.getElementById('dIn').value});
  const r=await fetch('/v1/import-duty-calc?'+qs);const j=await r.json();
  out.textContent=JSON.stringify(j&&j.data&&j.data[0]||j,null,2);
}
</script></body></html>`;
}
