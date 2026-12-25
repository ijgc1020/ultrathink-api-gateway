import { SEC_EXPORT_GUIDE } from './x402_pages.js';
import { actorGuide } from './actor_directory.js';
import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';
/** 24-page Multilingual Capsule-Content pSEO Catalog, Sitemap XML & /llms-full.txt Builder (asset-backed). */

import { GAP_TOOLS } from './tool_catalog.js';
import { escHtml, escXml } from './utils.js';

export const INDEXNOW_KEY = 'ut2026indexnow8f4c9a1e7b3d5a2c';

export const PSEO_ROUTES = [
  ['/ucp-validator', 'en', 4], ['/ucp-checker', 'en', 4], ['/llms-txt-generator', 'en', 4], ['/ai-bot-robots-checker', 'en', 4],
  ['/xrechnung-viewer', 'de', 1], ['/zugferd-validator', 'de', 1], ['/datev-extf-converter', 'de', 1], ['/epc-girocode-generator', 'de', 1],
  ['/bfsg-accessibility-check', 'de', 3], ['/dsgvo-google-fonts-check', 'de', 3], ['/dmarc-spf-check', 'de', 3],
  ['/factur-x-validateur', 'fr', 1], ['/rdue-geojson-validateur', 'fr', 2], ['/rappelconso-gtin-check', 'fr', 5], ['/audit-rgpd-eaa', 'fr', 3],
  ['/eudr-geojson-validator', 'en', 2], ['/eudr-geojson-validador', 'es', 2], ['/peppol-bis-validator', 'en', 1], ['/en16931-xml-validator', 'en', 1],
  ['/gpsr-recall-checker', 'en', 5], ['/factura-electronica-en16931', 'es', 1], ['/eu-vat-vies-checker', 'en', 5],
  ['/us-hts-tariff-checker', 'en', 5], ['/mcp-tools-directory', 'en', 5],
];

export const PSEO_PAGES = {};
let hydrated = false;
let pseoMeshHtml = '';

function hydratePseo(raw) {
  if (!Array.isArray(raw)) return;
  for (const [slug, lang, tab, badge, title, desc, h1, capsule, faqs] of raw) {
    PSEO_PAGES[slug] = { lang, tab, badge, title, desc, h1, capsule, faqs };
  }
  pseoMeshHtml = `<details class="guides no-print"><summary>Guides · EN / DE / FR / ES</summary>
<nav aria-label="Guides">${Object.entries(PSEO_PAGES).map(([slug, page]) =>
    `<a lang="${page.lang}" href="${slug}">${escHtml(page.h1)}</a>`).join('')}</nav></details>`;
  hydrated = true;
}

const isValidPseo = (d) => Array.isArray(d) && d.length > 0 && Array.isArray(d[0]);
const localRaw = readInternalAssetSync('pseo.json');
if (localRaw) hydratePseo(JSON.parse(localRaw));

export async function ensurePseoCatalog(assets) {
  if (hydrated) return PSEO_PAGES;
  hydratePseo(await readInternalAssetJson('pseo.json', assets, isValidPseo));
  return PSEO_PAGES;
}

export function renderPseoFooterContent(pageCfg, _origin, _reqPath) {
  const capsuleHtml = pageCfg?.capsule ? `<section class="box no-print" style="margin-top:18px;border-left:3px solid var(--acc)"><strong style="color:var(--fg);font-size:13px">Overview</strong><p style="margin:6px 0 0;color:var(--fg-2);font-size:13.5px;line-height:1.65">${escHtml(pageCfg.capsule)}</p></section>` : '';
  const faqs = pageCfg?.faqs || [];
  const faqHtml = faqs.length ? `<section class="box no-print" style="margin-top:14px"><strong style="font-size:13px;color:var(--fg)">Frequently Asked Questions</strong>${faqs.map(([q, a]) => `<details style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><summary style="cursor:pointer;font-weight:700;color:var(--fg);font-size:13.5px">${escHtml(q)}</summary><p style="margin:6px 0 0;color:var(--fg-2);font-size:13px;line-height:1.6">${escHtml(a)}</p></details>`).join('')}</section>` : '';
  return `${capsuleHtml}${faqHtml}${pseoMeshHtml}`;
}

export function buildFaqJsonLdObj(faqs) {
  return faqs?.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : null;
}

