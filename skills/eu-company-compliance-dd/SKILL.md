---
name: eu-company-compliance-dd
description: Look up company records, compare French SIRENs with BODACC notices, or check a VAT number with VIES. Use for vendor research and disambiguation.
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.11.0"
  homepage: https://api.eurocompliancestudio.com/benchmarks
---

# Company registry and insolvency checks

Start with the jurisdiction and the identifier supplied by the user. A company name may identify several unrelated entities. Keep each candidate separate.

## Try the free example

```bash
curl --fail-with-body --silent --show-error "https://api.eurocompliancestudio.com/v1/demo/company-compliance-dd?q=Mistral&country=FR"
```

For MCP, send this request to `https://api.eurocompliancestudio.com/mcp` with `Content-Type: application/json`.

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"company_compliance_dd","arguments":{"q":"Mistral","country":"FR"}}}
```

Check the HTTP status, JSON-RPC `error` and `result.isError`. On MCP success, parse `result.content[0].text` as JSON and read `data[0]`. The REST demo returns the record directly. If access requires payment, stop and report the requirement.

## Read the result

- Check `query`, `sources_checked`, `partial` and `kyb_matches` before summarizing `verdict`.
- For France, compare `bodacc_sirens_checked` with the exact nine-digit SIREN on each notice in `insolvency_notices`. Check `bodacc_status`. A notice for one candidate must never be attributed to another.
- `identity_verified` only covers an exact, active INSEE registration. `CLEAR` is limited to the checks shown. `REVIEW` requires manual confirmation. `HIGH_RISK` warrants checking the underlying record and date.
- If a site was requested, qualify any findings from `site_compliance` or `ucp_agentic_readiness` when coverage is partial. A failed lookup gives no evidence of absence.

Use `q` with `country` set to FR or NO for name searches, PL for a ten-digit NIP, CZ for an eight-digit ICO, BR for a fourteen-digit CNPJ, or GLOBAL for a GLEIF legal-name search. French name searches can fall back to GLEIF. Its LEI coverage is limited.

For a VAT check, supply `vat_country` and `vat_number` together. A validated number alone does not prove a company’s identity. Run a separate registry search for names and insolvency records. Treat 400 as an input or validation failure and 503 as missing required coverage. Never turn either into a clearance. This tool does not check watchlists or beneficial ownership.
