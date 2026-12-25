/** Dated Google UCP and crawler observations, reports and Atom feed. */
import { incompleteReport, incompleteUcp, incompleteEu } from './incomplete.js';
import { PSEO_PAGES } from './pseo_catalog.js';
import { CLIENT_UTIL_JS, IC, renderPage } from './ssr_kit.js';
import { GAP_TOOLS } from './tool_catalog.js';
import { UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS } from './ucp_top100_data.js';
import { escHtml, escXml } from './utils.js';

export { UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS };

const EU = new Set('EU AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
const inEU = region => region.split('/').some(code=>EU.has(code));
const inUK = region => region.split('/').includes('UK');

// Percentages use all sampled brands. Unknown is distinct from a measured negative.
export function benchmarkFacts(meta) {
  return [
    ['Google UCP',meta.ucp_adopted_count,meta.ucp_adopted_pct,meta.coverage.ucp],
    ['/llms.txt',meta.llms_txt_count,meta.llms_txt_pct,meta.coverage.llms_txt],
    ['A2A agent card',meta.a2a_agent_card_count,meta.a2a_agent_card_pct,meta.coverage.a2a],
    ['AI crawler blocks',meta.blocking_ai_bots_count,meta.blocking_ai_bots_pct,meta.coverage.robots],
  ].map(([name,count,pct,checked])=>({name,count,pct,unknown:meta.brands_audited-checked}));
}

function summary(m) {
  const measuredDate=m.measured_at_utc.slice(0,10);
  const details=benchmarkFacts(m).map(({name,count,unknown})=>name+' '+count+' ('+unknown+' unknown)').join(', ');
  return `Snapshot from ${measuredDate} UTC. Signals detected in a sample of ${m.brands_audited} brands include ${details}. Scores cover ${m.complete_count} complete checks. ${m.partial_count} incomplete checks are unranked.`;
}

function signal(flag,version) {
  if (flag==null) return '<span class="st unknown">Unavailable</span>';
  if (!flag) return '<span class="st w">Not detected</span>';
  return '<span class="st g">Detected</span>'+(version ? '<small>'+escHtml(version)+'</small>' : '');
}

function crawlerStatus(bots) {
  if (bots==null) return signal(null);
  if (!bots.length) return '<span class="st g">None detected</span>';
  return `<span class="st r">${bots.length} blocked</span><small>${escHtml(bots.join(', '))}</small>`;
}

function leaderboardRow(r,i) {
  const ranked=!r.partial && Number.isFinite(r.score);
  const color = r.score >= 85 ? 'var(--ok)' : r.score >= 50 ? 'var(--warn)' : 'var(--bad)';
  const score = ranked
    ? `<div class="bar-wrap"><span>${r.score}/100</span><div class="bar-bg"><div class="bar-fg" style="width:${r.score}%;background:${color}"></div></div></div>`
    : '<span class="unranked">Unranked</span>';
  return `<tr data-ucp="${r.has_ucp==null?'unknown':r.has_ucp}" data-blocked="${r.blocked_ai_bots==null?'unknown':Boolean(r.blocked_ai_bots.length)}" data-partial="${!ranked}" data-eu="${inEU(r.region)}" data-uk="${inUK(r.region)}"><td>${ranked?'#'+(i+1):'—'}</td><td><b>${escHtml(r.brand)}</b><small>${escHtml(r.domain)}</small></td><td>${escHtml(r.sector)}<small>${escHtml(r.region)}</small></td><td>${score}</td><td data-label="Google UCP">${signal(r.has_ucp,r.ucp_version)}</td><td data-label="/llms.txt">${signal(r.has_llms_txt)}</td><td data-label="A2A card">${signal(r.has_a2a)}</td><td data-label="AI blocks">${crawlerStatus(r.blocked_ai_bots)}</td><td><a class="btn sm" href="/audit/${encodeURIComponent(r.domain)}" aria-label="Check ${escHtml(r.brand)} again">Check</a></td></tr>`;
}

const LB_RESPONSIVE = `.lb-board #tb tr[hidden]{display:none!important}.lb-board small{display:block;color:var(--mut);font-size:12px;line-height:1.45;margin-top:2px;overflow-wrap:anywhere}.lb-board td:first-child{font:600 12px var(--f-mono);color:var(--mut)}.lb-board .bar-wrap span{font:700 12px var(--f-mono);min-width:44px}.lb-board .unknown{color:var(--mut)}.lb-board .unknown::before{border:1px solid currentColor}.lb-board .unranked{font-weight:600;color:var(--mut)}.lb-board td,.lb-board th{padding-inline:8px}.lb-board td:nth-child(8){max-width:145px}.lb-filters button,.lb-board .btn.sm{min-height:44px}.lb-filters{margin-bottom:12px}.lb-tools a,.lb-tools button{min-height:44px}.lb-tools input,.lb-tools .row,.lb-filters input{min-width:0;max-width:100%}.lb-filters input{flex:1 1 200px}.lb-hint{color:var(--mut);font-size:14px;line-height:1.5}@media(min-width:1081px){.lb-board.tbl-wrap{max-height:76vh}}@media(max-width:1080px){.lb-board{overflow:visible;border:0;background:transparent}.lb-board table{display:block;position:relative}.lb-board thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}.lb-board #tb{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr))}.lb-board #tb tr{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-content:start;gap:5px 8px;min-width:0;padding:14px 12px;border:1px solid var(--line);border-radius:var(--r-md);background:var(--surf-1)}.lb-board td{padding:0;border:0;min-width:0;overflow-wrap:anywhere}.lb-board td:first-child{grid-area:1/1;padding-top:3px}.lb-board td:nth-child(2){grid-area:1/2;font-size:15px;line-height:1.4}.lb-board td:nth-child(3){grid-area:2/2;color:var(--mut);font-size:12px}.lb-board td:last-child{grid-area:1/3/3;align-self:start}.lb-board .btn.sm{padding-inline:11px}.lb-board td:nth-child(4){grid-column:1/-1;margin:5px 0;padding-bottom:9px;border-bottom:1px solid var(--line)}.lb-board td:nth-child(8){max-width:none}.lb-board td[data-label]{grid-column:1/-1;display:grid;grid-template-columns:76px minmax(0,1fr);align-items:baseline;gap:2px 8px}.lb-board td[data-label]::before{content:attr(data-label);font-size:12px;color:var(--mut)}.lb-board td[data-label] .st{white-space:normal;justify-self:end;text-align:right}.lb-board td[data-label] small{grid-column:1/-1;text-align:right}}@media(max-width:400px){.lb-filters button{flex-grow:1}.metric-strip .metric-item{padding:12px 8px}.metric-strip .metric-item b{font-size:23px}.metric-strip .metric-item span{font-size:12px}}@media(scripting:none){.lb-filters,#csvExport{display:none}}`;

const lbScript = (measuredAt, measuredDate) => `${CLIENT_UTIL_JS}
const entries=Array.from(document.querySelectorAll('#tb tr'));
const filters=Array.from(document.querySelectorAll('.lb-filters button'));
const search=document.getElementById('qBox');
let curMode='all';
function matches(tr) {
  const d=tr.dataset;
  if(curMode==='ucp')return d.ucp==='true';
  if(curMode==='noucp')return d.ucp==='false';
  if(curMode==='blk')return d.blocked==='true';
  return curMode==='all' || d[curMode]==='true';
}
function searchRows(){
  const q=search.value.trim().toLowerCase();
  let visible=0;
  for(const tr of entries) {
    const text=tr.cells[1].textContent+' '+tr.cells[2].textContent;
    tr.hidden=!matches(tr) || !text.toLowerCase().includes(q);
    if(!tr.hidden)visible++;
  }
  document.getElementById('visCount').textContent='Showing '+visible+' of '+entries.length+' brands';
  document.getElementById('lbEmpty').hidden=visible!==0;
}
function filt(mode,btn) {
  curMode=mode;
  for(const button of filters) {
    button.classList.toggle('act',button===btn);
    button.setAttribute('aria-pressed',String(button===btn));
  }
  searchRows();
}
function resetFilt(){
  search.value='';
  filt('all',document.getElementById('fAll'));
  search.focus();
}
function csvCell(v){
  let s=String(v??'').replace(/\\p{Cc}/gu,' ');
  if(/^[\\s\\p{Cf}]*[=+\\-@]/u.test(s.normalize('NFKC')))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
function dlCsv(){
  const hdr='brand,domain,sector,region,score,has_ucp,ucp_version,has_llms_txt,blocked_ai_bots,has_a2a,robots_checked,partial,unavailable,measured_at_utc';
  const sig=td=>{const s=td.querySelector('.st');return !s||s.classList.contains('unknown')?'':s.classList.contains('g')?'true':'false';};
  const lines=[hdr];
  for(const tr of entries){
    const d=tr.dataset, c=tr.cells;
    const brand=c[1].querySelector('b')?.textContent||'';
    const domain=c[1].querySelector('small')?.textContent||'';
    const region=c[2].querySelector('small')?.textContent||'';
    const sector=(c[2].firstChild?.textContent||'').trim();
    const partial=d.partial==='true';
    const score=partial?'':(c[3].querySelector('.bar-wrap span')?.textContent||'').replace('/100','');
    const hasUcp=d.ucp==='unknown'?'':d.ucp;
    const ucpVer=d.ucp==='unknown'?'':(c[4].querySelector('small')?.textContent||'');
    const hasLlms=sig(c[5]);
    const hasA2a=sig(c[6]);
    const robChecked=d.blocked!=='unknown';
    const bots=robChecked?(c[7].querySelector('small')?.textContent||''):'';
    const unavail=[];
    if(hasUcp==='')unavail.push('ucp');
    if(hasLlms==='')unavail.push('llms.txt');
    if(!robChecked)unavail.push('robots.txt');
    if(hasA2a==='')unavail.push('a2a');
    lines.push([brand,domain,sector,region,score,hasUcp,ucpVer,hasLlms,bots,hasA2a,String(robChecked),String(partial),unavail.join(', '),${JSON.stringify(measuredAt)}].map(csvCell).join(','));
  }
  dlBlob(lines.join('\\r\\n')+'\\r\\n','text/csv;charset=utf-8','ucp_geo_benchmark_${measuredDate}.csv');
}
window.addEventListener('pageshow',searchRows);
`;

function filterButton(key,label,count) {
  return `<button type="button" ${key==='all'?'id="fAll" class="sm act"':'class="sm"'} data-filter="${key}" aria-pressed="${key==='all'}" onclick="filt('${key}',this)">${label} (${count})</button>`;
}

export function renderUcpLeaderboardHtml(origin) {
  const m=UCP_BENCHMARK_META;
  const brands=UCP_BENCHMARK_ROWS;
  const measuredDate=m.measured_at_utc.slice(0,10);
  const title = `Google UCP, A2A and /llms.txt leaderboard · ${measuredDate}`;
  const desc=summary(m);
  const canonical = `${origin}/ucp-leaderboard`;
  const metrics=benchmarkFacts(m).map(({name,pct,count,unknown})=>
    `<div class="metric-item"><b>${pct}%</b><span>${name}</span><span>${count}/${m.brands_audited} · ${unknown} unknown</span></div>`).join('');
  const filters=[
    ['all','All',m.brands_audited],['ucp','UCP detected',m.ucp_adopted_count],
    ['noucp','UCP not detected',m.coverage.ucp-m.ucp_adopted_count],['blk','AI blocks',m.blocking_ai_bots_count],
    ['partial','Incomplete',m.partial_count],['eu','EU',brands.filter(r=>inEU(r.region)).length],['uk','UK',brands.filter(r=>inUK(r.region)).length],
  ].map(args=>filterButton(...args)).join('');
  const examples=['PayPal','Chewy','IKEA'].filter(name=>brands.some(r=>r.brand===name && r.has_ucp===true));
  const questions=[
    ['Where was Google UCP detected?',`This snapshot detected UCP for ${m.ucp_adopted_count} of ${m.brands_audited} brands. ${m.brands_audited-m.coverage.ucp} checks were unavailable.${examples.length?' Examples include '+examples.join(', ')+'.':''}`],
    ['How should I interpret crawler blocks?',`We detected blocks for at least one tracked crawler on ${m.blocking_ai_bots_count} domains. ${m.brands_audited-m.coverage.robots} robots.txt checks were unavailable. A check cannot establish permission to crawl a site.`],
  ];
  const bodyHtml=`<nav class="crumb" aria-label="Breadcrumb"><a href="https://eurocompliancestudio.com/">Studio</a><span>/</span><span>UCP leaderboard</span></nav><section class="masthead"><div class="kicker"><span>Snapshot · <time datetime="${m.measured_at_utc}">${measuredDate} UTC</time> · CC BY 4.0</span></div><h1>How ${m.brands_audited} brands support AI shopping</h1><p class="sub">The mean score was <strong>${m.avg_score}/100</strong> across ${m.complete_count} complete checks. ${m.partial_count ? `${m.partial_count} ${m.partial_count===1?'brand is':'brands are'} unranked because one or more checks were unavailable.` : 'All checks were available.'}</p></section><p class="lb-hint">Each percentage shows how often we detected the signal across all ${m.brands_audited} brands, including those with unavailable checks.</p><div class="metric-strip">${metrics}</div><div class="card lb-tools"><form class="row" onsubmit="event.preventDefault();const d=document.getElementById('domIn').value.trim().replace(/^https?:\\/\\//i,'').split(/[/?#]/)[0];if(d)location.href='/audit/'+encodeURIComponent(d);"><label for="domIn">Check a domain now</label><input id="domIn" placeholder="your-store.com" required style="flex:1 1 185px"/><button type="submit" class="pri">Run a new check</button><button id="csvExport" type="button" onclick="dlCsv()">${IC.dl}Export CSV · all ${m.brands_audited}</button><a class="btn" href="/v1/ucp-leaderboard" target="_blank" rel="noopener">${IC.ext}JSON API</a></form></div><div class="card"><div class="lb-filters"><div class="row" role="group" aria-label="Filter snapshot">${filters}</div><div class="row" style="margin-top:12px"><input id="qBox" type="search" placeholder="Brand, domain or sector" oninput="searchRows()" aria-label="Filter by brand, domain or sector" aria-controls="tb"/><span id="visCount" class="mut" role="status">Showing ${m.brands_audited} of ${m.brands_audited} brands</span></div></div><div class="tbl-wrap lb-board"><table aria-label="Brand observations on ${measuredDate}"><thead><tr><th>Rank</th><th>Brand</th><th>Sector</th><th>Score</th><th>Google UCP</th><th>/llms.txt</th><th>A2A card</th><th>AI blocks</th><th>Audit</th></tr></thead><tbody id="tb">${brands.map(leaderboardRow).join('')}</tbody></table></div><div id="lbEmpty" class="box" hidden style="text-align:center"><p class="mut" style="margin:0 0 10px">No brands match the active filter.</p><button type="button" class="sm pri" onclick="resetFilt()">Reset filters</button></div><p class="lb-hint">EU and UK follow the region tags in the dataset. Brands tagged with both appear in each view. Select Check for a new report.</p></div><div class="card">${questions.map(([q,a])=>`<details><summary>${escHtml(q)}</summary><p>${escHtml(a)}</p></details>`).join('')}</div><div class="card"><h2 style="margin-top:0">Compare two brands</h2><div class="row" style="margin:12px 0"><a class="btn" href="/compare/allbirds-vs-amazon">Allbirds vs Amazon</a><a class="btn" href="/compare/paypal-vs-stripe">PayPal vs Stripe</a><a class="btn" href="/compare/chewy-vs-amazon">Chewy vs Amazon</a><a class="btn" href="/compare/gymshark-vs-nike">Gymshark vs Nike</a><a class="btn" href="/compare/zalando-vs-decathlon">Zalando vs Decathlon</a><a class="btn pri" href="/compare">${IC.vs}Choose two brands</a></div><pre>&lt;script src="${escHtml(origin)}/widget.js" data-theme="dark" async&gt;&lt;/script&gt;</pre></div>`;
  return renderPage({
    lang:'en',origin,canonical,title,desc,ogImg:`${origin}/og/ucp-leaderboard.svg`,activeNav:'leaderboard',
    jsonLd:[
      {
        '@context':'https://schema.org','@type':'Dataset',
        name:title,description:desc,url:canonical,dateModified:measuredDate,
        license:'https://creativecommons.org/licenses/by/4.0/',isAccessibleForFree:true,
        keywords:['Google UCP','Universal Commerce Protocol','llms.txt','A2A Agent Card','AI Shopping Readiness'],
        temporalCoverage:measuredDate,
        measurementTechnique:`Automated HTTP checks of /.well-known/ucp, /.well-known/agent-card.json, /llms.txt and /robots.txt. Only ${m.complete_count} complete observations contribute to the mean.`,
        creator:{'@type':'Organization',name:'Ultrathink Labs — EuroCompliance Studio',url:origin},
        distribution:[{'@type':'DataDownload',encodingFormat:'application/json',contentUrl:`${origin}/v1/ucp-leaderboard`}],
      },
      {'@context':'https://schema.org','@type':'FAQPage',mainEntity:questions.map(([name,text])=>({
        '@type':'Question',name,acceptedAnswer:{'@type':'Answer',text},
      }))},
    ],
    bodyHtml,showProCta:true,extraCss:LB_RESPONSIVE,script:lbScript(m.measured_at_utc,measuredDate),
  });
}


export function renderPublicAuditReportHtml(origin, domain, ucp, eu) {
  if (incompleteUcp(ucp) || incompleteEu(eu)) return incompleteReport(origin,[ucp],false,'',eu);
  const safeDom = escHtml(domain);
  const ucpScore = ucp.agentic_commerce_score, euScore = eu.compliance_score;
  const reportUrl = `${origin}/audit/${encodeURIComponent(domain)}`;
  const badgeMd = `[![${domain} AI & UCP Score ${ucpScore}/100](${origin}/badge/ucp?domain=${encodeURIComponent(domain)}&score=${ucpScore})](${reportUrl})`;
  const xShare = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${domain} scored ${ucpScore}/100 on Google UCP & AI-Search GEO (${euScore}/100 EU Compliance). Storefront report`)}&url=${encodeURIComponent(reportUrl)}`;
  const liShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(reportUrl)}`;
  const issues = [...(ucp?.issues || []), ...(eu?.findings || [])];
  const profile = ucp.generated_ucp_manifest;
  const example = !!profile?.ucp?.services?.['dev.ucp.shopping'];
  const profileNote = example
    ? 'This example assumes a UCP-compatible merchant service. Keep only capabilities your store implements and test each endpoint before publishing.'
    : 'This profile describes the services this site advertises. The audit checks the profile structure only.';
  const color = (s) => (s >= 80 ? 'var(--ok)' : s >= 50 ? 'var(--warn)' : 'var(--bad)');
  const bodyHtml = `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><a href="/ucp-leaderboard">Leaderboard</a><span>/</span><span>${safeDom}</span></nav>
<section class="masthead"><div class="kicker"><span class="dot"></span><span>Storefront audit</span></div><h1 style="overflow-wrap:anywhere">${safeDom} — Agentic Commerce &amp; EU Compliance</h1>
<p class="sub">This report covers Google UCP (<code>/.well-known/ucp</code>), <code>/llms.txt</code>, AI crawler rules, EU BFSG accessibility, DSGVO Google Fonts, and DNS DMARC/SPF.</p></section>
<div class="metric-strip"><div class="metric-item"><b style="color:${color(ucpScore)}">${ucpScore}/100</b><span>Google UCP &amp; GEO</span></div><div class="metric-item"><b style="color:${color(euScore)}">${euScore}/100</b><span>EU BFSG / DSGVO</span></div><div class="metric-item"><b style="color:${ucp?.ucp_valid ? 'var(--ok)' : 'var(--warn)'}">${ucp?.ucp_valid ? 'VALID' : ucp?.has_ucp_manifest ? 'INVALID' : 'MISSING'}</b><span>/.well-known/ucp</span></div><div class="metric-item"><b style="color:${ucp?.has_llms_txt ? 'var(--ok)' : 'var(--warn)'}">${ucp?.has_llms_txt ? 'FOUND' : 'MISSING'}</b><span>/llms.txt</span></div></div>
<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px"><strong>Share the report or a self-reported badge</strong><div class="row"><button type="button" class="pri" onclick="copyTxt(location.href,'Copied scorecard permalink')">${IC.copy}Copy Permalink</button><a class="btn" href="/compare?a=${encodeURIComponent(domain)}&amp;b=amazon.com">${IC.vs}Battle vs Amazon</a><a class="btn" href="${escHtml(xShare)}" target="_blank" rel="noopener">Share on X</a><a class="btn" href="${escHtml(liShare)}" target="_blank" rel="noopener">LinkedIn</a></div></div><div class="row"><img src="${escHtml(origin)}/badge/ucp?domain=${encodeURIComponent(domain)}&amp;score=${ucpScore}" alt="${safeDom} UCP Badge" style="max-width:100%;height:auto"/><input id="auditBadgeMd" type="text" readonly value="${escHtml(badgeMd)}" onclick="this.select()" style="flex:1 1 250px;min-width:0;font-size:12px" aria-label="Badge Markdown"/><button type="button" class="sm" onclick="copyTxt(document.getElementById('auditBadgeMd').value,'Copied badge Markdown')">${IC.copy}Copy Badge</button></div></div>
<div class="card"><h2 style="margin-top:0">Findings &amp; Actionable Fixes (${issues.length})</h2>${issues.length ? `<ul class="warn">${issues.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ul>` : '<p class="good" style="font-weight:700">✓ Zero automated Google UCP, GEO, or EU compliance issues detected.</p>'}</div>
<div class="card" style="overflow-wrap:anywhere"><h2 style="margin-top:0">${example?'UCP profile template':'UCP service profile'} for ${safeDom}</h2>
<p>${profileNote} A profile does not provide checkout, fulfillment or request signing.</p>
<details><summary style="cursor:pointer;padding:12px 0">Review <code>/.well-known/ucp</code> JSON</summary><pre tabindex="0" style="white-space:pre-wrap;overflow-wrap:anywhere">${escHtml(JSON.stringify(profile || {}, null, 2))}</pre></details>
<a class="btn" href="/woocommerce-ucp-generator" style="margin-top:12px">WooCommerce catalog template</a></div>`;

  return renderPage({
    lang: 'en', origin, canonical: reportUrl, robots: 'noindex, follow', activeNav: 'leaderboard',
    title: `${domain} — Google UCP, /llms.txt & EU Compliance Scorecard (${ucpScore}/100) | EuroCompliance Studio`,
    desc: `Storefront audit for ${domain}: Google UCP ${ucpScore}/100, EU BFSG/DSGVO/DMARC ${euScore}/100, /llms.txt & AI bot crawl analysis.`,
    ogImg: `${origin}/og/audit-${encodeURIComponent(domain)}.svg`, bodyHtml, showProCta: true,
  });
}

export function renderAtomFeedXml(origin) {
  const o = escXml(origin), updated = UCP_BENCHMARK_META.measured_at_utc;
  const items = [
    { id: `${origin}/ucp-leaderboard`, title: `Google UCP and crawler observations · ${updated.slice(0,10)}`, summary: summary(UCP_BENCHMARK_META), updated },
    ...[...GAP_TOOLS.values()].map((t) => ({ id: `${origin}${t.path}`, title: t.h1.replace(/<[^>]+>/g, ''), summary: t.desc })),
    ...Object.entries(PSEO_PAGES).map(([slug, p]) => ({ id: `${origin}${slug}`, title: p.h1, summary: p.capsule })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>EuroCompliance Studio &amp; Google UCP Index — Ultrathink Labs</title><link href="${o}/feed.xml" rel="self"/><link href="${o}/"/><updated>${updated}</updated><id>${o}/</id><author><name>Ultrathink Labs</name></author>${items.map((it) => `<entry><title>${escXml(it.title)}</title><link href="${escXml(it.id)}"/><id>${escXml(it.id)}</id><updated>${it.updated || '2026-12-06T12:00:00Z'}</updated><summary>${escXml(it.summary)}</summary></entry>`).join('')}</feed>`;
}
