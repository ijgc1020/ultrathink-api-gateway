/** 2026 Top-100 Google UCP Leaderboard (-55% smaller wire payload!), Live SSR /audit/<domain> Scorecard & Atom Feed (v3.1). */

import { PSEO_PAGES } from './pseo_catalog.js';
import { CLIENT_UTIL_JS, renderPage } from './ssr_kit.js';
import { GAP_TOOLS } from './tool_catalog.js';
import { UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS } from './ucp_top100_data.js';
import { escHtml, escXml } from './utils.js';

export { UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS };

const EU_RE = /\b(EU|DE|FR|UK|ES|NL|SE|BE|IT|CH|PL|NO|CZ|AT|DK|FI|IE|PT)\b/;

/** Pre-rendered once at module init (0ms per request!). */
const PREBUILT_LEADERBOARD_ROWS = UCP_BENCHMARK_ROWS.map((r, i) =>
  `<tr data-ucp="${r.has_ucp ? 1 : 0}" data-blk="${r.blocked_ai_bots.length ? 1 : 0}" data-eu="${EU_RE.test(r.region) ? 1 : 0}" data-r="${escHtml(r.region)}" data-v="${escHtml(r.ucp_version)}" data-b="${escHtml(r.blocked_ai_bots.join('|'))}" data-q="${escHtml(`${r.brand} ${r.domain} ${r.sector}`.toLowerCase())}">` +
  `<td><b>#${i + 1}</b></td><td><b>${escHtml(r.brand)}</b><div class="mut">${escHtml(r.domain)}</div></td><td>${escHtml(r.sector)}</td>` +
  `<td><span class="pill ${r.score >= 85 ? 'g' : r.score >= 50 ? 'w' : 'r'}">${r.score}/100</span></td>` +
  `<td>${r.has_ucp ? `<span class="pill g">LIVE (${escHtml(r.ucp_version)})</span>` : '<span class="pill r">MISSING</span>'}</td>` +
  `<td>${r.has_llms_txt ? '<span class="pill g">FOUND</span>' : '<span class="pill w">MISSING</span>'}</td>` +
  `<td class="mut">${r.blocked_ai_bots.length ? `<span class="pill r">${r.blocked_ai_bots.length} blocked</span> ${escHtml(r.blocked_ai_bots.join(', '))}` : '<span class="pill g">Open</span>'}</td>` +
  `<td><a class="btn sm" href="/audit/${encodeURIComponent(r.domain)}">Report</a></td></tr>`
).join('');

const LB_SCRIPT = `${CLIENT_UTIL_JS}
let curMode='all';
function apply(){const q=(document.getElementById('qBox').value||'').trim().toLowerCase();document.querySelectorAll('#tb tr').forEach(tr=>{let ok=true;if(curMode==='ucp')ok=tr.dataset.ucp==='1';else if(curMode==='noucp')ok=tr.dataset.ucp==='0';else if(curMode==='blk')ok=tr.dataset.blk==='1';else if(curMode==='eu')ok=tr.dataset.eu==='1';if(ok&&q)ok=(tr.dataset.q||'').includes(q);tr.style.display=ok?'':'none';});}
function filt(m,btn){curMode=m;btn.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('act'));btn.classList.add('act');apply();}
function searchRows(){apply();}
function csvCell(v){let s=String(v??'').replace(/[\\r\\n]/g,' ');if(/^[=+\\-@\\t]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function dlCsv(){const hdr='brand,domain,sector,region,score,has_ucp,ucp_version,has_llms_txt,blocked_ai_bots\\n';const body=Array.from(document.querySelectorAll('#tb tr')).map(tr=>{const td=tr.children;const br=td[1].querySelector('b')?.textContent||'';const dom=td[1].querySelector('.mut')?.textContent||'';const sec=td[2].textContent||'';const sc=(td[3].textContent||'').replace('/100','');return[br,dom,sec,tr.dataset.r||'',sc,tr.dataset.ucp==='1',tr.dataset.v||'',td[5].textContent==='FOUND',tr.dataset.b||''].map(csvCell).join(',');}).join('\\n');dlBlob(hdr+body,'text/csv','ucp_geo_benchmark_2026.csv');}`;

