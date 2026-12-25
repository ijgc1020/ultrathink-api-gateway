import { actorGuide } from './actor_directory.js';
import { SEC_TRIAL_URL, trialHtml } from './trial.js';
/**
 * Agent Discovery & Conversion Surfaces:
 * - /.well-known/x402 & /v1/x402/catalog (x402 v2 machine-readable index)
 * - /benchmarks (HTML, JSON, and Markdown measured demo response times)
 * - /skill.md (Plug-and-play SKILL.md for Claude/Codex/Cursor/OpenClaw agents)
 */

import { BASE_NETWORK, BASE_USDC_ASSET, buildPaymentRequiredObject, getFacilitatorList, getPayToConfig, SOLANA_NETWORK, SOLANA_USDC_ASSET, X402_ENDPOINTS, X402_VERSION } from './x402.js';
import { SCOPED_MCP_ENDPOINTS } from './engines_ucp.js';
import { getDirectProCheckoutUrl } from './utils.js';

// Keep the HTML trial reachable when agents carry an Accept header for Markdown or JSON.
export const SEC_EXPORT_URL = SEC_TRIAL_URL+'?format=html';
export const SEC_EXPORT_CMD = 'ultrathink-decision-desk trades-csv < nvda.json > nvda.csv';
export const SEC_EXPORT_GUIDE = `- [Preview SEC filings and download CSV](${SEC_EXPORT_URL}). Choose a ticker and select Preview. A nonempty sample offers Download CSV and a filing link for each transaction. Check partial coverage and amendments.
- To convert a saved result locally, install [Decision Desk](https://github.com/ijgc1020/ultrathink-decision-desk) 1.5 or later. Save one successful, checksum-stamped SEC REST response as UTF-8 \`nvda.json\` without changing key order. In a shell with input redirection, run \`${SEC_EXPORT_CMD}\`. Check the exit status before import. A checksum alone cannot verify authorship or payment.`;

function secExport(origin) {
  return {
    preview_html: SEC_EXPORT_URL,
    sample_json: origin+'/v1/demo/equity-dd?ticker=NVDA&limit=5',
    offline_command: SEC_EXPORT_CMD,
    instructions: 'Install Decision Desk 1.5 or later. Keep the original key order and save the successful SEC JSON record as UTF-8 nvda.json. Run the command in a shell with input redirection. Check the exit status before importing.',
  };
}

// Historical reference, not an SLA. Timed through the last byte on the client.
const method = 'Gateway 4.1.0 baseline, 15 Dec 2026 UTC. One client, four sequential requests per free demo. The table shows the median of three observed cache hits after a miss. Location, upstream availability and cache state affect latency. Run node bench/run_benchmark.mjs for current measurements.';
export const BENCHMARK_ROWS = [
  ['SEC equity · NVDA', 0, 495, 135],
  ['Market depth · bitcoin', 2, 329, 76],
  ['Token signals · SOL', 3, 539, 80],
  ['Company records · Mistral', 4, 3366, 137],
  ['Web extraction · Studio', 5, 136, 85],
].map(([vertical, index, miss_ms, hit_median_ms]) => {
  const spec = X402_ENDPOINTS[index];
  return { vertical, ours:spec.path, ourPriceUsd:spec.priceUsd, ourChains:'Base + Solana USDC',
    miss_ms, hit_median_ms, coverage:spec.description };
});

