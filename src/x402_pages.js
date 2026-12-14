/**
 * Agent Discovery & Conversion Surfaces:
 * - /.well-known/x402 & /v1/x402/catalog (x402 v2 machine-readable index)
 * - /benchmarks (HTML, JSON, and Markdown head-to-head proof vs incumbents)
 * - /skill.md (Plug-and-play SKILL.md for Claude/Codex/Cursor/OpenClaw agents)
 */

import { escHtml } from './utils.js';
import { BASE_NETWORK, BASE_USDC_ASSET, buildPaymentRequiredObject, getFacilitatorList, getPayToConfig, SOLANA_NETWORK, SOLANA_USDC_ASSET, X402_ENDPOINTS, X402_VERSION } from './x402.js';

export const BENCHMARK_ROWS = [
  {
    vertical: 'SEC Equity & Insider DD',
    ours: '/v1/x402/equity-dd & /v1/x402/insider-trades',
    ourPriceUsd: 0.02,
    ourChains: 'Base + Solana USDC',
    incumbent: 'api.financialdatasets.ai/insider-trades',
    incumbentPriceUsd: 0.02,
    incumbentChains: 'Base only',
    measuredAdvantage: '1 call ($0.02) replaces 6 separate $0.02 calls ($0.12): identical insider_trades PLUS open-market cluster filter, SEC XBRL revenue/margin/cash/debt fundamentals, 8-K Item 4.02 risk, 13D/13G, USAspending 12m contracts, deterministic verdict, commercial use allowed & FREE sandbox on NVDA/AAPL/MSFT/GOOGL/TSLA.',
  },
  {
    vertical: 'Prediction-Market Execution Edge',
    ours: '/v1/x402/prediction-edge',
    ourPriceUsd: 0.015,
    ourChains: 'Base + Solana USDC',
    incumbent: 'blockrun.ai/api/v1/pm/polymarket/markets',
    incumbentPriceUsd: 0.0085,
    incumbentChains: 'Base only',
    measuredAdvantage: 'Live CLOB orderbook walk with 5-size VWAP slippage ($100/$500/$1k/$5k/$10k), orderbook imbalance, exact dynamic taker fee p*(1-p), live Kalshi cross-venue net arb spread & EXECUTABLE/THIN_BOOK/ARB_SIGNAL verdict (FREE sandbox on bitcoin/eth/fed/ai).',
  },
  {
    vertical: 'Pre-Trade Token Safety Verdict',
    ours: '/v1/x402/token-verdict',
    ourPriceUsd: 0.02,
    ourChains: 'Base + Solana USDC',
    incumbent: 'console.ax1.vc',
    incumbentPriceUsd: 0.02,
    incumbentChains: 'Base only',
    measuredAdvantage: 'Dual-chain Solana + Base + EVM fusion (GoPlus + DexScreener + RugCheck) in 1 call: honeypot, Token-2022 transfer fee, mint/freeze authority, 4-pillar risk breakdown, liquidity-to-FDV & deterministic CLEAR/WARN/AVOID gate (FREE sandbox on SOL/USDC/WETH).',
  },
  {
    vertical: 'Company KYB & Compliance DD',
    ours: '/v1/x402/company-compliance-dd',
    ourPriceUsd: 0.05,
    ourChains: 'Base + Solana USDC',
    incumbent: 'bouch/uk-due-diligence + api.mekler.ai',
    incumbentPriceUsd: 0.05,
    incumbentChains: 'UK-only / lint-only',
    measuredAdvantage: 'Pan-EU + LATAM + Global GLEIF KYB + France BODACC insolvency + live BFSG/DSGVO/DMARC + Google UCP/A2A compliance audit + SHA-256 receipt in one call.',
  },
  {
    vertical: 'Safe Web-to-Markdown + Injection Scan',
    ours: '/v1/x402/web-extract',
    ourPriceUsd: 0.015,
    ourChains: 'Base + Solana USDC',
    incumbent: 'agent-data.centorprat.workers.dev (HTTP 500 as of Dec 13, 2026)',
    incumbentPriceUsd: 0.01,
    incumbentChains: 'Base only',
    measuredAdvantage: 'Active Cloudflare Edge custom domain, 100% guaranteed output schema (0% dropped fields), JSON-LD + contact/tech extraction + deterministic prompt-injection scanner.',
  },
];

