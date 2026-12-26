import { actorGuide } from './actor_directory.js';
import { SEC_TRIAL_URL, trialHtml } from './trial.js';
/**
 * Agent Discovery & Conversion Surfaces:
 * - /.well-known/x402 & /v1/x402/catalog (x402 v2 machine-readable index)
 * - /benchmarks (HTML, JSON, and Markdown measured demo response times)
 * - /skill.md (Plug-and-play SKILL.md for Claude/Codex/Cursor/OpenClaw agents)
 */

import { BASE_NETWORK, BASE_USDC_ASSET, buildPaymentRequiredObject, getFacilitatorList, getPayToConfig, onX402CatalogHydrate, SOLANA_NETWORK, SOLANA_USDC_ASSET, X402_ENDPOINTS, X402_VERSION } from './x402.js';
import { TEMPO_CHAIN_ID, TEMPO_USDC_ASSET } from './mpp.js';
import { SCOPED_MCP_ENDPOINTS } from './engines_ucp.js';
import { getUiBundle } from './ui_bundle.js';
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
onX402CatalogHydrate((rows) => {
  for (const row of BENCHMARK_ROWS) {
    const spec = rows.find((r) => r.path === row.ours);
    if (spec) row.coverage = spec.description;
  }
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
      { network: BASE_NETWORK, asset: BASE_USDC_ASSET, symbol: 'USDC', protocol: 'x402', payTo: payTo.base },
      { network: SOLANA_NETWORK, asset: SOLANA_USDC_ASSET, symbol: 'USDC', protocol: 'x402', payTo: payTo.solana, feePayer: facs[0].solanaFeePayer },
      { network: `eip155:${TEMPO_CHAIN_ID}`, asset: TEMPO_USDC_ASSET, symbol: 'USDC.e', protocol: 'mpp', method: 'tempo', intent: 'charge', payTo: payTo.base },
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
      methods: spec.method === 'GET' ? ['GET', 'POST'] : [spec.method],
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
  return getUiBundle().prose.skillMd
    .replaceAll('__ORIGIN__', o)
    .replaceAll('__SEC_GUIDE__', SEC_EXPORT_GUIDE)
    .replaceAll('__ACTOR_GUIDE__', actorGuide)
    .replaceAll('__PRO_URL__', getDirectProCheckoutUrl(env))
    .replaceAll('__BASE__', payTo.base)
    .replaceAll('__SOL__', payTo.solana);
}