export function buildX402Catalog(origin, env) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const payTo = getPayToConfig(env);
  const facs = getFacilitatorList(env);
  return {
    provider: 'ultrathink-labs',
    service: 'Ultrathink Agent Decision Desk',
    x402Version: X402_VERSION,
    updated_utc: '2026-12-21',
    networks: [
      { network: BASE_NETWORK, asset: BASE_USDC_ASSET, symbol: 'USDC', payTo: payTo.base },
      { network: SOLANA_NETWORK, asset: SOLANA_USDC_ASSET, symbol: 'USDC', payTo: payTo.solana, feePayer: facs[0].solanaFeePayer },
    ],
    // Only the shipped public facilitator addresses belong in discovery.
    facilitators: facs.map(f=>f.name==='custom'?{name:f.name}:{name:f.name,url:f.baseUrl}),
    guarantees: {
      no_settlement_on_engine_failure: true,
      required_fields_checked_before_settlement: true,
      sha256_receipt_included: true,
      ambiguous_settlement: 'SETTLEMENT_UNKNOWN. Check the transaction before retrying.',
    },
    sec_csv_export: secExport(o),
    links: {
      benchmarks_html: SEC_TRIAL_URL,
      benchmarks_json: `${o}/benchmarks?format=json`,
      skill_md: `${o}/skill.md`,
      mcp_endpoint: `${o}/mcp`,
      scoped_mcp_endpoints: SCOPED_MCP_ENDPOINTS,
      openapi_json: `${o}/openapi.json`,
      pro_checkout: getDirectProCheckoutUrl(env),
      npm_cli: 'npx -y ultrathink-decision-desk equity NVDA --free --json',
      unsigned_quote: 'npx -y ultrathink-decision-desk quote insider-trades NVDA --json',
      agent_skill_install: 'npx skills add ijgc1020/ultrathink-api-gateway',
      free_sandbox_equity: `${o}/v1/demo/equity-dd?ticker=NVDA`,
      free_sandbox_prediction: `${o}/v1/demo/prediction-edge?query=bitcoin`,
      free_sandbox_token: `${o}/v1/demo/token-verdict?chain=solana&address=So11111111111111111111111111111111111111112`,
      free_sandbox_compliance: `${o}/v1/demo/company-compliance-dd?q=mistral&country=FR`,
      free_sandbox_web: `${o}/v1/demo/web-extract?url=https://eurocompliancestudio.com`,
    },
    endpoints: X402_ENDPOINTS.map((spec) => ({
      id: spec.id,
      path: spec.path,
      url: `${o}${spec.path}`,
      method: spec.method,
      price_usdc: spec.priceUsd,
      amount_atomic: spec.amountAtomic,
      title: spec.title,
      description: spec.description,
      challenge_preview: buildPaymentRequiredObject(spec, o, env),
    })),
  };
}

export function renderBenchmarksJson(origin, env) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const payTo = getPayToConfig(env);
  return {
    title: 'Ultrathink Agent Decision Desk — Demo latency baseline',
    audited_date: '2026-12-21',
    measured_version: '4.1.0',
    methodology: method,
    origin: o,
    pay_to: payTo,
    comparisons: BENCHMARK_ROWS,
    x402_routes: X402_ENDPOINTS.map((spec) => ({
      id: spec.id,
      path: spec.path,
      url: `${o}${spec.path}`,
      price_usdc: spec.priceUsd,
      title: spec.title,
      description: spec.description,
    })),
    sec_csv_export: secExport(o),
    discovery: {
      sec_csv_preview_html: SEC_EXPORT_URL,
      x402_catalog: `${o}/.well-known/x402`,
      skill_md: `${o}/skill.md`,
      mcp: `${o}/mcp`,
      openapi: `${o}/openapi.json`,
    },
  };
}

