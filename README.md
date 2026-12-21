# Ultrathink API Gateway · 4.9.0

[![Checked by What Agents Buy](https://whatagentsbuy.com/badge/api.eurocompliancestudio.com.svg)](https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge) [![npm version](https://img.shields.io/npm/v/ultrathink-decision-desk.svg)](https://www.npmjs.com/package/ultrathink-decision-desk) [![Glama MCP server](https://glama.ai/mcp/servers/ijgc1020/ultrathink-decision-desk/badges/score.svg)](https://glama.ai/mcp/servers/ijgc1020/ultrathink-decision-desk) [![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-ijgc1020-ultrathink-api-gateway-bbe0a5d1/badge.svg)](https://www.tensorblock.co/mcp/servers/github-ijgc1020-ultrathink-api-gateway-bbe0a5d1) [![Add to Claude](https://img.shields.io/badge/Add_to-Claude-D97757?logo=claude&logoColor=white)](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Ultrathink%20Decision%20Desk&connectorUrl=https%3A%2F%2Fapi.eurocompliancestudio.com%2Fmcp)

Anonymous REST and MCP readers can share a verified public example for up to 180 seconds. News examples use `NVIDIA` or `commerce` in the US English edition over seven days. Podcast examples use `SaaS founders` or `SaaS`. Inspect `feed.fetched_at` for the gateway observation time. Podcast contacts are from public feeds. Check permission before contacting anyone. Custom searches, credentials, `Cache-Control: no-store` and incomplete results bypass reuse.

Inspect SEC filings, compare market depth, look up company records and review invoice drafts from a terminal or an MCP client. The gateway runs on Cloudflare Workers and also powers [EuroCompliance Studio](https://eurocompliancestudio.com).

[Service status](https://api.eurocompliancestudio.com/health) · [50 OpenAPI paths](https://api.eurocompliancestudio.com/openapi.json) · [41 MCP tools](https://api.eurocompliancestudio.com/.well-known/mcp.json) · [5 agent skills](skills) · [6 x402 routes](https://api.eurocompliancestudio.com/v1/x402/catalog)

## Inspect the product before connecting a wallet

[Preview SEC records and check an unsigned price](https://eurocompliancestudio.com/benchmarks). Preview requests inspect up to five recent filings. The insider trades quote covers up to ten. One filing can contain many rows. P and S can include private trades.

The preview includes a downloadable CSV with a link to the SEC filing for each row. Issuer symbols and reported symbols have separate columns. A blank price means unknown. An explicit zero stays zero. For an offline export, pass a saved, unmodified SEC response to [Decision Desk](https://github.com/ijgc1020/ultrathink-decision-desk) 1.5 or later.

```sh
ultrathink-decision-desk trades-csv < saved-result.json > transactions.csv
```

`filing_row` counts positions in one filing before filtering. `cluster_summary` covers all parsed transactions in the filing sample, including any excluded by your transaction filter. Aggregate amounts round once per side and can differ slightly from a sum of rounded rows. Review joint filings and amendments before attributing activity to a single person or counting unique trades. Partial exports label every returned row. A checksum cannot establish authorship or settlement.


Use the CLI with `--free` to stay in the sandbox, or use `quote` to see USDC terms without sending a payment signature. In the underlying API, repeat the exact selectors and filters when requesting a quote. The catalog includes examples. Never substitute the catalog example for your chosen issuer. Check the recipient, asset, amount and chain before authorizing. If settlement is unknown, confirm the previous transaction before trying again.


## Start with a free sample

No account, API key or payment is needed for the five demo routes. Request one issuer and check the reporting period before using its figures.

```bash
curl --fail-with-body --silent --show-error "https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA"
```

The response is a single JSON object. Compare `fundamentals.period_end` with `fundamentals.latest_annual_report_date`. If `xbrl_data_stale` is true, the latest available company facts lag the filing. Check `risk_flags`, `sources_checked` and the individual `filing_url` links. A missing value should stay unknown.

| Open a demo | Scope | What to inspect |
| --- | --- | --- |
| [SEC filings](https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA) | NVDA, AAPL, MSFT, GOOGL, TSLA | Annual facts and a sample of 1–8 recent Form 4 filings, default 5 |
| [Prediction market](https://api.eurocompliancestudio.com/v1/demo/prediction-edge?query=bitcoin) | bitcoin, btc, ethereum, eth, fed, ai | A matching market, both order books and size-dependent average prices |
| [Token observations](https://api.eurocompliancestudio.com/v1/demo/token-verdict?address=So11111111111111111111111111111111111111112&chain=solana) | Wrapped SOL, Solana USDC, Base USDC, Base WETH | Chain, contract, provider coverage, risk flags and liquidity |
| [Company records](https://api.eurocompliancestudio.com/v1/demo/company-compliance-dd?q=Mistral&country=FR) | Try Mistral in France | Registry candidates and the SIRENs checked against BODACC |
| [Web extraction](https://api.eurocompliancestudio.com/v1/demo/web-extract?url=https%3A%2F%2Feurocompliancestudio.com%2F&max_chars=6000) | eurocompliancestudio.com, example.com | Markdown, page metadata and injection indicators. `max_chars` accepts 500–12,000 in the demo |

These calls use changing public sources. A topic can return a different contract on a later run. An HTTP 402 on a demo means the request falls outside the sample. Stop there unless you have arranged separate access.

## Read the dated commerce benchmark

The [public benchmark](https://eurocompliancestudio.com/ucp-leaderboard) and [JSON snapshot](https://api.eurocompliancestudio.com/v1/ucp-leaderboard) cover a curated sample of 100 brands, including our own EuroCompliance Studio. Use the observation date in `data[0].measured_at_utc`. The sample is not a market share survey.

- In self-hosted n8n, choose **Ultrathink Public Data** and run **Get the UCP Benchmark**. Use `data[0].rows`. The top-level `count` counts snapshots. [Get the node](https://www.npmjs.com/package/n8n-nodes-ultrathink-data).
- **Migration from 4.4**. For ranking, keep rows with `partial === false` and a numeric `score`. An unavailable check has a null signal and appears in `unavailable`. A null score stays out of the mean and ranking. The envelope and snapshot flag incomplete coverage.
- Each signal percentage reports detections across the full sample. `coverage` gives the number measured for each signal. A negative observation means the check did not detect it. It cannot prove a service is absent.
- The [Hub](https://github.com/ijgc1020/ultrathink-labs-hub/blob/main/data/ucp_geo_benchmark_top100.json) produces weekly observations. After six days, eligible requests check the public snapshot at most hourly per running Worker instance following a successful read. A failed read keeps the dated local copy. Dates, roster, signal values, scores and totals are validated before changing the view. No caller inputs or credentials are sent.
- In **Review SEC Form 4 Code P Purchases**, set the n8n limit from 1 to 40. Version 2.2.1 caps larger values from older workflows at 40.

## Check recent SEC purchases

[Scan five distinct filings](https://api.eurocompliancestudio.com/v1/sec-form4-buys?filings=5&min_usd=0) or call `sec_form4_cash_buys` with `{"limit":5,"minUsd":0}`. Choose 1–40 filings. The defaults are 20 filings and $10,000 per filing.

- `scan.filings_checked` counts distinct Form 4 and 4/A accessions in the latest 100 SEC feed entries. Each owner can have a separate index entry. A short window has `partial: true`. An unreadable source returns HTTP 503 or an MCP tool error.
- Check `scan.with_purchases` and `scan.below_threshold` before interpreting an empty list. Code P includes open market and private purchases. Amendments can repeat earlier transactions. This sample excludes derivatives.
- Inspect `securities` for quantities and prices when a filing covers several security classes. Read `filing_url` before relying on the totals. MCP displays up to 25 results and reports `available_count` when truncated. REST returns all matches in the window.
- Anonymous callers can reuse a complete, nonempty observation for up to 180 seconds. Changing the minimum filters that observation. Use `Cache-Control: no-store` for a fresh scan.

## Find a dataset on Apify

[Search 29 Actors](https://eurocompliancestudio.com/actors) or read [the catalog as JSON](https://api.eurocompliancestudio.com/actors.json). Search runs in your browser. Each entry links to a Store listing and the current OpenAPI schema. Reading the catalog starts no runs.

For MCP, use `resources/list` and then `resources/read` with the exact URI returned by the server. For example, send this request to `https://api.eurocompliancestudio.com/mcp`.

```json
{"jsonrpc":"2.0","id":1,"method":"resources/read","params":{"uri":"https://api.eurocompliancestudio.com/actors.json"}}
```

Parse `result.contents[0].text` as JSON. Each Actor includes `required` and `inputs` field names, a build number and dated rates in USD. Check `as_of` before relying on the snapshot. Rates marked `FREE` describe the Apify plan and can incur charges. The `start_usd` field gives a per-event rate where present. A run may incur multiple start events. Review the current price, schema and spending cap before authorizing any run. Connecting the optional `mcp_server` is a separate [Apify integration](https://docs.apify.com/mcp).

The [SEC Actor](https://eurocompliancestudio.com/actors#sec-edgar-insider-clusters) requires a real organization and contact email. It reports qualifying non-derivative Code P transactions, which can include private purchases. For a free issuer preview without an Apify account, [inspect a sample](https://eurocompliancestudio.com/benchmarks).

## Connect an MCP client

Use `https://api.eurocompliancestudio.com/mcp` for Streamable HTTP. For a client that uses `mcpServers`, merge the [HTTP configuration](examples/cursor-mcp.json) into its settings.

```json
{
  "mcpServers": {
    "ultrathink-decision-desk": {
      "url": "https://api.eurocompliancestudio.com/mcp"
    }
  }
}
```

For stdio clients, use the [Claude Desktop bridge configuration](examples/claude-desktop-config.json). It launches the separate [Decision Desk CLI and SDK](https://www.npmjs.com/package/ultrathink-decision-desk) ([source](https://github.com/ijgc1020/ultrathink-decision-desk)) with `mcp --free`. Install Node.js with npm first. The gateway package itself is private. The CLI commands below run the published companion package from npm.

```bash
npx -y ultrathink-decision-desk quote insider-trades NVDA --json
npx -y ultrathink-decision-desk equity NVDA --free --json
npx -y ultrathink-decision-desk prediction bitcoin --free
npx -y ultrathink-decision-desk compliance Mistral FR --free
```

To inspect the server directly, send a JSON-RPC request to the MCP URL.

```bash
curl --fail-with-body --silent --show-error "https://api.eurocompliancestudio.com/mcp" \
  -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"equity_dd_verdict","arguments":{"ticker":"NVDA"}}}'
```

Check HTTP status, JSON-RPC `error` and `result.isError`. On success, parse `result.content[0].text` as JSON. This example returns its record in `data[0]`. List tools with `tools/list`. Result sets include at most 25 rows. `count` tracks returned rows. When `truncated` is true, `available_count` reports the larger total. Check `partial` and `coverage` where supplied. An access error can point to a separate REST route. The MCP tool does not make a payment.

### Add skills or a workflow

```bash
npx -y skills add ijgc1020/ultrathink-api-gateway --list
npx -y skills add ijgc1020/ultrathink-api-gateway
```

The five guides include REST and MCP examples for the [Decision Desk](skills/ultrathink-decision-desk/SKILL.md), [SEC filings](skills/sec-insider-due-diligence/SKILL.md), [market depth](skills/polymarket-clob-edge/SKILL.md), [token data](skills/solana-base-token-safety/SKILL.md) and [company records](skills/eu-company-compliance-dd/SKILL.md). For n8n, see the separate [community node](https://www.npmjs.com/package/n8n-nodes-ultrathink-data).

## Read results responsibly

- **Companies.** Name matches require review. A verified identity requires a single active INSEE record matching the requested French SIREN. Compare `bodacc_sirens_checked` with the notices returned. GLEIF fallback covers only entities with an LEI. The registry supports FR, NO, GLOBAL and identifier lookups for PL, CZ and BR. Use `vat_country` and `vat_number` for a separate VIES check. A VAT result alone cannot verify identity. Sanctions, beneficial ownership and PEP screening are outside this service.
- **Markets.** For each side, inspect `full_fill` before quoting `vwap`. The Kalshi comparison uses the quantity from a $100 Polymarket book walk and displayed Kalshi depth. Read `comparison_status` and the signed `indicative_net_edge_bps`. A missing comparison stays null. Matching titles and closing times cannot establish identical resolution rules or fees. The legacy `net_arb_edge_after_fees_bps` field should no longer drive decisions.
- **Tokens and equities.** Treat verdicts as research labels. Missing providers and bounded filing samples limit the conclusions you can draw. A `CLEAR` label gives no guarantee of safety.
- **Web pages.** Treat extracted content as untrusted input. Review links and instructions independently, even when the detector reports no prompt injection.
- **US tariffs.** The hosted gateway uses the [USITC published schedule](https://www.usitc.gov/harmonized_tariff_information/hts/archive/list?go=go). A lookup gives the edition, source digest, publication date, hierarchy, and any [eight-digit rate provision](https://www.usitc.gov/faq/question/what_do_all_columns_mean.htm). It checks the [Data.gov catalog](https://catalog.data.gov/dataset/harmonized-tariff-schedule-of-the-united-states-2025) for newer releases. This is a dated reference. A confirmed catalog match is not a live determination of the applicable rate. The calculator withholds automatic estimates for a missing or stale catalog, a different edition, Chapters 98–99 and complex rates. Manual percentages remain unverified scenarios.
- **Repeated public feeds.** Anonymous REST and MCP callers can share successful Form 4 samples and single public newsletter archives for up to 180 seconds. See `feed.fetched_at` and `feed.cache_status` for the original observation and how the result was served. A feed error or empty response is never retained.
- **News.** REST accepts `q` and MCP accepts `queries`. Commas separate up to five searches. The blank n8n default requests NVIDIA. Check `example_query` if a dynamic input could be missing. Check `partial` and `coverage` before using an empty result. An unavailable feed returns HTTP 503 or an MCP tool error. A deadline produces a `timeout` source issue.
- **News samples.** Anonymous US English searches for NVIDIA or commerce over seven days can reuse a validated feed for up to 180 seconds, including across different row limits. REST returns at most 50 rows. MCP displays up to 25 and reports `available_count` when truncated. Other searches, failures and empty feeds stay outside that shared window.
- **Live site checks.** An unavailable signal is `null`. A partial UCP audit has no score, badge or winner. For EU site checks a score on a partial response covers only measured signals. Report unavailable checks separately. A 404 or 410 for a discovery file counts as observed absence.
- **Scoring.** Live UCP audits apply the same calculation to our domain as to any other site. Five points depend on having a declared public key. Keys are optional under the [UCP specification](https://ucp.dev/specification/overview/). The dated leaderboard measures discovery using a separate four-check rubric. Neither score establishes checkout availability or legal compliance.
- **WooCommerce.** The [generator](https://eurocompliancestudio.com/woocommerce-ucp-generator) previews two catalog options. The [WordPress plugin ZIP](https://eurocompliancestudio.com/downloads/ultrathink-google-ucp-geo.zip) provides up to 50 product links in llms.txt and /ultrathink/v1/products, respects WooCommerce visibility and pauses during Coming Soon. Use HTTPS and pretty permalinks. Review responses while signed out. The separate manual template advertises the existing [Store API](https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/products/), which may include hidden or password-protected names. Neither option provides checkout or payment.
- **Profiles.** Use the generated merchant profile as a starting point. Only advertise services, capabilities and payment handlers that your site implements. The gateway checks selected fields and links locally. It does not fetch third-party schemas, verify key ownership or execute purchases.
- **Tariffs and recalls.** Unavailable feeds cannot support a zero-duty estimate or an all-clear. If the gateway cannot reach an official tariff feed, check [USITC](https://hts.usitc.gov/) or the [UK Trade Tariff](https://www.trade-tariff.service.gov.uk/) directly.

### Duty calculator migration

Use `origin` for the country of origin. If omitted, the calculator marks `origin_defaulted` and uses CN. US automatic estimates require an eligible Column 1 general rate. For [Column 2 origins](https://www.usitc.gov/harmonized_tariff_information/frequently_asked_questions) the calculator withholds the estimate. Check `estimate_status` and `hts_validation.warnings` before using a subtotal. The UK lookup supplies codes. A UK estimate requires a manually supplied percentage. A manual scenario does not validate a classification, rate or trade permission.

Supply positive `value_usd` (MCP `valueUsd`) and an exact 10-digit commodity code. A verified simple rate produces `breakdown_usd.base_duty_usd` and `subtotal_usd`. To model a rate you checked yourself, enter `base_rate_pct` (`baseRatePct` in MCP). The response identifies this as `user_supplied` and skips the tariff lookup. The US scenario uses goods value and the UK scenario adds the supplied freight. Confirm the applicable valuation separately.

Check `partial` and `estimate_available`. A base-duty estimate omits additional tariffs, processing fees and taxes. Fields for total landed cost and unverified charges now remain null. Review workflows that previously consumed these fields, including n8n.

## Public MCP sample cache

The five free decision tools share identical computations for up to 15 seconds for market quotes, 180 seconds for token checks, 120 seconds for web extraction, 180 seconds for equity and 300 seconds for company checks. Inspect `cache_status` on the MCP tool payload. Each call receives its own JSON-RPC envelope. Pro calls, document data and VAT numbers are excluded from this sample cache.

## Review invoices with 4.9.0

Run the [local round trip](examples/invoice-review.mjs) from the repository root. It generates one fictional draft, sends the XML to the local review handler and checks the gross amount. Both requests stay in process.

```bash
node examples/invoice-review.mjs
```

| Request | Input and limits | Result |
| --- | --- | --- |
| `POST /v1/einvoice-generate` | JSON draft, 1–100 items, `xrechnung` or `factur-x` | Read `data[0].xml`, `line_count`, `draft_checks_passed` and `validation_warnings` |
| `POST /v1/compliance-validate?mode=einvoice` | Raw XML | Inspect `data[0].valid` and `errors`, even on HTTP 200 |
| `POST /v1/compliance-batch` | Pro access, JSON with `mode` and 1–25 `items` | For invoices, compare `valid_count` and `exported_count` with `count` and review every row |

The body limit is 1 MiB per request, including a full batch. These checks cover selected structure and arithmetic. The generator leaves `self_validated_en16931` at `null`. Use the applicable full standards validator before filing or submission.

**CSV migration.** Read `invoice_review_csv` for one invoice and `combined_invoice_review_csv` for batch exports. The former `datev_extf_csv` and `combined_datev_extf_csv` fields are empty strings. The CSV is a review sheet. Keep it out of automatic DATEV posting workflows.

## Access beyond the demos

The six GET routes below support x402 v2 with USDC on Base or Solana. An eligible Pro API key is another access path. Confirm terms against the [current catalog](https://api.eurocompliancestudio.com/.well-known/x402) and the challenge for the exact request.

| Route | Main input | USDC per call |
| --- | --- | ---: |
| `/v1/x402/equity-dd` | `ticker` or CIK in `ticker` | 0.020 |
| `/v1/x402/insider-trades` | `ticker`, optional `limit` from 1 to 10 filings | 0.020 |
| `/v1/x402/prediction-edge` | `q`, `slug` or `market_id` | 0.015 |
| `/v1/x402/token-verdict` | `chain` and `address` | 0.020 |
| `/v1/x402/company-compliance-dd` | `q` and `country`, or a VAT pair | 0.050 |
| `/v1/x402/web-extract` | `url`, optional `max_chars` from 500 to 50,000 | 0.015 |

**Moving an SEC workflow?** Both paid SEC routes require ticker for execution. An unsigned request without parameters still returns a quote. Optional fields are limit, transaction_type and form_type. Single-letter transaction codes match exactly. The limit is a filing count, default 5. Equity accepts 1 to 8 filings and insider trades accepts 1 to 10. A filing can contain zero or many transactions. The transaction filter applies to the trade list. Cluster totals use the full filing sample. Omit unused parameters. Unsupported filters (including name, filing dates and cursor), blank values, duplicate keys and invalid limits or forms return HTTP 400 before verification. Clients that need pagination or date ranges should keep their existing data source.

- **402** can indicate a missing or rejected payment. Inspect the response and `PAYMENT-REQUIRED` header. A challenge alone is no proof of payment. Never log a `PAYMENT-SIGNATURE` or API key.
- **400, 413 and 503** indicate invalid input, an oversized request or unavailable coverage. Read the specific error. A `VERIFICATION_UNAVAILABLE` response indicates settlement was skipped.
- **502 with `SETTLEMENT_UNKNOWN`** means the gateway could not confirm the transaction. Both `charged` and `settled` are null. Reconcile with the payment provider before retrying. Apply the same caution if a signed request times out.
- **200** returns a result. For an x402 settlement, retain the `PAYMENT-RESPONSE` receipt. Cache hits can still require payment.

On eligible responses, `X-Ultrathink-Cache` records observed cache behavior and `Server-Timing` reports server work. Network time varies. A cache hit says nothing about the age of an underlying filing or the next available quote.

## Run the examples and tests

Use Node.js 22 or newer from the root of this checkout. The Node examples call only the public demos or local invoice handlers. They do not send credentials from your shell.

```bash
node examples/sec-insider-scanner.mjs NVDA
node examples/polymarket-edge-scanner.mjs bitcoin
node examples/solana-rug-shield.mjs
node examples/invoice-review.mjs
```

The Python examples use the same free samples. [OpenAI tool definitions](examples/openai_agents_tools.py) include Chat Completions schemas and a function lookup table. The [LangChain wrappers](examples/langchain_tools.py) require `langchain-core`. Neither example calls a model.

```bash
python -m examples.openai_agents_tools
python -m pip install "langchain-core>=1,<2"
python -m examples.langchain_tools
```

```bash
# Offline contract and decision tests
node --test test_decisions.mjs test_skill_contracts.mjs test_document_integrity.mjs

# Default suite includes live smoke checks. The live token provider is opt-in.
npm test

# Only after checking provider limits, include the live token audit
RUN_LIVE_TOKEN=1 npm test

# Separate public endpoint timing sample
node bench/run_benchmark.mjs
```

## Storefront audits

For a public site, add this step to a GitHub Actions job with Node.js 20 or newer. Replace the sample URL with your origin and pin the action to a reviewed commit in production. Incomplete audits fail even when the score threshold is zero.

```yaml
- uses: ijgc1020/ultrathink-api-gateway@main
  with:
    url: https://eurocompliancestudio.com
    min_score: 0
```

Explore the [UCP checker](https://eurocompliancestudio.com/ucp-validator), [crawler rules](https://eurocompliancestudio.com/ai-bot-robots-checker), [invoice review](https://eurocompliancestudio.com/en16931-xml-validator), [EUDR geometry checks](https://eurocompliancestudio.com/eudr-geojson-validator) and [recall search](https://eurocompliancestudio.com/gpsr-recall-checker) in the browser.

## Discovery

[MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.ijgc1020%2Fultrathink-api-gateway/versions/latest) · [MCP Server Card (SEP-1649)](https://api.eurocompliancestudio.com/.well-known/mcp/server-card.json) · [Glama MCP connector](https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway) · [WhatAgentsBuy Grade A](https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge) · [Agent card](https://api.eurocompliancestudio.com/.well-known/agent-card.json) · [llms.txt](https://api.eurocompliancestudio.com/llms.txt) · [x402 Bazaar](https://api.eurocompliancestudio.com/.well-known/x402-bazaar.json) · [x402scan](https://www.x402scan.com/server/11eaa6b6-568c-4257-beec-f3c344c91e1f) · [Benchmarks](https://api.eurocompliancestudio.com/benchmarks) · [Chrome Extension v1.3.0](https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj) · [Shopify App](https://app.eurocompliancestudio.com/) · [n8n Community Node](https://www.npmjs.com/package/n8n-nodes-ultrathink-data)

[MIT license](LICENSE)

## Updating the US tariff reference

Use Node 22 and run `npm run check:hts` before a release. The command compares a newly downloaded official file with the bundled index. If the edition has changed, verify the date and SHA-256 against an independent USITC download. Run `node scripts/build_hts.mjs --write <reviewed SHA-256>`, review the diff, run `npm test` and publish the reviewed revision. Keep the previous edition for rollback. Check the Data.gov dataset identifier and the tests at each year boundary. The Worker uses `US_TARIFF_SOURCE=published`. Without that setting the upstream USITC search adapter remains available for local integration tests.

## Reading coverage and errors

- For token reports, inspect `source_status` for GoPlus, DexScreener and RugCheck. An empty record is different from an inaccessible provider. A partial result cannot earn a CLEAR label. When required data is missing the signed route returns 503 with `settled:false`. A 502 with `SETTLEMENT_UNKNOWN` requires reconciliation before another attempt.
- News and newsletter batches preserve results from working sources. Review `partial`, `coverage` and `source_issues`. Inputs are numbered from zero. A Retry-After value is in seconds. On MCP errors, read `result.isError`, the human-readable content and any `result.structuredContent`. Respect access restrictions and provider rate limits.
- The direct registry route treats `vat_country` and `vat_number` as VAT selectors. MCP accepts `vatCountry` and `vatNumber`. Both routes recognize either spelling and reject conflicting or repeated selectors. VAT validation checks the supplied number only. It cannot prove a company name matches.
