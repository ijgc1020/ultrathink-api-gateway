import { SEC_TRIAL_URL } from './trial.js';
import { SEC_EXPORT_GUIDE, SEC_EXPORT_URL } from './x402_pages.js';
import release from '../server.json' with { type:'json' };
/** Agentic Web Viral Stack (v3.1): A2A Agent Card, Markdown-for-Agents, RFC 8288 Link, Cached /compare & Shadow-DOM /widget.js. */

import { auditUcpAndAgenticCommerce } from './engines_ucp.js';
import { PSEO_PAGES } from './pseo_catalog.js';
import { IC, renderPage } from './ssr_kit.js';
import { GAP_TOOLS } from './tool_catalog.js';
import { incompleteReport, incompleteUcp, incompleteEu } from './incomplete.js';
import { benchmarkFacts } from './leaderboard_html.js';
import { BENCHMARK_BY_DOMAIN, UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS } from './ucp_top100_data.js';
import { BASE_HEADERS, checkNotModified, createConcurrencyGate, escHtml, fnv1aEtag, memoSet } from './utils.js';

const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export const CURATED_COMPARISONS = {
  'allbirds-vs-amazon': ['allbirds.com', 'amazon.com', 'Shopify Plus DTC vs Global Marketplace'],
  'gymshark-vs-nike': ['gymshark.com', 'nike.com', 'Activewear DTC vs Global Sportswear'],
  'brooklinen-vs-ikea': ['brooklinen.com', 'ikea.com', 'Home DTC vs Global Furniture Retail'],
  'glossier-vs-walmart': ['glossier.com', 'walmart.com', 'Beauty DTC vs Mass US Retail'],
  'colourpop-vs-target': ['colourpop.com', 'target.com', 'Cosmetics DTC vs US Omnichannel Retail'],
  'shopify-vs-amazon': ['shopify.com', 'amazon.com', 'Commerce Platform vs Global Marketplace'],
  'zalando-vs-decathlon': ['zalando.de', 'decathlon.fr', 'DE Fashion vs FR Sports Retail (EU)'],
  'allbirds-vs-ebay': ['allbirds.com', 'ebay.com', 'Agentic Checkout DTC vs Legacy Marketplace'],
  'stripe-vs-figma': ['stripe.com', 'figma.com', 'Payments Platform vs Design Software'],
  'github-vs-openai': ['github.com', 'openai.com', 'Developer Platform vs Frontier AI Lab'],
  'paypal-vs-stripe': ['paypal.com', 'stripe.com', 'Two Global Payment Platforms'],
  'chewy-vs-amazon': ['chewy.com', 'amazon.com', 'Pet Retail vs Global Marketplace'],
};

export const CURATED_MAP = new Map(Object.entries(CURATED_COMPARISONS));
const COMPARE_MEMO = new Map();
const MATCHUPS_HTML = [...CURATED_MAP.entries()]
  .map(([s, [d1, d2]]) => `<a class="btn sm" href="/compare/${s}">${escHtml(d1)} vs ${escHtml(d2)}</a>`)
  .join(' ');

export function normalizePublicDomain(raw) {
  const clean = String(raw || '').trim().replace(/^https?:\/\//i, '').split(/[/?#]/)[0].replace(/^www\./i, '').toLowerCase();
  return DOMAIN_RE.test(clean) ? clean : '';
}

export function buildAgenticLinkHeader(origin) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return [
    `<${o}/llms.txt>; rel="describedby"; type="text/markdown"`,
    `<${o}/.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"`,
    `<${o}/.well-known/ucp>; rel="https://ucp.dev/rel/manifest"; type="application/json"`,
    `<${o}/.well-known/x402>; rel="https://x402.org/rel/catalog"; type="application/json"`,
    `<${o}/.well-known/mcp.json>; rel="https://modelcontextprotocol.io/rel/server"; type="application/json"`,
    `<${o}/.well-known/mcp/server-card.json>; rel="https://modelcontextprotocol.io/rel/server-card"; type="application/json"`,
    `<${o}/mcp/server-card>; rel="https://modelcontextprotocol.io/rel/server-card"; type="application/mcp-server-card+json"`,
    `<${o}/.well-known/agent-card.json>; rel="https://a2a-protocol.org/rel/agent-card"; type="application/json"`,
    `<${o}/openapi.json>; rel="service-desc"; type="application/openapi+json"`,
  ].join(', ');
}

// Prefer a specific media range to a wildcard for the same representation.
// For equal preferences keep the client's order, then default to HTML.
const formats = { html:'text/html', md:'text/markdown', json:'application/json' };
export function pageFormat(request, url, json = false) {
  const explicit = url.searchParams.get('format');
  if (explicit === 'md' || explicit === 'html' || (explicit === 'json' && json)) return explicit;
  const accept = request.headers.get('accept')?.toLowerCase();
  if (!accept || accept==='*/*') return 'html';
  const ranges = new Map();
  for (const part of accept.split(',')) {
    const [raw,...parameters] = part.split(';');
    const type = raw.trim();
    const weight = parameters.map(p=>p.trim()).find(p=>/^q\s*=/.test(p));
    const value = weight ? Number(weight.slice(weight.indexOf('=')+1)) : 1;
    const q = value>0 && value<=1 ? value : 0;
    if (!ranges.has(type) || q>ranges.get(type).q) ranges.set(type,{q,order:ranges.size});
  }
  let format = null, best = 0, order = Infinity;
  for (const key of json ? ['html','md','json'] : ['html','md']) {
    const type = formats[key];
    const range = ranges.get(type) ?? ranges.get(type.split('/')[0]+'/*') ?? ranges.get('*/*');
    if (range?.q && (range.q>best || (range.q===best && range.order<order))) {
      format=key;
      best=range.q;
      order=range.order;
    }
  }
  return format;
}

