/**
 * 2026 Agentic Web Viral Growth Engines (v2.5):
 * - Google A2A Protocol Agent Card (/.well-known/agent-card.json & /.well-known/agent.json)
 * - Cloudflare-style "Markdown for Agents" (Accept: text/markdown content negotiation)
 * - RFC 8288 HTTP Link auto-discovery headers
 * - Head-to-Head Viral Brand Comparison (/compare, /compare/<slug>, /v1/ucp-compare, /og/vs.svg)
 * - Embeddable Zero-Dependency Shadow-DOM Widget (/widget.js) for editorial backlinks
 */

import { auditUcpAndAgenticCommerce } from './engines_ucp.js';
import { UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS } from './leaderboard_html.js';
import { PSEO_PAGES } from './pseo_catalog.js';

const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

/** 10 high-intent pre-indexed Brand vs Brand Google UCP & AI-Search matchups. */
export const CURATED_COMPARISONS = {
  'allbirds-vs-amazon': ['allbirds.com', 'amazon.com', 'Shopify Plus DTC vs Global Marketplace'],
  'gymshark-vs-nike': ['gymshark.com', 'nike.com', 'Activewear DTC vs Global Sportswear'],
  'brooklinen-vs-ikea': ['brooklinen.com', 'ikea.com', 'Home DTC vs Global Furniture Retail'],
  'glossier-vs-walmart': ['glossier.com', 'walmart.com', 'Beauty DTC vs Mass US Retail'],
  'colourpop-vs-target': ['colourpop.com', 'target.com', 'Cosmetics DTC vs US Omnichannel Retail'],
  'shopify-vs-amazon': ['shopify.com', 'amazon.com', 'Commerce Platform vs Global Marketplace'],
  'zalando-vs-decathlon': ['zalando.de', 'decathlon.fr', 'DE Fashion vs FR Sports Retail (EU)'],
  'allbirds-vs-ebay': ['allbirds.com', 'ebay.com', 'Agentic Checkout DTC vs Legacy Marketplace'],
  'stripe-vs-figma': ['stripe.com', 'figma.com', 'Open AI Discovery vs AI-Bot Blocking SaaS'],
  'github-vs-openai': ['github.com', 'openai.com', 'Developer Platform vs Frontier AI Lab'],
  'paypal-vs-stripe': ['paypal.com', 'stripe.com', 'Live Google UCP Payments vs No UCP'],
  'chewy-vs-amazon': ['chewy.com', 'amazon.com', 'Pet Ecommerce UCP Leader vs AI-Blocking Amazon'],
};

const BENCHMARK_BY_DOMAIN = new Map(UCP_BENCHMARK_ROWS.map((r) => [r.domain.toLowerCase(), r]));

function escHtml(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Normalize a user-supplied domain string or return empty string if invalid. */
export function normalizePublicDomain(raw) {
  const clean = String(raw || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .split(/[/?#]/)[0]
    .replace(/^www\./i, '')
    .toLowerCase();
  return DOMAIN_RE.test(clean) ? clean : '';
}

/** Build RFC 8288 HTTP Link auto-discovery header for AI crawlers & agents. */
export function buildAgenticLinkHeader(origin) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return [
    `<${o}/llms.txt>; rel="describedby"; type="text/markdown"`,
    `<${o}/.well-known/ucp>; rel="https://ucp.dev/rel/manifest"; type="application/json"`,
    `<${o}/.well-known/mcp.json>; rel="https://modelcontextprotocol.io/rel/server"; type="application/json"`,
    `<${o}/.well-known/agent-card.json>; rel="https://a2a-protocol.org/rel/agent-card"; type="application/json"`,
    `<${o}/openapi.json>; rel="service-desc"; type="application/openapi+json"`,
  ].join(', ');
}

/** Detect whether the caller prefers Cloudflare-style Markdown for Agents (Accept: text/markdown or ?format=md). */
export function wantsMarkdownForAgents(request, url) {
  if (url.searchParams.get('format') === 'md') return true;
  const accept = (request.headers.get('accept') || '').toLowerCase();
  if (!accept.includes('text/markdown')) return false;
  const mdIdx = accept.indexOf('text/markdown');
  const htmlIdx = accept.indexOf('text/html');
  return htmlIdx === -1 || mdIdx < htmlIdx;
}

/** Build standard text/markdown response with token estimate & Content-Signal headers. */
export function markdownAgentResponse(markdown, origin, status = 200) {
  const body = String(markdown || '');
  const approxTokens = Math.max(1, Math.ceil(body.length / 4));
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'public, max-age=300',
      vary: 'Accept',
      'x-markdown-tokens': String(approxTokens),
      'content-signal': 'ai-train=yes, search=yes, ai-input=yes',
      link: buildAgenticLinkHeader(origin),
    },
  });
}

