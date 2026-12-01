/** Flagship $0 4-Language Interactive Web Micro-SaaS: EuroCompliance Studio (Zero External CDNs, Instant First Paint). */

import { buildFaqJsonLd, PSEO_PAGES, renderPseoFooterContent } from './pseo_catalog.js';

const POLAR_ORG_ID = 'd1311f3b-3542-4483-b818-5d4000b4c06f';
const POLAR_CHECKOUT_URL = 'https://buy.polar.sh/polar_cl_ytJMazKsPNhlQhYWz2clvM6f2QXoHEME4RItd1BKRAN';
const RAPIDAPI_URL = 'https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api';
const APIFY_URL = 'https://apify.com/ultrathink-labs';

const I18N = {
  en: {
    lang: 'en',
    title: 'EuroCompliance Studio — Free XRechnung / Factur-X Viewer, EUDR GeoJSON Medic & EU BFSG/DSGVO Scanner',
    desc: 'Stateless zero-storage EU compliance toolkit: validate & view XRechnung 3.0.2 / Factur-X e-invoices with DATEV CSV & EPC GiroCode, auto-repair EUDR TRACES GeoJSON polygons, and audit BFSG/DSGVO/DMARC/llms.txt.',
    h1: 'EuroCompliance Studio',
    sub: 'Instant, zero-storage EU statutory compliance toolkit for the Dec 2026 EUDR & Jan 2027 E-Rechnung mandates.',
    t1: 'E-Rechnung / Factur-X',
    t2: 'EUDR Polygon Medic',
    t3: 'BFSG / DSGVO / GEO Audit',
    t4: 'Google UCP & /llms.txt',
    t5: '23 Edge APIs & MCP',
    privacy: 'Zero Server Storage · Stateless Edge Processing · DSGVO & § 203 StGB Safe · Ultrathink Labs',
    proBtn: 'Unlock Pro Key ($9/mo)',
  },
  de: {
    lang: 'de',
    title: 'EuroCompliance Studio — Kostenloser XRechnung & ZUGFeRD Prüfer, DATEV EXTF Export, EUDR GeoJSON & BFSG-Check',
    desc: 'DSGVO-konformer E-Rechnung Viewer & Prüfer ohne Speicherung (EN 16931 / BR-DE-15 / DATEV Buchungsstapel EXTF / GiroCode), EUDR TRACES GeoJSON Reparatur & BFSG/DSGVO/Google-Fonts Website-Check.',
    h1: 'EuroCompliance Studio (DE)',
    sub: 'Sofort-Prüfung ohne Dokumenten-Speicherung für die E-Rechnungspflicht (1. Jan. 2027), EUDR (30. Dez. 2026) & BFSG.',
    t1: 'E-Rechnung / ZUGFeRD',
    t2: 'EUDR GeoJSON-Reparatur',
    t3: 'BFSG / DSGVO / Impressum',
    t4: 'Google UCP & /llms.txt',
    t5: '23 Edge-APIs & MCP',
    privacy: 'Keine Datei-Speicherung · Zustandslose Prüfung · DSGVO & § 203 StGB konform',
    proBtn: 'Pro-Lizenz freischalten ($9/Mt.)',
  },
  fr: {
    lang: 'fr',
    title: 'EuroCompliance Studio — Lecteur & Validateur Factur-X / EN 16931, Réparateur GeoJSON RDUE & Audit RGPD/EAA',
    desc: 'Visualisez et validez vos factures électroniques Factur-X / UBL / CII (réforme 2026-2027), réparez vos polygones GeoJSON TRACES RDUE et auditez votre conformité RGPD/EAA.',
    h1: 'EuroCompliance Studio (FR)',
    sub: 'Boîte à outils conforme RGPD sans stockage serveur pour Factur-X (2026-2027), RDUE (30 déc. 2026) et accessibilité EAA.',
    t1: 'Factur-X / XRechnung',
    t2: 'RDUE GeoJSON Medic',
    t3: 'Audit EAA / RGPD / GEO',
    t4: 'Google UCP & /llms.txt',
    t5: '23 APIs Edge & MCP',
    privacy: 'Zéro stockage serveur · Traitement sans état · Conforme RGPD',
    proBtn: 'Activer la licence Pro ($9/mois)',
  },
  es: {
    lang: 'es',
    title: 'EuroCompliance Studio — Validador Factura Electrónica EN 16931, Reparador GeoJSON EUDR TRACES y Auditoría EAA/GEO',
    desc: 'Valida y repara polígonos GeoJSON para EU TRACES (EUDR dic. 2026), visualiza facturas XML EN 16931/XRechnung/Factur-X y audita accesibilidad EAA, RGPD, DMARC y llms.txt.',
    h1: 'EuroCompliance Studio (ES)',
    sub: 'Herramienta instantánea sin almacenamiento en servidor para EUDR TRACES (30 dic. 2026), factura europea EN 16931 y auditoría EAA/GEO.',
    t1: 'Factura XML EN 16931',
    t2: 'EUDR GeoJSON Medic',
    t3: 'Auditoría EAA / RGPD / GEO',
    t4: 'Google UCP y /llms.txt',
    t5: '23 APIs Edge y MCP',
    privacy: 'Sin almacenamiento en servidor · Procesamiento sin estado · Privacidad por diseño',
    proBtn: 'Activar Licencia Pro ($9/mes)',
  },
};

