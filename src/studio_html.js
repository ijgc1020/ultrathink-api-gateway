import { actorGuide } from './actor_directory.js';
import { SEC_EXPORT_URL } from './x402_pages.js';
import { DESK_PLAYGROUND_CSS, DESK_PLAYGROUND_JS, directoryPanels, LOOKUP_CLIENT, renderDeskPlaygroundHtml } from './directory.js';
import { ATLAS } from './atlas.js';
import { labels, documentPanel } from './workbench.js';
import { DESK_CLIENT } from './desk_client.js';
import { STUDIO_CONTROLS } from './studio_controls.js';
import { buildFaqJsonLdObj, PSEO_PAGES, renderPseoFooterContent, secDiscoveryGuide } from './pseo_catalog.js';
import { APIFY_URL, CLIENT_UTIL_JS, IC, POLAR_PRO_CHECKOUT_URL, RAPIDAPI_PRICING_URL, renderPage } from './ssr_kit.js';
import { STUDIO_CSS } from './studio_style.js';
import { GAP_TOOLS, HUB_GRID_HTML } from './tool_catalog.js';
import { escHtml } from './utils.js';

const I18N = {
  en: { lang:'en', title:'Ultrathink Agent Decision Desk & EuroCompliance Studio — 41 MCP Tools, SEC, Polymarket, Solana & EU Compliance', desc:'41-tool remote Streamable HTTP MCP server & zero-storage EU compliance studio: SEC EDGAR insider clusters, Polymarket CLOB depth, Solana/Base token safety, safe web extraction, XRechnung, EUDR, CBAM, GPSR & UCP.' },
  de: { lang:'de', title:'EuroCompliance Studio & Ultrathink Decision Desk — E-Rechnung, EUDR & 41 MCP-Tools', desc:'Werkzeuge zur E-Rechnungspflicht für XRechnung und ZUGFeRD (Prüf-CSV für DATEV) plus 41 MCP-Tools für SEC, Polymarket und EU-Compliance.' },
  fr: { lang:'fr', title:'EuroCompliance Studio & Ultrathink Decision Desk — Factur-X, RDUE, RGPD & 41 outils MCP', desc:'Vérifiez les montants de vos factures UBL et CII, parcelles RDUE, sites web RGPD et 41 outils MCP SEC, Polymarket et conformité UE.' },
  es: { lang:'es', title:'EuroCompliance Studio & Ultrathink Decision Desk — Factura Electrónica, EUDR TRACES y 41 herramientas MCP', desc:'Revisa importes de facturas UBL y CII, parcelas GeoJSON EUDR TRACES, sitios de comercio electrónico y 41 herramientas MCP.' },
};
const API_LINKS = [
  ['pri', '/benchmarks', 'Free SEC trial and unsigned quotes'],
  ['pri', '/v1/ucp-audit?url=https://eurocompliancestudio.com', 'Google UCP Audit API'],
  ['pri', '/v1/ucp-compare?a=allbirds.com&amp;b=amazon.com', 'UCP Brand vs Brand API'],
  ['pri', '/v1/taiwan-monthly-revenue?symbols=2330,2317,2454,2382,6669', 'Taiwan Semi Monthly Rev (TSMC)'],
  ['', '/v1/tariff-hts-lookup?keyword=laptop&amp;country=US', 'USITC 10-Digit HTS Tariff'],
  ['', '/v1/eu-ted-tenders?countries=DEU,FRA&amp;limit=5', 'EU TED v3 Tenders'],
  ['', '/v1/eu-kyb-registry?country=FR&amp;q=mistral', 'French company search'],
  ['', '/v1/eu-kyb-registry?vat_country=IE&amp;vat_number=6388047V', 'EU VIES VAT Check'],
  ['', '/v1/france-bodacc-events?limit=5', 'France BODACC Insolvencies'],
  ['', '/v1/spain-boe-gazette?limit=5', 'Spain BOE Gazette'],
  ['', '/v1/china-modelscope-radar?limit=5', 'China ModelScope AI Radar'],
  ['', '/v1/eu-ctis-trials?keyword=oncology&amp;limit=5', 'EU CTIS Clinical Trials'],
  ['', '/v1/global-recalls?source=ALL&amp;limit=6', 'Global GTIN Product Recalls'],
  ['ok', '/.well-known/ucp', '/.well-known/ucp'],
  ['ok', '/.well-known/agent-card.json', '/.well-known/agent-card.json (A2A)'],
  ['ok', '/.well-known/mcp.json', '/.well-known/mcp.json'],
  ['ok', '/openapi.json', 'OpenAPI 3.1 Spec'],
  ['', '/widget.js', 'Embed /widget.js'],
  ['', 'https://app.eurocompliancestudio.com/', 'Shopify GEO &amp; Recall Shield'],
];
const API_LINKS_HTML = API_LINKS.map(([cls, href, txt]) => `<a class="btn ${cls}" href="${href}" target="_blank" rel="${href.startsWith('/v1/') ? 'noopener nofollow' : 'noopener'}">${txt}</a>`).join('');

