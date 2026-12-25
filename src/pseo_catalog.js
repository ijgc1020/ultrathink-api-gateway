import { SEC_EXPORT_GUIDE } from './x402_pages.js';
import { actorGuide } from './actor_directory.js';
/** 24-page Multilingual Capsule-Content pSEO Catalog, Sitemap XML & /llms-full.txt Builder (v3.2 — tuple-packed). */

import { GAP_TOOLS } from './tool_catalog.js';
import { escHtml, escXml } from './utils.js';

export const INDEXNOW_KEY = 'ut2026indexnow8f4c9a1e7b3d5a2c';

/** [slug, lang, tab, badge, title, desc, h1, capsule, faqs] */
const PSEO_RAW = [
  ['/ucp-validator', 'en', 4, 'ucp', 'Free Google UCP Validator (/.well-known/ucp) & Manifest Generator | EuroCompliance Studio',
    'Review the public UCP profile, /llms.txt and crawler rules for a storefront. Download a draft manifest to adapt to your own services.',
    'Google UCP (/.well-known/ucp) Validator & Manifest Generator',
    'The checker looks at the structure of the published profile and its capabilities. Confirm that your service URLs work and test checkout independently before publishing a generated draft.',
    [['Where does the checker look for a profile?', 'It requests /.well-known/ucp on your public domain.'], ['Are checks cached?', 'Public results may be cached. Submit only a public website.']]],
  ['/ucp-checker', 'en', 4, 'ucp', 'Google Universal Commerce Protocol (UCP) & Gemini Shopping Readiness Checker',
    'Test your ecommerce store in seconds for Google UCP, Gemini Shopping readiness, /llms.txt, and GPTBot/Google-Extended rules. Free edge audit with embeddable trust badge.',
    'Gemini Shopping & Google UCP Readiness Checker',
    'Inspect the published UCP profile, /llms.txt and crawler rules. Response time depends on the website and cache state. A complete check does not establish eligibility for a shopping platform.',
    [['How does Google UCP differ from /llms.txt?', '/llms.txt gives LLMs a Markdown directory of your site content, whereas /.well-known/ucp defines machine-executable commerce APIs, checkout capabilities, and cryptographic verification keys.'], ['Can Shopify stores use UCP and /llms.txt together?', 'Yes. Pair our free web checker with Ultrathink GEO & Recall Shield on Shopify for automated catalog /llms.txt generation and EU/US recall screening.']]],
  ['/llms-txt-generator', 'en', 4, 'geo', 'Free /llms.txt Generator & Validator for ChatGPT, Perplexity & Claude',
    'Verify if your domain has a valid /llms.txt file (not an HTML 404), inspect blocked AI crawlers, and generate clean AI-search readiness reports and trust badges.',
    'Free /llms.txt Validator & AI-Search (GEO) Readiness Scanner',
    'An /llms.txt file is a Markdown index of links to pages such as documentation, products and prices. Check whether the file is readable or returns an HTML error page instead.',
    [['Does /llms.txt improve ChatGPT and Perplexity citations?', 'An llms.txt file can point readers and compatible tools to useful pages. Each service decides which pages to crawl and cite. Check crawler permissions separately in robots.txt.'], ['Can I check llms.txt from Chrome?', 'Yes. Open a public webpage and click GEO & llms.txt SEO Auditor to inspect discovery files and generate a draft. Chrome restricts access to internal pages and the Web Store.']]],
  ['/ai-bot-robots-checker', 'en', 4, 'geo', 'Free AI Bot robots.txt Checker — GPTBot, ClaudeBot, PerplexityBot & Google-Extended',
    'Review crawler rules in a public robots.txt file for selected search and AI services.',
    'AI Bot robots.txt Crawler Access Checker',
    'Check the crawler names and restrictions the scanner found. Confirm the applicable paths and user agents in the original robots.txt file.',
    [['Will allowing a crawler guarantee citations?', 'No. Crawlers and search services decide whether to index or cite a page.']]],
  ['/xrechnung-viewer', 'de', 1, 'compliance', 'XRechnung 3.0.2 ansehen und Summen prüfen',
    'UBL- oder CII-Rechnung lesen, Beträge vergleichen und eine Prüf-CSV herunterladen.',
    'XRechnung ansehen und prüfen',
    'Die Vorschau zeigt Rechnungsnummer, Parteien, Steuern und Restbetrag. Die XML-Datei wird erst beim Prüfen an den Server gesendet. Die Prüfung umfasst ausgewählte Felder und Rechenregeln.',
    [['Was kann ich herunterladen?', 'Eine Prüf-CSV mit Währung und offenem Betrag. Für DATEV müssen Sie die Buchung in Ihrer Buchhaltungssoftware kontieren.'], ['Wird EN 16931 vollständig geprüft?', 'Nein. Prüfen Sie die Originaldatei vor der Übermittlung zusätzlich mit dem passenden Regelwerk.']]],
  ['/zugferd-validator', 'de', 1, 'compliance', 'ZUGFeRD und Factur-X XML prüfen',
    'CII-Rechnungsdaten ansehen und Beträge vor der Buchung prüfen.',
    'ZUGFeRD und Factur-X prüfen',
    'Verwenden Sie die eingebettete XML-Datei. Vergleichen Sie die angezeigten Beträge mit der sichtbaren Rechnung und prüfen Sie die Hinweise vor der Weitergabe.',
    [['Reicht die PDF-Datei aus?', 'Für die Prüfung benötigen Sie die XML-Daten.'], ['Kann ich mehrere Rechnungen gleichzeitig prüfen?', 'Pro verarbeitet bis zu 25 XML-Rechnungen. Die gemeinsame CSV enthält nur die zur Prüfung freigegebenen Zeilen.']]],
  ['/datev-extf-converter', 'de', 1, 'compliance', 'Rechnungen für DATEV vorbereiten und prüfen',
    'XRechnung und ZUGFeRD vor der Kontierung als CSV prüfen.',
    'Prüf-CSV zur Vorbereitung auf DATEV',
    'Vergleichen Sie Rechnungsdatum, Währung, Brutto- und Restbetrag mit der Originalrechnung. Das Arbeitsblatt enthält keine Konten. Die Kontierung und der Buchungsexport erfolgen in Ihrer Buchhaltungssoftware.',
    [['Kann ich die Datei direkt in DATEV importieren?', 'Nein. Die CSV dient der Sichtprüfung. Sie enthält keinen EXTF-Buchungsstapel.']]],
  ['/epc-girocode-generator', 'de', 1, 'compliance', 'Kostenloser EPC SEPA GiroCode Generator aus XRechnung / ZUGFeRD XML',
    'Extrahieren Sie automatisch einen normgerechten 11-zeiligen EPC069-12 SEPA GiroCode (BCD) aus jeder XRechnung oder Factur-X XML-Rechnung.',
    'EPC069-12 SEPA GiroCode Generator aus E-Rechnung XML',
    'Der EPC069-12 GiroCode (BCD) ermöglicht fehlerfreie SEPA-Überweisungen per Banking-App ohne Abtippen von IBAN und Verwendungszweck. Laden Sie eine XRechnung oder ZUGFeRD XML hoch, um sofort den fertigen 11-zeiligen EPC-Payload zu erhalten.',
    [['Welche Währung unterstützt der EPC SEPA GiroCode?', 'Gemäß EPC069-12 Spezifikation wird der GiroCode ausschließlich für EUR-Rechnungen mit gültiger IBAN erzeugt.']]],
  ['/bfsg-accessibility-check', 'de', 3, 'compliance', 'Kostenloser BFSG Barrierefreiheits-Check & WCAG 2.1 Website-Scanner (2026)',
    'Prüfen Sie Ihre Website live auf das Barrierefreiheitsstärkungsgesetz (BFSG / EAA), fehlende Alt-Texte, Sprachattribute, Barrierefreiheitserklärung, DSGVO Google Fonts & § 5 DDG Impressum.',
    'BFSG Barrierefreiheits- & DSGVO Website-Check',
    'Seit dem 28. Juni 2025 verpflichtet das Barrierefreiheitsstärkungsgesetz (BFSG / EU Accessibility Act) Online-Shops und B2C-Dienstleister zu WCAG 2.1 AA Barrierefreiheit und einer Barrierefreiheitserklärung. Scannen Sie Ihre Domain kostenlos in unter 350ms.',
    [['Welche BFSG-Kriterien prüft der Live-Scanner?', 'Geprüft werden html-lang-Attribut (WCAG 3.1.1), fehlende Bild-Alt-Texte (WCAG 1.1.1), Landmarks, H1, Skip-to-Content-Links sowie das Vorhandensein einer /barrierefreiheit-Erklärung.'], ['Prüft das Tool gleichzeitig Google Fonts & § 5 DDG Impressum?', 'Ja — in einem Durchlauf werden zusätzlich DSGVO Google Fonts, Pre-Consent-Tracker (§ 25 TDDDG), /impressum, DMARC/SPF und /llms.txt geprüft.']]],
  ['/dsgvo-google-fonts-check', 'de', 3, 'compliance', 'DSGVO Google Fonts & § 5 DDG Impressum Website-Prüfer (Kostenlos)',
    'Erkennen Sie sofort abmahngefährdete Remote Google Fonts (fonts.googleapis.com), Pre-Consent-Tracker (§ 25 TDDDG), fehlendes Impressum und Datenschutzerklärung.',
    'DSGVO Google Fonts & Tracker-Check (LG München konform)',
    'Das dynamische Nachladen von Google Fonts (fonts.googleapis.com) überträgt Besucher-IP-Adressen ohne Einwilligung in die USA (LG München Az. 3 O 17493/20). Unser kostenloser Scanner erkennt Remote-Fonts, GTM/Meta/TikTok-Tracker, Impressum und Datenschutz sofort.',
    [['Wie behebe ich einen Google Fonts DSGVO-Fund?', 'Laden Sie die Schriftarten lokal als WOFF2 auf Ihren eigenen Webserver oder nutzen Sie System-UI-Font-Stacks ohne externe CDN-Anfragen.']]],
  ['/dmarc-spf-check', 'de', 3, 'compliance', 'Kostenloser DMARC & SPF DNS E-Mail-Sicherheits-Check (Google & Yahoo Regeln)',
    'Prüfen Sie live per DNS-over-HTTPS, ob Ihre Domain gültige _dmarc und SPF TXT-Einträge für sichere E-Mail-Zustellbarkeit veröffentlicht.',
    'DMARC & SPF DNS Checker für E-Mail-Zustellbarkeit',
    'Der Scanner sucht nach SPF- und DMARC-Einträgen im öffentlichen DNS. Die Zustellung einzelner Nachrichten lässt sich daraus nicht vorhersagen.',
    [['Wie funktioniert die Live-DNS-Prüfung?', 'Unser Cloudflare Edge Worker fragt live Cloudflare DNS-over-HTTPS (TXT-Records für _dmarc.domain und domain) ohne Zwischenspeicherung ab.']]],
  ['/factur-x-validateur', 'fr', 1, 'compliance', 'Vérifier les montants d’une facture Factur-X, CII ou UBL',
    'Contrôlez les montants et la TVA de vos factures XML. Exportez une feuille de contrôle au format CSV.',
    'Contrôler une facture Factur-X ou UBL',
    'Comparez les montants extraits du fichier XML avec ceux de la facture originale. Avant l’envoi, utilisez un validateur complet du profil demandé.',
    [['Quels formats sont pris en charge ?', 'Le lecteur accepte les fichiers XML CII et UBL. Pour une facture hybride Factur-X, utilisez le XML intégré au PDF.']]],
  ['/rdue-geojson-validateur', 'fr', 2, 'compliance', 'Contrôle de parcelles GeoJSON pour le RDUE',
    'Vérifiez les limites de vos parcelles, les anneaux et les surfaces en hectares.',
    'Parcelles GeoJSON et RDUE',
    'Les contours intérieurs restent dans le fichier et leur surface est déduite du total. Vérifiez le résultat sur la carte avant tout dépôt.',
    [['Quels formats sont acceptés ?', 'GeoJSON, tableaux CSV et fichiers KML simples. Utilisez GeoJSON pour les parcelles avec des zones exclues.']]],
  ['/rappelconso-gtin-check', 'fr', 5, 'compliance', 'Vérificateur Rappels Produits RappelConso GTIN/EAN & GPSR Gratuit',
    'Recherchez en temps réel les rappels produits officiels RappelConso (code-barres GTIN/EAN), US CPSC et EU RASFF via notre API Edge sans inscription.',
    'Vérificateur Rappels Produits RappelConso (GTIN/EAN) & EU GPSR',
    'Le Règlement Général sur la Sécurité des Produits (GPSR) impose aux vendeurs e-commerce de retirer immédiatement tout produit rappelé. Interrogez en direct les flux officiels RappelConso v2 GTIN (data.economie.gouv.fr) et US CPSC en un clic.',
    [['D’où proviennent les données de rappels ?', 'Directement des API publiques officielles françaises RappelConso v2 GTIN (Ministère de l’Économie) et américaines US CPSC SaferProducts.']]],
  ['/audit-rgpd-eaa', 'fr', 3, 'compliance', 'Audit Gratuit RGPD, Accessibilité EAA, DMARC & llms.txt pour Sites Web',
    'Analysez gratuitement votre site web sur 4 piliers : accessibilité européenne EAA, fuites RGPD Google Fonts & trackers, authentification DMARC/SPF et visibilité IA /llms.txt.',
    'Audit Site Web RGPD, Accessibilité EAA & Visibilité IA (GEO)',
    'Vérifiez en moins de 350ms si votre site respecte l’European Accessibility Act (EAA), évite les transferts IP Google Fonts sans consentement RGPD, dispose de DMARC/SPF et expose un /llms.txt pour ChatGPT et Perplexity.',
    [['Cet audit nécessite-t-il un compte ou un script à installer ?', 'Non — entrez simplement votre URL publique et obtenez un score sur 100 avec rapport Markdown exportable.']]],
  ['/eudr-geojson-validator', 'en', 2, 'compliance', 'EUDR GeoJSON plot checker and repair tool',
    'Inspect WGS84 boundaries, winding and area. Export a cleaned GeoJSON file for review.',
    'EUDR plot checker',
    'The map preserves interior rings and subtracts excluded land from your total. Check the result against the survey and receiving system before submission.',
    [['What changes during repair?', 'Open rings are closed and orientation is normalized. Ambiguous boundaries block the export.'], ['Can I merge files?', 'Batch mode accepts up to 25 files within the 1 MB request limit.']]],
  ['/eudr-geojson-validador', 'es', 2, 'compliance', 'Revisión de parcelas EUDR y archivos GeoJSON',
    'Comprueba los límites de cada parcela, la orientación de los anillos y la superficie en hectáreas.',
    'Parcelas EUDR y GeoJSON',
    'El cálculo conserva los anillos interiores y descuenta su superficie. Revisa el trazado y los requisitos del sistema de destino antes de presentar el archivo.',
    [['¿Qué formatos admite?', 'GeoJSON, tablas CSV y archivos KML sencillos. Si hay zonas excluidas, utiliza GeoJSON.']]],
  ['/peppol-bis-validator', 'en', 1, 'compliance', 'Review Peppol BIS invoice totals and UBL XML',
    'Compare selected UBL invoice fields, tax amounts and totals before running a full Peppol profile check.',
    'Review Peppol BIS invoice totals',
    'Upload invoice XML to review selected fields and totals. Compare the amount due with the original invoice and run a full profile validator before submission.',
    [['Which XML formats can I review?', 'The reader accepts UBL and CII invoices. The checks cover selected structure and arithmetic.']]],
  ['/en16931-xml-validator', 'en', 1, 'compliance', 'Review UBL and CII e-invoices',
    'Inspect EN 16931 invoice fields, compare totals and save a review worksheet.',
    'Review an electronic invoice',
    'Upload UBL or CII XML to review selected fields and totals. Reconcile the remaining balance and currency with the original invoice. Use a full profile validator before submission.',
    [['Can I post the CSV directly?', 'The worksheet is for review. Assign your ledger accounts and prepare the posting in your accounting software.']]],
  ['/gpsr-recall-checker', 'en', 5, 'compliance', 'Product recall lookup by GTIN or EAN in France',
    'Look up an exact barcode in France’s RappelConso feed, then compare the affected lot with the official notice.',
    'Product recall lookup',
    'A barcode can appear on multiple lots. A matching record needs review. A missing result cannot establish product safety.',
    [['Which sources support barcodes?', 'This search uses RappelConso in France. The wider recalls API also offers keyword feeds from the US and EU.']]],
  ['/factura-electronica-en16931', 'es', 1, 'compliance', 'Revisión de importes de factura electrónica EN 16931 en UBL y CII',
    'Revisa el IVA, los importes y los totales de tus facturas XML y descarga una hoja de revisión en CSV.',
    'Revisar una factura electrónica en XML',
    'Comprueba el importe pendiente y la divisa con la factura original. Antes de enviarla, utiliza un validador completo del perfil correspondiente.',
    [['¿Qué formatos acepta?', 'El lector admite facturas XML en UBL o CII.']]],
  ['/eu-vat-vies-checker', 'en', 5, 'compliance', 'EU VAT number lookup using VIES',
    'Check a VAT number with its country prefix and review the VIES result. Use the registry API separately for company research.',
    'Check an EU VAT number',
    'VIES reports VAT registration status. Confirm company identity and relevant dates independently. An unavailable service leaves the result unresolved.',
    [['How should I read an unavailable result?', 'Retry the lookup later. A service outage does not establish that a VAT number is invalid.']]],
  ['/us-hts-tariff-checker', 'en', 5, 'compliance', 'US HTS and UK tariff code search | EuroCompliance Studio',
    'Find candidate US and UK commodity codes by product or heading. Review available general rates and US Chapter 99 references.',
    'Search US and UK tariff codes',
    'Check the product description and applicable schedule before using a code. A US Chapter 99 reference calls for a separate review of additional duties, including any applicable Section 301 measures.',
    [['Is there a programmatic API and MCP tool for tariff lookups?', 'Yes — call GET /v1/tariff-hts-lookup or invoke tariff_hts_lookup via POST /mcp.']]],
  ['/mcp-tools-directory', 'en', 5, 'geo', '41 remote MCP tools for compliance, commerce and public data',
    'Connect an MCP client to https://api.eurocompliancestudio.com/mcp for 41 tools with typed input schemas and read-only annotations.',
    '41 remote MCP tools',
    'Use the Model Context Protocol endpoint to check documents, audit storefronts and search public data. Send tools/list to view names, descriptions and input schemas.',
    [['Does this MCP server implement Google Connected Apps annotations?', 'Yes — initialize returns explicit server instructions and every tool in tools/list declares strongly typed inputSchema properties plus readOnlyHint/destructiveHint annotations.'], ['Where is the machine-readable discovery manifest?', 'Inspect /.well-known/mcp.json, /.well-known/ucp, /openapi.json, /llms.txt, and /llms-full.txt.']]],
];

