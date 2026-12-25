/** Build-time source for assets/_internal/mcp_meta.json (all 41 MCP tool schemas, Glama Grade-A, outputSchemas & prompts). */

import { documents } from '../src/document_schemas.js';
import { DUTY_NUMBERS } from '../src/openapi.js';
import { SITE_AUDIT_INPUT, SITE_COMPARE_INPUT } from '../src/site_inputs.js';
import { X402_ROUTE_MAP } from '../src/x402.js';

const OUT_S = { type: 'string' }, OUT_N = { type: 'number' }, OUT_I = { type: 'integer' }, OUT_B = { type: 'boolean' }, OUT_A = { type: 'array' }, OUT_O = { type: 'object' };
function mcpOutputSchema(itemProps = null, itemRequired = [], extraRoot = null) {
  const item = itemProps
    ? { type: 'object', properties: itemProps, ...(itemRequired.length ? { required: itemRequired } : {}) }
    : OUT_O;
  return {
    type: 'object',
    required: ['count', 'latency_ms', 'data'],
    properties: {
      count: { type: 'integer', minimum: 0 },
      latency_ms: { type: 'number', minimum: 0 },
      partial: OUT_B,
      truncated: OUT_B,
      available_count: { type: 'integer', minimum: 0 },
      ...extraRoot,
      data: { type: 'array', items: item },
    },
  };
}
const PAID_OUT_ROOT = { cache_status: OUT_S, tier: OUT_S, upgrade_x402_endpoint: OUT_S, upgrade_hint: OUT_S };
const FEED_OUT_ROOT = { coverage: OUT_O, source_issues: OUT_A, feed: OUT_O, example_query: OUT_S };

const PAID_META = new Map([
  ['equity_dd_verdict', { path: '/v1/x402/equity-dd', demoExamples: 'NVDA, AAPL, MSFT, GOOGL, TSLA' }],
  ['prediction_market_edge', { path: '/v1/x402/prediction-edge', demoExamples: 'bitcoin, eth, fed, ai' }],
  ['token_safety_verdict', { path: '/v1/x402/token-verdict', demoExamples: 'SOL (So111...1112), Solana USDC, Base USDC, Base WETH' }],
  ['company_compliance_dd', { path: '/v1/x402/company-compliance-dd', demoExamples: 'mistral, sap, spotify' }],
  ['safe_web_extract', { path: '/v1/x402/web-extract', demoExamples: 'https://eurocompliancestudio.com, https://example.com (up to 12000 characters)' }],
]);

const VERTICALS = {
  desk: ['equity_dd_verdict', 'prediction_market_edge', 'token_safety_verdict', 'company_compliance_dd', 'safe_web_extract'],
  sec: ['equity_dd_verdict', 'sec_form4_cash_buys', 'biotech_phase3_catalysts', 'taiwan_monthly_revenue'],
  markets: ['prediction_market_edge', 'google_news_intel'],
  crypto: ['token_safety_verdict'],
  eu: [
    'validate_einvoice_xml', 'generate_einvoice_xml', 'repair_eudr_geojson', 'check_eudr_forest_risk',
    'validate_cbam_xml', 'generate_eu_gpsr_safety_block', 'generate_eu_dpp', 'calculate_eu_epr_lucid',
    'generate_bfsg_statement', 'eu_site_compliance', 'eu_latam_kyb_registry', 'company_compliance_dd',
    'eu_ted_tenders', 'france_bodacc_events', 'spain_boe_gazette', 'tariff_hts_lookup',
    'calculate_import_duty', 'global_product_recalls', 'generate_cpsc_cpc', 'sanitize_shopify_hts_csv',
    'eu_ctis_clinical_trials',
  ],
  web: [
    'safe_web_extract', 'seo_geo_audit', 'ucp_commerce_audit', 'ucp_compare', 'enrich_domain_tech',
    'shopify_catalog_apps', 'generate_woocommerce_ucp_pack', 'get_ai_attribution_kit', 'substack_archive',
    'appstore_reviews', 'podcast_host_leads', 'ats_direct_jobs', 'china_modelscope_radar',
  ],
};

