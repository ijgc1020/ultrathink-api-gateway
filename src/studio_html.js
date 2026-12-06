/** Flagship 4-Language Interactive Micro-SaaS: EuroCompliance Studio (v5.0 — Anti-Slop Swiss-Instrument Edition). */

import { buildFaqJsonLdObj, PSEO_PAGES, renderPseoFooterContent } from './pseo_catalog.js';
import { APIFY_URL, CLIENT_UTIL_JS, IC, RAPIDAPI_PRICING_URL, renderPage } from './ssr_kit.js';
import { GAP_TOOLS, HUB_GRID_HTML } from './tool_catalog.js';
import { escHtml } from './utils.js';

const I18N = {
  en: {
    lang: 'en', title: 'EuroCompliance Studio — Free XRechnung / Factur-X Viewer, EUDR GeoJSON Medic & EU BFSG/DSGVO Scanner',
    desc: 'Stateless zero-storage EU compliance toolkit: validate & view XRechnung 3.0.2 / Factur-X e-invoices with DATEV CSV & EPC GiroCode, auto-repair EUDR TRACES GeoJSON polygons, and audit BFSG/DSGVO/DMARC/llms.txt.',
    h1: 'EuroCompliance Studio', sub: 'Instant, zero-storage EU statutory compliance toolkit for the Dec 2026 EUDR & Jan 2027 E-Rechnung mandates.',
    t1: 'E-Rechnung / Factur-X', t2: 'EUDR Polygon Medic', t3: 'BFSG / DSGVO / GEO', t4: 'Google UCP & /llms.txt', t5: '38 APIs & 36 MCP',
    privacy: 'Zero Server Storage · Stateless Edge · DSGVO & § 203 StGB', proBtn: 'Get Pro API Key (RapidAPI)',
  },
  de: {
    lang: 'de', title: 'EuroCompliance Studio — Kostenloser XRechnung & ZUGFeRD Prüfer, DATEV EXTF Export, EUDR GeoJSON & BFSG-Check',
    desc: 'DSGVO-konformer E-Rechnung Viewer & Prüfer ohne Speicherung (EN 16931 / BR-DE-15 / DATEV Buchungsstapel EXTF / GiroCode), EUDR TRACES GeoJSON Reparatur & BFSG/DSGVO/Google-Fonts Website-Check.',
    h1: 'EuroCompliance Studio (DE)', sub: 'Sofort-Prüfung ohne Dokumenten-Speicherung für die E-Rechnungspflicht (1. Jan. 2027), EUDR (30. Dez. 2026) & BFSG.',
    t1: 'E-Rechnung / ZUGFeRD', t2: 'EUDR GeoJSON', t3: 'BFSG / DSGVO', t4: 'Google UCP & /llms.txt', t5: '38 APIs & 36 MCP',
    privacy: 'Keine Datei-Speicherung · Zustandslose Prüfung · DSGVO & § 203 StGB', proBtn: 'Pro API-Key holen (RapidAPI)',
  },
  fr: {
    lang: 'fr', title: 'EuroCompliance Studio — Lecteur & Validateur Factur-X / EN 16931, Réparateur GeoJSON RDUE & Audit RGPD/EAA',
    desc: 'Visualisez et validez vos factures électroniques Factur-X / UBL / CII (réforme 2026-2027), réparez vos polygones GeoJSON TRACES RDUE et auditez votre conformité RGPD/EAA.',
    h1: 'EuroCompliance Studio (FR)', sub: 'Boîte à outils conforme RGPD sans stockage serveur pour Factur-X (2026-2027), RDUE (30 déc. 2026) et accessibilité EAA.',
    t1: 'Factur-X / XRechnung', t2: 'RDUE GeoJSON', t3: 'Audit EAA / RGPD', t4: 'Google UCP & /llms.txt', t5: '38 APIs & 36 MCP',
    privacy: 'Zéro stockage serveur · Traitement sans état · Conforme RGPD', proBtn: 'Clé API Pro (RapidAPI)',
  },
  es: {
    lang: 'es', title: 'EuroCompliance Studio — Validador Factura Electrónica EN 16931, Reparador GeoJSON EUDR TRACES y Auditoría EAA/GEO',
    desc: 'Valida y repara polígonos GeoJSON para EU TRACES (EUDR dic. 2026), visualiza facturas XML EN 16931/XRechnung/Factur-X y audita accesibilidad EAA, RGPD, DMARC y llms.txt.',
    h1: 'EuroCompliance Studio (ES)', sub: 'Herramienta instantánea sin almacenamiento en servidor para EUDR TRACES (30 dic. 2026), factura europea EN 16931 y auditoría EAA/GEO.',
    t1: 'Factura XML EN 16931', t2: 'EUDR GeoJSON', t3: 'Auditoría EAA / RGPD', t4: 'Google UCP y /llms.txt', t5: '38 APIs y 36 MCP',
    privacy: 'Sin almacenamiento en servidor · Sin estado · Privacidad por diseño', proBtn: 'Clave API Pro (RapidAPI)',
  },
};