/** Render localized EuroCompliance Studio HTML with inline CSS/JS (zero external CDNs, instant first paint). */
export function renderStudioHtml(langKey, origin, initialTab = 1, reqPath = '') {
  const c = I18N[langKey] || I18N.en;
  const pseo = PSEO_PAGES[reqPath] || null;
  const pageTitle = pseo?.title || c.title;
  const pageDesc = pseo?.desc || c.desc;
  const pageH1 = pseo?.h1 || c.h1;
  const canonical = reqPath === '/' ? `${origin}/` : reqPath && reqPath !== '/studio' ? `${origin}${reqPath}` : `${origin}/${c.lang}`;
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: pseo ? pageH1 : 'EuroCompliance Studio by Ultrathink Labs',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: canonical,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description: pageDesc,
  });
  const faqJsonLd = buildFaqJsonLd(pseo?.faqs);

  return `<!doctype html>
<html lang="${c.lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${pageTitle}</title>
  <meta name="description" content="${pageDesc}" />
  <link rel="canonical" href="${canonical}" />
  <link rel="alternate" hreflang="en" href="${origin}/en" />
  <link rel="alternate" hreflang="de" href="${origin}/de" />
  <link rel="alternate" hreflang="fr" href="${origin}/fr" />
  <link rel="alternate" hreflang="es" href="${origin}/es" />
  <link rel="alternate" hreflang="x-default" href="${origin}/" />
  <meta property="og:title" content="${pageTitle}" />
  <meta property="og:description" content="${pageDesc}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:image" content="${origin}/og/${(reqPath || 'home').replace(/^\/+/, '') || 'home'}.svg" />
  <meta property="og:type" content="website" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${pageTitle}" />
  <meta name="twitter:description" content="${pageDesc}" />
  <meta name="twitter:image" content="${origin}/og/${(reqPath || 'home').replace(/^\/+/, '') || 'home'}.svg" />
  <link rel="alternate" type="application/atom+xml" title="EuroCompliance Studio &amp; Google UCP Feed" href="${origin}/feed.xml" />
  <script type="application/ld+json">${jsonLd}</script>${faqJsonLd}
  <style>
    :root{--bg:#070d1a;--card:#0f172a;--line:#1e293b;--fg:#f8fafc;--mut:#94a3b8;--acc:#06b6d4;--ok:#10b981;--warn:#f59e0b;--bad:#ef4444;}
    *{box-sizing:border-box} body{margin:0;background:radial-gradient(circle at top right,#0f2942 0%,var(--bg) 52%);color:var(--fg);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;min-height:100vh}
    .wrap{max-width:1120px;margin:0 auto;padding:20px 18px 60px}
    header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid var(--line);padding-bottom:14px;margin-bottom:20px}
    .brand{font-size:11px;font-weight:800;letter-spacing:.14em;color:var(--acc);text-transform:uppercase}
    h1{margin:2px 0 4px;font-size:24px;letter-spacing:-.02em}
    .sub{color:var(--mut);margin:0;font-size:13px;max-width:680px}
    .langs{display:flex;gap:6px;align-items:center}
    .langs a{padding:4px 9px;border-radius:6px;border:1px solid var(--line);color:var(--mut);text-decoration:none;font-size:12px;font-weight:700}
    .langs a.act,.langs a:hover{border-color:var(--acc);color:#fff;background:#0e2a3c}
    .pill{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;background:#10b98118;border:1px solid #10b98155;color:#34d399;margin-top:8px}
    .tabs{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}
    .tab{padding:10px 15px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:#cbd5e1;font-weight:700;cursor:pointer;font-size:13px}
    .tab.active{background:linear-gradient(135deg,#0891b2,#0284c7);color:#fff;border-color:#38bdf8}
    .panel{display:none;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;box-shadow:0 10px 30px rgba(0,0,0,.35)}
    .panel.active{display:block}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
    @media(max-width:820px){.grid{grid-template-columns:1fr}}
    textarea,input{width:100%;background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:10px;font:12px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace}
    textarea{min-height:220px;resize:vertical}
    .row{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
    button,.btn{padding:9px 14px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-weight:700;font-size:12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
    button.pri,.btn.pri{background:var(--acc);color:#04111d;border-color:#22d3ee}
    button.ok{background:var(--ok);color:#022c22;border-color:#34d399}
    .box{background:#020617;border:1px solid var(--line);border-radius:10px;padding:12px;margin-top:10px}
    .kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}
    .k{background:#0b1326;border:1px solid var(--line);border-radius:8px;padding:10px;text-align:center}
    .k b{display:block;font-size:20px;color:#38bdf8} .k span{font-size:11px;color:var(--mut)}
    .err{color:#fca5a5} .good{color:#6ee7b7} .warn{color:#fcd34d}
    ul{margin:6px 0;padding-left:18px;font-size:12px}
    svg.map{width:100%;height:200px;background:#030917;border:1px solid #1e293b;border-radius:8px}
    .probar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:20px;padding:14px 16px;background:#0a192f;border:1px solid #1d4ed8;border-radius:12px}
    .probar input{max-width:260px}
    footer{margin-top:26px;font-size:12px;color:var(--mut);display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px}
    footer a{color:#7dd3fc}
    @media print{.tabs,.row,.probar,header .langs,footer,#p2,#p3,#p4{display:none!important} body{background:#fff;color:#000} .panel,.box{border:1px solid #ccc;background:#fff;color:#000;box-shadow:none}}
  </style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <div class="brand">ULTRATHINK LABS · EDGE COMPLIANCE</div>
      <h1>${pageH1}</h1>
      <p class="sub">${c.sub}</p>
      <div class="pill">✓ ${c.privacy}</div>
    </div>
    <div>
      <div class="langs">
        <a href="/en" class="${c.lang === 'en' ? 'act' : ''}">EN</a>
        <a href="/de" class="${c.lang === 'de' ? 'act' : ''}">DE</a>
        <a href="/fr" class="${c.lang === 'fr' ? 'act' : ''}">FR</a>
        <a href="/es" class="${c.lang === 'es' ? 'act' : ''}">ES</a>
      </div>
    </div>
  </header>

  <nav class="tabs" aria-label="Compliance Tools">
    <button class="tab ${initialTab === 1 ? 'active' : ''}" onclick="showTab(1,this)">1. ${c.t1}</button>
    <button class="tab ${initialTab === 2 ? 'active' : ''}" onclick="showTab(2,this)">2. ${c.t2}</button>
    <button class="tab ${initialTab === 3 ? 'active' : ''}" onclick="showTab(3,this)">3. ${c.t3}</button>
    <button class="tab ${initialTab === 4 ? 'active' : ''}" onclick="showTab(4,this)">4. ${c.t4}</button>
    <button class="tab ${initialTab === 5 ? 'active' : ''}" onclick="showTab(5,this)">5. ${c.t5}</button>
  </nav>

  <!-- TAB 1: E-RECHNUNG / FACTUR-X -->
  <section id="p1" class="panel ${initialTab === 1 ? 'active' : ''}">
    <div class="grid">
      <div>
        <strong>XRechnung 3.0.2 / ZUGFeRD / Factur-X / Peppol BIS 3.0 XML</strong>
        <div class="row">
          <input type="file" id="xmlFile" accept=".xml" style="max-width:220px" />
          <button onclick="loadSampleXml()">Load Sample XRechnung</button>
          <button class="pri" onclick="runEinvoice()">Validate &amp; View</button>
        </div>
        <textarea id="xmlIn" placeholder="Paste XRechnung UBL 2.1 or Factur-X / ZUGFeRD CII XML here..."></textarea>
        <div class="row">
          <button onclick="downloadDatev()">Download DATEV EXTF CSV</button>
          <button onclick="window.print()">Print / Save Human PDF</button>
          <button class="ok" onclick="genQuickUbl()">Generate Compliant UBL XML</button>
        </div>
        <div class="box" style="margin-top:10px">
          <strong style="font-size:12px;color:#38bdf8">Pro Batch Export (Up to 25 XMLs &rarr; 1 Combined DATEV Buchungsstapel CSV)</strong>
          <div class="row" style="margin:6px 0 0"><input type="file" id="xmlBatch" accept=".xml" multiple style="max-width:240px" /><button class="pri" onclick="runBatch('einvoice')">Run Pro Batch</button></div>
        </div>
      </div>
      <div>
        <strong>Human Invoice Preview &amp; EN 16931 / BR-DE Audit</strong>
        <div id="einvoiceOut" class="box">Click <b>Load Sample XRechnung</b> then <b>Validate &amp; View</b> to see live EN 16931 validation, EPC SEPA GiroCode &amp; DATEV EXTF output.</div>
      </div>
    </div>
  </section>

  <!-- TAB 2: EUDR POLYGON MEDIC -->
  <section id="p2" class="panel ${initialTab === 2 ? 'active' : ''}">
    <div class="grid">
      <div>
        <strong>EU EUDR TRACES-NT GeoJSON Validator &amp; 1-Click Auto-Repair (Dec 30, 2026)</strong>
        <div class="row">
          <input type="file" id="geoFile" accept=".geojson,.json" style="max-width:220px" />
          <button onclick="loadBrokenGeo()">Load Broken Sample Plot</button>
          <button class="pri" onclick="runEudr()">Validate &amp; Auto-Repair</button>
        </div>
        <textarea id="geoIn" placeholder='Paste GeoJSON FeatureCollection (coffee, cocoa, soy, wood, cattle plots)...'></textarea>
        <div class="row">
          <button class="ok" onclick="downloadRepairedGeo()">Download TRACES-Ready .geojson</button>
        </div>
        <div class="box" style="margin-top:10px">
          <strong style="font-size:12px;color:#38bdf8">Pro Batch Merge (Up to 25 GeoJSONs &rarr; 1 Repaired TRACES File)</strong>
          <div class="row" style="margin:6px 0 0"><input type="file" id="geoBatch" accept=".geojson,.json" multiple style="max-width:240px" /><button class="pri" onclick="runBatch('eudr')">Run Pro Batch</button></div>
        </div>
      </div>
      <div>
        <strong>Plot Geometry Map &amp; TRACES Diagnostics</strong>
        <svg id="geoSvg" class="map" viewBox="0 0 400 200"></svg>
        <div id="eudrOut" class="box">Checks WGS84 bounds, >=6 decimals, closed rings, CCW winding, &lt;4ha Point vs &gt;=4ha Polygon, doughnut holes &amp; self-intersections.</div>
      </div>
    </div>
  </section>

  <!-- TAB 3: EU SITE COMPLIANCE (BFSG + DSGVO + DMARC + GEO) -->
  <section id="p3" class="panel ${initialTab === 3 ? 'active' : ''}">
    <strong>EU BFSG (EAA) + DSGVO Google Fonts + § 5 DDG Impressum + DNS DMARC/SPF + /llms.txt GEO Scanner</strong>
    <div class="row">
      <input id="siteUrl" type="url" value="https://apify.com" placeholder="https://your-company.de" style="max-width:420px" />
      <button class="pri" onclick="runSiteAudit()">Run Live Edge Audit (&lt;350ms)</button>
      <button onclick="copyAuditMd()">Copy Markdown Report</button>
    </div>
    <div id="siteOut" class="box">Enter any EU, German, or global domain to scan live across 4 statutory &amp; AI-search compliance pillars.</div>
  </section>

  <!-- TAB 4: GOOGLE UCP (/.well-known/ucp) & AI SHOPPING GEO -->
  <section id="p4" class="panel ${initialTab === 4 ? 'active' : ''}">
    <strong>Google Universal Commerce Protocol (<code>/.well-known/ucp</code>) + <code>/llms.txt</code> + AI Bot Validator</strong>
    <div class="row">
      <input id="ucpUrl" type="url" value="https://eurocompliancestudio.com" placeholder="https://yourstore.com" style="max-width:420px" />
      <button class="pri" onclick="runUcpAudit()">Audit Google UCP &amp; GEO</button>
      <button class="ok" onclick="downloadUcpJson()">Download /.well-known/ucp</button>
      <a class="btn" href="/ucp-leaderboard">Top 30 Brands Leaderboard →</a>
      <a class="btn" href="/compare/allbirds-vs-amazon">⚔️ Brand vs Brand Battle</a>
    </div>
    <div id="ucpOut" class="box">Enter any ecommerce or SaaS domain to audit <code>/.well-known/ucp</code> (Google AI Mode &amp; Gemini Shopping), <code>/llms.txt</code>, and AI bot rules (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) — plus generate a copy-paste UCP manifest &amp; trust badge.</div>
  </section>

  <!-- TAB 5: 25 GLOBAL EDGE APIS & REMOTE MCP -->
  <section id="p5" class="panel ${initialTab === 5 ? 'active' : ''}">
    <strong>25 Live Cross-Nation Pure-HTTP Edge Endpoints + 24 Google Connected Apps Ready MCP Tools (<code>POST /mcp</code>)</strong>
    <p style="color:var(--mut);font-size:12px">Click any live endpoint to inspect real-time JSON straight from Cloudflare's global edge:</p>
    <div class="row">
      <a class="btn pri" href="/v1/ucp-audit?url=https://eurocompliancestudio.com" target="_blank">Google UCP Audit API</a>
      <a class="btn pri" href="/v1/ucp-compare?a=allbirds.com&b=amazon.com" target="_blank">UCP Brand vs Brand API</a>
      <a class="btn pri" href="/v1/taiwan-monthly-revenue?symbols=2330,2317,2454,2382,6669" target="_blank">Taiwan Semi Monthly Rev (TSMC)</a>
      <a class="btn" href="/v1/tariff-hts-lookup?keyword=laptop&country=US" target="_blank">USITC 10-Digit HTS Tariff</a>
      <a class="btn" href="/v1/eu-ted-tenders?countries=DEU,FRA&limit=5" target="_blank">EU TED v3 Tenders</a>
      <a class="btn" href="/v1/eu-kyb-registry?country=FR&q=mistral" target="_blank">France INSEE KYB</a>
      <a class="btn" href="/v1/eu-kyb-registry?vat_country=IE&vat_number=6388047V" target="_blank">EU VIES VAT Check</a>
      <a class="btn" href="/v1/france-bodacc-events?limit=5" target="_blank">France BODACC Insolvencies</a>
      <a class="btn" href="/v1/spain-boe-gazette?limit=5" target="_blank">Spain BOE Gazette</a>
      <a class="btn" href="/v1/china-modelscope-radar?limit=5" target="_blank">China ModelScope AI Radar</a>
      <a class="btn" href="/v1/eu-ctis-trials?keyword=oncology&limit=5" target="_blank">EU CTIS Clinical Trials</a>
      <a class="btn" href="/v1/global-recalls?source=ALL&limit=6" target="_blank">Global GTIN Product Recalls</a>
      <a class="btn ok" href="/.well-known/ucp" target="_blank">/.well-known/ucp</a>
      <a class="btn ok" href="/.well-known/agent-card.json" target="_blank">/.well-known/agent-card.json (A2A)</a>
      <a class="btn ok" href="/.well-known/mcp.json" target="_blank">/.well-known/mcp.json</a>
      <a class="btn ok" href="/openapi.json" target="_blank">OpenAPI 3.1 Spec</a>
      <a class="btn" href="/widget.js" target="_blank">Embed /widget.js</a>
      <a class="btn" href="https://app.eurocompliancestudio.com/app" target="_blank" rel="noopener">Shopify GEO &amp; Recall Shield</a>
    </div>
  </section>

  <section class="box" style="margin-top:16px">
    <div class="row" style="justify-content:space-between;margin:0 0 10px">
      <strong style="color:#38bdf8;font-size:13px">🚀 2026 Specialized Statutory &amp; Agentic Commerce Tools (40+ Live Free Edge Utilities)</strong>
      <input id="hubFilter" placeholder="Filter tools (e.g. CBAM, EUDR, UCP, GPSR, HTS, GoBD)..." oninput="filterHubTools(this.value)" style="max-width:300px;padding:6px 10px;font-size:12px" />
    </div>
    <div id="hubGrid" class="row" style="margin:0;gap:6px">
      <a class="btn pri" href="/ucp-leaderboard" data-k="ucp leaderboard benchmark top brands">🏆 Google UCP Leaderboard</a>
      <a class="btn pri" href="/compare/allbirds-vs-amazon" data-k="compare battle allbirds amazon ucp">⚔️ Brand vs Brand Battle</a>
      <a class="btn" href="/eudr-deforestation-check" data-k="eudr sentinel-2 satellite deforestation traces dds">🛰️ EUDR Sentinel-2 Pre-Screen</a>
      <a class="btn" href="/eudr-csv-kml-converter" data-k="eudr csv kml geojson traces converter">🗺️ EUDR CSV/KML Converter</a>
      <a class="btn" href="/eu-cbam-xml-builder" data-k="cbam carbon border xml steel aluminum cement">🏭 EU CBAM XML Builder</a>
      <a class="btn" href="/eu-dpp-passport-generator" data-k="dpp espr digital product passport gs1 gtin qr">🔋 EU DPP Passport &amp; GS1 QR</a>
      <a class="btn" href="/xrechnung-generator" data-k="xrechnung generator kleinunternehmer ubl xml de">🧾 XRechnung Generator (DE)</a>
      <a class="btn" href="/factur-x-generateur" data-k="factur-x generateur auto entrepreneur cii xml fr">🇫🇷 Factur-X Générateur (FR)</a>
      <a class="btn" href="/zugferd-pdf-extractor" data-k="zugferd factur-x pdf extractor xml datev">📄 ZUGFeRD PDF Extractor</a>
      <a class="btn" href="/gobd-archive-hasher" data-k="gobd sha-256 archiv hasher verfahrensdokumentation">🔐 GoBD SHA-256 Hasher</a>
      <a class="btn" href="/bfsg-statement-generator" data-k="bfsg eaa accessibility statement barrierefreiheit">♿ BFSG/EAA Statement Gen</a>
      <a class="btn" href="/eu-gpsr-safety-generator" data-k="gpsr shopify liquid safety responsible person eu">🛡️ EU GPSR Safety Block</a>
      <a class="btn" href="/eu-epr-lucid-calculator" data-k="epr lucid verpackg triman citeo packaging">📦 EU EPR / LUCID Calc</a>
      <a class="btn" href="/cpsc-cpc-generator" data-k="cpsc cpc children product certificate tracking label us">🧸 US CPSC CPC Generator</a>
      <a class="btn" href="/us-import-duty-calculator" data-k="hts usitc hmrc tariff duty section 301 321">🛃 US/UK HTS Duty Calc</a>
      <a class="btn" href="/shopify-hts-csv-sanitizer" data-k="shopify csv hts zero strip sanitizer bulk">🧹 Shopify HTS CSV Fixer</a>
      <a class="btn" href="/woocommerce-ucp-generator" data-k="woocommerce wordpress plugin ucp agents.md">🔌 WooCommerce UCP Plugin</a>
      <a class="btn" href="/ai-crawler-analytics-kit" data-k="ga4 ai crawler analytics chatgpt perplexity claude">📊 AI Crawler GA4 Kit</a>
    </div>
  </section>

  ${renderPseoFooterContent(pseo, origin, reqPath)}

  <section class="probar">
    <div>
      <strong>Pro License Key (Polar.sh)</strong> <span id="proBadge" style="color:#34d399;font-weight:800"></span>
      <div style="font-size:12px;color:var(--mut)">Unlocks Chrome GEO Auditor Pro + multi-file batch DATEV exports &amp; authenticated API key access.</div>
    </div>
    <div class="row" style="margin:0">
      <input id="polarKey" type="text" placeholder="UTGEO-XXXX-XXXX..." />
      <button onclick="activatePolar()">Verify Key</button>
      <a class="btn pri" href="${POLAR_CHECKOUT_URL}" target="_blank" rel="noopener">${c.proBtn}</a>
    </div>
  </section>

  <footer>
    <div>Ultrathink Labs · <a href="/ucp-leaderboard">Top 30 UCP Leaderboard</a> · <a href="/compare">Brand vs Brand Battle</a> · <a href="/eudr-csv-kml-converter">EUDR CSV/KML</a> · <a href="/zugferd-pdf-extractor">ZUGFeRD PDF Extractor</a> · <a href="/bfsg-statement-generator">BFSG Statement</a> · <a href="/eu-gpsr-safety-generator">EU GPSR Block</a> · <a href="/woocommerce-ucp-generator">Woo UCP Pack</a> · <a href="/us-import-duty-calculator">US Duty Calc</a> · <a href="/shopify-hts-csv-sanitizer">Shopify HTS CSV</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/llms.txt">/llms.txt</a> · <a href="/.well-known/ucp">UCP</a> · <a href="/.well-known/agent-card.json">A2A</a> · <a href="/.well-known/mcp.json">MCP</a> · <a href="/openapi.json">OpenAPI</a></div>
    <div>Note: Automated pre-flight diagnostics &amp; deterministic XML/GeoJSON/UCP tools; not legal advice.</div>
  </footer>
</div>

<script>
let lastDatev='', lastGeo=null, lastAudit=null, lastUcp=null;
function esc(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function dlBlob(content,mime,filename){
  const u=URL.createObjectURL(new Blob([content],{type:mime}));
  const a=document.createElement('a');a.href=u;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(u),1000);
}
function filterHubTools(q){
  const term=(q||'').trim().toLowerCase();
  document.querySelectorAll('#hubGrid a').forEach(a=>{
    const hay=(a.textContent+' '+(a.dataset.k||'')).toLowerCase();
    a.style.display=!term||hay.includes(term)?'':'none';
  });
}
function showTab(n,btn){
  document.querySelectorAll('.panel').forEach((p,i)=>p.classList.toggle('active',i===n-1));
  document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
}
function loadSampleXml(){
  document.getElementById('xmlIn').value=\`<?xml version="1.0" encoding="UTF-8"?>
<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
  <cbc:ID>RE-2026-1048</cbc:ID>
  <cbc:IssueDate>2026-12-01</cbc:IssueDate>
  <cbc:DueDate>2026-12-31</cbc:DueDate>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cbc:BuyerReference>991-12345-67</cbc:BuyerReference>
  <cac:AccountingSupplierParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>Nordic Precision GmbH</cbc:RegistrationName></cac:PartyLegalEntity><cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme><cbc:CompanyID>DE298451203</cbc:CompanyID></cac:PartyTaxScheme></cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>AlpenTech Industrie AG</cbc:RegistrationName></cac:PartyLegalEntity><cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress></cac:Party></cac:AccountingCustomerParty>
  <cac:PaymentMeans><cac:PayeeFinancialAccount><cbc:ID>DE89370400440532013000</cbc:ID><cac:FinancialInstitutionBranch><cbc:ID>COBADEFFXXX</cbc:ID></cac:FinancialInstitutionBranch></cac:PayeeFinancialAccount></cac:PaymentMeans>
  <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">380.00</cbc:TaxAmount></cac:TaxTotal>
  <cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount currencyID="EUR">2000.00</cbc:TaxExclusiveAmount><cbc:PayableAmount currencyID="EUR">2380.00</cbc:PayableAmount></cac:LegalMonetaryTotal>
</ubl:Invoice>\`;
}
function loadBrokenGeo(){
  document.getElementById('geoIn').value=JSON.stringify({
    type:"FeatureCollection",
    features:[{
      type:"Feature",
      properties:{ProducerName:"Finca Santa Lucia (Coffee Lot 12)"},
      geometry:{
        type:"Polygon",
        coordinates:[
          [[-75.5612,6.2412],[-75.5612,6.2485],[-75.5521,6.2485],[-75.5521,6.2412]],
          [[-75.558,6.243],[-75.556,6.243],[-75.556,6.245],[-75.558,6.245],[-75.558,6.243]]
        ]
      }
    }]
  },null,2);
}
document.getElementById('xmlFile').addEventListener('change',async e=>{const f=e.target.files[0];if(f)document.getElementById('xmlIn').value=await f.text();});
document.getElementById('geoFile').addEventListener('change',async e=>{const f=e.target.files[0];if(f)document.getElementById('geoIn').value=await f.text();});
async function runEinvoice(){
  const xml=document.getElementById('xmlIn').value.trim();
  if(!xml){loadSampleXml();}
  const r=await fetch('/v1/compliance-validate?mode=einvoice',{method:'POST',headers:{'content-type':'text/plain'},body:document.getElementById('xmlIn').value});
  const d=(await r.json()).data?.[0];
  if(!d){document.getElementById('einvoiceOut').textContent='Validation failed.';return;}
  lastDatev=d.datev_extf_csv||'';
  const inv=d.invoice||{};
  const grossDisp=typeof inv.gross_total==='number'?inv.gross_total.toFixed(2):'0.00';
  document.getElementById('einvoiceOut').innerHTML=\`
    <div class="kpi">
      <div class="k"><b class="\${d.valid?'good':'err'}">\${d.valid?'PASS':'FAIL'}</b><span>\${esc(d.profile_detected)}</span></div>
      <div class="k"><b>\${esc(grossDisp)} \${esc(inv.currency||'—')}</b><span>Gross Payable</span></div>
      <div class="k"><b>\${Number(d.error_count)||0} err / \${Number(d.warning_count)||0} warn</b><span>EN 16931 / BR-DE</span></div>
    </div>
    <div><b>Invoice:</b> \${esc(inv.invoice_number||'—')} · <b>Date:</b> \${esc(inv.issue_date||'—')} · <b>Leitweg-ID:</b> \${esc(inv.buyer_reference||'—')}</div>
    <div><b>Seller:</b> \${esc(inv.seller_name||'—')} (\${esc(inv.seller_vat||'—')}) → <b>Buyer:</b> \${esc(inv.buyer_name||'—')}</div>
    <div><b>Net:</b> \${esc(inv.net_total)} + <b>Tax:</b> \${esc(inv.tax_total)} = <b>\${esc(inv.gross_total)} \${esc(inv.currency)}</b> · <b>IBAN:</b> \${esc(inv.iban||'—')}</div>
    \${(d.errors||[]).length?'<ul class="err">'+d.errors.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p class="good">✓ Zero EN 16931 / XRechnung errors.</p>'}
    \${(d.warnings||[]).length?'<ul class="warn">'+d.warnings.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}
    \${d.epc_girocode_payload?'<pre style="font-size:11px;overflow:auto;color:#7dd3fc">EPC SEPA GiroCode:\\n'+esc(d.epc_girocode_payload)+'</pre>':''}\`;
}
function downloadDatev(){
  if(!lastDatev)return alert('Validate an invoice first.');
  dlBlob(lastDatev,'text/csv','EXTF_Buchungsstapel.csv');
}
function genQuickUbl(){loadSampleXml();dlBlob(document.getElementById('xmlIn').value,'application/xml','XRechnung_3.0.2_Sample.xml');}
async function runEudr(){
  if(!document.getElementById('geoIn').value.trim())loadBrokenGeo();
  const r=await fetch('/v1/compliance-validate?mode=eudr',{method:'POST',headers:{'content-type':'application/json'},body:document.getElementById('geoIn').value});
  const d=(await r.json()).data?.[0];
  if(!d){document.getElementById('eudrOut').textContent='Invalid GeoJSON.';return;}
  lastGeo=d.repaired_geojson;
  drawPolygon(lastGeo);
  const diag=d.diagnostics||[];
  document.getElementById('eudrOut').innerHTML=\`
    <div class="kpi">
      <div class="k"><b class="\${d.valid_original?'good':'warn'}">\${d.valid_original?'CLEAN':(Number(d.total_errors_found)||0)+' FIXED'}</b><span>TRACES Status</span></div>
      <div class="k"><b>\${esc(d.total_area_ha)} ha</b><span>Geodesic Area</span></div>
      <div class="k"><b>\${Number(d.feature_count)||0}</b><span>Plots Checked</span></div>
    </div>\`+diag.map(f=>\`<div><b>\${esc(f.plot_name)}</b> (\${esc(f.geometry_type)}, \${esc(f.computed_area_ha)} ha)</div>\`+((f.errors||[]).length?'<ul class="err">'+f.errors.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>':'<p class="good">✓ TRACES Compliant</p>')+((f.warnings||[]).length?'<ul class="warn">'+f.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul>':'')+((f.auto_fixes_applied||[]).length?'<ul class="good">'+f.auto_fixes_applied.map(x=>'<li>Auto-Fix: '+esc(x)+'</li>').join('')+'</ul>':'')).join('');
}
function drawPolygon(fc){
  const svg=document.getElementById('geoSvg');
  const g=fc?.features?.[0]?.geometry;
  if(g?.type==='Point'&&Array.isArray(g.coordinates)){
    svg.innerHTML='<circle cx="200" cy="100" r="7" fill="#10b981" stroke="#34d399" stroke-width="2" /><text x="12" y="18" fill="#7dd3fc" font-size="11">WGS84 Point Plot (&lt;4 ha): '+esc(g.coordinates.join(', '))+'</text>';
    return;
  }
  const ring=g?.type==='MultiPolygon'?g?.coordinates?.[0]?.[0]:g?.coordinates?.[0];
  if(!Array.isArray(ring)||ring.length<3){svg.innerHTML='<text x="20" y="100" fill="#94a3b8">No polygon vertices</text>';return;}
  const xs=ring.map(p=>Number(p[0])),ys=ring.map(p=>Number(p[1]));
  if(xs.some(n=>!Number.isFinite(n))||ys.some(n=>!Number.isFinite(n))){svg.innerHTML='<text x="20" y="100" fill="#fca5a5">Invalid coordinates</text>';return;}
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const dx=Math.max(1e-6,maxX-minX),dy=Math.max(1e-6,maxY-minY);
  const pts=ring.map(p=>\`\${(40+((p[0]-minX)/dx)*320).toFixed(1)},\${(175-((p[1]-minY)/dy)*150).toFixed(1)}\`).join(' ');
  svg.innerHTML=\`<polygon points="\${pts}" fill="rgba(16,185,129,0.22)" stroke="#10b981" stroke-width="2.5" /><text x="12" y="18" fill="#7dd3fc" font-size="11">Repaired TRACES WGS84 Exterior Ring (CCW, Closed, 0 Holes)</text>\`;
}
function downloadRepairedGeo(){
  if(!lastGeo)return alert('Validate & repair a GeoJSON first.');
  dlBlob(JSON.stringify(lastGeo,null,2),'application/geo+json','TRACES_EUDR_Repaired.geojson');
}
async function runSiteAudit(){
  const u=document.getElementById('siteUrl').value.trim();
  if(!u)return;
  document.getElementById('siteOut').textContent='Scanning live across BFSG, DSGVO, DMARC/SPF & GEO...';
  const r=await fetch('/v1/eu-site-compliance?url='+encodeURIComponent(u));
  const d=(await r.json()).data?.[0];
  lastAudit=d;
  if(!d){document.getElementById('siteOut').textContent='Scan failed.';return;}
  const score=Number(d.compliance_score)||0;
  const gFonts=Boolean(d.dsgvo_privacy?.remote_google_fonts_detected);
  const hasDmarc=Boolean(d.email_auth?.has_dmarc);
  document.getElementById('siteOut').innerHTML=\`
    <div class="kpi">
      <div class="k"><b class="\${score>=85?'good':score>=60?'warn':'err'}">\${score}/100</b><span>Compliance Score</span></div>
      <div class="k"><b class="\${gFonts?'err':'good'}">\${gFonts?'LEAK':'CLEAN'}</b><span>Google Fonts DSGVO</span></div>
      <div class="k"><b class="\${hasDmarc?'good':'warn'}">\${hasDmarc?'DMARC OK':'NO DMARC'}</b><span>DNS Email Auth</span></div>
    </div>
    <div style="font-size:12px"><b>Impressum:</b> \${esc(d.dsgvo_privacy?.has_impressum)} · <b>Accessibility Stmt:</b> \${esc(d.bfsg_accessibility?.has_accessibility_statement)} · <b>llms.txt:</b> \${esc(d.ai_search_geo?.has_llms_txt)} · <b>SPF:</b> \${esc(d.email_auth?.has_spf)}</div>
    \${(d.findings||[]).length?'<ul class="warn">'+d.findings.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>':'<p class="good">✓ Zero automated compliance risks detected!</p>'}\`;
}
function copyAuditMd(){
  if(!lastAudit)return alert('Run a scan first.');
  navigator.clipboard.writeText('# EU Compliance Audit: '+lastAudit.url+'\\n- Score: **'+lastAudit.compliance_score+'/100**\\n'+(lastAudit.findings||[]).map(f=>'- '+f).join('\\n'));
}
async function runUcpAudit(){
  const u=document.getElementById('ucpUrl').value.trim();
  if(!u)return;
  document.getElementById('ucpOut').textContent='Auditing /.well-known/ucp, /llms.txt & AI crawler rules...';
  const r=await fetch('/v1/ucp-audit?url='+encodeURIComponent(u));
  const d=(await r.json()).data?.[0];
  lastUcp=d;
  if(!d){document.getElementById('ucpOut').textContent='UCP audit failed.';return;}
  const sc=Number(d.agentic_commerce_score)||0;
  document.getElementById('ucpOut').innerHTML=\`
    <div class="kpi">
      <div class="k"><b class="\${sc>=80?'good':sc>=50?'warn':'err'}">\${sc}/100</b><span>Agentic Commerce Score</span></div>
      <div class="k"><b class="\${d.ucp_valid?'good':'warn'}">\${d.ucp_valid?'VALID':(d.has_ucp_manifest?'INVALID':'MISSING')}</b><span>/.well-known/ucp</span></div>
      <div class="k"><b class="\${d.has_llms_txt?'good':'warn'}">\${d.has_llms_txt?'FOUND':'MISSING'}</b><span>/llms.txt</span></div>
    </div>
    <div style="font-size:12px"><b>UCP Version:</b> \${esc(d.ucp_version||'—')} · <b>Transports:</b> \${esc((d.ucp_transports||[]).join(', ')||'—')} · <b>Blocked AI Bots:</b> \${esc((d.blocked_ai_bots||[]).join(', ')||'None')}</div>
    \${(d.issues||[]).length?'<ul class="warn">'+d.issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p class="good">✓ Full Google UCP + AI Search GEO readiness verified!</p>'}
    <div style="margin-top:8px"><strong style="font-size:12px;color:#34d399">Shareable Scorecard Link:</strong> <a href="/audit/\${encodeURIComponent(d.domain||'')}" target="_blank" style="color:#38bdf8">\${esc(location.origin)}/audit/\${esc(d.domain||'')}</a></div>
    <div style="margin-top:8px"><strong style="font-size:12px;color:#34d399">Embeddable Badge Markdown:</strong><input type="text" readonly value="\${esc(d.embed_badge_markdown||'')}" onclick="this.select()" style="margin-top:4px;font-size:11px" /></div>
    <pre style="font-size:11px;overflow:auto;max-height:180px;color:#7dd3fc;margin-top:8px">\${esc(JSON.stringify(d.generated_ucp_manifest||{},null,2))}</pre>\`;
}
function downloadUcpJson(){
  if(!lastUcp?.generated_ucp_manifest)return alert('Run a UCP audit first.');
  dlBlob(JSON.stringify(lastUcp.generated_ucp_manifest,null,2),'application/json','ucp');
}
async function runBatch(mode){
  const inp=document.getElementById(mode==='einvoice'?'xmlBatch':'geoBatch');
  const outEl=document.getElementById(mode==='einvoice'?'einvoiceOut':'eudrOut');
  const files=[...(inp.files||[])].slice(0,25);
  if(!files.length){outEl.textContent='Select 1-25 files first.';return;}
  const key=(document.getElementById('polarKey').value||localStorage.getItem('ut_pro_key')||'').trim();
  const items=await Promise.all(files.map(f=>f.text()));
  const r=await fetch('/v1/compliance-batch',{method:'POST',headers:{'content-type':'application/json','x-polar-license-key':key},body:JSON.stringify({mode,items})});
  const j=await r.json();
  if(r.status===402){outEl.innerHTML='<p class="warn">'+esc(j.error)+' <a href="'+esc(j.checkout_url)+'" target="_blank" rel="noopener" style="color:#38bdf8">Unlock Pro ($9/mo)</a></p>';return;}
  if(!r.ok){outEl.textContent=j.error||'Batch failed';return;}
  if(mode==='einvoice'){
    lastDatev=j.combined_datev_extf_csv||'';
    outEl.innerHTML='<p class="good">✓ Pro Batch Complete: '+Number(j.valid_count)+'/'+Number(j.count)+' valid. Combined DATEV CSV ready — click Download DATEV EXTF CSV.</p>';
  }else{
    lastGeo=j.merged_geojson;drawPolygon(lastGeo);
    outEl.innerHTML='<p class="good">✓ Pro Batch Merged: '+Number(j.count)+' files ('+esc(j.total_area_ha)+' ha). Click Download TRACES-Ready .geojson.</p>';
  }
}
async function activatePolar(){
  const key=document.getElementById('polarKey').value.trim();
  if(!key)return;
  const r=await fetch('https://api.polar.sh/v1/customer-portal/license-keys/validate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key,organization_id:'${POLAR_ORG_ID}'})});
  let valid=false;
  try{const j=await r.json();valid=Boolean(r.ok&&String(j?.status||'').toLowerCase()==='granted');}catch{}
  document.getElementById('proBadge').textContent=valid?' · PRO ACTIVE ✓':' · Invalid key';
  if(valid){localStorage.setItem('ut_pro','1');localStorage.setItem('ut_pro_key',key);}else{localStorage.removeItem('ut_pro');localStorage.removeItem('ut_pro_key');}
}
if(localStorage.getItem('ut_pro')==='1')document.getElementById('proBadge').textContent=' · PRO ACTIVE ✓';
</script>
</body>
</html>`;
}