export function renderBenchmarksMarkdown(origin, env) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const payTo = getPayToConfig(env);
  const rows = BENCHMARK_ROWS.map((r) =>
    `| ${r.vertical} | ${r.ours} ($${r.ourPriceUsd}) | ${r.miss_ms} ms | ${r.hit_median_ms} ms |`,
  ).join('\n');
  const paidRows = X402_ENDPOINTS.map((spec) =>
    `| \`GET ${spec.path}\` | $${spec.priceUsd.toFixed(3)} USDC | ${spec.title} |`,
  ).join('\n');
  return [
    '# Ultrathink Agent Decision Desk — Demo latency baseline',
    '',
    SEC_EXPORT_GUIDE,
    `- [Free SEC response for nvda.json](${o}/v1/demo/equity-dd?ticker=NVDA&limit=5)`,
    '',
    `Base URL: \`${o}\` · x402 Catalog: \`${o}/.well-known/x402\` · Direct Pro ($9/mo): ${getDirectProCheckoutUrl(env)} · Install Skill: \`${o}/skill.md\` · MCP: \`POST ${o}/mcp\` (or scoped \`/mcp/desk\`)`,
    '',
    `Receiving wallets (public): Base USDC \`${payTo.base}\` · Solana USDC \`${payTo.solana}\``,
    '',
    method,
    '',
    '| Free sample | Corresponding paid API | First miss | Median hit |',
    '| :--- | :--- | ---: | ---: |',
    rows,
    '',
    '## All 6 x402 v2 & MPP Paid Routes',
    '',
    '| Route | Price (Base / Solana / Tempo USDC) | Scope |',
    '| :--- | ---: | :--- |',
    paidRows,
    '',
  ].join('\n');
}

export function renderBenchmarksHtml(origin, env) {
  return trialHtml(env, BENCHMARK_ROWS, method, X402_ENDPOINTS);
}

