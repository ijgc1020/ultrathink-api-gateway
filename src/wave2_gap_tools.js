/**
 * Wave-2 Reddit OSINT Gap-Breaker Suite (v2.7.0):
 * 1. /zugferd-pdf-extractor       — In-Browser ZUGFeRD / Factur-X Hybrid PDF Embedded-XML Extractor + Printable Invoice Viewer (Zero Upload)
 * 2. /woocommerce-ucp-generator   — Non-Shopify / WooCommerce / Custom Store /.well-known/ucp + agents.md + Server Config Generator
 * 3. /eu-gpsr-safety-generator    — EU GPSR Manufacturer / Responsible Person Safety Block Generator (HTML / Shopify Liquid / MD) + Recall Link
 * 4. /shopify-hts-csv-sanitizer   — In-Browser Shopify products_export.csv 10-Digit HTS Sanitizer & Zero-Strip Fixer + POST /v1/hts-csv-audit API
 */

import { generateUcpManifest } from './engines_ucp.js';

function escHtml(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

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
pre{background:#020617;border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;max-height:360px;font:12px ui-monospace,monospace;color:#7dd3fc}
.inv-paper{background:#ffffff;color:#0f172a;border-radius:10px;padding:24px;margin-top:14px}
.inv-paper table{width:100%;border-collapse:collapse;margin-top:12px} .inv-paper th,.inv-paper td{padding:8px;border-bottom:1px solid #cbd5e1;text-align:left;font-size:13px}
a{color:#7dd3fc}
@media print{body{background:#fff;color:#000}.no-print{display:none!important}.wrap{padding:0}.card{border:0;background:#fff;padding:0}}`;

/** Deterministic EU GPSR Manufacturer / Responsible Person Safety Block Generator (HTML, Shopify Liquid & Markdown). */
export function buildEuGpsrBlock({
  productName = 'Wireless Smart Sensor',
  sku = 'SKU-001',
  gtin = '',
  manufacturerName = 'Acme Manufacturing Inc.',
  manufacturerAddress = '100 Industrial Way, Austin, TX 78701, USA',
  manufacturerEmail = 'safety@manufacturer.example',
  euRpName = 'EU Authorized Rep GmbH',
  euRpAddress = 'Friedrichstrasse 123, 10117 Berlin, Germany',
  euRpEmail = 'gpsr@eurep.example',
  warnings = 'Keep away from children under 3 years. Read included user manual before use. CE marked.',
  ageGrade = '3+ years / General consumer use',
}) {
  const clean = (s, max = 220) => String(s ?? '').trim().slice(0, max);
  const p = {
    productName: clean(productName, 140),
    sku: clean(sku, 64),
    gtin: clean(gtin, 32).replace(/[^0-9A-Za-z-]/g, ''),
    manufacturerName: clean(manufacturerName, 140),
    manufacturerAddress: clean(manufacturerAddress, 240),
    manufacturerEmail: clean(manufacturerEmail, 140),
    euRpName: clean(euRpName, 140),
    euRpAddress: clean(euRpAddress, 240),
    euRpEmail: clean(euRpEmail, 140),
    warnings: clean(warnings, 600),
    ageGrade: clean(ageGrade, 120),
  };
  const missing = [];
  if (!p.manufacturerName || !p.manufacturerAddress || !p.manufacturerEmail) missing.push('GPSR Art. 9(5)-(6): Manufacturer name, postal address & electronic contact required.');
  if (!p.euRpName || !p.euRpAddress || !p.euRpEmail) missing.push('GPSR Art. 16 & Art. 19: EU Responsible Person name, EU postal address & electronic contact required for non-EU manufacturers.');
  if (!p.warnings) missing.push('GPSR Art. 19(d): Clear safety warnings / instructions in destination EU language(s) required.');

  const html = `<section class="eu-gpsr-compliance" aria-label="EU GPSR Product Safety Information" style="border:1px solid #cbd5e1;border-radius:10px;padding:16px;font-family:system-ui,sans-serif;font-size:13px;line-height:1.5">
  <h3 style="margin:0 0 8px;font-size:15px">EU Product Safety Information (Regulation (EU) 2023/988 — GPSR)</h3>
  <p style="margin:4px 0"><strong>Product / Identifier:</strong> ${escHtml(p.productName)}${p.sku ? ` (SKU: ${escHtml(p.sku)})` : ''}${p.gtin ? ` · GTIN/EAN: ${escHtml(p.gtin)}` : ''}</p>
  <p style="margin:4px 0"><strong>Manufacturer:</strong> ${escHtml(p.manufacturerName)}, ${escHtml(p.manufacturerAddress)} · Contact: <a href="mailto:${escHtml(p.manufacturerEmail)}">${escHtml(p.manufacturerEmail)}</a></p>
  <p style="margin:4px 0"><strong>EU Responsible Person (Art. 16 GPSR):</strong> ${escHtml(p.euRpName)}, ${escHtml(p.euRpAddress)} · Contact: <a href="mailto:${escHtml(p.euRpEmail)}">${escHtml(p.euRpEmail)}</a></p>
  <p style="margin:4px 0"><strong>Target Age / Usage:</strong> ${escHtml(p.ageGrade)}</p>
  <p style="margin:6px 0 0"><strong>Safety Warnings &amp; Instructions:</strong> ${escHtml(p.warnings)}</p>
</section>`;

  const shopifyLiquid = `{% comment %} EU GPSR Art. 19 Storefront Safety Block — EuroCompliance Studio {% endcomment %}
<details class="eu-gpsr-block" style="margin:14px 0;padding:12px;border:1px solid #e2e8f0;border-radius:8px">
  <summary style="font-weight:700;cursor:pointer">EU Product Safety &amp; GPSR Compliance Information</summary>
  <div style="margin-top:8px;font-size:13px;line-height:1.5">
    <p><strong>Product:</strong> {{ product.title | escape }} {% if product.selected_or_first_available_variant.sku != blank %}(SKU: {{ product.selected_or_first_available_variant.sku | escape }}){% endif %} {% if product.selected_or_first_available_variant.barcode != blank %}· GTIN: {{ product.selected_or_first_available_variant.barcode | escape }}{% endif %}</p>
    <p><strong>Manufacturer:</strong> ${escHtml(p.manufacturerName)}, ${escHtml(p.manufacturerAddress)} (${escHtml(p.manufacturerEmail)})</p>
    <p><strong>EU Responsible Person:</strong> ${escHtml(p.euRpName)}, ${escHtml(p.euRpAddress)} (${escHtml(p.euRpEmail)})</p>
    <p><strong>Safety Warnings:</strong> ${escHtml(p.warnings)}</p>
  </div>
</details>`;

  const markdown = `### EU Product Safety Information (GPSR Regulation (EU) 2023/988)\n- **Product:** ${p.productName}${p.sku ? ` (SKU: ${p.sku})` : ''}${p.gtin ? ` · GTIN/EAN: ${p.gtin}` : ''}\n- **Manufacturer:** ${p.manufacturerName}, ${p.manufacturerAddress} (${p.manufacturerEmail})\n- **EU Responsible Person (Art. 16):** ${p.euRpName}, ${p.euRpAddress} (${p.euRpEmail})\n- **Age / Use:** ${p.ageGrade}\n- **Safety Warnings:** ${p.warnings}`;

  return {
    compliant_checklist: missing.length === 0,
    missing_fields: missing,
    fields: p,
    recall_check_url: p.gtin ? `https://api.eurocompliancestudio.com/v1/global-recalls?gtin=${encodeURIComponent(p.gtin)}` : 'https://eurocompliancestudio.com/gpsr-recall-checker',
    snippet_html: html,
    snippet_shopify_liquid: shopifyLiquid,
    snippet_markdown: markdown,
  };
}

/** Generate Non-Shopify / WooCommerce / Custom Store /.well-known/ucp + agents.md + Server Config Bundle. */
export function buildWooCommerceUcpBundle({ storeUrl = 'https://your-woo-store.com', storeName = 'My WooCommerce Store', platform = 'woocommerce' }) {
  const cleanOrigin = String(storeUrl || 'https://your-woo-store.com').trim().replace(/\/+$/, '');
  const safeOrigin = /^https?:\/\//i.test(cleanOrigin) ? cleanOrigin : `https://${cleanOrigin}`;
  const ucpManifest = generateUcpManifest(safeOrigin);
  const agentsMd = `# ${storeName} — AI Shopping & Agent Access Policy\n\n- **Storefront:** ${safeOrigin}\n- **Platform:** ${platform}\n- **Google UCP Manifest:** ${safeOrigin}/.well-known/ucp\n- **AI Discovery Index:** ${safeOrigin}/llms.txt\n- **Product Feed / Catalog:** ${safeOrigin}/wp-json/wc/store/v1/products\n- **Allowed Crawlers:** OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended\n`;
  const robotsSnippet = `User-agent: OAI-SearchBot\nAllow: /\nUser-agent: GPTBot\nAllow: /\nUser-agent: ClaudeBot\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\nUser-agent: Google-Extended\nAllow: /\n\n# Agentic Commerce Discovery\nLLMS-Txt: ${safeOrigin}/llms.txt\n`;
  const wordpressPhp = `<?php\n// Add to wp-content/themes/your-theme/functions.php (or Code Snippets plugin)\nadd_action('init', function () {\n  if (isset($_SERVER['REQUEST_URI']) && parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/.well-known/ucp') {\n    header('Content-Type: application/json; charset=utf-8');\n    header('Access-Control-Allow-Origin: *');\n    header('Cache-Control: public, max-age=3600');\n    readfile(ABSPATH . '.well-known/ucp.json');\n    exit;\n  }\n});\n`;
  const nginxConf = `location = /.well-known/ucp {\n  default_type application/json;\n  add_header Access-Control-Allow-Origin "*";\n  add_header Cache-Control "public, max-age=3600";\n  alias /var/www/html/.well-known/ucp.json;\n}\n`;
  return {
    store_url: safeOrigin,
    store_name: String(storeName || 'Store').slice(0, 120),
    platform: String(platform || 'woocommerce').slice(0, 40),
    ucp_manifest: ucpManifest,
    agents_md: agentsMd,
    robots_txt_snippet: robotsSnippet,
    wordpress_functions_php: wordpressPhp,
    nginx_location_block: nginxConf,
    verify_url: `https://eurocompliancestudio.com/ucp-validator?url=${encodeURIComponent(safeOrigin)}`,
  };
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQ = !inQ;
      }
    } else if (ch === ',' && !inQ) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function csvEscape(val) {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Audit & Sanitize a Shopify products_export.csv for 10-digit HTS truncation & stripped leading zeros (r/shopify 1wy8gas). */
export function auditAndSanitizeShopifyHtsCsv(rawCsv) {
  const text = String(rawCsv || '').trim();
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { valid: false, error: 'Supply a CSV with header row and at least 1 product row.', rows_checked: 0, issues: [] };
  }
  const headers = parseCsvLine(lines[0]);
  const lower = headers.map((h) => h.trim().toLowerCase());
  const hsIdx = lower.findIndex((h) => /harmonized|hts|hs[\s_-]*code|tariff/.test(h));
  const titleIdx = lower.findIndex((h) => /^title$|product/.test(h));
  const skuIdx = lower.findIndex((h) => /sku|handle/.test(h));
  if (hsIdx < 0) {
    return {
      valid: false,
      error: 'No HTS / Harmonized System Code column found (expected e.g. "Variant HS Code", "HTS Code", or "Harmonized System Code").',
      headers,
      rows_checked: 0,
      issues: [],
    };
  }

  const issues = [];
  const fixedLines = [headers.map(csvEscape).join(',')];
  let autoFixedZeroStrips = 0;
  let truncated6Digit = 0;
  let valid10Digit = 0;
  let emptyCodes = 0;

  for (let i = 1; i < lines.length && i <= 2000; i++) {
    const cols = parseCsvLine(lines[i]);
    while (cols.length < headers.length) cols.push('');
    const rawHs = String(cols[hsIdx] || '').trim();
    const digits = rawHs.replace(/\D/g, '');
    const label = (titleIdx >= 0 && cols[titleIdx]) || (skuIdx >= 0 && cols[skuIdx]) || `Row ${i + 1}`;

    if (!digits) {
      emptyCodes += 1;
      issues.push({ row: i + 1, item: label, original: rawHs, severity: 'warn', code: 'HTS-MISSING', message: 'Missing HS/HTS code — customs brokerage or Shopify Duty calc may fail.' });
    } else if (digits.length === 9) {
      const fixed = `0${digits}`;
      cols[hsIdx] = `${fixed.slice(0, 4)}.${fixed.slice(4, 6)}.${fixed.slice(6)}`;
      autoFixedZeroStrips += 1;
      issues.push({ row: i + 1, item: label, original: rawHs, fixed: cols[hsIdx], severity: 'error', code: 'SHOPIFY-CSV-ZERO-STRIP', message: `Excel/Shopify CSV stripped leading zero (${rawHs} -> ${cols[hsIdx]}). Auto-restored!` });
    } else if (digits.length === 6) {
      truncated6Digit += 1;
      issues.push({ row: i + 1, item: label, original: rawHs, severity: 'error', code: 'HTS-6-DIGIT-TRUNCATED', message: `Only 6 digits (${rawHs}) — US CBP / Section 301 requires full 10-digit USITC code.` });
    } else if (digits.length === 10) {
      valid10Digit += 1;
      cols[hsIdx] = `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6)}`;
    } else {
      issues.push({ row: i + 1, item: label, original: rawHs, severity: 'warn', code: 'HTS-BAD-LENGTH', message: `Unexpected ${digits.length}-digit code (${rawHs}); verify 10-digit USITC / UK HMRC classification.` });
    }
    fixedLines.push(cols.map(csvEscape).join(','));
  }

  return {
    valid: truncated6Digit === 0 && autoFixedZeroStrips === 0,
    hs_column: headers[hsIdx],
    rows_checked: Math.min(lines.length - 1, 2000),
    valid_10_digit_count: valid10Digit,
    auto_fixed_zero_strips: autoFixedZeroStrips,
    truncated_6_digit_count: truncated6Digit,
    missing_hts_count: emptyCodes,
    issues: issues.slice(0, 200),
    sanitized_csv: fixedLines.join('\n'),
  };
}

/** Render interactive HTML pages for all 4 Wave-2 Reddit OSINT Gap-Breaker tools. */
export function renderWave2GapToolHtml(origin, key) {
  if (key === 'zugferd-pdf') {
    const title = 'Free ZUGFeRD & Factur-X Hybrid PDF XML Extractor + Printable Viewer (Zero Upload) | EuroCompliance Studio';
    const desc = 'Drop any ZUGFeRD 2.3 or Factur-X PDF/A-3 invoice in your browser to extract the hidden embedded XML 100% locally (DecompressionStream), validate EN 16931 BR-* rules, print a clean invoice & export DATEV EXTF CSV.';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/zugferd-pdf-extractor"/><style>${SHARED_CSS}</style></head><body><div class="wrap">
<div class="row no-print" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · 100% CLIENT-SIDE PDF/A-3 XML EXTRACTOR</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/xrechnung-viewer">XRechnung Viewer</a><a class="btn" href="/factur-x-validateur">Factur-X FR</a></div></div>
<h1 class="no-print">ZUGFeRD / Factur-X Hybrid PDF XML Extractor &amp; Printable Invoice Viewer</h1>
<p class="sub no-print">Extracts hidden <code>factur-x.xml</code> / <code>zugferd-invoice.xml</code> / <code>xrechnung.xml</code> streams directly from PDF/A-3 files <strong>inside your browser</strong> (zero file upload for PDF bytes!), validates EN 16931 compliance, renders a print-ready human-readable invoice, and exports DATEV EXTF CSV + EPC GiroCode.</p>
<div class="card no-print"><div class="row">
  <input type="file" id="pdfIn" accept=".pdf,.xml" onchange="handleDropFile(this)"/>
  <button class="pri" onclick="validateExtracted()">Validate Extracted XML (EN 16931)</button>
  <button onclick="window.print()">Print / Save Clean PDF</button>
  <button onclick="dlXml()">Download Extracted XML</button>
  <button onclick="dlDatev()">Download DATEV CSV</button>
</div><div id="status" style="margin-top:10px;color:#38bdf8;font-size:13px">Select any ZUGFeRD / Factur-X PDF or raw XRechnung XML file above...</div>
<textarea id="xmlBox" style="margin-top:10px" placeholder="Extracted XML appears here (or paste raw UBL/CII XML directly)..."></textarea></div>
<div id="preview"></div>
<pre id="rawOut" class="no-print" style="margin-top:12px">Validation output appears here...</pre>
</div><script>
let lastXml='', lastDatev='';
function esc(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
async function inflateBytes(u8){
  if(typeof DecompressionStream==='undefined') return null;
  for(const fmt of ['deflate','deflate-raw']){
    try{
      const ds=new DecompressionStream(fmt);
      const w=ds.writable.getWriter();w.write(u8);w.close();
      const buf=await new Response(ds.readable).arrayBuffer();
      return new TextDecoder('utf-8',{fatal:false}).decode(buf);
    }catch{}
  }
  return null;
}
async function extractXmlFromPdfBytes(buf){
  const u8=new Uint8Array(buf);
  const latin=new TextDecoder('latin1').decode(u8);
  const direct=latin.match(/<\\?xml[\\s\\S]{20,250000}?(?:CrossIndustryInvoice|Invoice)>/i);
  if(direct) return direct[0];
  let pos=0;
  while(pos<latin.length){
    const sIdx=latin.indexOf('stream',pos);
    if(sIdx<0) break;
    let start=sIdx+6;
    if(latin[start]==='\\r'&&latin[start+1]==='\\n') start+=2;
    else if(latin[start]==='\\n'||latin[start]==='\\r') start+=1;
    const eIdx=latin.indexOf('endstream',start);
    if(eIdx<0) break;
    const slice=u8.subarray(start,eIdx);
    const txt=await inflateBytes(slice);
    if(txt&&(/CrossIndustryInvoice|urn:oasis:names:specification:ubl|EN16931|factur-x|zugferd/i.test(txt))){
      const i0=txt.indexOf('<');return i0>=0?txt.slice(i0).trim():txt.trim();
    }
    pos=eIdx+9;
  }
  return '';
}
async function handleDropFile(el){
  const f=el.files&&el.files[0];if(!f)return;
  const st=document.getElementById('status');
  st.textContent='Inspecting '+f.name+' locally in browser...';
  const buf=await f.arrayBuffer();
  let xml='';
  if(/\\.xml$/i.test(f.name)){xml=new TextDecoder('utf-8').decode(buf);}
  else{xml=await extractXmlFromPdfBytes(buf);}
  if(!xml){st.textContent='No embedded Factur-X / ZUGFeRD XML stream found in '+f.name+'. (Is it a plain PDF without PDF/A-3 XML attachment?)';return;}
  lastXml=xml;document.getElementById('xmlBox').value=xml;
  st.textContent='✓ Extracted '+xml.length+' bytes of embedded e-invoice XML locally from '+f.name+'! Validating EN 16931...';
  await validateExtracted();
}
async function validateExtracted(){
  const xml=document.getElementById('xmlBox').value.trim();if(!xml)return;
  lastXml=xml;
  const r=await fetch('/v1/compliance-validate?mode=einvoice',{method:'POST',body:xml});
  const j=await r.json();const d=j&&j.data&&j.data[0];
  document.getElementById('rawOut').textContent=JSON.stringify(d||j,null,2);
  if(!d||!d.invoice)return;
  lastDatev=d.datev_extf_csv||'';
  const inv=d.invoice;
  document.getElementById('preview').innerHTML='<div class="inv-paper"><div style="display:flex;justify-content:space-between"><div><h2 style="margin:0">'+esc(inv.seller_name||'Seller')+'</h2><div>VAT: '+esc(inv.seller_vat||'-')+'</div></div><div style="text-align:right"><strong style="font-size:18px">INVOICE '+esc(inv.invoice_number||'-')+'</strong><div>Date: '+esc(inv.issue_date||'-')+'</div><div>Status: <strong style="color:'+(d.valid?'#059669':'#dc2626')+'">'+(d.valid?'EN 16931 VALID':'ERRORS FOUND')+'</strong></div></div></div><hr/><div><strong>Bill To:</strong> '+esc(inv.buyer_name||'-')+' · Ref: '+esc(inv.buyer_reference||'-')+'</div><table><thead><tr><th>Net Amount</th><th>VAT / Tax</th><th>Gross Payable</th><th>IBAN</th></tr></thead><tbody><tr><td>'+esc(inv.net_amount)+' '+esc(inv.currency)+'</td><td>'+esc(inv.tax_amount)+' '+esc(inv.currency)+'</td><td><strong>'+esc(inv.payable_amount)+' '+esc(inv.currency)+'</strong></td><td>'+esc(inv.iban||'-')+'</td></tr></tbody></table></div>';
}
function dlXml(){if(!lastXml)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lastXml],{type:'application/xml'}));a.download='extracted_einvoice.xml';a.click();}
function dlDatev(){if(!lastDatev)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lastDatev],{type:'text/csv'}));a.download='DATEV_EXTF.csv';a.click();}
</script></body></html>`;
  }

  if (key === 'woo-ucp') {
    const title = 'Free WooCommerce & Custom Store Google UCP (/.well-known/ucp) Generator | EuroCompliance Studio';
    const desc = 'Generate a production 2026-08-25 /.well-known/ucp manifest, agents.md, robots.txt AI-bot config, WordPress PHP snippet & Nginx config for WooCommerce, Magento, and custom ecommerce stores.';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/woocommerce-ucp-generator"/><style>${SHARED_CSS}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · NON-SHOPIFY GOOGLE UCP STARTER PACK</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/ucp-validator">UCP Validator</a><a class="btn" href="/ucp-leaderboard">Top 30 Leaderboard</a></div></div>
<h1>WooCommerce &amp; Custom Store Google UCP (<code>/.well-known/ucp</code>) Generator</h1>
<p class="sub">Shopify enabled Google UCP natively for Plus stores, leaving WooCommerce, Magento &amp; headless stores behind. Generate your ready-to-deploy <strong><code>/.well-known/ucp</code></strong> JSON, <strong><code>agents.md</code></strong>, <strong>WordPress PHP router</strong>, and <strong>Nginx config</strong> in 1 click.</p>
<div class="card"><div class="row" style="margin-bottom:10px">
  <input id="uIn" value="https://your-woo-store.com" placeholder="https://yourstore.com" style="flex:1;min-width:220px"/>
  <input id="nIn" value="My Independent Store" placeholder="Store Name" style="min-width:180px"/>
  <select id="pIn"><option value="woocommerce">WooCommerce / WordPress</option><option value="nextjs">Next.js / Headless</option><option value="magento">Magento / Adobe Commerce</option><option value="custom">Custom / Nginx</option></select>
  <button class="pri" onclick="genUcp()">Generate Full UCP Pack</button>
  <a class="btn" href="/downloads/ultrathink-google-ucp-geo.php" download="ultrathink-google-ucp-geo.php">⬇ Download WordPress Plugin (.php)</a>
</div><pre id="out">Click "Generate Full UCP Pack" to create your /.well-known/ucp manifest + server routing code...</pre></div>
</div><script>
async function genUcp(){
  const qs=new URLSearchParams({url:document.getElementById('uIn').value,name:document.getElementById('nIn').value,platform:document.getElementById('pIn').value});
  const r=await fetch('/v1/woo-ucp-pack?'+qs);const j=await r.json();const d=j&&j.data&&j.data[0];
  document.getElementById('out').textContent='=== 1. /.well-known/ucp (JSON) ===\\n'+JSON.stringify(d.ucp_manifest,null,2)+'\\n\\n=== 2. WORDPRESS functions.php ROUTER ===\\n'+d.wordpress_functions_php+'\\n=== 3. NGINX CONFIG ===\\n'+d.nginx_location_block+'\\n=== 4. agents.md ===\\n'+d.agents_md+'\\n=== 5. robots.txt AI SHOPPING ALLOW ===\\n'+d.robots_txt_snippet;
}
</script></body></html>`;
  }

  if (key === 'eu-gpsr') {
    const title = 'Free EU GPSR Storefront Safety Block & Shopify Liquid Generator (Reg. 2023/988) | EuroCompliance Studio';
    const desc = 'Generate EU GPSR Article 19 manufacturer, EU Responsible Person & product safety warning blocks in clean HTML, Shopify Liquid, and Markdown — zero signup, plus live EU/FR/US GTIN recall check.';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/eu-gpsr-safety-generator"/><style>${SHARED_CSS}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · EU GPSR (REG. 2023/988) GENERATOR</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/gpsr-recall-checker">Live GTIN Recall Checker</a></div></div>
<h1>Free EU GPSR Storefront Safety Block &amp; Shopify Liquid Generator</h1>
<p class="sub">Stop paying €165/SKU for boilerplate safety disclosures. Generate clean <strong>EU GPSR Art. 19</strong> product safety blocks (Manufacturer + EU Responsible Person + Warnings) as copy-paste <strong>HTML</strong>, <strong>Shopify Liquid</strong>, and <strong>Markdown</strong>.</p>
<div class="card"><div class="row" style="margin-bottom:8px">
  <input id="pName" value="Ceramic Travel Mug 350ml" placeholder="Product Name" style="flex:1;min-width:190px"/>
  <input id="pSku" value="MUG-350-BLK" placeholder="SKU" style="width:140px"/>
  <input id="pGtin" value="3256220001234" placeholder="GTIN / EAN (optional)" style="width:170px"/>
</div><div class="row" style="margin-bottom:8px">
  <input id="mName" value="Acme Goods LLC" placeholder="Manufacturer Name" style="flex:1;min-width:180px"/>
  <input id="mAddr" value="100 Main St, Austin, TX 78701, USA" placeholder="Manufacturer Postal Address" style="flex:2;min-width:240px"/>
  <input id="mMail" value="safety@acmegoods.example" placeholder="Manufacturer Email" style="min-width:180px"/>
</div><div class="row" style="margin-bottom:8px">
  <input id="rName" value="EU Compliance Rep GmbH" placeholder="EU Responsible Person Name" style="flex:1;min-width:180px"/>
  <input id="rAddr" value="Friedrichstrasse 123, 10117 Berlin, Germany" placeholder="EU Responsible Person Address" style="flex:2;min-width:240px"/>
  <input id="rMail" value="gpsr@eurep.example" placeholder="EU RP Email" style="min-width:180px"/>
</div><textarea id="pWarn" style="min-height:70px">Wash before first use. Not microwave safe. Keep hot liquids away from children.</textarea>
<div class="row" style="margin-top:10px"><button class="pri" onclick="genGpsr()">Generate GPSR HTML + Shopify Liquid</button><button onclick="copyLiq()">Copy Shopify Liquid</button></div>
<pre id="out" style="margin-top:12px">Click "Generate GPSR HTML + Shopify Liquid"...</pre></div>
</div><script>
let lastLiq='';
async function genGpsr(){
  const body={productName:document.getElementById('pName').value,sku:document.getElementById('pSku').value,gtin:document.getElementById('pGtin').value,manufacturerName:document.getElementById('mName').value,manufacturerAddress:document.getElementById('mAddr').value,manufacturerEmail:document.getElementById('mMail').value,euRpName:document.getElementById('rName').value,euRpAddress:document.getElementById('rAddr').value,euRpEmail:document.getElementById('rMail').value,warnings:document.getElementById('pWarn').value};
  const r=await fetch('/v1/gpsr-generator',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json();const d=j&&j.data&&j.data[0];lastLiq=d.snippet_shopify_liquid||'';
  document.getElementById('out').textContent='=== SHOPIFY LIQUID SNIPPET ===\\n'+d.snippet_shopify_liquid+'\\n\\n=== UNIVERSAL HTML ===\\n'+d.snippet_html+'\\n\\n=== MARKDOWN ===\\n'+d.snippet_markdown+'\\n\\nRecall Check API: '+d.recall_check_url;
}
function copyLiq(){if(lastLiq&&navigator.clipboard)navigator.clipboard.writeText(lastLiq);}
</script></body></html>`;
  }

  const title = 'Free Shopify Bulk CSV 10-Digit HTS Code Sanitizer & Zero-Strip Fixer | EuroCompliance Studio';
  const desc = 'Upload Shopify products_export.csv to detect & auto-fix Excel stripped leading zeros (9-digit HTS -> 10-digit) and flag 6-digit truncated HS codes before US CBP / Section 301 duty errors hit checkout.';
  const sampleCsv = 'Handle,Title,Variant SKU,Variant HS Code\nleather-tote,Leather Tote Bag,TOTE-01,420222150\ncotton-tee,Organic Cotton Tee,TEE-02,610910\nlaptop-sleeve,Padded Laptop Sleeve,SLV-03,8471.30.0100';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title><meta name="description" content="${desc}"/><link rel="canonical" href="${origin}/shopify-hts-csv-sanitizer"/><style>${SHARED_CSS}</style></head><body><div class="wrap">
<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · SHOPIFY BULK HTS CSV SANITIZER</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/us-import-duty-calculator">US Duty Calculator</a></div></div>
<h1>Shopify Bulk <code>products_export.csv</code> 10-Digit HTS Code Sanitizer</h1>
<p class="sub">Excel and CSV editors silently strip leading zeros from 10-digit HTS codes (e.g. <code>0420.22.2150 → 420222150</code>) and truncate to 6 digits, breaking Shopify Markets duty calculation. Upload or paste your CSV to audit &amp; auto-restore clean 10-digit HTS codes in 1 click.</p>
<div class="card"><div class="row" style="margin-bottom:10px">
  <input type="file" accept=".csv,.txt" onchange="loadCsv(this)"/>
  <button class="pri" onclick="runAudit()">Audit &amp; Sanitize HTS CSV</button>
  <button onclick="dlCsv()">Download Clean Shopify CSV</button>
</div><textarea id="csvIn">${escHtml(sampleCsv)}</textarea>
<pre id="out" style="margin-top:12px">Click "Audit &amp; Sanitize HTS CSV" to scan for zero-strips &amp; 6-digit truncations...</pre></div>
</div><script>
let cleanCsv='';
function loadCsv(el){const f=el.files&&el.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{document.getElementById('csvIn').value=String(r.result||'');};r.readAsText(f);}
async function runAudit(){
  const r=await fetch('/v1/hts-csv-audit',{method:'POST',body:document.getElementById('csvIn').value});
  const j=await r.json();const d=j&&j.data&&j.data[0];cleanCsv=d.sanitized_csv||'';
  document.getElementById('out').textContent=JSON.stringify({rows_checked:d.rows_checked,valid_10_digit_count:d.valid_10_digit_count,auto_fixed_zero_strips:d.auto_fixed_zero_strips,truncated_6_digit_count:d.truncated_6_digit_count,missing_hts_count:d.missing_hts_count,issues:d.issues},null,2);
}
function dlCsv(){if(!cleanCsv)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([cleanCsv],{type:'text/csv'}));a.download='shopify_hts_sanitized.csv';a.click();}
</script></body></html>`;
}
