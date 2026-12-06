/** Agentic Web Viral Stack (v3.1): A2A Agent Card, Markdown-for-Agents, RFC 8288 Link, Cached /compare & Shadow-DOM /widget.js. */

import { auditUcpAndAgenticCommerce } from './engines_ucp.js';
import { PSEO_PAGES } from './pseo_catalog.js';
import { IC, renderPage } from './ssr_kit.js';
import { GAP_TOOLS } from './tool_catalog.js';
import { BENCHMARK_BY_DOMAIN, UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS } from './ucp_top100_data.js';
import { BASE_HEADERS, checkNotModified, escHtml, fnv1aEtag, memoSet } from './utils.js';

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
  'stripe-vs-figma': ['stripe.com', 'figma.com', 'Open AI Discovery vs AI-Bot Blocking SaaS'],
  'github-vs-openai': ['github.com', 'openai.com', 'Developer Platform vs Frontier AI Lab'],
  'paypal-vs-stripe': ['paypal.com', 'stripe.com', 'Live Google UCP Payments vs No UCP'],
  'chewy-vs-amazon': ['chewy.com', 'amazon.com', 'Pet Ecommerce UCP Leader vs AI-Blocking Amazon'],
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
    `<${o}/.well-known/ucp>; rel="https://ucp.dev/rel/manifest"; type="application/json"`,
    `<${o}/.well-known/mcp.json>; rel="https://modelcontextprotocol.io/rel/server"; type="application/json"`,
    `<${o}/.well-known/agent-card.json>; rel="https://a2a-protocol.org/rel/agent-card"; type="application/json"`,
    `<${o}/openapi.json>; rel="service-desc"; type="application/openapi+json"`,
  ].join(', ');
}

export function wantsMarkdownForAgents(request, url) {
  if (url.searchParams.get('format') === 'md') return true;
  const accept = (request.headers.get('accept') || '').toLowerCase();
  if (!accept.includes('text/markdown')) return false;
  const mdIdx = accept.indexOf('text/markdown'), htmlIdx = accept.indexOf('text/html');
  return htmlIdx === -1 || mdIdx < htmlIdx;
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
  return new Response(body, { status, headers });
}