export function buildX402Catalog(origin, env) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const payTo = getPayToConfig(env);
  const facs = getFacilitatorList(env);
  return {
    provider: 'ultrathink-labs',
    service: 'Ultrathink Agent Decision Desk',
    x402Version: X402_VERSION,
    updated_utc: '2026-12-13',
    networks: [
      { network: BASE_NETWORK, asset: BASE_USDC_ASSET, symbol: 'USDC', payTo: payTo.base },
      { network: SOLANA_NETWORK, asset: SOLANA_USDC_ASSET, symbol: 'USDC', payTo: payTo.solana, feePayer: facs[0].solanaFeePayer },
    ],
    facilitators: facs.map((f) => ({ name: f.name, url: f.baseUrl })),
    guarantees: {
      zero_charge_on_error: true,
      schema_fields_guaranteed: true,
      sha256_receipt_included: true,
      commercial_use_allowed: true,
    },
    links: {
      benchmarks_html: `${o}/benchmarks`,
      benchmarks_json: `${o}/benchmarks?format=json`,
      skill_md: `${o}/skill.md`,
      mcp_endpoint: `${o}/mcp`,
      openapi_json: `${o}/openapi.json`,
      npm_cli: 'npx -y github:ijgc1020/ultrathink-decision-desk',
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
      beats: spec.beats,
      challenge_preview: buildPaymentRequiredObject(spec, o, env),
    })),
  };
}

export function renderBenchmarksJson(origin, env) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const payTo = getPayToConfig(env);
  return {
    title: 'Ultrathink Agent Decision Desk — Head-to-Head x402 & MCP Benchmark (Dec 2026)',
    audited_date: '2026-12-13',
    origin: o,
    pay_to: payTo,
    guarantees: [
      'Dual-chain x402 v2 settlement on Base Mainnet USDC (eip155:8453) AND Solana Mainnet USDC (solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp)',
      'Zero-charge-on-error: payment is verified first, data engine executes second, settlement runs ONLY on verified HTTP 200 schema-complete output',
      '100% deterministic JSON schema conformance (0% dropped fields) + SHA-256 receipt hash on every response',
      'Commercial use allowed; drop-in compatible query parameters',
    ],
    comparisons: BENCHMARK_ROWS,
    discovery: {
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
    `| ${r.vertical} | \`${r.ours}\` ($${r.ourPriceUsd} · ${r.ourChains}) | \`${r.incumbent}\` ($${r.incumbentPriceUsd} · ${r.incumbentChains}) | ${r.measuredAdvantage} |`,
  ).join('\n');
  return [
    '# Ultrathink Agent Decision Desk — Head-to-Head x402 & MCP Benchmark (2026-12-13)',
    '',
    `Base URL: \`${o}\` · x402 Catalog: \`${o}/.well-known/x402\` · Install Skill: \`${o}/skill.md\` · MCP: \`POST ${o}/mcp\``,
    '',
    `Receiving wallets (public): Base USDC \`${payTo.base}\` · Solana USDC \`${payTo.solana}\``,
    '',
    '## Guarantees',
    '- **Never pay for an outage:** Our Worker verifies your payment signature, executes the live upstream engine, validates output completeness, and settles ONLY on HTTP 200.',
    '- **Dual-chain x402 v2:** Accepts both Base (`eip155:8453`) and Solana (`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`) USDC via gas-sponsored facilitators.',
    '- **0% dropped fields + SHA-256 receipt:** Every response includes every declared Bazaar output key and a deterministic `receipt_sha256`.',
    '',
    '## Live Comparison Table',
    '| Vertical | Ultrathink Endpoint | Incumbent Baseline | Verified Value Advantage |',
    '| :--- | :--- | :--- | :--- |',
    rows,
    '',
  ].join('\n');
}

