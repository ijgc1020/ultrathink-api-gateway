# EuroCompliance Studio and Ultrathink Edge MCP

Use [the Studio](https://eurocompliancestudio.com) for an individual check. Start with the built-in example before sending a document. For integrations, see the [38 API operations](https://api.eurocompliancestudio.com/openapi.json), [36 MCP tools](https://eurocompliancestudio.com/mcp-tools-directory) and [sample workflows](https://github.com/ijgc1020/ultrathink-labs-hub).

## Changes in 3.2.0

- The invoice preview separates gross, prepayments, rounding and balance. Selected field and arithmetic checks follow [Peppol BR-CO-15](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-15/) and [BR-CO-16](https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-16/). Use formal schema and business-rule validation before submission. DATEV drafts use example accounts 4400 and 70000. Verify those mappings before posting.
- Plot exports retain interior boundaries, subtract excluded areas and block unresolved geometry. For parcels with holes use GeoJSON. The point threshold follows [Article 2(28)](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023R1115). Area calculations are estimates.
- GTIN lookups use the French RappelConso feed. API coverage reports unavailable sources. Review each official notice. A missing record cannot establish safety.
- The public catalog API exposes `price_min`, `price_max` and `currency`. Missing evidence returns null, including unknown stock. USD fields require explicit USD evidence.
- Send a direct gateway key for batch requests. Up to 25 files fit in a single 1 MB request. Review each item. Invoice rows failing checks are omitted from the combined draft, and any unresolved plot blocks the merged export.

## Studio tools and reference pages


| Category | Live Tool URL | Language |
| :--- | :--- | :--- |
| **Google UCP & AI Search (GEO)** | [Google UCP (`/.well-known/ucp`) Validator & Generator](https://eurocompliancestudio.com/ucp-validator) | EN |
| **Google UCP & Gemini Shopping** | [Gemini Shopping & UCP Readiness Checker](https://eurocompliancestudio.com/ucp-checker) | EN |
| **AI Search Discovery** | [Free `/llms.txt` Validator & GEO Scanner](https://eurocompliancestudio.com/llms-txt-generator) | EN |
| **AI Crawler Access** | [AI Bot `robots.txt` Checker (GPTBot, ClaudeBot, PerplexityBot, Google-Extended)](https://eurocompliancestudio.com/ai-bot-robots-checker) | EN |
| **Germany E-Rechnung** | [XRechnung 3.0.2 Viewer & EN 16931 Prüfer](https://eurocompliancestudio.com/xrechnung-viewer) | DE |
| **Germany ZUGFeRD 2.3** | [ZUGFeRD 2.3 / EN 16931 Validator](https://eurocompliancestudio.com/zugferd-validator) | DE |
| **Germany DATEV Buchungsstapel** | [XRechnung / ZUGFeRD zu DATEV EXTF CSV Konverter](https://eurocompliancestudio.com/datev-extf-converter) | DE |
| **SEPA Payments** | [EPC069-12 SEPA GiroCode Generator](https://eurocompliancestudio.com/epc-girocode-generator) | DE |
| **Germany BFSG / EAA** | [BFSG Barrierefreiheits- & WCAG 2.1 Website-Check](https://eurocompliancestudio.com/bfsg-accessibility-check) | DE |
| **Germany DSGVO** | [DSGVO Google Fonts & § 5 DDG Impressum Prüfer](https://eurocompliancestudio.com/dsgvo-google-fonts-check) | DE |
| **Email Auth** | [DMARC & SPF DNS Checker](https://eurocompliancestudio.com/dmarc-spf-check) | DE |
| **France Factur-X** | [Validateur & Lecteur Factur-X EN 16931 Gratuit](https://eurocompliancestudio.com/factur-x-validateur) | FR |
| **France RDUE / EUDR** | [Validateur & Réparateur GeoJSON RDUE TRACES-NT](https://eurocompliancestudio.com/rdue-geojson-validateur) | FR |
| **France RappelConso** | [Vérificateur Rappels Produits RappelConso GTIN/EAN](https://eurocompliancestudio.com/rappelconso-gtin-check) | FR |
| **France RGPD / EAA** | [Audit Site Web RGPD, EAA & `/llms.txt`](https://eurocompliancestudio.com/audit-rgpd-eaa) | FR |
| **EU EUDR** | [EUDR TRACES-NT GeoJSON Validator & 1-Click Auto-Repairer](https://eurocompliancestudio.com/eudr-geojson-validator) | EN |
| **LATAM / Spain EUDR** | [Validador y Reparador GeoJSON EUDR TRACES-NT Gratis](https://eurocompliancestudio.com/eudr-geojson-validador) | ES |
| **Pan-EU E-Invoicing** | [Peppol BIS Billing 3.0 Validator](https://eurocompliancestudio.com/peppol-bis-validator) · [EN 16931 XML Validator](https://eurocompliancestudio.com/en16931-xml-validator) · [Factura Electrónica EN 16931](https://eurocompliancestudio.com/factura-electronica-en16931) | EN / ES |
| **EU GPSR & US CPSC Recalls** | [Product recall search and French GTIN lookup](https://eurocompliancestudio.com/gpsr-recall-checker) | EN |
| **KYB, VAT & Customs Tariffs** | [Live EU VIES VAT & Pan-EU KYB Checker](https://eurocompliancestudio.com/eu-vat-vies-checker) · [10-Digit USITC HTS & UK HMRC Tariff Checker](https://eurocompliancestudio.com/us-hts-tariff-checker) | EN |
| **MCP Agents** | [36 Live Remote MCP Tools Directory](https://eurocompliancestudio.com/mcp-tools-directory) | EN |

---

## Storefront checks in GitHub Actions

Use a runner with Bash and Node.js 20 or newer. Supply a public HTTPS origin and an integer score threshold from 0 through 100. A threshold of 0 disables only the minimum score rule. Incomplete checks and invalid responses still fail the step.

```yaml
- uses: ijgc1020/ultrathink-api-gateway@main
  with:
    url: https://yourstore.com
    min_score: 70
    compare_with: amazon.com
```

## Embed the storefront checker

Place this script where you want the widget or add a `<div id="ultrathink-ucp-widget"></div>` as its destination. Set `data-theme` to `light` for light backgrounds. A scan sends the hostname to the API over HTTPS. It omits cookies, the referring URL, paths, queries and fragments.

Check `partial` before using a score from `/v1/ucp-audit`. When a source is unavailable, `unavailable` lists the affected checks and the numeric score is provisional. The widget withholds it. A partial comparison has no winner or margin. Retry when the upstream source is available.

```html
<script src="https://eurocompliancestudio.com/widget.js" data-theme="dark" async></script>
```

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
npm test
```
