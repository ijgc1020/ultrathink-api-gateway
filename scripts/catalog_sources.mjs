/** Build-time catalog data sources for assets/_internal/{pseo,gap_tools}.json. */

import { IC } from '../src/ssr_kit.js';
import { escHtml } from '../src/utils.js';

export const PSEO_RAW = [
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

const SAMPLE_EUDR = 'ProducerName,ProducerCountry,Area,lat,lon\nFinca El Paraiso,COL,2.4,6.244203,-75.581212\nCooperativa Sul,BRA,3.1,-21.248511,-44.999722';
const SAMPLE_SHOPIFY_HTS = 'Handle,Title,Variant SKU,Variant HS Code\nleather-tote,Leather Tote Bag,TOTE-01,420222150\ncotton-tee,Organic Cotton Tee,TEE-02,610910\nlaptop-sleeve,Padded Laptop Sleeve,SLV-03,8471.30.0100';
const SAMPLE_FOREST = 'ProducerName,ProducerCountry,Area,lat,lon\nFinca El Paraiso,CO,2.4,6.244203,-75.581212';

const fld = (id, label, ctl) => `<div class="fld"><label for="${id}">${label}</label>${ctl}</div>`;

function invoiceGenSpec(path, lang, brandTag, title, h1, isFr) {
  return {
    path, lang, cat: 'Invoice', hub: isFr ? 'Factur-X Générateur (FR)' : lang === 'de' ? 'XRechnung Generator (DE)' : 'EN 16931 Invoice Gen',
    kw: 'xrechnung factur-x en16931 generator kleinunternehmer auto entrepreneur ubl cii xml',
    nav: [['/zugferd-pdf-extractor', 'ZUGFeRD PDF'], ['/xrechnung-viewer', 'XRechnung Viewer']],
    title, desc: 'Review draft UBL 2.1 XRechnung 3.0.2 and CII Factur-X XML invoices for free with § 19 UStG & FR Art. 293 B support, EPC GiroCode & invoice review CSV.',
    h1, sub: 'Zero monthly SaaS fees. Generate and check draft <strong>XRechnung 3.0.2 (UBL 2.1)</strong> or <strong>Factur-X 1.0 (CII)</strong> XML with <strong>§ 19 UStG</strong>, <strong>FR Art. 293 B</strong>, or standard EU VAT + <strong>EPC GiroCode</strong> &amp; <strong>invoice review CSV</strong>.',
    body: `<div class="card"><p class="mut">Example invoice. Replace all sample details before use. Review the draft and totals before sending.</p><div class="fgrid">
${fld('fmtIn', 'E-Invoice Format', `<select id="fmtIn"><option value="xrechnung"${isFr ? '' : ' selected'}>XRechnung 3.0.2 (UBL 2.1)</option><option value="factur-x"${isFr ? ' selected' : ''}>Factur-X 1.0 (CII)</option></select>`)}
${fld('taxIn', 'VAT / Tax Scheme', '<select id="taxIn"><option value="standard">Standard EU VAT (19%/20%)</option><option value="kleinunternehmer_de">DE Kleinunternehmer (§ 19 UStG · 0%)</option><option value="franchise_tva_fr">FR Auto-Entrepreneur (Art. 293 B · 0%)</option></select>')}
${fld('vatIn', 'VAT Rate (%)', `<input id="vatIn" type="number" value="${isFr ? '20' : '19'}"/>`)}
${fld('numIn', 'Invoice Number', `<input id="numIn" value="${isFr ? 'FX-2026-1001' : 'RE-2026-1001'}"/>`)}
${fld('dtIn', 'Issue Date (ISO)', '<input id="dtIn" value="2026-12-01"/>')}
${fld('sName', 'Seller Legal Name', `<input id="sName" value="${isFr ? 'Atelier Lumière SAS' : 'Muster Studio GmbH'}"/>`)}
${fld('sVat', 'Seller VAT ID', `<input id="sVat" value="${isFr ? 'FR12345678901' : 'DE123456789'}"/>`)}
${fld('sIban', 'Seller SEPA IBAN', `<input id="sIban" value="${isFr ? 'FR7630006000011234567890189' : 'DE89370400440532013000'}"/>`)}
${fld('bName', 'Buyer Legal Name', '<input id="bName" value="Kunde Enterprise AG"/>')}
${fld('bRef', 'Leitweg-ID / Buyer Ref', '<input id="bRef" value="04011000-12345-03"/>')}
${fld('itemDesc', 'Line Item Description', '<input id="itemDesc" value="Technical Compliance Consulting"/>')}
${fld('itemQty', 'Quantity', '<input id="itemQty" type="number" value="8"/>')}
${fld('itemPrice', 'Unit Price (EUR)', '<input id="itemPrice" type="number" value="125"/>')}
</div><div class="row"><button type="button" class="pri" data-operation onclick="runTool(this,genInv)">Generate and check draft</button><button type="button" data-output onclick="dlXml()">${IC.dl}Download XML</button><button type="button" data-output onclick="dlDatev()">${IC.dl}invoice review CSV</button></div>
<pre id="out">Click "Generate and check draft" to check the invoice draft.</pre></div>`,
    script: `let lastXml='',lastCsv='';const $=id=>document.getElementById(id);
const vatInput=$('vatIn'), standardRate=vatInput.value;
function syncTax(){
  vatInput.disabled=$('taxIn').value!=='standard';
  if(vatInput.disabled){if(vatInput.value!=='0')vatInput.dataset.last=vatInput.value;vatInput.value='0';}
  else if(vatInput.value==='0')vatInput.value=vatInput.dataset.last||standardRate;
}
$('taxIn').addEventListener('change',syncTax);syncTax();
async function genInv(){lastXml='';lastCsv='';$('out').textContent='Generating & self-validating EN 16931 XML…';const body={format:$('fmtIn').value,taxScheme:$('taxIn').value,vatRatePct:$('taxIn').value==='standard'?$('vatIn').value:0,invoiceNumber:$('numIn').value,issueDate:$('dtIn').value,sellerName:$('sName').value,sellerVat:$('sVat').value,sellerIban:$('sIban').value,buyerName:$('bName').value,buyerReference:$('bRef').value,items:[{description:$('itemDesc').value,qty:$('itemQty').value,unitPrice:$('itemPrice').value}]};
const r=await toolRequest('/v1/einvoice-generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json();const d=j?.data?.[0];if(!d){$('out').textContent=JSON.stringify(j,null,2);return;}
lastXml=d.xml||'';lastCsv=d.invoice_review_csv||'';$('out').textContent='Selected invoice checks passed: '+d.draft_checks_passed+' | Net: '+d.totals.net+' | Tax: '+d.totals.tax+' | Gross: '+d.totals.gross+' '+d.totals.currency+'\\n\\n'+[d.validation_scope,...(d.validation_warnings||[]),...(d.validation_errors||[])].filter(Boolean).join('\\n')+'\\n'+lastXml;utToast(d.draft_checks_passed?'Generated draft. Check amounts before use.':'Validation failed. Review the errors.',d.draft_checks_passed?'ok':'bad');}
function dlXml(){if(lastXml)dlBlob(lastXml,'application/xml',($('numIn').value||'invoice')+'.xml');else utToast('Generate XML first','bad');}
function dlDatev(){if(lastCsv)dlBlob(lastCsv,'text/csv','invoice-review.csv');else utToast('Generate XML first','bad');}`,
    ogSub: `${brandTag} · EN 16931 UBL/CII · § 19 UStG & FR Art. 293 B`,
  };
}

export const GAP_TOOLS_RAW = [
  ['/eudr-csv-kml-converter', {
    path: '/eudr-csv-kml-converter', lang: 'en', cat: 'EUDR', hub: 'EUDR CSV/KML Converter', kw: 'eudr csv kml geojson traces converter',
    nav: [['/eudr-geojson-validator', 'GeoJSON Validator'], ['/ucp-leaderboard', 'UCP Leaderboard']],
    title: 'Free EUDR CSV & KML to TRACES-NT GeoJSON Converter & Auto-Repairer (Dec 2026) | EuroCompliance Studio',
    desc: 'Convert smallholder CSV/Excel lat-lon tables and Google Earth KML files into valid EU EUDR TRACES-NT GeoJSON. Auto-fixes inverted [lat,lon], ISO-3 codes, string Area, holes & CCW winding.',
    h1: 'EUDR CSV / Google Earth KML → TRACES-NT GeoJSON Converter',
    sub: 'Paste or upload smallholder <strong>CSV</strong>, <strong>Google Earth KML</strong>, or broken <strong>GeoJSON</strong>. Heals inverted <code>[lat,lon]</code>, ISO-3 codes (<code>COL→CO</code>), string <code>Area</code>, holes, and RFC 7946 CCW winding.',
    body: `<div class="card"><div class="dropzone"><div class="row">${IC.upload}<input type="file" id="fIn" accept=".csv,.kml,.geojson,.json,.txt" onchange="readIn(this,'rawIn')" aria-label="Upload CSV KML or GeoJSON"/></div><span class="mut">CSV, Google Earth KML, or GeoJSON</span></div>${fld('rawIn', 'Plot coordinates (CSV, KML, or GeoJSON)', `<textarea id="rawIn">${escHtml(SAMPLE_EUDR)}</textarea>`)}<div class="row" style="margin-top:12px"><button type="button" class="pri" data-operation onclick="runTool(this,runConv)">Convert &amp; Repair for TRACES-NT</button><button type="button" data-output onclick="dlGeo()">${IC.dl}Download Repaired .geojson</button></div><pre id="out">Click "Convert &amp; Repair for TRACES-NT"…</pre></div>`,
    script: `let lastGeo=null;async function runConv(){const out=document.getElementById('out');out.textContent='Converting & validating against EU TRACES-NT rules…';const r=await toolRequest('/v1/compliance-validate?mode=eudr',{method:'POST',body:document.getElementById('rawIn').value});const j=await r.json();const d=j?.data?.[0];if(!d){out.textContent=JSON.stringify(j,null,2);return;}lastGeo=d.repaired_geojson||null;out.textContent=JSON.stringify({errors:d.errors,source_format:d.source_format,feature_count:d.feature_count,total_area_ha:d.total_area_ha,pre_fixes_applied:d.pre_fixes_applied,diagnostics:d.diagnostics,repaired_geojson:d.repaired_geojson},null,2);utToast(lastGeo?'Converted '+d.feature_count+' plot(s)':'Review the input errors',lastGeo?'ok':'bad');}function dlGeo(){if(lastGeo)dlBlob(JSON.stringify(lastGeo,null,2),'application/geo+json','traces_nt_repaired.geojson');else utToast('Convert coordinates first','bad');}`,
  }],
  ['/bfsg-statement-generator', {
    path: '/bfsg-statement-generator', lang: 'en', cat: 'A11y', hub: 'BFSG/EAA Statement Gen', kw: 'bfsg eaa accessibility statement barrierefreiheit',
    nav: [['/bfsg-accessibility-check', 'BFSG Site Scanner']],
    title: 'Free EU EAA & German BFSG Accessibility Statement Generator (EN/DE/FR/ES) | EuroCompliance Studio',
    desc: 'Scan your website live and instantly generate a localized EU EAA & German BFSG Barrierefreiheitserklärung in HTML and Markdown — zero signup, zero storage.',
    h1: 'EU EAA &amp; German BFSG Accessibility Statement Generator',
    sub: 'Scans your live website for WCAG 2.1 AA / BFSG baseline issues (alt text, form labels, HTML lang, landmarks, H1) and drafts a localized statement in <strong>DE, EN, FR, or ES</strong>.',
    body: `<div class="card"><div class="fgrid">${fld('uIn', 'Website URL', '<input id="uIn" value="https://eurocompliancestudio.com" placeholder="https://yourstore.com"/>')}${fld('cIn', 'Company Legal Name', '<input id="cIn" value="MusterShop GmbH"/>')}${fld('eIn', 'Accessibility Contact Email', '<input id="eIn" value="accessibility@yourstore.com"/>')}${fld('lIn', 'Statement Language', '<select id="lIn"><option value="de">Deutsch (BFSG)</option><option value="en">English (EU EAA)</option><option value="fr">Français (RGAA/EAA)</option><option value="es">Español (EAA)</option></select>')}</div><div class="row"><button type="button" class="pri" data-operation onclick="runTool(this,genStmt)">Scan &amp; Generate Statement</button><button type="button" data-output onclick="copyTxt(lastHtml,'Copied HTML statement')">${IC.copy}Copy HTML</button></div><pre id="out">Enter your store URL and click "Scan &amp; Generate Statement"…</pre></div>`,
    script: `let lastHtml='';const $=id=>document.getElementById(id);async function genStmt(){$('out').textContent='Scanning live site & drafting statutory accessibility statement…';const qs=new URLSearchParams({url:$('uIn').value,company:$('cIn').value,email:$('eIn').value,lang:$('lIn').value});const r=await toolRequest('/v1/bfsg-statement?'+qs);const j=await r.json();const d=j?.data?.[0];if(!d||d.blocked_ssrf){$('out').textContent=JSON.stringify(j,null,2);return;}lastHtml=d.statement_html||'';$('out').textContent='=== MARKDOWN ===\\n\\n'+d.statement_markdown+'\\n\\n=== READY-TO-PASTE HTML ===\\n\\n'+d.statement_html;utToast('Generated BFSG/EAA statement','ok');}`,
  }],
  ['/us-import-duty-calculator', {
    path: '/us-import-duty-calculator', lang: 'en', cat: 'Trade', hub: 'US/UK HTS Duty Calc', kw: 'hts usitc hmrc tariff duty section 301 321',
    nav: [['/us-hts-tariff-checker', 'HTS Tariff Checker'], ['/shopify-hts-csv-sanitizer', 'Shopify HTS CSV']],
    title: 'US and UK base duty calculator | EuroCompliance Studio',
    desc: 'Check commodity codes and estimate base duty on goods from a simple percentage rate.',
    h1: 'Estimate US or UK base duty',
    sub: 'Automatic estimates use a simple US Column 1 general rate from the <a href="https://hts.usitc.gov/">US tariff schedule</a>. For the UK, find the code and enter a percentage from the <a href="https://www.trade-tariff.service.gov.uk/">UK Trade Tariff</a>. Estimates exclude preferences, additional duties, taxes and fees.',
    body: `<div class="spec-split"><div class="card"><div class="fgrid">
${fld('hIn', '10-digit code or keyword', '<input id="hIn" value="8471.30.0100" placeholder="10-digit code or keyword"/>')}
${fld('vIn', 'Goods excluding shipping (USD)', '<input id="vIn" type="number" min="0.01" step="0.01" value="3500"/>')}
${fld('fIn', 'Freight and insurance to border (USD)', '<input id="fIn" type="number" min="0" step="0.01" value="250"/>')}
${fld('qIn', 'Units', '<input id="qIn" type="number" min="1" max="1000000" step="1" value="50"/>')}
${fld('oIn', 'Origin country code (two letters)', '<input id="oIn" list="dutyOrigins" value="CN" placeholder="CN" autocomplete="off"/><datalist id="dutyOrigins"><option value="CN">China</option><option value="VN">Vietnam</option><option value="DE">Germany</option><option value="GB">United Kingdom</option><option value="MX">Mexico</option><option value="IN">India</option></datalist>')}
${fld('dIn', 'Destination', '<select id="dIn"><option value="US">United States (USITC)</option><option value="UK">United Kingdom (HMRC)</option></select>')}
${fld('rateIn', 'Scenario rate (%) · required for UK estimates', '<input id="rateIn" type="number" min="0" max="1000" step="0.000001" placeholder="Blank for code lookup"/>')}
</div><div class="row"><button type="button" class="pri" data-operation onclick="runTool(this,calcDuty)">Estimate base duty</button></div></div>
<div class="card tariff-results"><div class="row" style="justify-content:space-between"><strong>Base duty estimate</strong>
<button type="button" class="sm" data-output onclick="copyTxt(document.getElementById('out').textContent,'Copied JSON')">${IC.copy}Copy JSON</button></div>
<div id="dutySummary" aria-live="polite"></div>
<button id="dutyData" class="sm" type="button" aria-controls="out" aria-expanded="false" hidden>Show JSON</button>
<pre id="out">Use a keyword to find codes or enter a 10-digit code to estimate base duty.</pre></div></div>`,
    prependTariffClient: true,
    script: String.raw`
const $=id=>document.getElementById(id);
function showDutyJson(show) {
  $('out').hidden=!show;
  $('dutyData').setAttribute('aria-expanded',String(show));
  $('dutyData').textContent=show?'Hide JSON':'Show JSON';
}
$('dutyData').onclick=()=>showDutyJson($('out').hidden);
function dutySummary(row) {
  const b=row.breakdown_usd, match=row.matched_tariff;
  const manual=row.rate_source==='user_supplied';
  const schedule=manual ? null : row.schedule || match?.schedule || row.alternatives?.[0]?.schedule;
  const source=tariffSource(row.destination,schedule);
  const dated=isDatedEdition(schedule);
  const money=value=>value.toLocaleString('en-US',{style:'currency',currency:'USD'});
  const warnings=(row.hts_validation?.warnings || [])
    .filter(w=>!match?.has_section_301_ch99_note || !w.startsWith('Chapter 99 reference detected.'))
    .filter(w=>!schedule || !w.startsWith('USITC '+schedule.edition+' published '))
    .filter(w=>!dated || !/^(The published edition could not be confirmed|No unique simple rate)/.test(w))
    .filter(w=>!manual || !w.startsWith('User-supplied rate.'))
    .map(w=>'<p class="warn">'+esc(w)+'</p>').join('');
  const disclaimer=[row.valuation_assumption,row.disclaimer].filter(Boolean).map(text=>'<p class="mut">'+esc(text)+'</p>').join('');
  const outsideGeneral=['column_2_origin','unsupported_origin'].includes(row.estimate_status);
  if (!row.estimate_available || dated) {
    const candidates=[match,...(row.alternatives || [])].map(item=>
      tariffCandidate(outsideGeneral && item ? {...item,general_duty:null} : item)).join('');
    return '<h2>No estimate available</h2>'+source+warnings+
      (candidates ? '<strong>Candidate classifications</strong>'+candidates : '<p>No matching codes in this schedule. Try a shorter keyword or check the code.</p>')+disclaimer;
  }
  if (!b || ![b.base_duty_usd,b.customs_basis_usd,b.applied_base_rate_pct,b.subtotal_usd].every(Number.isFinite)) {
    throw new Error('Incomplete estimate. Check the official schedule and retry.');
  }
  return (manual ? '<p class="warn">Scenario using your rate. The code and rate have not been verified.</p>' : '')+
    '<div class="duty-value">'+money(b.base_duty_usd)+'</div>'+
    '<dl><dt>Calculation basis</dt><dd>'+money(b.customs_basis_usd)+'</dd>'+
    '<dt>'+(manual ? 'Your rate' : 'Column 1 general rate')+'</dt><dd>'+b.applied_base_rate_pct+'%</dd>'+
    '<dt>Goods, freight, insurance and base duty</dt><dd>'+money(b.subtotal_usd)+'</dd></dl>'+
    warnings+tariffCandidate(match)+source+disclaimer;
}
async function calcDuty() {
  const task=toolTask, out=$('out'), raw=$('hIn').value.trim();
  const field=$('rateIn'), rate=field.value.replace(/^\./,'0.');
  $('dutySummary').replaceChildren();
  $('dutyData').hidden=true;
  out.hidden=false;
  if (field.validity?.badInput || (rate!=='' && (!/^\d+(?:\.\d{1,6})?$/.test(rate) || Number(rate)>1000))) {
    throw new Error('Enter a rate from 0 to 1,000 with up to six decimal places, or clear the field for a code lookup.');
  }
  out.textContent=rate==='' ? 'Checking the tariff schedule…' : 'Calculating with your rate…';
  const qs=new URLSearchParams({
    [/^[0-9. ]+$/.test(raw)?'hts':'keyword']:raw,
    value_usd:$('vIn').value,freight_usd:$('fIn').value,qty:$('qIn').value,
    origin:$('oIn').value,dest:$('dIn').value
  });
  if (rate!=='') qs.set('base_rate_pct',rate);
  const response=await toolRequest('/v1/import-duty-calc?'+qs);
  const row=(await response.json()).data[0];
  if (task!==toolTask) return;
  $('dutySummary').innerHTML=dutySummary(row);
  $('dutyData').hidden=false;
  showDutyJson(false);
  out.textContent=JSON.stringify(row,null,2);
  utToast(row.estimate_available?'Base duty estimate ready':'Check the tariff code and rate',row.estimate_available?'ok':'bad');
}`,
  }],
  ['/zugferd-pdf-extractor', {
    path: '/zugferd-pdf-extractor', lang: 'en', cat: 'Invoice', hub: 'ZUGFeRD PDF Extractor', kw: 'zugferd factur-x pdf extractor xml datev',
    nav: [['/xrechnung-viewer', 'XRechnung Viewer'], ['/factur-x-validateur', 'Factur-X FR']],
    title: 'Free ZUGFeRD & Factur-X Hybrid PDF XML Extractor + Printable Viewer (Zero Upload) | EuroCompliance Studio',
    desc: 'Extract embedded Factur-X / ZUGFeRD XML from PDF/A-3 files 100% locally in-browser (DecompressionStream), validate EN 16931, print a clean invoice & export invoice review CSV.',
    h1: 'ZUGFeRD / Factur-X Hybrid PDF XML Extractor &amp; Viewer',
    sub: 'Extracts embedded <code>factur-x.xml</code> / <code>zugferd-invoice.xml</code> streams directly from PDF/A-3 files <strong>100% locally in your browser</strong> (zero upload for PDF bytes!), sends extracted XML to the server for selected checks, and prepares a review CSV for review.',
    body: `<div class="card no-print"><div class="dropzone"><div class="row">${IC.upload}<input type="file" id="pdfIn" accept=".pdf,.xml" onchange="handleDropFile(this)" aria-label="Select ZUGFeRD PDF or XML"/></div><span id="status" class="mut">Select any ZUGFeRD / Factur-X PDF or raw XRechnung XML…</span></div>${fld('xmlBox', 'Extracted or pasted XML', '<textarea id="xmlBox" placeholder="Extracted XML appears here (or paste raw UBL/CII XML directly)…"></textarea>')}<div class="row" style="margin-top:12px"><button type="button" class="pri" data-operation onclick="runTool(this,validateExtracted)">Validate Extracted XML</button><button type="button" data-output onclick="window.print()">Print / Save PDF</button><button type="button" data-output onclick="dlXml()">${IC.dl}Download XML</button><button type="button" data-output onclick="dlDatev()">${IC.dl}review CSV</button></div></div><div id="preview"></div><pre id="rawOut" class="no-print">Validation output appears here…</pre>`,
    script: `let lastXml='',lastDatev='';const $=id=>document.getElementById(id);
async function inflateBytes(u8){if(typeof DecompressionStream==='undefined')return null;for(const fmt of ['deflate','deflate-raw']){try{const ds=new DecompressionStream(fmt);const w=ds.writable.getWriter();w.write(u8);w.close();return new TextDecoder('utf-8',{fatal:false}).decode(await new Response(ds.readable).arrayBuffer());}catch{}}return null;}
async function extractXmlFromPdfBytes(buf){const u8=new Uint8Array(buf),latin=new TextDecoder('latin1').decode(u8);const d=latin.match(/<\\?xml[\\s\\S]{20,250000}?(?:CrossIndustryInvoice|Invoice)>/i);if(d)return d[0];let pos=0;while(pos<latin.length){const s=latin.indexOf('stream',pos);if(s<0)break;let st=s+6;if(latin[st]==='\\r'&&latin[st+1]==='\\n')st+=2;else if(latin[st]==='\\n'||latin[st]==='\\r')st+=1;const e=latin.indexOf('endstream',st);if(e<0)break;const txt=await inflateBytes(u8.subarray(st,e));if(txt&&/CrossIndustryInvoice|urn:oasis:names:specification:ubl|EN16931|factur-x|zugferd/i.test(txt)){const i0=txt.indexOf('<');return i0>=0?txt.slice(i0).trim():txt.trim();}pos=e+9;}return '';}
async function handleDropFile(el){const f=el.files?.[0];if(!f)return;$('status').textContent='Inspecting '+f.name+' locally in browser…';const buf=await f.arrayBuffer();const xml=/\\.xml$/i.test(f.name)?new TextDecoder('utf-8').decode(buf):await extractXmlFromPdfBytes(buf);if(!xml){$('status').textContent='No embedded Factur-X / ZUGFeRD XML found in '+f.name+'.';utToast('No embedded XML found','bad');return;}lastXml=xml;$('xmlBox').value=xml;$('status').textContent='✓ Extracted '+xml.length+' bytes locally from '+f.name;const opBtn=document.querySelector('[data-operation]');if(opBtn)await runTool(opBtn,validateExtracted);else await validateExtracted();}
async function validateExtracted(){const xml=$('xmlBox').value.trim();if(!xml)return;lastXml=xml;const r=await toolRequest('/v1/compliance-validate?mode=einvoice',{method:'POST',body:xml});const j=await r.json();const d=j?.data?.[0];$('rawOut').textContent=JSON.stringify(d||j,null,2);if(!d?.invoice)return;lastDatev=d.invoice_review_csv||'';const inv=d.invoice;$('preview').innerHTML='<div class="inv-paper"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px"><div><h2 style="margin:0;color:#0f172a">'+esc(inv.seller_name||'Seller')+'</h2><div>VAT: '+esc(inv.seller_vat||'-')+'</div></div><div style="text-align:right"><strong style="font-size:18px">INVOICE '+esc(inv.invoice_number||'-')+'</strong><div>Date: '+esc(inv.issue_date||'-')+'</div><div>Status: <strong style="color:'+(d.valid?'#047857':'#dc2626')+'">'+(d.valid?'Selected checks passed':'ERRORS FOUND')+'</strong></div></div></div><hr style="border:0;border-top:1px solid #cbd5e1;margin:14px 0"/><div><strong>Bill To:</strong> '+esc(inv.buyer_name||'-')+' · Ref: '+esc(inv.buyer_reference||'-')+'</div><div class="tbl-wrap"><table><thead><tr><th>Net Amount</th><th>VAT / Tax</th><th>Gross Payable</th><th>IBAN</th></tr></thead><tbody><tr><td>'+esc(inv.net_total)+' '+esc(inv.currency)+'</td><td>'+esc(inv.tax_total)+' '+esc(inv.currency)+'</td><td><strong>'+esc(inv.gross_total)+' '+esc(inv.currency)+'</strong></td><td>'+esc(inv.iban||'-')+'</td></tr></tbody></table></div></div>';utToast(d.valid?'Invoice XML validated':'Validation found errors',d.valid?'ok':'bad');}
function dlXml(){if(lastXml)dlBlob(lastXml,'application/xml','extracted_einvoice.xml');else utToast('Extract XML first','bad');}function dlDatev(){if(lastDatev)dlBlob(lastDatev,'text/csv','invoice-review.csv');else utToast('Validate XML first','bad');}`,
  }],
  ['/woocommerce-ucp-generator', {
    path: '/woocommerce-ucp-generator', lang: 'en', cat: 'UCP', hub: 'WooCommerce UCP Plugin', kw: 'woocommerce wordpress plugin ucp product catalog discovery store api agents.md nextjs custom magento',
    nav: [['/ucp-validator', 'UCP Validator'], ['/ucp-leaderboard', 'UCP Leaderboard']],
    title: 'WooCommerce & custom UCP profile templates | EuroCompliance Studio',
    desc: 'Install a filtered WooCommerce product index or prepare a manual UCP catalog profile. Preview the JSON and check visibility before publishing.',
    h1: 'WooCommerce &amp; custom UCP profiles',
    sub: 'Help assistants find your <strong>public products</strong>. Preview the profile before installing. Checkout and payment stay with your store.',
    body: `<div class="spec-split">
<form id="wooForm" class="card" action="/v1/woo-ucp-pack" method="get">
  <h2 style="margin-top:0">Store details</h2>
  ${fld('pIn', 'Store platform', '<select id="pIn" name="platform" style="margin-bottom:14px"><option value="woocommerce">WooCommerce plugin</option><option value="manual">WooCommerce Store API (manual)</option><option value="nextjs">Next.js / Headless</option><option value="magento">Magento / Adobe Commerce</option><option value="custom">Custom / Nginx</option></select>')}
  ${fld('uIn', 'Public HTTPS origin', '<input id="uIn" name="url" type="url" placeholder="https://shop.example.com" required maxlength="253" aria-describedby="wooUrlHint" autocapitalize="off" spellcheck="false"/>')}
  <p class="mut" id="wooUrlHint" style="margin:5px 0 14px">Use the store homepage without a path, credentials or query string.</p>
  ${fld('nIn', 'Public store name', '<input id="nIn" name="name" placeholder="Example Store" required maxlength="120"/>')}
  <div class="row" style="margin-top:16px">
    <button class="pri" id="wooRun" data-operation type="submit">Generate template</button>
    <a class="btn" id="wooPlugin" href="/downloads/ultrathink-google-ucp-geo.zip" download="ultrathink-google-ucp-geo.zip">${IC.dl}Plugin ZIP</a>
  </div>
  <div class="box">
    <div id="wooScope">
      <h3 id="catalog-index">What the plugin publishes</h3>
      <p style="font-size:14px;margin:0">Version 1.2 lists up to 50 visible products in <code>llms.txt</code> and a public JSON index. It pauses during Coming Soon mode. Check the results while signed out.</p>
      <details style="margin-top:10px"><summary style="cursor:pointer">Setup and API details</summary>
        <p>Use HTTPS and pretty permalinks. Check for existing discovery files. In WordPress, go to Plugins → Add Plugin → Upload Plugin, select the ZIP and activate it. Replace any older copy before activating.</p>
        <p style="overflow-wrap:anywhere"><code>GET /ultrathink/v1/products</code> returns a JSON array of product IDs, names and permalinks. A failed lookup returns 503. The plugin leaves the WooCommerce Store API unchanged.</p>
        <a href="/downloads/ultrathink-google-ucp-geo.php" download>Review PHP source</a> · <a href="/schemas/woocommerce-index.json">JSON schema</a>
      </details>
    </div>
    <div id="manualScope" hidden>
      <h3>Check your Store API first</h3>
      <p style="margin:0">The public Store API can include hidden and password-protected product names. Review its response while signed out before sharing this endpoint.</p>
    </div>
    <div id="merchantScope" hidden>
      <h3>Merchant example</h3>
      <p style="font-size:14px;margin:0">Use this example only with a UCP-compatible service. Remove unsupported capabilities and test each endpoint before publishing.</p>
    </div>
    <p class="mut" style="margin-bottom:0">Only enter public details. This service receives the store origin, name and platform. It makes no changes to your store.</p>
  </div>
</form>
<section class="card" aria-labelledby="wooTitle">
  <h2 id="wooTitle" style="margin-top:0">Catalog profile</h2>
  <p id="out" role="status" style="margin:0 0 14px;overflow-wrap:anywhere">Generate a template to review the JSON and installation files.</p>
  <div class="row">
    <button type="button" class="sm" id="wooCopy" data-output disabled>${IC.copy}Copy JSON</button>
    <button type="button" class="sm" id="wooDownload" data-output disabled>${IC.dl}Download JSON</button>
  </div>
  <div id="wooFiles" hidden style="overflow-wrap:anywhere">
    <p id="wooNote" style="font-size:14px"></p>
    <p id="catalogPath" class="mut"></p>
    <pre id="wooJson" tabindex="0" aria-label="Profile JSON" style="max-height:300px"></pre>
    <div id="manualFiles"><h3 style="margin-top:18px">Installation files</h3>
    <p style="font-size:14px;margin:0 0 12px">Choose one way to serve <code>/.well-known/ucp</code>. For a manual setup, save the reviewed JSON as <code>.well-known/ucp.json</code> and check the server path.</p>
    ${[['wordpress_functions_php', 'WordPress router'], ['nginx_location_block', 'Nginx location'], ['agents_md', 'agents.md'], ['robots_txt_snippet', 'robots.txt snippet']].map(([id, name]) =>
      `<details style="border-top:1px solid var(--line)"><summary style="padding:12px 0;cursor:pointer">${name}</summary><pre tabindex="0" aria-label="${name}" id="${id}" style="margin:0 0 12px;max-height:255px"></pre></details>`).join('')}</div>
  </div>
</section></div>`,
    script: String.raw`const $=id=>document.getElementById(id);
const sections=['wordpress_functions_php','nginx_location_block','agents_md','robots_txt_snippet'];
function clearWoo(){
  const plugin=$('pIn').value==='woocommerce', manual=$('pIn').value==='manual';
  const woo=plugin||manual;
  $('manualScope').hidden=!manual;
  $('manualFiles').hidden=plugin;
  $('wooTitle').textContent=woo?'Catalog profile':'Merchant profile example';
  $('wooPlugin').hidden=$('wooScope').hidden=!plugin;
  $('merchantScope').hidden=woo;
  $('wordpress_functions_php').closest('details').hidden=!woo;
  $('catalogPath').textContent='';
  $('wooFiles').hidden=true;
  for (const id of ['wooJson','wooNote',...sections]) $(id).textContent='';
  document.querySelectorAll('#wooFiles details').forEach(el=>el.open=false);
}
async function genUcp(){
  clearWoo();
  $('out').textContent='Preparing the profile…';
  const url=$('uIn').value.trim(), name=$('nIn').value.trim();
  if (!/^https:\/\/[^\/\\?#@\s]+\/?$/i.test(url)) throw new Error('Enter only an HTTPS origin, such as https://shop.example.com.');
  if (!name) throw new Error('Enter the public store name.');
  const selection=$('pIn').value, plugin=selection==='woocommerce';
  const platform=selection==='manual'?'woocommerce':selection, woo=platform==='woocommerce';
  const servicePath=plugin?'/ultrathink/v1':'/wp-json/wc/store/v1';
  const qs=new URLSearchParams({url,name,platform});
  const response=await toolRequest('/v1/woo-ucp-pack?'+qs,{cache:'no-store'});
  const d=(await response.json()).data[0];
  const profile=plugin?d.plugin_manifest:d.ucp_manifest;
  const catalog=profile?.ucp?.services?.['com.eurocompliancestudio.woocommerce']?.[0];
  const capabilities=profile?.ucp?.capabilities;
  if (d.profile_scope!==(woo?'woocommerce_catalog':'merchant_example') || d.platform!==platform ||
      d.store_url!==new URL(url).origin || !profile?.ucp?.services || !d.installation_note ||
      sections.some(k=>typeof d[k]!=='string') ||
      (woo && (catalog?.endpoint!==d.store_url+servicePath ||
        !capabilities?.['com.eurocompliancestudio.woocommerce.catalog']?.length ||
        Object.keys(capabilities).some(k=>k.startsWith('dev.ucp.shopping.'))))) {
    throw new Error('No matching template was available. Try again later.');
  }
  if(woo) $('catalogPath').textContent='Public products · '+d.store_url+servicePath+'/products';
  $('wooJson').textContent=JSON.stringify(profile,null,2);
  $('wooNote').textContent=plugin?'The ZIP serves this profile automatically. Keep the JSON as a preview.':d.installation_note;
  if(!plugin) for (const id of sections) $(id).textContent=d[id];
  $('wooFiles').hidden=false;
  $('out').textContent='Review the draft for '+d.store_url+' before installing.';
}
$('wooForm').addEventListener('input',clearWoo);
clearWoo();
window.addEventListener('pageshow',event=>{if(event.persisted) resetTask();clearWoo();});
$('wooForm').addEventListener('submit',event=>{
  event.preventDefault();
  const start=window.scrollY;
  const current=runTool($('wooRun'),genUcp);
  const task=toolTask;
  current.then(()=>{
    const out=$('out');
    if (task && !task.controller.signal.aborted && !toolTask && Math.abs(start-window.scrollY)<12 &&
        out.getBoundingClientRect().top>innerHeight-110) out.scrollIntoView({block:'center'});
  });
});
$('wooCopy').onclick=()=>copyTxt($('wooJson').textContent,'Copied profile JSON');
$('wooDownload').onclick=()=>dlBlob($('wooJson').textContent,'application/json','ucp.json');`,
  }],
  ['/eu-gpsr-safety-generator', {
    path: '/eu-gpsr-safety-generator', lang: 'en', cat: 'EU', hub: 'EU GPSR Safety Block', kw: 'gpsr shopify liquid safety responsible person eu',
    nav: [['/gpsr-recall-checker', 'Live GTIN Recalls']],
    title: 'Free EU GPSR Storefront Safety Block & Shopify Liquid Generator (Reg. 2023/988) | EuroCompliance Studio',
    desc: 'Generate EU GPSR Article 19 manufacturer, EU Responsible Person & product safety warning blocks in HTML, Shopify Liquid, and Markdown — zero signup.',
    h1: 'EU GPSR Storefront Safety Block &amp; Shopify Liquid Generator',
    sub: 'Generate clean <strong>EU GPSR Art. 19</strong> product safety disclosures (Manufacturer + EU Responsible Person + Warnings) as copy-paste <strong>HTML</strong>, <strong>Shopify Liquid</strong>, and <strong>Markdown</strong>.',
    body: `<div class="card"><p class="mut">Example values are provided for testing. Replace them with your records before use.</p><div class="fgrid">${fld('pName', 'Product Name', '<input id="pName" value="Ceramic Travel Mug 350ml"/>')}${fld('pSku', 'SKU', '<input id="pSku" value="MUG-350-BLK"/>')}${fld('pGtin', 'GTIN / EAN Barcode', '<input id="pGtin" value="3256220001236"/>')}${fld('mName', 'Manufacturer Name', '<input id="mName" value="Acme Goods LLC"/>')}${fld('mAddr', 'Manufacturer Address', '<input id="mAddr" value="100 Main St, Austin, TX 78701, USA"/>')}${fld('mMail', 'Manufacturer Email', '<input id="mMail" value="safety@acmegoods.example"/>')}${fld('rName', 'EU Responsible Person', '<input id="rName" value="EU Compliance Rep GmbH"/>')}${fld('rAddr', 'EU RP Street Address', '<input id="rAddr" value="Friedrichstrasse 123, 10117 Berlin, Germany"/>')}${fld('rMail', 'EU RP Email', '<input id="rMail" value="gpsr@eurep.example"/>')}</div>${fld('pWarn', 'Product Safety Warnings', '<textarea id="pWarn" style="min-height:76px">Wash before first use. Not microwave safe. Keep hot liquids away from children.</textarea>')}<div class="row" style="margin-top:12px"><button type="button" class="pri" data-operation onclick="runTool(this,genGpsr)">Generate GPSR HTML &amp; Liquid</button><button type="button" data-output onclick="copyTxt(lastLiq,'Copied Shopify Liquid')">${IC.copy}Copy Shopify Liquid</button></div><pre id="out">Click "Generate GPSR HTML &amp; Liquid"…</pre></div>`,
    script: `let lastLiq='';const $=id=>document.getElementById(id);async function genGpsr(){const body={productName:$('pName').value,sku:$('pSku').value,gtin:$('pGtin').value,manufacturerName:$('mName').value,manufacturerAddress:$('mAddr').value,manufacturerEmail:$('mMail').value,euRpName:$('rName').value,euRpAddress:$('rAddr').value,euRpEmail:$('rMail').value,warnings:$('pWarn').value};const r=await toolRequest('/v1/gpsr-generator',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json();const d=j?.data?.[0];if(!d){$('out').textContent=JSON.stringify(j,null,2);return;}lastLiq=d.snippet_shopify_liquid||'';if(!d.compliant_checklist){$('out').textContent=(d.missing_fields||[]).join('\\n')||'Incomplete safety information.';utToast('Check required safety information','bad');return;}$('out').textContent='=== SHOPIFY LIQUID ===\\n'+d.snippet_shopify_liquid+'\\n\\n=== UNIVERSAL HTML ===\\n'+d.snippet_html+'\\n\\n=== MARKDOWN ===\\n'+d.snippet_markdown+'\\n\\nRecall Check API: '+d.recall_check_url;utToast('Generated EU GPSR disclosure pack','ok');}`,
  }],
  ['/shopify-hts-csv-sanitizer', {
    path: '/shopify-hts-csv-sanitizer', lang: 'en', cat: 'Trade', hub: 'Shopify HTS CSV Fixer', kw: 'shopify csv hts zero strip sanitizer bulk',
    nav: [['/us-import-duty-calculator', 'US Duty Calculator']],
    title: 'Free Shopify Bulk CSV 10-Digit HTS Code Sanitizer & Zero-Strip Fixer | EuroCompliance Studio',
    desc: 'Upload Shopify products_export.csv to detect & auto-fix Excel stripped leading zeros (9-digit HTS -> 10-digit) and flag 6-digit truncated HS codes before US CBP errors hit checkout.',
    h1: 'Shopify Bulk <code>products_export.csv</code> 10-Digit HTS Sanitizer',
    sub: 'Excel silently strips leading zeros from 10-digit HTS codes (<code>0420.22.2150 → 420222150</code>) and truncates to 6 digits. Audit &amp; auto-restore clean 10-digit HTS codes in one click.',
    body: `<div class="card"><div class="dropzone"><div class="row">${IC.upload}<input type="file" accept=".csv,.txt" onchange="readIn(this,'csvIn')" aria-label="Upload Shopify CSV"/></div><span class="mut">Shopify products_export.csv</span></div>${fld('csvIn', 'Shopify CSV content', `<textarea id="csvIn">${escHtml(SAMPLE_SHOPIFY_HTS)}</textarea>`)}<div class="row" style="margin-top:12px"><button type="button" class="pri" data-operation onclick="runTool(this,runAudit)">Audit &amp; Sanitize HTS CSV</button><button type="button" data-output onclick="if(cleanCsv)dlBlob(cleanCsv,'text/csv','shopify_hts_review.csv');else utToast('Audit CSV first','bad')">${IC.dl}Download Clean CSV</button></div><pre id="out">Click "Audit &amp; Sanitize HTS CSV"…</pre></div>`,
    script: `let cleanCsv='';const $=id=>document.getElementById(id);async function runAudit(){const r=await toolRequest('/v1/hts-csv-audit',{method:'POST',body:$('csvIn').value});const j=await r.json();const d=j?.data?.[0];if(!d){$('out').textContent=JSON.stringify(j,null,2);return;}cleanCsv=d.sanitized_csv||'';$('out').textContent=JSON.stringify({rows_checked:d.rows_checked,valid_10_digit_count:d.valid_10_digit_count,auto_fixed_zero_strips:d.auto_fixed_zero_strips,truncated_6_digit_count:d.truncated_6_digit_count,missing_hts_count:d.missing_hts_count,issues:d.issues},null,2);utToast('Audited '+d.rows_checked+' CSV rows','ok');}`,
  }],
  ['/eudr-deforestation-check', {
    path: '/eudr-deforestation-check', lang: 'en', cat: 'EUDR', hub: 'EUDR Sentinel-2 Pre-Screen', kw: 'eudr sentinel-2 satellite deforestation traces dds',
    nav: [['/eudr-csv-kml-converter', 'CSV/KML Converter']],
    title: 'Free EUDR Post-2020 Copernicus Sentinel-2 Deforestation Pre-Screen & DDS XML | EuroCompliance Studio',
    desc: 'Verify farm CSV, KML, or GeoJSON plots against live Copernicus Sentinel-2 (2020 EUDR cutoff vs 2026) STAC scenes, sovereign GPS country check, EU 2025/1093 risk tier & TRACES-NT DDS XML.',
    h1: 'EUDR Post-2020 Sentinel-2 Deforestation Pre-Screen &amp; DDS XML',
    sub: 'Cross-checks farm CSV, KML, or GeoJSON coordinates against live <strong>Copernicus Sentinel-2 L2A (2020 cutoff vs 2026)</strong> scenes, sovereign GPS country boundaries, and <strong>EU 2025/1093 Risk Tier</strong>.',
    body: `<div class="card"><div class="fgrid">${fld('opIn', 'EU Operator Name', '<input id="opIn" value="EuroCoffee Import GmbH"/>')}${fld('comIn', 'EUDR Commodity', '<select id="comIn"><option value="coffee">Coffee</option><option value="cocoa">Cocoa</option><option value="soy">Soy</option><option value="palm_oil">Palm Oil</option><option value="rubber">Rubber</option><option value="wood">Wood / Timber</option><option value="cattle">Cattle</option></select>')}</div>${fld('geoIn', 'Farm Plot CSV / KML / GeoJSON', `<textarea id="geoIn">${escHtml(SAMPLE_FOREST)}</textarea>`)}<div class="row" style="margin-top:12px"><button type="button" class="pri" data-operation onclick="runTool(this,runScreen)">Run Sentinel-2 Pre-Screen</button><button type="button" data-output onclick="if(lastXml)dlBlob(lastXml,'application/xml','traces_nt_dds_stub.xml');else utToast('Run pre-screen first','bad')">${IC.dl}Download DDS XML Stub</button></div><pre id="out">Click "Run Sentinel-2 Pre-Screen"…</pre></div>`,
    script: `let lastXml='';const $=id=>document.getElementById(id);async function runScreen(){$('out').textContent='Querying live Copernicus Sentinel-2 STAC (2020 vs 2026) & sovereign boundaries…';const qs=new URLSearchParams({commodity:$('comIn').value,operator:$('opIn').value});const r=await toolRequest('/v1/eudr-forest-risk?'+qs,{method:'POST',body:$('geoIn').value});const j=await r.json();const d=j?.data?.[0];lastXml=d?.traces_dds_xml_stub||'';$('out').textContent=JSON.stringify(d||j,null,2);utToast('Sentinel-2 pre-screen complete','ok');}`,
  }],
  ['/eu-cbam-xml-builder', {
    path: '/eu-cbam-xml-builder', lang: 'en', cat: 'EU', hub: 'EU CBAM XML Builder', kw: 'cbam carbon border xml steel aluminum cement',
    nav: [['/us-import-duty-calculator', 'US/UK HTS Duty Calc']],
    title: 'Free EU CBAM Carbon Border Emissions Calculator & Quarterly XML Builder (2026) | EuroCompliance Studio',
    desc: 'Verify EU CBAM Annex I CN-code scope (steel, aluminum, cement, fertilizers, hydrogen), compute direct & indirect embedded emissions (tCO2e), estimate CBAM cost & export CBAM XML.',
    h1: 'EU CBAM Carbon Border Emissions &amp; Quarterly XML Builder',
    sub: 'Checks 8-digit CN codes against <strong>EU CBAM Annex I</strong>, calculates embedded tCO₂e emissions &amp; certificate cost exposure, and builds ready-to-validate CBAM XML.',
    body: `<div class="card"><p class="mut">Example values are provided for testing. Replace them with your records before use.</p><div class="fgrid">${fld('cnIn', '8-Digit CN Code', '<input id="cnIn" value="72085120"/>')}${fld('mIn', 'Net Mass (Tonnes)', '<input id="mIn" type="number" value="40"/>')}${fld('ccIn', 'Origin Country (ISO-2)', '<input id="ccIn" value="TR"/>')}${fld('importerIn', 'Importer name', '<input id="importerIn" placeholder="Registered legal name"/>')}${fld('periodIn', 'Reporting quarter', '<input id="periodIn" placeholder="YYYY-Q1 to YYYY-Q4"/>')}${fld('eoriIn', 'EU Importer EORI', '<input id="eoriIn" value="DE123456789012345"/>')}${fld('etsIn', 'EU ETS Ref Price (€/t)', '<input id="etsIn" type="number" value="75"/>')}</div><div class="row"><button type="button" class="pri" data-operation onclick="runTool(this,runCbam)">Calculate CBAM &amp; Build XML</button><button type="button" data-output onclick="if(lastCbam)dlBlob(lastCbam,'application/xml','eu_cbam_report.xml');else utToast('Build CBAM XML first','bad')">${IC.dl}Download CBAM XML</button></div><pre id="out">Click "Calculate CBAM &amp; Build XML"…</pre></div>`,
    script: `let lastCbam='';const $=id=>document.getElementById(id);async function runCbam(){const body={cnCode:$('cnIn').value,massTonnes:$('mIn').value,originCountry:$('ccIn').value,importerName:$('importerIn').value,reportingQuarter:$('periodIn').value,importerEori:$('eoriIn').value,euEtsPriceEurPerT:$('etsIn').value};const r=await toolRequest('/v1/cbam-validate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json();const d=j?.data?.[0];if(!d){$('out').textContent=JSON.stringify(j,null,2);return;}lastCbam=d.cbam_quarterly_xml||'';$('out').textContent=JSON.stringify({in_cbam_annex_i_scope:d.in_cbam_annex_i_scope,sector_label:d.sector_label,emissions:d.emissions,warnings:d.warnings},null,2)+'\\n\\n=== CBAM DRAFT ===\\n'+lastCbam;if(!lastCbam){$('out').textContent+='No XML available. Review the warnings.';utToast('Estimate only','bad');}else utToast('CBAM draft calculated','ok');}`,
  }],
  ['/eu-dpp-passport-generator', {
    path: '/eu-dpp-passport-generator', lang: 'en', cat: 'EU', hub: 'EU DPP Passport & GS1 QR', kw: 'dpp espr digital product passport gs1 gtin qr',
    nav: [['/eu-gpsr-safety-generator', 'EU GPSR Generator']],
    title: 'Free EU Digital Product Passport (DPP / ESPR) GS1 Digital Link QR & JSON-LD Generator | EuroCompliance Studio',
    desc: 'Validate GS1 GTIN-13/14 Mod-10 check digits, build GS1 Digital Link QR codes, and generate UNTP/Schema.org EU ESPR Digital Product Passport JSON-LD & Shopify Metafield JSON.',
    h1: 'EU Digital Product Passport (DPP) GS1 &amp; JSON-LD Generator',
    sub: 'Validates GS1 GTIN check digits (Mod-10), constructs a canonical <strong>GS1 Digital Link URI (<code>/01/GTIN/21/SERIAL</code>)</strong>, and outputs UNTP + Schema.org JSON-LD &amp; Shopify Metafield JSON.',
    body: `<div class="card"><p class="mut">Example values are provided for testing. Replace them with your records before use.</p><div class="fgrid">${fld('pIn', 'Product Name', '<input id="pIn" value="EcoCell Li-Ion Battery Pack 48V"/>')}${fld('gIn', 'GS1 GTIN-13 / 14', '<input id="gIn" value="4006381333931"/>')}${fld('sIn', 'Serial Number', '<input id="sIn" value="SN-2026-0042"/>')}${fld('dIn', 'Brand Domain', '<input id="dIn" value="yourstore.com"/>')}${fld('cIn', 'Carbon Footprint (kgCO₂e)', '<input id="cIn" type="number" step="0.1" value="14.2"/>')}${fld('rIn', 'Recycled Content (%)', '<input id="rIn" type="number" value="38"/>')}${fld('repIn', 'Repairability Index (/10)', '<input id="repIn" type="number" step="0.1" value="8.4"/>')}</div><div class="row"><button type="button" class="pri" data-operation onclick="runTool(this,genDpp)">Generate EU DPP Passport</button></div><pre id="out">Click "Generate EU DPP Passport"…</pre></div>`,
    script: `const $=id=>document.getElementById(id);async function genDpp(){const body={productName:$('pIn').value,gtin:$('gIn').value,serial:$('sIn').value,domain:$('dIn').value,carbonFootprintKg:$('cIn').value||undefined,recycledContentPct:$('rIn').value||undefined,repairabilityScore:$('repIn').value||undefined};const r=await toolRequest('/v1/dpp-generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json();$('out').textContent=JSON.stringify(j?.data?.[0]||j,null,2);const ready=!!j.data?.[0]?.passport_json_ld;utToast(ready?'Generated passport draft':'No passport generated. Check the identifier.',ready?'ok':'bad');}`,
  }],
  ['/xrechnung-generator', invoiceGenSpec('/xrechnung-generator', 'de', 'XRECHNUNG 3.0.2', 'Kostenloser XRechnung 3.0.2 & Factur-X Generator (§ 19 UStG Kleinunternehmer) | EuroCompliance Studio', 'Kostenloser XRechnung 3.0.2 &amp; Factur-X Generator (inkl. § 19 UStG)', false)],
  ['/factur-x-generateur', invoiceGenSpec('/factur-x-generateur', 'fr', 'FACTUR-X 1.0', 'Générateur Factur-X EN 16931 Gratuit (Auto-Entrepreneur Art. 293 B & PME) | EuroCompliance Studio', 'Générateur Factur-X &amp; XRechnung EN 16931 Gratuit', true)],
  ['/en16931-invoice-generator', invoiceGenSpec('/en16931-invoice-generator', 'en', 'EN 16931 XML', 'Free XRechnung 3.0.2 & Factur-X EN 16931 XML E-Invoice Generator | EuroCompliance Studio', 'Free XRechnung 3.0.2 &amp; Factur-X EN 16931 XML Generator', false)],
  ['/ai-crawler-analytics-kit', {
    path: '/ai-crawler-analytics-kit', lang: 'en', cat: 'GEO', hub: 'AI Crawler GA4 Kit', kw: 'ga4 ai crawler analytics chatgpt perplexity claude',
    nav: [['/ucp-leaderboard', 'UCP Leaderboard'], ['/compare', 'Brand Battle']],
    title: 'Free AI Shopping & Crawler Attribution Kit (GA4 Regex + Cloudflare Worker) | EuroCompliance Studio',
    desc: 'Track ChatGPT, Perplexity, Claude & Gemini AI shopping referrals and crawler traffic in GA4, Cloudflare Workers & Nginx — 1-click copy-paste attribution kit.',
    h1: 'AI Shopping &amp; Crawler Attribution Kit (GA4 · Cloudflare · Nginx)',
    sub: 'Generate an exact <strong>GA4 Custom Channel Regex</strong>, <strong>Cloudflare Worker AI-Bot Logger</strong>, and <strong>Nginx AI-Crawler Log Filter</strong> for ChatGPT, Perplexity, Claude, and Gemini.',
    body: `<div class="card"><div class="fld" style="max-width:460px"><label for="dIn">Store or site domain</label><div class="row"><input id="dIn" value="yourstore.com" style="flex:1"/><button type="button" class="pri" data-operation onclick="runTool(this,genKit)">Generate Attribution Snippets</button></div></div><pre id="out">Click "Generate Attribution Snippets"…</pre></div>`,
    script: `const $=id=>document.getElementById(id);async function genKit(){const r=await toolRequest('/v1/ai-attribution-kit?domain='+encodeURIComponent($('dIn').value));const j=await r.json();const d=j?.data?.[0];if(!d){$('out').textContent=JSON.stringify(j,null,2);return;}$('out').textContent='=== 1. GA4 CUSTOM CHANNEL REGEX ===\\nChannel Name: '+d.ga4_custom_channel_name+'\\nSource Regex: '+d.ga4_source_regex+'\\n\\n=== 2. CLOUDFLARE WORKER AI LOGGER ===\\n'+d.cloudflare_worker_logger+'\\n\\n=== 3. NGINX AI CRAWLER LOG FILTER ===\\n'+d.nginx_ai_log_filter;utToast('Generated AI attribution kit','ok');}`,
  }],
  ['/cpsc-cpc-generator', {
    path: '/cpsc-cpc-generator', lang: 'en', cat: 'Trade', hub: 'US CPSC CPC Generator', kw: 'cpsc cpc children product certificate tracking label us',
    nav: [['/gpsr-recall-checker', 'Live US/EU Recalls']],
    title: "Free US CPSC Children's Product Certificate (CPC 16 CFR 1110) & Tracking Label Generator | EuroCompliance Studio",
    desc: "Generate compliant 7-element US CPSC Children's Product Certificates (CPC) and CPSIA Sec. 103 tracking labels for Amazon & Shopify kids products.",
    h1: "US CPSC Children's Product Certificate (CPC) &amp; Tracking Label",
    sub: 'Prepare a draft of the 7 <strong>16 CFR Part 1110</strong> CPC sections + a <strong>CPSIA Sec. 103</strong> permanent tracking label for Amazon US &amp; Shopify compliance, zero server storage.',
    body: `<div class="card"><p class="mut">Example values are provided for testing. Replace them with your records before use.</p><div class="fgrid">${fld('pIn', 'Product Name', '<input id="pIn" value="Plush Activity Cube"/>')}${fld('sIn', 'SKU / Model', '<input id="sIn" value="TOY-CUBE-01"/>')}${fld('aIn', 'Age Grade', '<input id="aIn" value="Ages 3+"/>')}${fld('bIn', 'Batch / Lot Code', '<input id="bIn" value="LOT-2026-10-A"/>')}${fld('iIn', 'US Importer / Manufacturer', '<input id="iIn" value="BrightPlay Toys LLC"/>')}${fld('adIn', 'US Street Address', '<input id="adIn" value="200 Commerce Blvd, Austin, TX 78701, USA"/>')}${fld('mIn', 'Manufacture Date & Place', '<input id="mIn" value="2026-10 · Shenzhen, China"/>')}${fld('tIn', 'CPSC Lab Test Date & Location', '<input id="tIn" value="2026-10-18 · Hong Kong"/>')}${fld('icIn', 'Importer phone and email', '<input id="icIn"/>')}${fld('custIn', 'Records custodian', '<input id="custIn" placeholder="Name, address, phone and email"/>')}${fld('labName', 'Testing laboratory', '<input id="labName"/>')}${fld('labAddr', 'Laboratory address', '<input id="labAddr"/>')}${fld('labPhone', 'Laboratory contact', '<input id="labPhone" placeholder="Phone and email"/>')}${fld('cites', 'Applicable safety rules', '<input id="cites" placeholder="Separate citations with a semicolon"/>')}</div><div class="row"><button type="button" class="pri" data-operation onclick="runTool(this,genCpc)">Prepare certificate draft</button><button type="button" data-output onclick="window.print()">Print / Save PDF</button></div><div id="cpcView"></div><pre id="out">Click "Prepare certificate draft"…</pre></div>`,
    script: `const $=id=>document.getElementById(id);async function genCpc(){const body={productName:$('pIn').value,sku:$('sIn').value,ageRange:$('aIn').value,batchCode:$('bIn').value,importerName:$('iIn').value,importerAddress:$('adIn').value,mfgDateLocation:$('mIn').value,testDateLocation:$('tIn').value,importerPhoneEmail:$('icIn').value,recordsCustodian:$('custIn').value,laboratoryName:$('labName').value,laboratoryAddress:$('labAddr').value,laboratoryContact:$('labPhone').value,citations:$('cites').value.split(';').map(x=>x.trim()).filter(Boolean)};const r=await toolRequest('/v1/cpsc-cpc',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json();const d=j?.data?.[0];if(!d){$('out').textContent=JSON.stringify(j,null,2);return;}$('cpcView').innerHTML=d.cpc_html||'';if(!d.compliant_7_elements){$('out').textContent=(d.missing_elements||[]).join('\\n');utToast('Incomplete draft. Check missing information.','bad');return;}$('out').textContent=d.tracking_label_text+'\\n\\nLive CPSC Recall Check: '+d.cpsc_recall_check_url;utToast('Draft ready for manual verification','ok');}`,
  }],
  ['/gobd-archive-hasher', {
    path: '/gobd-archive-hasher', lang: 'de', cat: 'Invoice', hub: 'GoBD SHA-256 Hasher', kw: 'gobd sha-256 archiv hasher verfahrensdokumentation',
    nav: [['/xrechnung-generator', 'XRechnung Generator'], ['/datev-extf-converter', 'review CSV']],
    title: 'Kostenloser GoBD SHA-256 Rechnungs-Archiv Prüfsummen & Verfahrensdokumentation Generator | EuroCompliance Studio',
    desc: 'Hash German invoice PDFs & XRechnung XMLs 100% locally in-browser via WebCrypto SHA-256 to generate a tamper-evident GoBD archive CSV manifest + Verfahrensdokumentation.',
    h1: 'GoBD SHA-256 Archiv-Prüfsummen &amp; Verfahrensdokumentation',
    sub: 'Erstellt <strong>100 % lokal im Browser (WebCrypto SHA-256, null Server-Upload)</strong> ein revisionssicheres GoBD-Prüfsummenprotokoll (<code>GoBD_Archiv_Pruefsumme.csv</code>) sowie eine Verfahrensdokumentation-Vorlage.',
    body: `<div class="card"><div class="dropzone"><div class="row">${IC.upload}<input type="file" id="filesIn" multiple onchange="hashAll(this)" aria-label="Select invoice files"/></div><span class="mut">100% local WebCrypto SHA-256 · Zero upload</span></div><div class="row"><button type="button" class="pri" onclick="if(lastCsv)dlBlob(lastCsv,'text/csv','GoBD_Archiv_Pruefsumme.csv');else utToast('Select files first','bad')">${IC.dl}Download GoBD SHA-256 CSV</button><button type="button" onclick="dlDoc()">${IC.dl}Verfahrensdokumentation (.md)</button></div><pre id="out">Wählen Sie eine oder mehrere Rechnungsdateien (PDF/XML) — alle SHA-256 Hashes werden lokal im Browser berechnet…</pre></div>`,
    script: `let lastCsv='',hashVersion=0;const $=id=>document.getElementById(id);
function csvSafe(v){let s=String(v??'').replace(/[\\r\\n]/g,' ');if(/^[=+\\-@\\t]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
async function sha256Hex(buf){const h=await crypto.subtle.digest('SHA-256',buf);return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('');}
async function hashAll(el){const id=++hashVersion;lastCsv='';const files=Array.from(el.files||[]);if(!files.length)return;$('out').textContent='Berechne SHA-256 Prüfsummen lokal für '+files.length+' Datei(en)…';const ts=new Date().toISOString();const rows=['filename,size_bytes,last_modified_iso,hashed_at_utc,sha256_hex'];for(const f of files){const hex=await sha256Hex(await f.arrayBuffer());if(id!==hashVersion)return;rows.push([csvSafe(f.name),f.size,new Date(f.lastModified).toISOString(),ts,hex].join(','));}lastCsv=rows.join('\\n');$('out').textContent=lastCsv;utToast('Hashed '+files.length+' file(s) locally','ok');}
function dlDoc(){dlBlob('# GoBD Verfahrensdokumentation (Vorlage — EuroCompliance Studio)\\n\\n## 1. Allgemeines & Geltungsbereich\\nBeschreibung der digitalen Belegablage (XRechnung/ZUGFeRD/PDF) gemäß BMF-Schreiben zu den GoBD.\\n\\n## 2. Belegerfassung & Unveränderbarkeit\\nAlle Belege werden mit einem SHA-256-Prüfsummenprotokoll (GoBD_Archiv_Pruefsumme.csv) gesichert und 8 bzw. 10 Jahre unveränderbar aufbewahrt.\\n\\n## 3. Datenexport (DATEV / Z3)\\nBuchungsdaten stehen im DATEV EXTF-Format sowie als XML-Originaldateien bereit.\\n','text/markdown','GoBD_Verfahrensdokumentation_Vorlage.md');}`,
  }],
  ['/eu-epr-lucid-calculator', {
    path: '/eu-epr-lucid-calculator', lang: 'en', cat: 'EU', hub: 'EU EPR / LUCID Calc', kw: 'epr lucid verpackg triman citeo packaging',
    nav: [['/eu-gpsr-safety-generator', 'EU GPSR Block']],
    title: 'Free EU Packaging EPR Calculator (Germany VerpackG LUCID & France Triman / CITEO) | EuroCompliance Studio',
    desc: 'Calculate annual packaging mass (kg) for German VerpackG LUCID & French AGEC/CITEO EPR declarations, estimate Dual System fees, and verify mandatory Triman sorting rules.',
    h1: 'EU Packaging EPR Calculator (Germany LUCID &amp; France CITEO)',
    sub: 'Estimate annual packaging kg across cardboard, plastic, glass, aluminum &amp; wood for <strong>Germany VerpackG (LUCID)</strong> and <strong>France AGEC / CITEO</strong> B2C shipments.',
    body: `<div class="card"><div class="fgrid">${fld('oIn', 'Annual EU Orders', '<input id="oIn" type="number" value="4000"/>')}${fld('pIn', 'Cardboard / Order (g)', '<input id="pIn" type="number" value="180"/>')}${fld('plIn', 'Plastic / Order (g)', '<input id="plIn" type="number" value="25"/>')}${fld('glIn', 'Glass / Order (g)', '<input id="glIn" type="number" value="0"/>')}${fld('alIn', 'Aluminum / Order (g)', '<input id="alIn" type="number" value="0"/>')}${fld('wdIn', 'Wood / Order (g)', '<input id="wdIn" type="number" value="0"/>')}</div><div class="row" style="gap:16px"><label class="row" style="font-size:13px;font-weight:600;cursor:pointer"><input id="deIn" type="checkbox" checked/> Ships to Germany (LUCID)</label><label class="row" style="font-size:13px;font-weight:600;cursor:pointer"><input id="frIn" type="checkbox" checked/> Ships to France (CITEO/Triman)</label><button type="button" class="pri" data-operation onclick="runTool(this,calcEpr)">Calculate Annual EPR Mass &amp; Fee</button></div><pre id="out">Click "Calculate Annual EPR Mass &amp; Fee"…</pre></div>`,
    script: `const $=id=>document.getElementById(id);async function calcEpr(){const body={annualOrders:$('oIn').value,paperCardboardGrams:$('pIn').value,plasticGrams:$('plIn').value,glassGrams:$('glIn').value,aluminumGrams:$('alIn').value,woodGrams:$('wdIn').value,shipsToGermany:$('deIn').checked,shipsToFrance:$('frIn').checked};const r=await toolRequest('/v1/epr-lucid-calc',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json();$('out').textContent=JSON.stringify(j?.data?.[0]||j,null,2);utToast('Calculated annual EPR mass','ok');}`,
  }],
];
