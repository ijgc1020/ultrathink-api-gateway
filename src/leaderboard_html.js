/** 2026 Top-100 Google UCP Leaderboard (v5.0 — Editorial Broadsheet Masthead, Metric Rule & Score Bars), Live /audit & Atom Feed. */

import { PSEO_PAGES } from './pseo_catalog.js';
import { CLIENT_UTIL_JS, IC, renderPage } from './ssr_kit.js';
import { GAP_TOOLS } from './tool_catalog.js';
import { UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS } from './ucp_top100_data.js';
import { escHtml, escXml } from './utils.js';

export { UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS };

const EU_RE = /\b(EU|DE|FR|UK|ES|NL|SE|BE|IT|CH|PL|NO|CZ|AT|DK|FI|IE|PT)\b/;

/** Pre-rendered once at module init with editorial score progress bars & restrained status dots (zero pill walls!). */
const PREBUILT_LEADERBOARD_ROWS = UCP_BENCHMARK_ROWS.map((r, i) => {
  const scCol = r.score >= 85 ? 'var(--ok)' : r.score >= 50 ? 'var(--warn)' : 'var(--bad)';
  return `<tr data-m="${escHtml(r.region)}|${escHtml(r.ucp_version)}|${r.has_ucp ? 1 : 0}|${r.blocked_ai_bots.length ? 1 : 0}|${EU_RE.test(r.region) ? 1 : 0}">` +
  `<td style="font:600 12.5px var(--f-mono);color:var(--mut)">#${i + 1}</td>` +
  `<td><b>${escHtml(r.brand)}</b><div class="mut" style="font-family:var(--f-mono);font-size:11.5px">${escHtml(r.domain)}</div></td>` +
  `<td>${escHtml(r.sector)}</td>` +
  `<td><div class="bar-wrap"><span style="font:700 12.5px var(--f-mono);min-width:44px">${r.score}/100</span><div class="bar-bg"><div class="bar-fg" style="width:${r.score}%;background:${scCol}"></div></div></div></td>` +
  `<td data-label="Google UCP">${r.has_ucp ? `<span class="st g">Live (${escHtml(r.ucp_version)})</span>` : '<span class="st r">Missing</span>'}</td>` +
  `<td data-label="/llms.txt">${r.has_llms_txt ? '<span class="st g">FOUND</span>' : '<span class="st w">Missing</span>'}</td>` +
  `<td data-label="AI crawlers">${r.blocked_ai_bots.length ? `<span class="st r">${r.blocked_ai_bots.length} blocked</span> <span class="mut">${escHtml(r.blocked_ai_bots.join(', '))}</span>` : '<span class="st g">Open</span>'}</td>` +
  `<td><a class="btn sm" href="/audit/${encodeURIComponent(r.domain)}" aria-label="Report for ${escHtml(r.brand)}">Report</a></td></tr>`;
}).join('');

// Preserve row order and cell text for filtering and CSV export.
// Narrow layouts keep report links beside the brand and label each status.
const LB_RESPONSIVE = `
@media(max-width:860px){
  .lb-board{overflow:visible;border:0;background:transparent}
  .lb-board table{display:block;position:relative}
  .lb-board thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}
  .lb-board #tb{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr))}
  .lb-board #tb tr{
    display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-content:start;
    gap:5px 8px;min-width:0;padding:14px 12px;border:1px solid var(--line);
    border-radius:var(--r-md);background:var(--surf-1)
  }
  .lb-board td{padding:0;border:0;min-width:0;overflow-wrap:anywhere}
  .lb-board td:first-child{grid-area:1/1;padding-top:3px}
  .lb-board td:nth-child(2){grid-area:1/2;font-size:15px;line-height:1.4}
  .lb-board td:nth-child(3){grid-area:2/2;color:var(--mut);font-size:12px}
  .lb-board td:last-child{grid-area:1/3/3;align-self:start}
  .lb-board .btn.sm{min-height:44px;padding-inline:11px}
  .lb-board td:nth-child(4){grid-column:1/-1;margin:5px 0;padding-bottom:9px;border-bottom:1px solid var(--line)}
  .lb-board td[data-label]{grid-column:1/-1;display:grid;grid-template-columns:76px minmax(0,1fr);align-items:baseline;gap:2px 8px}
  .lb-board td[data-label]::before{content:attr(data-label);font-size:12px;color:var(--mut)}
  .lb-board td[data-label] .st{white-space:normal;justify-self:end;text-align:right}
  .lb-board td[data-label] .mut{grid-column:1/-1;font-size:12px}
}`;