/** Build Google Agent2Agent (A2A) Protocol Agent Card (/.well-known/agent-card.json & /.well-known/agent.json). */
export function buildA2aAgentCard(origin, mcpToolCount = 24) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    protocolVersion: '0.3.0',
    name: 'Ultrathink Labs — EuroCompliance & Google UCP Agent',
    description:
      'Stateless zero-storage European statutory compliance (XRechnung 3.0.2 / Factur-X EN 16931, DATEV EXTF, EUDR TRACES GeoJSON repair, BFSG/DSGVO), Google UCP (/.well-known/ucp) & /llms.txt agentic commerce auditor, brand comparator, and cross-nation government data agent.',
    url: `${o}/mcp`,
    version: '3.0.0',
    documentationUrl: `${o}/llms-full.txt`,
    provider: { organization: 'Ultrathink Labs', url: o },
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
    authentication: { schemes: ['none', 'apiKey'] },
    defaultInputModes: ['application/json', 'text/plain'],
    defaultOutputModes: ['application/json', 'text/markdown'],
    interfaces: {
      mcp: `${o}/mcp`,
      mcp_discovery: `${o}/.well-known/mcp.json`,
      ucp_manifest: `${o}/.well-known/ucp`,
      openapi: `${o}/openapi.json`,
      llms_txt: `${o}/llms.txt`,
    },
    toolCount: mcpToolCount,
    skills: [
      {
        id: 'ucp-commerce-audit',
        name: 'Google UCP, A2A & /llms.txt Agentic Commerce Audit',
        description: 'Validate any store or domain for /.well-known/ucp, /.well-known/agent-card.json, /llms.txt, Markdown-for-Agents, and AI shopping bot rules.',
        tags: ['google-ucp', 'agentic-commerce', 'llms-txt', 'a2a', 'geo'],
        examples: ['Audit allbirds.com for Google UCP and AI bot readiness', 'Compare gymshark.com vs nike.com on agentic commerce'],
      },
      {
        id: 'eu-einvoice-en16931',
        name: 'EU EN 16931 E-Invoice Validator (XRechnung 3.0.2 / ZUGFeRD / Factur-X)',
        description: 'Validate UBL 2.1 and CII XML invoices deterministically, generate EPC GiroCode QR payloads, and export DATEV EXTF CSV with zero server storage.',
        tags: ['xrechnung', 'zugferd', 'factur-x', 'en16931', 'datev'],
        examples: ['Validate XRechnung 3.0.2 XML and generate DATEV EXTF CSV'],
      },
      {
        id: 'eudr-geojson-repair',
        name: 'EU EUDR TRACES-NT GeoJSON Validator & Auto-Repair',
        description: 'Repair winding order, precision, unclosed rings, polygons over 4 ha, and interior holes for EU Deforestation Regulation (EUDR) submissions.',
        tags: ['eudr', 'traces-nt', 'geojson', 'eu-compliance'],
        examples: ['Repair coffee farm polygon GeoJSON for EU TRACES-NT submission'],
      },
      {
        id: 'global-recalls-sovereign-registries',
        name: 'Global GTIN Recalls & Cross-Nation Sovereign Data Registries',
        description: 'Query FR RappelConso, US CPSC, EU RASFF recalls, EU TED tenders, US/UK HTS customs tariffs, Taiwan TWSE monthly revenue, and EU/LATAM KYB registries.',
        tags: ['recalls', 'gtin', 'tariffs', 'eu-ted', 'kyb'],
        examples: ['Check GTIN barcode recalls across EU and US', 'Fetch TSMC monthly revenue from TWSE'],
      },
    ],
  };
}