export function buildSitemapXml(origin, extraPaths = []) {
  const o = escXml(origin);
  const corePaths = [
    ['/', '1.0', 'daily'], ['/ucp-leaderboard', '0.95', 'daily'], ...extraPaths,
    ['/en', '0.9', 'weekly'], ['/de', '0.9', 'weekly'], ['/fr', '0.9', 'weekly'], ['/es', '0.9', 'weekly'],
    ...PSEO_ROUTES.map(([p]) => [p, '0.85', 'weekly']),
    ['/integrations', '0.8', 'weekly'], ['/actors', '0.9', 'weekly'], ['/benchmarks', '0.9', 'daily'], ['/skill.md', '0.85', 'weekly'], ['/contact', '0.5', 'monthly'], ['/impressum', '0.4', 'monthly'], ['/accessibility', '0.5', 'monthly'], ['/privacy', '0.4', 'monthly'], ['/terms', '0.4', 'monthly'], ['/llms.txt', '0.8', 'weekly'],
    ['/llms-full.txt', '0.8', 'weekly'], ['/feed.xml', '0.7', 'daily'], ['/openapi.json', '0.7', 'weekly'],
    ['/.well-known/agent-card.json', '0.7', 'weekly'], ['/.well-known/x402', '0.85', 'daily'],
  ];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${corePaths.map(([p, prio, freq]) => `<url><loc>${o}${escXml(p)}</loc><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`).join('')}</urlset>`;
}

export function secDiscoveryGuide(origin) {
  return `## SEC filing research

${SEC_EXPORT_GUIDE}
- Free NVDA sample: \`GET ${origin}/v1/demo/equity-dd?ticker=NVDA&limit=5\` or MCP tool \`equity_dd_verdict\`. Free tickers are NVDA, AAPL, MSFT, GOOGL and TSLA.
- For other issuers, use an eligible Pro key or request a quote from \`GET ${origin}/v1/x402/equity-dd?ticker=NVDA&limit=5\` or \`GET ${origin}/v1/x402/insider-trades?ticker=NVDA&limit=5\`. Both quote 0.020 USDC. Limits count ownership filings, up to 8 for equity and 10 for insider trades.
- REST returns one SEC record. In MCP, check result.isError before parsing result.content[0].text. Successful calls return JSON with the record at data[0]. Tool errors can be plain text.
- The separate recent purchase feed (\`GET ${origin}/v1/sec-form4-buys?filings=20&min_usd=10000\`) scans up to 100 recent Atom entries for distinct Form 4 and 4/A filings. Review scan.complete before interpreting an empty result. This feed aggregates priced non-derivative Code P purchases by filing.
- A demo HTTP 402 or MCP payment_required message points to a separate endpoint. Send an unsigned GET without credentials to request_url, or reuse your arguments on x402_endpoint. Review the PAYMENT-REQUIRED challenge before authorizing that URL and amount. Reconcile uncertain settlement before retrying.
- Check reporting periods, missing filings and risk flags. Purchase and sale codes can include private transactions.`;
}

export function buildLlmsFullTxt(origin) {
  const pseoLines = Object.entries(PSEO_PAGES).map(([slug, p]) => `### ${p.h1}\n- URL: ${origin}${slug} (${p.lang.toUpperCase()})\n- Summary: ${p.capsule}\n`).join('\n');
  const gapLines = [...GAP_TOOLS.values()].map((t) => `- [${t.hub.replace(/^[^A-Za-z0-9]+/, '')}](${origin}${t.path}) — ${t.desc}`).join('\n');
  return `# Ultrathink Labs — EuroCompliance Studio & Global Edge MCP (Complete Reference)

> 50 REST endpoints, including six x402 routes and five free demos, plus 41 MCP tools for filing research, public registries, site checks and document review.

${secDiscoveryGuide(origin)}

${actorGuide}

## Canonical Machine-Readable Discovery Endpoints
- Remote MCP Server (Streamable HTTP JSON-RPC 2.0, 41 tools) · \`POST ${origin}/mcp\`
- MCP Discovery Manifest & Server Card (SEP-1649): ${origin}/.well-known/mcp.json · ${origin}/.well-known/mcp/server-card.json
- WhatAgentsBuy Grade A Verified: https://whatagentsbuy.com/s/api.eurocompliancestudio.com
- Glama MCP Connector: https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway
- Standalone npm CLI, Stdio MCP Bridge & TS SDK (\`ultrathink-decision-desk\`): \`npx -y ultrathink-decision-desk equity NVDA --free --json\` (https://www.npmjs.com/package/ultrathink-decision-desk)
- npm n8n Community Node (\`n8n-nodes-ultrathink-data\`): https://www.npmjs.com/package/n8n-nodes-ultrathink-data
- Chrome Web Store Extension v1.3.0 (GEO & llms.txt SEO Auditor): https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj
- Dual-Chain x402 v2 Agent Decision Desk Catalog (Base + Solana USDC): ${origin}/.well-known/x402
- Demo measurements · ${origin}/benchmarks?format=json
- Plug-and-Play Agent Skill: ${origin}/skill.md
- Google UCP Manifest: ${origin}/.well-known/ucp
- Google A2A Protocol Agent Card: ${origin}/.well-known/agent-card.json (alias: /.well-known/agent.json)
- For supported pages request Markdown with \`Accept: text/markdown\` or \`?format=md\`
- OpenAPI 3.1 specification (50 endpoints) · ${origin}/openapi.json
- Embeddable Blog/Agency Widget: \`<script src="${origin}/widget.js" data-theme="dark" async></script>\`
- Free GitHub Action CI/CD Gate: \`uses: ijgc1020/ultrathink-api-gateway@main\`
- Short AI Index: ${origin}/llms.txt
- Shopify Partner App (GEO /llms.txt & Recall Shield): https://app.eurocompliancestudio.com/
- RapidAPI Hub: https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api
- Apify Store · https://apify.com/ultrathink-labs

## Dated site benchmarks and domain comparisons
- [2026 Google UCP & /llms.txt Top 100 Brands Leaderboard](${origin}/ucp-leaderboard) — Dated benchmark of Google UCP, /llms.txt and A2A adoption across 100 global brands.
- Head-to-Head Brand vs Brand Battle Cards: ${origin}/compare/allbirds-vs-amazon · ${origin}/compare/gymshark-vs-nike · ${origin}/compare?a={domainA}&b={domainB}
- Benchmark snapshot and domain comparison: \`GET ${origin}/v1/ucp-leaderboard\` · \`GET ${origin}/v1/ucp-compare?a=allbirds.com&b=amazon.com\`
- Live Shareable Domain Scorecards: ${origin}/audit/{domain}

## ${GAP_TOOLS.size} standalone compliance and commerce tools
${gapLines}

## ${Object.keys(PSEO_PAGES).length} multilingual guides and tools
${pseoLines}`;
}