const STUDIO_CLIENT_JS = `${CLIENT_UTIL_JS}
let lastAudit=null,lastUcp=null;
const $=id=>document.getElementById(id);
const sampleXml=\`<?xml version="1.0" encoding="UTF-8"?>
<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
  <cbc:ID>RE-2026-1048</cbc:ID><cbc:IssueDate>2026-12-01</cbc:IssueDate><cbc:DueDate>2026-12-31</cbc:DueDate><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode><cbc:BuyerReference>991-12345-67</cbc:BuyerReference>
  <cac:AccountingSupplierParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>Nordic Precision GmbH</cbc:RegistrationName></cac:PartyLegalEntity><cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme><cbc:CompanyID>DE298451203</cbc:CompanyID></cac:PartyTaxScheme></cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>AlpenTech Industrie AG</cbc:RegistrationName></cac:PartyLegalEntity><cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress></cac:Party></cac:AccountingCustomerParty>
  <cac:PaymentMeans><cac:PayeeFinancialAccount><cbc:ID>DE89370400440532013000</cbc:ID><cac:FinancialInstitutionBranch><cbc:ID>COBADEFFXXX</cbc:ID></cac:FinancialInstitutionBranch></cac:PayeeFinancialAccount></cac:PaymentMeans>
  <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">380.00</cbc:TaxAmount></cac:TaxTotal>
  <cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount currencyID="EUR">2000.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="EUR">2380.00</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="EUR">2380.00</cbc:PayableAmount></cac:LegalMonetaryTotal>
</ubl:Invoice>\`;
const sampleGeo=JSON.stringify({type:"FeatureCollection",features:[{type:"Feature",properties:{ProducerName:"Finca Santa Lucia (Coffee Lot 12)"},geometry:{type:"Polygon",coordinates:[[[-75.5612,6.2412],[-75.5612,6.2485],[-75.5521,6.2485],[-75.5521,6.2412]],[[-75.558,6.243],[-75.556,6.243],[-75.556,6.245],[-75.558,6.245],[-75.558,6.243]]]}}]},null,2);
${DESK_CLIENT}
function auditScoreReady(record,value){
  return !record.partial && !record.unavailable?.length && Number.isInteger(value) && value>=0 && value<=100;
}
async function runSiteAudit(signal) {
  const u=$('siteUrl').value.trim();
  if(!u)return;
  $('siteOut').innerHTML=utSkel(3);
  const r=await getResult('/v1/eu-site-compliance?url='+encodeURIComponent(u),{},signal);
  if(signal.aborted)return;
  const d=r.data?.[0];
  if(!d || d.error || d.blocked_ssrf)throw new Error(d?.error || 'Site unavailable.');
  const sc=d.compliance_score, gf=d.dsgvo_privacy?.remote_google_fonts_detected, dm=d.email_auth?.has_dmarc;
  const ready=!r.partial && auditScoreReady(d,sc);
  lastAudit=ready ? d : null;
  const label=(key,flag)=>d.unavailable?.includes(key) || flag==null ? 'Unknown' : flag ? 'Yes' : 'No';
  const findings=(d.findings||[]).map(f=>'<li>'+esc(f)+'</li>').join('');
  $('siteOut').innerHTML=\`<div class="kpi">
    <div class="k"><b class="\${!ready?'warn':sc>=85?'good':sc>=60?'warn':'err'}">\${ready?sc+'/100':'Incomplete'}</b><span>\${ready?'Compliance score':'Retry to get a score'}</span></div>
    <div class="k"><b class="\${gf==null?'warn':gf?'err':'good'}">\${gf==null?'Unknown':gf?'Detected':'Not detected'}</b><span>Remote Google Fonts</span></div>
    <div class="k"><b class="\${dm?'good':'warn'}">\${dm==null?'Unknown':dm?'Record found':'No record'}</b><span>DMARC</span></div>
  </div>
  <div class="mut" style="margin-top:6px"><b>Impressum</b> \${label('imprint',d.dsgvo_privacy?.has_impressum)} · <b>Privacy</b> \${label('privacy',d.dsgvo_privacy?.has_privacy_policy)} · <b>Accessibility statement</b> \${label('accessibility',d.bfsg_accessibility?.has_accessibility_statement)} · <b>llms.txt</b> \${label('llms.txt',d.ai_search_geo?.has_llms_txt)} · <b>SPF</b> \${label('SPF',d.email_auth?.has_spf)}</div>
  \${findings?'<ul class="warn">'+findings+'</ul>':ready?'<p class="good">No issues found in these checks.</p>':''}\`;

}
function copyAuditMd(){if(!lastAudit){utToast('Complete a compliance scan before copying the report','bad');return;}copyTxt('# EU Compliance Audit: '+lastAudit.url+'\\n- Score: **'+lastAudit.compliance_score+'/100**\\n'+(lastAudit.findings||[]).map(f=>'- '+f).join('\\n'),'Copied Markdown audit report');}
async function runUcpAudit(signal) {
  const u=$('ucpUrl').value.trim();
  if(!u)return;
  $('ucpOut').innerHTML=utSkel(3);
  const r=await getResult('/v1/ucp-audit?url='+encodeURIComponent(u),{},signal);
  if(signal.aborted)return;
  const d=r.data?.[0];
  if(!d || d.error || d.blocked_ssrf) throw new Error(d?.error || 'Site unavailable.');
  const sc=d.agentic_commerce_score;
  if(r.partial || !auditScoreReady(d,sc) || !Array.isArray(d.blocked_ai_bots) ||
      [d.has_ucp_manifest,d.ucp_valid,d.has_llms_txt,d.has_a2a_agent_card,d.supports_markdown_for_agents].some(v=>typeof v!=='boolean')) {
    const status=(key,detected)=>d.unavailable?.includes(key) || detected==null ? 'Unverified' : detected ? 'Found' : 'Not detected';
    const manifest=status('ucp',d.has_ucp_manifest);
    const checks=[
      ['UCP manifest',manifest==='Found' && d.ucp_valid===false ? 'Needs review' : manifest],
      ['llms.txt',status('llms.txt',d.has_llms_txt)],
      ['A2A agent card',status('a2a',d.has_a2a_agent_card)],
      ['Markdown',status('markdown',d.supports_markdown_for_agents)],
      ['Crawler rules',d.unavailable?.includes('robots.txt') || !Array.isArray(d.blocked_ai_bots) ? 'Unverified' : d.blocked_ai_bots.length ? 'Restrictions found' : 'No restrictions detected'],
    ];
    $('ucpOut').innerHTML='<strong>Incomplete check. Retry to get a score.</strong><ul>'+
      checks.map(([key,value])=>'<li>'+key+' · '+value+'</li>').join('')+'</ul>';
    return;
  }
  lastUcp=d;
  $('ucpOut').innerHTML=\`<div class="kpi"><div class="k"><b class="\${sc>=80?'good':sc>=50?'warn':'err'}">\${sc}/100</b><span>Agentic Commerce Score</span></div><div class="k"><b class="\${d.ucp_valid?'good':'warn'}">\${d.ucp_valid?'✓ VALID':(d.has_ucp_manifest?'! INVALID':'✕ MISSING')}</b><span>/.well-known/ucp</span></div><div class="k"><b class="\${d.has_llms_txt?'good':'warn'}">\${d.has_llms_txt?'✓ FOUND':'! MISSING'}</b><span>/llms.txt</span></div></div><div class="mut" style="margin-top:6px"><b>UCP Version:</b> \${esc(d.ucp_version||'—')} · <b>Transports:</b> \${esc((d.ucp_transports||[]).join(', ')||'—')} · <b>Blocked AI Bots:</b> \${esc((d.blocked_ai_bots||[]).join(', ')||'None')}</div>\${(d.issues||[]).length?'<ul class="warn">'+d.issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p class="good" style="margin:8px 0 0;font-weight:700">No issues detected in this check.</p>'}<div style="margin-top:10px"><strong class="mut">Shareable Scorecard:</strong> <a href="/audit/\${encodeURIComponent(d.domain||'')}" target="_blank">\${esc(location.origin)}/audit/\${esc(d.domain||'')}</a></div><div style="margin-top:8px"><strong class="mut">Self-reported badge Markdown</strong><div class="row" style="margin-top:4px"><input id="ucpBadgeMd" type="text" aria-label="Badge Markdown" readonly value="\${esc(d.embed_badge_markdown||'')}" onclick="this.select()" style="flex:1;min-width:0;font-size:11.5px"/><button type="button" class="sm" onclick="copyTxt($('ucpBadgeMd').value,'Copied badge Markdown')">Copy</button></div></div><pre style="font-size:11px;max-height:190px;margin-top:10px">\${esc(JSON.stringify(d.generated_ucp_manifest||{},null,2))}</pre>\`;}
function downloadUcpJson(){if(!lastUcp?.generated_ucp_manifest){utToast('Complete a UCP audit before downloading the manifest','bad');return;}dlBlob(JSON.stringify(lastUcp.generated_ucp_manifest,null,2),'application/json','ucp');}

${STUDIO_CONTROLS}\n${LOOKUP_CLIENT}`;

