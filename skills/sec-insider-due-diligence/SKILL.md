---
name: sec-insider-due-diligence
description: Fetch live SEC EDGAR XBRL financial fundamentals, parsed Form 4 insider buying/selling transactions, and recent 10-K/10-Q/8-K filings for any US public company via Ultrathink Decision Desk.
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.0.0"
  homepage: https://api.eurocompliancestudio.com/benchmarks
---

# SEC Insider & XBRL Equity Due Diligence

Use this skill when analyzing US public equities, tracking C-suite/director Form 4 open-market purchases or sales, or verifying SEC XBRL revenue, operating margin, cash, and debt without maintaining a fragile SEC EDGAR scraper.

## Endpoints

- **Free Sandbox (`NVDA`, `AAPL`, `MSFT`, `GOOGL`, `TSLA`):**
  `GET https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA`
- **Full US Equity Universe (any SEC ticker, `$0.02` USDC via x402 v2):**
  `GET https://api.eurocompliancestudio.com/v1/x402/equity-dd?ticker=<TICKER>&limit=8`
- **Insider Trades Only (`$0.02` USDC via x402 v2):**
  `GET https://api.eurocompliancestudio.com/v1/x402/insider-trades?ticker=<TICKER>&limit=10`
- **MCP Tools:** `equity_due_diligence` and `sec_insider_trades` at `https://api.eurocompliancestudio.com/mcp`

## Key Structured Fields Returned
- `fundamentals`: `revenue_latest_usd`, `revenue_yoy_pct`, `net_income_latest_usd`, `operating_margin_pct`, `cash_and_equivalents_usd`, `long_term_debt_usd`, `shares_outstanding`, `period_end` (sourced directly from SEC XBRL `companyfacts`).
- `insider_summary`: `net_insider_usd`, `buy_usd`, `sell_usd`, `insider_buy_sell_ratio`, `signal` (`BULLISH_INSIDER_ACCUMULATION` / `BEARISH_INSIDER_DISTRIBUTION` / `NEUTRAL`), `parsed_forms_count`.
- `insider_transactions[]`: `owner_name`, `officer_title`, `is_director`, `transaction_code` (`P` = open-market buy, `S` = open-market sale, `M` = option exercise), `shares`, `price_per_share`, `value_usd`, `filing_date`, `sec_url`.
- `recent_filings[]`: latest `10-K`, `10-Q`, `8-K` forms with direct SEC Archives URLs.

## Analyst Protocol
1. Separate **open-market buys (`P`)** from option exercises (`M`) and 10b5-1 routine sales (`S`) — cluster buying by multiple executives (`insider_buy_sell_ratio > 1.5`) is the highest-signal catalyst.
2. Cross-check `operating_margin_pct` and `cash_and_equivalents_usd` vs `long_term_debt_usd` before drawing liquidity conclusions.
3. Always link the exact `sec_url` from the response so the user can audit every Form 4 filing directly on `sec.gov`.