const API_LINKS = [
  ['pri', '/v1/ucp-audit?url=https://eurocompliancestudio.com', 'Google UCP Audit API'],
  ['pri', '/v1/ucp-compare?a=allbirds.com&amp;b=amazon.com', 'UCP Brand vs Brand API'],
  ['pri', '/v1/taiwan-monthly-revenue?symbols=2330,2317,2454,2382,6669', 'Taiwan Semi Monthly Rev (TSMC)'],
  ['', '/v1/tariff-hts-lookup?keyword=laptop&amp;country=US', 'USITC 10-Digit HTS Tariff'],
  ['', '/v1/eu-ted-tenders?countries=DEU,FRA&amp;limit=5', 'EU TED v3 Tenders'],
  ['', '/v1/eu-kyb-registry?country=FR&amp;q=mistral', 'France INSEE KYB'],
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
  ['', 'https://app.eurocompliancestudio.com/app', 'Shopify GEO &amp; Recall Shield'],
];
const API_LINKS_HTML = API_LINKS.map(([cls, href, txt]) => `<a class="btn ${cls}" href="${href}" target="_blank" rel="noopener">${txt}</a>`).join('');

const STUDIO_CLIENT_JS = `${CLIENT_UTIL_JS}
let lastDatev='',lastGeo=null,lastAudit=null,lastUcp=null;const $=id=>document.getElementById(id);
function filterHubTools(q){const t=(q||'').trim().toLowerCase();let n=0,tot=0;document.querySelectorAll('#hubGrid a').forEach(a=>{tot++;const ok=!t||(a.textContent+' '+(a.dataset.k||'')).toLowerCase().includes(t);a.style.display=ok?'':'none';if(ok)n++;});const cnt=$('hubCount');if(cnt)cnt.textContent=n+' of '+tot+' tools';}
function showTab(n,btn){document.querySelectorAll('.panel').forEach((p,i)=>{const a=i===n-1;p.classList.toggle('active',a);p.hidden=!a;});document.querySelectorAll('.tab').forEach(b=>{const a=b===btn;b.classList.toggle('active',a);b.setAttribute('aria-selected',a?'true':'false');b.tabIndex=a?0:-1;});}
document.querySelectorAll('.tab').forEach((b,i,all)=>b.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){e.preventDefault();const nx=all[(i+1)%all.length];nx.focus();nx.click();}else if(e.key==='ArrowLeft'){e.preventDefault();const pv=all[(i-1+all.length)%all.length];pv.focus();pv.click();}}));
function loadSampleXml(){$('xmlIn').value=\`<?xml version="1.0" encoding="UTF-8"?>
<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
  <cbc:ID>RE-2026-1048</cbc:ID><cbc:IssueDate>2026-12-01</cbc:IssueDate><cbc:DueDate>2026-12-31</cbc:DueDate><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode><cbc:BuyerReference>991-12345-67</cbc:BuyerReference>
  <cac:AccountingSupplierParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>Nordic Precision GmbH</cbc:RegistrationName></cac:PartyLegalEntity><cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme><cbc:CompanyID>DE298451203</cbc:CompanyID></cac:PartyTaxScheme></cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>AlpenTech Industrie AG</cbc:RegistrationName></cac:PartyLegalEntity><cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress></cac:Party></cac:AccountingCustomerParty>
  <cac:PaymentMeans><cac:PayeeFinancialAccount><cbc:ID>DE89370400440532013000</cbc:ID><cac:FinancialInstitutionBranch><cbc:ID>COBADEFFXXX</cbc:ID></cac:FinancialInstitutionBranch></cac:PayeeFinancialAccount></cac:PaymentMeans>
  <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">380.00</cbc:TaxAmount></cac:TaxTotal>
  <cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount currencyID="EUR">2000.00</cbc:TaxExclusiveAmount><cbc:PayableAmount currencyID="EUR">2380.00</cbc:PayableAmount></cac:LegalMonetaryTotal>
</ubl:Invoice>\`;utToast('Loaded sample XRechnung 3.0.2 XML','ok');}
function loadBrokenGeo(){$('geoIn').value=JSON.stringify({type:"FeatureCollection",features:[{type:"Feature",properties:{ProducerName:"Finca Santa Lucia (Coffee Lot 12)"},geometry:{type:"Polygon",coordinates:[[[-75.5612,6.2412],[-75.5612,6.2485],[-75.5521,6.2485],[-75.5521,6.2412]],[[-75.558,6.243],[-75.556,6.243],[-75.556,6.245],[-75.558,6.245],[-75.558,6.243]]]}}]},null,2);utToast('Loaded sample broken EUDR polygon','ok');}
$('xmlFile').addEventListener('change',e=>readIn(e.target,'xmlIn'));
$('geoFile').addEventListener('change',e=>readIn(e.target,'geoIn'));
wireDrop('xmlDrop','xmlFile','xmlIn');wireDrop('geoDrop','geoFile','geoIn');
async function runEinvoice(){if(!$('xmlIn').value.trim())loadSampleXml();$('einvoiceOut').innerHTML=utSkel(3);const r=await fetch('/v1/compliance-validate?mode=einvoice',{method:'POST',headers:{'content-type':'text/plain'},body:$('xmlIn').value});const d=(await r.json()).data?.[0];if(!d){$('einvoiceOut').textContent='Validation failed.';utToast('Validation error','bad');return;}lastDatev=d.datev_extf_csv||'';const inv=d.invoice||{};const grossDisp=typeof inv.gross_total==='number'?inv.gross_total.toFixed(2):'0.00';$('einvoiceOut').innerHTML=\`<div class="kpi"><div class="k"><b class="\${d.valid?'good':'err'}">\${d.valid?'✓ PASS':'✕ FAIL'}</b><span>\${esc(d.profile_detected)}</span></div><div class="k"><b>\${esc(grossDisp)} \${esc(inv.currency||'—')}</b><span>Gross Payable</span></div><div class="k"><b>\${Number(d.error_count)||0} / \${Number(d.warning_count)||0}</b><span>Errors / Warnings</span></div></div><div class="mut" style="margin-top:6px"><b>Invoice:</b> \${esc(inv.invoice_number||'—')} · <b>Date:</b> \${esc(inv.issue_date||'—')} · <b>Leitweg-ID:</b> \${esc(inv.buyer_reference||'—')}</div><div class="mut"><b>Seller:</b> \${esc(inv.seller_name||'—')} (\${esc(inv.seller_vat||'—')}) → <b>Buyer:</b> \${esc(inv.buyer_name||'—')}</div><div class="mut"><b>Net:</b> \${esc(inv.net_total)} + <b>Tax:</b> \${esc(inv.tax_total)} = <b>\${esc(inv.gross_total)} \${esc(inv.currency)}</b> · <b>IBAN:</b> \${esc(inv.iban||'—')}</div>\${(d.errors||[]).length?'<ul class="err">'+d.errors.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p class="good" style="margin:8px 0 0;font-weight:700">✓ Zero EN 16931 / XRechnung errors detected.</p>'}\${(d.warnings||[]).length?'<ul class="warn">'+d.warnings.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}\${d.epc_girocode_payload?'<pre style="font-size:11px">EPC SEPA GiroCode:\\n'+esc(d.epc_girocode_payload)+'</pre>':''}\`;utToast(d.valid?'EN 16931 validation passed':'Validation found '+d.error_count+' error(s)',d.valid?'ok':'bad');}
function downloadDatev(){if(!lastDatev){utToast('Validate an invoice first','bad');return;}dlBlob(lastDatev,'text/csv','EXTF_Buchungsstapel.csv');}
function genQuickUbl(){loadSampleXml();dlBlob($('xmlIn').value,'application/xml','XRechnung_3.0.2_Sample.xml');}
async function runEudr(){if(!$('geoIn').value.trim())loadBrokenGeo();$('eudrOut').innerHTML=utSkel(3);const r=await fetch('/v1/compliance-validate?mode=eudr',{method:'POST',headers:{'content-type':'application/json'},body:$('geoIn').value});const d=(await r.json()).data?.[0];if(!d){$('eudrOut').textContent='Invalid GeoJSON.';utToast('Invalid GeoJSON payload','bad');return;}lastGeo=d.repaired_geojson;drawPolygon(lastGeo);$('eudrOut').innerHTML=\`<div class="kpi"><div class="k"><b class="\${d.valid_original?'good':'warn'}">\${d.valid_original?'✓ CLEAN':'! '+(Number(d.total_errors_found)||0)+' FIXED'}</b><span>TRACES Status</span></div><div class="k"><b>\${esc(d.total_area_ha)} ha</b><span>Geodesic Area</span></div><div class="k"><b>\${Number(d.feature_count)||0}</b><span>Plots Checked</span></div></div>\`+(d.diagnostics||[]).map(f=>\`<div style="margin-top:6px"><b>\${esc(f.plot_name)}</b> <span class="mut">(\${esc(f.geometry_type)}, \${esc(f.computed_area_ha)} ha)</span></div>\`+((f.errors||[]).length?'<ul class="err">'+f.errors.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>':'<p class="good" style="margin:6px 0 0;font-weight:700">✓ TRACES Compliant</p>')+((f.warnings||[]).length?'<ul class="warn">'+f.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul>':'')+((f.auto_fixes_applied||[]).length?'<ul class="good">'+f.auto_fixes_applied.map(x=>'<li>Auto-Fix: '+esc(x)+'</li>').join('')+'</ul>':'')).join('');utToast('TRACES GeoJSON check complete','ok');}
function drawPolygon(fc){const svg=$('geoSvg'),g=fc?.features?.[0]?.geometry;if(g?.type==='Point'&&Array.isArray(g.coordinates)){svg.innerHTML='<circle cx="200" cy="100" r="7" fill="var(--ok)" stroke="var(--fg)" stroke-width="1.5"/><text x="14" y="20" fill="var(--mut)" font-size="11" font-family="ui-monospace,monospace">WGS84 Point (&lt;4 ha): '+esc(g.coordinates.join(', '))+'</text>';return;}const ring=g?.type==='MultiPolygon'?g?.coordinates?.[0]?.[0]:g?.coordinates?.[0];if(!Array.isArray(ring)||ring.length<3){svg.innerHTML='<text x="16" y="104" fill="var(--mut)" font-size="12">No polygon vertices detected</text>';return;}const xs=ring.map(p=>Number(p[0])),ys=ring.map(p=>Number(p[1]));if(xs.some(n=>!Number.isFinite(n))||ys.some(n=>!Number.isFinite(n))){svg.innerHTML='<text x="16" y="104" fill="var(--bad)" font-size="12">Invalid coordinates</text>';return;}const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),dx=Math.max(1e-6,maxX-minX),dy=Math.max(1e-6,maxY-minY);const pts=ring.map(p=>\`\${(40+((p[0]-minX)/dx)*320).toFixed(1)},\${(178-((p[1]-minY)/dy)*146).toFixed(1)}\`).join(' ');svg.innerHTML=\`<polygon points="\${pts}" fill="var(--ok-bg)" stroke="var(--ok)" stroke-width="2.2" stroke-linejoin="round"/><text x="14" y="20" fill="var(--mut)" font-size="11" font-family="ui-monospace,monospace">Repaired TRACES WGS84 Exterior Ring · CCW · Closed · 0 Holes</text>\`;}
function downloadRepairedGeo(){if(!lastGeo){utToast('Validate & repair a GeoJSON first','bad');return;}dlBlob(JSON.stringify(lastGeo,null,2),'application/geo+json','TRACES_EUDR_Repaired.geojson');}
async function runSiteAudit(){const u=$('siteUrl').value.trim();if(!u)return;$('siteOut').innerHTML=utSkel(3);const r=await fetch('/v1/eu-site-compliance?url='+encodeURIComponent(u));const d=(await r.json()).data?.[0];lastAudit=d;if(!d){$('siteOut').textContent='Scan failed.';utToast('Live scan failed','bad');return;}const sc=Number(d.compliance_score)||0,gf=Boolean(d.dsgvo_privacy?.remote_google_fonts_detected),dm=Boolean(d.email_auth?.has_dmarc);$('siteOut').innerHTML=\`<div class="kpi"><div class="k"><b class="\${sc>=85?'good':sc>=60?'warn':'err'}">\${sc}/100</b><span>Compliance Score</span></div><div class="k"><b class="\${gf?'err':'good'}">\${gf?'✕ LEAK':'✓ CLEAN'}</b><span>Google Fonts DSGVO</span></div><div class="k"><b class="\${dm?'good':'warn'}">\${dm?'✓ DMARC OK':'! NO DMARC'}</b><span>DNS Email Auth</span></div></div><div class="mut" style="margin-top:6px"><b>Impressum:</b> \${esc(d.dsgvo_privacy?.has_impressum)} · <b>Accessibility Stmt:</b> \${esc(d.bfsg_accessibility?.has_accessibility_statement)} · <b>llms.txt:</b> \${esc(d.ai_search_geo?.has_llms_txt)} · <b>SPF:</b> \${esc(d.email_auth?.has_spf)}</div>\${(d.findings||[]).length?'<ul class="warn">'+d.findings.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>':'<p class="good" style="margin:8px 0 0;font-weight:700">✓ Zero automated compliance risks detected.</p>'}\`;utToast('Compliance scan finished ('+sc+'/100)','ok');}
function copyAuditMd(){if(!lastAudit){utToast('Run a compliance scan first','bad');return;}copyTxt('# EU Compliance Audit: '+lastAudit.url+'\\n- Score: **'+lastAudit.compliance_score+'/100**\\n'+(lastAudit.findings||[]).map(f=>'- '+f).join('\\n'),'Copied Markdown audit report');}
async function runUcpAudit(){const u=$('ucpUrl').value.trim();if(!u)return;$('ucpOut').innerHTML=utSkel(3);const r=await fetch('/v1/ucp-audit?url='+encodeURIComponent(u));const d=(await r.json()).data?.[0];lastUcp=d;if(!d){$('ucpOut').textContent='UCP audit failed.';utToast('UCP audit failed','bad');return;}const sc=Number(d.agentic_commerce_score)||0;$('ucpOut').innerHTML=\`<div class="kpi"><div class="k"><b class="\${sc>=80?'good':sc>=50?'warn':'err'}">\${sc}/100</b><span>Agentic Commerce Score</span></div><div class="k"><b class="\${d.ucp_valid?'good':'warn'}">\${d.ucp_valid?'✓ VALID':(d.has_ucp_manifest?'! INVALID':'✕ MISSING')}</b><span>/.well-known/ucp</span></div><div class="k"><b class="\${d.has_llms_txt?'good':'warn'}">\${d.has_llms_txt?'✓ FOUND':'! MISSING'}</b><span>/llms.txt</span></div></div><div class="mut" style="margin-top:6px"><b>UCP Version:</b> \${esc(d.ucp_version||'—')} · <b>Transports:</b> \${esc((d.ucp_transports||[]).join(', ')||'—')} · <b>Blocked AI Bots:</b> \${esc((d.blocked_ai_bots||[]).join(', ')||'None')}</div>\${(d.issues||[]).length?'<ul class="warn">'+d.issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p class="good" style="margin:8px 0 0;font-weight:700">✓ Full Google UCP + AI Search GEO readiness verified.</p>'}<div style="margin-top:10px"><strong class="mut">Shareable Scorecard:</strong> <a href="/audit/\${encodeURIComponent(d.domain||'')}" target="_blank">\${esc(location.origin)}/audit/\${esc(d.domain||'')}</a></div><div style="margin-top:8px"><strong class="mut">Embeddable Badge Markdown:</strong><input type="text" readonly value="\${esc(d.embed_badge_markdown||'')}" onclick="this.select();copyTxt(this.value,'Copied badge Markdown')" style="margin-top:4px;font-size:11.5px;width:100%"/></div><pre style="font-size:11px;max-height:190px;margin-top:10px">\${esc(JSON.stringify(d.generated_ucp_manifest||{},null,2))}</pre>\`;utToast('UCP audit complete ('+sc+'/100)','ok');}
function downloadUcpJson(){if(!lastUcp?.generated_ucp_manifest){utToast('Run a UCP audit first','bad');return;}dlBlob(JSON.stringify(lastUcp.generated_ucp_manifest,null,2),'application/json','ucp');}
async function runBatch(mode){const inp=$(mode==='einvoice'?'xmlBatch':'geoBatch'),outEl=$(mode==='einvoice'?'einvoiceOut':'eudrOut');const files=[...(inp.files||[])].slice(0,25);if(!files.length){utToast('Select 1–25 files first','bad');return;}outEl.innerHTML=utSkel(2);const key=(($('proKeyInput')?.value)||localStorage.getItem('ut_pro_key')||'').trim();const items=await Promise.all(files.map(f=>f.text()));const r=await fetch('/v1/compliance-batch',{method:'POST',headers:{'content-type':'application/json','x-api-key':key},body:JSON.stringify({mode,items})});const j=await r.json();if(r.status===402){const safeUrl=/^https:\\/\\//i.test(String(j.checkout_url||''))?j.checkout_url:'${RAPIDAPI_PRICING_URL}';outEl.innerHTML='<p class="warn">'+esc(j.error)+' <a href="'+esc(safeUrl)+'" target="_blank" rel="noopener">Get Pro API Key (RapidAPI)</a></p>';return;}if(!r.ok){outEl.textContent=j.error||'Batch failed';utToast('Batch failed','bad');return;}if(mode==='einvoice'){lastDatev=j.combined_datev_extf_csv||'';outEl.innerHTML='<p class="good" style="font-weight:700">✓ Pro Batch Complete: '+Number(j.valid_count)+'/'+Number(j.count)+' valid. Click Download DATEV EXTF CSV.</p>';}else{lastGeo=j.merged_geojson;drawPolygon(lastGeo);outEl.innerHTML='<p class="good" style="font-weight:700">✓ Pro Batch Merged: '+Number(j.count)+' files ('+esc(j.total_area_ha)+' ha).</p>';}utToast('Pro batch complete','ok');}
async function activateProKey(){const key=$('proKeyInput').value.trim();if(!key){utToast('Enter an API key first','bad');return;}const r=await fetch('/v1/auth-check',{method:'GET',headers:{'x-api-key':key}});let valid=false;try{const j=await r.json();valid=Boolean(r.ok&&j?.valid);}catch{}$('proBadge').textContent=valid?' · PRO ACTIVE ✓':' · Invalid key';if(valid){localStorage.setItem('ut_pro','1');localStorage.setItem('ut_pro_key',key);utToast('Pro API key verified','ok');}else{localStorage.removeItem('ut_pro');localStorage.removeItem('ut_pro_key');utToast('Key not recognized','bad');}}
if(localStorage.getItem('ut_pro')==='1')$('proBadge').textContent=' · PRO ACTIVE ✓';
const qpUrl=new URLSearchParams(location.search).get('url');if(qpUrl&&/^https?:\\/\\//i.test(qpUrl)){$('ucpUrl').value=qpUrl;$('siteUrl').value=qpUrl;}`;

