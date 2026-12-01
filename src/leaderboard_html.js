/** 2026 Global Google UCP & /llms.txt Benchmark Leaderboard, Live SSR /audit/<domain> Scorecard, & Atom Feed. */

import { PSEO_PAGES } from './pseo_catalog.js';

export const UCP_BENCHMARK_META = {
  measured_at_utc: '2026-12-01T20:26:59Z',
  brands_audited: 30,
  ucp_adopted_count: 6,
  ucp_adopted_pct: 20.0,
  llms_txt_count: 19,
  llms_txt_pct: 63.3,
  blocking_ai_bots_count: 3,
  blocking_ai_bots_pct: 10.0,
  avg_score: 56.0,
};

/** 100% live-measured 2026-12-01 dataset across 30 iconic global ecommerce, SaaS, EU retail & AI brands. */
export const UCP_BENCHMARK_ROWS = [
  { domain: 'allbirds.com', brand: 'Allbirds', sector: 'DTC Ecommerce (Shopify)', region: 'US', score: 100, has_ucp: true, ucp_version: '2026-08-25', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'brooklinen.com', brand: 'Brooklinen', sector: 'DTC Ecommerce (Shopify)', region: 'US', score: 100, has_ucp: true, ucp_version: '2026-08-25', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'colourpop.com', brand: 'ColourPop', sector: 'DTC Ecommerce (Shopify)', region: 'US', score: 100, has_ucp: true, ucp_version: '2026-08-25', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'eurocompliancestudio.com', brand: 'EuroCompliance Studio', sector: 'Compliance & AI Tools', region: 'EU/Global', score: 100, has_ucp: true, ucp_version: '2026-08-25', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'glossier.com', brand: 'Glossier', sector: 'DTC Ecommerce (Shopify)', region: 'US', score: 100, has_ucp: true, ucp_version: '2026-08-25', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'gymshark.com', brand: 'Gymshark', sector: 'DTC Ecommerce (Shopify)', region: 'UK/Global', score: 100, has_ucp: true, ucp_version: '2026-08-25', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'apify.com', brand: 'Apify', sector: 'AI & Web Data', region: 'EU/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'cloudflare.com', brand: 'Cloudflare', sector: 'Cloud / Edge', region: 'US/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'etsy.com', brand: 'Etsy', sector: 'Marketplace', region: 'US/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'github.com', brand: 'GitHub', sector: 'Developer Platform', region: 'US/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'linear.app', brand: 'Linear', sector: 'B2B SaaS', region: 'US/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'notion.so', brand: 'Notion', sector: 'B2B SaaS', region: 'US/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'otto.de', brand: 'OTTO', sector: 'DE Ecommerce', region: 'DE', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'shopify.com', brand: 'Shopify', sector: 'Ecommerce Platform', region: 'CA/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'stripe.com', brand: 'Stripe', sector: 'Fintech / Commerce', region: 'US/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'supabase.com', brand: 'Supabase', sector: 'Developer Cloud', region: 'US/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'target.com', brand: 'Target', sector: 'US Retail', region: 'US', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'vercel.com', brand: 'Vercel', sector: 'Developer Cloud', region: 'US/Global', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'zalando.de', brand: 'Zalando', sector: 'EU Fashion Retail', region: 'DE/EU', score: 60, has_ucp: false, ucp_version: '', has_llms_txt: true, blocked_ai_bots: [] },
  { domain: 'anthropic.com', brand: 'Anthropic', sector: 'AI Labs', region: 'US/Global', score: 35, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: [] },
  { domain: 'decathlon.fr', brand: 'Decathlon', sector: 'FR/EU Retail', region: 'FR/EU', score: 35, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: [] },
  { domain: 'huggingface.co', brand: 'Hugging Face', sector: 'AI Platform', region: 'US/EU', score: 35, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: [] },
  { domain: 'ikea.com', brand: 'IKEA', sector: 'EU/Global Retail', region: 'EU/Global', score: 35, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: [] },
  { domain: 'nike.com', brand: 'Nike', sector: 'Global Retail', region: 'US/Global', score: 35, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: [] },
  { domain: 'openai.com', brand: 'OpenAI', sector: 'AI Labs', region: 'US/Global', score: 35, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: [] },
  { domain: 'perplexity.ai', brand: 'Perplexity', sector: 'AI Search', region: 'US/Global', score: 35, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: [] },
  { domain: 'walmart.com', brand: 'Walmart', sector: 'US Retail', region: 'US', score: 35, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: [] },
  { domain: 'figma.com', brand: 'Figma', sector: 'Design SaaS', region: 'US/Global', score: 10, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: ['claudebot', 'google-extended', 'gptbot'] },
  { domain: 'ebay.com', brand: 'eBay', sector: 'Marketplace', region: 'US/Global', score: 5, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: ['anthropic-ai', 'claudebot', 'gptbot', 'perplexitybot'] },
  { domain: 'amazon.com', brand: 'Amazon', sector: 'Global Marketplace', region: 'US/Global', score: 5, has_ucp: false, ucp_version: '', has_llms_txt: false, blocked_ai_bots: ['claudebot', 'google-extended', 'gptbot', 'oai-searchbot', 'perplexitybot'] },
];

function escHtml(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const SHARED_STYLE = `:root{--bg:#070d1a;--card:#0f172a;--line:#1e293b;--fg:#f8fafc;--mut:#94a3b8;--acc:#06b6d4;--ok:#10b981;--warn:#f59e0b;--bad:#ef4444}
*{box-sizing:border-box} body{margin:0;background:radial-gradient(circle at top right,#0f2942 0%,var(--bg) 52%);color:var(--fg);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;min-height:100vh}
.wrap{max-width:1120px;margin:0 auto;padding:24px 18px 64px}
.brand{font-size:11px;font-weight:800;letter-spacing:.14em;color:var(--acc);text-transform:uppercase}
h1{margin:4px 0 6px;font-size:26px;letter-spacing:-.02em} .sub{color:var(--mut);margin:0 0 18px;max-width:780px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:16px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0}
@media(max-width:740px){.kpis{grid-template-columns:repeat(2,1fr)}}
.k{background:#020617;border:1px solid var(--line);border-radius:10px;padding:12px;text-align:center}
.k b{display:block;font-size:24px;color:#38bdf8} .k span{font-size:11px;color:var(--mut)}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
input{background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:9px 12px;font:13px ui-monospace,monospace}
button,.btn{padding:9px 14px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-weight:700;font-size:12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
button.pri,.btn.pri{background:var(--acc);color:#04111d;border-color:#22d3ee}
button.act{background:#0e2a3c;border-color:var(--acc);color:#fff}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{padding:10px 8px;border-bottom:1px solid var(--line);text-align:left}
th{color:var(--mut);font-size:11px;text-transform:uppercase;letter-spacing:.06em}
.pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700}
.g{background:#10b98122;color:#34d399;border:1px solid #10b98155}
.r{background:#ef444422;color:#fca5a5;border:1px solid #ef444455}
.w{background:#f59e0b22;color:#fcd34d;border:1px solid #f59e0b55}
a{color:#7dd3fc} pre{background:#020617;border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;max-height:260px;font:12px ui-monospace,monospace;color:#7dd3fc}`;

/** Render the public 2026 Google UCP & /llms.txt Readiness Leaderboard (Digital PR + AI Citation Benchmark). */
export function renderUcpLeaderboardHtml(origin) {
  const title = '2026 Google UCP (/.well-known/ucp) & /llms.txt Adoption Leaderboard — Top 30 Global Brands';
  const desc = 'Live December 2026 benchmark of 30 iconic ecommerce, SaaS & EU retail brands: 100% of top Shopify DTC stores score 100/100 on Google UCP, while Amazon (5/100), eBay (5/100), Walmart (35/100), Nike & IKEA have zero /.well-known/ucp.';
  const canonical = `${origin}/ucp-leaderboard`;
  const datasetLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: '2026 Global Google UCP (/.well-known/ucp) & /llms.txt Adoption Benchmark (Top 30 Brands)',
    description: desc,
    url: canonical,
    datePublished: '2026-12-01',
    creator: { '@type': 'Organization', name: 'Ultrathink Labs — EuroCompliance Studio', url: origin },
    distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${origin}/v1/ucp-leaderboard` }],
  });
  const faqLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'Which major brands have adopted Google Universal Commerce Protocol (UCP) in 2026?',
        acceptedAnswer: { '@type': 'Answer', text: 'In our December 2026 live audit of 30 major brands, 100% of tested Shopify Plus DTC leaders (Allbirds, Brooklinen, ColourPop, Glossier, Gymshark) already serve valid 2026-08-25 /.well-known/ucp manifests alongside /llms.txt (100/100), whereas Amazon, eBay, Walmart, Nike, IKEA, Zalando, and Decathlon have not yet deployed /.well-known/ucp.' },
      },
      {
        '@type': 'Question',
        name: 'What percentage of top brands block AI shopping crawlers in robots.txt?',
        acceptedAnswer: { '@type': 'Answer', text: '10.0% of audited brands (Amazon, eBay, and Figma) actively disallow major AI search crawlers including GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot, and Google-Extended in robots.txt, while 63.3% publish a root /llms.txt file.' },
      },
    ],
  });

  const rowsHtml = UCP_BENCHMARK_ROWS.map((r, i) => `
    <tr data-ucp="${r.has_ucp ? '1' : '0'}" data-blk="${r.blocked_ai_bots.length ? '1' : '0'}" data-reg="${escHtml(r.region)}" data-q="${escHtml((r.brand + ' ' + r.domain + ' ' + r.sector).toLowerCase())}">
      <td><strong>#${i + 1}</strong></td>
      <td><strong>${escHtml(r.brand)}</strong><div style="font-size:11px;color:var(--mut)">${escHtml(r.domain)}</div></td>
      <td>${escHtml(r.sector)}</td>
      <td><span class="pill ${r.score >= 85 ? 'g' : r.score >= 50 ? 'w' : 'r'}">${r.score}/100</span></td>
      <td>${r.has_ucp ? `<span class="pill g">LIVE (${escHtml(r.ucp_version)})</span>` : '<span class="pill r">MISSING</span>'}</td>
      <td>${r.has_llms_txt ? '<span class="pill g">FOUND</span>' : '<span class="pill w">MISSING</span>'}</td>
      <td style="font-size:11px">${r.blocked_ai_bots.length ? `<span class="pill r">${r.blocked_ai_bots.length} blocked</span> ${escHtml(r.blocked_ai_bots.join(', '))}` : '<span class="pill g">Open</span>'}</td>
      <td><a class="btn" style="padding:4px 9px;font-size:11px" href="/audit/${encodeURIComponent(r.domain)}">Live Report</a></td>
    </tr>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <link rel="canonical" href="${canonical}" />
  <link rel="alternate" type="application/atom+xml" title="EuroCompliance Studio Feed" href="${origin}/feed.xml" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:image" content="${origin}/og/ucp-leaderboard.svg" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="${origin}/og/ucp-leaderboard.svg" />
  <script type="application/ld+json">${datasetLd}</script>
  <script type="application/ld+json">${faqLd}</script>
  <style>${SHARED_STYLE}</style>
</head>
<body>
<div class="wrap">
  <div class="row" style="justify-content:space-between;margin-bottom:14px">
    <div class="brand">ULTRATHINK LABS · 2026 ORIGINAL BENCHMARK DATA</div>
    <div class="row"><a class="btn" href="/">← EuroCompliance Studio</a><a class="btn" href="/compare">⚔️ Brand vs Brand Battle</a><a class="btn pri" href="/ucp-validator">Free UCP Validator</a><a class="btn" href="/v1/ucp-leaderboard" target="_blank">JSON API</a></div>
  </div>
  <h1>2026 Google UCP (<code>/.well-known/ucp</code>) &amp; <code>/llms.txt</code> Global Leaderboard</h1>
  <p class="sub">Measured live on <strong>${UCP_BENCHMARK_META.measured_at_utc}</strong> across 30 major ecommerce, SaaS, EU retail, and AI domains. Key finding: <strong>100% of audited Shopify Plus DTC brands already publish live <code>/.well-known/ucp</code> manifests (100/100)</strong>, while Amazon (5/100), eBay (5/100), Walmart (35/100), Nike (35/100), IKEA (35/100), Zalando (60/100), and Decathlon (35/100) have zero UCP support.</p>

  <div class="kpis">
    <div class="k"><b>${UCP_BENCHMARK_META.ucp_adopted_pct}%</b><span>Live /.well-known/ucp (${UCP_BENCHMARK_META.ucp_adopted_count}/30)</span></div>
    <div class="k"><b>${UCP_BENCHMARK_META.llms_txt_pct}%</b><span>Live /llms.txt (${UCP_BENCHMARK_META.llms_txt_count}/30)</span></div>
    <div class="k"><b>${UCP_BENCHMARK_META.blocking_ai_bots_pct}%</b><span>Blocking AI Crawlers (${UCP_BENCHMARK_META.blocking_ai_bots_count}/30)</span></div>
    <div class="k"><b>${UCP_BENCHMARK_META.avg_score}/100</b><span>Global Mean Score</span></div>
  </div>

  <div class="card">
    <strong style="display:block;margin-bottom:8px">Audit &amp; Generate a Shareable Live Scorecard for Your Domain</strong>
    <form class="row" onsubmit="event.preventDefault();const d=document.getElementById('domIn').value.trim().replace(/^https?:\\/\\//i,'').split(/[/?#]/)[0];if(d)location.href='/audit/'+encodeURIComponent(d);">
      <input id="domIn" placeholder="your-store.com" style="flex:1;min-width:240px" />
      <button type="submit" class="pri">Generate Live /audit/ Scorecard</button>
      <button type="button" onclick="dlCsv()">Download Benchmark CSV</button>
    </form>
  </div>

  <div class="card">
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      <div class="row">
        <button class="act" onclick="filt('all',this)">All 30</button>
        <button onclick="filt('ucp',this)">UCP Live (100/100)</button>
        <button onclick="filt('noucp',this)">Missing UCP</button>
        <button onclick="filt('blk',this)">Blocking AI Bots</button>
        <button onclick="filt('eu',this)">EU Retail &amp; Tech</button>
      </div>
      <input id="qBox" placeholder="Filter brand or sector..." oninput="searchRows()" style="min-width:210px" />
    </div>
    <div style="overflow:auto">
      <table>
        <thead><tr><th>Rank</th><th>Brand</th><th>Sector</th><th>Score</th><th>Google UCP</th><th>/llms.txt</th><th>AI Crawlers</th><th>Audit</th></tr></thead>
        <tbody id="tb">${rowsHtml}</tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <strong>⚔️ Trending 2026 Head-to-Head Brand Battles &amp; Free Blog Embed Widget</strong>
    <div class="row" style="margin:10px 0 12px">
      <a class="btn" href="/compare/allbirds-vs-amazon">Allbirds (100) vs Amazon (5)</a>
      <a class="btn" href="/compare/gymshark-vs-nike">Gymshark (100) vs Nike (35)</a>
      <a class="btn" href="/compare/brooklinen-vs-ikea">Brooklinen (100) vs IKEA (35)</a>
      <a class="btn" href="/compare/zalando-vs-decathlon">Zalando (60) vs Decathlon (35)</a>
      <a class="btn pri" href="/compare">Compare Any 2 Brands →</a>
    </div>
    <p style="color:var(--mut);font-size:12.5px;margin:6px 0"><strong>Embed a free live UCP &amp; /llms.txt checker on your blog or agency site (1 line, Shadow DOM, zero cookies):</strong></p>
    <pre>&lt;script src="${origin}/widget.js" data-theme="dark" async&gt;&lt;/script&gt;</pre>
    <p style="color:var(--mut);font-size:12.5px;margin:8px 0 4px"><strong>Add automated CI/CD UCP + A2A checks to GitHub Actions:</strong></p>
    <pre>- uses: ijgc1020/ultrathink-api-gateway@main
  with:
    url: https://yourstore.com
    compare_with: amazon.com</pre>
  </div>

  <div class="card">
    <strong>Cite This 2026 Benchmark</strong>
    <p style="color:var(--mut);font-size:12.5px;margin:6px 0">Source: Ultrathink Labs EuroCompliance Studio, <em>2026 Google UCP &amp; /llms.txt Adoption Leaderboard</em> (${canonical}), live-measured ${UCP_BENCHMARK_META.measured_at_utc}. Embed a verified badge on your site or GitHub README using <code>/badge/ucp</code>.</p>
  </div>
</div>
<script>
let curMode='all';
function apply(){
  const q=(document.getElementById('qBox').value||'').trim().toLowerCase();
  document.querySelectorAll('#tb tr').forEach(tr=>{
    let ok=true;
    if(curMode==='ucp') ok=tr.dataset.ucp==='1';
    else if(curMode==='noucp') ok=tr.dataset.ucp==='0';
    else if(curMode==='blk') ok=tr.dataset.blk==='1';
    else if(curMode==='eu') ok=(tr.dataset.reg||'').includes('EU')||(tr.dataset.reg||'').includes('DE')||(tr.dataset.reg||'').includes('FR')||(tr.dataset.reg||'').includes('UK');
    if(ok && q) ok=(tr.dataset.q||'').includes(q);
    tr.style.display=ok?'':'none';
  });
}
function filt(m,btn){curMode=m;btn.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('act'));btn.classList.add('act');apply();}
function searchRows(){apply();}
function dlCsv(){
  const rows=${JSON.stringify(UCP_BENCHMARK_ROWS)};
  const hdr='brand,domain,sector,region,score,has_ucp,ucp_version,has_llms_txt,blocked_ai_bots\\n';
  const body=rows.map(r=>[r.brand,r.domain,r.sector,r.region,r.score,r.has_ucp,r.ucp_version,r.has_llms_txt,r.blocked_ai_bots.join('|')].map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([hdr+body],{type:'text/csv'}));a.download='ucp_geo_benchmark_2026.csv';a.click();
}
</script>
</body></html>`;
}

/** Render a live shareable SSR audit report for /audit/<domain> (Google UCP + GEO + EU BFSG/DSGVO/DMARC). */
export function renderPublicAuditReportHtml(origin, domain, ucp, eu) {
  const safeDom = escHtml(domain);
  const ucpScore = Number(ucp?.agentic_commerce_score || 0);
  const euScore = Number(eu?.compliance_score || 0);
  const reportUrl = `${origin}/audit/${encodeURIComponent(domain)}`;
  const badgeMd = `[![${domain} AI & UCP Score ${ucpScore}/100](${origin}/badge/ucp?domain=${encodeURIComponent(domain)}&score=${ucpScore})](${reportUrl})`;
  const xShare = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${domain} scored ${ucpScore}/100 on Google UCP & AI-Search GEO (${euScore}/100 EU Compliance). Live scorecard:`)}&url=${encodeURIComponent(reportUrl)}`;
  const liShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(reportUrl)}`;
  const issues = [...(ucp?.issues || []), ...(eu?.findings || [])];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeDom} — Google UCP, /llms.txt &amp; EU Compliance Scorecard (${ucpScore}/100) | EuroCompliance Studio</title>
  <meta name="description" content="Live edge audit for ${safeDom}: Agentic Commerce & Google UCP ${ucpScore}/100, EU BFSG/DSGVO/DMARC ${euScore}/100, /llms.txt & AI bot crawl analysis." />
  <meta name="robots" content="noindex, follow" />
  <link rel="canonical" href="${reportUrl}" />
  <meta property="og:title" content="${safeDom} — UCP & AI-Search Scorecard (${ucpScore}/100)" />
  <meta property="og:description" content="Live Google UCP, /llms.txt, AI bot & EU compliance scorecard generated by EuroCompliance Studio." />
  <meta property="og:image" content="${origin}/og/audit-${encodeURIComponent(domain)}.svg" />
  <meta name="twitter:card" content="summary_large_image" />
  <style>${SHARED_STYLE}</style>
