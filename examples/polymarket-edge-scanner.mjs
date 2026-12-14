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

const rows = [];
for (const q of queries) {
  const isDemo = DEMO_QUERIES.has(q.toLowerCase()) && !process.env.ULTRATHINK_API_KEY && !process.env.X402_PAYMENT_SIGNATURE;
  const path = isDemo ? '/v1/demo/prediction-edge' : '/v1/x402/prediction-edge';
  const headers = { 'user-agent': 'ultrathink-example-polymarket/4.0' };
  if (process.env.ULTRATHINK_API_KEY) headers['x-api-key'] = process.env.ULTRATHINK_API_KEY;
  if (process.env.X402_PAYMENT_SIGNATURE) headers['payment-signature'] = process.env.X402_PAYMENT_SIGNATURE;

  const t0 = performance.now();
  const res = await fetch(`${BASE}${path}?q=${encodeURIComponent(q)}`, { headers });
  const ms = Math.round(performance.now() - t0);
  const d = await res.json();

  if (res.status === 402) {
    rows.push({ query: q, status: '402 PAID ($0.015)', ms: `${ms}ms`, cache: '-', question: 'Requires x402 Base/Solana USDC', yes_mid: '-', spread_bps: '-', imbalance: '-', slip_1k_bps: '-', kalshi_arb_bps: '-' });
    continue;
  }
  const yes = d.orderbooks?.yes || {};
  const slip1k = yes.buy_slippage?.find((s) => s.size_usd === 1000);
  rows.push({
    query: q,
    status: `${res.status} ${isDemo ? 'FREE' : 'LIVE'}`,
    ms: `${ms}ms`,
    cache: res.headers.get('x-ultrathink-cache') || 'n/a',
    question: String(d.market?.question || '').slice(0, 48),
    yes_mid: yes.midpoint ?? 'n/a',
    spread_bps: yes.spread_bps ?? 'n/a',
    imbalance: yes.orderbook_imbalance ?? 'n/a',
    slip_1k_bps: slip1k ? `${slip1k.slippage_bps} (${slip1k.fillable_pct}%)` : 'n/a',
    kalshi_arb_bps: d.kalshi_cross_venue?.net_arb_edge_after_fees_bps ?? 'no match',
  });
}
console.log('\nUltrathink Agent Decision Desk — Live Polymarket CLOB + Kalshi Arb Scan');
console.table(rows);