export const PSEO_PAGES = Object.fromEntries(
  PSEO_RAW.map(([slug, lang, tab, badge, title, desc, h1, capsule, faqs]) => [slug, { lang, tab, badge, title, desc, h1, capsule, faqs }]),
);

const PSEO_MESH_HTML = `<details class="guides no-print"><summary>Guides · EN / DE / FR / ES</summary>
<nav aria-label="Guides">${Object.entries(PSEO_PAGES).map(([slug, page]) =>
  `<a lang="${page.lang}" href="${slug}">${escHtml(page.h1)}</a>`).join('')}</nav></details>`;

export function renderPseoFooterContent(pageCfg, _origin, _reqPath) {
  const capsuleHtml = pageCfg?.capsule ? `<section class="box no-print" style="margin-top:18px;border-left:3px solid var(--acc)"><strong style="color:var(--fg);font-size:13px">Overview</strong><p style="margin:6px 0 0;color:var(--fg-2);font-size:13.5px;line-height:1.65">${escHtml(pageCfg.capsule)}</p></section>` : '';
  const faqs = pageCfg?.faqs || [];
  const faqHtml = faqs.length ? `<section class="box no-print" style="margin-top:14px"><strong style="font-size:13px;color:var(--fg)">Frequently Asked Questions</strong>${faqs.map(([q, a]) => `<details style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><summary style="cursor:pointer;font-weight:700;color:var(--fg);font-size:13.5px">${escHtml(q)}</summary><p style="margin:6px 0 0;color:var(--fg-2);font-size:13px;line-height:1.6">${escHtml(a)}</p></details>`).join('')}</section>` : '';
  return `${capsuleHtml}${faqHtml}${PSEO_MESH_HTML}`;
}