export function buildA2aAgentCard(origin, mcpToolCount = 36) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  return {
    protocolVersion: '0.3.0',
    name: 'Ultrathink Labs — EuroCompliance & Google UCP Agent',
    description: 'Stateless zero-storage European statutory compliance (XRechnung 3.0.2 / Factur-X EN 16931, DATEV EXTF, EUDR TRACES GeoJSON & Sentinel-2, EU CBAM/DPP/GPSR, BFSG/DSGVO), Google UCP (/.well-known/ucp) & /llms.txt agentic commerce auditor, brand comparator, and cross-nation government data agent.',
    url: `${o}/mcp`, version: '3.0.0', documentationUrl: `${o}/llms-full.txt`,
    provider: { organization: 'Ultrathink Labs', url: o },
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
    authentication: { schemes: ['none', 'apiKey'] },
    defaultInputModes: ['application/json', 'text/plain'],
    defaultOutputModes: ['application/json', 'text/markdown'],
    interfaces: { mcp: `${o}/mcp`, mcp_discovery: `${o}/.well-known/mcp.json`, ucp_manifest: `${o}/.well-known/ucp`, openapi: `${o}/openapi.json`, llms_txt: `${o}/llms.txt` },
    toolCount: mcpToolCount,
    skills: [
      { id: 'ucp-commerce-audit', name: 'Google UCP, A2A & /llms.txt Agentic Commerce Audit', description: 'Validate /.well-known/ucp, /.well-known/agent-card.json, /llms.txt, Markdown-for-Agents, and AI shopping bot rules.', tags: ['google-ucp', 'agentic-commerce', 'llms-txt', 'a2a', 'geo'], examples: ['Audit allbirds.com for Google UCP and AI bot readiness', 'Compare gymshark.com vs nike.com on agentic commerce'] },
      { id: 'eu-einvoice-en16931', name: 'EU EN 16931 E-Invoice Validator & Generator', description: 'Validate & generate UBL 2.1 XRechnung and CII Factur-X XML invoices, EPC GiroCode, and DATEV EXTF CSV with zero storage.', tags: ['xrechnung', 'zugferd', 'factur-x', 'en16931', 'datev'], examples: ['Validate XRechnung 3.0.2 XML and generate DATEV EXTF CSV'] },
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

  const [resA, resB] = await Promise.all([auditUcpAndAgenticCommerce(`https://${domA}`), auditUcpAndAgenticCommerce(`https://${domB}`)]);
  if (resA.blocked_ssrf || resB.blocked_ssrf) return { error: 'Private, loopback, or forbidden domain blocked by SSRF guard.', status: 400 };
  const scoreA = Number(resA.agentic_commerce_score || 0), scoreB = Number(resB.agentic_commerce_score || 0);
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
  const col = (s) => (s === null ? '#38bdf8' : s >= 80 ? '#34d399' : s >= 50 ? '#fbbf24' : '#f87171');
  const sub = (r, c) => (r ? `${r.has_ucp ? 'UCP LIVE' : 'NO UCP'} · ${r.has_llms_txt ? 'llms.txt ✓' : 'no llms.txt'}` : c);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#061224"/><stop offset="55%" stop-color="#070d1a"/><stop offset="100%" stop-color="#111026"/></linearGradient><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#94a3b8" fill-opacity=".16"/></pattern></defs><rect width="1200" height="630" fill="url(#bg)"/><rect width="1200" height="630" fill="url(#dots)"/><rect x="44" y="44" width="1112" height="542" rx="26" fill="#0b1326" fill-opacity=".94" stroke="#334155" stroke-width="1.5"/><text x="600" y="106" text-anchor="middle" fill="#22d3ee" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="16" font-weight="800" letter-spacing="2.4">2026 GOOGLE UCP &amp; AI-SEARCH BATTLE CARD</text><rect x="86" y="148" width="450" height="330" rx="20" fill="#070e1c" stroke="${col(sA)}" stroke-width="2"/><rect x="664" y="148" width="450" height="330" rx="20" fill="#070e1c" stroke="${col(sB)}" stroke-width="2"/><circle cx="600" cy="313" r="44" fill="#22d3ee"/><text x="600" y="324" text-anchor="middle" fill="#031521" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="28" font-weight="900">VS</text><text x="311" y="218" text-anchor="middle" fill="#f8fafc" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="34" font-weight="800">${nameA}</text><text x="311" y="330" text-anchor="middle" fill="${col(sA)}" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="76" font-weight="900">${sA !== null ? `${sA}/100` : 'LIVE'}</text><text x="311" y="405" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace,Consolas,monospace" font-size="19">${escHtml(sub(rowA, cleanA))}</text><text x="889" y="218" text-anchor="middle" fill="#f8fafc" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="34" font-weight="800">${nameB}</text><text x="889" y="330" text-anchor="middle" fill="${col(sB)}" font-family="-apple-system,Segoe UI,Inter,sans-serif" font-size="76" font-weight="900">${sB !== null ? `${sB}/100` : 'LIVE'}</text><text x="889" y="405" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace,Consolas,monospace" font-size="19">${escHtml(sub(rowB, cleanB))}</text><text x="600" y="544" text-anchor="middle" fill="#64748b" font-family="ui-monospace,Consolas,monospace" font-size="16">eurocompliancestudio.com/compare · Live /.well-known/ucp · /llms.txt · A2A Agent Card</text></svg>`;
}

export function renderCompareHtml(origin, cmp, slug = '') {
  const a = cmp.domain_a, b = cmp.domain_b, domA = a.domain, domB = b.domain, sA = a.agentic_commerce_score, sB = b.agentic_commerce_score;
  const canonical = slug ? `${origin}/compare/${encodeURIComponent(slug)}` : `${origin}/compare?a=${encodeURIComponent(domA)}&b=${encodeURIComponent(domB)}`;
  const ogImg = slug ? `${origin}/og/compare-${encodeURIComponent(slug)}.svg` : `${origin}/og/vs.svg?a=${encodeURIComponent(domA)}&b=${encodeURIComponent(domB)}&sa=${sA}&sb=${sB}`;
  const title = `${domA} (${sA}/100) vs ${domB} (${sB}/100) — Google UCP, A2A & /llms.txt Comparison | EuroCompliance Studio`;
  const desc = `${cmp.summary} Live edge comparison of /.well-known/ucp, /llms.txt, A2A agent card, Markdown-for-Agents, and AI bot rules.`;
  const shareText = `${domA} (${sA}/100) vs ${domB} (${sB}/100) on 2026 Google UCP & AI-Search Readiness — ${cmp.summary}`;
  const xShare = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(canonical)}`;
  const liShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonical)}`;
  const row = (l, vA, vB) => `<tr><td><strong>${l}</strong></td><td>${vA}</td><td>${vB}</td></tr>`;
  const pill = (ok, y, n) => `<span class="pill ${ok ? 'g' : 'r'}">${ok ? `✓ ${y}` : `✕ ${n}`}</span>`;
  const col = (s) => (s >= 80 ? 'var(--ok)' : s >= 50 ? 'var(--warn)' : 'var(--bad)');

  const bodyHtml = `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><a href="/compare">Compare</a><span>/</span><span>${escHtml(domA)} vs ${escHtml(domB)}</span></nav>
<section class="hero"><div class="overline">${IC.vs}<span>Live Head-to-Head Agentic Commerce Battle</span></div>
<h1>${escHtml(domA)} vs ${escHtml(domB)} — Google UCP &amp; AI-Search</h1><p class="sub">${escHtml(cmp.summary)}</p></section>
<div class="vs-grid"><div class="side ${cmp.winner === domA ? 'win' : ''}"><span class="pill ${cmp.winner === domA ? 'g' : 'w'}">${cmp.winner === domA ? '✓ LEADER' : 'CHALLENGER'}</span><h2 style="margin:10px 0 0">${escHtml(domA)}</h2><div class="sc" style="color:${col(sA)}">${sA}/100</div><a class="btn" href="/audit/${encodeURIComponent(domA)}">Full Audit Report →</a></div><div class="vs-badge">VS</div><div class="side ${cmp.winner === domB ? 'win' : ''}"><span class="pill ${cmp.winner === domB ? 'g' : 'w'}">${cmp.winner === domB ? '✓ LEADER' : 'CHALLENGER'}</span><h2 style="margin:10px 0 0">${escHtml(domB)}</h2><div class="sc" style="color:${col(sB)}">${sB}/100</div><a class="btn" href="/audit/${encodeURIComponent(domB)}">Full Audit Report →</a></div></div>
<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:14px"><strong>Signal Breakdown &amp; 1200×630 Battle Card</strong><div class="row"><button class="pri sm" onclick="copyTxt(location.href,'Copied battle link')">${IC.copy}Copy Battle Link</button><a class="btn sm" href="${escHtml(xShare)}" target="_blank" rel="noopener">Post on X</a><a class="btn sm" href="${escHtml(liShare)}" target="_blank" rel="noopener">LinkedIn</a></div></div>
<div class="tbl-wrap"><table><thead><tr><th>2026 Agentic Signal</th><th>${escHtml(domA)}</th><th>${escHtml(domB)}</th></tr></thead><tbody>
${row('Google UCP (/.well-known/ucp)', pill(a.ucp_valid, `VALID (${escHtml(a.ucp_version)})`, a.has_ucp_manifest ? 'INVALID' : 'MISSING'), pill(b.ucp_valid, `VALID (${escHtml(b.ucp_version)})`, b.has_ucp_manifest ? 'INVALID' : 'MISSING'))}
${row('UCP Capabilities Count', escHtml(String((a.ucp_capabilities || []).length)), escHtml(String((b.ucp_capabilities || []).length)))}
${row('/llms.txt AI Index', pill(a.has_llms_txt, 'FOUND', 'MISSING'), pill(b.has_llms_txt, 'FOUND', 'MISSING'))}
${row('Google A2A Agent Card', pill(a.has_a2a_agent_card, 'LIVE', 'MISSING'), pill(b.has_a2a_agent_card, 'LIVE', 'MISSING'))}
${row('Markdown for Agents', pill(a.supports_markdown_for_agents, 'SUPPORTED', 'HTML ONLY'), pill(b.supports_markdown_for_agents, 'SUPPORTED', 'HTML ONLY'))}
${row('AI Crawlers Blocked', a.blocked_ai_bots.length ? `<span class="pill r">! ${escHtml(a.blocked_ai_bots.join(', '))}</span>` : '<span class="pill g">✓ Open</span>', b.blocked_ai_bots.length ? `<span class="pill r">! ${escHtml(b.blocked_ai_bots.join(', '))}</span>` : '<span class="pill g">✓ Open</span>')}
</tbody></table></div></div>
<div class="card"><h3>Compare Any Two Public Stores Live</h3><form class="row" action="/compare" method="GET" style="margin-top:10px"><input name="a" value="${escHtml(domA)}" placeholder="your-store.com" style="flex:1;min-width:190px" aria-label="Domain A"/><span style="font-weight:800;color:var(--acc)">VS</span><input name="b" value="${escHtml(domB)}" placeholder="competitor.com" style="flex:1;min-width:190px" aria-label="Domain B"/><button type="submit" class="pri">${IC.vs}Run Live Battle</button></form></div>
<div class="card"><h3>Trending 2026 Global Brand Matchups</h3><div class="row" style="margin-top:10px">${MATCHUPS_HTML}</div></div>`;

  return renderPage({ lang: 'en', origin, canonical, robots: slug ? 'index, follow' : 'noindex, follow', activeNav: 'compare', title, desc, ogImg, bodyHtml, showProCta: true });
}