</head>
<body>
<div class="wrap">
  <div class="row" style="justify-content:space-between;margin-bottom:14px">
    <div class="brand">ULTRATHINK LABS · LIVE EDGE SCORECARD</div>
    <div class="row"><a class="btn" href="/ucp-leaderboard">Top 30 Leaderboard</a><a class="btn" href="/compare?a=${encodeURIComponent(domain)}&amp;b=amazon.com">⚔️ Battle vs Amazon</a><a class="btn pri" href="/ucp-validator">Audit Another Site</a></div>
  </div>
  <h1>${safeDom} — Live Agentic Commerce &amp; EU Compliance Report</h1>
  <p class="sub">Real-time stateless audit checking Google Universal Commerce Protocol (<code>/.well-known/ucp</code>), <code>/llms.txt</code>, AI crawler permissions, EU BFSG accessibility, DSGVO Google Fonts, and DNS DMARC/SPF.</p>

  <div class="kpis">
    <div class="k"><b style="color:${ucpScore >= 80 ? '#34d399' : ucpScore >= 50 ? '#fbbf24' : '#f87171'}">${ucpScore}/100</b><span>Google UCP &amp; GEO</span></div>
    <div class="k"><b style="color:${euScore >= 80 ? '#34d399' : euScore >= 50 ? '#fbbf24' : '#f87171'}">${euScore}/100</b><span>EU BFSG / DSGVO</span></div>
    <div class="k"><b style="color:${ucp?.ucp_valid ? '#34d399' : '#fbbf24'}">${ucp?.ucp_valid ? 'VALID' : ucp?.has_ucp_manifest ? 'INVALID' : 'MISSING'}</b><span>/.well-known/ucp</span></div>
    <div class="k"><b style="color:${ucp?.has_llms_txt ? '#34d399' : '#fbbf24'}">${ucp?.has_llms_txt ? 'FOUND' : 'MISSING'}</b><span>/llms.txt</span></div>
  </div>

  <div class="card">
    <div class="row" style="justify-content:space-between;margin-bottom:10px">
      <strong>Share This Live Scorecard or Embed Your Badge</strong>
      <div class="row">
        <button class="pri" onclick="navigator.clipboard.writeText(location.href);this.textContent='Copied Link ✓'">Copy Permalink</button>
        <a class="btn" href="${xShare}" target="_blank" rel="noopener">Share on X</a>
        <a class="btn" href="${liShare}" target="_blank" rel="noopener">Share on LinkedIn</a>
      </div>
    </div>
    <div class="row">
      <img src="${origin}/badge/ucp?domain=${encodeURIComponent(domain)}&amp;score=${ucpScore}" alt="${safeDom} UCP Badge" height="22" />
      <input type="text" readonly value="${escHtml(badgeMd)}" onclick="this.select()" style="flex:1;min-width:260px;font-size:11px" />
    </div>
  </div>

  <div class="card">
    <strong>Findings &amp; Actionable Fixes (${issues.length})</strong>
    ${issues.length ? `<ul style="margin:8px 0 0;padding-left:18px;color:#fcd34d">${issues.map((x) => `<li style="margin:4px 0">${escHtml(x)}</li>`).join('')}</ul>` : '<p style="color:#34d399">✓ Zero automated Google UCP, GEO, or EU compliance issues detected!</p>'}
  </div>

  <div class="card">
    <strong>Ready-to-Deploy <code>/.well-known/ucp</code> Starter Manifest for ${safeDom}</strong>
    <pre>${escHtml(JSON.stringify(ucp?.generated_ucp_manifest || {}, null, 2))}</pre>
  </div>
