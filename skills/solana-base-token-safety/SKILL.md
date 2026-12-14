---
name: solana-base-token-safety
description: Screen Solana, Base, Ethereum, Arbitrum, and BSC tokens for rugpulls, honeypots, mint/freeze authority, holder concentration, and liquidity-to-FDV risk before swapping.
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.0.0"
  homepage: https://api.eurocompliancestudio.com/benchmarks
---

# Solana & Base Token Safety (Rug Shield)

Use this skill as a mandatory pre-trade safety gate before recommending, tracking, or executing swaps on Solana, Base, Ethereum, Arbitrum, Optimism, Polygon, or BSC tokens.

## Endpoints

- **Free Sandbox (SOL, Solana USDC, Base USDC, Base WETH):**
  `GET https://api.eurocompliancestudio.com/v1/demo/token-verdict?address=So11111111111111111111111111111111111111112&chain=solana`
- **Any Token Contract (`$0.02` USDC via x402 v2, 30s edge cache):**
  `GET https://api.eurocompliancestudio.com/v1/x402/token-verdict?address=<MINT_OR_0X>&chain=<solana|base|ethereum|arbitrum|bsc>`
- **MCP Tool:** `token_safety_verdict` at `https://api.eurocompliancestudio.com/mcp`

## Key Structured Fields Returned
- `verdict`: `LOW_RISK` | `MODERATE_RISK` | `HIGH_RISK` | `EXTREME_RISK_DO_NOT_TRADE`
- `safety_score`: `0`–`100` composite score
- `risk_breakdown`: four independent pillars (`contract_score`, `liquidity_score`, `holder_score`, `tax_score`)
- `market`: `price_usd`, `liquidity_usd`, `fdv_usd`, `volume_24h_usd`, `liquidity_to_fdv_pct`, `volume_to_liquidity_ratio`, `buy_sell_ratio_24h`
- `security_flags[]`: active mint authority, freeze authority, honeypot flag, hidden owner, high buy/sell tax, LP unlock risk, top-holder concentration (sourced live from `RugCheck` on Solana, `GoPlus` on EVM, and `DexScreener`).

## Pre-Trade Gate Rules
1. **Hard abort** if `verdict === "EXTREME_RISK_DO_NOT_TRADE"` or `security_flags` includes honeypot or active mint authority on an unverified memecoin.
2. Flag thin-liquidity traps whenever `liquidity_to_fdv_pct < 2.0` or `liquidity_usd < 25000`.
3. Always report the exact `risk_breakdown` pillar that dragged down the score so users see *why* a token is risky.
