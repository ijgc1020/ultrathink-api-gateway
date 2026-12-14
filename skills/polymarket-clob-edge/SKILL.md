---
name: polymarket-clob-edge
description: Analyze live Polymarket CLOB orderbook depth, 5-tier execution slippage ($100 to $10,000), orderbook imbalance, and cross-venue Kalshi net-of-fees arbitrage spreads via Ultrathink Decision Desk.
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.0.0"
  homepage: https://api.eurocompliancestudio.com/benchmarks
---

# Polymarket CLOB Orderbook & Kalshi Arbitrage Edge

Use this skill when evaluating prediction market odds, calculating real execution slippage before sizing a Polymarket position, or hunting cross-venue Polymarket vs. Kalshi mispricings net of fees.

## Endpoints

- **Free Sandbox (`bitcoin`, `btc`, `ethereum`, `eth`, `fed`, `ai`):**
  `GET https://api.eurocompliancestudio.com/v1/demo/prediction-edge?q=bitcoin`
- **Any Market Query (`$0.015` USDC via x402 v2, 12s edge cache):**
  `GET https://api.eurocompliancestudio.com/v1/x402/prediction-edge?q=<QUERY>&limit=5`
- **MCP Tool:** `prediction_market_edge` at `https://api.eurocompliancestudio.com/mcp`

## Key Structured Fields Returned
- `markets[]`:
  - `question`, `slug`, `yes_price`, `no_price`, `volume_24h_usd`, `liquidity_usd`
  - `orderbook`: `best_bid`, `best_ask`, `spread_bps`, `top5_bid_depth_usd`, `top5_ask_depth_usd`, `orderbook_imbalance` (`-1.0` heavy ask pressure to `+1.0` heavy bid pressure)
  - `execution_slippage`: exact VWAP fill price & slippage in bps across 5 institutional clip sizes (`$100`, `$500`, `$1,000`, `$5,000`, `$10,000`) for both BUY and SELL
  - `kalshi_cross_venue`: matched Kalshi ticker, gross spread bps, and `net_arb_edge_after_fees_bps` (conservatively deducting cross-venue taker fees + spread)

## Execution Discipline
1. Never size a trade off midpoint `yes_price` alone — inspect `execution_slippage["1000"]` or `execution_slippage["5000"]` to verify actual fill price and whether book depth covers your clip.
2. Treat `net_arb_edge_after_fees_bps > 75` as a candidate for manual resolution-rule verification (Polymarket UMA vs. Kalshi CFTC settlement wording can differ!).
3. Check `X-Ultrathink-Cache` and `Server-Timing` headers; orderbook snapshots refresh every 12 seconds at Cloudflare Edge.