export function renderBenchmarksHtml(origin, env) {
  const o = String(origin || 'https://eurocompliancestudio.com').replace(/\/+$/, '');
  const apiOrigin = o.includes('api.') ? o : 'https://api.eurocompliancestudio.com';
  const payTo = getPayToConfig(env);
  const tableRows = BENCHMARK_ROWS.map((r) => `<tr>
    <td><strong>${escHtml(r.vertical)}</strong></td>
    <td><code>${escHtml(r.ours)}</code><br><small>$${r.ourPriceUsd} · ${escHtml(r.ourChains)}</small></td>
    <td><code>${escHtml(r.incumbent)}</code><br><small>$${r.incumbentPriceUsd} · ${escHtml(r.incumbentChains)}</small></td>
    <td>${escHtml(r.measuredAdvantage)}</td>
  </tr>`).join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ultrathink Agent Decision Desk — x402 v2 &amp; MCP Benchmarks (2026)</title>
<meta name="description" content="Dual-chain Base & Solana x402 v2 paid APIs for AI agents: SEC Equity DD, Polymarket CLOB Slippage, Token Safety Verdict, Pan-EU KYB & Prompt-Injection-Safe Web Extract.">
<link rel="canonical" href="${escHtml(o)}/benchmarks">
<style>
:root{color-scheme:dark;--bg:#0b0f17;--card:#121826;--line:#233047;--ink:#e7eefc;--mut:#94a3b8;--acc:#34d399;--acc2:#60a5fa}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bg);color:var(--ink);line-height:1.55}
main{max-width:1120px;margin:0 auto;padding:2.5rem 1.25rem 4rem}
h1{font-size:clamp(1.75rem,3vw,2.5rem);margin:0 0 .5rem;letter-spacing:-.02em}
p.lead{color:var(--mut);max-width:74ch;margin:0 0 1.5rem}
.pills{display:flex;flex-wrap:wrap;gap:.5rem;margin:0 0 2rem}
.pill{background:var(--card);border:1px solid var(--line);border-radius:999px;padding:.35rem .8rem;font-size:.85rem;color:var(--acc)}
.table-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--card)}
table{width:100%;border-collapse:collapse;font-size:.92rem}
th,td{padding:.9rem 1rem;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{background:#0f1522;color:var(--mut);font-weight:600;text-transform:uppercase;font-size:.75rem;letter-spacing:.04em}
code{background:#0a0e16;padding:.15rem .35rem;border-radius:4px;font-size:.85em;color:var(--acc2)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1rem;margin-top:2rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:1.1rem}
.card h2{font-size:1.05rem;margin:0 0 .5rem}
a{color:var(--acc2)}
</style></head><body><main>
<h1>Ultrathink Agent Decision Desk (x402 v2 + MCP)</h1>
<p class="lead">One Cloudflare Edge gateway built specifically for autonomous AI agents: <strong>Base + Solana USDC x402 v2</strong>, <strong>zero charge on errors</strong>, <strong>0% dropped schema fields</strong>, and <strong>3x–5x more verified data per call</strong> than single-chain incumbents.</p>
<div class="pills">
  <span class="pill">x402 v2 · Base + Solana USDC</span>
  <span class="pill">Free 5-Asset Live Sandbox</span>
  <span class="pill">L1+L2 Edge Cached (&lt;40ms warm)</span>
  <span class="pill">Zero Charge on 4xx/5xx</span>
  <span class="pill">41 Remote MCP Tools</span>
</div>
<div class="table-wrap"><table>
  <thead><tr><th>Vertical</th><th>Ultrathink Endpoint</th><th>Incumbent Baseline</th><th>Verified Value Advantage</th></tr></thead>
  <tbody>${tableRows}</tbody>
</table></div>
<div class="grid">
  <div class="card"><h2>60-Second Zero-Signup Install</h2><p><strong>CLI &amp; Stdio MCP Bridge:</strong><br><code>npx -y github:ijgc1020/ultrathink-decision-desk equity NVDA</code><br><strong>Claude Code / Cursor / Codex Skill:</strong><br><code>npx skills add ijgc1020/ultrathink-api-gateway</code><br><strong>Live Free Sandbox:</strong> <a href="${escHtml(apiOrigin)}/v1/demo/equity-dd?ticker=NVDA">NVDA SEC+XBRL</a> · <a href="${escHtml(apiOrigin)}/v1/demo/prediction-edge?query=bitcoin">BTC CLOB</a></p></div>
  <div class="card"><h2>Machine Discovery</h2><p>x402 Catalog: <a href="${escHtml(apiOrigin)}/.well-known/x402">/.well-known/x402</a><br>Installable Skill: <a href="${escHtml(apiOrigin)}/skill.md">/skill.md</a><br>Benchmark JSON: <a href="${escHtml(apiOrigin)}/benchmarks?format=json">/benchmarks?format=json</a><br>Remote MCP: <code>POST ${escHtml(apiOrigin)}/mcp</code><br>Glama MCP Connector: <a href="https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway">Browse 41 tools &amp; test in Glama MCP Inspector</a></p></div>
  <div class="card"><h2>Public Settlement Wallets</h2><p>Base USDC (<code>eip155:8453</code>):<br><code>${escHtml(payTo.base)}</code></p><p>Solana USDC (<code>solana:5eykt4...</code>):<br><code>${escHtml(payTo.solana)}</code></p></div>
</div>
</main></body></html>`;
}

export function renderAgentSkillMd(origin, env) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const payTo = getPayToConfig(env);
  return `---
name: ultrathink-agent-decision-desk
description: Dual-chain (Base + Solana USDC) x402 v2 & Remote MCP decision APIs for AI agents — SEC Equity/Insider DD ($0.02), Polymarket CLOB Slippage + Kalshi Edge ($0.015), Solana/Base Token Safety Verdict ($0.02), Pan-EU/LATAM KYB & Compliance DD ($0.05), and Prompt-Injection-Safe Web Extract ($0.015).
---

# Ultrathink Agent Decision Desk (\`x402 v2\` + Remote MCP)

Use \`${o}\` when an agent needs verified, multi-source decision verdicts in **one call** with **zero signup, zero API key, Base + Solana USDC x402 v2 payment, and zero charge on errors**.

## Instant Zero-Signup Sandbox (FREE — Try Right Now)
- **SEC Equity + XBRL + Insider DD (NVDA/AAPL/MSFT/GOOGL/TSLA):** \`GET ${o}/v1/demo/equity-dd?ticker=NVDA\`
- **Polymarket CLOB 5-Size Slippage + Kalshi (bitcoin/eth/fed/ai):** \`GET ${o}/v1/demo/prediction-edge?query=bitcoin\`
- **Solana + Base Token Safety Verdict (SOL/USDC/WETH):** \`GET ${o}/v1/demo/token-verdict?chain=solana&address=So11111111111111111111111111111111111111112\`
- **Pan-EU KYB + BODACC Compliance (mistral/sap/spotify):** \`GET ${o}/v1/demo/company-compliance-dd?q=mistral&country=FR\`
- **Prompt-Injection-Safe Web Extract (eurocompliancestudio.com/example.com):** \`GET ${o}/v1/demo/web-extract?url=https://eurocompliancestudio.com\`

## 1-Command CLI, MCP Bridge & Agent Skill Install
- **CLI + Local Stdio MCP Server:** \`npx -y github:ijgc1020/ultrathink-decision-desk\`
- **Claude Code / Cursor / Codex / OpenClaw Skill:** \`npx skills add ijgc1020/ultrathink-api-gateway\`

## Discovery Endpoints (Free)
- x402 v2 Catalog & Bazaar Schemas: \`GET ${o}/.well-known/x402\` (also \`/.well-known/x402.json\`)
- Head-to-Head Benchmarks (JSON): \`GET ${o}/benchmarks?format=json\`
- OpenAPI 3.1 Spec: \`GET ${o}/openapi.json\`
- Remote Streamable HTTP MCP (41 tools): \`POST ${o}/mcp\`

## Paid x402 v2 Endpoints (Base \`eip155:8453\` & Solana \`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp\` USDC)
- **SEC Equity DD & Insider Clusters (\`$0.02\`):** \`GET ${o}/v1/x402/equity-dd?ticker=NVDA&limit=5\`
- **Drop-In Insider Trades (\`$0.02\`):** \`GET ${o}/v1/x402/insider-trades?ticker=AAPL&limit=5\`
- **Polymarket CLOB Slippage & Kalshi Edge (\`$0.015\`):** \`GET ${o}/v1/x402/prediction-edge?query=bitcoin\`
- **Solana & Base Token Safety Verdict (\`$0.02\`):** \`GET ${o}/v1/x402/token-verdict?chain=solana&address=So11111111111111111111111111111111111111112\`
- **Pan-EU / LATAM / Global KYB + Site Compliance (\`$0.05\`):** \`GET ${o}/v1/x402/company-compliance-dd?q=mistral&country=FR&url=https://mistral.ai\`
- **Prompt-Injection-Safe Web Extract (\`$0.015\`):** \`GET ${o}/v1/x402/web-extract?url=https://eurocompliancestudio.com\`

## Settlement Protocol
1. Send a standard \`GET\` request. Receive \`HTTP 402\` with Base64 \`PAYMENT-REQUIRED\` header containing both Base and Solana USDC \`exact\` options and full Bazaar schemas.
2. Sign an x402 v2 payment authorization to Base \`${payTo.base}\` or Solana \`${payTo.solana}\` and retry with header \`PAYMENT-SIGNATURE: <base64-json>\`.
3. Payment is settled **only after** the upstream data engine succeeds with HTTP 200 and a complete JSON payload (including \`receipt_sha256\`). On any error or timeout, settlement is skipped and your wallet is not charged.
`;
}