export function wantsMarkdownForAgents(request,url) {
  return url.searchParams.get('format')==='md' ||
    (/text\/markdown/i.test(request.headers.get('accept')||'') && pageFormat(request,url)==='md');
}

export function markdownAgentResponse(markdown, origin, request = null, status = 200) {
  const body = String(markdown || '');
  const etag = fnv1aEtag(body);
  const headers = {
    'content-type': 'text/markdown; charset=utf-8', ...BASE_HEADERS,
    'cache-control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400',
    etag, vary: 'Accept', 'x-markdown-tokens': String(Math.max(1, Math.ceil(body.length / 4))),
    'content-signal': 'ai-train=yes, search=yes, ai-input=yes', link: buildAgenticLinkHeader(origin),
  };
  if (request?.headers?.get?.('if-none-match')) {
    const nm = checkNotModified(request, etag, headers);
    if (nm) return nm;
  }
  return new Response(request?.method==='HEAD' ? null : body, { status, headers });
}

export function buildA2aAgentCard(origin, mcpToolCount = 41) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    protocolVersion: '0.3.0',
    name: 'Ultrathink Labs — EuroCompliance & Google UCP Agent',
    description: 'Stateless zero-storage European statutory compliance (XRechnung 3.0.2 / Factur-X EN 16931, invoice review CSV, EUDR TRACES GeoJSON & Sentinel-2, EU CBAM/DPP/GPSR, BFSG/DSGVO), Google UCP (/.well-known/ucp) & /llms.txt agentic commerce auditor, brand comparator, and dual-chain (Base+Solana) x402 v2 Agent Decision Desk.',
    url: `${o}/mcp`, version: release.version, documentationUrl: `${o}/llms-full.txt`,
    provider: { organization: 'Ultrathink Labs', url: o },
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
    authentication: { schemes: ['none', 'apiKey', 'x402'] },
    defaultInputModes: ['application/json', 'text/plain'],
    defaultOutputModes: ['application/json', 'text/markdown'],
    interfaces: { actors: `${o}/actors.json`, api_catalog: `${o}/.well-known/api-catalog`, ai_catalog: `${o}/.well-known/ai-catalog.json`, agent_skills: `${o}/.well-known/agent-skills/index.json`, mcp: `${o}/mcp`, mcp_discovery: `${o}/.well-known/mcp.json`, mcp_server_card: `${o}/.well-known/mcp/server-card.json`, mcp_strict_server_card: `${o}/mcp/server-card`, ucp_manifest: `${o}/.well-known/ucp`, x402_catalog: `${o}/.well-known/x402`, skill_md: `${o}/skill.md`, benchmarks: SEC_TRIAL_URL, openapi: `${o}/openapi.json`, llms_txt: `${o}/llms.txt` },
    ecosystem: {
      whatagentsbuy_grade_a: 'https://whatagentsbuy.com/s/api.eurocompliancestudio.com',
      glama_connector: 'https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway',
      npm_cli: 'https://www.npmjs.com/package/ultrathink-decision-desk',
      npm_n8n_node: 'https://www.npmjs.com/package/n8n-nodes-ultrathink-data',
      chrome_web_store_v1_3_0: 'https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj',
      shopify_app: 'https://app.eurocompliancestudio.com/',
    },
    toolCount: mcpToolCount,
    skills: [
      { id:'sec-filing-research', name:'SEC ownership filings', description:'Use equity_dd_verdict for filing research. Open '+SEC_EXPORT_URL+' to preview transactions and download a source-linked CSV in the browser.', tags:['sec','filings','csv'], examples:['Show recent NVDA filings and flag any missing records'] },
      { id: 'ucp-commerce-audit', name: 'Google UCP, A2A & /llms.txt Agentic Commerce Audit', description: 'Validate /.well-known/ucp, /.well-known/agent-card.json, /llms.txt, Markdown-for-Agents, and AI shopping bot rules.', tags: ['google-ucp', 'agentic-commerce', 'llms-txt', 'a2a', 'geo'], examples: ['Audit allbirds.com for Google UCP and AI bot readiness', 'Compare gymshark.com vs nike.com on agentic commerce'] },
      { id: 'eu-einvoice-en16931', name: 'EU EN 16931 E-Invoice Validator & Generator', description: 'Validate & generate UBL 2.1 XRechnung and CII Factur-X XML invoices, EPC GiroCode, and invoice review CSV with zero storage.', tags: ['xrechnung', 'zugferd', 'factur-x', 'en16931', 'datev'], examples: ['Validate XRechnung 3.0.2 XML and generate invoice review CSV'] },
      { id: 'eudr-geojson-repair', name: 'EU EUDR TRACES-NT GeoJSON Repair & Sentinel-2 Pre-Screen', description: 'Convert CSV/KML/GeoJSON farm plots, repair TRACES geometry, and pre-screen against Copernicus Sentinel-2.', tags: ['eudr', 'traces-nt', 'geojson', 'eu-compliance'], examples: ['Repair coffee farm polygon GeoJSON for EU TRACES-NT submission'] },
      { id: 'global-recalls-sovereign-registries', name: 'Global GTIN Recalls & Sovereign Data Registries', description: 'Query FR RappelConso, US CPSC, EU RASFF, EU TED tenders, US/UK HTS tariffs, Taiwan TWSE, and EU/LATAM KYB.', tags: ['recalls', 'gtin', 'tariffs', 'eu-ted', 'kyb'], examples: ['Check GTIN barcode recalls across EU and US', 'Fetch TSMC monthly revenue from TWSE'] },
    ],
  };
}