export function renderStudioHtml(langKey, origin, initialTab = 1, reqPath = '', mcpTools = []) {
  const c = I18N[langKey] || I18N.en;
  const pseo = PSEO_PAGES[reqPath] || null;
  const pageTitle = pseo?.title || c.title;
  const pageDesc = pseo?.desc || c.desc;
  const pageH1 = pseo?.h1 || 'EuroCompliance Studio';
  const ui = labels(c.lang);
  const canonical = reqPath === '/' ? `${origin}/` : reqPath && reqPath !== '/studio' ? `${origin}${reqPath}` : `${origin}/${c.lang}`;
  const isHomeLang = !pseo;
  const trialLabel = {
    en:'Preview SEC filings and download CSV',
    de:'SEC-Meldungen ansehen und CSV herunterladen',
    fr:'Consulter les dépôts SEC et télécharger le CSV',
    es:'Consultar informes de la SEC y descargar CSV',
  }[c.lang];
  const ogSlug = (reqPath || 'home').replace(/^\/+/, '') || 'home';
  const brief = { en: ['Invoices','Maps','Website','Commerce','APIs'], de: ['Rechnung','Karten','Webseite','Handel','APIs'], fr: ['Factur-X','Cartes','Site','Commerce','API'], es: ['Facturas','Mapas','Sitio','Comercio','API'] }[c.lang];
  const tabsMeta = [
    [1, ui.tabs[0], IC.file],
    [2, ui.tabs[1], IC.map],
    [3, ui.tabs[2], IC.shield],
    [4, ui.tabs[3], IC.globe],
    [5, ui.tabs[4], IC.cpu],
  ];

  const heroLangs = `<div class="langs hero-langs no-print" role="navigation" aria-label="Language mobile">${['en', 'de', 'fr', 'es'].map((l) => `<a href="/${l}" hreflang="${l}" class="${c.lang === l ? 'act' : ''}"${c.lang === l ? ' aria-current="page"' : ''}>${l.toUpperCase()}</a>`).join('')}</div>`;
  const heroSub = pseo
    ? pageDesc
    : (c.lang === 'en'
      ? '41-tool Remote MCP Agent Decision Desk (SEC EDGAR insider clusters, Polymarket CLOB edge, Solana/Base token safety, safe web extraction) + zero-storage EuroCompliance Studio (XRechnung, EUDR, CBAM, GPSR, UCP). No signup for free checks.'
      : ui.sub);
  const heroHtml = `<section class="hero-split"><div>${heroLangs}${isHomeLang ? '<div class="kicker"><span class="dot"></span><span>Ultrathink Agent Decision Desk · 41 MCP Tools · EuroCompliance Studio</span></div>' : ''}<h1${pseo ? ' class="topic"' : ''}>${pseo ? escHtml(pageH1) : 'EuroCompliance <em>Studio</em>'}</h1><p class="sub">${escHtml(heroSub)}</p>${isHomeLang ? `<a class="sec-preview" href="${SEC_EXPORT_URL}">${trialLabel} <span aria-hidden="true">→</span></a>` : ''}</div>${ATLAS}</section>`;
  const deskPlayground = isHomeLang ? renderDeskPlaygroundHtml(false) : '';

  const bodyHtml = `${heroHtml}${deskPlayground}<div class="workbench"><div class="tabs no-print" role="tablist" aria-label="Compliance workspaces">${tabsMeta.map(([n, t, ic]) => `<button type="button" id="tab-${n}" class="tab ${initialTab === n ? 'active' : ''}" role="tab" aria-label="${escHtml(t)}" aria-selected="${initialTab === n ? 'true' : 'false'}" aria-controls="p${n}" tabindex="${initialTab === n ? 0 : -1}" onclick="showTab(${n},this)">${ic}<span data-short="${brief[n-1]}">${escHtml(t)}</span></button>`).join('')}</div>
${documentPanel(ui,false,initialTab === 1)}
${documentPanel(ui,true,initialTab === 2)}
<section id="p3" class="panel ${initialTab === 3 ? 'active' : ''}" role="tabpanel" aria-labelledby="tab-3"${initialTab === 3 ? '' : ' hidden'}><h2 style="margin-top:0">EU BFSG (EAA) · DSGVO Google Fonts · § 5 DDG Impressum · DNS DMARC/SPF · /llms.txt</h2><div class="fld" style="max-width:820px;margin-top:10px"><label for="siteUrl">Target public HTTPS website URL</label><div class="row"><input id="siteUrl" type="url" value="https://eurocompliancestudio.com" placeholder="https://your-company.de" style="flex:1;min-width:min(210px,100%)"/><button type="button" class="pri" id="siteRun">${ui.run}</button><button type="button" onclick="copyAuditMd()">${IC.copy}Copy Markdown</button></div></div><div id="siteOut" class="box" aria-live="polite">This checks selected accessibility, privacy and discovery signals. Use a public URL without personal data.</div></section>
<section id="p4" class="panel ${initialTab === 4 ? 'active' : ''}" role="tabpanel" aria-labelledby="tab-4"${initialTab === 4 ? '' : ' hidden'}><h2 style="margin-top:0">Google Universal Commerce Protocol (<code>/.well-known/ucp</code>) · <code>/llms.txt</code> · AI Bots</h2><div class="fld" style="margin-top:10px"><label for="ucpUrl">Storefront or API origin URL</label><div class="row"><input id="ucpUrl" type="url" value="https://eurocompliancestudio.com" placeholder="https://yourstore.com" style="flex:1;min-width:min(210px,100%);max-width:440px"/><button type="button" class="pri" id="ucpRun">${ui.run}</button><button type="button" class="ok" onclick="downloadUcpJson()">${IC.dl}/.well-known/ucp</button><a class="btn" href="/ucp-leaderboard">${IC.trophy}Top-100 Leaderboard</a><a class="btn" href="/compare/allbirds-vs-amazon">${IC.vs}Compare stores</a></div></div><div id="ucpOut" class="box" aria-live="polite">Audit <code>/.well-known/ucp</code>, <code>/llms.txt</code>, Google A2A agent cards, Markdown-for-Agents, and AI crawler rules.</div><details class="lookup"${reqPath === '/llms-txt-generator' ? ' open' : ''}><summary>Create an llms.txt draft</summary><label for="llmsPages">Paths from this site, one per line</label><textarea id="llmsPages" placeholder="/collections&#10;/about"></textarea><button type="button" id="llmsDownload">Download llms.txt</button></details></section>
<section id="p5" class="panel ${initialTab === 5 ? 'active' : ''}" role="tabpanel" aria-labelledby="tab-5"${initialTab === 5 ? '' : ' hidden'}>${directoryPanels(reqPath,ui,API_LINKS_HTML,mcpTools)}</section></div>
<section class="directory no-print" id="directory"><div class="row"><h2>${ui.tools} <small id="hubCount" role="status">${GAP_TOOLS.size+2}</small></h2><input id="hubFilter" type="search" placeholder="${ui.search}…" oninput="filterHubTools(this.value)" aria-label="${ui.search}"/></div><div id="hubGrid" class="hub-grid">${HUB_GRID_HTML}</div></section>
${renderPseoFooterContent(pseo, origin, reqPath)}
<section id="access" class="probar no-print"><div><strong>Access &amp; Batch API (Free Sandbox · Keyless x402/MPP · Direct Pro $9/mo · RapidAPI)</strong> <span id="proBadge" role="status"></span><div class="mut">Free 5-asset sandbox ($0) · Instant keyless x402/MPP USDC ($0.015–$0.05/call on Base/Solana/Tempo, no signup) · <strong>Direct Pro ($9/mo via Polar)</strong> issues a self-serve license key for all 50 REST routes, 41 MCP tools &amp; 1–25 batch XML/GeoJSON (paste below). RapidAPI keys work on <code>*.p.rapidapi.com</code> only.</div></div><div class="row"><label for="proKeyInput" class="sr-only">Direct Pro or Polar License Key</label><input id="proKeyInput" type="password" autocomplete="off" placeholder="Polar or direct Pro key" required/><button type="button" id="verify">${ui.pro}</button><a class="btn pri" href="${POLAR_PRO_CHECKOUT_URL}" target="_blank" rel="noopener">${IC.key}Direct Pro · $9/mo</a><a class="btn" href="/.well-known/x402">x402 / MPP Catalog</a><a class="btn" href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">RapidAPI Proxy ↗</a><a class="btn" href="${APIFY_URL}" target="_blank" rel="noopener">Apify ↗</a></div></section>`;

  const mcpCss = `${isHomeLang ? DESK_PLAYGROUND_CSS : ''}.mcp-cfg,.mcp-cat{margin:12px 0;padding:12px 14px;border:1px solid var(--line);border-radius:var(--r-md);background:var(--surf-2)}.mcp-cfg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px;margin-top:10px}.mcp-cfg-grid pre{margin:6px 0 8px;max-height:130px}${mcpTools.length ? '.mcp-list{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:8px;max-height:460px;overflow:auto}.mcp-list li{padding:10px 12px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--surf-1)}.mcp-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}' : ''}`;
  const homeJsonLd = isHomeLang ? [
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'Ultrathink Labs', url: origin, sameAs: ['https://github.com/ijgc1020/ultrathink-api-gateway', 'https://apify.com/ultrathink-labs', 'https://www.npmjs.com/package/ultrathink-decision-desk', 'https://www.npmjs.com/package/n8n-nodes-ultrathink-data', 'https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway', 'https://whatagentsbuy.com/s/api.eurocompliancestudio.com'] },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'EuroCompliance Studio', url: origin, publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: origin } },
  ] : [];

  return renderPage({
    lang: c.lang, origin, canonical, title: pageTitle, desc: pageDesc, ogImg: `${origin}/og/${ogSlug}.svg`,
    hreflang: isHomeLang, activeNav: reqPath === '/mcp-tools-directory' ? 'api' : 'studio', showLangs: true,
    extraCss: STUDIO_CSS+`#siteOut .kpi,#ucpOut .kpi{grid-template-columns:repeat(auto-fit,minmax(min(100%,175px),1fr))}#siteOut .k b,#ucpOut .k b{font-size:17px}.hero-split .sec-preview{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:4px;color:var(--acc);font-size:15px;font-weight:600;text-decoration:underline;text-underline-offset:4px}.sec-preview:hover{color:var(--fg)}`+mcpCss,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: pseo ? pageH1 : 'EuroCompliance Studio by Ultrathink Labs', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url: canonical, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: pageDesc },
      ...homeJsonLd,
      buildFaqJsonLdObj(pseo?.faqs),
    ],
    bodyHtml, script: `const text=${JSON.stringify(ui)};\n${STUDIO_CLIENT_JS}${isHomeLang ? `\n${DESK_PLAYGROUND_JS}` : ''}`,
  });
}

