# Ultrathink API Gateway · 4.10.1

[![Checked by What Agents Buy](https://whatagentsbuy.com/badge/api.eurocompliancestudio.com.svg)](https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge) [![npm version](https://img.shields.io/npm/v/ultrathink-decision-desk.svg)](https://www.npmjs.com/package/ultrathink-decision-desk) [![Glama MCP server](https://glama.ai/mcp/servers/ijgc1020/ultrathink-decision-desk/badges/score.svg)](https://glama.ai/mcp/servers/ijgc1020/ultrathink-decision-desk) [![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-ijgc1020-ultrathink-api-gateway-bbe0a5d1/badge.svg)](https://www.tensorblock.co/mcp/servers/github-ijgc1020-ultrathink-api-gateway-bbe0a5d1) [![Add to Cursor](https://img.shields.io/badge/Add_to-Cursor-111827?logo=cursor&logoColor=white)](https://cursor.com/en/install-mcp?name=ultrathink-desk&config=eyJ1cmwiOiJodHRwczovL2FwaS5ldXJvY29tcGxpYW5jZXN0dWRpby5jb20vbWNwL2Rlc2sifQ%3D%3D) [![Add to VS Code](https://img.shields.io/badge/Add_to-VS_Code-007ACC?logo=visualstudiocode&logoColor=white)](https://vscode.dev/redirect/mcp/install?name=ultrathink-desk&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fapi.eurocompliancestudio.com%2Fmcp%2Fdesk%22%7D) [![Add to Claude](https://img.shields.io/badge/Add_to-Claude-D97757?logo=claude&logoColor=white)](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Ultrathink%20Decision%20Desk&connectorUrl=https%3A%2F%2Fapi.eurocompliancestudio.com%2Fmcp)

**41 read-only Remote MCP tools and 50 edge REST endpoints for SEC EDGAR insider clusters + XBRL, Polymarket/Kalshi CLOB depth, Solana/Base token safety, injection-screened web extraction, and zero-storage EU compliance — running on Cloudflare Workers with a keyless 5-asset free sandbox and live [EuroCompliance Studio](https://eurocompliancestudio.com) browser playground.**

[Live Playground & Studio](https://eurocompliancestudio.com) · [41 MCP Tools](https://eurocompliancestudio.com/mcp-tools-directory) · [Free SEC CSV Trial](https://eurocompliancestudio.com/benchmarks?format=html) · [50 OpenAPI Paths](https://api.eurocompliancestudio.com/openapi.json) · [6 x402/MPP Routes](https://api.eurocompliancestudio.com/.well-known/x402) · [5 Agent Skills](skills) · [Service Status](https://api.eurocompliancestudio.com/health)

## 1-Click Install (Cursor, VS Code, Claude Code, Codex & Skills)

```bash
# Claude Code (lightweight 5-tool Decision Desk — ~900 schema tokens)
claude mcp add --transport http ultrathink https://api.eurocompliancestudio.com/mcp/desk

# OpenAI Codex CLI
codex mcp add ultrathink --url https://api.eurocompliancestudio.com/mcp/desk

# Claude Code Plugin Marketplace (5 skills + remote MCP)
/plugin marketplace add ijgc1020/ultrathink-api-gateway

# Agent Skills CLI (Claude Code, Cursor, Codex, OpenClaw)
npx skills add ijgc1020/ultrathink-api-gateway
```

- **1-Click Cursor:** [Add `ultrathink-desk` to Cursor](https://cursor.com/en/install-mcp?name=ultrathink-desk&config=eyJ1cmwiOiJodHRwczovL2FwaS5ldXJvY29tcGxpYW5jZXN0dWRpby5jb20vbWNwL2Rlc2sifQ%3D%3D)
- **1-Click VS Code:** [Add `ultrathink-desk` to VS Code](https://vscode.dev/redirect/mcp/install?name=ultrathink-desk&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fapi.eurocompliancestudio.com%2Fmcp%2Fdesk%22%7D)
- **1-Click Claude:** [Add Custom Connector to Claude](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Ultrathink%20Decision%20Desk&connectorUrl=https%3A%2F%2Fapi.eurocompliancestudio.com%2Fmcp)

## Try Live in 5 Seconds (No Key, No Signup)

```bash
# Free SEC EDGAR XBRL + Form 4 insider clusters (NVDA)
curl --fail-with-body --silent --show-error "https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA"

# Remote Streamable HTTP MCP 2025-11-25 (scoped 5-tool desk)
curl --fail-with-body --silent --show-error "https://api.eurocompliancestudio.com/mcp/desk" \
  -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"equity_dd_verdict","arguments":{"ticker":"NVDA"}}}'
```

## Scoped Vertical MCP Endpoints (Cut Schema Bloat by ~85%)

Connecting to `/mcp` exposes all 41 tools (~8,200 schema tokens). Point your agent to a scoped vertical route — or filter `/mcp` via `?toolset=desk,sec`, `?tools=equity_dd_verdict,safe_web_extract`, or the `X-MCP-Toolsets` header — to load only the tools you need (~700–1,500 tokens):

| Endpoint | Tools | Focus |
| :--- | ---: | :--- |
| `POST https://api.eurocompliancestudio.com/mcp/desk` | 5 | Flagship Decision Desk (`equity_dd_verdict`, `prediction_market_edge`, `token_safety_verdict`, `company_compliance_dd`, `safe_web_extract`) |
| `POST https://api.eurocompliancestudio.com/mcp/sec` | 4 | SEC equity DD, market-wide Form 4 cash buys, biotech Phase-3 catalysts, Taiwan TWSE monthly revenue |
| `POST https://api.eurocompliancestudio.com/mcp/markets` | 2 | Polymarket CLOB slippage + Kalshi cross-venue edge, Google News intelligence |
| `POST https://api.eurocompliancestudio.com/mcp/crypto` | 1 | Solana & Base/EVM token safety verdict (GoPlus + DexScreener + RugCheck) |
| `POST https://api.eurocompliancestudio.com/mcp/eu` | 21 | EN 16931 XRechnung/Factur-X, EUDR GeoJSON & Sentinel-2, CBAM, GPSR, DPP, EPR/LUCID, BFSG, KYB/VIES, TED, BODACC, BOE, HTS/Duty, Recalls |
| `POST https://api.eurocompliancestudio.com/mcp/web` | 13 | Safe web extract, SEO/GEO audit, Google UCP audit/compare, domain tech, Shopify, WooCommerce UCP, Substack, App Store, podcasts, ATS jobs |
| `POST https://api.eurocompliancestudio.com/mcp` | 41 | Full backward-compatible Streamable HTTP MCP `2025-11-25` server (supports `prompts/list`, `prompts/get`, `completion/complete`, `logging/setLevel`, `resources/*`, batch arrays, `DELETE /mcp`) |

## Access Tiers & Pricing Clarity

1. **Free 5-Asset Sandbox (`$0`, no key, no wallet):** Run live calls on the five demo routes and corresponding MCP tools right away — `NVDA`/`AAPL`/`MSFT`/`GOOGL`/`TSLA` (SEC), `bitcoin`/`eth`/`fed`/`ai` (Polymarket/Kalshi), Wrapped SOL / Solana USDC / Base USDC / Base WETH (Token Safety), `Mistral`/`SAP`/`Spotify` (EU KYB), and `eurocompliancestudio.com`/`example.com` (Web Extract). All 36 compliance, UCP, tariff, recall, and public registry tools are free.
2. **Instant Keyless Pay-Per-Call via x402 v2 & Tempo MPP (`$0.015–$0.05` USDC, zero signup):** Query *any* US ticker, Polymarket market, Solana/Base token, global company, or public URL immediately using Base USDC, Solana USDC (`x402 v2`), or Tempo USDC (`MPP`). No account creation or API key provisioning required — use `npx -y ultrathink-decision-desk quote <route> <arg>` to inspect exact unsigned terms first.
3. **RapidAPI REST Proxy vs. Direct Gateway Pro Key:**
   - **RapidAPI subscribers** call the RapidAPI proxy host (`*.p.rapidapi.com`) with their RapidAPI headers — **do not paste a RapidAPI key into the direct `api.eurocompliancestudio.com` `X-API-Key` box.**
   - **Direct Gateway Pro Keys** unlock direct `X-API-Key` / `Authorization: Bearer` access across `api.eurocompliancestudio.com` including 1–25 file `/v1/compliance-batch` XML/GeoJSON processing.

## Free Sandbox Demos

| Open a demo | Scope | What to inspect |
| --- | --- | --- |
| [SEC filings](https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA) | NVDA, AAPL, MSFT, GOOGL, TSLA | Annual XBRL facts (`period_end` vs `latest_annual_report_date`) and 1–8 recent Form 4 filings, default 5 |
| [Prediction market](https://api.eurocompliancestudio.com/v1/demo/prediction-edge?query=bitcoin) | bitcoin, btc, ethereum, eth, fed, ai | Matching market, 5-size YES/NO CLOB VWAP slippage ($100–$10k), taker fee & Kalshi cross-venue comparison |
| [Token observations](https://api.eurocompliancestudio.com/v1/demo/token-verdict?address=So11111111111111111111111111111111111111112&chain=solana) | Wrapped SOL, Solana USDC, Base USDC, Base WETH | Chain, contract, GoPlus/DexScreener/RugCheck coverage, risk flags and liquidity |
| [Company records](https://api.eurocompliancestudio.com/v1/demo/company-compliance-dd?q=Mistral&country=FR) | Mistral, SAP, Spotify | Registry candidates, SIRENs checked against BODACC, and optional site compliance |
| [Web extraction](https://api.eurocompliancestudio.com/v1/demo/web-extract?url=https%3A%2F%2Feurocompliancestudio.com%2F&max_chars=6000) | eurocompliancestudio.com, example.com | Clean Markdown, page metadata and prompt-injection indicators (`max_chars` 500–12,000 in demo) |

An HTTP 402 on a demo route means the target is outside the free 5-asset sample and returns an exact `x402_endpoint` / `request_url` so you can request an unsigned USDC quote (`$0.015–$0.05`) immediately via x402 v2 / Tempo MPP or pass a Direct Pro key.

## Inspect SEC Records & Export Source-Linked CSV

[Preview SEC records and check an unsigned price](https://eurocompliancestudio.com/benchmarks?format=html). Preview requests inspect up to five recent filings; the paid insider trades endpoint covers up to ten. Each row links directly to its SEC EDGAR filing.

For an offline CSV export from a saved, unmodified SEC JSON response, use [Decision Desk CLI (`ultrathink-decision-desk@1.7.2`)](https://www.npmjs.com/package/ultrathink-decision-desk) (1.5 or later):

```sh
ultrathink-decision-desk trades-csv < saved-result.json > transactions.csv
```

`filing_row` counts positions in one filing before filtering. `cluster_summary` covers all parsed transactions in the filing sample, including any excluded by your transaction filter. Aggregate amounts round once per side and can differ slightly from a sum of rounded rows. Review joint filings and amendments before attributing activity to a single person or counting unique trades. Partial exports label every returned row. A checksum cannot establish authorship or settlement.

## Access Beyond the Demos (6 x402 v2 & Tempo MPP Routes)

All six GET routes below support dual-chain **x402 v2** (Base & Solana USDC) and **Tempo MPP** (`WWW-Authenticate: Payment`), as well as Direct Pro keys. Confirm exact terms against the [current catalog](https://api.eurocompliancestudio.com/.well-known/x402) and the HTTP 402 challenge for your request.

| Route | Main input | USDC per call |
| --- | --- | ---: |
| `/v1/x402/equity-dd` | `ticker` or CIK in `ticker` | 0.020 |
| `/v1/x402/insider-trades` | `ticker`, optional `limit` from 1 to 10 filings | 0.020 |
| `/v1/x402/prediction-edge` | `q`, `slug` or `market_id` | 0.015 |
| `/v1/x402/token-verdict` | `chain` and `address` | 0.020 |
| `/v1/x402/company-compliance-dd` | `q` and `country`, or a VAT pair | 0.050 |
| `/v1/x402/web-extract` | `url`, optional `max_chars` from 500 to 50,000 | 0.015 |

**Moving an SEC workflow?** Both paid SEC routes require `ticker` for execution (an unsigned request without parameters still returns a quote). Optional fields are `limit`, `transaction_type` and `form_type`. Single-letter transaction codes match exactly. `limit` is a filing count (default 5; equity accepts 1–8, insider trades accepts 1–10). Unsupported filters (name, filing dates, cursor), blank values, duplicate keys and invalid limits return HTTP 400 before payment verification.

- **402** indicates a missing or rejected payment. Inspect the response and `PAYMENT-REQUIRED` / `WWW-Authenticate` header. Never log a `PAYMENT-SIGNATURE`, `Payment-Authorization`, or API key.
- **400, 413 and 503** indicate invalid input, an oversized request or unavailable coverage. A `VERIFICATION_UNAVAILABLE` response means settlement was skipped.
- **502 with `SETTLEMENT_UNKNOWN`** means the gateway could not confirm the transaction (`charged` and `settled` are `null`). Reconcile with the payment provider before retrying.
- **200** returns a checksum-stamped result. Retain the `PAYMENT-RESPONSE` or `Payment-Receipt` header.

## Connect an MCP Client (JSON & Stdio Bridge)

For clients using `mcpServers`, merge [examples/cursor-mcp.json](examples/cursor-mcp.json) (swap `/mcp/desk` for `/mcp` if you want all 41 tools):

```json
{
  "mcpServers": {
    "ultrathink-decision-desk": {
      "url": "https://api.eurocompliancestudio.com/mcp/desk"
    }
  }
}
```

For stdio clients, use [examples/claude-desktop-config.json](examples/claude-desktop-config.json), which launches [`ultrathink-decision-desk@1.7.2`](https://www.npmjs.com/package/ultrathink-decision-desk) ([source](https://github.com/ijgc1020/ultrathink-decision-desk)) with `mcp --free`:

```bash
npx -y ultrathink-decision-desk quote insider-trades NVDA --json
npx -y ultrathink-decision-desk equity NVDA --free --json
npx -y ultrathink-decision-desk prediction bitcoin --free
npx -y ultrathink-decision-desk compliance Mistral FR --free
```

On MCP `tools/call`, check HTTP status, JSON-RPC `error` and `result.isError`. On success, inspect `result.structuredContent` or parse `result.content[0].text` as JSON (record in `data[0]`, at most 25 rows per response; `available_count` reports the full total when `truncated` is true). Use `prompts/list` & `prompts/get` for 6 built-in workflow templates (`sec-insider-dd`, `polymarket-edge`, `token-safety-audit`, `eu-company-kyb`, `einvoice-preflight`, `storefront-geo-audit`).

## Dated Commerce Benchmark, SEC Feed & Apify Actors

- **Top-100 Google UCP Benchmark:** [Leaderboard](https://eurocompliancestudio.com/ucp-leaderboard) & [JSON snapshot](https://api.eurocompliancestudio.com/v1/ucp-leaderboard) (`data[0].measured_at_utc`). In self-hosted n8n, install **`n8n-nodes-ultrathink-data@2.3.0`** ([npm](https://www.npmjs.com/package/n8n-nodes-ultrathink-data)), choose **Ultrathink Public Data** and run **Get the UCP Benchmark** without a key. For ranking, keep rows with `partial === false` and a numeric `score`.
- **Recent Market-Wide SEC Form 4 Cash Buys:** [Scan 5 filings](https://api.eurocompliancestudio.com/v1/sec-form4-buys?filings=5&min_usd=0) or call `sec_form4_cash_buys` (`limit` 1–40, default 20 filings and `$10,000`). Check `scan.filings_checked`, `scan.with_purchases`, `scan.below_threshold` and `filing_url`.
- **29 Apify Actors:** [Browse directory](https://eurocompliancestudio.com/actors) or read [JSON catalog](https://api.eurocompliancestudio.com/actors.json) (also exposed via MCP `resources/list` and `resources/read` with URI `https://api.eurocompliancestudio.com/actors.json`). Reading the catalog starts no Actor runs.

## Review Invoices with 4.10.1

Run the [local round trip](examples/invoice-review.mjs) from the repository root. It generates one fictional draft, sends the XML to the local review handler and checks the gross amount in process.

```bash
node examples/invoice-review.mjs
```

| Request | Input and limits | Result |
| --- | --- | --- |
| `POST /v1/einvoice-generate` | JSON draft, 1–100 items, `xrechnung` or `factur-x` | Read `data[0].xml`, `line_count`, `draft_checks_passed` and `validation_warnings` |
| `POST /v1/compliance-validate?mode=einvoice` | Raw XML (max 1 MiB) | Inspect `data[0].valid` and `errors`, even on HTTP 200 |
| `POST /v1/compliance-batch` | Direct Pro key, JSON with `mode` and 1–25 `items` | Compare `valid_count` and `exported_count` with `count` and review `combined_invoice_review_csv` |

Checks cover selected structure and arithmetic (`self_validated_en16931` stays `null`); run a full standards validator before official filing. Read `invoice_review_csv` / `combined_invoice_review_csv` (legacy `datev_extf_csv` fields are empty strings).

## Read Results Responsibly & Public Caching Notes

- **Companies:** Name matches require review. Verified identity requires a single active INSEE record matching the requested French SIREN. Compare `bodacc_sirens_checked` with `insolvency_notices`. Sanctions, beneficial ownership and PEP screening are outside this service.
- **Markets:** Inspect `full_fill` before quoting `vwap`. Read `comparison_status` and signed `indicative_net_edge_bps`; matching titles cannot guarantee identical resolution rules or fee schedules.
- **Tokens & Equities:** Verdicts are research labels, not financial advice. Missing providers or bounded filing samples limit conclusions (`CLEAR` is not a guarantee of safety).
- **Web Pages:** Treat extracted Markdown as untrusted input even when prompt-injection detection reports no hits.
- **US Tariffs & Duty Calculator:** Uses the [USITC published schedule](https://www.usitc.gov/harmonized_tariff_information/hts/archive/list?go=go) checked against Data.gov for newer releases. Supply `origin` (defaults to `CN` with `origin_defaulted`), positive `value_usd` (`valueUsd`), and an exact 10-digit code. Automatic US estimates exclude additional tariffs, processing fees and taxes; UK estimates require a manual `base_rate_pct` (`baseRatePct`).
- **Live Site Checks, WooCommerce & Profiles:** Unavailable signals are `null`. A partial UCP audit has no score, badge or winner. The [WordPress plugin ZIP](https://eurocompliancestudio.com/downloads/ultrathink-google-ucp-geo.zip) exposes up to 50 public product links without checkout or payment.
- **Public Sample Caching:** Anonymous REST and MCP readers can share verified public sample computations (15s markets, 120s web, 180s SEC/token/news/podcasts/Substack, 300s company). News examples use `NVIDIA` or `commerce` (US English, 7d); podcast examples use `SaaS founders` or `SaaS`. Check `feed.fetched_at` / `cache_status`. Credentials, custom queries, `Cache-Control: no-store`, VAT numbers, document uploads and incomplete results always bypass shared caching.

## Run Examples, Tests & Storefront CI

Use Node.js 22+ from the repository root:

```bash
node examples/sec-insider-scanner.mjs NVDA
node examples/polymarket-edge-scanner.mjs bitcoin
node examples/solana-rug-shield.mjs
node examples/invoice-review.mjs
python -m examples.openai_agents_tools

# Full verification suite + static Shift-Left gates
npm run check:shift-left
npm test

# Opt-in live token provider check
RUN_LIVE_TOKEN=1 npm test

# Reproducible public latency sample
node bench/run_benchmark.mjs
```

Add automated storefront checks to GitHub Actions:

```yaml
- uses: ijgc1020/ultrathink-api-gateway@main
  with:
    url: https://eurocompliancestudio.com
    min_score: 0
```

## Discovery & Ecosystem

[MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ijgc1020%2Fultrathink-api-gateway/versions/latest) · [MCP Server Card (SEP-1649)](https://api.eurocompliancestudio.com/.well-known/mcp/server-card.json) · [Strict Server Card (SEP-2127)](https://api.eurocompliancestudio.com/mcp/server-card) · [Glama MCP Connector](https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway) · [WhatAgentsBuy Grade A](https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge) · [Agent Card (A2A)](https://api.eurocompliancestudio.com/.well-known/agent-card.json) · [llms.txt](https://api.eurocompliancestudio.com/llms.txt) · [x402 Bazaar](https://api.eurocompliancestudio.com/.well-known/x402-bazaar.json) · [x402scan](https://www.x402scan.com/server/11eaa6b6-568c-4257-beec-f3c344c91e1f) · [Benchmarks](https://eurocompliancestudio.com/benchmarks?format=html) · [Chrome Extension v1.3.0](https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj) · [Shopify App](https://app.eurocompliancestudio.com/) · [n8n Node v2.3.0](https://www.npmjs.com/package/n8n-nodes-ultrathink-data) · [CLI & SDK v1.7.2](https://www.npmjs.com/package/ultrathink-decision-desk) · [security.txt](https://eurocompliancestudio.com/.well-known/security.txt)

[MIT license](LICENSE)

## Updating the US Tariff Reference

Use Node 22 and run `npm run check:hts` before a release. If the edition has changed, verify the date and SHA-256 against an independent USITC download, run `node scripts/build_hts.mjs --write <reviewed SHA-256>`, review the diff and run `npm test`. The Worker uses `US_TARIFF_SOURCE=published`.