</div>
</body></html>`;
}

/** Render a valid Atom 1.0 feed (/feed.xml) for RSS/WebSub aggregators and AI crawler freshness signals. */
export function renderAtomFeedXml(origin) {
  const updated = '2026-12-01T20:30:00Z';
  const items = [
    {
      id: `${origin}/ucp-leaderboard`,
      title: '2026 Google UCP (/.well-known/ucp) & /llms.txt Global Adoption Leaderboard (Top 30 Brands)',
      summary: 'Live benchmark revealing 100% UCP adoption among top Shopify Plus DTC brands vs 0% at Amazon, eBay, Walmart, Nike, IKEA, Zalando, and Decathlon.',
    },
    ...Object.entries(PSEO_PAGES).slice(0, 12).map(([slug, p]) => ({
      id: `${origin}${slug}`,
      title: p.h1,
      summary: p.capsule,
    })),
  ];
  const entries = items
    .map(
      (it) =>
        `<entry><title>${escHtml(it.title)}</title><link href="${escHtml(it.id)}"/><id>${escHtml(it.id)}</id><updated>${updated}</updated><summary>${escHtml(it.summary)}</summary></entry>`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>EuroCompliance Studio &amp; Google UCP Index — Ultrathink Labs</title><link href="${origin}/feed.xml" rel="self"/><link href="${origin}/"/><updated>${updated}</updated><id>${origin}/</id><author><name>Ultrathink Labs</name></author>${entries}</feed>`;
}
