---
name: ultrathink-decision-desk
description: Run live financial, prediction-market, DeFi token-safety, EU company KYB/sanctions, and LLM-ready web extraction due diligence via the Ultrathink Agent Decision Desk (Cloudflare Edge API, 41 MCP tools, zero-signup Free Sandbox + x402 Base/Solana USDC micropayments).
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.0.0"
  homepage: https://api.eurocompliancestudio.com/benchmarks
  mcp_endpoint: https://api.eurocompliancestudio.com/mcp
---

# Ultrathink Agent Decision Desk

Use this skill whenever an AI agent needs **live, structured, citation-backed institutional intelligence** across five core verticals without managing upstream API keys, scraping fragile HTML, or paying monthly SaaS retainers:

1. **Public Equity & SEC Insider Due Diligence** — Live SEC EDGAR XBRL fundamentals (`revenue_latest_usd`, `revenue_yoy_pct`, `operating_margin_pct`, cash, debt), parsed Form 4 insider buys/sells + buy/sell ratio, and recent 10-K/10-Q/8-K filings.
2. **Prediction Market CLOB & Arbitrage Edge** — Live Polymarket Gamma + CLOB L2 orderbook depth, 5-tier execution slippage (`$100`, `$500`, `$1,000`, `$5,000`, `$10,000`), top-5 bid/ask depth, orderbook imbalance, and Kalshi cross-venue net-of-fees arb edge (`net_arb_edge_after_fees_bps`).
3. **Multi-Chain DeFi Token Safety & Rug Shield** — Solana (`RugCheck` + `DexScreener`) and Base/Ethereum/Arbitrum/BSC (`GoPlus` + `DexScreener`) composite 0–100 safety score, `risk_breakdown` (contract/liquidity/holder/tax), mint/freeze authority, honeypot check, liquidity-to-FDV ratio, and buy/sell pressure.
4. **EU/US Company Compliance & KYB Screening** — Parallel OpenSanctions/OFAC/EU watchlist check, EU VIES VAT validation, GLEIF LEI corporate registry, OpenCorporates, and live website UCP/AI-bot audit.
5. **LLM-Ready Clean Web Extraction** — Fast edge HTML-to-Markdown extraction with `open_graph`, H1–H3 `headings`, `estimated_tokens`, and link graph (SSRF-hardened).

## Zero-Signup Free Sandbox (Instant Verification)

Test live right now with **zero API key, zero wallet, and zero signup** on flagship assets:

```bash
# 1. Equity DD + SEC XBRL + Form 4 Insiders (Free: NVDA, AAPL, MSFT, GOOGL, TSLA)
curl -s "https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA"

# 2. Polymarket CLOB Depth + Slippage + Kalshi Arb (Free: bitcoin, btc, ethereum, eth, fed, ai)
curl -s "https://api.eurocompliancestudio.com/v1/demo/prediction-edge?q=bitcoin"

# 3. Token Safety & Rug Shield (Free: SOL, Solana USDC, Base USDC, Base WETH)
curl -s "https://api.eurocompliancestudio.com/v1/demo/token-verdict?address=So11111111111111111111111111111111111111112&chain=solana"

# 4. EU Company Compliance & KYB (Free: mistral, sap, spotify, eurocompliancestudio)
curl -s "https://api.eurocompliancestudio.com/v1/demo/company-compliance-dd?company=Mistral&country=FR"

# 5. Clean Web-to-Markdown Extractor (Free: eurocompliancestudio.com, example.com)
curl -s "https://api.eurocompliancestudio.com/v1/demo/web-extract?url=https://eurocompliancestudio.com"
```

Or run directly via the zero-install CLI:

```bash
npx -y github:ijgc1020/ultrathink-decision-desk equity NVDA
npx -y github:ijgc1020/ultrathink-decision-desk prediction bitcoin
npx -y github:ijgc1020/ultrathink-decision-desk token So11111111111111111111111111111111111111112 solana
npx -y github:ijgc1020/ultrathink-decision-desk bench
```

## Full Universe via x402 v2 Micropayments (Base & Solana USDC)

Query **any** ticker, market, token contract, company, or public URL with zero signup using standard HTTP `402 Payment Required` (`x402 v2`, `PAYMENT-SIGNATURE` header, Base Mainnet `eip155:8453` or Solana Mainnet `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` USDC):

| Endpoint | Price (USDC) | Edge Cache TTL | What You Get |
| :--- | :--- | :--- | :--- |
| `GET /v1/x402/equity-dd?ticker=AMD` | `$0.02` | 180s | SEC XBRL fundamentals + Form 4 insiders + 10-K/8-K filings |
| `GET /v1/x402/insider-trades?ticker=PLTR` | `$0.02` | 180s | Parsed SEC Form 4 open-market insider buys/sells + ratio |
| `GET /v1/x402/prediction-edge?q=recession` | `$0.015` | 12s | Polymarket CLOB depth + 5 clip sizes + Kalshi net arb bps |
| `GET /v1/x402/token-verdict?address=0x...&chain=base` | `$0.02` | 30s | RugCheck/GoPlus + DexScreener 4-pillar risk breakdown |
| `GET /v1/x402/company-compliance-dd?company=Bosch&country=DE` | `$0.05` | 300s | Sanctions + VIES VAT + GLEIF LEI + OpenCorporates + UCP |
| `GET /v1/x402/web-extract?url=https://...` | `$0.015` | 60s | Clean Markdown + OpenGraph + H1-H3 outline + token count |

Discovery manifests:
- `https://api.eurocompliancestudio.com/.well-known/x402` (and `/.well-known/x402.json`)
- `https://api.eurocompliancestudio.com/.well-known/x402-bazaar.json`
- `https://api.eurocompliancestudio.com/.well-known/agent-card.json`

## Connect All 41 Tools via MCP (Claude Desktop, Cursor, Windsurf, Cline)

Direct Streamable HTTP MCP endpoint: `https://api.eurocompliancestudio.com/mcp`

Or zero-config stdio bridge:
```json
{
  "mcpServers": {
    "ultrathink-decision-desk": {
      "command": "npx",
      "args": ["-y", "github:ijgc1020/ultrathink-decision-desk"]
    }
  }
}
```

## Decision Workflow Rules for Agents
1. **Start with Free Sandbox** when validating workflows or analyzing flagship assets (`NVDA/AAPL/MSFT/GOOGL/TSLA`, `bitcoin/eth/fed/ai`, `SOL/USDC/WETH`).
2. **Switch to `/v1/x402/*`** for any custom ticker, token, market, company, or URL—inspect the `402` challenge `accepts[]` array and sign on Base (`eip155:8453`) or Solana (`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`).
3. **Never fabricate numbers** — cite `data_sources`, `sec_cik`, `receipt_id`, and `X-Ultrathink-Cache` (`L1_HIT`/`L2_HIT`/`MISS`) directly from the JSON response.