export function renderStudioHtml(langKey, origin, initialTab = 1, reqPath = '') {
  const c = I18N[langKey] || I18N.en;
  const pseo = PSEO_PAGES[reqPath] || null;
  const pageTitle = pseo?.title || c.title;
  const pageDesc = pseo?.desc || c.desc;
  const pageH1 = pseo?.h1 || c.h1;
  const canonical = reqPath === '/' ? `${origin}/` : reqPath && reqPath !== '/studio' ? `${origin}${reqPath}` : `${origin}/${c.lang}`;
  const isHomeLang = !pseo;
  const ogSlug = (reqPath || 'home').replace(/^\/+/, '') || 'home';
  const tabsMeta = [
    [1, c.t1, IC.file],
    [2, c.t2, IC.map],
    [3, c.t3, IC.shield],
    [4, c.t4, IC.globe],
    [5, c.t5, IC.cpu],
  ];

  const heroLangs = `<div class="langs hero-langs no-print" role="navigation" aria-label="Language mobile">${['en', 'de', 'fr', 'es'].map((l) => `<a href="/${l}" class="${c.lang === l ? 'act' : ''}">${l.toUpperCase()}</a>`).join('')}</div>`;
  const heroHtml = `<section class="hero-split"><div><div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px"><div class="kicker" style="margin-bottom:0"><span class="dot"></span><span>${escHtml(c.privacy)}</span></div>${heroLangs}</div><h1>${escHtml(pageH1)}</h1><p class="sub">${escHtml(c.sub)}</p></div><div class="ledger no-print"><div class="ledger-cell"><b>0 B</b><span>Documents Stored on Disk</span></div><div class="ledger-cell"><b>38 APIs</b><span>Live Sovereign Endpoints</span></div><div class="ledger-cell"><b>36 MCP</b><span>Read-Only Agent Tools</span></div><div class="ledger-cell"><b>&lt;60 ms</b><span>Global Cloudflare Edge</span></div></div></section>`;

  const bodyHtml = `${heroHtml}<div class="workbench"><div class="tabs no-print" role="tablist" aria-label="Compliance workspaces">${tabsMeta.map(([n, t, ic]) => `<button id="tab-${n}" class="tab ${initialTab === n ? 'active' : ''}" role="tab" aria-selected="${initialTab === n ? 'true' : 'false'}" aria-controls="p${n}" tabindex="${initialTab === n ? 0 : -1}" onclick="showTab(${n},this)">${ic}<span>${escHtml(t)}</span></button>`).join('')}</div>
<section id="p1" class="panel ${initialTab === 1 ? 'active' : ''}" role="tabpanel" aria-labelledby="tab-1"${initialTab === 1 ? '' : ' hidden'}><div class="grid"><div><h3>XRechnung 3.0.2 / ZUGFeRD / Factur-X / Peppol BIS 3.0</h3><div id="xmlDrop" class="dropzone"><div class="row">${IC.upload}<input type="file" id="xmlFile" accept=".xml" aria-label="Upload invoice XML"/></div><span class="mut">Drop .xml or click to browse</span></div><div class="fld"><label for="xmlIn">Invoice XML payload (UBL 2.1 or UN/CEFACT CII)</label><textarea id="xmlIn" placeholder="Paste XRechnung UBL 2.1 or Factur-X / ZUGFeRD CII XML here..."></textarea></div><div class="row" style="margin-top:12px"><button class="pri" onclick="runEinvoice()">Validate XML</button><button class="sm" onclick="loadSampleXml()">Sample</button><button class="sm" onclick="downloadDatev()">${IC.dl}DATEV</button><button class="sm" onclick="window.print()">Print PDF</button><button class="ok sm" onclick="genQuickUbl()">UBL Sample</button></div><div class="box"><strong style="font-size:12.5px">Pro Batch Export · Up to 25 XMLs → 1 Combined DATEV EXTF CSV</strong><div class="row" style="margin-top:8px"><input type="file" id="xmlBatch" accept=".xml" multiple style="max-width:250px" aria-label="Batch XML files"/><button class="pri sm" onclick="runBatch('einvoice')">Run Pro Batch</button></div></div></div><div><h3>Human Invoice Preview &amp; EN 16931 / BR-DE Audit</h3><div id="einvoiceOut" class="box">Click <strong>Sample</strong> then <strong>Validate XML</strong> for instant EN 16931 validation, EPC SEPA GiroCode &amp; DATEV EXTF CSV.</div></div></div></section>
<section id="p2" class="panel ${initialTab === 2 ? 'active' : ''}" role="tabpanel" aria-labelledby="tab-2"${initialTab === 2 ? '' : ' hidden'}><div class="grid"><div><h3>EU EUDR TRACES-NT GeoJSON Validator &amp; Auto-Repair</h3><div id="geoDrop" class="dropzone"><div class="row">${IC.upload}<input type="file" id="geoFile" accept=".geojson,.json" aria-label="Upload GeoJSON"/></div><span class="mut">Drop .geojson or click to browse</span></div><div class="fld"><label for="geoIn">GeoJSON FeatureCollection or Polygon</label><textarea id="geoIn" placeholder="Paste GeoJSON FeatureCollection..."></textarea></div><div class="row" style="margin-top:12px"><button class="pri" onclick="runEudr()">Validate &amp; Auto-Repair</button><button onclick="loadBrokenGeo()">Load Broken Sample</button><button class="ok" onclick="downloadRepairedGeo()">${IC.dl}Download Repaired .geojson</button></div><div class="box"><strong style="font-size:12.5px">Pro Batch Merge · Up to 25 Plots → 1 Repaired TRACES File</strong><div class="row" style="margin-top:8px"><input type="file" id="geoBatch" accept=".geojson,.json" multiple style="max-width:250px" aria-label="Batch GeoJSON files"/><button class="pri sm" onclick="runBatch('eudr')">Run Pro Batch</button></div></div></div><div><h3>Plot Geometry Map &amp; TRACES Diagnostics</h3><svg id="geoSvg" class="map" viewBox="0 0 400 200" role="img" aria-label="EUDR plot geometry preview"><text x="16" y="104" fill="var(--mut)" font-size="12">Validated WGS84 exterior ring renders here</text></svg><div id="eudrOut" class="box">Checks WGS84 bounds, ≥6 decimals, closed rings, RFC 7946 CCW winding, &lt;4 ha Point vs ≥4 ha Polygon, interior holes &amp; self-intersections.</div></div></div></section>
<section id="p3" class="panel ${initialTab === 3 ? 'active' : ''}" role="tabpanel" aria-labelledby="tab-3"${initialTab === 3 ? '' : ' hidden'}><h3>EU BFSG (EAA) · DSGVO Google Fonts · § 5 DDG Impressum · DNS DMARC/SPF · /llms.txt</h3><div class="fld" style="max-width:520px;margin-top:10px"><label for="siteUrl">Target public HTTPS website URL</label><div class="row"><input id="siteUrl" type="url" value="https://apify.com" placeholder="https://your-company.de" style="flex:1;min-width:240px"/><button class="pri" onclick="runSiteAudit()">Run Live Scan</button><button onclick="copyAuditMd()">${IC.copy}Copy Markdown</button></div></div><div id="siteOut" class="box">Enter any EU, German, or global domain to scan live across 4 statutory &amp; AI-search compliance pillars.</div></section>
<section id="p4" class="panel ${initialTab === 4 ? 'active' : ''}" role="tabpanel" aria-labelledby="tab-4"${initialTab === 4 ? '' : ' hidden'}><h3>Google Universal Commerce Protocol (<code>/.well-known/ucp</code>) · <code>/llms.txt</code> · AI Bots</h3><div class="fld" style="margin-top:10px"><label for="ucpUrl">Storefront or API origin URL</label><div class="row"><input id="ucpUrl" type="url" value="https://eurocompliancestudio.com" placeholder="https://yourstore.com" style="flex:1;min-width:240px;max-width:440px"/><button class="pri" onclick="runUcpAudit()">Audit Google UCP &amp; GEO</button><button class="ok" onclick="downloadUcpJson()">${IC.dl}/.well-known/ucp</button><a class="btn" href="/ucp-leaderboard">${IC.trophy}Top-100 Leaderboard</a><a class="btn" href="/compare/allbirds-vs-amazon">${IC.vs}Brand Battle</a></div></div><div id="ucpOut" class="box">Audit <code>/.well-known/ucp</code>, <code>/llms.txt</code>, Google A2A agent cards, Markdown-for-Agents, and AI crawler rules.</div></section>
<section id="p5" class="panel ${initialTab === 5 ? 'active' : ''}" role="tabpanel" aria-labelledby="tab-5"${initialTab === 5 ? '' : ' hidden'}><h3>38 Live Pure-HTTP Edge Endpoints &amp; 36 Remote MCP Tools (<code>POST /mcp</code>)</h3><p class="mut" style="margin-bottom:12px">Click any live endpoint to inspect real-time JSON straight from Cloudflare Edge:</p><div class="row">${API_LINKS_HTML}</div></section></div>
<section class="no-print" style="margin-top:32px"><div class="row" style="justify-content:space-between;align-items:end;margin-bottom:14px"><div><span class="brand">Tool Directory</span><h2 style="margin:4px 0 0">Specialized Statutory &amp; Agentic Commerce Utilities</h2><div id="hubCount" class="mut">19 zero-storage utilities · Press ⌘K anytime</div></div><input id="hubFilter" type="search" placeholder="Filter tools (CBAM, EUDR, UCP, GPSR, HTS, GoBD)…" oninput="filterHubTools(this.value)" style="width:290px;max-width:100%" aria-label="Filter tools"/></div><div id="hubGrid" class="hub-grid">${HUB_GRID_HTML}</div></section>
${renderPseoFooterContent(pseo, origin, reqPath)}
<section class="probar no-print"><div><strong>Pro API Key (RapidAPI / Direct Gateway)</strong> <span id="proBadge" class="good" style="font-weight:800"></span><div class="mut">Unlocks multi-file batch DATEV/EUDR exports &amp; commercial 38-endpoint Cloudflare Edge API access.</div></div><div class="row"><label for="proKeyInput" class="skip">Pro API Key</label><input id="proKeyInput" type="text" placeholder="X-API-Key token…" style="width:220px"/><button onclick="activateProKey()">Verify Key</button><a class="btn pri" href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">${IC.key}${escHtml(c.proBtn)}</a></div></section>`;

  return renderPage({
    lang: c.lang, origin, canonical, title: pageTitle, desc: pageDesc, ogImg: `${origin}/og/${ogSlug}.svg`,
    hreflang: isHomeLang, activeNav: reqPath === '/mcp-tools-directory' ? 'api' : 'studio', showLangs: true,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: pseo ? pageH1 : 'EuroCompliance Studio by Ultrathink Labs', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url: canonical, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: pageDesc },
      buildFaqJsonLdObj(pseo?.faqs),
    ],
    bodyHtml, script: STUDIO_CLIENT_JS,
  });
}

