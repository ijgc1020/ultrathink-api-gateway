#!/usr/bin/env node
// node examples/polymarket-edge-scanner.mjs bitcoin ai
import { demo, scan } from './demo.mjs';

const inputs = process.argv.slice(2).map(q => q.trim().toLowerCase());
function price(curve) {
  const fill = curve?.find(row => row.size_usd === 1000);
  return fill?.full_fill && Number.isFinite(fill.vwap) ? fill.vwap : 'unavailable';
}

await scan(inputs.length ? inputs : ['bitcoin', 'ethereum', 'fed', 'ai'], async q => {
  if (!['bitcoin', 'btc', 'ethereum', 'eth', 'fed', 'ai'].includes(q)) {
    throw new Error('Choose bitcoin, btc, ethereum, eth, fed or ai.');
  }
  const d = await demo('prediction-edge', { q });
  const book = d.orderbooks?.yes;
  const k = d.kalshi_cross_venue;
  if (!d.market?.question || !book || !k || d.market.outcomes?.[0]?.toLowerCase() !== 'yes') {
    throw new Error('Missing market, outcome or book.');
  }
  // Only display comparisons with confirmed depth and estimated fees.
  // Identical titles and times cannot establish identical resolution rules.
  const available = k.comparison_status === 'INDICATIVE' && Number.isFinite(k.indicative_net_edge_bps);
  return {
    q, question: d.market.question, end: d.market.end_date || 'unknown',
    yes_buy_1000_usd: price(book.buy_slippage),
    yes_sell_1000_usd: price(book.sell_slippage),
    comparison: k.comparison_status ?? 'unavailable',
    direction: available ? k.indicative_direction : '—',
    indicative_100_usd_bps: available ? k.indicative_net_edge_bps : '—',
    rules_verified: k.resolution_rules_verified === true,
  };
});
