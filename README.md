# Ultrathink Agent Decision Desk & EuroCompliance Edge MCP (`v4.0.0`)

**50 Cloudflare Edge APIs · 41 Remote MCP Tools · 6 x402 v2 Micropayment Endpoints (Base & Solana USDC) · 5 Zero-Signup Free Sandbox Demos · 5 Agent Skills**

Give AI agents (Claude Desktop, Cursor, Windsurf, Cline, OpenAI Agents, LangChain, OpenClaw) live, citation-backed institutional intelligence at Cloudflare Edge speed — **with zero monthly subscription, zero upstream API-key juggling, and a 5-asset Free Sandbox that works immediately out of the box.**

> Live Edge Gateway: **`https://api.eurocompliancestudio.com`**  
> Live Streamable HTTP MCP: **`https://api.eurocompliancestudio.com/mcp`**  
> x402 Discovery: [`/.well-known/x402`](https://api.eurocompliancestudio.com/.well-known/x402) · [`/.well-known/x402-bazaar.json`](https://api.eurocompliancestudio.com/.well-known/x402-bazaar.json) · [x402scan Listing](https://www.x402scan.com/server/11eaa6b6-568c-4257-beec-f3c344c91e1f) · [Benchmarks](https://api.eurocompliancestudio.com/benchmarks)

[![Ultrathink Edge MCP connector](https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway) — Browse all 41 tools, check quality score, and test live online using [Glama MCP Inspector](https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway).

---

## 60-Second Quickstart (Zero Signup, Zero API Key)

### 1. Try Immediately in Your Terminal (`npx`)

```bash
# SEC XBRL fundamentals + Form 4 insider buys/sells (Free: NVDA, AAPL, MSFT, GOOGL, TSLA)
npx -y github:ijgc1020/ultrathink-decision-desk equity NVDA

# Live Polymarket CLOB depth + 5-tier slippage ($100-$10k) + Kalshi net arb (Free: bitcoin, eth, fed, ai)
npx -y github:ijgc1020/ultrathink-decision-desk prediction bitcoin

# Solana / Base rugpull & honeypot shield (Free: SOL, Solana USDC, Base USDC, Base WETH)
npx -y github:ijgc1020/ultrathink-decision-desk token So11111111111111111111111111111111111111112 solana

# EU/US company KYB, OpenSanctions, VIES VAT & GLEIF LEI (Free: Mistral, SAP, Spotify)
npx -y github:ijgc1020/ultrathink-decision-desk compliance Mistral FR

# Run live COLD vs WARM Cloudflare Edge latency benchmark
npx -y github:ijgc1020/ultrathink-decision-desk bench
```

### 2. Install Agent Skills (`skills.sh` — Claude Code, Cursor, Codex, Windsurf, OpenClaw)

```bash
npx skills add ijgc1020/ultrathink-api-gateway
```

Installs 5 production skills: `ultrathink-decision-desk`, `sec-insider-due-diligence`, `polymarket-clob-edge`, `solana-base-token-safety`, and `eu-company-compliance-dd`.

### 3. Connect All 41 Tools via MCP (Claude Desktop, Cursor, Windsurf, Cline)

**Native Streamable HTTP (Zero local process):**
```json
{
  "mcpServers": {
    "ultrathink-decision-desk": {
      "url": "https://api.eurocompliancestudio.com/mcp"
    }
  }
}
```

**Stdio Bridge (`npx` — works with every MCP client):**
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

---

## The 5 Agent Decision Desk Verticals

Every x402 endpoint runs on a **two-tier Cloudflare Edge cache (`L1` isolate LRU + `L2` `caches.default`)**, emits `Server-Timing` and `X-Ultrathink-Cache` headers, never caches errors or payment failures, and settles atomically in USDC on **Base Mainnet (`eip155:8453`)** or **Solana Mainnet (`solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`)** via the x402 v2 protocol (`PAYMENT-SIGNATURE` header).

| Vertical | Free Sandbox Endpoint (Zero Auth) | Paid Full-Universe x402 Endpoint | Price (USDC) | Institutional Fields Returned |
| :--- | :--- | :--- | :--- | :--- |
| **SEC Equity & XBRL DD** | [`/v1/demo/equity-dd?ticker=NVDA`](https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA) | `/v1/x402/equity-dd?ticker=<ANY>` | `$0.02` | SEC XBRL `fundamentals` (revenue, YoY %, net income, operating margin, cash, debt, shares), parsed Form 4 insider buys/sells + `insider_buy_sell_ratio`, 10-K/10-Q/8-K links |
| **SEC Form 4 Insiders** | Included in `/v1/demo/equity-dd` | `/v1/x402/insider-trades?ticker=<ANY>` | `$0.02` | Parsed Form 4 XML open-market buys (`P`) vs sales (`S`), C-suite titles, net USD flow, cluster signal, direct SEC Archives URLs |
| **Polymarket CLOB + Kalshi Arb** | [`/v1/demo/prediction-edge?q=bitcoin`](https://api.eurocompliancestudio.com/v1/demo/prediction-edge?q=bitcoin) | `/v1/x402/prediction-edge?q=<ANY>` | `$0.015` | Live CLOB L2 orderbook, 5-tier execution slippage (`$100`, `$500`, `$1k`, `$5k`, `$10k`), `top5_bid_depth_usd`, `orderbook_imbalance`, Kalshi `net_arb_edge_after_fees_bps` |
| **Solana & Base Rug Shield** | [`/v1/demo/token-verdict?address=So11...1112&chain=solana`](https://api.eurocompliancestudio.com/v1/demo/token-verdict?address=So11111111111111111111111111111111111111112&chain=solana) | `/v1/x402/token-verdict?address=<ANY>&chain=<CHAIN>` | `$0.02` | Composite 0–100 score, 4-pillar `risk_breakdown` (contract/liquidity/holder/tax), RugCheck + GoPlus + DexScreener, `liquidity_to_fdv_pct`, `buy_sell_ratio_24h` |
| **EU/US Company Compliance KYB** | [`/v1/demo/company-compliance-dd?company=Mistral&country=FR`](https://api.eurocompliancestudio.com/v1/demo/company-compliance-dd?company=Mistral&country=FR) | `/v1/x402/company-compliance-dd?company=<ANY>` | `$0.05` | Parallel OpenSanctions/OFAC/EU watchlist, EU VIES VAT, GLEIF LEI, OpenCorporates, live domain UCP & AI-bot audit |
| **Clean Web-to-Markdown** | [`/v1/demo/web-extract?url=https://eurocompliancestudio.com`](https://api.eurocompliancestudio.com/v1/demo/web-extract?url=https://eurocompliancestudio.com) | `/v1/x402/web-extract?url=<ANY>` | `$0.015` | Linear-time O(n) HTML-to-Markdown, `open_graph`, H1–H3 `headings` outline, `estimated_tokens`, SSRF-hardened |

---

## Runnable Starter Bots & Benchmarks

Run any script locally with **zero `npm install`** (Node 18+ or Python 3.9+):

```bash
# Scan NVDA, AAPL, MSFT, GOOGL, TSLA SEC XBRL + Form 4 insiders in parallel (FREE)
node examples/sec-insider-scanner.mjs

# Scan Polymarket CLOB depth, $1k slippage & Kalshi arb for bitcoin/eth/fed/ai (FREE)
node examples/polymarket-edge-scanner.mjs

# Run Solana/Base rug & honeypot shield (FREE on flagship tokens)
node examples/solana-rug-shield.mjs

# Reproducible COLD (MISS) vs WARM (L1/L2 HIT) live Cloudflare Edge benchmark
node bench/run_benchmark.mjs
```

Also included:
- [`examples/openai_agents_tools.py`](examples/openai_agents_tools.py) — Drop-in OpenAI Function Calling / Agents SDK tools
- [`examples/langchain_tools.py`](examples/langchain_tools.py) — Drop-in LangChain `@tool` wrappers
- [`examples/claude-desktop-config.json`](examples/claude-desktop-config.json) & [`examples/cursor-mcp.json`](examples/cursor-mcp.json)
- CLI / MCP Bridge / SDK repo: [`ijgc1020/ultrathink-decision-desk`](https://github.com/ijgc1020/ultrathink-decision-desk) (zero-dependency CLI + MCP stdio bridge + TypeScript SDK)
- n8n community node: [`n8n-nodes-ultrathink-data`](https://www.npmjs.com/package/n8n-nodes-ultrathink-data)

---

## Why Agents & Builders Switch to Ultrathink

| Capability | Typical Paid SaaS / Single-Purpose API | Ultrathink Agent Decision Desk `v4.0.0` |
| :--- | :--- | :--- |
| **Signup / Credit Card / Retainer** | Monthly plan (`$29`–`$500`/mo) + API key | **$0/mo** — Free 5-asset Sandbox + `$0.015`–`$0.05` USDC x402 pay-per-call |
| **Payment Rails** | Stripe card only or single-chain | **Base Mainnet + Solana Mainnet USDC** (x402 v2) + optional API key |
| **Data Depth per Call** | Raw single-source endpoint | **Fused multi-source verdict** (e.g. SEC XBRL + Form 4 + 10-K/8-K in 1 call) |
| **Edge Latency** | Centralized origin (500–2,000ms) | **Cloudflare Workers L1+L2 Edge Cache** (`Server-Timing` verified) |
| **Agent Native Discovery** | Manual docs only | **41 MCP tools**, `skills.sh` skills, `/.well-known/x402`, A2A Agent Card, `llms.txt` |

---

## EuroCompliance Studio & EU Regulatory Tools (36 Additional MCP Tools)

Use [EuroCompliance Studio](https://eurocompliancestudio.com) for interactive browser checks, or browse the full [50 API operations](https://api.eurocompliancestudio.com/openapi.json) and [41 MCP tools directory](https://eurocompliancestudio.com/mcp-tools-directory).

| Category | Live Tool URL | Language |
| :--- | :--- | :--- |
| **Google UCP & AI Search (GEO)** | [Google UCP (`/.well-known/ucp`) Validator & Generator](https://eurocompliancestudio.com/ucp-validator) · [Gemini Shopping Checker](https://eurocompliancestudio.com/ucp-checker) | EN |
| **AI Search Discovery** | [Free `/llms.txt` Validator & GEO Scanner](https://eurocompliancestudio.com/llms-txt-generator) · [AI Bot `robots.txt` Checker](https://eurocompliancestudio.com/ai-bot-robots-checker) | EN |
| **Germany E-Rechnung & DATEV** | [XRechnung 3.0.2 Viewer](https://eurocompliancestudio.com/xrechnung-viewer) · [ZUGFeRD 2.3 Validator](https://eurocompliancestudio.com/zugferd-validator) · [DATEV EXTF Converter](https://eurocompliancestudio.com/datev-extf-converter) · [SEPA GiroCode](https://eurocompliancestudio.com/epc-girocode-generator) | DE |
| **Germany BFSG / DSGVO** | [BFSG Barrierefreiheits-Check](https://eurocompliancestudio.com/bfsg-accessibility-check) · [DSGVO Google Fonts & Impressum](https://eurocompliancestudio.com/dsgvo-google-fonts-check) · [DMARC & SPF](https://eurocompliancestudio.com/dmarc-spf-check) | DE |
| **France Factur-X / RDUE** | [Validateur Factur-X EN 16931](https://eurocompliancestudio.com/factur-x-validateur) · [GeoJSON RDUE TRACES-NT](https://eurocompliancestudio.com/rdue-geojson-validateur) · [RappelConso GTIN](https://eurocompliancestudio.com/rappelconso-gtin-check) · [Audit RGPD/EAA](https://eurocompliancestudio.com/audit-rgpd-eaa) | FR |
| **EU EUDR & Pan-EU E-Invoicing** | [EUDR GeoJSON Validator & Auto-Repairer](https://eurocompliancestudio.com/eudr-geojson-validator) · [Peppol BIS 3.0](https://eurocompliancestudio.com/peppol-bis-validator) · [EN 16931 XML](https://eurocompliancestudio.com/en16931-xml-validator) · [Factura Electrónica](https://eurocompliancestudio.com/factura-electronica-en16931) | EN / ES |
| **Recalls, VAT & Tariffs** | [GPSR & CPSC Recall Checker](https://eurocompliancestudio.com/gpsr-recall-checker) · [EU VIES VAT & KYB](https://eurocompliancestudio.com/eu-vat-vies-checker) · [USITC HTS & UK HMRC Tariffs](https://eurocompliancestudio.com/us-hts-tariff-checker) | EN |

---

## Storefront UCP Checks in GitHub Actions & Embeddable Widget

```yaml
- uses: ijgc1020/ultrathink-api-gateway@main
  with:
    url: https://yourstore.com
    min_score: 70
    compare_with: amazon.com
```

```html
<script src="https://eurocompliancestudio.com/widget.js" data-theme="dark" async></script>
```

---

## Verify Locally

```bash
npm test
```

Runs the full adversarial regression suite (`test_release.mjs`, `test_signals.mjs`, `test_action.mjs`, `test_x402.mjs`, `test_worker.mjs`) covering SSRF guards, O(n) ReDoS limits, L1/L2 edge cache isolation, Free Sandbox allowlist enforcement, x402 v2 payment verification/settlement, EN 16931 XML, and Sentinel-2 EUDR checks.