export function renderLlmsTxt(origin) {
  const gapLinks = [...GAP_TOOLS.values()].map((t) => `- [${t.hub}](${origin}${t.path})`).join('\n');
  return `# Ultrathink Labs — EuroCompliance Studio & Global Edge Data API

> 50 REST endpoints and 41 MCP tools for SEC research, public data, storefront checks and document review. Five demos are free. Six paid routes support x402 on Base and Solana.

${secDiscoveryGuide(origin)}

${actorGuide}

## Core Interactive Tools & Benchmarks (EN / DE / FR / ES)
- [EuroCompliance Studio Home](https://eurocompliancestudio.com/)
- [Plug-and-Play Agent Skill (/skill.md)](${origin}/skill.md)
- [Dual-Chain x402 v2 Discovery Catalog](${origin}/.well-known/x402)
- [2026 Google UCP & /llms.txt Top 100 Brands Leaderboard](${origin}/ucp-leaderboard)
- [Head-to-Head Brand vs Brand UCP Battle (Allbirds vs Amazon)](${origin}/compare/allbirds-vs-amazon)
- [Compare Any Two Domains Live](${origin}/compare)
- [Live Shareable Domain Audit Scorecard](${origin}/audit/allbirds.com)
- [Atom 1.0 Updates Feed](${origin}/feed.xml)
- [Google UCP (/.well-known/ucp) Validator & Generator](${origin}/ucp-validator)
- [XRechnung 3.0.2 & ZUGFeRD Viewer (DE)](${origin}/xrechnung-viewer)
- [Factur-X Validateur EN 16931 (FR)](${origin}/factur-x-validateur)
- [EUDR TRACES-NT GeoJSON Auto-Repairer](${origin}/eudr-geojson-validator)
- [41 remote MCP tools](${origin}/mcp-tools-directory)
${gapLinks}

## Machine-Readable APIs, UCP, A2A, MCP & Ecosystem
- [Complete AI Reference (/llms-full.txt & /agents.md)](${origin}/llms-full.txt)
- [Google UCP Business Profile](${origin}/.well-known/ucp)
- [Google A2A Protocol Agent Card](${origin}/.well-known/agent-card.json)
- [MCP Discovery Manifest](${origin}/.well-known/mcp.json)
- [MCP Server Card (SEP-1649)](${origin}/.well-known/mcp/server-card.json)
- [OpenAPI 3.1 Specification](${origin}/openapi.json)
- Embeddable Widget: \`<script src="${origin}/widget.js" async></script>\`
- GitHub Action CI/CD Gate: \`uses: ijgc1020/ultrathink-api-gateway@main\`
- Streamable JSON-RPC 2.0 Remote MCP: \`POST ${origin}/mcp\`
- Official MCP Registry: \`io.github.ijgc1020/ultrathink-api-gateway\`
- WhatAgentsBuy Grade A Verified: https://whatagentsbuy.com/s/api.eurocompliancestudio.com
- Glama MCP Connector: https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway
- npm CLI & Stdio MCP Bridge (\`ultrathink-decision-desk\`): https://www.npmjs.com/package/ultrathink-decision-desk
- npm n8n Community Node (\`n8n-nodes-ultrathink-data\`): https://www.npmjs.com/package/n8n-nodes-ultrathink-data
- Chrome Web Store Extension v1.3.0 (GEO & llms.txt SEO Auditor): https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj
- Shopify App (GEO & Recall Shield): https://app.eurocompliancestudio.com/
- Direct Pro ($9/mo self-serve Polar license key): ${POLAR_PRO_CHECKOUT_URL}
- RapidAPI Hub & Proxy Plans: ${RAPIDAPI_PRICING_URL}
- Apify Store: ${APIFY_URL}
`;
}