/** Run live head-to-head Google UCP, A2A, /llms.txt & AI-crawler comparison of two public domains. */
export async function compareTwoDomainsUcp(rawA, rawB) {
  const domA = normalizePublicDomain(rawA);
  const domB = normalizePublicDomain(rawB);
  if (!domA || !domB) {
    return { error: 'Supply two valid public domains in query params "a" and "b" (e.g. ?a=allbirds.com&b=amazon.com).', status: 400 };
  }
  const [resA, resB] = await Promise.all([
    auditUcpAndAgenticCommerce(`https://${domA}`),
    auditUcpAndAgenticCommerce(`https://${domB}`),
  ]);
  if (resA.blocked_ssrf || resB.blocked_ssrf) {
    return { error: 'Private, loopback, or forbidden domain blocked by SSRF guard.', status: 400 };
  }
  const scoreA = Number(resA.agentic_commerce_score || 0);
  const scoreB = Number(resB.agentic_commerce_score || 0);
  const winner = scoreA > scoreB ? domA : scoreB > scoreA ? domB : 'tie';
  const margin = Math.abs(scoreA - scoreB);
  return {
    status: 200,
    compared_at_utc: new Date().toISOString(),
    winner,
    score_margin: margin,
    summary:
      winner === 'tie'
        ? `${domA} and ${domB} tied at ${scoreA}/100 on Google UCP & AI-Search Readiness.`
        : `${winner} leads by +${margin} points (${Math.max(scoreA, scoreB)}/100 vs ${Math.min(scoreA, scoreB)}/100) on 2026 Google UCP & AI-Search Readiness.`,
    domain_a: resA,
    domain_b: resB,
  };
}