/** [name, title, description, shortDesc, inputSchema, openWorldHint, outputSchema] */
const RAW_TOOLS = [
  ['ats_direct_jobs', 'ATS Direct Jobs', 'Pull live open jobs from Greenhouse, Ashby & Lever ATS APIs.', 'Live open jobs from Greenhouse, Ashby & Lever.', {
    type: 'object', additionalProperties: false,
    properties: {
      companies: { type: 'string', minLength: 3, maxLength: 400, default: 'greenhouse:stripe,ashby:linear', description: 'Comma-separated ats:slug pairs (e.g. greenhouse:stripe,ashby:linear).' },
      keywords: { type: 'string', maxLength: 200, description: 'Optional comma-separated title or location keywords.' },
      remoteOnly: { type: 'boolean', default: false, description: 'When true, keep only remote-labeled roles.' },
      limit: { type: 'integer', minimum: 1, maximum: 100, default: 20, description: 'Maximum job rows to return (1-100).' },
    },
  }, true, mcpOutputSchema({ ats_provider: OUT_S, company_slug: OUT_S, title: OUT_S, location: OUT_S, apply_url: OUT_S })],
  ['seo_geo_audit', 'Technical SEO & GEO Audit', 'Score public HTTPS URLs 0-100 on Technical SEO (meta, headings, JSON-LD, sitemap) & /llms.txt GEO readiness. For EU privacy/BFSG/DMARC use eu_site_compliance; for UCP/A2A commerce protocols use ucp_commerce_audit; for drafting a localized BFSG statement use generate_bfsg_statement.', 'Score public URLs 0-100 on Technical SEO & /llms.txt GEO.', {
    type: 'object', additionalProperties: false,
    properties: {
      urls: { type: 'string', minLength: 3, maxLength: 600, default: 'https://apify.com', description: 'Comma-separated public HTTPS URL(s) to audit.' },
      checkAux: { type: 'boolean', default: true, description: 'Whether to inspect robots.txt, sitemap.xml, and /llms.txt.' },
    },
  }, true, mcpOutputSchema({ url: OUT_S, http_status: OUT_I, seo_score: OUT_N, ai_geo_score: OUT_N, issues: OUT_A })],
  ['ucp_commerce_audit', 'Google UCP & Agentic Commerce Audit', 'Audit agentic commerce protocols: public /.well-known/ucp profile structure, A2A agent card, Markdown-for-Agents, /llms.txt and AI crawler access (use seo_geo_audit for Technical SEO, eu_site_compliance for EU privacy/BFSG, or generate_bfsg_statement for a localized BFSG draft). Missing measurements are null. Omit url only for the EuroCompliance Studio example, identified by example_url.', 'Audit /.well-known/ucp, A2A, /llms.txt & AI bot access.', SITE_AUDIT_INPUT, true, mcpOutputSchema({ domain: OUT_S, url: OUT_S, partial: OUT_B, unavailable: OUT_A, agentic_commerce_score: { type: ['integer', 'null'] }, has_ucp_manifest: { type: ['boolean', 'null'] }, ucp_valid: { type: ['boolean', 'null'] } }, ['partial', 'unavailable'], { example_url: OUT_S })],
  ['ucp_compare', 'Compare Two Storefronts on UCP', 'Compare two public domains on UCP, A2A, /llms.txt and AI crawler access. Supply both a and b, or omit both for the Allbirds and Amazon example identified by example_domains. Partial comparisons have no winner or margin.', 'Compare two domains on UCP, A2A, /llms.txt & AI bots.', SITE_COMPARE_INPUT, true, mcpOutputSchema({ partial: OUT_B, domain_a: OUT_O, domain_b: OUT_O, winner: { type: ['string', 'null'] }, score_margin: { type: ['number', 'null'] } }, ['domain_a', 'domain_b'], { example_domains: OUT_O })],
  ['google_news_intel', 'Google News Intelligence', 'Use queries for one to five comma-separated searches. Omit queries for the NVIDIA example. Inspect partial and coverage. MCP returns at most 25 of up to 50 matched rows.', 'Google News articles & publishers for 1-5 queries.', {
    type: 'object', additionalProperties: false, properties: {
      queries: { type: 'string', minLength: 1, maxLength: 300, description: 'One to five comma-separated search queries.' },
      when: { type: 'string', default: '7d', pattern: '^(?:[0-9]+[hdmy]|any)$', description: 'Recency window such as 12h, 7d, or any.' },
      country: { type: 'string', pattern: '^[A-Za-z]{2}$', default: 'US', description: 'Two-letter country edition code (e.g. US, DE).' },
      lang: { type: 'string', minLength: 2, maxLength: 12, default: 'en', description: 'Language code (e.g. en, fr-CA).' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 15, description: 'Maximum articles to return (up to 50 available).' },
    },
  }, true, mcpOutputSchema({ title: OUT_S, google_news_url: OUT_S, source_name: OUT_S, published_utc: OUT_S }, [], FEED_OUT_ROOT)],
  ['enrich_domain_tech', 'Domain Tech & Contact Enrichment', 'Extract domain emails, socials, and tech stack fingerprints.', 'Extract public domain emails, socials & tech stack.', {
    type: 'object', additionalProperties: false,
    properties: { domains: { type: 'string', minLength: 3, maxLength: 500, default: 'apify.com', description: 'Comma-separated public domains to enrich.' } },
  }, true, mcpOutputSchema({ domain: OUT_S, emails: OUT_A, linkedin: OUT_S, twitter_x: OUT_S, tech_stack: OUT_A })],
  ['appstore_reviews', 'Apple App Store Reviews', 'Extract live 2026 Apple App Store reviews with bug/paywall tags.', 'Live Apple App Store reviews with bug/paywall tags.', {
    type: 'object', additionalProperties: false,
    properties: {
      appIds: { type: 'string', minLength: 1, maxLength: 200, default: '1232780281', description: 'Comma-separated numeric Apple App Store IDs.' },
      countries: { type: 'string', maxLength: 64, default: 'us', description: 'Comma-separated ISO storefront country codes (e.g. us,de).' },
    },
  }, true, mcpOutputSchema({ app_id: OUT_S, country: OUT_S, rating: OUT_I, title: OUT_S, content: OUT_S })],
  ['podcast_host_leads', 'Podcast Host Leads', 'Search Apple Podcasts (with Fyyd fallback) and report public feed contacts when supplied.', 'Search podcasts and extract public RSS host contacts.', {
    type: 'object', additionalProperties: false,
    properties: {
      keywords: { type: 'string', minLength: 1, maxLength: 300, default: 'SaaS founders', description: 'Comma-separated podcast topic keywords.' },
      limit: { type: 'integer', minimum: 1, maximum: 15, default: 6, description: 'Maximum podcasts per keyword (1-15).' },
    },
  }, true, mcpOutputSchema({ podcast_name: OUT_S, host_name: OUT_S, feed_url: OUT_S, host_email: OUT_S }, [], FEED_OUT_ROOT)],
  ['shopify_catalog_apps', 'Shopify Catalog & App Stack', 'Extract public Shopify storefront products, pricing, and installed app fingerprints (pass one or more store domains).', 'Extract Shopify products, pricing & installed apps.', {
    type: 'object', additionalProperties: false, required: ['stores'],
    properties: {
      stores: { type: 'string', minLength: 3, maxLength: 500, description: 'Comma-separated public Shopify store domains (e.g. colourpop.com,allbirds.com).' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 20, description: 'Maximum products per store (1-50).' },
    },
  }, true, mcpOutputSchema({ store_domain: OUT_S, product_id: OUT_S, store_apps: { type: ['array', 'null'] }, price_min: { type: ['number', 'null'] } })],
  ['substack_archive', 'Substack Newsletter Archive', 'Read up to three public newsletter archives. Inspect coverage and source_issues before using partial results.', 'Read up to 3 public Substack newsletter archives.', {
    type: 'object', additionalProperties: false,
    properties: {
      publications: { type: 'string', minLength: 3, maxLength: 500, description: 'Comma-separated public Substack publication URLs (up to 3).' },
      limit: { type: 'integer', minimum: 1, maximum: 30, default: 10, description: 'Maximum posts per publication (1-30).' },
    },
  }, true, mcpOutputSchema({ publication: OUT_S, title: OUT_S, url: OUT_S, published_at: OUT_S }, [], FEED_OUT_ROOT)],
  ['sec_form4_cash_buys', 'Market-Wide SEC Form 4 Cash Buys', 'Market-wide SEC feed scanner: scan up to 40 distinct recent SEC Form 4 and 4/A filings across all US issuers for priced non-derivative code P cash purchases, including private trades (for deep single-ticker XBRL, 8-K & Form 4 DD use equity_dd_verdict). Read scan for filing coverage and threshold exclusions.', 'Market-wide SEC Form 4 Code P cash purchase scanner.', {
    type: 'object', additionalProperties: false,
    properties: {
      limit: { type: 'integer', default: 20, minimum: 1, maximum: 40, description: 'Distinct Form 4 or 4/A accessions to inspect (1-40).' },
      minUsd: { type: 'number', default: 10000, minimum: 0, maximum: 100000000, multipleOf: 0.01, description: 'Minimum total purchase value per filing in USD.' },
    },
  }, true, mcpOutputSchema({ accession: OUT_S, ticker: OUT_S, reporting_owner_names: OUT_A, total_usd: OUT_N, filing_url: OUT_S }, [], { scan: OUT_O })],
  ['biotech_phase3_catalysts', 'Biotech Phase-3 Trial Catalysts', 'Surface US ClinicalTrials.gov Phase-3 clinical trial catalysts.', 'US ClinicalTrials.gov Phase-3 biotech catalysts.', {
    type: 'object', additionalProperties: false,
    properties: {
      condition: { type: 'string', maxLength: 120, description: 'Optional medical condition or therapeutic area filter.' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 15, description: 'Maximum Phase-3 trials to return (1-50).' },
    },
  }, true, mcpOutputSchema({ nct_id: OUT_S, title: OUT_S, status: OUT_S, sponsor: OUT_S })],
  ['taiwan_monthly_revenue', 'Taiwan TWSE Monthly Revenue', 'Fetch Taiwan TWSE monthly revenue (TSMC/Foxconn/AI supply chain) in English JSON.', 'Taiwan TWSE monthly revenue (TSMC/Foxconn supply chain).', {
    type: 'object', additionalProperties: false,
    properties: {
      symbols: { type: 'string', maxLength: 200, description: 'Comma-separated TWSE stock codes (e.g. 2330,2317).' },
      industry: { type: 'string', maxLength: 120, description: 'Optional TWSE industry filter.' },
      minYoyPct: { type: 'number', minimum: -100, maximum: 10000, description: 'Optional minimum YoY revenue growth percentage.' },
      limit: { type: 'integer', minimum: 1, maximum: 100, default: 25, description: 'Maximum company rows to return (1-100).' },
    },
  }, true, mcpOutputSchema({ company_code: OUT_S, company_name_en: OUT_S, yoy_change_pct: { type: ['number', 'null'] } })],
  ['tariff_hts_lookup', 'US HTS & UK Tariff Code Lookup', 'Search the dated USITC schedule and UK HMRC codes. Check edition and Chapter 99 references. Suggestions require classification review.', 'Search USITC HTS and UK HMRC commodity codes.', {
    type: 'object', additionalProperties: false,
    properties: {
      keyword: { type: 'string', minLength: 1, maxLength: 120, default: 'laptop', description: 'Product keyword or 4-to-10-digit HTS/commodity code.' },
      country: { type: 'string', enum: ['US', 'UK'], default: 'US', description: 'Destination tariff schedule (US or UK).' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 15, description: 'Maximum tariff rows to return (1-50).' },
    },
  }, true, mcpOutputSchema({ hts_code: OUT_S, description: OUT_S, general_duty: { type: ['string', 'null'] } }, [], { schedule: OUT_O })],
  ['eu_ted_tenders', 'EU TED Public Procurement Tenders', 'Search official EU TED v3 public procurement tenders across 27 countries.', 'EU TED v3 procurement tenders across 27 countries.', {
    type: 'object', additionalProperties: false,
    properties: {
      countries: { type: 'string', maxLength: 200, description: 'Comma-separated ISO-3 EU country codes (e.g. DEU,FRA).' },
      keyword: { type: 'string', maxLength: 120, description: 'Optional tender title or CPV search keyword.' },
      daysBack: { type: 'integer', minimum: 1, maximum: 90, default: 14, description: 'Lookback window in days (1-90).' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 15, description: 'Maximum tender notices to return (1-50).' },
    },
  }, true, mcpOutputSchema({ publication_number: OUT_S, title: OUT_S, buyer_country: OUT_S, notice_url: OUT_S })],
  ['eu_latam_kyb_registry', 'EU/LATAM KYB Registry & VIES VAT', 'Standalone free company registry or EU VIES VAT lookup (FR, PL, CZ, NO, BR, GLOBAL GLEIF). Use query for registry lookup or vatNumber (with optional vatCountry) for EU VIES. For combined KYB + French BODACC insolvency + live site BFSG/DSGVO/UCP dossier use company_compliance_dd. VAT validation does not match the company name.', 'Free company registry & EU VIES VAT lookup.', {
    type: 'object', additionalProperties: false,
    properties: {
      country: { type: 'string', enum: ['FR', 'PL', 'CZ', 'NO', 'BR', 'GLOBAL'], description: 'Registry country code (FR, PL, CZ, NO, BR, or GLOBAL for GLEIF LEI). Omit for VAT-only lookup.' },
      query: { type: 'string', minLength: 1, maxLength: 160, description: 'Company name, SIREN, NIP, ICO, CNPJ, or LEI.' },
      vatCountry: { type: 'string', pattern: '^[A-Za-z]{2}$', description: 'Two-letter EU country code for VIES VAT lookup (requires vatNumber).' },
      vatNumber: { type: 'string', minLength: 4, maxLength: 32, description: 'EU VAT registration number to validate via VIES (issuer-prefixed or paired with vatCountry).' },
      limit: { type: 'integer', minimum: 1, maximum: 20, default: 10, description: 'Maximum registry rows to return (1-20).' },
    },
    anyOf: [{ required: ['query'] }, { required: ['vatNumber'] }],
    dependentRequired: { vatCountry: ['vatNumber'] },
  }, true, mcpOutputSchema({ source: OUT_S, name: OUT_S, valid: OUT_B })],
  ['france_bodacc_events', 'France BODACC Insolvency & M&A', 'Fetch real-time French BODACC insolvency, M&A and liquidation notices.', 'French BODACC insolvency, M&A & liquidation events.', {
    type: 'object', additionalProperties: false,
    properties: {
      query: { type: 'string', maxLength: 120, description: 'Company name or SIREN filter.' },
      family: { type: 'string', maxLength: 60, description: 'Optional BODACC notice family (e.g. collective, vente).' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 15, description: 'Maximum notices to return (1-50).' },
    },
  }, true, mcpOutputSchema({ published_date: OUT_S, family_code: OUT_S, company_name: OUT_S, siren: OUT_S })],
  ['spain_boe_gazette', 'Spain BOE Official State Gazette', 'Fetch Spain Official State Gazette (BOE) daily laws, grants and tenders.', 'Spain BOE daily laws, grants & tenders.', {
    type: 'object', additionalProperties: false,
    properties: {
      dateYmd: { type: 'string', pattern: '^\\d{8}$', description: 'Publication date in YYYYMMDD format (defaults to latest).' },
      keyword: { type: 'string', maxLength: 120, description: 'Optional keyword filter over BOE titles.' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 25, description: 'Maximum gazette entries to return (1-50).' },
    },
  }, true, mcpOutputSchema({ boe_id: OUT_S, title: OUT_S, section: OUT_S, html_url: OUT_S, pdf_url: OUT_S })],
  ['china_modelscope_radar', 'China ModelScope AI Radar', 'Track newly updated open-weights AI models on China Alibaba ModelScope.', 'Track open-weights AI models on Alibaba ModelScope.', {
    type: 'object', additionalProperties: false,
    properties: {
      query: { type: 'string', maxLength: 120, description: 'Optional model or organization search term.' },
      limit: { type: 'integer', minimum: 1, maximum: 40, default: 15, description: 'Maximum model records to return (1-40).' },
    },
  }, true, mcpOutputSchema({ repo_id: OUT_S, org: OUT_S, downloads: { type: ['integer', 'null'] }, model_url: OUT_S })],
  ['eu_ctis_clinical_trials', 'EU CTIS Clinical Trials', 'Search official EU CTIS public clinical trials.', 'Search official EU CTIS public clinical trials.', {
    type: 'object', additionalProperties: false,
    properties: {
      keyword: { type: 'string', minLength: 1, maxLength: 120, default: 'oncology', description: 'Condition, sponsor, or trial keyword.' },
      limit: { type: 'integer', minimum: 1, maximum: 30, default: 15, description: 'Maximum clinical trials to return (1-30).' },
    },
  }, true, mcpOutputSchema({ ct_number: OUT_S, title: OUT_S, sponsor: OUT_S, status_code: { type: ['string', 'integer'] } })],
  ['global_product_recalls', 'Global GTIN Product Recalls', 'Search global product safety recalls across FR RappelConso (GTIN/keyword), US CPSC & EU RASFF.', 'Product recalls across FR RappelConso, US CPSC & EU RASFF.', {
    type: 'object', additionalProperties: false,
    properties: {
      query: { type: 'string', minLength: 1, maxLength: 120, description: 'Product or brand keyword.' },
      gtin: { type: 'string', pattern: '^[0-9]{8}$|^[0-9]{12,14}$', description: 'Exact 8, 12, 13, or 14-digit GTIN/EAN barcode (FR RappelConso).' },
      source: { type: 'string', enum: ['ALL', 'FR', 'US', 'EU'], default: 'ALL', description: 'Recall feed scope (ALL, FR, US, or EU).' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 15, description: 'Maximum recall rows to return (1-50).' },
    },
  }, true, mcpOutputSchema({ source: OUT_S, brand: OUT_S, product: OUT_S, risks: OUT_S, official_url: OUT_S }, [], { coverage: OUT_O })],
  ['eu_site_compliance', 'EU Site Compliance Audit (BFSG/DSGVO)', 'Audit EU statutory site compliance: BFSG/EAA accessibility, DSGVO Google Fonts/trackers, Impressum/privacy, DMARC, SPF and llms.txt (use seo_geo_audit for Technical SEO, ucp_commerce_audit for UCP/A2A, or generate_bfsg_statement to draft a localized statement). Omit url only for the Apify example, identified by example_url. Unavailable signals are null. Check partial before using the score.', 'Audit EU BFSG/EAA, DSGVO fonts, Impressum & DMARC/SPF.', SITE_AUDIT_INPUT, true, mcpOutputSchema({ url: OUT_S, partial: OUT_B, unavailable: OUT_A, compliance_score: { type: ['integer', 'null'] }, findings: OUT_A }, ['partial', 'unavailable'], { example_url: OUT_S })],
  ['validate_einvoice_xml', 'Validate EN 16931 E-Invoice XML', 'Validate XRechnung 3.0.2 / ZUGFeRD / Factur-X EN 16931 XML and export a review CSV + EPC GiroCode.', 'Validate XRechnung/Factur-X XML + review CSV & GiroCode.', {
    type: 'object', additionalProperties: false, required: ['xml'],
    properties: { xml: { type: 'string', minLength: 10, maxLength: 1048576, description: 'Raw UBL 2.1 or CII EN 16931 e-invoice XML document.' } },
  }, false, mcpOutputSchema({ valid: OUT_B, syntax: OUT_S, profile_detected: OUT_S, invoice: OUT_O, errors: OUT_A, warnings: OUT_A }, ['valid'])],
  ['repair_eudr_geojson', 'Convert & Repair EUDR GeoJSON', 'Convert & auto-repair EU EUDR TRACES-NT CSV, Google Earth KML, or GeoJSON polygons (supply either raw text in input OR a GeoJSON object in geojson).', 'Convert & repair EUDR CSV, KML, or GeoJSON plots.', {
    type: 'object', additionalProperties: false,
    properties: {
      input: { type: 'string', minLength: 1, maxLength: 1048576, description: 'Raw smallholder CSV (lat/lon table), Google Earth KML, or GeoJSON text payload.' },
      geojson: { type: 'object', description: 'GeoJSON Feature, FeatureCollection, or Geometry object (RFC 7946).', properties: { type: { type: 'string', enum: ['FeatureCollection', 'Feature', 'Polygon', 'MultiPolygon', 'Point'] } } },
    },
    oneOf: [{ required: ['input'] }, { required: ['geojson'] }],
  }, false, mcpOutputSchema({ source_format: OUT_S, feature_count: OUT_I, total_area_ha: { type: ['number', 'null'] }, diagnostics: OUT_A, total_errors_found: OUT_I, repaired_geojson: { type: ['object', 'null'] } })],
  ['generate_bfsg_statement', 'Generate EU BFSG Accessibility Statement', 'Scan a live URL and generate a localized EU EAA / German BFSG Accessibility Statement in HTML and Markdown (DE/EN/FR/ES). For a multi-pillar site audit score without generating a statement use eu_site_compliance.', 'Scan URL & draft localized EU EAA / BFSG statement.', {
    type: 'object', additionalProperties: false,
    properties: {
      url: { type: 'string', format: 'uri', pattern: '^https?://', default: 'https://eurocompliancestudio.com', description: 'Public HTTPS website URL to scan.' },
      company: { type: 'string', minLength: 1, maxLength: 200, default: 'Your Company GmbH', description: 'Legal company name for the statement.' },
      email: { type: 'string', format: 'email', maxLength: 254, default: 'accessibility@example.com', description: 'Accessibility feedback contact email.' },
      lang: { type: 'string', enum: ['en', 'de', 'fr', 'es'], default: 'de', description: 'Statement language (en, de, fr, es).' },
    },
  }, true, mcpOutputSchema({ url: OUT_S, lang: OUT_S, statement_markdown: OUT_S, statement_html: OUT_S })],
  ['calculate_import_duty', 'US/UK Import Duty Estimator', 'Estimate US Column 1 base duty on a ten-digit code and positive valueUsd. UK estimates require a manual baseRatePct. Check origin and warnings. Fees and other duties are excluded.', 'Estimate US Column 1 or UK base import duty.', {
    type: 'object', additionalProperties: false, required: ['valueUsd'],
    properties: {
      hts: { type: 'string', pattern: '^[0-9 .]{4,14}$', description: '10-digit US HTS or UK commodity code (do not combine with keyword).' },
      keyword: { type: 'string', minLength: 1, maxLength: 120, description: 'Product keyword when code is unknown (do not combine with hts).' },
      ...DUTY_NUMBERS,
      origin: { type: 'string', pattern: '^[A-Za-z]{2}$', default: 'CN', description: 'ISO alpha-2 country of origin (defaults to CN).' },
      dest: { type: 'string', enum: ['US', 'UK'], default: 'US', description: 'Import destination country (US or UK).' },
    },
    not: { required: ['hts', 'keyword'] },
  }, true, mcpOutputSchema({ origin_country: OUT_S, destination: OUT_S, estimate_available: OUT_B, estimate_status: OUT_S, breakdown_usd: { type: ['object', 'null'] } }, ['estimate_available', 'estimate_status'])],
  ['generate_woocommerce_ucp_pack', 'WooCommerce UCP & GEO Pack', 'Generate a WooCommerce filtered catalog discovery profile (plugin_manifest) or manual ucp_manifest + WordPress/Nginx snippets for a public HTTPS store origin. No checkout or payments.', 'Generate WooCommerce/custom UCP profile & router snippets.', {
    type: 'object', additionalProperties: false, required: ['url'],
    properties: {
      url: { type: 'string', format: 'uri', pattern: '^https://', minLength: 10, maxLength: 253, description: 'Public HTTPS storefront origin URL without path or query (e.g. https://shop.example.com).' },
      name: { type: 'string', minLength: 1, maxLength: 120, default: 'My Store', description: 'Public storefront display name.' },
      platform: { type: 'string', enum: ['woocommerce', 'manual', 'custom', 'nextjs', 'magento'], default: 'woocommerce', description: 'Ecommerce platform profile.' },
    },
  }, false, mcpOutputSchema({ platform: OUT_S, store_url: OUT_S, profile_scope: OUT_S, ucp_manifest: OUT_O, plugin_manifest: OUT_O }, ['platform', 'store_url', 'profile_scope', 'ucp_manifest'])],
  ['generate_eu_gpsr_safety_block', 'EU GPSR Product Safety Block', 'Generate EU GPSR (Reg. 2023/988) Manufacturer & EU Responsible Person safety blocks (HTML, Liquid, Markdown).', 'EU GPSR safety blocks in HTML, Shopify Liquid & Markdown.', documents.get('/v1/gpsr-generator'), false, mcpOutputSchema({ compliant_checklist: OUT_B, missing_fields: OUT_A, snippet_html: OUT_S, snippet_shopify_liquid: OUT_S, snippet_markdown: OUT_S })],
  ['sanitize_shopify_hts_csv', 'Shopify HTS CSV Sanitizer', 'Audit & sanitize Shopify products_export.csv for stripped leading zeros and 6-digit HTS truncations.', 'Audit & restore 10-digit HTS codes in Shopify CSVs.', {
    type: 'object', additionalProperties: false, required: ['csv'],
    properties: { csv: { type: 'string', minLength: 1, maxLength: 1048576, description: 'Raw Shopify products_export.csv contents.' } },
  }, false, mcpOutputSchema({ rows_checked: OUT_I, valid_10_digit_count: OUT_I, auto_fixed_zero_strips: OUT_I, sanitized_csv: OUT_S })],
  ['check_eudr_forest_risk', 'EUDR Sentinel-2 Deforestation Screen', 'Pre-screen farm CSV/KML/GeoJSON plots against live Copernicus Sentinel-2 (2020 vs 2026) & EU 2025/1093 tier.', 'Copernicus Sentinel-2 EUDR deforestation pre-screen.', {
    type: 'object', additionalProperties: false,
    properties: {
      input: { type: 'string', minLength: 1, maxLength: 1048576, description: 'Farm plot coordinates as GeoJSON, KML, or CSV text.' },
      geojson: { type: 'object', description: 'Optional GeoJSON FeatureCollection/Feature/Geometry object instead of raw text.' },
      commodity: { type: 'string', enum: ['coffee', 'cocoa', 'soy', 'cattle', 'palm_oil', 'palm', 'wood', 'rubber'], default: 'coffee', description: 'EUDR Annex I commodity.' },
      operator: { type: 'string', minLength: 1, maxLength: 160, default: 'EU Operator GmbH', description: 'EU operator legal entity name.' },
    },
    anyOf: [{ required: ['input'] }, { required: ['geojson'] }],
  }, true, mcpOutputSchema({ partial: OUT_B, unavailable: OUT_A, sovereign_location: OUT_O, eu_commission_2025_1093_tier: { type: ['string', 'null'] } })],
  ['validate_cbam_xml', 'EU CBAM Emissions & XML Report', 'Check EU CBAM Annex I CN-code scope, compute embedded emissions (tCO2e) & build CBAM Quarterly XML.', 'EU CBAM Annex I scope, tCO2e & quarterly XML builder.', documents.get('/v1/cbam-validate'), false, mcpOutputSchema({ in_cbam_annex_i_scope: OUT_B, sector_label: OUT_S, emissions: OUT_O, cbam_quarterly_xml: { type: ['string', 'null'] } })],
  ['generate_eu_dpp', 'EU Digital Product Passport (DPP)', 'Validate GS1 GTIN Mod-10, build GS1 Digital Link URI & generate EU ESPR Digital Product Passport JSON-LD.', 'GS1 Mod-10 GTIN, Digital Link & EU DPP JSON-LD.', documents.get('/v1/dpp-generate'), false, mcpOutputSchema({ gtin_validation: OUT_O, gs1_digital_link_uri: { type: ['string', 'null'] }, passport_json_ld: { type: ['object', 'null'] } })],
  ['generate_einvoice_xml', 'Generate EN 16931 E-Invoice XML', 'Generate and check a draft UBL 2.1 XRechnung 3.0.2 or CII Factur-X 1.0 XML with § 19 UStG / FR Art. 293 B.', 'Generate & check draft XRechnung / Factur-X XML.', documents.get('/v1/einvoice-generate'), false, mcpOutputSchema({ draft_checks_passed: OUT_B, totals: OUT_O, xml: OUT_S, invoice_review_csv: OUT_S })],
  ['get_ai_attribution_kit', 'AI Crawler Attribution Kit', 'Generate GA4 AI-Shopping custom channel regex, Cloudflare Worker AI-bot logger & Nginx AI-crawler filter.', 'GA4 regex, Cloudflare Worker & Nginx AI-bot filters.', {
    type: 'object', additionalProperties: false,
    properties: { domain: { type: 'string', minLength: 3, maxLength: 253, default: 'yourstore.com', description: 'Public storefront domain for attribution snippets.' } },
  }, false, mcpOutputSchema({ domain: OUT_S, ga4_source_regex: OUT_S, cloudflare_worker_logger: OUT_S, nginx_ai_log_filter: OUT_S })],
  ['generate_cpsc_cpc', "US CPSC Children's Product Certificate", "Prepare a draft US CPSC Children's Product Certificate (16 CFR 1110) & CPSIA Sec. 103 tracking label.", 'Draft 16 CFR 1110 US CPSC CPC & tracking label.', documents.get('/v1/cpsc-cpc'), false, mcpOutputSchema({ compliant_7_elements: OUT_B, missing_elements: OUT_A, tracking_label_text: OUT_S, cpc_html: OUT_S })],
  ['calculate_eu_epr_lucid', 'EU Packaging EPR & LUCID Calculator', 'Calculate annual EU packaging mass (kg) & obligations for Germany VerpackG (LUCID) and France AGEC/CITEO.', 'Annual EU packaging mass & LUCID / CITEO fees.', {
    type: 'object', additionalProperties: false, required: ['annualOrders'],
    properties: {
      annualOrders: { type: 'integer', minimum: 1, maximum: 100000000, description: 'Annual parcel shipments into the EU (1-100,000,000).' },
      paperCardboardGrams: { type: 'number', minimum: 0, maximum: 100000, default: 0, description: 'Paper/cardboard weight per order in grams.' },
      plasticGrams: { type: 'number', minimum: 0, maximum: 100000, default: 0, description: 'Plastic packaging weight per order in grams.' },
      glassGrams: { type: 'number', minimum: 0, maximum: 100000, default: 0, description: 'Glass packaging weight per order in grams.' },
      aluminumGrams: { type: 'number', minimum: 0, maximum: 100000, default: 0, description: 'Aluminum packaging weight per order in grams.' },
      woodGrams: { type: 'number', minimum: 0, maximum: 100000, default: 0, description: 'Wood packaging weight per order in grams.' },
      shipsToGermany: { type: 'boolean', default: true, description: 'Whether shipments enter Germany (VerpackG LUCID).' },
      shipsToFrance: { type: 'boolean', default: true, description: 'Whether shipments enter France (AGEC/CITEO).' },
    },
  }, false, mcpOutputSchema({ annual_orders: OUT_I, annual_packaging_mass_kg: OUT_O, total_packaging_mass_kg: OUT_N, estimated_de_dual_system_fee_eur_yr: OUT_N, obligations_checklist: OUT_A })],
  ['equity_dd_verdict', 'Single-Ticker SEC Equity DD Verdict', 'Single-ticker SEC Equity DD & Insider Clusters (FREE sandbox for NVDA/AAPL/MSFT/GOOGL/TSLA; all US tickers $0.02 x402 Base/Solana/Tempo or Pro; for market-wide recent Code P scan use sec_form4_cash_buys): Form 4 purchase clusters including private transactions, SEC XBRL revenue/margin/cash/debt, 8-K Item 4.02 risk, 13D/13G, USAspending contracts & verdict.', 'SEC XBRL, Form 4 clusters, 8-K & awards DD (5 free tickers).', {
    type: 'object', additionalProperties: false,
    properties: {
      ticker: { type: 'string', minLength: 1, maxLength: 20, default: 'NVDA', description: 'US ticker symbol or SEC CIK (NVDA/AAPL/MSFT/GOOGL/TSLA free in sandbox).' },
      limit: { type: 'integer', minimum: 1, maximum: 8, default: 5, description: 'Number of recent ownership filings to inspect (1-8).' },
      transaction_type: { type: 'string', maxLength: 40, description: 'Optional SEC transaction code filter (e.g. P, S, F).' },
      form_type: { type: 'string', enum: ['4', '4/A', '5', '5/A'], description: 'Optional SEC ownership form filter.' },
    },
  }, true, mcpOutputSchema({ verdict: OUT_S, signal_score: OUT_I, company: OUT_O, fundamentals: OUT_O, cluster_summary: OUT_O, insider_trades: OUT_A }, ['verdict', 'company'], PAID_OUT_ROOT)],
  ['prediction_market_edge', 'Polymarket CLOB Slippage & Kalshi Edge', 'Polymarket CLOB Slippage & Kalshi Edge (FREE sandbox for bitcoin/eth/fed/ai; any market $0.015 x402 Base/Solana/Tempo or Pro): 5-size VWAP curve ($100-$10k), orderbook imbalance, dynamic taker fee & Kalshi match.', 'Polymarket 5-size CLOB slippage & Kalshi edge (4 free queries).', {
    type: 'object', additionalProperties: false,
    properties: {
      query: { type: 'string', minLength: 1, maxLength: 120, description: 'Market keyword (bitcoin/eth/fed/ai free in sandbox).' },
      slug: { type: 'string', minLength: 1, maxLength: 200, description: 'Exact Polymarket market slug (do not combine with market_id).' },
      market_id: { type: 'string', pattern: '^[0-9]{1,20}$', description: 'Exact numeric Polymarket Gamma market ID (e.g. 559651; do not combine with slug).' },
    },
    not: { required: ['slug', 'market_id'] },
  }, true, mcpOutputSchema({ verdict: OUT_S, market: OUT_O, orderbooks: OUT_O, kalshi_cross_venue: OUT_O }, ['verdict', 'market'], PAID_OUT_ROOT)],
  ['token_safety_verdict', 'Solana & Base Token Safety Verdict', 'Solana + Base/EVM Token Safety Verdict (FREE sandbox for SOL/USDC/WETH; any token $0.02 x402 Base/Solana/Tempo or Pro): GoPlus + DexScreener + RugCheck fusion, risk breakdown & CLEAR/WARN/AVOID gate.', 'GoPlus + DexScreener + RugCheck verdict (4 free tokens).', {
    type: 'object', additionalProperties: false, required: ['address'],
    properties: {
      address: { type: 'string', minLength: 32, maxLength: 64, examples: ['So11111111111111111111111111111111111111112'], description: 'Solana base58 mint or EVM 0x40-hex token address.' },
      chain: { type: 'string', enum: ['solana', 'base', 'ethereum', 'arbitrum', 'polygon', 'bsc'], description: 'Blockchain network for the token contract (auto-detected if omitted).' },
    },
  }, true, mcpOutputSchema({ verdict: OUT_S, safety_score: OUT_I, chain: OUT_S, address: OUT_S, source_status: OUT_O, hard_vetoes: OUT_A }, ['verdict', 'chain', 'address'], PAID_OUT_ROOT)],
  ['company_compliance_dd', 'Company KYB & Site Compliance Dossier', 'Pan-EU / LATAM / Global KYB + Site Regulatory Dossier (FREE sandbox for mistral/sap/spotify; any company $0.05 x402 Base/Solana/Tempo or Pro; for free standalone registry/VIES lookup use eu_latam_kyb_registry): FR INSEE/BODACC insolvency, GLEIF LEI, VIES VAT, BFSG/DSGVO & UCP.', 'EU/LATAM KYB, BODACC, VIES & site dossier (3 free firms).', {
    type: 'object', additionalProperties: false,
    properties: {
      q: { type: 'string', minLength: 1, maxLength: 160, description: 'Company name, SIREN, or LEI (mistral/sap/spotify free in sandbox).' },
      country: { type: 'string', enum: ['FR', 'PL', 'CZ', 'NO', 'BR', 'GLOBAL'], description: 'Name/ID search in FR, PL, CZ, NO, BR or GLOBAL. Use vat_country for VAT lookup.' },
      url: { type: 'string', format: 'uri', pattern: '^https?://', maxLength: 512, description: 'Optional public website URL for BFSG/DSGVO and UCP audit.' },
      vat_country: { type: 'string', pattern: '^[A-Za-z]{2}$', description: 'Two-letter EU country prefix for VIES VAT validation (requires vat_number).' },
      vat_number: { type: 'string', minLength: 4, maxLength: 32, description: 'EU VAT registration number to validate via VIES (issuer-prefixed or paired with vat_country).' },
    },
    anyOf: [{ required: ['q'] }, { required: ['url'] }, { required: ['vat_number'] }],
    dependentRequired: { vat_country: ['vat_number'] },
  }, true, mcpOutputSchema({ verdict: OUT_S, identity_verified: OUT_B, compliance_score: { type: ['integer', 'null'] }, kyb_matches: OUT_A, site_compliance: { type: ['object', 'null'] }, ucp_agentic_readiness: { type: ['object', 'null'] } }, ['verdict'], PAID_OUT_ROOT)],
  ['safe_web_extract', 'Injection-Screened Web Extract', 'Injection-screened URL to Clean Markdown (FREE sandbox up to 12000 characters for eurocompliancestudio.com/example.com; any URL $0.015 x402 Base/Solana/Tempo or Pro): SSRF-hardened Markdown, headings, OpenGraph, JSON-LD, tokens & injection scan.', 'SSRF-hardened URL to Markdown + injection scan (2 free URLs).', {
    type: 'object', additionalProperties: false, required: ['url'],
    properties: {
      url: { type: 'string', format: 'uri', pattern: '^https?://', examples: ['https://eurocompliancestudio.com'], description: 'Public HTTPS URL to extract.' },
      max_chars: { type: 'integer', minimum: 500, maximum: 50000, default: 12000, description: 'Maximum extracted Markdown characters (500-50000).' },
    },
  }, true, mcpOutputSchema({ url: OUT_S, title: OUT_S, status_code: OUT_I, markdown: OUT_S, prompt_injection_detected: OUT_B, injection_risk: OUT_S }, ['url', 'markdown'], PAID_OUT_ROOT)],
];

