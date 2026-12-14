---
name: eu-company-compliance-dd
description: Run automated KYB, sanctions (OpenSanctions/OFAC/EU), EU VIES VAT validation, GLEIF LEI lookup, and AI-commerce UCP website compliance checks for any company via Ultrathink Decision Desk.
license: MIT
metadata:
  author: Ultrathink Labs
  version: "4.0.0"
  homepage: https://api.eurocompliancestudio.com/benchmarks
---

# EU & Global Company Compliance / KYB Due Diligence

Use this skill when onboarding B2B counterparties, vetting vendors, validating EU VAT IDs, checking sanctions exposure, or auditing whether a company's domain supports Google UCP and AI shopping agents.

## Endpoints

- **Free Sandbox (`mistral`, `sap`, `spotify`, `eurocompliancestudio`):**
  `GET https://api.eurocompliancestudio.com/v1/demo/company-compliance-dd?company=Mistral&country=FR`
- **Any Company Worldwide (`$0.05` USDC via x402 v2, 300s edge cache):**
  `GET https://api.eurocompliancestudio.com/v1/x402/company-compliance-dd?company=<NAME>&country=<ISO2>&vat=<OPTIONAL_EU_VAT>&domain=<OPTIONAL_DOMAIN>`
- **MCP Tool:** `company_compliance_dd` at `https://api.eurocompliancestudio.com/mcp`

## What Runs in Parallel at Cloudflare Edge
1. **Sanctions & PEP Screening** — OpenSanctions / OFAC / EU consolidated list fuzzy match + risk score.
2. **Corporate Registry & LEI** — GLEIF Legal Entity Identifier status, jurisdiction, and registration dates + OpenCorporates lookup.
3. **EU VIES VAT Verification** — Live European Commission VIES check when `vat` is supplied.
4. **Domain & AI-Commerce Audit** — Live HTTPS/UCP/llms.txt/robots.txt check when `domain` is supplied.

## Bonus EU Regulatory Tools on the Same MCP Server (41 Total)
Connect `https://api.eurocompliancestudio.com/mcp` to also access deterministic EN 16931 XRechnung / Factur-X e-invoice validation (`validate_einvoice_xml`), EUDR deforestation GeoJSON + Sentinel-2 satellite checks (`validate_eudr_geojson`, `check_eudr_forest_risk`), EU CBAM carbon tariff calculator (`validate_cbam_emissions`), and German EPR LUCID calculator (`calculate_epr_lucid_packaging`).