/** Head-to-head Google UCP comparison with 10-minute isolate memo (eliminates repeat 12-subrequest fan-out). */
export async function compareTwoDomainsUcp(rawA, rawB) {
  const domA = normalizePublicDomain(rawA), domB = normalizePublicDomain(rawB);
  if (!domA || !domB) return { error: 'Supply two valid public domains in query params "a" and "b" (e.g. ?a=allbirds.com&b=amazon.com).', status: 400 };
  const key = `${domA}|${domB}`;
  const hit = COMPARE_MEMO.get(key);
  if (hit && hit.exp > Date.now()) return hit.data;

  const gate = createConcurrencyGate(4);
  const [resA, resB] = await Promise.all([
    auditUcpAndAgenticCommerce(`https://${domA}`, { gate }),
    auditUcpAndAgenticCommerce(`https://${domB}`, { gate }),
  ]);
  if (resA.blocked_ssrf || resB.blocked_ssrf) return { error: 'Private, loopback, or forbidden domain blocked by SSRF guard.', status: 400 };
  if (incompleteUcp(resA) || incompleteUcp(resB)) {
    return {status:200, compared_at_utc:new Date().toISOString(), partial:true, winner:null, score_margin:null,
      summary:'Some sources were unavailable. Retry to compare these stores.', domain_a:resA, domain_b:resB};
  }
  const scoreA = resA.agentic_commerce_score, scoreB = resB.agentic_commerce_score;
  const winner = scoreA > scoreB ? domA : scoreB > scoreA ? domB : 'tie';
  const margin = Math.abs(scoreA - scoreB);
  const data = {
    status: 200, compared_at_utc: new Date().toISOString(), winner, score_margin: margin,
    summary: winner === 'tie' ? `${domA} and ${domB} tied at ${scoreA}/100 on Google UCP & AI-Search Readiness.` : `${winner} leads by +${margin} points (${Math.max(scoreA, scoreB)}/100 vs ${Math.min(scoreA, scoreB)}/100) on 2026 Google UCP & AI-Search Readiness.`,
    domain_a: resA, domain_b: resB,
  };
  memoSet(COMPARE_MEMO, key, { data, exp: Date.now() + 600_000 }, 128);
  return data;
}

export function renderCompareOgSvg(domA, domB, scoreAOpt = null, scoreBOpt = null) {
  const cleanA = normalizePublicDomain(domA) || 'allbirds.com', cleanB = normalizePublicDomain(domB) || 'amazon.com';
  const rowA = BENCHMARK_BY_DOMAIN.get(cleanA), rowB = BENCHMARK_BY_DOMAIN.get(cleanB);
  const nameA = escHtml((rowA?.brand || cleanA).slice(0, 22)), nameB = escHtml((rowB?.brand || cleanB).slice(0, 22));
  const sA = Number.isFinite(scoreAOpt) ? Math.max(0, Math.min(100, Math.round(scoreAOpt))) : (rowA?.score ?? null);
  const sB = Number.isFinite(scoreBOpt) ? Math.max(0, Math.min(100, Math.round(scoreBOpt))) : (rowB?.score ?? null);
  const col = (s) => (s === null ? '#60a5fa' : s >= 80 ? '#34d399' : s >= 50 ? '#fbbf24' : '#f87171');
  const sub = (r, score) => {
    if (Number.isFinite(score)) return 'Provided score';
    if (!r) return 'No snapshot';
    if (r.partial) return 'Incomplete checks';
    return (r.has_ucp ? 'UCP detected' : 'UCP not detected')+' · '+(r.has_llms_txt ? 'llms.txt detected' : 'llms.txt not detected');
  };
  const dateLabel = [scoreAOpt,scoreBOpt].every(Number.isFinite) ? 'Provided scores' : 'Snapshot '+UCP_BENCHMARK_META.measured_at_utc.slice(0,10)+' UTC';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#0d0e11"/><rect x="44" y="44" width="1112" height="542" rx="16" fill="#14161a" stroke="#2c303a" stroke-width="1.5"/><text x="600" y="102" text-anchor="middle" fill="#8e949f" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="700" letter-spacing="2.4">GOOGLE UCP &amp; AI-SEARCH BENCHMARK COMPARISON</text><line x1="86" y1="126" x2="1114" y2="126" stroke="#252932"/><rect x="86" y="152" width="464" height="328" rx="12" fill="#101216" stroke="${col(sA)}" stroke-width="1.8"/><rect x="650" y="152" width="464" height="328" rx="12" fill="#101216" stroke="${col(sB)}" stroke-width="1.8"/><rect x="568" y="294" width="64" height="42" rx="8" fill="#f3f2ee"/><text x="600" y="321" text-anchor="middle" fill="#0d0e11" font-family="ui-monospace,Consolas,monospace" font-size="18" font-weight="800">VS</text><text x="318" y="220" text-anchor="middle" fill="#f3f2ee" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="34" font-weight="800">${nameA}</text><text x="318" y="330" text-anchor="middle" fill="${col(sA)}" font-family="ui-monospace,Consolas,monospace" font-size="72" font-weight="800">${sA !== null ? `${sA}/100` : '—'}</text><text x="318" y="406" text-anchor="middle" fill="#8e949f" font-family="ui-monospace,Consolas,monospace" font-size="16">${escHtml(sub(rowA, scoreAOpt))}</text><text x="882" y="220" text-anchor="middle" fill="#f3f2ee" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="34" font-weight="800">${nameB}</text><text x="882" y="330" text-anchor="middle" fill="${col(sB)}" font-family="ui-monospace,Consolas,monospace" font-size="72" font-weight="800">${sB !== null ? `${sB}/100` : '—'}</text><text x="882" y="406" text-anchor="middle" fill="#8e949f" font-family="ui-monospace,Consolas,monospace" font-size="16">${escHtml(sub(rowB, scoreBOpt))}</text><text x="600" y="544" text-anchor="middle" fill="#8e949f" font-family="ui-monospace,Consolas,monospace" font-size="15">eurocompliancestudio.com/compare · ${dateLabel}</text></svg>`;
}

