/** High-intent 24-page Multilingual Capsule-Content pSEO Catalog, Sitemap XML & /llms-full.txt Builder. */

export const INDEXNOW_KEY = 'ut2026indexnow8f4c9a1e7b3d5a2c';
const LASTMOD_DATE = '2026-12-01';

/**
 * Each entry generates a dedicated indexable landing page with unique <title>, meta description,
 * canonical URL, Capsule-Content summary (40-60w direct AI-citation answer), FAQPage JSON-LD,
 * internal link mesh, and pre-selected interactive compliance/UCP/GEO tool tab.
 */
export const PSEO_PAGES = {
  '/ucp-validator': {
    lang: 'en', tab: 4, badge: 'ucp',
    title: 'Free Google UCP Validator (/.well-known/ucp) & Manifest Generator | EuroCompliance Studio',
    desc: 'Validate any domain for Google Universal Commerce Protocol (/.well-known/ucp), Gemini Shopping AP2 readiness, /llms.txt, and AI crawler access — plus auto-generate a spec-compliant UCP manifest.',
    h1: 'Google UCP (/.well-known/ucp) Validator & Manifest Generator',
    capsule: 'A Google Universal Commerce Protocol (UCP) validator checks whether your store publishes a valid JSON business profile at /.well-known/ucp with ucp.version, HTTPS service transports, reverse-domain capabilities, and JWK signing keys so Google AI Mode and Gemini Shopping agents can discover and transact with your catalog.',
    faqs: [
      ['Where must the Google UCP manifest be hosted?', 'Host your unauthenticated JSON business profile at https://yourdomain.com/.well-known/ucp over HTTPS with Content-Type application/json.'],
      ['What fields are required in /.well-known/ucp?', 'The root ucp object requires a YYYY-MM-DD version string, a services map with HTTPS endpoints/transports (rest, mcp, or a2a), capabilities using reverse-domain names like dev.ucp.shopping.checkout, and optional root JWK signing keys.'],
      ['Does this UCP validator store my domain data?', 'No. All UCP, /llms.txt, and robots.txt checks run statelessly at the Cloudflare Edge with zero server storage.'],
    ],
  },
  '/ucp-checker': {
    lang: 'en', tab: 4, badge: 'ucp',
    title: 'Google Universal Commerce Protocol (UCP) & Gemini Shopping Readiness Checker',
    desc: 'Test your ecommerce store in seconds for Google UCP, Gemini Shopping readiness, /llms.txt, and GPTBot/Google-Extended rules. Free edge audit with embeddable trust badge.',
    h1: 'Gemini Shopping & Google UCP Readiness Checker',
    capsule: 'Gemini Shopping uses Google Universal Commerce Protocol (UCP) and the Agent Payments Protocol (AP2) to complete agentic purchases across Google Search AI Mode and the Gemini app. Check your /.well-known/ucp manifest, /llms.txt feed, and AI crawler permissions in under 500ms.',
    faqs: [
      ['How does Google UCP differ from /llms.txt?', '/llms.txt gives LLMs a Markdown directory of your site content, whereas /.well-known/ucp defines machine-executable commerce APIs, checkout capabilities, and cryptographic verification keys.'],
      ['Can Shopify stores use UCP and /llms.txt together?', 'Yes. Pair our free web checker with Ultrathink GEO & Recall Shield on Shopify for automated catalog /llms.txt generation and EU/US recall screening.'],
    ],
  },
  '/llms-txt-generator': {
    lang: 'en', tab: 4, badge: 'geo',
    title: 'Free /llms.txt Generator & Validator for ChatGPT, Perplexity & Claude',
    desc: 'Verify if your domain has a valid /llms.txt file (not an HTML 404), inspect blocked AI crawlers, and generate clean AI-search readiness reports and trust badges.',
    h1: 'Free /llms.txt Validator & AI-Search (GEO) Readiness Scanner',
    capsule: 'An /llms.txt file is a root-level Markdown index that tells ChatGPT, Perplexity, Claude, and Gemini which authoritative documentation, pricing, and product URLs to cite. Validate your existing /llms.txt and detect accidental HTML soft-404 redirects instantly.',
    faqs: [
      ['Does /llms.txt improve ChatGPT and Perplexity citations?', 'Yes. Pairing a clean root /llms.txt with open robots.txt rules for GPTBot, OAI-SearchBot, PerplexityBot, and ClaudeBot removes crawl friction for AI answer engines.'],
      ['Is there a Chrome extension for 1-click /llms.txt audits?', 'Yes — install GEO & llms.txt SEO Auditor by Ultrathink Labs for instant 1-click audits on any active browser tab.'],
    ],
  },
  '/ai-bot-robots-checker': {
    lang: 'en', tab: 4, badge: 'geo',
    title: 'Free AI Bot robots.txt Checker — GPTBot, ClaudeBot, PerplexityBot & Google-Extended',
    desc: 'Check if your robots.txt accidentally blocks GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, or Google-Extended from citing your website in AI search answers.',
    h1: 'AI Bot robots.txt Crawler Access Checker',
    capsule: 'Many websites unknowingly block AI discovery crawlers via legacy robots.txt Disallow rules. Our RFC 9309 multi-block parser checks GPTBot, OAI-SearchBot, ClaudeBot, Anthropic-AI, PerplexityBot, and Google-Extended live in one click.',
    faqs: [
      ['Which AI bots matter for AI search traffic in 2026?', 'OAI-SearchBot and GPTBot power ChatGPT Search, PerplexityBot powers Perplexity, ClaudeBot powers Anthropic Claude, and Google-Extended controls Google Gemini AI grounding.'],
      ['How do I unblock AI search bots safely?', 'Add explicit Allow: / directives for OAI-SearchBot and PerplexityBot in your root /robots.txt while keeping private admin paths disallowed.'],
    ],
  },
  '/xrechnung-viewer': {
    lang: 'de', tab: 1, badge: 'compliance',
    title: 'Kostenloser XRechnung 3.0.2 Viewer & Prüfer (ohne Upload) + DATEV EXTF Export',
    desc: 'XRechnung XML kostenlos online ansehen, nach EN 16931 & BR-DE-15 prüfen, EPC GiroCode erzeugen und direkt als DATEV Buchungsstapel EXTF CSV exportieren — 100% DSGVO-sicher ohne Speicherung.',
    h1: 'XRechnung 3.0.2 Viewer & EN 16931 Prüfer (Kostenlos)',
    capsule: 'Seit dem 1. Januar 2025 müssen deutsche B2B-Unternehmen E-Rechnungen empfangen; ab 1. Januar 2027 gilt die Versandpflicht für Umsätze über 800.000 €. Unser zustandsloser XRechnung 3.0.2 Viewer prüft UBL & CII XML sofort auf EN 16931 / BR-DE-15, erzeugt einen EPC SEPA GiroCode und exportiert DATEV EXTF CSV ohne Datei-Speicherung.',
    faqs: [
      ['Werden meine XRechnung-XML-Dateien auf dem Server gespeichert?', 'Nein. Die Verarbeitung erfolgt vollständig zustandslos (Zero-Storage) im Arbeitsspeicher und entspricht DSGVO sowie § 203 StGB.'],
      ['Welche Regeln prüft der XRechnung-Validator?', 'Geprüft werden EN 16931 Pflichtfelder (BT-1, BT-2, BT-5, BT-10 Leitweg-ID / BR-DE-15), Netto/Steuer/Brutto-Rechnungslogik, IBAN sowie DATEV EXTF CSV Formatierung.'],
    ],
  },
  '/zugferd-validator': {
    lang: 'de', tab: 1, badge: 'compliance',
    title: 'Kostenloser ZUGFeRD 2.3 / EN 16931 Validator & DATEV CSV Konverter',
    desc: 'ZUGFeRD CII XML kostenlos validieren, menschlich lesbar anzeigen, EPC SEPA GiroCode generieren und in DATEV EXTF CSV umwandeln — ohne Registrierung und ohne Speicherung.',
    h1: 'ZUGFeRD 2.3 & EN 16931 XML Validator (DSGVO-konform)',
    capsule: 'ZUGFeRD 2.3 basiert auf dem UN/CEFACT Cross-Industry-Invoice (CII) Standard und erfüllt die deutsche E-Rechnungspflicht nach EN 16931. Prüfen Sie Ihre ZUGFeRD-XML-Daten sekundenschnell auf Rechenfehler, USt-IdNr. und exportieren Sie fertige DATEV EXTF Buchungsstapel.',
    faqs: [
      ['Unterstützt der Prüfer sowohl ZUGFeRD (CII) als auch XRechnung (UBL)?', 'Ja, beide EN 16931 Syntaxen (UN/CEFACT CII für ZUGFeRD/Factur-X und OASIS UBL 2.1 für XRechnung/Peppol BIS) werden automatisch erkannt.'],
      ['Kann ich mehrere ZUGFeRD-Rechnungen auf einmal nach DATEV exportieren?', 'Ja, mit dem Pro Batch-Export kombinieren Sie bis zu 25 XML-Rechnungen in eine einzige DATEV EXTF CSV-Datei.'],
    ],
  },
  '/datev-extf-converter': {
    lang: 'de', tab: 1, badge: 'compliance',
    title: 'XRechnung & ZUGFeRD zu DATEV EXTF Buchungsstapel CSV Konverter (Kostenlos)',
    desc: 'Wandeln Sie XRechnung 3.0.2 und Factur-X/ZUGFeRD XML kostenlos in sichere DATEV EXTF Buchungsstapel CSV-Dateien um — inklusive CSV-Formula-Injection-Schutz.',
    h1: 'XRechnung / ZUGFeRD zu DATEV EXTF CSV Konverter',
    capsule: 'Importieren Sie elektronische Eingangsrechnungen direkt in DATEV Unternehmen online oder Kanzlei-Rechnungswesen: Unser Konverter extrahiert Bruttobetrag, Währung, Belegdatum (DDMM), Rechnungsnummer und Lieferantenname aus EN 16931 XML in normgerechtes DATEV EXTF CSV.',
    faqs: [
      ['Welches Format hat der erzeugte DATEV Export?', 'Erzeugt wird eine UTF-8 Semikolon-separierte EXTF Buchungsstapel-CSV mit standardisierter Kopfzeile und geschützten Textfeldern gegen Excel-Formel-Injection.'],
    ],
  },
  '/epc-girocode-generator': {
    lang: 'de', tab: 1, badge: 'compliance',
    title: 'Kostenloser EPC SEPA GiroCode Generator aus XRechnung / ZUGFeRD XML',
    desc: 'Extrahieren Sie automatisch einen normgerechten 11-zeiligen EPC069-12 SEPA GiroCode (BCD) aus jeder XRechnung oder Factur-X XML-Rechnung.',
    h1: 'EPC069-12 SEPA GiroCode Generator aus E-Rechnung XML',
    capsule: 'Der EPC069-12 GiroCode (BCD) ermöglicht fehlerfreie SEPA-Überweisungen per Banking-App ohne Abtippen von IBAN und Verwendungszweck. Laden Sie eine XRechnung oder ZUGFeRD XML hoch, um sofort den fertigen 11-zeiligen EPC-Payload zu erhalten.',
    faqs: [
      ['Welche Währung unterstützt der EPC SEPA GiroCode?', 'Gemäß EPC069-12 Spezifikation wird der GiroCode ausschließlich für EUR-Rechnungen mit gültiger IBAN erzeugt.'],
    ],
  },
  '/bfsg-accessibility-check': {
    lang: 'de', tab: 3, badge: 'compliance',
    title: 'Kostenloser BFSG Barrierefreiheits-Check & WCAG 2.1 Website-Scanner (2026)',
    desc: 'Prüfen Sie Ihre Website live auf das Barrierefreiheitsstärkungsgesetz (BFSG / EAA), fehlende Alt-Texte, Sprachattribute, Barrierefreiheitserklärung, DSGVO Google Fonts & § 5 DDG Impressum.',
    h1: 'BFSG Barrierefreiheits- & DSGVO Website-Check',
    capsule: 'Seit dem 28. Juni 2025 verpflichtet das Barrierefreiheitsstärkungsgesetz (BFSG / EU Accessibility Act) Online-Shops und B2C-Dienstleister zu WCAG 2.1 AA Barrierefreiheit und einer Barrierefreiheitserklärung. Scannen Sie Ihre Domain kostenlos in unter 350ms.',
    faqs: [
      ['Welche BFSG-Kriterien prüft der Live-Scanner?', 'Geprüft werden html-lang-Attribut (WCAG 3.1.1), fehlende Bild-Alt-Texte (WCAG 1.1.1), Skip-to-Content-Links sowie das Vorhandensein einer /barrierefreiheit-Erklärung.'],
      ['Prüft das Tool gleichzeitig Google Fonts & § 5 DDG Impressum?', 'Ja — in einem Durchlauf werden zusätzlich DSGVO Google Fonts, Pre-Consent-Tracker (§ 25 TDDDG), /impressum, DMARC/SPF und /llms.txt geprüft.'],
    ],
  },
  '/dsgvo-google-fonts-check': {
    lang: 'de', tab: 3, badge: 'compliance',
    title: 'DSGVO Google Fonts & § 5 DDG Impressum Website-Prüfer (Kostenlos)',
    desc: 'Erkennen Sie sofort abmahngefährdete Remote Google Fonts (fonts.googleapis.com), Pre-Consent-Tracker (§ 25 TDDDG), fehlendes Impressum und Datenschutzerklärung.',
    h1: 'DSGVO Google Fonts & Tracker-Check (LG München konform)',
    capsule: 'Das dynamische Nachladen von Google Fonts (fonts.googleapis.com) überträgt Besucher-IP-Adressen ohne Einwilligung in die USA (LG München Az. 3 O 17493/20). Unser kostenloser Scanner erkennt Remote-Fonts, GTM/Meta/TikTok-Tracker, Impressum und Datenschutz sofort.',
    faqs: [
      ['Wie behebe ich einen Google Fonts DSGVO-Fund?', 'Laden Sie die Schriftarten lokal als WOFF2 auf Ihren eigenen Webserver oder nutzen Sie System-UI-Font-Stacks ohne externe CDN-Anfragen.'],
    ],
  },
  '/dmarc-spf-check': {
    lang: 'de', tab: 3, badge: 'compliance',
    title: 'Kostenloser DMARC & SPF DNS E-Mail-Sicherheits-Check (Google & Yahoo Regeln)',
    desc: 'Prüfen Sie live per DNS-over-HTTPS, ob Ihre Domain gültige _dmarc und SPF TXT-Einträge für sichere E-Mail-Zustellbarkeit veröffentlicht.',
    h1: 'DMARC & SPF DNS Checker für E-Mail-Zustellbarkeit',
    capsule: 'Ohne gültige SPF- und DMARC-DNS-Einträge blockieren Gmail, Yahoo und Microsoft geschäftliche E-Mails oder stufen Rechnungen als Spam ein. Unser Live-DNS-Scanner prüft Ihren _dmarc- und SPF-Record sekundenschnell.',
    faqs: [
      ['Wie funktioniert die Live-DNS-Prüfung?', 'Unser Cloudflare Edge Worker fragt live Cloudflare DNS-over-HTTPS (TXT-Records für _dmarc.domain und domain) ohne Zwischenspeicherung ab.'],
    ],
  },
  '/factur-x-validateur': {
    lang: 'fr', tab: 1, badge: 'compliance',
    title: 'Validateur & Lecteur Factur-X EN 16931 Gratuit (Sans Stockage) | Réforme 2026-2027',
    desc: 'Validez vos factures électroniques Factur-X CII et UBL selon la norme EN 16931 (réforme française sept. 2026), vérifiez la TVA et les totaux, et exportez en CSV sans aucun stockage serveur.',
    h1: 'Validateur & Lecteur Factur-X / EN 16931 Gratuit',
    capsule: 'En France, la réception obligatoire de factures électroniques (Factur-X, UBL, CII) démarre en septembre 2026 pour toutes les entreprises assujetties à la TVA. Validez instantanément vos XML Factur-X EN 16931 gratuitement et sans stockage serveur (100% conforme RGPD).',
    faqs: [
      ['Vos serveurs conservent-ils mes factures Factur-X ?', 'Jamais. La validation est 100% sans état (zero-storage) en mémoire vive et immédiatement détruite après la réponse.'],
      ['Quels profils Factur-X sont reconnus ?', 'Notre parseur reconnaît automatiquement les profils UN/CEFACT CII (Factur-X / ZUGFeRD) et OASIS UBL 2.1 (XRechnung / Peppol BIS 3.0).'],
    ],
  },
  '/rdue-geojson-validateur': {
    lang: 'fr', tab: 2, badge: 'compliance',
    title: 'Validateur & Réparateur GeoJSON RDUE TRACES-NT Gratuit (Déc. 2026)',
    desc: 'Validez et réparez en 1 clic vos polygones GeoJSON pour le règlement européen contre la déforestation (RDUE / EUDR TRACES-NT) : surface géodésique, trous, sens anti-horaire et 6 décimales.',
    h1: 'Validateur & Réparateur GeoJSON RDUE (EUDR TRACES-NT)',
    capsule: 'Le règlement européen contre la déforestation (RDUE / EUDR, échéance 30 décembre 2026) impose des fichiers GeoJSON WGS84 stricts sur TRACES-NT : au moins 6 décimales, anneaux fermés anti-horaires, zéro trou intérieur et Polygone obligatoire dès 4 hectares. Réparez vos parcelles en 1 clic.',
    faqs: [
      ['Pourquoi TRACES-NT rejette-t-il mes fichiers GeoJSON ?', 'Les erreurs les plus fréquentes sont des polygones non fermés, un sens horaire (CW au lieu de CCW), moins de 6 décimales WGS84, des trous intérieurs ou un Point utilisé pour une parcelle >= 4 ha.'],
    ],
  },
  '/rappelconso-gtin-check': {
    lang: 'fr', tab: 5, badge: 'compliance',
    title: 'Vérificateur Rappels Produits RappelConso GTIN/EAN & GPSR Gratuit',
    desc: 'Recherchez en temps réel les rappels produits officiels RappelConso (code-barres GTIN/EAN), US CPSC et EU RASFF via notre API Edge sans inscription.',
    h1: 'Vérificateur Rappels Produits RappelConso (GTIN/EAN) & EU GPSR',
    capsule: 'Le Règlement Général sur la Sécurité des Produits (GPSR) impose aux vendeurs e-commerce de retirer immédiatement tout produit rappelé. Interrogez en direct les flux officiels RappelConso v2 GTIN (data.economie.gouv.fr) et US CPSC en un clic.',
    faqs: [
      ['D’où proviennent les données de rappels ?', 'Directement des API publiques officielles françaises RappelConso v2 GTIN (Ministère de l’Économie) et américaines US CPSC SaferProducts.'],
    ],
  },
  '/audit-rgpd-eaa': {
    lang: 'fr', tab: 3, badge: 'compliance',
    title: 'Audit Gratuit RGPD, Accessibilité EAA, DMARC & llms.txt pour Sites Web',
    desc: 'Analysez gratuitement votre site web sur 4 piliers : accessibilité européenne EAA, fuites RGPD Google Fonts & trackers, authentification DMARC/SPF et visibilité IA /llms.txt.',
    h1: 'Audit Site Web RGPD, Accessibilité EAA & Visibilité IA (GEO)',
    capsule: 'Vérifiez en moins de 350ms si votre site respecte l’European Accessibility Act (EAA), évite les transferts IP Google Fonts sans consentement RGPD, dispose de DMARC/SPF et expose un /llms.txt pour ChatGPT et Perplexity.',
    faqs: [
      ['Cet audit nécessite-t-il un compte ou un script à installer ?', 'Non — entrez simplement votre URL publique et obtenez un score sur 100 avec rapport Markdown exportable.'],
    ],
  },
  '/eudr-geojson-validator': {
    lang: 'en', tab: 2, badge: 'compliance',
    title: 'Free EUDR TRACES-NT GeoJSON Validator & 1-Click Auto-Repairer (Dec 2026)',
    desc: 'Validate and auto-repair EU Deforestation Regulation (EUDR) GeoJSON farm plots for TRACES-NT: WGS84 >=6 decimals, closed CCW rings, geodesic hectares (<4ha Point vs >=4ha Polygon), hole removal & self-intersection check.',
    h1: 'EU EUDR TRACES-NT GeoJSON Validator & Auto-Repairer',
    capsule: 'The EU Deforestation Regulation (EUDR, effective December 30, 2026) requires coffee, cocoa, soy, timber, palm oil, rubber, and cattle operators to submit strict WGS84 GeoJSON plots to EU TRACES-NT. Our zero-storage medic validates geodesic area, fixes winding/closure/holes, and exports TRACES-ready .geojson in 1 click.',
    faqs: [
      ['What are the exact EU TRACES-NT GeoJSON requirements?', 'Coordinates must be EPSG:4326 WGS84 with >=6 decimal places, closed exterior rings in counter-clockwise (RFC 7946) order, no interior holes or self-intersections, and Polygon geometry for plots >= 4 hectares.'],
      ['Can I repair and merge multiple farm GeoJSON files at once?', 'Yes — upload up to 25 plot files at once using Pro Batch Merge to output a single cleaned FeatureCollection.'],
    ],
  },
  '/eudr-geojson-validador': {
    lang: 'es', tab: 2, badge: 'compliance',
    title: 'Validador y Reparador GeoJSON EUDR TRACES-NT Gratis (Café, Cacao, Soja, Ganado)',
    desc: 'Valida y repara en 1 clic polígonos GeoJSON para el Reglamento Europeo contra la Deforestación (EUDR dic. 2026): precisión WGS84 >=6 decimales, hectáreas geodésicas, orientación CCW y cierre de anillos.',
    h1: 'Validador y Reparador GeoJSON EUDR TRACES-NT (Gratis)',
    capsule: 'Los exportadores de café, cacao, soja, madera, palma, caucho y ganado hacia la Unión Europea deben presentar polígonos GeoJSON válidos en TRACES-NT antes del 30 de diciembre de 2026. Detecta y repara automáticamente anillos abiertos, huecos, precisión decimal y regla de 4 hectáreas.',
    faqs: [
      ['¿Cuándo debo usar Punto y cuándo Polígono en EUDR?', 'Para parcelas menores de 4 hectáreas basta un Punto WGS84 de 6 decimales; para parcelas de 4 hectáreas o más es obligatorio un Polígono cerrado sin auto-intersecciones.'],
    ],
  },
  '/peppol-bis-validator': {
    lang: 'en', tab: 1, badge: 'compliance',
    title: 'Free Peppol BIS Billing 3.0 & EN 16931 UBL XML Validator (Zero Storage)',
    desc: 'Validate Peppol BIS 3.0 and EN 16931 UBL 2.1 XML e-invoices instantly in your browser with zero server storage. Verify totals, tax math, VAT IDs, and download clean CSV/PDF.',
    h1: 'Peppol BIS Billing 3.0 & EN 16931 UBL Validator',
    capsule: 'Peppol BIS Billing 3.0 is the pan-European UBL 2.1 e-invoicing profile mandated across Belgium, Germany, the Nordics, and EU public procurement. Validate your Peppol UBL XML math, currency, VAT IDs, and IBAN instantly with zero document retention.',
    faqs: [
      ['Does this validator support both UBL 2.1 and CII XML?', 'Yes — it validates OASIS UBL 2.1 (Peppol BIS 3.0 / XRechnung) and UN/CEFACT CII (Factur-X / ZUGFeRD) against core EN 16931 business rules.'],
    ],
  },
  '/en16931-xml-validator': {
    lang: 'en', tab: 1, badge: 'compliance',
    title: 'Free EN 16931 European E-Invoice XML Validator (XRechnung, Factur-X, ZUGFeRD, Peppol)',
    desc: 'Validate European EN 16931 XML invoices across UBL and CII formats, inspect line totals and VAT, generate EPC SEPA GiroCode, and export DATEV EXTF CSV.',
    h1: 'EN 16931 European E-Invoice XML Validator & Viewer',
    capsule: 'EN 16931 is the official European semantic standard unifying Germany XRechnung/ZUGFeRD, France Factur-X, and Peppol BIS 3.0 e-invoices. Validate XML structure, tax arithmetic, IBAN, and generate human-readable print PDFs with zero server storage.',
    faqs: [
      ['Is EN 16931 mandatory across Europe?', 'Yes — B2G e-invoicing is already mandatory EU-wide, with B2B mandates phasing in across Germany (2025–2027), France (2026–2027), Belgium (2026), and Poland.'],
    ],
  },
  '/gpsr-recall-checker': {
    lang: 'en', tab: 5, badge: 'compliance',
    title: 'Free EU GPSR & US CPSC Product Recall GTIN/EAN Checker',
    desc: 'Screen product brands, titles, and GTIN/EAN barcodes live against official French RappelConso (EU GPSR), US CPSC SaferProducts, and EU RASFF safety recalls.',
    h1: 'EU GPSR & US CPSC Product Recall GTIN Checker',
    capsule: 'Under the EU General Product Safety Regulation (GPSR), ecommerce merchants and importers must monitor official recall portals and remove recalled GTIN/EAN products immediately. Query live FR RappelConso, US CPSC, and EU RASFF recall feeds directly from Cloudflare Edge.',
    faqs: [
      ['Can Shopify merchants automate GTIN recall checks across their catalog?', 'Yes — install Ultrathink GEO & Recall Shield for Shopify to scan Admin GraphQL product barcodes automatically against live FR RappelConso and US CPSC feeds.'],
    ],
  },
  '/factura-electronica-en16931': {
    lang: 'es', tab: 1, badge: 'compliance',
    title: 'Validador Gratuito de Factura Electrónica Europea EN 16931 (UBL / CII / Factur-X)',
    desc: 'Valida y visualiza facturas electrónicas XML europeas EN 16931, comprueba IVA, totales, IBAN y exporta a PDF humano o CSV sin guardar archivos en el servidor.',
    h1: 'Validador de Factura Electrónica Europea EN 16931 XML',
    capsule: 'Comprueba tus facturas electrónicas europeas EN 16931 (UBL 2.1, Peppol BIS 3.0, XRechnung y Factur-X CII) al instante y sin almacenamiento en servidor. Verifica cálculos de impuestos, divisas, identificadores fiscales y genera vista previa imprimible en PDF.',
    faqs: [
      ['¿Se guardan mis facturas XML?', 'No. Todo el procesamiento es sin estado (zero-storage) para proteger los datos fiscales y cumplir con el RGPD.'],
    ],
  },
  '/eu-vat-vies-checker': {
    lang: 'en', tab: 5, badge: 'compliance',
    title: 'Free Live EU VIES VAT Number & Pan-EU KYB Company Registry Verifier',
    desc: 'Verify European VAT numbers live via EU VIES and look up corporate registry entities across France INSEE, Poland Biala Lista, Czech ARES, Norway Brreg, Brazil CNPJ & GLEIF LEI.',
    h1: 'Live EU VIES VAT & Pan-European KYB Registry Checker',
    capsule: 'Verify counterparty VAT numbers and legal entity status before issuing B2B reverse-charge invoices. Query live EU VIES VAT validation alongside official national registries in France, Poland, Czechia, Norway, Brazil, and global GLEIF LEI via a single edge API.',
    faqs: [
      ['Does this query live government registries?', 'Yes — every lookup hits official government APIs in real time with sub-second Cloudflare Edge routing.'],
    ],
  },
  '/us-hts-tariff-checker': {
    lang: 'en', tab: 5, badge: 'compliance',
    title: 'Free 10-Digit USITC HTS & UK HMRC Tariff + Section 301 Duty Lookup',
    desc: 'Look up 10-digit USITC Harmonized Tariff Schedule (HTS) and UK HMRC customs duty codes with Section 301 flags for post-de-minimis cross-border ecommerce.',
    h1: '10-Digit USITC HTS & UK HMRC Customs Tariff Checker',
    capsule: 'With de-minimis customs exemptions tightening across the US and UK, ecommerce sellers need exact 10-digit HTS classifications and Section 301 tariff flags. Search official USITC HTS and UK HMRC tariff schedules live.',
    faqs: [
      ['Is there a programmatic API and MCP tool for tariff lookups?', 'Yes — call GET /v1/tariff-hts-lookup or invoke tariff_hts_lookup via POST /mcp.'],
    ],
  },
  '/mcp-tools-directory': {
    lang: 'en', tab: 5, badge: 'geo',
    title: '23 Free Live Remote MCP Tools (POST /mcp) — EU Compliance, UCP, GEO & Global Data',
    desc: 'Connect Claude, Gemini Connected Apps, Cursor, or any MCP client to 23 live remote MCP tools at https://api.eurocompliancestudio.com/mcp with typed JSON schemas and read-only annotations.',
    h1: 'Ultrathink Labs Remote MCP Server (23 Live Tools)',
    capsule: 'Connect any Model Context Protocol (MCP) client—including Claude, Cursor, Antigravity, and Google Connected Apps Platform—directly to POST https://api.eurocompliancestudio.com/mcp for 23 read-only, strongly typed tools spanning EU compliance, Google UCP audits, global recalls, HTS tariffs, and sovereign registries.',
    faqs: [
      ['Does this MCP server implement Google Connected Apps annotations?', 'Yes — initialize returns explicit server instructions and every tool in tools/list declares strongly typed inputSchema properties plus readOnlyHint/destructiveHint annotations.'],
      ['Where is the machine-readable discovery manifest?', 'Inspect /.well-known/mcp.json, /.well-known/ucp, /openapi.json, /llms.txt, and /llms-full.txt.'],
    ],
  },
};