/** Generate AI-search-friendly /llms.txt for EuroCompliance Studio & Ultrathink Edge Gateway. */
export function renderLlmsTxt(origin) {
  return `# Ultrathink Labs — EuroCompliance Studio & Global Edge Data API

> Free stateless zero-storage EU statutory compliance toolkit (XRechnung 3.0.2 / Factur-X EN 16931 validator & DATEV EXTF CSV exporter, EUDR TRACES GeoJSON auto-repairer, BFSG/DSGVO/DMARC scanner), Google Universal Commerce Protocol (UCP /.well-known/ucp) & Google A2A validator, and 24 Remote MCP tools. Supports Markdown for Agents via \`Accept: text/markdown\` or \`?format=md\`.

## Interactive Web Tools (Zero Upload · EN / DE / FR / ES)
- [EuroCompliance Studio Home](${origin}/)
- [2026 Google UCP & /llms.txt Top 30 Brands Leaderboard](${origin}/ucp-leaderboard)
- [Head-to-Head Brand vs Brand UCP Battle (Allbirds vs Amazon)](${origin}/compare/allbirds-vs-amazon)
- [Compare Any Two Domains Live](${origin}/compare)
- [Live Shareable Domain Audit Scorecard](${origin}/audit/allbirds.com)
- [Atom 1.0 Updates Feed](${origin}/feed.xml)
- [Google UCP (/.well-known/ucp) Validator & Generator](${origin}/ucp-validator)
- [Free /llms.txt & AI Bot Checker](${origin}/llms-txt-generator)
- [XRechnung 3.0.2 & ZUGFeRD Viewer (DE)](${origin}/xrechnung-viewer)
- [Factur-X Validateur EN 16931 (FR)](${origin}/factur-x-validateur)
- [EUDR TRACES-NT GeoJSON Auto-Repairer](${origin}/eudr-geojson-validator)
- [EUDR CSV & Google Earth KML to TRACES-NT GeoJSON Converter](${origin}/eudr-csv-kml-converter)
- [BFSG & DSGVO Website Scanner (DE)](${origin}/bfsg-accessibility-check)
- [EU EAA & German BFSG Accessibility Statement Generator (DE/EN/FR/ES)](${origin}/bfsg-statement-generator)
- [US & UK 10-Digit HTS Validator & Section 301 Import Duty Calculator](${origin}/us-import-duty-calculator)
- [ZUGFeRD / Factur-X Hybrid PDF Embedded-XML Extractor & Printable Viewer](${origin}/zugferd-pdf-extractor)
- [WooCommerce & Custom Store Google UCP (/.well-known/ucp) Starter Pack](${origin}/woocommerce-ucp-generator)
- [EU GPSR Storefront Safety Block & Shopify Liquid Generator](${origin}/eu-gpsr-safety-generator)
- [Shopify Bulk CSV 10-Digit HTS Sanitizer & Zero-Strip Fixer](${origin}/shopify-hts-csv-sanitizer)
- [EU GPSR & US CPSC Product Recall GTIN Checker](${origin}/gpsr-recall-checker)
- [24 Remote MCP Tools Directory](${origin}/mcp-tools-directory)

## Machine-Readable APIs, UCP, A2A & MCP
- [Complete AI Reference (/llms-full.txt)](${origin}/llms-full.txt)
- [Google UCP Business Profile](${origin}/.well-known/ucp)
- [Google A2A Protocol Agent Card](${origin}/.well-known/agent-card.json)
- [MCP Discovery Manifest](${origin}/.well-known/mcp.json)
- [OpenAPI 3.1 Specification](${origin}/openapi.json)
- [Embeddable Blog/Agency Checker Widget](/widget.js): \`<script src="${origin}/widget.js" async></script>\`
- Free GitHub Action CI/CD Gate: \`uses: ijgc1020/ultrathink-api-gateway@main\`
- Streamable JSON-RPC 2.0 Remote MCP: \`POST ${origin}/mcp\`
- Shopify App (GEO & Recall Shield): https://app.eurocompliancestudio.com/app
- RapidAPI Hub: ${RAPIDAPI_URL}
- Apify Store: ${APIFY_URL}
- Pro License Checkout (Polar.sh): ${POLAR_CHECKOUT_URL}
`;
}