/** Build a complete benchmark snapshot fallback comparison for curated /compare/<slug> when live probes are incomplete. */
export function buildSnapshotComparison(domA, domB) {
  const rowA = BENCHMARK_BY_DOMAIN.get(domA), rowB = BENCHMARK_BY_DOMAIN.get(domB);
  if (!rowA || !rowB || rowA.partial || rowB.partial) return null;
  const toSite = (r) => ({
    domain: r.domain, url: `https://${r.domain}`, partial: false, unavailable: [],
    agentic_commerce_score: r.score, has_ucp_manifest: r.has_ucp, ucp_valid: r.has_ucp,
    ucp_version: r.ucp_version || '', ucp_capabilities: [],
    has_llms_txt: r.has_llms_txt, has_a2a_agent_card: r.has_a2a,
    supports_markdown_for_agents: false, blocked_ai_bots: r.blocked_ai_bots || [],
  });
  const a = toSite(rowA), b = toSite(rowB);
  const sA = a.agentic_commerce_score, sB = b.agentic_commerce_score;
  const winner = sA > sB ? domA : sB > sA ? domB : 'tie';
  const margin = Math.abs(sA - sB);
  const snapDate = UCP_BENCHMARK_META.measured_at_utc.slice(0, 10);
  return {
    status: 200, snapshot: true, snapshot_date: snapDate, compared_at_utc: UCP_BENCHMARK_META.measured_at_utc,
    winner, score_margin: margin,
    summary: winner === 'tie'
      ? `${domA} and ${domB} tied at ${sA}/100 in the ${snapDate} UTC benchmark snapshot (live probes temporarily incomplete).`
      : `${winner} led by +${margin} points (${Math.max(sA, sB)}/100 vs ${Math.min(sA, sB)}/100) in the ${snapDate} UTC benchmark snapshot (live probes temporarily incomplete).`,
    domain_a: a, domain_b: b,
  };
}