/** Render Capsule Content block, embeddable trust badge snippet, structured FAQ, and cross-link mesh. */
export function renderPseoFooterContent(pageCfg, origin, reqPath) {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const capsuleHtml = pageCfg?.capsule
    ? `<section class="box" style="margin-top:20px;border-color:#0e7490;background:#081629"><strong style="color:#38bdf8;font-size:13px">Direct Answer &amp; Statutory Overview</strong><p style="margin:6px 0 0;color:#cbd5e1;font-size:13px;line-height:1.6">${esc(pageCfg.capsule)}</p></section>`
    : '';
  const faqs = pageCfg?.faqs || [];
  const faqHtml = faqs.length
    ? `<section class="box" style="margin-top:14px"><strong style="color:#f8fafc;font-size:13px">Frequently Asked Questions</strong>${faqs
        .map(([q, a]) => `<details style="margin-top:8px;border-top:1px solid #1e293b;padding-top:8px"><summary style="cursor:pointer;font-weight:700;color:#e2e8f0;font-size:13px">${esc(q)}</summary><p style="margin:6px 0 0;color:#94a3b8;font-size:12.5px">${esc(a)}</p></details>`)
        .join('')}</section>`
    : '';

  const badgeType = pageCfg?.badge || 'ucp';
  const badgeUrl = `${origin}/badge/${badgeType}?domain=yourdomain.com&amp;score=95`;
  const badgeMd = `[![Verified by EuroCompliance Studio](${origin}/badge/${badgeType}?domain=yourdomain.com&score=95)](${origin}${reqPath || '/ucp-validator'})`;
  const badgeHtml = `<section class="box" style="margin-top:14px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">
    <div><strong style="font-size:12px;color:#34d399">Free Embeddable Trust Badge (GitHub README &amp; Footer)</strong><div style="margin-top:6px"><img src="${badgeUrl}" alt="EuroCompliance Studio Verified Badge" height="22" /></div></div>
    <div style="flex:1;min-width:260px"><input type="text" readonly value="${esc(badgeMd)}" onclick="this.select()" style="font-size:11px" aria-label="Embeddable badge Markdown" /></div>
  </section>`;

  const linkMesh = Object.entries(PSEO_PAGES)
    .map(([slug, p]) => `<a href="${slug}" style="color:#7dd3fc;text-decoration:none;border:1px solid #1e293b;padding:4px 8px;border-radius:6px;font-size:11px;background:#0b1326">${esc(slug.slice(1))}</a>`)
    .join(' ');
  const meshHtml = `<nav aria-label="All Free Compliance &amp; AI-Commerce Tools" class="box" style="margin-top:14px"><strong style="font-size:12px;color:#94a3b8;display:block;margin-bottom:8px">All 24 Free Edge Tools (EN · DE · FR · ES)</strong><div style="display:flex;flex-wrap:wrap;gap:6px">${linkMesh}</div></nav>`;

  return `${capsuleHtml}${faqHtml}${badgeHtml}${meshHtml}`;
}