export function buildFaqJsonLdObj(faqs) {
  return faqs?.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : null;
}

export function buildSitemapXml(origin, extraPaths = []) {
  const o = escXml(origin);
  const corePaths = [
    ['/', '1.0', 'daily'], ['/ucp-leaderboard', '0.95', 'daily'], ...extraPaths,
    ['/en', '0.9', 'weekly'], ['/de', '0.9', 'weekly'], ['/fr', '0.9', 'weekly'], ['/es', '0.9', 'weekly'],
    ...Object.keys(PSEO_PAGES).map((p) => [p, '0.85', 'weekly']),
    ['/integrations', '0.8', 'weekly'], ['/actors', '0.9', 'weekly'], ['/benchmarks', '0.9', 'daily'], ['/skill.md', '0.85', 'weekly'], ['/contact', '0.5', 'monthly'], ['/impressum', '0.4', 'monthly'], ['/accessibility', '0.5', 'monthly'], ['/privacy', '0.4', 'monthly'], ['/terms', '0.4', 'monthly'], ['/llms.txt', '0.8', 'weekly'],
    ['/llms-full.txt', '0.8', 'weekly'], ['/feed.xml', '0.7', 'daily'], ['/openapi.json', '0.7', 'weekly'],
    ['/.well-known/agent-card.json', '0.7', 'weekly'], ['/.well-known/x402', '0.85', 'daily'],
  ];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${corePaths.map(([p, prio, freq]) => `<url><loc>${o}${escXml(p)}</loc><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`).join('')}</urlset>`;
}

export function secDiscoveryGuide(origin) {
  return `## SEC filing research

${SEC_EXPORT_GUIDE}
- Free NVDA sample: \`GET ${origin}/v1/demo/equity-dd?ticker=NVDA&limit=5\` or MCP tool \`equity_dd_verdict\`. Free tickers are NVDA, AAPL, MSFT, GOOGL and TSLA.
- For other issuers, use an eligible Pro key or request a quote from \`GET ${origin}/v1/x402/equity-dd?ticker=NVDA&limit=5\` or \`GET ${origin}/v1/x402/insider-trades?ticker=NVDA&limit=5\`. Both quote 0.020 USDC. Limits count ownership filings, up to 8 for equity and 10 for insider trades.
- REST returns one SEC record. In MCP, check result.isError before parsing result.content[0].text. Successful calls return JSON with the record at data[0]. Tool errors can be plain text.
- The separate recent purchase feed (\`GET ${origin}/v1/sec-form4-buys?filings=20&min_usd=10000\`) scans up to 100 recent Atom entries for distinct Form 4 and 4/A filings. Review scan.complete before interpreting an empty result. This feed aggregates priced non-derivative Code P purchases by filing.
- A demo HTTP 402 or MCP payment_required message points to a separate endpoint. Send an unsigned GET without credentials to request_url, or reuse your arguments on x402_endpoint. Review the PAYMENT-REQUIRED challenge before authorizing that URL and amount. Reconcile uncertain settlement before retrying.
- Check reporting periods, missing filings and risk flags. Purchase and sale codes can include private transactions.`;
}

