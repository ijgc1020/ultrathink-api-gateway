---
name: polymarket-clob-edge
description: Inspect Polymarket order books, size-dependent average prices and a possible Kalshi title match. Use for comparing market data quality and liquidity.
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.12.0"
  homepage: https://api.eurocompliancestudio.com/benchmarks
---

# Prediction market depth and indicative comparisons

Identify the precise question, outcomes and end date. A topic query can select a different contract as active markets change. Report which contract the service returned.

## Try the free example

```bash
curl --fail-with-body --silent --show-error "https://api.eurocompliancestudio.com/v1/demo/prediction-edge?query=bitcoin"
```

For MCP, send this request to `https://api.eurocompliancestudio.com/mcp` with `Content-Type: application/json`.

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"prediction_market_edge","arguments":{"query":"bitcoin"}}}
```

Check the HTTP status, JSON-RPC `error` and `result.isError`. On MCP success, parse `result.content[0].text` as JSON and read `data[0]`. The REST demo returns the record directly. If access requires payment, stop and report the requirement.

## Read the result

- Read `market.question`, `market.end_date`, `market.outcomes` and `risk_flags`. Check for expiry and thin books.
- Examine `orderbooks.yes` and `orderbooks.no` in the reported outcome order. Each has `buy_slippage` and `sell_slippage` arrays. Select records by `size_usd` and check `full_fill` before reporting `vwap`. A partial fill only describes the available quantity.
- In `kalshi_cross_venue` inspect `matched`, `comparison_status` and both entries in `comparisons` when available. Each comparison uses the same contract quantity as the corresponding $100 Polymarket book walk. Kalshi capacity is limited to displayed size at the best price.
- `indicative_net_edge_bps` includes estimated fees. A null value means there was insufficient information for that comparison. Keep negative values signed.

The Kalshi search covers a limited event snapshot. A title match cannot establish equal resolution terms. Check `resolution_rules_verified` and `fee_schedule_verified`. Never present this estimate as an executable return, and never initiate an order from it. When no comparison is available, report the Polymarket data alone.