const PROMPTS_META = [
  {
    name: 'sec-insider-dd', title: 'SEC Equity & Insider Cluster Due Diligence',
    description: 'Run a full SEC EDGAR Form 4 insider cluster, XBRL financial, 8-K Item 4.02, and USAspending check for a US equity ticker.',
    arguments: [{ name: 'ticker', description: 'US ticker symbol or CIK (default: NVDA; NVDA/AAPL/MSFT/GOOGL/TSLA free in sandbox).', required: false }],
  },
  {
    name: 'polymarket-edge', title: 'Polymarket CLOB Slippage & Kalshi Cross-Venue Edge',
    description: 'Inspect 5-size Polymarket CLOB orderbook VWAP slippage ($100-$10k), dynamic taker fee, and Kalshi cross-venue comparison.',
    arguments: [{ name: 'query', description: 'Market topic keyword (default: bitcoin; bitcoin/btc/ethereum/eth/fed/ai free in sandbox).', required: false }],
  },
  {
    name: 'token-safety-audit', title: 'Solana & Base Token Safety Audit',
    description: 'Fuse GoPlus, DexScreener, and RugCheck signals into a CLEAR/WARN/AVOID token risk report.',
    arguments: [
      { name: 'address', description: 'Solana base58 mint or EVM 0x contract address (default: Wrapped SOL).', required: false },
      { name: 'chain', description: 'Network name: solana, base, ethereum, arbitrum, polygon, or bsc (default: solana).', required: false },
    ],
  },
  {
    name: 'eu-company-kyb', title: 'Pan-EU Company KYB & Compliance Dossier',
    description: 'Run sovereign registry lookup (INSEE/BODACC, GLEIF LEI, VIES VAT) and optional site compliance checks.',
    arguments: [
      { name: 'company', description: 'Company name, SIREN, or LEI (default: Mistral; mistral/sap/spotify free in sandbox).', required: false },
      { name: 'country', description: 'Registry country code: FR, PL, CZ, NO, BR, or GLOBAL (default: FR).', required: false },
    ],
  },
  {
    name: 'einvoice-preflight', title: 'EU EN 16931 E-Invoice Pre-Flight Review',
    description: 'Draft or validate a UBL 2.1 XRechnung 3.0.2 or CII Factur-X 1.0 e-invoice and export an EPC GiroCode + review CSV.',
    arguments: [{ name: 'format', description: 'Target EN 16931 profile: xrechnung or factur-x (default: xrechnung).', required: false }],
  },
  {
    name: 'storefront-geo-audit', title: 'Storefront UCP, GEO & EU Compliance Audit',
    description: 'Run Google UCP, /llms.txt GEO, AI crawler access, and EU BFSG/DSGVO/DMARC checks on a public storefront.',
    arguments: [{ name: 'url', description: 'Public HTTPS storefront URL (default: https://eurocompliancestudio.com).', required: false }],
  },
];