/** Render instant (<5ms) 1200x630 Head-to-Head VS OpenGraph SVG card for X, LinkedIn, Slack & Discord unfurls. */
export function renderCompareOgSvg(domA, domB, scoreAOpt = null, scoreBOpt = null) {
  const cleanA = normalizePublicDomain(domA) || 'allbirds.com';
  const cleanB = normalizePublicDomain(domB) || 'amazon.com';
  const rowA = BENCHMARK_BY_DOMAIN.get(cleanA);
  const rowB = BENCHMARK_BY_DOMAIN.get(cleanB);
  const nameA = escHtml((rowA?.brand || cleanA).slice(0, 22));
  const nameB = escHtml((rowB?.brand || cleanB).slice(0, 22));
  const sA = Number.isFinite(scoreAOpt) ? Math.max(0, Math.min(100, Math.round(scoreAOpt))) : (rowA?.score ?? null);
  const sB = Number.isFinite(scoreBOpt) ? Math.max(0, Math.min(100, Math.round(scoreBOpt))) : (rowB?.score ?? null);
  const txtA = sA !== null ? `${sA}/100` : 'LIVE';
  const txtB = sB !== null ? `${sB}/100` : 'LIVE';
  const colA = sA === null ? '#38bdf8' : sA >= 80 ? '#34d399' : sA >= 50 ? '#fbbf24' : '#f87171';
  const colB = sB === null ? '#38bdf8' : sB >= 80 ? '#34d399' : sB >= 50 ? '#fbbf24' : '#f87171';
  const subA = rowA ? `${rowA.has_ucp ? 'UCP LIVE' : 'NO UCP'} · ${rowA.has_llms_txt ? 'llms.txt ✓' : 'no llms.txt'}` : escHtml(cleanA);
  const subB = rowB ? `${rowB.has_ucp ? 'UCP LIVE' : 'NO UCP'} · ${rowB.has_llms_txt ? 'llms.txt ✓' : 'no llms.txt'}` : escHtml(cleanB);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#051326"/><stop offset="50%" stop-color="#070d1a"/><stop offset="100%" stop-color="#19091e"/></linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="44" y="44" width="1112" height="542" rx="28" fill="#0b1326" stroke="#1e293b" stroke-width="2"/>
  <text x="600" y="106" text-anchor="middle" fill="#22d3ee" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="18" font-weight="800" letter-spacing="2.2">2026 GOOGLE UCP &amp; AI-SEARCH BATTLE CARD</text>
  <rect x="86" y="148" width="450" height="330" rx="22" fill="#020617" stroke="${colA}" stroke-width="2.5"/>
  <rect x="664" y="148" width="450" height="330" rx="22" fill="#020617" stroke="${colB}" stroke-width="2.5"/>
  <circle cx="600" cy="313" r="46" fill="#06b6d4"/>
  <text x="600" y="325" text-anchor="middle" fill="#04111d" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="32" font-weight="900">VS</text>
  <text x="311" y="218" text-anchor="middle" fill="#f8fafc" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="34" font-weight="800">${nameA}</text>
  <text x="311" y="330" text-anchor="middle" fill="${colA}" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="76" font-weight="900">${txtA}</text>
  <text x="311" y="405" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace,Consolas,monospace" font-size="20">${escHtml(subA)}</text>
  <text x="889" y="218" text-anchor="middle" fill="#f8fafc" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="34" font-weight="800">${nameB}</text>
  <text x="889" y="330" text-anchor="middle" fill="${colB}" font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="76" font-weight="900">${txtB}</text>
  <text x="889" y="405" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace,Consolas,monospace" font-size="20">${escHtml(subB)}</text>
  <text x="600" y="544" text-anchor="middle" fill="#64748b" font-family="ui-monospace,Consolas,monospace" font-size="17">eurocompliancestudio.com/compare · Live /.well-known/ucp · /llms.txt · A2A Agent Card</text>
</svg>`;
}

/** Render interactive Head-to-Head Brand Comparison HTML page (/compare and /compare/<slug>). */
export function renderCompareHtml(origin, cmp, slug = '') {
  const a = cmp.domain_a;
  const b = cmp.domain_b;
  const domA = a.domain;
  const domB = b.domain;
  const sA = a.agentic_commerce_score;
  const sB = b.agentic_commerce_score;
  const canonical = slug ? `${origin}/compare/${encodeURIComponent(slug)}` : `${origin}/compare?a=${encodeURIComponent(domA)}&b=${encodeURIComponent(domB)}`;
  const ogImg = slug
    ? `${origin}/og/compare-${encodeURIComponent(slug)}.svg`
    : `${origin}/og/vs.svg?a=${encodeURIComponent(domA)}&b=${encodeURIComponent(domB)}&sa=${sA}&sb=${sB}`;
  const title = `${domA} (${sA}/100) vs ${domB} (${sB}/100) — Google UCP, A2A & /llms.txt Comparison | EuroCompliance Studio`;
  const desc = `${cmp.summary} Live edge comparison of /.well-known/ucp, /llms.txt, A2A agent card, Markdown-for-Agents, and AI shopping bot crawl rules.`;
  const shareText = `${domA} (${sA}/100) vs ${domB} (${sB}/100) on 2026 Google UCP & AI-Search Readiness — ${cmp.summary}`;
  const xShare = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(canonical)}`;
  const liShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonical)}`;
  const robotsMeta = slug ? 'index, follow' : 'noindex, follow';

  const row = (label, vA, vB) => `<tr><td><strong>${label}</strong></td><td>${vA}</td><td>${vB}</td></tr>`;
  const pill = (ok, yesTxt, noTxt) => `<span class="pill ${ok ? 'g' : 'r'}">${ok ? yesTxt : noTxt}</span>`;
  const matchupsHtml = Object.entries(CURATED_COMPARISONS)
    .map(([s, [d1, d2]]) => `<a class="btn" style="font-size:11px;padding:6px 10px" href="/compare/${s}">${escHtml(d1)} vs ${escHtml(d2)}</a>`)
    .join(' ');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escHtml(desc)}" />
  <meta name="robots" content="${robotsMeta}" />
  <link rel="canonical" href="${escHtml(canonical)}" />
  <meta property="og:title" content="${escHtml(title)}" />
  <meta property="og:description" content="${escHtml(desc)}" />
  <meta property="og:url" content="${escHtml(canonical)}" />
  <meta property="og:image" content="${escHtml(ogImg)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="${escHtml(ogImg)}" />
  <style>:root{--bg:#070d1a;--card:#0f172a;--line:#1e293b;--fg:#f8fafc;--mut:#94a3b8;--acc:#06b6d4}
*{box-sizing:border-box} body{margin:0;background:radial-gradient(circle at top right,#0f2942 0%,var(--bg) 52%);color:var(--fg);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;min-height:100vh}
.wrap{max-width:1080px;margin:0 auto;padding:24px 18px 64px}
.brand{font-size:11px;font-weight:800;letter-spacing:.14em;color:var(--acc);text-transform:uppercase}
h1{margin:4px 0 6px;font-size:26px} .sub{color:var(--mut);margin:0 0 18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:16px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.vs-grid{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:center;margin:16px 0}
@media(max-width:700px){.vs-grid{grid-template-columns:1fr}}
.side{background:#020617;border:1px solid var(--line);border-radius:14px;padding:18px;text-align:center}
.side.win{border-color:#10b981;box-shadow:0 0 0 1px #10b98144}
.sc{font-size:48px;font-weight:900;line-height:1.1;margin:8px 0}
.vs-badge{background:var(--acc);color:#04111d;font-weight:900;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;margin:0 auto}
input{background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:9px 12px;font:13px ui-monospace,monospace}
button,.btn{padding:9px 14px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-weight:700;font-size:12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
button.pri,.btn.pri{background:var(--acc);color:#04111d;border-color:#22d3ee}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{padding:10px 8px;border-bottom:1px solid var(--line);text-align:left}
th{color:var(--mut);font-size:11px;text-transform:uppercase}
.pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700}
.g{background:#10b98122;color:#34d399;border:1px solid #10b98155}
.r{background:#ef444422;color:#fca5a5;border:1px solid #ef444455}
a{color:#7dd3fc}</style>
</head>
<body>
<div class="wrap">
  <div class="row" style="justify-content:space-between;margin-bottom:14px">
    <div class="brand">ULTRATHINK LABS · HEAD-TO-HEAD AGENTIC COMMERCE BATTLE</div>
    <div class="row"><a class="btn" href="/ucp-leaderboard">Top 30 Leaderboard</a><a class="btn" href="/">EuroCompliance Studio</a><a class="btn pri" href="/ucp-validator">Fix Your Store</a></div>
  </div>
  <h1>${escHtml(domA)} vs ${escHtml(domB)} — Google UCP &amp; AI-Search Readiness</h1>
  <p class="sub">${escHtml(cmp.summary)}</p>

  <div class="vs-grid">
    <div class="side ${cmp.winner === domA ? 'win' : ''}">
      <div class="brand">${cmp.winner === domA ? '★ LEADER' : 'CHALLENGER'}</div>
      <h2 style="margin:6px 0 0">${escHtml(domA)}</h2>
      <div class="sc" style="color:${sA >= 80 ? '#34d399' : sA >= 50 ? '#fbbf24' : '#f87171'}">${sA}/100</div>
      <a class="btn" href="/audit/${encodeURIComponent(domA)}">Full Audit Report →</a>
    </div>
    <div class="vs-badge">VS</div>
    <div class="side ${cmp.winner === domB ? 'win' : ''}">
      <div class="brand">${cmp.winner === domB ? '★ LEADER' : 'CHALLENGER'}</div>
      <h2 style="margin:6px 0 0">${escHtml(domB)}</h2>
      <div class="sc" style="color:${sB >= 80 ? '#34d399' : sB >= 50 ? '#fbbf24' : '#f87171'}">${sB}/100</div>
      <a class="btn" href="/audit/${encodeURIComponent(domB)}">Full Audit Report →</a>
    </div>
  </div>

  <div class="card">
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      <strong>Share This Battle Card (Auto-Unfurls 1200×630 Score Image)</strong>
      <div class="row">
        <button class="pri" onclick="navigator.clipboard.writeText(location.href);this.textContent='Copied Battle URL ✓'">Copy Battle Link</button>
        <a class="btn" href="${xShare}" target="_blank" rel="noopener">Post on X</a>
        <a class="btn" href="${liShare}" target="_blank" rel="noopener">Share on LinkedIn</a>
      </div>
    </div>
    <table>
      <thead><tr><th>2026 Agentic Signal</th><th>${escHtml(domA)}</th><th>${escHtml(domB)}</th></tr></thead>
      <tbody>
        ${row('Google UCP (/.well-known/ucp)', pill(a.ucp_valid, `VALID (${escHtml(a.ucp_version)})`, a.has_ucp_manifest ? 'INVALID' : 'MISSING'), pill(b.ucp_valid, `VALID (${escHtml(b.ucp_version)})`, b.has_ucp_manifest ? 'INVALID' : 'MISSING'))}
        ${row('UCP Capabilities Count', escHtml(String((a.ucp_capabilities || []).length)), escHtml(String((b.ucp_capabilities || []).length)))}
        ${row('/llms.txt AI Index', pill(a.has_llms_txt, 'FOUND', 'MISSING'), pill(b.has_llms_txt, 'FOUND', 'MISSING'))}
        ${row('Google A2A Agent Card', pill(a.has_a2a_agent_card, 'LIVE', 'MISSING'), pill(b.has_a2a_agent_card, 'LIVE', 'MISSING'))}
        ${row('Markdown for Agents (Accept)', pill(a.supports_markdown_for_agents, 'SUPPORTED', 'HTML ONLY'), pill(b.supports_markdown_for_agents, 'SUPPORTED', 'HTML ONLY'))}
        ${row('AI Crawlers Blocked (robots.txt)', a.blocked_ai_bots.length ? `<span class="pill r">${escHtml(a.blocked_ai_bots.join(', '))}</span>` : '<span class="pill g">Open</span>', b.blocked_ai_bots.length ? `<span class="pill r">${escHtml(b.blocked_ai_bots.join(', '))}</span>` : '<span class="pill g">Open</span>')}
      </tbody>
    </table>
  </div>

  <div class="card">
    <strong style="display:block;margin-bottom:8px">Compare Any Two Stores or Competitors Live</strong>
    <form class="row" action="/compare" method="GET">
      <input name="a" value="${escHtml(domA)}" placeholder="your-store.com" style="flex:1;min-width:190px" />
      <span style="font-weight:800;color:var(--acc)">VS</span>
      <input name="b" value="${escHtml(domB)}" placeholder="competitor.com" style="flex:1;min-width:190px" />
      <button type="submit" class="pri">Run Live Battle →</button>
    </form>
  </div>

  <div class="card">
    <strong style="display:block;margin-bottom:8px">Trending 2026 Global Brand Matchups</strong>
    <div class="row">${matchupsHtml}</div>
  </div>
</div>
</body></html>`;
}