const LB_SCRIPT = `${CLIENT_UTIL_JS}
let curMode='all';
function apply(){const q=(document.getElementById('qBox').value||'').trim().toLowerCase();let vis=0,tot=0;document.querySelectorAll('#tb tr').forEach(tr=>{tot++;const m=(tr.dataset.m||'').split('|');let ok=true;if(curMode==='ucp')ok=m[2]==='1';else if(curMode==='noucp')ok=m[2]==='0';else if(curMode==='blk')ok=m[3]==='1';else if(curMode==='eu')ok=m[4]==='1';if(ok&&q)ok=tr.textContent.toLowerCase().includes(q);tr.style.display=ok?'':'none';if(ok)vis++;});const cnt=document.getElementById('visCount');if(cnt)cnt.textContent='Showing '+vis+' of '+tot+' brands';const emp=document.getElementById('lbEmpty');if(emp)emp.style.display=vis===0?'block':'none';}
function filt(m,btn){curMode=m;btn.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('act'));btn.classList.add('act');apply();}
function resetFilt(){document.getElementById('qBox').value='';const b=document.getElementById('fAll');if(b)filt('all',b);}
function searchRows(){apply();}
function csvCell(v){let s=String(v??'').replace(/[\\r\\n]/g,' ');if(/^[=+\\-@\\t]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function dlCsv(){const hdr='brand,domain,sector,region,score,has_ucp,ucp_version,has_llms_txt,blocked_ai_bots\\n';const body=Array.from(document.querySelectorAll('#tb tr')).map(tr=>{const td=tr.children,m=(tr.dataset.m||'').split('|');const br=td[1].querySelector('b')?.textContent||'',dom=td[1].querySelector('.mut')?.textContent||'',sec=td[2].textContent||'',sc=(td[3].textContent||'').replace('/100','').trim(),bots=m[3]==='1'?(td[6].textContent||'').replace(/^\\d+ blocked\\s*/,''):'';return[br,dom,sec,m[0]||'',sc,m[2]==='1',m[1]||'',(td[5].textContent||'').includes('FOUND'),bots].map(csvCell).join(',');}).join('\\n');dlBlob(hdr+body,'text/csv','ucp_geo_benchmark_2026.csv');}`;

