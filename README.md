# EuroCompliance Studio & Ultrathink Global Edge MCP (`v2.3`)

[![Google UCP Ready](https://eurocompliancestudio.com/badge/ucp?domain=eurocompliancestudio.com&score=100)](https://eurocompliancestudio.com/ucp-validator?url=https://eurocompliancestudio.com)
[![AI-Search GEO](https://eurocompliancestudio.com/badge/geo?domain=eurocompliancestudio.com&score=100)](https://eurocompliancestudio.com/llms-txt-generator)
[![EU Compliance](https://eurocompliancestudio.com/badge/compliance?domain=eurocompliancestudio.com&score=100)](https://eurocompliancestudio.com/bfsg-accessibility-check)

**Zero-storage, stateless European statutory compliance studio, first-mover Google Universal Commerce Protocol (`/.well-known/ucp`) validator, AI-Search GEO auditor, and 23 live pure-HTTP Edge APIs + Remote MCP tools (`POST https://api.eurocompliancestudio.com/mcp`) running on Cloudflare Workers.**

- **Web Studio (EN · DE · FR · ES):** https://eurocompliancestudio.com
- **API & Remote MCP Endpoint:** https://api.eurocompliancestudio.com (`POST /mcp`, Google Connected Apps Platform ready with `instructions`, `readOnlyHint` annotations & typed JSON schemas)
- **Machine-Readable Discovery:** [OpenAPI 3.1](https://eurocompliancestudio.com/openapi.json) · [`/.well-known/ucp`](https://eurocompliancestudio.com/.well-known/ucp) · [`/.well-known/mcp.json`](https://eurocompliancestudio.com/.well-known/mcp.json) · [`/llms.txt`](https://eurocompliancestudio.com/llms.txt) · [`/llms-full.txt`](https://eurocompliancestudio.com/llms-full.txt)
- **Ecosystem Distribution:** [Shopify App (`Ultrathink GEO & Recall Shield`)](https://app.eurocompliancestudio.com/app) · [RapidAPI Hub (21 Endpoints)](https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api) · [Apify Store (27 Actors)](https://apify.com/ultrathink-labs) · [Pro License (Polar.sh)](https://buy.polar.sh/polar_cl_ytJMazKsPNhlQhYWz2clvM6f2QXoHEME4RItd1BKRAN)

---

## 24 Free Live Interactive Compliance & AI-Commerce Tools (Zero Upload / Zero Server Storage)

| Category | Live Tool URL | Language |
| :--- | :--- | :--- |
| **Google UCP & AI Search (GEO)** | [Google UCP (`/.well-known/ucp`) Validator & Generator](https://eurocompliancestudio.com/ucp-validator) | EN |
| **Google UCP & Gemini Shopping** | [Gemini Shopping & UCP Readiness Checker](https://eurocompliancestudio.com/ucp-checker) | EN |
| **AI Search Discovery** | [Free `/llms.txt` Validator & GEO Scanner](https://eurocompliancestudio.com/llms-txt-generator) | EN |
| **AI Crawler Access** | [AI Bot `robots.txt` Checker (GPTBot, ClaudeBot, PerplexityBot, Google-Extended)](https://eurocompliancestudio.com/ai-bot-robots-checker) | EN |
| **Germany E-Rechnung (Jan 2027)** | [XRechnung 3.0.2 Viewer & EN 16931 Prüfer](https://eurocompliancestudio.com/xrechnung-viewer) | DE |
| **Germany ZUGFeRD 2.3** | [ZUGFeRD 2.3 / EN 16931 Validator](https://eurocompliancestudio.com/zugferd-validator) | DE |
| **Germany DATEV Buchungsstapel** | [XRechnung / ZUGFeRD zu DATEV EXTF CSV Konverter](https://eurocompliancestudio.com/datev-extf-converter) | DE |
| **SEPA Payments** | [EPC069-12 SEPA GiroCode Generator](https://eurocompliancestudio.com/epc-girocode-generator) | DE |
| **Germany BFSG / EAA** | [BFSG Barrierefreiheits- & WCAG 2.1 Website-Check](https://eurocompliancestudio.com/bfsg-accessibility-check) | DE |
| **Germany DSGVO** | [DSGVO Google Fonts & § 5 DDG Impressum Prüfer](https://eurocompliancestudio.com/dsgvo-google-fonts-check) | DE |
| **Email Auth** | [DMARC & SPF DNS Checker](https://eurocompliancestudio.com/dmarc-spf-check) | DE |
| **France Factur-X (Sept 2026)** | [Validateur & Lecteur Factur-X EN 16931 Gratuit](https://eurocompliancestudio.com/factur-x-validateur) | FR |
| **France RDUE / EUDR** | [Validateur & Réparateur GeoJSON RDUE TRACES-NT](https://eurocompliancestudio.com/rdue-geojson-validateur) | FR |
| **France RappelConso** | [Vérificateur Rappels Produits RappelConso GTIN/EAN](https://eurocompliancestudio.com/rappelconso-gtin-check) | FR |
| **France RGPD / EAA** | [Audit Site Web RGPD, EAA & `/llms.txt`](https://eurocompliancestudio.com/audit-rgpd-eaa) | FR |
| **EU EUDR (Dec 30, 2026)** | [EUDR TRACES-NT GeoJSON Validator & 1-Click Auto-Repairer](https://eurocompliancestudio.com/eudr-geojson-validator) | EN |
| **LATAM / Spain EUDR** | [Validador y Reparador GeoJSON EUDR TRACES-NT Gratis](https://eurocompliancestudio.com/eudr-geojson-validador) | ES |
| **Pan-EU E-Invoicing** | [Peppol BIS Billing 3.0 Validator](https://eurocompliancestudio.com/peppol-bis-validator) · [EN 16931 XML Validator](https://eurocompliancestudio.com/en16931-xml-validator) · [Factura Electrónica EN 16931](https://eurocompliancestudio.com/factura-electronica-en16931) | EN / ES |
| **EU GPSR & US CPSC Recalls** | [EU GPSR & US CPSC Product Recall GTIN Checker](https://eurocompliancestudio.com/gpsr-recall-checker) | EN |
| **KYB, VAT & Customs Tariffs** | [Live EU VIES VAT & Pan-EU KYB Checker](https://eurocompliancestudio.com/eu-vat-vies-checker) · [10-Digit USITC HTS & UK HMRC Tariff Checker](https://eurocompliancestudio.com/us-hts-tariff-checker) | EN |
| **MCP Agents** | [23 Live Remote MCP Tools Directory](https://eurocompliancestudio.com/mcp-tools-directory) | EN |

---

## Connect Any MCP Client (Claude, Cursor, Antigravity, Google Connected Apps)

```json
{
  "mcpServers": {
    "ultrathink-eurocompliance": {
      "url": "https://api.eurocompliancestudio.com/mcp"
    }
  }
}
```

## Verify Locally

```bash
node test_worker.mjs
```