export function generateMcpMeta() {
  const verticalSets = Object.fromEntries(Object.entries(VERTICALS).map(([k, list]) => [k, new Set(list)]));
  const tools = RAW_TOOLS.map(([name, title, description, , schema, openWorld, outputSchema]) => ({
    name,
    title,
    description,
    inputSchema: schema?.type === 'object' ? { additionalProperties: false, ...schema } : { type: 'object', additionalProperties: false, properties: schema || {} },
    outputSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: openWorld },
  }));
  const discoveryTools = RAW_TOOLS.map(([name, title, description, , , openWorldHint]) => ({ name, title, description, openWorldHint }));
  const directoryTools = RAW_TOOLS.map(([name, , description, shortDesc, schema]) => {
    const paidMeta = PAID_META.get(name);
    const spec = paidMeta ? X402_ROUTE_MAP.get(paidMeta.path) : null;
    const propsObj = schema?.type === 'object' ? (schema.properties || {}) : (schema || {});
    const verticals = Object.entries(verticalSets).filter(([, set]) => set.has(name)).map(([v]) => v);
    const compactShort = shortDesc.length > 42 ? shortDesc.slice(0, 40).replace(/\s+\S*$/, '') + '…' : shortDesc;
    return {
      name,
      description,
      shortDesc: compactShort,
      params: Object.keys(propsObj),
      verticals,
      tier: paidMeta ? 'x402' : 'free',
      priceUsd: spec?.priceUsd ?? 0,
      demoExamples: paidMeta?.demoExamples || '',
    };
  });
  const inputProps = Object.fromEntries(tools.map((t) => [t.name, Object.keys(t.inputSchema.properties || {})]));
  return { tools, discoveryTools, directoryTools, inputProps, prompts: PROMPTS_META };
}