export function renderPageMarkdown(path, origin, extra = {}) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  const m = UCP_BENCHMARK_META;
  if (path === '/ucp-leaderboard') {
    const lines = UCP_BENCHMARK_ROWS.map((r, i) => `| #${i + 1} | ${r.brand} (\`${r.domain}\`) | ${r.sector} | ${r.score}/100 | ${r.has_ucp ? `LIVE (${r.ucp_version})` : 'MISSING'} | ${r.has_llms_txt ? 'YES' : 'NO'} | ${r.blocked_ai_bots.join(', ') || 'Open'} |`).join('\n');
    return `# 2026 Google UCP & /llms.txt Global Adoption Leaderboard (Top ${m.brands_audited} Brands)\n\n> Measured live ${m.measured_at_utc} by Ultrathink Labs (${o}/ucp-leaderboard).\n\n- **UCP Adopted:** ${m.ucp_adopted_pct}% (${m.ucp_adopted_count}/${m.brands_audited})\n- **\`/llms.txt\` Live:** ${m.llms_txt_pct}% (${m.llms_txt_count}/${m.brands_audited})\n- **A2A Agent Card:** ${m.a2a_agent_card_pct}% (${m.a2a_agent_card_count}/${m.brands_audited})\n- **Blocking AI Bots:** ${m.blocking_ai_bots_pct}% (${m.blocking_ai_bots_count}/${m.brands_audited})\n- **JSON API:** ${o}/v1/ucp-leaderboard\n\n| Rank | Brand | Sector | Score | Google UCP | /llms.txt | AI Bots |\n| :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n${lines}\n`;
  }
  if (extra.compare) {
    const { domain_a: a, domain_b: b, summary } = extra.compare;
    return `# ${a.domain} (${a.agentic_commerce_score}/100) vs ${b.domain} (${b.agentic_commerce_score}/100) — Google UCP & AI-Search Comparison\n\n> ${summary}\n\n| Signal | ${a.domain} | ${b.domain} |\n| :--- | :--- | :--- |\n| Score | ${a.agentic_commerce_score}/100 | ${b.agentic_commerce_score}/100 |\n| \`/.well-known/ucp\` | ${a.ucp_valid ? `VALID (${a.ucp_version})` : 'MISSING'} | ${b.ucp_valid ? `VALID (${b.ucp_version})` : 'MISSING'} |\n| \`/llms.txt\` | ${a.has_llms_txt} | ${b.has_llms_txt} |\n| A2A Agent Card | ${a.has_a2a_agent_card} | ${b.has_a2a_agent_card} |\n| Markdown for Agents | ${a.supports_markdown_for_agents} | ${b.supports_markdown_for_agents} |\n| Blocked AI Bots | ${a.blocked_ai_bots.join(', ') || 'None'} | ${b.blocked_ai_bots.join(', ') || 'None'} |\n\n- Live API: \`GET ${o}/v1/ucp-compare?a=${a.domain}&b=${b.domain}\`\n`;
  }
  if (extra.audit) {
    const { domain, ucp, eu } = extra.audit;
    return `# ${domain} — Live Google UCP, A2A & EU Compliance Scorecard\n\n- **Google UCP & Agentic Commerce Score:** ${ucp.agentic_commerce_score}/100\n- **EU BFSG / DSGVO / DMARC Score:** ${eu.compliance_score}/100\n- **\`/.well-known/ucp\`:** ${ucp.ucp_valid ? `VALID (${ucp.ucp_version})` : 'MISSING'}\n- **\`/llms.txt\`:** ${ucp.has_llms_txt}\n- **Google A2A Agent Card:** ${ucp.has_a2a_agent_card}\n- **Markdown for Agents:** ${ucp.supports_markdown_for_agents}\n- **Blocked AI Bots:** ${(ucp.blocked_ai_bots || []).join(', ') || 'None'}\n- **Canonical Report:** ${o}/audit/${domain}\n`;
  }
  const pCfg = PSEO_PAGES[path];
  if (pCfg) {
    const faqMd = (pCfg.faqs || []).map(([q, a]) => `### ${q}\n${a}`).join('\n\n');
    return `# ${pCfg.h1}\n\n> ${pCfg.capsule}\n\n- **Live Interactive Tool:** ${o}${path}\n- **Language:** ${pCfg.lang.toUpperCase()}\n- **Zero-Storage Guarantee:** Stateless Cloudflare Edge processing.\n- **Remote MCP:** \`POST ${o}/mcp\`\n- **OpenAPI 3.1:** ${o}/openapi.json\n\n## Frequently Asked Questions\n\n${faqMd}\n`;
  }
  const gap = GAP_TOOLS.get(path);
  if (gap) {
    return `# ${gap.h1.replace(/<[^>]+>/g, '')}\n\n> ${gap.desc}\n\n- **Interactive Zero-Storage Web Tool:** ${o}${path}\n- **OpenAPI 3.1 Spec (38 Endpoints):** ${o}/openapi.json\n- **Remote MCP Server (36 Read-Only Tools):** \`POST ${o}/mcp\`\n- **Google A2A Agent Card:** ${o}/.well-known/agent-card.json\n`;
  }
  return `# Ultrathink Labs — EuroCompliance Studio & 2026 Agentic Web Edge MCP\n\n> Zero-storage EU compliance toolkit (XRechnung 3.0.2 / Factur-X EN 16931, DATEV EXTF, EUDR TRACES GeoJSON & Sentinel-2, EU CBAM/DPP/GPSR, BFSG/DSGVO), Google UCP (\`/.well-known/ucp\`) & A2A auditor, Top-${m.brands_audited} Brand Leaderboard, 38 Edge API endpoints, and 36 Remote MCP tools.\n\n## Discovery & Machine Endpoints\n- Remote MCP (Streamable HTTP JSON-RPC 2.0): \`POST ${o}/mcp\`\n- MCP Discovery Card: ${o}/.well-known/mcp.json\n- Google UCP Manifest: ${o}/.well-known/ucp\n- Google A2A Agent Card: ${o}/.well-known/agent-card.json\n- OpenAPI 3.1 Spec (38 endpoints): ${o}/openapi.json\n- Full Reference Index: ${o}/llms-full.txt\n- Top-${m.brands_audited} Google UCP Leaderboard: ${o}/ucp-leaderboard\n- Brand Battle: ${o}/compare/allbirds-vs-amazon\n- Embed Widget: \`<script src="${o}/widget.js" async></script>\`\n`;
}