/** Render a clean Markdown-for-Agents view of any key page when Accept: text/markdown or ?format=md is requested. */
export function renderPageMarkdown(path, origin, extra = {}) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  if (path === '/ucp-leaderboard') {
    const lines = UCP_BENCHMARK_ROWS.map((r, i) => `| #${i + 1} | ${r.brand} (\`${r.domain}\`) | ${r.sector} | ${r.score}/100 | ${r.has_ucp ? `LIVE (${r.ucp_version})` : 'MISSING'} | ${r.has_llms_txt ? 'YES' : 'NO'} | ${r.blocked_ai_bots.join(', ') || 'Open'} |`).join('\n');
    return `# 2026 Google UCP & /llms.txt Global Adoption Leaderboard (Top 30 Brands)\n\n> Measured live ${UCP_BENCHMARK_META.measured_at_utc} by Ultrathink Labs (${o}/ucp-leaderboard). 100% of audited Shopify Plus DTC leaders score 100/100 with live \`/.well-known/ucp\`, while Amazon (5/100), eBay (5/100), Walmart (35/100), Nike, IKEA, Zalando, and Decathlon have zero UCP support.\n\n- **UCP Adopted:** ${UCP_BENCHMARK_META.ucp_adopted_pct}% (${UCP_BENCHMARK_META.ucp_adopted_count}/30)\n- **\`/llms.txt\` Live:** ${UCP_BENCHMARK_META.llms_txt_pct}% (${UCP_BENCHMARK_META.llms_txt_count}/30)\n- **Blocking AI Bots:** ${UCP_BENCHMARK_META.blocking_ai_bots_pct}% (${UCP_BENCHMARK_META.blocking_ai_bots_count}/30)\n- **JSON API:** ${o}/v1/ucp-leaderboard\n\n| Rank | Brand | Sector | Score | Google UCP | /llms.txt | AI Bots |\n| :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n${lines}\n`;
  }
  if (extra.compare) {
    const c = extra.compare;
    const a = c.domain_a;
    const b = c.domain_b;
    return `# ${a.domain} (${a.agentic_commerce_score}/100) vs ${b.domain} (${b.agentic_commerce_score}/100) — Google UCP & AI-Search Comparison\n\n> ${c.summary}\n\n| Signal | ${a.domain} | ${b.domain} |\n| :--- | :--- | :--- |\n| Score | ${a.agentic_commerce_score}/100 | ${b.agentic_commerce_score}/100 |\n| \`/.well-known/ucp\` | ${a.ucp_valid ? `VALID (${a.ucp_version})` : 'MISSING'} | ${b.ucp_valid ? `VALID (${b.ucp_version})` : 'MISSING'} |\n| \`/llms.txt\` | ${a.has_llms_txt} | ${b.has_llms_txt} |\n| A2A Agent Card | ${a.has_a2a_agent_card} | ${b.has_a2a_agent_card} |\n| Markdown for Agents | ${a.supports_markdown_for_agents} | ${b.supports_markdown_for_agents} |\n| Blocked AI Bots | ${a.blocked_ai_bots.join(', ') || 'None'} | ${b.blocked_ai_bots.join(', ') || 'None'} |\n\n- Live API: \`GET ${o}/v1/ucp-compare?a=${a.domain}&b=${b.domain}\`\n`;
  }
  if (extra.audit) {
    const { domain, ucp, eu } = extra.audit;
    return `# ${domain} — Live Google UCP, A2A & EU Compliance Scorecard\n\n- **Google UCP & Agentic Commerce Score:** ${ucp.agentic_commerce_score}/100\n- **EU BFSG / DSGVO / DMARC Score:** ${eu.compliance_score}/100\n- **\`/.well-known/ucp\`:** ${ucp.ucp_valid ? `VALID (${ucp.ucp_version})` : 'MISSING'}\n- **\`/llms.txt\`:** ${ucp.has_llms_txt}\n- **Google A2A Agent Card:** ${ucp.has_a2a_agent_card}\n- **Markdown for Agents:** ${ucp.supports_markdown_for_agents}\n- **Blocked AI Bots:** ${(ucp.blocked_ai_bots || []).join(', ') || 'None'}\n- **Canonical Report:** ${o}/audit/${domain}\n`;
  }
  const pCfg = PSEO_PAGES[path];
  if (pCfg) {
    const faqMd = (pCfg.faqs || []).map(([q, a]) => `### ${q}\n${a}`).join('\n\n');
    return `# ${pCfg.h1}\n\n> ${pCfg.capsule}\n\n- **Live Interactive Tool:** ${o}${path}\n- **Language:** ${pCfg.lang.toUpperCase()}\n- **Zero-Storage Guarantee:** Runs 100% statelessly at Cloudflare Edge with zero file retention.\n- **Remote MCP Endpoint:** \`POST ${o}/mcp\`\n- **OpenAPI 3.1 Spec:** ${o}/openapi.json\n\n## Frequently Asked Questions\n\n${faqMd}\n`;
  }
  if (path && path !== '/') {
    const pretty = path.slice(1).replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return `# ${pretty} — EuroCompliance Studio (Ultrathink Labs)\n\n- **Interactive Zero-Storage Web Tool:** ${o}${path}\n- **OpenAPI 3.1 Spec (37 Endpoints):** ${o}/openapi.json\n- **Remote MCP Server (36 Read-Only Tools):** \`POST ${o}/mcp\`\n- **Google A2A Agent Card:** ${o}/.well-known/agent-card.json\n- **Google UCP Manifest:** ${o}/.well-known/ucp\n- **Full Machine Reference:** ${o}/llms-full.txt\n`;
  }
  return `# Ultrathink Labs — EuroCompliance Studio & 2026 Agentic Web Edge MCP\n\n> Zero-storage EU compliance toolkit (XRechnung 3.0.2 / Factur-X EN 16931, DATEV EXTF, EUDR TRACES GeoJSON, BFSG/DSGVO), Google UCP (\`/.well-known/ucp\`) & A2A auditor, Top-30 Brand Leaderboard, and 24 read-only Remote MCP tools.\n\n## Discovery & Machine Endpoints\n- Remote MCP (Streamable HTTP JSON-RPC 2.0): \`POST ${o}/mcp\`\n- MCP Discovery Card: ${o}/.well-known/mcp.json\n- Google UCP Manifest: ${o}/.well-known/ucp\n- Google A2A Agent Card: ${o}/.well-known/agent-card.json\n- OpenAPI 3.1 Spec (25 endpoints): ${o}/openapi.json\n- Full Reference Index: ${o}/llms-full.txt\n- Top-30 Google UCP Leaderboard: ${o}/ucp-leaderboard\n- Head-to-Head Brand Battle: ${o}/compare/allbirds-vs-amazon\n- Embeddable Blog Widget: \`<script src="${o}/widget.js" async></script>\`\n`;
}