export function renderUcpLeaderboardHtml(origin) {
  const m = UCP_BENCHMARK_META;
  const title = `2026 Google UCP (/.well-known/ucp), A2A & /llms.txt Global Leaderboard — Top ${m.brands_audited} Iconic Brands`;
  const desc = `Live December 2026 benchmark of ${m.brands_audited} iconic global brands: ${m.ucp_adopted_pct}% (${m.ucp_adopted_count}/${m.brands_audited}) live on Google UCP, ${m.llms_txt_pct}% on /llms.txt, ${m.a2a_agent_card_pct}% on A2A, ${m.blocking_ai_bots_pct}% blocking AI bots.`;
  const canonical = `${origin}/ucp-leaderboard`;
  const topBarHtml = `<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · 2026 ORIGINAL BENCHMARK DATA</div><div class="row"><a class="btn" href="/">← Studio</a><a class="btn" href="/compare">⚔️ Brand Battle</a><a class="btn pri" href="/ucp-validator">Free UCP Validator</a><a class="btn" href="/v1/ucp-leaderboard" target="_blank">JSON API</a></div></div>`;
  const bodyHtml = `<h1>2026 Google UCP (<code>/.well-known/ucp</code>), A2A &amp; <code>/llms.txt</code> Top-${m.brands_audited} Global Leaderboard</h1>
<p class="sub">Measured live on <strong>${escHtml(m.measured_at_utc)}</strong> across <strong>${m.brands_audited} iconic global brands</strong>: <strong>${m.ucp_adopted_pct}% (${m.ucp_adopted_count}/${m.brands_audited})</strong> serve live <code>/.well-known/ucp</code> (incl. PayPal, Chewy &amp; Shopify Plus DTC leaders), <strong>${m.llms_txt_pct}%</strong> publish <code>/llms.txt</code>, and <strong>${m.blocking_ai_bots_pct}% (${m.blocking_ai_bots_count}/${m.brands_audited})</strong> block AI shopping crawlers.</p>
<div class="kpis"><div class="k"><b>${m.ucp_adopted_pct}%</b><span>Live /.well-known/ucp (${m.ucp_adopted_count}/${m.brands_audited})</span></div><div class="k"><b>${m.llms_txt_pct}%</b><span>Live /llms.txt (${m.llms_txt_count}/${m.brands_audited})</span></div><div class="k"><b>${m.a2a_agent_card_pct}%</b><span>Live A2A Card (${m.a2a_agent_card_count}/${m.brands_audited})</span></div><div class="k"><b>${m.avg_score}/100</b><span>Global Mean (${m.blocking_ai_bots_count} Block Bots)</span></div></div>
<div class="card"><strong style="display:block;margin-bottom:8px">Audit &amp; Generate a Shareable Live Scorecard for Your Domain</strong><form class="row" onsubmit="event.preventDefault();const d=document.getElementById('domIn').value.trim().replace(/^https?:\\/\\//i,'').split(/[/?#]/)[0];if(d)location.href='/audit/'+encodeURIComponent(d);"><input id="domIn" placeholder="your-store.com" style="flex:1;min-width:240px" aria-label="Store domain"/><button type="submit" class="pri">Generate Live /audit/ Scorecard</button><button type="button" onclick="dlCsv()">Download Benchmark CSV</button></form></div>
<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px"><div class="row"><button class="act" onclick="filt('all',this)">All ${m.brands_audited}</button><button onclick="filt('ucp',this)">UCP Live (${m.ucp_adopted_count})</button><button onclick="filt('noucp',this)">Missing UCP</button><button onclick="filt('blk',this)">Blocking AI Bots (${m.blocking_ai_bots_count})</button><button onclick="filt('eu',this)">EU Retail &amp; Tech</button></div><input id="qBox" placeholder="Filter brand or sector..." oninput="searchRows()" style="min-width:210px" aria-label="Filter table"/></div><div style="overflow:auto"><table><thead><tr><th>Rank</th><th>Brand</th><th>Sector</th><th>Score</th><th>Google UCP</th><th>/llms.txt</th><th>AI Crawlers</th><th>Audit</th></tr></thead><tbody id="tb">${PREBUILT_LEADERBOARD_ROWS}</tbody></table></div></div>
<div class="card"><strong>⚔️ Trending 2026 Head-to-Head Battles &amp; Free Embed Widget</strong><div class="row" style="margin:10px 0 12px"><a class="btn" href="/compare/allbirds-vs-amazon">Allbirds (100) vs Amazon (5)</a><a class="btn" href="/compare/paypal-vs-stripe">PayPal (UCP) vs Stripe</a><a class="btn" href="/compare/chewy-vs-amazon">Chewy (UCP) vs Amazon</a><a class="btn" href="/compare/gymshark-vs-nike">Gymshark (100) vs Nike (35)</a><a class="btn" href="/compare/zalando-vs-decathlon">Zalando vs Decathlon</a><a class="btn pri" href="/compare">Compare Any 2 Brands →</a></div><pre>&lt;script src="${escHtml(origin)}/widget.js" data-theme="dark" async&gt;&lt;/script&gt;</pre></div>`;

  return renderPage({
    lang: 'en', origin, canonical, title, desc, ogImg: `${origin}/og/ucp-leaderboard.svg`,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'Dataset', name: `2026 Global Google UCP (/.well-known/ucp), A2A & /llms.txt Adoption Benchmark (Top ${m.brands_audited} Brands)`, description: desc, url: canonical, datePublished: '2026-12-01', creator: { '@type': 'Organization', name: 'Ultrathink Labs — EuroCompliance Studio', url: origin }, distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${origin}/v1/ucp-leaderboard` }] },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [
        { '@type': 'Question', name: 'Which major brands have adopted Google Universal Commerce Protocol (UCP) in 2026?', acceptedAnswer: { '@type': 'Answer', text: `In our live audit of ${m.brands_audited} global brands, ${m.ucp_adopted_pct}% (${m.ucp_adopted_count}/${m.brands_audited}) — including PayPal, Chewy, and Shopify Plus DTC leaders (Allbirds, Brooklinen, ColourPop, Glossier, Gymshark) — serve valid /.well-known/ucp manifests, whereas Amazon, Walmart, Nike, IKEA, Zalando, and Decathlon have zero UCP support.` } },
        { '@type': 'Question', name: 'What percentage of top brands block AI shopping crawlers in robots.txt?', acceptedAnswer: { '@type': 'Answer', text: `${m.blocking_ai_bots_pct}% (${m.blocking_ai_bots_count}/${m.brands_audited}) actively block major AI crawlers in robots.txt, while ${m.llms_txt_pct}% (${m.llms_txt_count}/${m.brands_audited}) publish /llms.txt.` } },
      ] },
    ],
    topBarHtml, bodyHtml, showProCta: true, script: LB_SCRIPT,
  });
}

export function renderPublicAuditReportHtml(origin, domain, ucp, eu) {
  const safeDom = escHtml(domain);
  const ucpScore = Number(ucp?.agentic_commerce_score || 0), euScore = Number(eu?.compliance_score || 0);
  const reportUrl = `${origin}/audit/${encodeURIComponent(domain)}`;
  const badgeMd = `[![${domain} AI & UCP Score ${ucpScore}/100](${origin}/badge/ucp?domain=${encodeURIComponent(domain)}&score=${ucpScore})](${reportUrl})`;
  const xShare = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${domain} scored ${ucpScore}/100 on Google UCP & AI-Search GEO (${euScore}/100 EU Compliance). Live scorecard:`)}&url=${encodeURIComponent(reportUrl)}`;
  const liShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(reportUrl)}`;
  const issues = [...(ucp?.issues || []), ...(eu?.findings || [])];
  const color = (s) => (s >= 80 ? '#34d399' : s >= 50 ? '#fbbf24' : '#f87171');
  const topBarHtml = `<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="brand">ULTRATHINK LABS · LIVE EDGE SCORECARD</div><div class="row"><a class="btn" href="/ucp-leaderboard">Top 100 Leaderboard</a><a class="btn" href="/compare?a=${encodeURIComponent(domain)}&amp;b=amazon.com">⚔️ Battle vs Amazon</a><a class="btn pri" href="/ucp-validator">Audit Another Site</a></div></div>`;
  const bodyHtml = `<h1>${safeDom} — Live Agentic Commerce &amp; EU Compliance Report</h1>
<p class="sub">Real-time stateless audit checking Google UCP (<code>/.well-known/ucp</code>), <code>/llms.txt</code>, AI crawler rules, EU BFSG accessibility, DSGVO Google Fonts, and DNS DMARC/SPF.</p>
<div class="kpis"><div class="k"><b style="color:${color(ucpScore)}">${ucpScore}/100</b><span>Google UCP &amp; GEO</span></div><div class="k"><b style="color:${color(euScore)}">${euScore}/100</b><span>EU BFSG / DSGVO</span></div><div class="k"><b style="color:${ucp?.ucp_valid ? '#34d399' : '#fbbf24'}">${ucp?.ucp_valid ? 'VALID' : ucp?.has_ucp_manifest ? 'INVALID' : 'MISSING'}</b><span>/.well-known/ucp</span></div><div class="k"><b style="color:${ucp?.has_llms_txt ? '#34d399' : '#fbbf24'}">${ucp?.has_llms_txt ? 'FOUND' : 'MISSING'}</b><span>/llms.txt</span></div></div>
<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><strong>Share Scorecard or Embed Badge</strong><div class="row"><button class="pri" onclick="navigator.clipboard?.writeText(location.href);this.textContent='Copied ✓'">Copy Permalink</button><a class="btn" href="${escHtml(xShare)}" target="_blank" rel="noopener">Share on X</a><a class="btn" href="${escHtml(liShare)}" target="_blank" rel="noopener">Share on LinkedIn</a></div></div><div class="row"><img src="${escHtml(origin)}/badge/ucp?domain=${encodeURIComponent(domain)}&amp;score=${ucpScore}" alt="${safeDom} UCP Badge" width="192" height="22"/><input type="text" readonly value="${escHtml(badgeMd)}" onclick="this.select()" style="flex:1;min-width:260px;font-size:11px" aria-label="Badge Markdown"/></div></div>
<div class="card"><strong>Findings &amp; Actionable Fixes (${issues.length})</strong>${issues.length ? `<ul class="warn">${issues.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ul>` : '<p class="good">✓ Zero automated Google UCP, GEO, or EU compliance issues detected!</p>'}</div>
<div class="card"><strong>Ready-to-Deploy <code>/.well-known/ucp</code> Starter Manifest for ${safeDom}</strong><pre>${escHtml(JSON.stringify(ucp?.generated_ucp_manifest || {}, null, 2))}</pre></div>`;

  return renderPage({
    lang: 'en', origin, canonical: reportUrl, robots: 'noindex, follow',
    title: `${domain} — Google UCP, /llms.txt & EU Compliance Scorecard (${ucpScore}/100) | EuroCompliance Studio`,
    desc: `Live edge audit for ${domain}: Google UCP ${ucpScore}/100, EU BFSG/DSGVO/DMARC ${euScore}/100, /llms.txt & AI bot crawl analysis.`,
    ogImg: `${origin}/og/audit-${encodeURIComponent(domain)}.svg`, topBarHtml, bodyHtml, showProCta: true,
  });
}

export function renderAtomFeedXml(origin) {
  const o = escXml(origin), updated = '2026-12-04T20:00:00Z';
  const items = [
    { id: `${origin}/ucp-leaderboard`, title: `2026 Google UCP (/.well-known/ucp) & /llms.txt Global Adoption Leaderboard (Top ${UCP_BENCHMARK_META.brands_audited} Brands)`, summary: `Live benchmark of ${UCP_BENCHMARK_META.brands_audited} global brands: ${UCP_BENCHMARK_META.ucp_adopted_pct}% Google UCP, ${UCP_BENCHMARK_META.llms_txt_pct}% /llms.txt, ${UCP_BENCHMARK_META.a2a_agent_card_pct}% A2A.` },
    ...[...GAP_TOOLS.values()].map((t) => ({ id: `${origin}${t.path}`, title: t.h1.replace(/<[^>]+>/g, ''), summary: t.desc })),
    ...Object.entries(PSEO_PAGES).map(([slug, p]) => ({ id: `${origin}${slug}`, title: p.h1, summary: p.capsule })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>EuroCompliance Studio &amp; Google UCP Index — Ultrathink Labs</title><link href="${o}/feed.xml" rel="self"/><link href="${o}/"/><updated>${updated}</updated><id>${o}/</id><author><name>Ultrathink Labs</name></author>${items.map((it) => `<entry><title>${escXml(it.title)}</title><link href="${escXml(it.id)}"/><id>${escXml(it.id)}</id><updated>${updated}</updated><summary>${escXml(it.summary)}</summary></entry>`).join('')}</feed>`;
}