export function renderUcpLeaderboardHtml(origin) {
  const m = UCP_BENCHMARK_META;
  const title = `2026 Google UCP (/.well-known/ucp), A2A & /llms.txt Global Leaderboard — Top ${m.brands_audited} Iconic Brands`;
  const desc = `Live December 2026 benchmark of ${m.brands_audited} global brands: ${m.ucp_adopted_pct}% (${m.ucp_adopted_count}/${m.brands_audited}) live on Google UCP, ${m.llms_txt_pct}% on /llms.txt, ${m.a2a_agent_card_pct}% on A2A, ${m.blocking_ai_bots_pct}% blocking AI bots.`;
  const canonical = `${origin}/ucp-leaderboard`;
  const bodyHtml = `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Top-${m.brands_audited} UCP Leaderboard</span></nav>
<section class="masthead"><div class="kicker"><span class="dot"></span><span>2026 Original Benchmark Dataset · CC BY 4.0</span></div>
<h1>How ${m.brands_audited} brands support AI shopping</h1>
<p class="sub">Snapshot from <strong>${escHtml(m.measured_at_utc)}</strong> across <strong>${m.brands_audited} global brands</strong>: <strong>${m.ucp_adopted_pct}% (${m.ucp_adopted_count}/${m.brands_audited})</strong> serve live <code>/.well-known/ucp</code>, <strong>${m.llms_txt_pct}%</strong> publish <code>/llms.txt</code>, and <strong>${m.blocking_ai_bots_pct}% (${m.blocking_ai_bots_count}/${m.brands_audited})</strong> block AI shopping crawlers.</p></section>
<div class="metric-strip"><div class="metric-item"><b>${m.ucp_adopted_pct}%</b><span>Live /.well-known/ucp (${m.ucp_adopted_count}/${m.brands_audited})</span></div><div class="metric-item"><b>${m.llms_txt_pct}%</b><span>Live /llms.txt (${m.llms_txt_count}/${m.brands_audited})</span></div><div class="metric-item"><b>${m.a2a_agent_card_pct}%</b><span>Live A2A Card (${m.a2a_agent_card_count}/${m.brands_audited})</span></div><div class="metric-item"><b>${m.avg_score}/100</b><span>Global Mean (${m.blocking_ai_bots_count} Block Bots)</span></div></div>
<div class="card"><div class="fld"><label for="domIn">Generate a live shareable scorecard for any public domain</label><form class="row" onsubmit="event.preventDefault();const d=document.getElementById('domIn').value.trim().replace(/^https?:\\/\\//i,'').split(/[/?#]/)[0];if(d)location.href='/audit/'+encodeURIComponent(d);"><input id="domIn" placeholder="your-store.com" style="flex:1;min-width:230px"/><button type="submit" class="pri">Generate Live Scorecard</button><button type="button" onclick="dlCsv()">${IC.dl}Export CSV</button><a class="btn" href="/v1/ucp-leaderboard" target="_blank">${IC.ext}JSON API</a></form></div></div>
<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="row"><button id="fAll" class="sm act" onclick="filt('all',this)">All ${m.brands_audited}</button><button class="sm" onclick="filt('ucp',this)">UCP Live (${m.ucp_adopted_count})</button><button class="sm" onclick="filt('noucp',this)">Missing UCP</button><button class="sm" onclick="filt('blk',this)">Blocking Bots (${m.blocking_ai_bots_count})</button><button class="sm" onclick="filt('eu',this)">EU Retail &amp; Tech</button></div><div class="row"><span id="visCount" class="mut">Showing ${m.brands_audited} of ${m.brands_audited} brands</span><input id="qBox" type="search" placeholder="Filter brand or sector…" oninput="searchRows()" style="min-width:210px" aria-label="Filter brands"/></div></div><div class="tbl-wrap lb-board"><table aria-label="Brand scores and audit reports"><thead><tr><th>Rank</th><th>Brand</th><th>Sector</th><th>Score</th><th>Google UCP</th><th>/llms.txt</th><th>AI Crawlers</th><th>Audit</th></tr></thead><tbody id="tb">${PREBUILT_LEADERBOARD_ROWS}</tbody></table></div><div id="lbEmpty" class="box" style="display:none;text-align:center"><p class="mut" style="margin:0 0 10px">No brands match the active filter.</p><button class="sm pri" onclick="resetFilt()">Reset filters</button></div></div>
<div class="card"><h3>Trending 2026 Head-to-Head Battles &amp; Free Embed Widget</h3><div class="row" style="margin:12px 0"><a class="btn" href="/compare/allbirds-vs-amazon">Allbirds (100) vs Amazon (5)</a><a class="btn" href="/compare/paypal-vs-stripe">PayPal (UCP) vs Stripe</a><a class="btn" href="/compare/chewy-vs-amazon">Chewy (UCP) vs Amazon</a><a class="btn" href="/compare/gymshark-vs-nike">Gymshark (100) vs Nike (35)</a><a class="btn" href="/compare/zalando-vs-decathlon">Zalando vs Decathlon</a><a class="btn pri" href="/compare">${IC.vs}Compare Any 2 Brands</a></div><pre>&lt;script src="${escHtml(origin)}/widget.js" data-theme="dark" async&gt;&lt;/script&gt;</pre></div>`;

  return renderPage({
    lang: 'en', origin, canonical, title, desc, ogImg: `${origin}/og/ucp-leaderboard.svg`, activeNav: 'leaderboard',
    jsonLd: [
      {
        '@context': 'https://schema.org', '@type': 'Dataset',
        name: `2026 Global Google UCP (/.well-known/ucp), A2A & /llms.txt Adoption Benchmark (Top ${m.brands_audited} Brands)`,
        description: desc, url: canonical, datePublished: '2026-12-01', dateModified: m.measured_at_utc.slice(0,10),
        license: 'https://creativecommons.org/licenses/by/4.0/', isAccessibleForFree: true,
        keywords: ['Google UCP', 'Universal Commerce Protocol', 'llms.txt', 'A2A Agent Card', 'AI Shopping Readiness'],
        temporalCoverage: '2026-12',
        measurementTechnique: 'Automated HTTP inspection of /.well-known/ucp, /.well-known/agent-card.json, /llms.txt, and /robots.txt across 100 global domains',
        creator: { '@type': 'Organization', name: 'Ultrathink Labs — EuroCompliance Studio', url: origin },
        distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${origin}/v1/ucp-leaderboard` }],
      },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [
        { '@type': 'Question', name: 'Which major brands have adopted Google Universal Commerce Protocol (UCP) in 2026?', acceptedAnswer: { '@type': 'Answer', text: `In our live audit of ${m.brands_audited} global brands, ${m.ucp_adopted_pct}% (${m.ucp_adopted_count}/${m.brands_audited}) — including PayPal, Chewy, IKEA, and Shopify Plus DTC leaders (Allbirds, Brooklinen, ColourPop, Glossier, Gymshark) — serve valid /.well-known/ucp manifests, whereas Amazon, Walmart, Nike, Zalando, and Decathlon have zero UCP support.` } },
        { '@type': 'Question', name: 'What percentage of top brands block AI shopping crawlers in robots.txt?', acceptedAnswer: { '@type': 'Answer', text: `${m.blocking_ai_bots_pct}% (${m.blocking_ai_bots_count}/${m.brands_audited}) actively block major AI crawlers in robots.txt, while ${m.llms_txt_pct}% (${m.llms_txt_count}/${m.brands_audited}) publish /llms.txt.` } },
      ] },
    ],
    bodyHtml, showProCta: true, extraCss: LB_RESPONSIVE, script: LB_SCRIPT,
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
  const color = (s) => (s >= 80 ? 'var(--ok)' : s >= 50 ? 'var(--warn)' : 'var(--bad)');
  const bodyHtml = `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><a href="/ucp-leaderboard">Leaderboard</a><span>/</span><span>${safeDom}</span></nav>
<section class="masthead"><div class="kicker"><span class="dot"></span><span>Live Edge Audit Scorecard</span></div><h1>${safeDom} — Agentic Commerce &amp; EU Compliance</h1>
<p class="sub">Real-time stateless audit checking Google UCP (<code>/.well-known/ucp</code>), <code>/llms.txt</code>, AI crawler rules, EU BFSG accessibility, DSGVO Google Fonts, and DNS DMARC/SPF.</p></section>
<div class="metric-strip"><div class="metric-item"><b style="color:${color(ucpScore)}">${ucpScore}/100</b><span>Google UCP &amp; GEO</span></div><div class="metric-item"><b style="color:${color(euScore)}">${euScore}/100</b><span>EU BFSG / DSGVO</span></div><div class="metric-item"><b style="color:${ucp?.ucp_valid ? 'var(--ok)' : 'var(--warn)'}">${ucp?.ucp_valid ? 'VALID' : ucp?.has_ucp_manifest ? 'INVALID' : 'MISSING'}</b><span>/.well-known/ucp</span></div><div class="metric-item"><b style="color:${ucp?.has_llms_txt ? 'var(--ok)' : 'var(--warn)'}">${ucp?.has_llms_txt ? 'FOUND' : 'MISSING'}</b><span>/llms.txt</span></div></div>
<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px"><strong>Share Scorecard or Embed Live Badge</strong><div class="row"><button class="pri" onclick="copyTxt(location.href,'Copied scorecard permalink')">${IC.copy}Copy Permalink</button><a class="btn" href="/compare?a=${encodeURIComponent(domain)}&amp;b=amazon.com">${IC.vs}Battle vs Amazon</a><a class="btn" href="${escHtml(xShare)}" target="_blank" rel="noopener">Share on X</a><a class="btn" href="${escHtml(liShare)}" target="_blank" rel="noopener">LinkedIn</a></div></div><div class="row"><img src="${escHtml(origin)}/badge/ucp?domain=${encodeURIComponent(domain)}&amp;score=${ucpScore}" alt="${safeDom} UCP Badge" width="192" height="22"/><input type="text" readonly value="${escHtml(badgeMd)}" onclick="this.select();copyTxt(this.value,'Copied badge Markdown')" style="flex:1;min-width:250px;font-size:11.5px" aria-label="Badge Markdown"/></div></div>
<div class="card"><h3>Findings &amp; Actionable Fixes (${issues.length})</h3>${issues.length ? `<ul class="warn">${issues.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ul>` : '<p class="good" style="font-weight:700">✓ Zero automated Google UCP, GEO, or EU compliance issues detected.</p>'}</div>
<div class="card"><h3>Ready-to-Deploy <code>/.well-known/ucp</code> Starter Manifest for ${safeDom}</h3><pre>${escHtml(JSON.stringify(ucp?.generated_ucp_manifest || {}, null, 2))}</pre></div>`;

  return renderPage({
    lang: 'en', origin, canonical: reportUrl, robots: 'noindex, follow', activeNav: 'leaderboard',
    title: `${domain} — Google UCP, /llms.txt & EU Compliance Scorecard (${ucpScore}/100) | EuroCompliance Studio`,
    desc: `Live edge audit for ${domain}: Google UCP ${ucpScore}/100, EU BFSG/DSGVO/DMARC ${euScore}/100, /llms.txt & AI bot crawl analysis.`,
    ogImg: `${origin}/og/audit-${encodeURIComponent(domain)}.svg`, bodyHtml, showProCta: true,
  });
}

export function renderAtomFeedXml(origin) {
  const o = escXml(origin), updated = '2026-12-06T12:00:00Z';
  const items = [
    { id: `${origin}/ucp-leaderboard`, title: `2026 Google UCP (/.well-known/ucp) & /llms.txt Global Adoption Leaderboard (Top ${UCP_BENCHMARK_META.brands_audited} Brands)`, summary: `Live benchmark of ${UCP_BENCHMARK_META.brands_audited} global brands: ${UCP_BENCHMARK_META.ucp_adopted_pct}% Google UCP, ${UCP_BENCHMARK_META.llms_txt_pct}% /llms.txt, ${UCP_BENCHMARK_META.a2a_agent_card_pct}% A2A.` },
    ...[...GAP_TOOLS.values()].map((t) => ({ id: `${origin}${t.path}`, title: t.h1.replace(/<[^>]+>/g, ''), summary: t.desc })),
    ...Object.entries(PSEO_PAGES).map(([slug, p]) => ({ id: `${origin}${slug}`, title: p.h1, summary: p.capsule })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>EuroCompliance Studio &amp; Google UCP Index — Ultrathink Labs</title><link href="${o}/feed.xml" rel="self"/><link href="${o}/"/><updated>${updated}</updated><id>${o}/</id><author><name>Ultrathink Labs</name></author>${items.map((it) => `<entry><title>${escXml(it.title)}</title><link href="${escXml(it.id)}"/><id>${escXml(it.id)}</id><updated>${updated}</updated><summary>${escXml(it.summary)}</summary></entry>`).join('')}</feed>`;
}