export function renderCompareHtml(origin, cmp, slug = '') {
  const a = cmp.domain_a, b = cmp.domain_b, domA = a.domain, domB = b.domain, sA = a.agentic_commerce_score, sB = b.agentic_commerce_score;
  if (cmp.partial || incompleteUcp(a) || incompleteUcp(b)) return incompleteReport(origin,[a,b],false,slug);
  const canonical = slug ? `${origin}/compare/${encodeURIComponent(slug)}` : `${origin}/compare?a=${encodeURIComponent(domA)}&b=${encodeURIComponent(domB)}`;
  const ogImg = slug ? `${origin}/og/compare-${encodeURIComponent(slug)}.svg` : `${origin}/og/vs.svg?a=${encodeURIComponent(domA)}&b=${encodeURIComponent(domB)}&sa=${sA}&sb=${sB}`;
  const title = `${domA} (${sA}/100) vs ${domB} (${sB}/100) — Google UCP, A2A & /llms.txt Comparison | EuroCompliance Studio`;
  const desc = `${cmp.summary} Live edge comparison of /.well-known/ucp, /llms.txt, A2A agent card, Markdown-for-Agents, and AI bot rules.`;
  const shareText = `${domA} (${sA}/100) vs ${domB} (${sB}/100) on 2026 Google UCP & AI-Search Readiness — ${cmp.summary}`;
  const xShare = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(canonical)}`;
  const liShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonical)}`;
  const row = (l, vA, vB) => `<tr><td><strong>${l}</strong></td><td>${vA}</td><td>${vB}</td></tr>`;
  const st = (ok, y, n) => `<span class="st ${ok ? 'g' : 'r'}">${ok ? y : n}</span>`;
  const col = (s) => (s >= 80 ? 'var(--ok)' : s >= 50 ? 'var(--warn)' : 'var(--bad)');
  const snapBanner = cmp.snapshot
    ? `<div class="box" style="border-left:3px solid var(--warn);margin-bottom:var(--s4)"><strong>Snapshot ${escHtml(cmp.snapshot_date)} UTC</strong> · Live probes were temporarily incomplete; showing the latest verified benchmark snapshot. <a href="${escHtml(canonical)}">Retry live check</a></div>`
    : '';

  const bodyHtml = `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><a href="/compare">Compare</a><span>/</span><span>${escHtml(domA)} vs ${escHtml(domB)}</span></nav>
<section class="spec-hd"><div class="kicker"><span class="dot"></span><span>${cmp.snapshot ? `Snapshot ${escHtml(cmp.snapshot_date)} UTC` : 'Storefront discovery'}</span></div>
<h1>${escHtml(domA)} vs ${escHtml(domB)} — Google UCP &amp; AI-Search</h1><p class="sub">${escHtml(cmp.summary)}</p></section>
${snapBanner}<div class="vs-grid"><div class="side ${cmp.winner === domA ? 'win' : ''}"><span class="st ${cmp.winner === domA ? 'g' : 'w'}">${cmp.winner === domA ? 'Leader' : cmp.winner==='tie' ? 'Tied' : 'Challenger'}</span><h2 style="margin:10px 0 0">${escHtml(domA)}</h2><div class="sc" style="color:${col(sA)}">${sA}/100</div><a class="btn" href="/audit/${encodeURIComponent(domA)}">Full Audit Report →</a></div><div class="vs-sep">VS</div><div class="side ${cmp.winner === domB ? 'win' : ''}"><span class="st ${cmp.winner === domB ? 'g' : 'w'}">${cmp.winner === domB ? 'Leader' : cmp.winner==='tie' ? 'Tied' : 'Challenger'}</span><h2 style="margin:10px 0 0">${escHtml(domB)}</h2><div class="sc" style="color:${col(sB)}">${sB}/100</div><a class="btn" href="/audit/${encodeURIComponent(domB)}">Full Audit Report →</a></div></div>
<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:14px"><strong>Discovery checks</strong><div class="row"><button class="pri sm" onclick="copyTxt(location.href,'Comparison link copied')">${IC.copy}Copy comparison link</button><a class="btn sm" href="${escHtml(xShare)}" target="_blank" rel="noopener">Post on X</a><a class="btn sm" href="${escHtml(liShare)}" target="_blank" rel="noopener">LinkedIn</a></div></div>
<div class="tbl-wrap"><table><thead><tr><th>2026 Agentic Signal</th><th>${escHtml(domA)}</th><th>${escHtml(domB)}</th></tr></thead><tbody>
${row('Google UCP (/.well-known/ucp)', st(a.ucp_valid, `Valid (${escHtml(a.ucp_version)})`, a.has_ucp_manifest ? 'Invalid' : 'Missing'), st(b.ucp_valid, `Valid (${escHtml(b.ucp_version)})`, b.has_ucp_manifest ? 'Invalid' : 'Missing'))}
${row('UCP Capabilities Count', escHtml(String((a.ucp_capabilities || []).length)), escHtml(String((b.ucp_capabilities || []).length)))}
${row('/llms.txt AI Index', st(a.has_llms_txt, 'Found', 'Missing'), st(b.has_llms_txt, 'Found', 'Missing'))}
${row('Google A2A Agent Card', st(a.has_a2a_agent_card, 'Found', 'Missing'), st(b.has_a2a_agent_card, 'Found', 'Missing'))}
${row('Markdown for Agents', st(a.supports_markdown_for_agents, 'Supported', 'Not detected'), st(b.supports_markdown_for_agents, 'Supported', 'Not detected'))}
${row('AI Crawlers Blocked', a.blocked_ai_bots.length ? `<span class="st r">${escHtml(a.blocked_ai_bots.join(', '))}</span>` : '<span class="st g">None detected</span>', b.blocked_ai_bots.length ? `<span class="st r">${escHtml(b.blocked_ai_bots.join(', '))}</span>` : '<span class="st g">None detected</span>')}
</tbody></table></div></div>
<div class="card"><h2 style="margin-top:0">Compare Any Two Public Stores Live</h2><form class="row" action="/compare" method="GET" style="margin-top:10px"><input name="a" value="${escHtml(domA)}" placeholder="your-store.com" style="flex:1;min-width:190px" aria-label="Domain A"/><span style="font:800 12px var(--f-mono);color:var(--mut)">VS</span><input name="b" value="${escHtml(domB)}" placeholder="competitor.com" style="flex:1;min-width:190px" aria-label="Domain B"/><button type="submit" class="pri">${IC.vs}Run Live Battle</button></form></div>
<div class="card"><h2 style="margin-top:0">Trending 2026 Global Brand Matchups</h2><div class="row" style="margin-top:10px">${MATCHUPS_HTML}</div></div>`;

  return renderPage({ lang: 'en', origin, canonical, robots: slug ? 'index, follow' : 'noindex, follow', activeNav: 'compare', title, desc, ogImg, bodyHtml, showProCta: true,
    extraCss: '.vs-grid .side h2,.spec-hd h1{overflow-wrap:anywhere}.tbl-wrap table{width:100%;table-layout:fixed}.tbl-wrap td,.tbl-wrap th,.tbl-wrap .st{white-space:normal;overflow-wrap:anywhere}.tbl-wrap .st{max-width:100%}' +
      '@media(max-width:500px){.tbl-wrap th,.tbl-wrap td{font-size:12px;padding:10px 4px}.side .sc{font-size:36px}.side{padding-inline:10px}.tbl-wrap .st::before{display:none}}' });
}