export function renderLlmsTxt(origin) {
  const gapLinks = [...GAP_TOOLS.values()].map((t) => `- [${t.hub}](${origin}${t.path})`).join('\n');
  return `# Ultrathink Labs — EuroCompliance Studio & Global Edge Data API

> Free stateless zero-storage EU statutory compliance toolkit (XRechnung 3.0.2 / Factur-X EN 16931 validator, generator & DATEV EXTF CSV, EUDR TRACES GeoJSON & Copernicus Sentinel-2 pre-screen, EU CBAM XML, EU DPP GS1, BFSG/DSGVO/DMARC scanner), Google UCP (/.well-known/ucp) & Google A2A validator, 38 Edge API endpoints, and 36 Remote MCP tools. Supports Markdown for Agents via \`Accept: text/markdown\` or \`?format=md\`.

## Core Interactive Tools & Benchmarks (EN / DE / FR / ES)
- [EuroCompliance Studio Home](${origin}/)
- [2026 Google UCP & /llms.txt Top 100 Brands Leaderboard](${origin}/ucp-leaderboard)
- [Head-to-Head Brand vs Brand UCP Battle (Allbirds vs Amazon)](${origin}/compare/allbirds-vs-amazon)
- [Compare Any Two Domains Live](${origin}/compare)
- [Live Shareable Domain Audit Scorecard](${origin}/audit/allbirds.com)
- [Atom 1.0 Updates Feed](${origin}/feed.xml)
- [Google UCP (/.well-known/ucp) Validator & Generator](${origin}/ucp-validator)
- [XRechnung 3.0.2 & ZUGFeRD Viewer (DE)](${origin}/xrechnung-viewer)
- [Factur-X Validateur EN 16931 (FR)](${origin}/factur-x-validateur)
- [EUDR TRACES-NT GeoJSON Auto-Repairer](${origin}/eudr-geojson-validator)
- [36 Remote MCP Tools Directory](${origin}/mcp-tools-directory)
${gapLinks}

## Machine-Readable APIs, UCP, A2A & MCP
- [Complete AI Reference (/llms-full.txt & /agents.md)](${origin}/llms-full.txt)
- [Google UCP Business Profile](${origin}/.well-known/ucp)
- [Google A2A Protocol Agent Card](${origin}/.well-known/agent-card.json)
- [MCP Discovery Manifest](${origin}/.well-known/mcp.json)
- [OpenAPI 3.1 Specification](${origin}/openapi.json)
- Embeddable Widget: \`<script src="${origin}/widget.js" async></script>\`
- GitHub Action CI/CD Gate: \`uses: ijgc1020/ultrathink-api-gateway@main\`
- Streamable JSON-RPC 2.0 Remote MCP: \`POST ${origin}/mcp\`
- Official MCP Registry: \`io.github.ijgc1020/ultrathink-api-gateway\`
- Shopify App: https://app.eurocompliancestudio.com/app
- RapidAPI Hub & Pro Plans: ${RAPIDAPI_PRICING_URL}
- Apify Store: ${APIFY_URL}
`;
}