/** Render zero-dependency Shadow-DOM embeddable mini-auditor widget (/widget.js) with zero innerHTML XSS sinks. */
export function renderEmbedWidgetJs(origin) {
  const apiOrigin = origin.includes('eurocompliancestudio.com') ? 'https://api.eurocompliancestudio.com' : origin;
  const webOrigin = origin.includes('eurocompliancestudio.com') ? 'https://eurocompliancestudio.com' : origin;
  return `(function(){
  if (window.__ultrathinkUcpWidgetLoaded) return;
  window.__ultrathinkUcpWidgetLoaded = true;
  var cur = document.currentScript;
  var theme = (cur && cur.getAttribute('data-theme')) === 'light' ? 'light' : 'dark';
  var host = document.getElementById('ultrathink-ucp-widget');
  if (!host) {
    host = document.createElement('div');
    if (cur && cur.parentNode) cur.parentNode.insertBefore(host, cur.nextSibling);
    else document.body.appendChild(host);
  }
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  var bg = theme === 'light' ? '#ffffff' : '#0b1326';
  var fg = theme === 'light' ? '#0f172a' : '#f8fafc';
  var mut = theme === 'light' ? '#475569' : '#94a3b8';
  var bd = theme === 'light' ? '#cbd5e1' : '#1e293b';
  var inpBg = theme === 'light' ? '#f8fafc' : '#020617';
  var style = document.createElement('style');
  style.textContent = '.ut-w{font:13px/1.45 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:'+bg+';color:'+fg+';border:1px solid '+bd+';border-radius:12px;padding:14px;max-width:480px}.ut-h{font-size:11px;font-weight:800;letter-spacing:.1em;color:#06b6d4;text-transform:uppercase;margin-bottom:4px}.ut-t{font-size:15px;font-weight:800;margin:0 0 8px}.ut-f{display:flex;gap:6px}.ut-i{flex:1;background:'+inpBg+';color:'+fg+';border:1px solid '+bd+';border-radius:8px;padding:8px 10px;font:12px ui-monospace,monospace}.ut-b{background:#06b6d4;color:#04111d;border:0;border-radius:8px;padding:8px 12px;font-weight:800;font-size:12px;cursor:pointer}.ut-r{margin-top:10px;font-size:12px;color:'+mut+'}.ut-a{color:#06b6d4;font-weight:700;text-decoration:none;display:inline-block;margin-top:6px}';
  var box = document.createElement('div');
  box.className = 'ut-w';
  var hdr = document.createElement('div');
  hdr.className = 'ut-h';
  hdr.textContent = '2026 Google UCP & AI-Search Checker';
  var title = document.createElement('div');
  title.className = 'ut-t';
  title.textContent = 'Check /.well-known/ucp, A2A & /llms.txt';
  var form = document.createElement('form');
  form.className = 'ut-f';
  var inp = document.createElement('input');
  inp.className = 'ut-i';
  inp.placeholder = 'allbirds.com';
  inp.setAttribute('aria-label', 'Store domain');
  var btn = document.createElement('button');
  btn.className = 'ut-b';
  btn.type = 'submit';
  btn.textContent = 'Audit Free';
  var res = document.createElement('div');
  res.className = 'ut-r';
  var link = document.createElement('a');
  link.className = 'ut-a';
  link.href = '${webOrigin}/ucp-validator';
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'Powered by EuroCompliance Studio (Free Google UCP Validator) →';
  form.appendChild(inp);
  form.appendChild(btn);
  box.appendChild(hdr);
  box.appendChild(title);
  box.appendChild(form);
  box.appendChild(res);
  box.appendChild(link);
  root.appendChild(style);
  root.appendChild(box);
  form.addEventListener('submit', function(ev) {
    ev.preventDefault();
    var dom = (inp.value || '').trim().replace(/^https?:\\/\\//i, '').split(/[/?#]/)[0];
    if (!dom) return;
    res.textContent = 'Auditing ' + dom + ' on Cloudflare Edge...';
    fetch('${apiOrigin}/v1/ucp-audit?url=' + encodeURIComponent('https://' + dom))
      .then(function(r) { return r.json(); })
      .then(function(j) {
        var d = j && j.data && j.data[0];
        if (!d || d.blocked_ssrf) { res.textContent = 'Please enter a valid public domain.'; return; }
        res.textContent = 'Score: ' + d.agentic_commerce_score + '/100 · UCP: ' + (d.ucp_valid ? 'VALID (' + d.ucp_version + ')' : 'MISSING') + ' · /llms.txt: ' + (d.has_llms_txt ? 'YES' : 'NO') + ' · A2A: ' + (d.has_a2a_agent_card ? 'LIVE' : 'NO');
        link.href = '${webOrigin}/audit/' + encodeURIComponent(d.domain || dom);
        link.textContent = 'Open Full Scorecard & Free UCP Fix for ' + (d.domain || dom) + ' →';
      })
      .catch(function() { res.textContent = 'Audit request failed. Open EuroCompliance Studio directly.'; });
  });
})();`;
}