export function buildLlmsFullTxt(origin) {
  const pseoLines = Object.entries(PSEO_PAGES).map(([slug, p]) => `### ${p.h1}\n- URL: ${origin}${slug} (${p.lang.toUpperCase()})\n- Summary: ${p.capsule}\n`).join('\n');
  const gapLines = [...GAP_TOOLS.values()].map((t) => `- [${t.hub.replace(/^[^A-Za-z0-9]+/, '')}](${origin}${t.path}) — ${t.desc}`).join('\n');
  return `# Ultrathink Labs — EuroCompliance Studio & Global Edge MCP (Complete Reference)

> 50 REST endpoints, including six x402 routes and five free demos, plus 41 MCP tools for filing research, public registries, site checks and document review.

${secDiscoveryGuide(origin)}

${actorGuide}

## Canonical Machine-Readable Discovery Endpoints
- Remote MCP Server (Streamable HTTP JSON-RPC 2.0, 41 tools) · \`POST ${origin}/mcp\`
- MCP Discovery Manifest & Server Card (SEP-1649): ${origin}/.well-known/mcp.json · ${origin}/.well-known/mcp/server-card.json
- WhatAgentsBuy Grade A Verified: https://whatagentsbuy.com/s/api.eurocompliancestudio.com
- Glama MCP Connector: https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway
- Standalone npm CLI, Stdio MCP Bridge & TS SDK (\`ultrathink-decision-desk\`): \`npx -y ultrathink-decision-desk equity NVDA --free --json\` (https://www.npmjs.com/package/ultrathink-decision-desk)
- npm n8n Community Node (\`n8n-nodes-ultrathink-data\`): https://www.npmjs.com/package/n8n-nodes-ultrathink-data
- Chrome Web Store Extension v1.3.0 (GEO & llms.txt SEO Auditor): https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj
- Dual-Chain x402 v2 Agent Decision Desk Catalog (Base + Solana USDC): ${origin}/.well-known/x402
- Demo measurements · ${origin}/benchmarks?format=json
- Plug-and-Play Agent Skill: ${origin}/skill.md
- Google UCP Manifest: ${origin}/.well-known/ucp
- Google A2A Protocol Agent Card: ${origin}/.well-known/agent-card.json (alias: /.well-known/agent.json)
- For supported pages request Markdown with \`Accept: text/markdown\` or \`?format=md\`
- OpenAPI 3.1 specification (50 endpoints) · ${origin}/openapi.json
- Embeddable Blog/Agency Widget: \`<script src="${origin}/widget.js" data-theme="dark" async></script>\`
- Free GitHub Action CI/CD Gate: \`uses: ijgc1020/ultrathink-api-gateway@main\`
- Short AI Index: ${origin}/llms.txt
- Shopify Partner App (GEO /llms.txt & Recall Shield): https://app.eurocompliancestudio.com/
- RapidAPI Hub: https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api
- Apify Store · https://apify.com/ultrathink-labs

## Dated site benchmarks and domain comparisons
- [2026 Google UCP & /llms.txt Top 100 Brands Leaderboard](${origin}/ucp-leaderboard) — Dated benchmark of Google UCP, /llms.txt and A2A adoption across 100 global brands.
- Head-to-Head Brand vs Brand Battle Cards: ${origin}/compare/allbirds-vs-amazon · ${origin}/compare/gymshark-vs-nike · ${origin}/compare?a={domainA}&b={domainB}
- Benchmark snapshot and domain comparison: \`GET ${origin}/v1/ucp-leaderboard\` · \`GET ${origin}/v1/ucp-compare?a=allbirds.com&b=amazon.com\`
- Live Shareable Domain Scorecards: ${origin}/audit/{domain}

## ${GAP_TOOLS.size} standalone compliance and commerce tools
${gapLines}

## ${Object.keys(PSEO_PAGES).length} multilingual guides and tools
${pseoLines}`;
}