export function renderPageMarkdown(path, origin, extra = {}) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  const m = UCP_BENCHMARK_META;
  if (path === '/ucp-leaderboard') {
    const label=flag=>flag==null?'Unavailable':flag?'Detected':'Not detected';
    const facts=benchmarkFacts(m).map(({name,count,pct,unknown})=>
      `- **${name}** ${pct}% (${count}/${m.brands_audited}), ${unknown} unknown`).join('\n');
    const lines=UCP_BENCHMARK_ROWS.map((r,i)=>{
      const parts=[
        r.partial?'—':'#'+(i+1),r.brand+' (`'+r.domain+'`)',r.sector,r.region,r.partial?'Unranked':r.score+'/100',
        label(r.has_ucp)+(r.ucp_version?' ('+r.ucp_version+')':''),
        label(r.has_llms_txt),label(r.has_a2a),
        r.blocked_ai_bots==null?'Unavailable':r.blocked_ai_bots.join(', ') || 'None detected',
      ];
      return '| '+parts.map(value=>value.replaceAll('|','&#124;')).join(' | ')+' |';
    }).join('\n');
    return `# ${m.measured_at_utc.slice(0,4)} Google UCP & /llms.txt Global Adoption Leaderboard (${m.brands_audited} Brands)

> Snapshot recorded ${m.measured_at_utc} by Ultrathink Labs (${o}/ucp-leaderboard).

The mean score was ${m.avg_score}/100 across ${m.complete_count} complete checks. ${m.partial_count} brands with incomplete checks are unranked.
Signals detected in the sample use all ${m.brands_audited} brands as the denominator. Unknown checks are reported separately.

${facts}
- **JSON API** ${o}/v1/ucp-leaderboard

| Rank | Brand | Sector | Region | Score | Google UCP | /llms.txt | A2A card | AI blocks |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${lines}
`;
  }
  if (extra.compare) {
    const { domain_a: a, domain_b: b, summary, snapshot, snapshot_date: snapDate } = extra.compare;
    if (extra.compare.partial || incompleteUcp(a) || incompleteUcp(b)) return incompleteReport(o,[a,b],true);
    const snapNote = snapshot ? `\n> **Snapshot ${snapDate} UTC:** Live probes were temporarily incomplete; showing the latest verified benchmark snapshot.\n` : '';
    return `# ${a.domain} (${a.agentic_commerce_score}/100) vs ${b.domain} (${b.agentic_commerce_score}/100) — Google UCP & AI-Search Comparison\n\n> ${summary}\n${snapNote}\n| Signal | ${a.domain} | ${b.domain} |\n| :--- | :--- | :--- |\n| Score | ${a.agentic_commerce_score}/100 | ${b.agentic_commerce_score}/100 |\n| \`/.well-known/ucp\` | ${a.ucp_valid ? `VALID (${a.ucp_version})` : a.has_ucp_manifest ? 'INVALID' : 'MISSING'} | ${b.ucp_valid ? `VALID (${b.ucp_version})` : b.has_ucp_manifest ? 'INVALID' : 'MISSING'} |\n| \`/llms.txt\` | ${a.has_llms_txt} | ${b.has_llms_txt} |\n| A2A Agent Card | ${a.has_a2a_agent_card} | ${b.has_a2a_agent_card} |\n| Markdown for Agents | ${a.supports_markdown_for_agents} | ${b.supports_markdown_for_agents} |\n| Blocked AI Bots | ${a.blocked_ai_bots.join(', ') || 'None'} | ${b.blocked_ai_bots.join(', ') || 'None'} |\n\n- Live API: \`GET ${o}/v1/ucp-compare?a=${a.domain}&b=${b.domain}\`\n`;
  }
  if (extra.audit) {
    const { domain, ucp, eu } = extra.audit;
    if (incompleteUcp(ucp) || incompleteEu(eu)) return incompleteReport(o,[ucp],true,'',eu);
    return `# ${domain} — Live Google UCP, A2A & EU Compliance Scorecard\n\n- **Google UCP & Agentic Commerce Score:** ${ucp.agentic_commerce_score}/100\n- **EU BFSG / DSGVO / DMARC Score:** ${eu.compliance_score}/100\n- **\`/.well-known/ucp\`:** ${ucp.ucp_valid ? `VALID (${ucp.ucp_version})` : ucp.has_ucp_manifest ? 'INVALID' : 'MISSING'}\n- **\`/llms.txt\`:** ${ucp.has_llms_txt}\n- **Google A2A Agent Card:** ${ucp.has_a2a_agent_card}\n- **Markdown for Agents:** ${ucp.supports_markdown_for_agents}\n- **Blocked AI Bots:** ${(ucp.blocked_ai_bots || []).join(', ') || 'None'}\n- **Canonical Report:** ${o}/audit/${domain}\n`;
  }
  if (path === '/mcp-tools-directory' && Array.isArray(extra.mcpTools)) {
    const pCfg = PSEO_PAGES[path];
    const rows = extra.mcpTools.map((t) => {
      const tierTag = t.tier === 'x402'
        ? `\`x402 $${t.priceUsd} USDC\` · Free sandbox: ${t.demoExamples}`
        : '`free` · read-only';
      const params = (t.params || []).map((p) => `\`${p}\``).join(', ') || 'none';
      return `- **\`${t.name}\`** (${tierTag}) — ${t.description}\n  - Parameters: ${params}`;
    }).join('\n');
    return `# ${pCfg.h1} (${extra.mcpTools.length} tools)\n\n> ${pCfg.capsule}\n\n- **Streamable HTTP MCP Endpoint:** \`POST ${o}/mcp\`\n- **SEP-1649 Server Card:** ${o}/.well-known/mcp/server-card.json\n- **OpenAPI 3.1 Spec (50 REST endpoints):** ${o}/openapi.json\n- **x402 v2 Catalog:** ${o}/.well-known/x402\n- **Free SEC Trial & Benchmarks:** ${o}/benchmarks\n\n## All ${extra.mcpTools.length} MCP Tools\n\n${rows}\n`;
  }
  if (path === '/integrations') {
    return `# Ultrathink Data — Integrations & Setup Guide\n\n> Review SEC transactions in a spreadsheet, connect 41 remote MCP tools (or scoped 1–21 tool verticals), audit pages in Chrome, query from Google Sheets, screen Shopify catalogs, or schedule n8n and Apify workflows.\n\n## SEC Filing Research & CSV Export\n${SEC_EXPORT_GUIDE}\n\n## Remote MCP & Standalone CLI\n- **Streamable HTTP MCP Endpoint (All 41 tools):** \`POST https://api.eurocompliancestudio.com/mcp\`\n- **Scoped Vertical Endpoints (~85% fewer schema tokens):** \`/mcp/desk\` (5 tools), \`/mcp/sec\`, \`/mcp/markets\`, \`/mcp/crypto\`, \`/mcp/eu\`, \`/mcp/web\` (or \`?toolset=desk,sec\` / \`X-MCP-Toolsets\`)\n- **SEP-1649 Server Card:** ${o}/.well-known/mcp/server-card.json\n- **41 MCP Tools Directory:** ${o}/mcp-tools-directory\n- **npm CLI & Stdio Bridge (\`ultrathink-decision-desk@1.7.2\`):** \`npx -y ultrathink-decision-desk equity NVDA --free --json\` (https://www.npmjs.com/package/ultrathink-decision-desk)\n- **Verified Ecosystem:** [WhatAgentsBuy Grade A](https://whatagentsbuy.com/s/api.eurocompliancestudio.com) · [Glama MCP Connector](https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway)\n\n## Google Sheets, Chrome, Shopify, n8n & Apify\n- **Google Sheets (\`#sheets\`):** Import SEC CSV exports directly or call \`https://api.eurocompliancestudio.com/v1/*\` via Google Apps Script \`UrlFetchApp.fetch()\`. RapidAPI keys work on \`*.p.rapidapi.com\` only (not direct \`X-API-Key\`).\n- **Chrome Web Store Extension v1.3.0 (GEO & llms.txt SEO Auditor):** https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj\n- **Shopify App (GEO & Recall Shield):** https://app.eurocompliancestudio.com/\n- **Self-Hosted n8n Community Node (\`n8n-nodes-ultrathink-data@2.3.0\`):** https://www.npmjs.com/package/n8n-nodes-ultrathink-data\n- **Apify Actor Directory:** ${o}/actors (${o}/actors.json)\n\n## Support & Policies\n- **Support Issues:** https://github.com/ijgc1020/ultrathink-labs-hub/issues\n- **Privacy Policy:** ${o}/privacy · **Terms of Service:** ${o}/terms\n`;
  }
  if (path === '/privacy') {
    return `# Privacy Policy — Ultrathink Labs & EuroCompliance Studio\n\n> Updated December 13, 2026 · Ultrathink Labs (Ian G.)\n\n## Zero-Storage Commitment\nEuroCompliance Studio, the GEO & llms.txt SEO Auditor Chrome Extension, the Shopify GEO & Recall Shield app, and the Ultrathink Edge Data API are engineered for stateless processing. We do not store, sell, log, or train AI models on uploaded XML invoices, GeoJSON plot polygons, scanned web pages, or merchant product catalogs.\n\n## 1. Chrome Extension (GEO & llms.txt SEO Auditor)\nInspects headings, metadata, links, and structured data locally in the active tab; requests five same-site discovery files without cookies. Version 1.3 clears the old activation flag and does not save optional keys to disk.\n\n## 2. Ultrathink Data for Sheets\nSends only formula arguments over HTTPS to \`api.eurocompliancestudio.com\`. Google Apps Script may cache complete results up to ten minutes. Optional direct keys can be removed via **Remove saved key**.\n\n## 3. EuroCompliance Studio & Edge API Gateway\n- E-Invoice XML (XRechnung / ZUGFeRD / Factur-X) and EUDR GeoJSON payloads are validated in volatile Cloudflare Worker memory and immediately discarded.\n- Zero invoice PDFs, XML documents, IBANs, or GeoJSON files are written to disk, KV, R2, or third-party storage.\n- Public registry endpoints query official government APIs (EU TED, TWSE, USITC, UK HMRC, INSEE/BODACC, BOE, EMA CTIS, CPSC, RappelConso).\n\n## 4. Payments & Billing\nCommercial subscriptions are processed exclusively by RapidAPI, Apify, Shopify Billing, or Stripe. Ultrathink Labs never sees or stores payment card details.\n\n## 5. GDPR / DSGVO & Contact\nUse your billing provider support channel or ${o}/integrations#help.\n`;
  }
  if (path === '/terms') {
    return `# Terms of Service — Ultrathink Labs & EuroCompliance Studio\n\n> Effective Date: December 1, 2026 · Provider: Ultrathink Labs\n\n## 1. Scope of Automated Diagnostics\nEuroCompliance Studio, Ultrathink Edge Data APIs, Chrome Extension, Apify Actors, and Shopify tools provide deterministic automated pre-flight checks, format conversions, and public-registry normalization. Outputs do not constitute legal, tax, customs, or regulatory advice; users remain responsible for official filings.\n\n## 2. Acceptable Use\nDo not abuse rate limits, attempt SSRF against private networks, bypass access controls, or resell personal data in violation of GDPR/DSGVO or official open-data licenses.\n\n## 3. Pro Subscriptions & Refunds\nSubscriptions billed via RapidAPI, Apify, Shopify, or Stripe may be canceled anytime from the respective billing portal before the next renewal date.\n\n## 4. Disclaimer & Liability\nSoftware and APIs are provided "AS IS" without warranty of uninterrupted upstream availability. Aggregate liability is limited to fees paid in the prior 30 days.\n\n- Canonical page: ${o}/terms\n`;
  }
  const pCfg = PSEO_PAGES[path];
  if (pCfg) {
    const faqMd = (pCfg.faqs || []).map(([q, a]) => `### ${q}\n${a}`).join('\n\n');
    return `# ${pCfg.h1}\n\n> ${pCfg.capsule}\n\n- **Live Interactive Tool:** ${o}${path}\n- **Language:** ${pCfg.lang.toUpperCase()}\n- **Zero-Storage Guarantee:** Stateless Cloudflare Edge processing.\n- **Remote MCP:** \`POST ${o}/mcp\`\n- **OpenAPI 3.1:** ${o}/openapi.json\n\n## Frequently Asked Questions\n\n${faqMd}\n`;
  }
  const gap = GAP_TOOLS.get(path);
  if (gap) {
    return `# ${gap.h1.replace(/<[^>]+>/g, '')}\n\n> ${gap.desc}\n\n- **Interactive Zero-Storage Web Tool:** ${o}${path}\n- **OpenAPI 3.1 Spec (50 Endpoints):** ${o}/openapi.json\n- **Remote MCP Server (41 Read-Only Tools):** \`POST ${o}/mcp\`\n- **Google A2A Agent Card:** ${o}/.well-known/agent-card.json\n`;
  }
  return `# Ultrathink Labs — EuroCompliance Studio & 2026 Agentic Web Edge MCP\n\n> Zero-storage EU compliance toolkit (XRechnung 3.0.2 / Factur-X EN 16931, invoice review CSV, EUDR TRACES GeoJSON & Sentinel-2, EU CBAM/DPP/GPSR, BFSG/DSGVO), Google UCP (\`/.well-known/ucp\`) & A2A auditor, Top-${m.brands_audited} Brand Leaderboard, 50 Edge API endpoints, and 41 Remote MCP tools.\n\n## SEC ownership filings\n\n${SEC_EXPORT_GUIDE}\n\n## Discovery & Machine Endpoints\n- Remote MCP (Streamable HTTP JSON-RPC 2.0): \`POST ${o}/mcp\`\n- MCP Discovery Card: ${o}/.well-known/mcp.json\n- Google UCP Manifest: ${o}/.well-known/ucp\n- Google A2A Agent Card: ${o}/.well-known/agent-card.json\n- OpenAPI 3.1 Spec (50 endpoints): ${o}/openapi.json\n- Full Reference Index: ${o}/llms-full.txt\n- Apify Actor directory with required fields and dated rates: ${o}/actors.json\n- Top-${m.brands_audited} Google UCP Leaderboard: ${o}/ucp-leaderboard\n- Brand Battle: ${o}/compare/allbirds-vs-amazon\n- Embed Widget: \`<script src="${o}/widget.js" async></script>\`\n`;
}

export {renderEmbedWidgetJs} from './embed.js';