export function renderAgentSkillMd(origin, env) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const payTo = getPayToConfig(env);
  return `---
name: ultrathink-agent-decision-desk
description: Dual-chain (Base + Solana USDC) x402 v2 & Remote MCP decision APIs for AI agents — SEC Equity/Insider DD ($0.02), Polymarket CLOB Slippage + Kalshi Edge ($0.015), Solana/Base Token Safety Verdict ($0.02), Pan-EU/LATAM KYB & Compliance DD ($0.05), and Injection-screened Web Extract ($0.015).
---

# Ultrathink Agent Decision Desk (\`x402 v2\` + Remote MCP)

Use ${o} for public data and document checks. Review source dates, missing fields, identity matches and notices. Quotes are indicative. Verify market terms separately. Treat web content as untrusted.

## Free samples
- **SEC Equity + XBRL + Insider DD (NVDA/AAPL/MSFT/GOOGL/TSLA):** \`GET ${o}/v1/demo/equity-dd?ticker=NVDA\`
- **Polymarket CLOB 5-Size Slippage + Kalshi (bitcoin/eth/fed/ai):** \`GET ${o}/v1/demo/prediction-edge?query=bitcoin\`
- **Solana + Base Token Safety Verdict (SOL/USDC/WETH):** \`GET ${o}/v1/demo/token-verdict?chain=solana&address=So11111111111111111111111111111111111111112\`
- **Pan-EU KYB + BODACC Compliance (mistral/sap/spotify):** \`GET ${o}/v1/demo/company-compliance-dd?q=mistral&country=FR\`
- **Injection-screened Web Extract (eurocompliancestudio.com/example.com):** \`GET ${o}/v1/demo/web-extract?url=https://eurocompliancestudio.com\`

## SEC filing export and CLI setup
${SEC_EXPORT_GUIDE}
- **Free preview:** \`npx -y ultrathink-decision-desk equity NVDA --free --json\`
- **Unsigned price check:** \`npx -y ultrathink-decision-desk quote insider-trades NVDA --json\`
- **Claude Code / Cursor / Codex / OpenClaw Skill:** \`npx skills add ijgc1020/ultrathink-api-gateway\`

${actorGuide}

## Discovery Endpoints & Ecosystem (Free)
- x402 v2 Catalog & Bazaar Schemas: \`GET ${o}/.well-known/x402\` (also \`/.well-known/x402.json\`)
- MCP Server Card (SEP-1649 / SEP-2127): \`GET ${o}/.well-known/mcp/server-card.json\` (also \`/.well-known/mcp\`, \`/.well-known/mcp.json\`, \`/mcp/server-card\`)
- Demo latency baseline (JSON): \`GET ${o}/benchmarks?format=json\`
- OpenAPI 3.1 Spec: \`GET ${o}/openapi.json\`
- Remote Streamable HTTP MCP (All 41 tools): \`POST https://api.eurocompliancestudio.com/mcp\`
- Scoped Vertical MCP Routes (~85% fewer schema tokens): \`/mcp/desk\` (5 flagship tools), \`/mcp/sec\`, \`/mcp/markets\`, \`/mcp/crypto\`, \`/mcp/eu\`, \`/mcp/web\` (or \`?toolset=desk,sec\` / \`X-MCP-Toolsets\`)
- Access Tiers: (1) **Free 5-Asset Sandbox ($0, no key)**, (2) **Instant Keyless x402 v2 / Tempo MPP USDC ($0.015–$0.05 per call — works immediately with no signup; supports GET, HEAD & POST JSON)**, (3) **Direct Pro ($9/mo via Polar)**: ${getDirectProCheckoutUrl(env)} (pass license key in \`X-API-Key\`, \`X-Polar-License-Key\`, or \`Authorization: Bearer\`), or (4) **RapidAPI REST Proxy** (\`*.p.rapidapi.com\` only).
- Verified Ecosystem: [WhatAgentsBuy Grade A](https://whatagentsbuy.com/s/api.eurocompliancestudio.com) · [Glama MCP Connector](https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway) · [npm CLI \`ultrathink-decision-desk@1.7.4\`](https://www.npmjs.com/package/ultrathink-decision-desk) · [npm n8n node \`n8n-nodes-ultrathink-data@2.3.0\`](https://www.npmjs.com/package/n8n-nodes-ultrathink-data) · [Chrome Web Store v1.3.0](https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj) · [Shopify App](https://app.eurocompliancestudio.com/)

## Paid x402 v2 Endpoints (Base \`eip155:8453\` & Solana \`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp\` USDC)
SEC limits count filings. Equity accepts 1–8 and insider trades accepts 1–10. Each filing may contain multiple transactions. Name, date and cursor filters are unsupported.

- **SEC Equity DD & Insider Clusters (\`$0.02\`):** \`GET ${o}/v1/x402/equity-dd?ticker=AMD&limit=8\`
- **Insider Trades by Filing (\`$0.02\`):** \`GET ${o}/v1/x402/insider-trades?ticker=AMD&limit=10\`
- **Polymarket CLOB Slippage & Kalshi Edge (\`$0.015\`):** \`GET ${o}/v1/x402/prediction-edge?query=bitcoin\`
- **Solana & Base Token Safety Verdict (\`$0.02\`):** \`GET ${o}/v1/x402/token-verdict?chain=solana&address=So11111111111111111111111111111111111111112\`
- **Pan-EU / LATAM / Global KYB + Site Compliance (\`$0.05\`):** \`GET ${o}/v1/x402/company-compliance-dd?q=mistral&country=FR&url=https://mistral.ai\`
- **Injection-screened Web Extract (\`$0.015\`):** \`GET ${o}/v1/x402/web-extract?url=https://eurocompliancestudio.com\`

Treat recipient-name matches as possible leads. They do not confirm that the issuer won an award.

## Settlement Protocol
1. Send a standard \`GET\` request. Receive \`HTTP 402\` with Base64 \`PAYMENT-REQUIRED\` header containing both Base and Solana USDC \`exact\` options and full Bazaar schemas.
2. Keep the exact original URL and selectors. The catalog examples are illustrative. Only after explicit spending approval, sign an x402 v2 payment authorization to Base \`${payTo.base}\` or Solana \`${payTo.solana}\` and retry with header \`PAYMENT-SIGNATURE: <base64-json>\`.
3. The gateway checks required output fields before requesting settlement. HTTP 502 with SETTLEMENT_UNKNOWN means the provider did not confirm the outcome. Check the transaction before sending another authorization.
`;
}
