#!/usr/bin/env node
/**
 * Ultrathink Polymarket CLOB Depth & Kalshi Arb Scanner (Zero dependencies, Node 18+)
 *
 * Runs FREE out-of-the-box on flagship topics (bitcoin, ethereum, fed, ai) via /v1/demo/prediction-edge.
 *
 * Usage:
 *   node examples/polymarket-edge-scanner.mjs
 *   node examples/polymarket-edge-scanner.mjs bitcoin fed ai
 */

const BASE = process.env.ULTRATHINK_BASE_URL || 'https://api.eurocompliancestudio.com';
const DEMO_QUERIES = new Set(['bitcoin', 'btc', 'ethereum', 'eth', 'fed', 'ai']);
const queries = process.argv.slice(2).length ? process.argv.slice(2) : ['bitcoin', 'ethereum', 'fed', 'ai'];

for (const q of queries) {
  const isDemo = DEMO_QUERIES.has(q.toLowerCase()) && !process.env.ULTRATHINK_API_KEY && !process.env.X402_PAYMENT_SIGNATURE;
  const path = isDemo ? '/v1/demo/prediction-edge' : '/v1/x402/prediction-edge';
  const headers = { 'user-agent': 'ultrathink-example-polymarket/4.0' };
  if (process.env.ULTRATHINK_API_KEY) headers['x-api-key'] = process.env.ULTRATHINK_API_KEY;
  if (process.env.X402_PAYMENT_SIGNATURE) headers['payment-signature'] = process.env.X402_PAYMENT_SIGNATURE;

  const t0 = performance.now();
  const res = await fetch(`${BASE}${path}?q=${encodeURIComponent(q)}&limit=3`, { headers });
  const ms = Math.round(performance.now() - t0);
  const json = await res.json();

  console.log(`\n=== Query: "${q}" (${res.status}, ${ms}ms, cache=${res.headers.get('x-ultrathink-cache') || 'n/a'}) ===`);
  if (res.status === 402) {
    console.log('Requires x402 payment ($0.015 USDC on Base or Solana). Accepts:', json.accepts?.map((a) => a.network).join(', '));
    continue;
  }
  const markets = json.data?.[0]?.markets || json.markets || [];
  console.table(
    markets.slice(0, 3).map((m) => ({
      question: String(m.question || '').slice(0, 56),
      yes: m.yes_price ?? 'n/a',
      spread_bps: m.orderbook?.spread_bps ?? 'n/a',
      imbalance: m.orderbook?.orderbook_imbalance ?? 'n/a',
      slip_1k_bps: m.execution_slippage?.['1000']?.buy_slippage_bps ?? m.slippage_matrix?.find?.((s) => s.clip_usd === 1000)?.slippage_bps ?? 'n/a',
      kalshi_net_arb_bps: m.kalshi_cross_venue?.net_arb_edge_after_fees_bps ?? 'none',
    })),
  );
}
