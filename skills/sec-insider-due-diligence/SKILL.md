---
name: sec-insider-due-diligence
description: Inspect annual SEC company facts, Form 4 transactions and recent 8-K events for a requested ticker or CIK. Use for source-backed filing research.
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.10.1"
  homepage: https://api.eurocompliancestudio.com/benchmarks
---

# SEC financials and insider filings

Confirm the ticker and issuer in `company` before interpreting a result. Report amounts with their units, period end and the source filing wherever available.

For a cross-issuer scan use `sec_form4_cash_buys` with numeric `limit` (1–40) and `minUsd`. Check `scan.filings_checked`, `scan.complete` and `scan.below_threshold`. This samples distinct accessions from the latest 100 feed entries. Amendments may repeat purchases. Code P includes private trades. For mixed securities, use `securities` for class-level quantities and prices.

## Try the free example

```bash
curl --fail-with-body --silent --show-error "https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA"
```

For MCP, send this request to `https://api.eurocompliancestudio.com/mcp` with `Content-Type: application/json`.

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"equity_dd_verdict","arguments":{"ticker":"NVDA"}}}
```

Check the HTTP status, JSON-RPC `error` and `result.isError`. On MCP success, parse `result.content[0].text` as JSON and read `data[0]`. The REST demo returns the record directly. If access requires payment, stop and report the requirement.

## Export source-linked transactions

To turn an original gateway SEC response or a successful Decision Desk JSON reply into a table, use `ultrathink-decision-desk trades-csv < saved-result.json > transactions.csv` with Decision Desk 1.5 or later. The conversion runs locally. Check the exit code and the coverage column before consuming the file. A checksum detects edits and does not prove origin or payment.

## Read the result

- In `fundamentals` check `status`, `period_end`, `latest_annual_report_date`, `xbrl_data_stale` and `xbrl_filing_lag_days`. Balance-sheet fields carry their own point-in-time dates in `cash_period_end`, `debt_period_end` and `shares_period_end` because quarterly 10-Q figures can be newer than annual `period_end`. If the annual facts lag the latest filing, label the numbers with their actual year and inspect the newer report before quoting current figures.
- Use `revenue_latest_usd` and `operating_margin_pct` only when present. A missing or misaligned annual period can leave the margin null.
- Read `cluster_summary` alongside `insider_trades`. `insider_buy_sell_ratio` is the share of combined purchase and sale value accounted for by purchases. Distinguish purchases and sales from option exercises, awards and tax withholding.
- Keep `form_type` and `filing_row` with the source link. Multiple owners can share a filing and an amendment can report a trade again. Inspect `filings_with_amendments` and `reporting_owner_names` before counting people or trades.
- The summary covers all parsed rows before the transaction filter. `transactions_returned` counts the rows that matched. Side totals round after aggregation, so adding individual rounded values can differ by a cent.
- Treat `federal_contracts_12m` as recipient-name search results only. Verify recipient identity independently. Missing totals indicate unavailable evidence.
- Cite `filing_url` on individual transactions and events. Check `recent_8k_events`, `risk_flags` and `sources_checked` for context.

The response covers a bounded filing sample. A missing value or unavailable source does not establish zero activity. Keep the summary descriptive and distinguish filed figures from calculated ratios.
