---
name: solana-base-token-safety
description: Review chain-specific token metadata, source coverage, liquidity and reported risk factors on Solana and supported EVM chains.
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.10.1"
  homepage: https://api.eurocompliancestudio.com/benchmarks
---

# Token contract and liquidity review

Confirm the exact contract address and chain. A symbol is insufficient. Preserve capitalization on Solana addresses.

## Try the free example

```bash
curl --fail-with-body --silent --show-error "https://api.eurocompliancestudio.com/v1/demo/token-verdict?address=So11111111111111111111111111111111111111112&chain=solana"
```

For MCP, send this request to `https://api.eurocompliancestudio.com/mcp` with `Content-Type: application/json`.

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"token_safety_verdict","arguments":{"address":"So11111111111111111111111111111111111111112","chain":"solana"}}}
```

Check the HTTP status, JSON-RPC `error` and `result.isError`. On MCP success, parse `result.content[0].text` as JSON and read `data[0]`. The REST demo returns the record directly. If access requires payment, stop and report the requirement.

## Read the result

- Compare `chain` and `address` to the request. Check `sources_checked` first. A provider with no record cannot establish a safe contract.
- Report `verdict` as returned. `AVOID`, `WARN` and `CLEAR` are engine classifications. Include `hard_vetoes`, `warnings` and missing source coverage alongside `safety_score`.
- Inspect `risk_breakdown`, `security`, `token` and `liquidity`. Keep `token.price_usd` separate from `liquidity.total_liquidity_usd`. The service samples pairs on the requested chain.
- Treat absent price, holder or pool information as unknown. If a provider is unavailable, avoid interpreting its default fields as affirmative findings.

These are public-data observations, with no guarantee of safety, current liquidity or execution price. Do not sign transactions or request wallet credentials.