export function renderEmbedWidgetJs(origin) {
  const apiOrigin = origin.includes('eurocompliancestudio.com') ? 'https://api.eurocompliancestudio.com' : origin;
  const webOrigin = origin.includes('eurocompliancestudio.com') ? 'https://eurocompliancestudio.com' : origin;
  return `(function(){if(window.__ultrathinkUcpWidgetLoaded)return;window.__ultrathinkUcpWidgetLoaded=true;var API=${JSON.stringify(apiOrigin)},WEB=${JSON.stringify(webOrigin)};var cur=document.currentScript,theme=(cur&&cur.getAttribute('data-theme'))==='light'?'light':'dark';var host=document.getElementById('ultrathink-ucp-widget');if(!host){host=document.createElement('div');if(cur&&cur.parentNode)cur.parentNode.insertBefore(host,cur.nextSibling);else document.body.appendChild(host);}var root=host.attachShadow?host.attachShadow({mode:'open'}):host;var bg=theme==='light'?'#ffffff':'#0b1326',fg=theme==='light'?'#0f172a':'#f8fafc',mut=theme==='light'?'#475569':'#94a3b8',bd=theme==='light'?'#cbd5e1':'#1e293b',inpBg=theme==='light'?'#f8fafc':'#020617';var style=document.createElement('style');style.textContent='.ut-w{font:13px/1.45 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:'+bg+';color:'+fg+';border:1px solid '+bd+';border-radius:12px;padding:14px;max-width:480px}.ut-h{font-size:11px;font-weight:800;letter-spacing:.1em;color:#06b6d4;text-transform:uppercase;margin-bottom:4px}.ut-t{font-size:15px;font-weight:800;margin:0 0 8px}.ut-f{display:flex;gap:6px}.ut-i{flex:1;background:'+inpBg+';color:'+fg+';border:1px solid '+bd+';border-radius:8px;padding:8px 10px;font:12px ui-monospace,monospace}.ut-b{background:#06b6d4;color:#04111d;border:0;border-radius:8px;padding:8px 12px;font-weight:800;font-size:12px;cursor:pointer}.ut-r{margin-top:10px;font-size:12px;color:'+mut+'}.ut-a{color:#06b6d4;font-weight:700;text-decoration:none;display:inline-block;margin-top:6px}';var mk=(t,c,txt)=>{var e=document.createElement(t);if(c)e.className=c;if(txt)e.textContent=txt;return e;};var box=mk('div','ut-w'),form=mk('form','ut-f'),inp=mk('input','ut-i'),btn=mk('button','ut-b','Audit Free'),res=mk('div','ut-r'),link=mk('a','ut-a','Powered by EuroCompliance Studio (Free Google UCP Validator) →');inp.placeholder='allbirds.com';inp.setAttribute('aria-label','Store domain');btn.type='submit';link.href=WEB+'/ucp-validator';link.target='_blank';link.rel='noopener';form.append(inp,btn);box.append(mk('div','ut-h','2026 Google UCP & AI-Search Checker'),mk('div','ut-t','Check /.well-known/ucp, A2A & /llms.txt'),form,res,link);root.append(style,box);form.addEventListener('submit',function(ev){ev.preventDefault();var dom=(inp.value||'').trim().replace(/^https?:\\/\\//i,'').split(/[/?#]/)[0];if(!dom)return;res.textContent='Auditing '+dom+' on Cloudflare Edge...';fetch(API+'/v1/ucp-audit?url='+encodeURIComponent('https://'+dom)).then(r=>r.json()).then(j=>{var d=j&&j.data&&j.data[0];if(!d||d.blocked_ssrf){res.textContent='Please enter a valid public domain.';return;}res.textContent='Score: '+d.agentic_commerce_score+'/100 · UCP: '+(d.ucp_valid?'VALID ('+d.ucp_version+')':'MISSING')+' · /llms.txt: '+(d.has_llms_txt?'YES':'NO')+' · A2A: '+(d.has_a2a_agent_card?'LIVE':'NO');link.href=WEB+'/audit/'+encodeURIComponent(d.domain||dom);link.textContent='Open Full Scorecard & Free UCP Fix for '+(d.domain||dom)+' →';}).catch(()=>{res.textContent='Audit request failed. Open EuroCompliance Studio directly.';});});})();`;
}