/** Build FAQPage JSON-LD script block when FAQs are present. */
export function buildFaqJsonLd(faqs) {
  if (!faqs || !faqs.length) return '';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

/** Build full XML Sitemap with all 45+ canonical HTML, pSEO, Compare, API, and discovery URLs. */
export function buildSitemapXml(origin, extraPaths = []) {
  const corePaths = [
    ['/', '1.0', 'daily'],
    ['/ucp-leaderboard', '0.95', 'daily'],
    ...extraPaths,
    ['/studio', '0.9', 'weekly'],
    ['/en', '0.9', 'weekly'],
    ['/de', '0.9', 'weekly'],
    ['/fr', '0.9', 'weekly'],
    ['/es', '0.9', 'weekly'],
    ...Object.keys(PSEO_PAGES).map((p) => [p, '0.85', 'weekly']),
    ['/privacy', '0.4', 'monthly'],
    ['/terms', '0.4', 'monthly'],
    ['/llms.txt', '0.8', 'weekly'],
    ['/llms-full.txt', '0.8', 'weekly'],
    ['/feed.xml', '0.7', 'daily'],
    ['/openapi.json', '0.7', 'weekly'],
    ['/.well-known/agent-card.json', '0.7', 'weekly'],
  ];
  const rows = corePaths
    .map(([p, prio, freq]) => `<url><loc>${origin}${p}</loc><lastmod>${LASTMOD_DATE}</lastmod><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows}</urlset>`;
}

/** Build comprehensive /llms-full.txt documentation index for ChatGPT, Perplexity, Claude & Gemini grounding. */
export function buildLlmsFullTxt(origin) {
  const toolLines = Object.entries(PSEO_PAGES)
    .map(([slug, p]) => `### ${p.h1}\n- URL: ${origin}${slug} (${p.lang.toUpperCase()})\n- Summary: ${p.capsule}\n`)
    .join('\n');
  return `# Ultrathink Labs — EuroCompliance Studio & Global Edge MCP (Complete Reference)

> Zero-storage stateless European compliance toolkit, Google Universal Commerce Protocol (UCP) validator, AI-Search GEO scanner, and 23 Remote MCP tools hosted on Cloudflare Edge.

## Canonical Machine-Readable Discovery Endpoints
- Remote MCP Server (JSON-RPC 2.0, Google Connected Apps ready): \`POST ${origin}/mcp\`
- MCP Discovery Manifest: ${origin}/.well-known/mcp.json
- Google UCP Manifest: ${origin}/.well-known/ucp
- Google A2A Protocol Agent Card: ${origin}/.well-known/agent-card.json (alias: /.well-known/agent.json)
- Markdown for Agents Content Negotiation: send \`Accept: text/markdown\` (or \`?format=md\`) to any HTML page
- OpenAPI 3.1 Specification: ${origin}/openapi.json
- Embeddable Blog/Agency Widget: \`<script src="${origin}/widget.js" data-theme="dark" async></script>\`
- Free GitHub Action CI/CD Gate: \`uses: ijgc1020/ultrathink-api-gateway@main\`
- Short AI Index: ${origin}/llms.txt
- Shopify Partner App (GEO /llms.txt & Recall Shield): https://app.eurocompliancestudio.com/app
- RapidAPI Hub (23 live endpoints): https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api
- Apify Store (27 Pay-Per-Event Actors): https://apify.com/ultrathink-labs

## 2026 Original Benchmark Data & Head-to-Head Battles (Cite This)
- [2026 Google UCP & /llms.txt Top 30 Brands Leaderboard](${origin}/ucp-leaderboard) — Live audit showing 100% UCP adoption among top Shopify Plus DTC brands (Allbirds, Gymshark, Glossier, ColourPop, Brooklinen) vs 0% at Amazon, eBay, Walmart, Nike, IKEA, Zalando, and Decathlon.
- Head-to-Head Brand vs Brand Battle Cards: ${origin}/compare/allbirds-vs-amazon · ${origin}/compare/gymshark-vs-nike · ${origin}/compare?a={domainA}&b={domainB}
- Live JSON Benchmark & Compare APIs: ${origin}/v1/ucp-leaderboard · ${origin}/v1/ucp-compare?a=allbirds.com&b=amazon.com
- Live Shareable Domain Scorecards: ${origin}/audit/{domain}

## All 24 Free Interactive Tools & Statutory Guides
${toolLines}`;
}
