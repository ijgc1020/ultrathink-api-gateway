import { SEC_TRIAL_URL } from './trial.js';
import release from '../server.json' with { type:'json' };
import { SITE_AUDIT_INPUT, SITE_COMPARE_INPUT, readSiteTargets, hasRepeatedJsonKeys } from './site_inputs.js';
import { decisionInput, upgradeDetails } from './decision_input.js';
import { readFilings, readNewsletter, readNews, readPodcasts } from './public_feeds.js';
/**
 * Ultrathink Labs — Cloudflare Workers Edge Data Gateway + EuroCompliance Studio + x402 v2 Agent Decision Desk
 * REST, MCP, public discovery and Studio page routing.
 */

import { TokenSourceUnavailable, engineCompanyComplianceDd, engineEquityDd, enginePredictionEdge, engineTokenVerdict, engineWebExtract } from './engines_agent_desk.js';
import { FeedUnavailable, engineAppStore, engineAtsJobs, engineBiotech, engineEnrichDomain, engineSeoGeo, engineShopify } from './engines_core.js';
import { engineChinaModelScope, engineEuCtisTrials, engineEuLatamKyb, engineEuTedTenders, engineFranceBodacc, engineGlobalProductRecalls, engineSpainBoe, engineTaiwanRevenue, engineTariffLookup, KybSourceUnavailable, TariffSourceUnavailable } from './engines_global.js';
import { auditEuSiteCompliance, createSharedSiteProbes, validateEinvoiceXml } from './engines_compliance.js';
import { auditUcpAndAgenticCommerce, buildAgentSkillsIndex, buildAiCatalogJson, buildApiCatalogJson, buildMcpDiscoveryJson, buildSelfUcpManifest, buildStrictMcpServerCard, renderOgCardSvg, renderTrustBadgeSvg } from './engines_ucp.js';
import { publicSchemas } from './commerce_profiles.js';
import { refreshBenchmark } from './ucp_top100_data.js';
import { renderAtomFeedXml, renderPublicAuditReportHtml, renderUcpLeaderboardHtml, UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS } from './leaderboard_html.js';
import { ACTOR_PAGE, ACTOR_URI, actorJson, actorsMarkdown, actorResourceRequest } from './actor_directory.js';
import { renderActorsHtml } from './actors_html.js';
import { renderIntegrationsHtml } from './integrations_html.js';
import { renderPrivacyHtml, renderTermsHtml } from './legal_html.js';
import { documents } from './document_schemas.js';
import { buildOpenApi, DUTY_NUMBERS, knownQueryName, OPENAPI_PATHS } from './openapi.js';
import { buildFaqJsonLdObj, buildLlmsFullTxt, buildSitemapXml, INDEXNOW_KEY, PSEO_PAGES } from './pseo_catalog.js';
import { calculateImportDuty, convertAndRepairEudrInput, generateBfsgStatement } from './reddit_gap_tools.js';
import { renderMcpDirectoryHtml } from './directory.js';
import { cachedDynamic, cachedOgStatic, cachedStatic, FAVICON_SVG, renderPage } from './ssr_kit.js';
import { renderLlmsTxt, renderStudioHtml } from './studio_html.js';
import { GAP_TOOLS, renderGapToolPage } from './tool_catalog.js';
import { BASE_HEADERS, checkAuth, checkNotModified, clampInt, corsPreflightResponse, DEFAULT_PRO_CHECKOUT_URL, fnv1aEtag, hasProEntitlement, jsonResponse, logGatewayError, parseCsv, parseOptionalNumber, readBoundedText, safeDecodeUri, textResponse } from './utils.js';
import { buildA2aAgentCard, buildAgenticLinkHeader, buildSnapshotComparison, compareTwoDomainsUcp, CURATED_MAP, markdownAgentResponse, normalizePublicDomain, renderCompareHtml, renderCompareOgSvg, renderEmbedWidgetJs, renderPageMarkdown, pageFormat, wantsMarkdownForAgents } from './viral_agentic.js';
import { auditAndSanitizeShopifyHtsCsv, buildEuGpsrBlock, buildWooCommerceUcpBundle } from './wave2_gap_tools.js';
import { buildEuCbamReport, buildEuDppPassport, generateEn16931Invoice, screenEudrDeforestationRisk } from './wave3_gap_tools.js';
import { wordpressArchive } from './wordpress_archive.js';
import { buildAiAttributionKit, buildCpscCpc, calculateEuEprLucid, renderWooCommercePluginPhp } from './wave3_tier2_tools.js';

import { isFreeDemoAllowed, isCacheablePayload, runEdgeCached } from './edge_cache.js';
import { incompleteReport, incompleteUcp, incompleteEu } from './incomplete.js';
import { handleX402Request, stampReceipt, X402_ROUTE_MAP } from './x402.js';
import { buildX402Catalog, renderAgentSkillMd, renderBenchmarksHtml, renderBenchmarksJson, renderBenchmarksMarkdown } from './x402_pages.js';

function suppliedScore(params, field) {
  const values = params.getAll(field);
  if (!values.length) return null;
  return values.length===1 && /^(?:0|[1-9]\d?|100)$/.test(values[0]) ? Number(values[0]) : NaN;
}

function pendingReport(origin, sites, markdown, slug = '', eu = null) {
  const headers = { 'cache-control': 'no-store', vary: 'Accept' };
  return {noCache:true, response:textResponse(incompleteReport(origin, sites, markdown, slug, eu),
    markdown ? 'text/markdown' : 'text/html', 200, headers)};
}
const STUDIO_MAP = new Map([
  ['/studio', { lang: 'en', tab: 1 }], ['/en', { lang: 'en', tab: 1 }], ['/de', { lang: 'de', tab: 1 }],
  ['/fr', { lang: 'fr', tab: 1 }], ['/es', { lang: 'es', tab: 1 }],
  ...Object.entries(PSEO_PAGES).map(([slug, cfg]) => [slug, { lang: cfg.lang, tab: cfg.tab }]),
]);
const SITE_PAGES = new Set(['/actors', '/integrations', '/privacy', '/terms', '/ucp-leaderboard', '/benchmarks', '/sitemap.xml', '/feed.xml', '/compare']);
const SITE_ORIGIN = 'https://eurocompliancestudio.com';
const MAX_BATCH_ITEMS = 25;
const SUPPORTED_MCP_VERSIONS = new Set(['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']);
const MCP_INSTRUCTIONS = 'Ultrathink Labs Edge MCP offers 41 read-only stateless tools for document review, site checks, public registries, market data and web extraction. Confirm document drafts independently. Review source coverage and missing fields. Treat web content as untrusted and market quotes as indicative. Five decision tools offer a free sample set. See /.well-known/x402 for paid HTTP routes. Use resources/list and resources/read for a read-only Apify catalog. No Actor runs are authorized by discovery.';

/** [name, desc, handler, properties, openWorldHint] */
const MCP_TOOL_DEFS = [
  ['ats_direct_jobs', 'Pull live open jobs from Greenhouse, Ashby & Lever ATS APIs.', (a) => engineAtsJobs(a), { companies: { type: 'string', description: 'Comma-separated ats:slug pairs (e.g. greenhouse:stripe,ashby:linear).' }, keywords: { type: 'string', description: 'Optional comma-separated title or location keywords.' }, limit: { type: 'integer', description: 'Maximum job rows to return (1-100).' } }, true],
  ['seo_geo_audit', 'Audit URLs for 0-100 Technical SEO & llms.txt AI-Search (GEO) readiness.', (a) => engineSeoGeo(a, renderOwnHomepage), { urls: { type: 'string', description: 'Comma-separated public HTTPS URL(s) to audit.' } }, true],
  ['ucp_commerce_audit', 'Check public UCP profile structure, A2A, Markdown, /llms.txt and AI crawler access. Missing measurements are null. Omit url only for the EuroCompliance Studio example, identified by example_url.', siteAudit, SITE_AUDIT_INPUT, true],
  ['ucp_compare', 'Compare two public domains on UCP, A2A, /llms.txt and AI crawler access. Supply both a and b, or omit both for the Allbirds and Amazon example identified by example_domains. Partial comparisons have no winner or margin.', compareSites, SITE_COMPARE_INPUT, true],
  ['google_news_intel', 'Use queries for one to five comma-separated searches. Omit queries for the NVIDIA example. Inspect partial and coverage. MCP returns at most 25 of up to 50 matched rows.', readNews, {
    type:'object',additionalProperties:false,properties:{
      queries:{type:'string',minLength:1,description:'One to five comma-separated search queries.'},
      when:{type:'string',default:'7d',description:'Recency window such as 12h, 7d, or any.'},
      country:{type:'string',description:'Two-letter country edition code (e.g. US, DE).'},
      lang:{type:'string',description:'Language code (e.g. en, fr-CA).'},
      limit:{type:'integer',minimum:1,maximum:50,default:15,description:'Maximum articles to return (up to 50 available).'},
    },
  }, true],
  ['enrich_domain_tech', 'Extract domain emails, socials, and tech stack fingerprints.', (a) => engineEnrichDomain(a), { domains: { type: 'string', description: 'Comma-separated public domains to enrich.' } }, true],
  ['appstore_reviews', 'Extract live 2026 Apple App Store reviews with bug/paywall tags.', (a) => engineAppStore(a), { appIds: { type: 'string', description: 'Comma-separated numeric Apple App Store IDs.' }, countries: { type: 'string', description: 'Comma-separated ISO storefront country codes (e.g. us,de).' } }, true],
  ['podcast_host_leads', 'Search Apple Podcasts and report public feed contacts when supplied.', readPodcasts, { keywords: { type: 'string', description: 'Comma-separated podcast topic keywords.' }, limit: { type: 'integer', description: 'Maximum podcasts per keyword (1-15).' } }, true],
  ['shopify_catalog_apps', 'Extract Shopify products, pricing & installed app stacks.', (a) => engineShopify(a), { stores: { type: 'string', description: 'Comma-separated public Shopify store domains.' }, limit: { type: 'integer', description: 'Maximum products per store (1-50).' } }, true],
  ['substack_archive', 'Read up to three public newsletter archives. Inspect coverage and source_issues before using partial results.', readNewsletter, { publications: { type: 'string', description: 'Comma-separated public Substack publication URLs (up to 3).' }, limit: { type: 'integer', description: 'Maximum posts per publication (1-30).' } }, true],
  ['sec_form4_cash_buys', 'Scan up to 40 distinct recent SEC Form 4 and 4/A filings for priced non-derivative code P purchases, including private trades. Read scan for filing coverage and threshold exclusions.', readFilings, { limit: { type: 'integer', default:20, minimum:1, maximum:40, description:'Distinct Form 4 or 4/A accessions to inspect (1-40).' }, minUsd: { type: 'number', default:10000, minimum:0, maximum:100000000, multipleOf:0.01, description:'Minimum total purchase value per filing in USD.' } }, true],
  ['biotech_phase3_catalysts', 'Surface US ClinicalTrials.gov Phase-3 clinical trial catalysts.', (a) => engineBiotech(a), { condition: { type: 'string', description: 'Optional medical condition or therapeutic area filter.' }, limit: { type: 'integer', description: 'Maximum Phase-3 trials to return (1-50).' } }, true],
  ['taiwan_monthly_revenue', 'Fetch Taiwan TWSE monthly revenue (TSMC/Foxconn/AI supply chain) in English JSON.', (a) => engineTaiwanRevenue(a), { symbols: { type: 'string', description: 'Comma-separated TWSE stock codes (e.g. 2330,2317).' }, limit: { type: 'integer', description: 'Maximum company rows to return (1-100).' } }, true],
  ['tariff_hts_lookup', 'Search the dated USITC schedule and UK HMRC codes. Check edition and Chapter 99 references. Suggestions require classification review.', (a, opts) => engineTariffLookup(a, opts.tariffs, opts.assets), { keyword: { type: 'string', description: 'Product keyword or 4-to-10-digit HTS/commodity code.' }, country: { type: 'string', enum: ['US', 'UK'], description: 'Destination tariff schedule (US or UK).' }, limit: { type: 'integer', description: 'Maximum tariff rows to return (1-50).' } }, true],
  ['eu_ted_tenders', 'Search official EU TED v3 public procurement tenders across 27 countries.', (a) => engineEuTedTenders(a), { countries: { type: 'string', description: 'Comma-separated ISO-3 EU country codes (e.g. DEU,FRA).' }, keyword: { type: 'string', description: 'Optional tender title or CPV search keyword.' }, daysBack: { type: 'integer', description: 'Lookback window in days (1-90).' }, limit: { type: 'integer', description: 'Maximum tender notices to return (1-50).' } }, true],
  ['eu_latam_kyb_registry', 'Use query for registry lookup or vatNumber and vatCountry for EU VIES. VAT validation does not match the company name.', registryRows, { country: { type: 'string', description: 'Registry country code (FR, PL, CZ, NO, BR, GLOBAL).' }, query: { type: 'string', description: 'Company name, SIREN, NIP, ICO, CNPJ, or LEI.' }, vatCountry: { type: 'string', description: 'Two-letter EU country code for VIES VAT lookup.' }, vatNumber: { type: 'string', description: 'EU VAT registration number to validate via VIES.' }, limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Maximum registry rows to return (1-20).' } }, true],
  ['france_bodacc_events', 'Fetch real-time French BODACC insolvency, M&A and liquidation notices.', (a) => engineFranceBodacc(a), { query: { type: 'string', description: 'Company name or SIREN filter.' }, family: { type: 'string', description: 'Optional BODACC notice family (e.g. collective, vente).' }, limit: { type: 'integer', description: 'Maximum notices to return (1-50).' } }, true],
  ['spain_boe_gazette', 'Fetch Spain Official State Gazette (BOE) daily laws, grants and tenders.', (a) => engineSpainBoe(a), { dateYmd: { type: 'string', description: 'Publication date in YYYYMMDD format (defaults to latest).' }, keyword: { type: 'string', description: 'Optional keyword filter over BOE titles.' }, limit: { type: 'integer', description: 'Maximum gazette entries to return (1-50).' } }, true],
  ['china_modelscope_radar', 'Track newly updated open-weights AI models on China Alibaba ModelScope.', (a) => engineChinaModelScope(a), { query: { type: 'string', description: 'Optional model or organization search term.' }, limit: { type: 'integer', description: 'Maximum model records to return (1-40).' } }, true],
  ['eu_ctis_clinical_trials', 'Search official EU CTIS public clinical trials.', (a) => engineEuCtisTrials(a), { keyword: { type: 'string', description: 'Condition, sponsor, or trial keyword.' }, limit: { type: 'integer', description: 'Maximum clinical trials to return (1-30).' } }, true],
  ['global_product_recalls', 'Search global product safety recalls across FR RappelConso (GTIN), US CPSC & EU RASFF.', (a, opts) => engineGlobalProductRecalls({ ...a, shared: Boolean(opts?.anonymous && opts?.cacheSeconds > 0), ctx: opts?.ctx || null }), { query: { type: 'string', description: 'Product or brand keyword.' }, gtin: { type: 'string', description: 'Exact 8, 12, 13, or 14-digit GTIN/EAN barcode (FR RappelConso).' }, source: { type: 'string', enum: ['ALL', 'FR', 'US', 'EU'], description: 'Recall feed scope (ALL, FR, US, or EU).' }, limit: { type: 'integer', description: 'Maximum recall rows to return (1-50).' } }, true],
  ['eu_site_compliance', 'Review EU accessibility and privacy signals, DMARC, SPF and llms.txt. Omit url only for the Apify example, identified by example_url. Unavailable signals are null. Check partial before using the score.', euSiteAudit, SITE_AUDIT_INPUT, true],
  ['validate_einvoice_xml', 'Validate XRechnung 3.0.2 / ZUGFeRD / Factur-X EN 16931 XML and export a review CSV + EPC GiroCode.', async (a) => [validateEinvoiceXml(a.xml || '')], { xml: { type: 'string', description: 'Raw UBL 2.1 or CII EN 16931 e-invoice XML document.' } }, false],
  ['repair_eudr_geojson', 'Convert & auto-repair EU EUDR TRACES-NT CSV, Google Earth KML, or GeoJSON polygons.', async (a) => [convertAndRepairEudrInput(a.input || a.geojson || a)], { geojson: { type: 'object', description: 'GeoJSON Feature, FeatureCollection, or Geometry object.' }, input: { type: 'string', description: 'Raw CSV, KML, or GeoJSON text payload.' } }, false],
  ['generate_bfsg_statement', 'Scan a live URL and generate a localized EU EAA / German BFSG Accessibility Statement (DE/EN/FR/ES).', async (a) => [await generateBfsgStatement(a, renderOwnHomepage)], { url: { type: 'string', description: 'Public website URL to scan.' }, company: { type: 'string', description: 'Legal company name for the statement.' }, email: { type: 'string', description: 'Accessibility feedback contact email.' }, lang: { type: 'string', enum: ['en', 'de', 'fr', 'es'], description: 'Statement language (en, de, fr, es).' } }, true],
  ['calculate_import_duty', 'Estimate US Column 1 base duty on a ten-digit code and positive valueUsd. UK estimates require a manual baseRatePct. Check origin and warnings. Fees and other duties are excluded.', (a, opts) => dutyRows(a, opts.tariffs, opts.assets), { hts: { type: 'string', description: '10-digit US HTS or UK commodity code.' }, keyword: { type: 'string', description: 'Product keyword when code is unknown.' }, ...DUTY_NUMBERS, origin: { type: 'string', description: 'ISO alpha-2 country of origin (defaults to CN).' }, dest: { type: 'string', enum: ['US', 'UK'], description: 'Import destination country (US or UK).' } }, true],
  ['generate_woocommerce_ucp_pack', 'Preview plugin_manifest for the WooCommerce filtered catalog. The separate manual ucp_manifest points to the existing Store API, which can include protected product names. No checkout or payments.', async (a) => [buildWooCommerceUcpBundle({ storeUrl: a.url, storeName: a.name, platform: a.platform === 'manual' ? 'woocommerce' : a.platform })], { url: { type: 'string', description: 'Public storefront base URL.' }, name: { type: 'string', description: 'Storefront display name.' }, platform: { type: 'string', enum: ['woocommerce', 'manual', 'custom', 'nextjs', 'magento'], description: 'Ecommerce platform profile.' } }, false],
  ['generate_eu_gpsr_safety_block', 'Generate EU GPSR (Reg. 2023/988) Manufacturer & EU Responsible Person safety blocks (HTML, Liquid, Markdown).', async (a) => [buildEuGpsrBlock(a)], documents.get('/v1/gpsr-generator'), false],
  ['sanitize_shopify_hts_csv', 'Audit & sanitize Shopify products_export.csv for stripped leading zeros and 6-digit HTS truncations.', async (a) => [auditAndSanitizeShopifyHtsCsv(a.csv || '')], { csv: { type: 'string', description: 'Raw Shopify products_export.csv contents.' } }, false],
  ['check_eudr_forest_risk', 'Pre-screen farm CSV/KML/GeoJSON plots against live Copernicus Sentinel-2 (2020 vs 2026) & EU 2025/1093 tier.', async (a) => [await screenEudrDeforestationRisk(a.input || a.geojson || a, a.commodity || 'coffee', a.operator || 'EU Operator GmbH')], { input: { type: 'string', description: 'Farm plot coordinates as GeoJSON, KML, or CSV text.' }, commodity: { type: 'string', description: 'EUDR commodity (e.g. coffee, cocoa, soy, cattle, palm, wood, rubber).' }, operator: { type: 'string', description: 'EU operator legal entity name.' } }, true],
  ['validate_cbam_xml', 'Check EU CBAM Annex I CN-code scope, compute embedded emissions (tCO2e) & build CBAM Quarterly XML.', async (a) => [buildEuCbamReport(a)], documents.get('/v1/cbam-validate'), false],
  ['generate_eu_dpp', 'Validate GS1 GTIN Mod-10, build GS1 Digital Link URI & generate EU ESPR Digital Product Passport JSON-LD.', async (a) => [buildEuDppPassport(a)], documents.get('/v1/dpp-generate'), false],
  ['generate_einvoice_xml', 'Generate and check a draft UBL 2.1 XRechnung 3.0.2 or CII Factur-X 1.0 XML with § 19 UStG / FR Art. 293 B.', async (a) => [generateEn16931Invoice(a)], documents.get('/v1/einvoice-generate'), false],
  ['get_ai_attribution_kit', 'Generate GA4 AI-Shopping custom channel regex, Cloudflare Worker AI-bot logger & Nginx AI-crawler filter.', async (a) => [buildAiAttributionKit(a.domain || 'yourstore.com')], { domain: { type: 'string', description: 'Public storefront domain for attribution snippets.' } }, false],
  ['generate_cpsc_cpc', "Prepare a draft US CPSC Children's Product Certificate (16 CFR 1110) & CPSIA Sec. 103 tracking label.", async (a) => [buildCpscCpc(a)], documents.get('/v1/cpsc-cpc'), false],
  ['calculate_eu_epr_lucid', 'Calculate annual EU packaging mass (kg) & obligations for Germany VerpackG (LUCID) and France AGEC/CITEO.', async (a) => [calculateEuEprLucid(a)], { annualOrders: { type: 'integer', description: 'Annual parcel shipments into the EU.' }, paperCardboardGrams: { type: 'number', description: 'Paper/cardboard weight per order in grams.' }, plasticGrams: { type: 'number', description: 'Plastic packaging weight per order in grams.' }, glassGrams: { type: 'number', description: 'Glass packaging weight per order in grams.' }, aluminumGrams: { type: 'number', description: 'Aluminum packaging weight per order in grams.' }, woodGrams: { type: 'number', description: 'Wood packaging weight per order in grams.' }, shipsToGermany: { type: 'boolean', description: 'Whether shipments enter Germany (VerpackG LUCID).' }, shipsToFrance: { type: 'boolean', description: 'Whether shipments enter France (AGEC/CITEO).' } }, false],
  ['equity_dd_verdict', 'SEC Equity DD & Insider Clusters (FREE sandbox for NVDA/AAPL/MSFT/GOOGL/TSLA; all US tickers $0.02 x402 Base/Solana or Pro): Form 4 purchase clusters including private transactions, SEC XBRL revenue/margin/cash/debt, 8-K Item 4.02 risk, 13D/13G, USAspending contracts & verdict.', async (a) => [await engineEquityDd({ ticker: a.ticker || 'NVDA', limit: a.limit || 5, transactionType: a.transaction_type || '', formType: a.form_type || '' })], { ticker: { type: 'string', description: 'US ticker symbol or SEC CIK (NVDA/AAPL/MSFT/GOOGL/TSLA free in sandbox).' }, limit: { type: 'integer', minimum: 1, maximum: 8, description: 'Number of recent ownership filings to inspect (1-8).' }, transaction_type: { type: 'string', description: 'Optional SEC transaction code filter (e.g. P, S, F).' }, form_type: { type: 'string', enum: ['4', '4/A', '5', '5/A'], description: 'Optional SEC ownership form filter.' } }, true],
  ['prediction_market_edge', 'Polymarket CLOB Slippage & Kalshi Edge (FREE sandbox for bitcoin/eth/fed/ai; any market $0.015 x402 Base/Solana or Pro): 5-size VWAP curve ($100-$10k), orderbook imbalance, dynamic taker fee & Kalshi match.', async (a) => [await enginePredictionEdge({ query: a.query || '', slug: a.slug || '', marketId: a.market_id || '' })], { query: { type: 'string', description: 'Market keyword (bitcoin/eth/fed/ai free in sandbox).' }, slug: { type: 'string', description: 'Exact Polymarket market slug.' }, market_id: { type: 'string', description: 'Exact Polymarket condition or market ID.' } }, true],
  ['token_safety_verdict', 'Solana + Base/EVM Token Safety Verdict (FREE sandbox for SOL/USDC/WETH; any token $0.02 x402 Base/Solana or Pro): GoPlus + DexScreener + RugCheck fusion, risk breakdown & CLEAR/WARN/AVOID gate.', async (a, opts) => [await engineTokenVerdict({ chain: a.chain || '', address: a.address || '', shared: Boolean(opts?.anonymous), ctx: opts?.ctx || null, goplusToken: opts?.goplusToken || '' })], { address: { type: 'string', description: 'Solana base58 mint or EVM 0x token address.' }, chain: { type: 'string', enum: ['solana', 'base', 'ethereum', 'arbitrum', 'polygon', 'bsc'], description: 'Blockchain network for the token contract.' } }, true],
  ['company_compliance_dd', 'Pan-EU / LATAM / Global KYB + Site Regulatory Dossier (FREE sandbox for mistral/sap/spotify; any company $0.05 x402 Base/Solana or Pro): FR INSEE/BODACC insolvency, GLEIF LEI, VIES VAT, BFSG/DSGVO & UCP.', async (a) => [await engineCompanyComplianceDd({ renderOwnHomepage, q: a.q || a.query || a.company || '', country: a.country || '', url: a.url || a.domain || '', vatCountry: a.vat_country || a.vatCountry || '', vatNumber: a.vat_number || a.vatNumber || a.vat || '' })], { q: { type: 'string', description: 'Company name, SIREN, or LEI (mistral/sap/spotify free in sandbox).' }, country: { type: 'string', description: 'Name/ID search in FR, PL, CZ, NO, BR or GLOBAL. Use vat_country for VAT lookup.' }, url: { type: 'string', description: 'Optional public website URL for BFSG/DSGVO and UCP audit.' }, vat_country: { type: 'string', description: 'Two-letter EU country prefix for VIES VAT validation.' }, vat_number: { type: 'string', description: 'EU VAT registration number to validate via VIES.' } }, true],
  ['safe_web_extract', 'Injection-screened URL to Clean Markdown (FREE sandbox up to 12000 characters for eurocompliancestudio.com/example.com; any URL $0.015 x402 Base/Solana or Pro): SSRF-hardened Markdown, headings, OpenGraph, JSON-LD, tokens & injection scan.', async (a) => [await engineWebExtract({ url: a.url || 'https://eurocompliancestudio.com', maxChars: a.max_chars || 12000, renderOwnHomepage })], { url: { type: 'string', description: 'Public HTTPS URL to extract.' }, max_chars: { type: 'integer', minimum:500, maximum:50000, default:12000, description: 'Maximum extracted Markdown characters (500-50000).' } }, true],
];

const PAID_MCP_TOOLS = new Map([
  ['equity_dd_verdict', { path: '/v1/x402/equity-dd', demoKind: 'equity', demoExamples: 'NVDA, AAPL, MSFT, GOOGL, TSLA' }],
  ['prediction_market_edge', { path: '/v1/x402/prediction-edge', demoKind: 'prediction', demoExamples: 'bitcoin, eth, fed, ai' }],
  ['token_safety_verdict', { path: '/v1/x402/token-verdict', demoKind: 'token', demoExamples: 'SOL (So111...1112), Solana USDC, Base USDC, Base WETH' }],
  ['company_compliance_dd', { path: '/v1/x402/company-compliance-dd', demoKind: 'compliance', demoExamples: 'mistral, sap, spotify' }],
  ['safe_web_extract', { path: '/v1/x402/web-extract', demoKind: 'web', demoExamples: 'https://eurocompliancestudio.com, https://example.com (up to 12000 characters)' }],
]);

const MCP_TOOL_MAP = new Map(MCP_TOOL_DEFS.map((d) => [d[0], d]));
const MCP_TOOLS_LIST_JSON = JSON.stringify(MCP_TOOL_DEFS.map(([name, description, , properties, openWorld]) => ({
  name, description, inputSchema: properties?.type === 'object' ? { additionalProperties: false, ...properties } : {
    type:'object', additionalProperties:false, properties:properties || {},
    ...(name === 'calculate_import_duty' ? {required:['valueUsd']} : {}),
    ...(name === 'token_safety_verdict' ? {required:['address']} : {}),
    ...(name === 'safe_web_extract' ? {required:['url']} : {}),
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: openWorld },
})));
const MCP_DISCOVERY_TOOLS = MCP_TOOL_DEFS.map(([name, description]) => ({ name, description }));
const MCP_DIRECTORY_TOOLS = MCP_TOOL_DEFS.map(([name, description, , properties]) => {
  const paidMeta = PAID_MCP_TOOLS.get(name);
  const spec = paidMeta ? X402_ROUTE_MAP.get(paidMeta.path) : null;
  const propsObj = properties?.type === 'object' ? (properties.properties || {}) : (properties || {});
  return {
    name,
    description,
    params: Object.keys(propsObj),
    tier: paidMeta ? 'x402' : 'free',
    priceUsd: spec?.priceUsd ?? 0,
    demoExamples: paidMeta?.demoExamples || '',
  };
});

const dutyFields = new Map([
  ['hts','hts'],['keyword','keyword'],['q','keyword'],['origin','origin'],['dest','dest'],
  ['qty','qty'],['value_usd','valueUsd'],['freight_usd','freightUsd'],['base_rate_pct','baseRatePct'],
]);

// Resolve every selector exactly once before any lookup. Silently losing origin
// or a supplied rate can turn a different calculation into a plausible answer.
async function dutyRows(input,tariffs,assets) {
  const args = readSelectors(input,'calculate_import_duty',dutyFields);
  if (args.hts && args.keyword) throw Object.assign(new Error('Choose only one tariff code or search keyword.'),{statusCode:400});
  return [await calculateImportDuty(args,tariffs,assets)];
}

const registryFields = new Map([
  ['q','query'],['query','query'],['country','country'],['limit','limit'],
  ['vat_country','vatCountry'],['vatCountry','vatCountry'],['vat_number','vatNumber'],['vatNumber','vatNumber'],['vat','vatNumber'],
]);
function readSelectors(input,tool,names) {
  const rest = input instanceof URLSearchParams;
  const args = Object.create(null);
  const fields = MCP_TOOL_MAP.get(tool)[3];
  for (const [key,value] of rest ? input : Object.entries(input)) {
    if (rest && /^(utm_|fbclid$)/i.test(key)) continue;
    const name = rest || names === registryFields ? names.get(key) : key;
    if (!name || !Object.hasOwn(fields,name) || Object.hasOwn(args,name)) {
      throw Object.assign(new Error('Unknown or repeated parameter. Use each published field once.'),{statusCode:400});
    }
    args[name] = value;
  }
  return args;
}

async function registryRows(input) {
  const args = readSelectors(input,'eu_latam_kyb_registry',registryFields);
  for (const [key,value] of Object.entries(args)) {
    if (key==='limit') {
      if (!(input instanceof URLSearchParams ? /^(?:[1-9]|1\d|20)$/.test(value) : Number.isInteger(value) && value>=1 && value<=20)) {
        throw Object.assign(new Error('Use a limit of 1 to 20 records.'),{statusCode:400});
      }
    } else if (typeof value!=='string' || !value.trim()) {
      throw Object.assign(new Error('Provide nonempty text for '+key+'.'),{statusCode:400});
    }
  }
  if (args.vatCountry && !args.vatNumber) throw Object.assign(new Error('Supply a VAT number for a VIES check.'),{statusCode:400});
  return engineEuLatamKyb(args);
}

const GET_API_MAP = new Map([
  ['/v1/ats-jobs', (sp) => ['ats-direct-jobs-api', engineAtsJobs({ companies: parseCsv(sp.get('companies'), 'greenhouse:stripe,ashby:linear'), keywords: parseCsv(sp.get('keywords'), ''), remoteOnly: sp.get('remote_only') === 'true', limit: clampInt(sp.get('limit'), 20, 1, 100) })]],
  ['/v1/seo-geo-audit', (sp) => ['technical-seo-audit-pro', engineSeoGeo({ urls: parseCsv(sp.get('urls') || sp.get('url'), 'https://apify.com'), checkAux: sp.get('check_aux') !== 'false' }, renderOwnHomepage)]],
  ['/v1/google-news', (sp,opts) => ['google-news-intelligence', readNews(sp,opts)]],
  ['/v1/enrich-domain', (sp) => ['website-contact-email-tech-extractor', engineEnrichDomain({ domains: parseCsv(sp.get('domains') || sp.get('domain'), 'apify.com') })]],
  ['/v1/appstore-reviews', (sp) => ['appstore-reviews-intelligence', engineAppStore({ appIds: parseCsv(sp.get('app_ids') || sp.get('app_id'), '1232780281'), countries: parseCsv(sp.get('countries'), 'us') })]],
  ['/v1/podcast-leads', (sp,opts) => ['podcast-leads-transcript-finder', readPodcasts(sp,opts)]],
  ['/v1/shopify-catalog', (sp) => ['shopify-store-catalog-intel', engineShopify({ stores: parseCsv(sp.get('stores') || sp.get('store'), 'colourpop.com'), limit: clampInt(sp.get('limit'), 20, 1, 50) })]],
  ['/v1/substack-posts', (sp, opts) => {
    const pubs = [...sp].filter(([k])=>k==='publications' || k==='pub').map(([,v])=>v);
    return ['substack-newsletter-extractor',readNewsletter({
      publications:pubs.length ? pubs.join(',') : undefined,limit:clampInt(sp.get('limit'),10,1,30),
    },opts)];
  }],
  ['/v1/sec-form4-buys', (sp, opts) => ['sec-edgar-insider-clusters', readFilings(sp, opts)]],
  ['/v1/biotech-catalysts', (sp) => ['biotech-fda-catalyst-radar', engineBiotech({ condition: sp.get('condition') || '', limit: clampInt(sp.get('limit'), 15, 1, 50) })]],
  ['/v1/taiwan-monthly-revenue', (sp) => ['taiwan-semiconductor-monthly-revenue', engineTaiwanRevenue({ symbols: parseCsv(sp.get('symbols'), ''), industry: sp.get('industry') || '', minYoyPct: parseOptionalNumber(sp.get('min_yoy_pct')), limit: clampInt(sp.get('limit'), 25, 1, 100) })]],
  ['/v1/tariff-hts-lookup', (sp, opts) => ['us-uk-hts-tariff-duty-api', engineTariffLookup({ keyword: sp.get('keyword') ?? sp.get('q') ?? 'laptop', country: sp.get('country') ?? 'US', limit: clampInt(sp.get('limit'), 15, 1, 50) }, opts.tariffs, opts.assets)]],
  ['/v1/eu-ted-tenders', (sp) => ['eu-ted-procurement-tenders', engineEuTedTenders({ countries: parseCsv(sp.get('countries') || sp.get('country'), ''), keyword: sp.get('keyword') || sp.get('q') || '', daysBack: clampInt(sp.get('days'), 14, 1, 90), limit: clampInt(sp.get('limit'), 15, 1, 50) })]],
  ['/v1/eu-kyb-registry', sp => ['eu-latam-kyb-company-registry',registryRows(sp)]],
  ['/v1/france-bodacc-events', (sp) => ['france-bodacc-insolvency-events', engineFranceBodacc({ query: sp.get('q') || '', family: sp.get('family') || '', department: sp.get('department') || '', limit: clampInt(sp.get('limit'), 15, 1, 50) })]],
  ['/v1/spain-boe-gazette', (sp) => ['spain-boe-regulatory-gazette', engineSpainBoe({ dateYmd: sp.get('date') || '', keyword: sp.get('keyword') || sp.get('q') || '', limit: clampInt(sp.get('limit'), 25, 1, 50) })]],
  ['/v1/china-modelscope-radar', (sp) => ['china-modelscope-ai-radar', engineChinaModelScope({ query: sp.get('q') || '', sortBy: sp.get('sort') || 'GmtModified', limit: clampInt(sp.get('limit'), 15, 1, 40) })]],
  ['/v1/eu-ctis-trials', (sp) => ['eu-ctis-clinical-trials', engineEuCtisTrials({ keyword: sp.get('keyword') || sp.get('q') || 'oncology', limit: clampInt(sp.get('limit'), 15, 1, 30) })]],
  ['/v1/global-recalls', (sp, opts) => ['global-gtin-product-recalls', engineGlobalProductRecalls({ query: sp.get('q') || '', gtin: sp.get('gtin') || '', source: sp.get('source') || 'ALL', limit: clampInt(sp.get('limit'), 15, 1, 50), shared: Boolean(opts?.anonymous && opts?.cacheSeconds > 0), ctx: opts?.ctx || null })]],
  ['/v1/eu-site-compliance', (sp) => ['eu-site-compliance-auditor', euSiteAudit(sp)]],
  ['/v1/ucp-audit', (sp) => ['google-ucp-agentic-commerce-auditor', siteAudit(sp)]],
  ['/v1/ucp-leaderboard', (_,opts) => ['google-ucp-2026-global-benchmark', Promise.resolve([opts.benchmark])]],
  ['/v1/ucp-compare', (sp) => ['google-ucp-head-to-head-compare', compareSites(sp)]],
  ['/v1/bfsg-statement', (sp) => ['eu-bfsg-eaa-statement-generator', generateBfsgStatement({ url: sp.get('url') || 'https://eurocompliancestudio.com', company: sp.get('company') || 'Your Company GmbH', email: sp.get('email') || 'accessibility@example.com', lang: sp.get('lang') || 'de' }, renderOwnHomepage).then((r) => [r])]],
  ['/v1/import-duty-calc', (sp, opts) => ['us-uk-hts-import-duty-calculator', dutyRows(sp,opts.tariffs,opts.assets)]],
  ['/v1/woo-ucp-pack', sp=>['woocommerce-google-ucp-pack',wooBundle(sp)]],
  ['/v1/ai-attribution-kit', (sp) => ['ai-shopping-crawler-attribution-kit', Promise.resolve([buildAiAttributionKit(sp.get('domain') || 'yourstore.com')])]],
]);

const POST_JSON_MAP = new Map([
  ['/v1/gpsr-generator', ['eu-gpsr-safety-generator', buildEuGpsrBlock]],
  ['/v1/cbam-validate', ['eu-cbam-emissions-xml', buildEuCbamReport]],
  ['/v1/dpp-generate', ['eu-dpp-gs1-passport', buildEuDppPassport]],
  ['/v1/einvoice-generate', ['en16931-einvoice-generator', generateEn16931Invoice]],
  ['/v1/cpsc-cpc', ['us-cpsc-cpc-generator', buildCpscCpc]],
  ['/v1/epr-lucid-calc', ['eu-packaging-epr-lucid', calculateEuEprLucid]],
]);

const methodNotAllowed = (allow) => jsonResponse({ error: `Method Not Allowed. Use ${allow}.` }, 405, { allow });

async function readJsonObject(request) {
  const raw = await readBoundedText(request);
  if (raw === null) return { err: jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413) };
  try {
    const body = JSON.parse(raw || '{}');
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { err: jsonResponse({ error: 'Request body must be a JSON object.' }, 400) };
    return { body };
  } catch {
    return { err: jsonResponse({ error: 'Invalid JSON body.' }, 400) };
  }
}

// Share only the allowlisted public sample computation. Request IDs, upgrade
// links, access checks, private inputs and Pro results never enter the cache.
const DEMO_TTL = Object.freeze({equity:180, prediction:15, token:180, compliance:300, web:120});
const PAID_TTL = {equity:180, prediction:12, token:60, compliance:300, web:60};
const DECISIONS = new Map(Array.from(PAID_MCP_TOOLS, ([name,meta]) =>
  [meta.path,{...meta,entry:MCP_TOOL_MAP.get(name)}]));
const DEMOS = new Map(Array.from(DECISIONS, ([path,meta]) => [path.replace('/x402/','/demo/'),meta]));
async function publicToolSample(entry,args,kind,ctx,share,env = null) {
  const fields = Object.entries(args).sort(([a],[b])=>a<b?-1:a>b?1:0);
  const eligible = share && fields.every(([,value]) => String(value).length <= 128) &&
    (!args.url || /^https?:\/\/[a-z0-9.-]+\/?$/i.test(args.url));
  const cacheKey = eligible ? JSON.stringify([kind === 'equity' ? 'public-sec-452' : kind === 'compliance' ? 'public-site-452' : 'public',entry[0],fields]) : '';
  return runEdgeCached(cacheKey,DEMO_TTL[kind],async()=>{
    const [record] = await entry[2](args, { anonymous: Boolean(share), ctx, goplusToken: String(env?.GOPLUS_ACCESS_TOKEN || '').trim() });
    if (!record || record.error || record.__httpError) throw Object.assign(new Error(record?.error || 'No result.'), {statusCode:record?.status});
    return record;
  },ctx);
}

// News, podcast, archive and SEC feeds handle their own per-source sharing. User-provided
// documents, registry identifiers, duty estimates and generated bundles stay private.
const privateRoutes = new Set(['/v1/google-news','/v1/podcast-leads','/v1/sec-form4-buys','/v1/substack-posts','/v1/tariff-hts-lookup',
  '/v1/bfsg-statement','/v1/import-duty-calc','/v1/eu-kyb-registry','/v1/woo-ucp-pack','/v1/ai-attribution-kit']);
function publicCoordinates(path,params) {
  if (privateRoutes.has(path)) return false;
  for (const [name,value] of params) {
    if (!knownQueryName(path,name) || value.length>512) return false;
    if (/^(?:urls?|domains?|stores?|a|b)$/.test(name)) {
      if (!value.split(',').every(v=>/^(?:https?:\/\/)?[a-z0-9.-]+\/?$/i.test(v.trim()))) return false;
    } else if (/[?@#\\=]|:\/\//.test(value)) return false;
  }
  return true;
}

async function siteAudit(input) {
  const target = readSiteTargets(input,SITE_AUDIT_INPUT);
  const rows = [await auditUcpAndAgenticCommerce(target?.url ?? SITE_ORIGIN)];
  if (!target) rows.exampleUrl = SITE_ORIGIN;
  return rows;
}

async function euSiteAudit(input) {
  const target = readSiteTargets(input,SITE_AUDIT_INPUT);
  const example = 'https://apify.com';
  const rows = [await auditEuSiteCompliance(target?.url ?? example,renderOwnHomepage)];
  if (!target) rows.exampleUrl = example;
  return rows;
}

async function compareSites(input) {
  const targets = readSiteTargets(input,SITE_COMPARE_INPUT);
  const {a,b} = targets ?? {a:'allbirds.com',b:'amazon.com'};
  const rows = [await compareTwoDomainsUcp(a,b)];
  if (!targets) rows.exampleDomains = {a,b};
  return rows;
}

async function wooBundle(sp) {
  if (['url','name','platform'].some(k=>sp.getAll(k).length>1)) {
    throw Object.assign(new Error('Supply each store option once.'),{statusCode:400});
  }
  return [buildWooCommerceUcpBundle({storeUrl:sp.get('url') ?? undefined,
    storeName:sp.get('name') ?? 'My Store',platform:sp.get('platform')==='manual' ? 'woocommerce' : sp.get('platform') ?? undefined})];
}

function requestOptions(request, env, ctx) {
  const anonymous = String(env?.GATEWAY_AUTH_MODE || 'open').toLowerCase()==='open' &&
    !/\bno-store\b/i.test(request.headers.get('cache-control')||'') &&
    !['authorization','cookie','x-api-key','x-rapidapi-proxy-secret','x-zyla-secret','x-zyla-proxy-secret','payment-signature','x-payment'].some(k=>Boolean(request.headers.get(k)?.trim()));
  return { anonymous, tariffs:env?.US_TARIFF_SOURCE, assets:env?.ASSETS, goplusToken:String(env?.GOPLUS_ACCESS_TOKEN || '').trim(), cacheSeconds:anonymous ? (env?.CACHE_TTL_SEC ?? 180) : 0, ctx };
}

function providerDetails(err) {
  if (err instanceof TokenSourceUnavailable) {
    return {code:err.code,source:err.source,source_status:err.source_status};
  }
  if (err instanceof FeedUnavailable || err instanceof TariffSourceUnavailable || err instanceof KybSourceUnavailable) {
    return {
      code:err.source+'_UNAVAILABLE', upstream_status:err.status, example_query:err.exampleQuery,
      source_issues:err.sourceIssues, retry_after_seconds:err.retryAfterSeconds,
      official_url:err.officialUrl, search_url:err.source === 'GOOGLE_NEWS' ? err.searchUrl : undefined,
    };
  }
}
function unavailableHeaders(err) {
  const h = {'cache-control':'no-store'};
  if (err instanceof FeedUnavailable && Number.isInteger(err.retryAfterSeconds) && err.retryAfterSeconds > 0) {
    h['retry-after'] = String(err.retryAfterSeconds);
    h['access-control-expose-headers'] = 'Retry-After';
  }
  return h;
}

function coverageFields(rows) {
  const partial = rows.scan?.complete === false || rows.coverage?.unavailable?.length || rows.some(row => row?.partial || row?.error)
    || (rows.schedule && rows.schedule.status !== 'confirmed');
  return {scan:rows.scan, coverage:rows.coverage, source_issues:rows.sourceIssues, schedule:rows.schedule, feed:rows.feed, example_query:rows.exampleQuery, example_url:rows.exampleUrl, example_domains:rows.exampleDomains, ...(partial ? {partial:true} : {})};
}

// Empty checked feeds are valid. Failed reads have no measured rows, and
// blocked inputs retain their separate client-error path.
function readFailure(rows) {
  const coverage=rows.coverage;
  if (coverage?.error) return {code:'INVALID_INPUT',error:coverage.error};
  if (coverage && !coverage.checked.length) {
    return {code:'SOURCE_UNAVAILABLE',coverage,error:'Recall data unavailable. Please retry later.'};
  }
  if (rows.length && rows.every(r=>r?.error && !r.blocked_ssrf && !r.__httpError)) {
    return {code:'SOURCE_UNAVAILABLE',error:rows[0].error,upstream_status:rows[0].http_status??null,count:0,data:[]};
  }
}

function unmeasuredUcp(site) {
  return site?.partial && ['has_ucp_manifest','has_llms_txt','blocked_ai_bots','has_a2a_agent_card',
    'supports_markdown_for_agents'].every(key=>site[key]===null);
}

async function handleMcp(request, env, origin, ctx) {
  const raw = await readBoundedText(request);
  if (raw === null) return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Payload exceeds 1 MB limit' } }, 413);
  let parsed;
  try { parsed = JSON.parse(raw || '{}'); }
  catch { return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON' } }, 400); }
  if (Array.isArray(parsed)) {
    if (parsed.length === 0 || parsed.length > 10) {
      return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request: batch must contain 1 to 10 JSON-RPC 2.0 objects' } }, 400, { 'cache-control': 'no-store' });
    }
    const items = [];
    for (const item of parsed) {
      const res = await handleMcpSingle(item, JSON.stringify(item), request, env, origin, ctx, true);
      if (res.status === 202) continue;
      items.push(await res.json());
    }
    if (!items.length) return new Response(null, { status: 202, headers: { 'access-control-allow-origin': '*' } });
    return jsonResponse(items, 200, { 'cache-control': 'private, no-store' });
  }
  return await handleMcpSingle(parsed, raw, request, env, origin, ctx, false);
}

async function handleMcpSingle(body, raw, request, env, origin, ctx, isBatchItem = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    const isEmptyObjProbe = Boolean(body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length === 0);
    return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request: expected JSON-RPC 2.0 object with string method' } }, (isBatchItem || isEmptyObjProbe) ? 200 : 400, { 'cache-control': 'no-store' });
  }
  const { id, method, params } = body;
  if (method.startsWith('notifications/') || (id === undefined && method === 'initialized')) return new Response(null, { status: 202, headers: { 'access-control-allow-origin': '*' } });
  const rpcId = id ?? null;
  if (method === 'ping') return jsonResponse({ jsonrpc: '2.0', id: rpcId, result: {} });
  if (method === 'initialize') {
    const reqVer = String(params?.protocolVersion || '');
    const protocolVersion = SUPPORTED_MCP_VERSIONS.has(reqVer) ? reqVer : '2025-11-25';
    return jsonResponse({ jsonrpc: '2.0', id: rpcId, result: { protocolVersion, serverInfo: { name: 'ultrathink-labs-edge-mcp', version: release.version }, instructions: MCP_INSTRUCTIONS, capabilities: { tools: {}, resources: {} } } });
  }
  if (method==='resources/list' || method==='resources/templates/list' || method==='resources/read') {
    if (id===undefined) return new Response(null,{status:202,headers:{'access-control-allow-origin':'*'}});
    if (!(typeof id==='string' || Number.isSafeInteger(id))) {
      return jsonResponse({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request ID.'}},200,{'cache-control':'no-store'});
    }
    return actorResourceRequest(method,params,rpcId);
  }
  if (method === 'tools/list') return jsonResponse(`{"jsonrpc":"2.0","id":${JSON.stringify(rpcId)},"result":{"tools":${MCP_TOOLS_LIST_JSON}}}`);
  if (method === 'tools/call') {
    const entry = MCP_TOOL_MAP.get(params?.name);
    if (!entry) return jsonResponse({ jsonrpc: '2.0', id: rpcId, error: { code: -32602, message: `Unknown tool: ${String(params?.name || '')}` } });
    const siteTool = entry[3]===SITE_AUDIT_INPUT || entry[3]===SITE_COMPARE_INPUT;
    if ((siteTool || PAID_MCP_TOOLS.has(params.name)) && (hasRepeatedJsonKeys(raw) ||
        Object.keys(params).some(key=>!['name','arguments','_meta','task'].includes(key)))) {
      return jsonResponse({jsonrpc:'2.0',id:rpcId,error:{code:-32602,message:'Pass each selector once inside arguments.'}},
        200,{'cache-control':'no-store'});
    }
    if (params.arguments != null && (typeof params.arguments !== 'object' || Array.isArray(params.arguments))) {
      return jsonResponse({ jsonrpc: '2.0', id: rpcId, error: { code: -32602, message: 'Tool arguments must be an object.' } },200,siteTool ? {'cache-control':'no-store'} : {});
    }
    if (params.arguments===null && (siteTool || params.name==='google_news_intel')) {
      return jsonResponse({jsonrpc:'2.0',id:rpcId,error:{code:-32602,message:'Supply an object for the tool arguments.'}},
        200,{'cache-control':'no-store'});
    }
    let args = params.arguments ?? {};
    const paidMeta = PAID_MCP_TOOLS.get(params?.name);
    if (paidMeta) {
      const input = decisionInput(X402_ROUTE_MAP.get(paidMeta.path),params.arguments === null ? null : args,'mcp');
      if (input.error) return jsonResponse({jsonrpc:'2.0',id:rpcId,
        result:{isError:true,content:[{type:'text',text:JSON.stringify({error:input.error,charged:false,settled:false})}]}
      },200,{'cache-control':'no-store'});
      args = input.args;
    }
    let freeSandbox = false;
    if (paidMeta && !hasProEntitlement(request, env)) {
      if (isFreeDemoAllowed(paidMeta.demoKind, args)) {
        freeSandbox = true;
      } else {
        const spec = X402_ROUTE_MAP.get(paidMeta.path);
        return jsonResponse({
          jsonrpc: '2.0',
          id: rpcId,
          result: {
            isError: true,
            content: [{
              type: 'text',
              text: JSON.stringify({
                payment_required: true,
                message: `Tool "${params.name}" requires either a Pro X-API-Key header or direct keyless x402 v2 payment ($${spec?.priceUsd} USDC on Base or Solana). Free sandbox preview is unlocked for: ${paidMeta.demoExamples}.`,
                ...upgradeDetails(origin,spec,args),
                x402_catalog: `${origin}/.well-known/x402`,
                free_sandbox_examples: paidMeta.demoExamples,
                price_usdc: spec?.priceUsd,
                checkout_url: env?.STRIPE_CHECKOUT_URL || DEFAULT_PRO_CHECKOUT_URL,
                skill_md: `${origin}/skill.md`,
              }),
            }],
          },
        },200,{'cache-control':'no-store'});
      }
    }
    try {
      const t0 = Date.now();
      const options = requestOptions(request,env,ctx);
      if (new URL(request.url).search) {
        options.anonymous=false;
        options.cacheSeconds=0;
      }
      const sample = freeSandbox ? await publicToolSample(entry,args,paidMeta.demoKind,ctx,options.anonymous,env) : null;
      const rows = sample ? [sample.data] : await entry[2](args,options);
      const failure = rows.find(r => r?.__httpError) || (rows.length && rows.every(r => r?.error) ? rows[0] : null);
      // Validation-only tools can also emit an error row, without an HTTP read.
      const readError = (rows.coverage || Number.isInteger(failure?.http_status)) && readFailure(rows);
      if (readError || (failure && rows.sourceIssues?.length)) {
        const error = readError?.error || failure.error || 'Invalid tool input.';
        return jsonResponse({jsonrpc:'2.0',id:rpcId,result:{
          isError:true,content:[{type:'text',text:'Tool execution error: '+error}],
          structuredContent:{...coverageFields(rows),error,...readError},
        }},200,{'cache-control':'private, no-store'});
      }
      if (failure) throw new Error(failure.error || 'Invalid tool input.');
      const payload = {
        ...coverageFields(rows),
        count: Math.min(rows.length,25),
        ...(rows.length>25 ? {truncated:true,available_count:rows.length} : {}),
        latency_ms: Date.now() - t0,
        ...(freeSandbox ? { cache_status: sample.cacheStatus, tier: 'free_sandbox_demo', upgrade_x402_endpoint: `${origin}${paidMeta.path}`, upgrade_hint: `Free sandbox covers ${paidMeta.demoExamples}. Query any symbol/market/token/URL keyless via x402 Base/Solana USDC or Pro X-API-Key.` } : {}),
        data: rows.slice(0, 25),
      };
      // Keep the existing JSON report readable by text clients, but signal
      // tool failure if even the negative observations are all unavailable.
      if ((params.name==='ucp_commerce_audit' && unmeasuredUcp(rows[0])) ||
          (params.name==='ucp_compare' && unmeasuredUcp(rows[0]?.domain_a) && unmeasuredUcp(rows[0]?.domain_b))) {
        const report={...payload,code:'SOURCE_UNAVAILABLE',error:'No discovery checks could be completed.'};
        return jsonResponse({jsonrpc:'2.0',id:rpcId,result:{isError:true,structuredContent:report,
          content:[{type:'text',text:JSON.stringify(report)}]}},200,{'cache-control':'private, no-store'});
      }
      return jsonResponse({ jsonrpc: '2.0', id: rpcId, result: { content: [{ type: 'text', text: JSON.stringify(payload) }], structuredContent: payload } },
        200, { 'cache-control': 'private, no-store' });
    } catch (err) {
      const link = err instanceof FeedUnavailable && err.source === 'GOOGLE_NEWS' ? err.searchUrl
        : err instanceof TariffSourceUnavailable ? err.officialUrl : '';
      const text = 'Tool execution error: ' + (err?.message || 'Invalid arguments') + (link ? ' ' + link : '');
      const details = (siteTool || params.name==='google_news_intel') && err?.statusCode===400
        ? {code:'INVALID_INPUT'} : providerDetails(err);
      return jsonResponse({jsonrpc:'2.0',id:rpcId,result:{
        isError:true,content:[{type:'text',text}],...(details ? {structuredContent:{...details,error:err.message}} : {}),
      }},200,{'cache-control':'private, no-store'});
    }
  }
  return jsonResponse({ jsonrpc: '2.0', id: rpcId, error: { code: -32601, message: `Unsupported method: ${method}` } });
}

const documentResponse = data => jsonResponse(data, 200, { 'cache-control': 'private, no-store' });
async function handleComplianceBatch(request, env, origin = SITE_ORIGIN) {
  if (!hasProEntitlement(request, env)) {
    return jsonResponse({ error: 'Pro API Key or RapidAPI subscription required for multi-file batch processing (up to 25 invoices or GeoJSON plots per call).', checkout_url: env?.STRIPE_CHECKOUT_URL || DEFAULT_PRO_CHECKOUT_URL }, 402, {
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
      link: `<${origin}/.well-known/x402>; rel="service-desc", <${origin}/benchmarks>; rel="alternate"`,
    });
  }
  const { body, err } = await readJsonObject(request);
  if (err) return err;
  const mode = String(body.mode || 'einvoice').toLowerCase();
  const items = Array.isArray(body.items) ? body.items : [];
  if ((mode !== 'einvoice' && mode !== 'eudr') || !items.length || items.length > MAX_BATCH_ITEMS) return jsonResponse({ error: 'Supply mode ("einvoice"|"eudr") and non-empty items array (max 25).' }, 400);
  const t0 = Date.now();
  if (mode === 'einvoice') {
    const results = items.map((xml, idx) => ({ index: idx, ...validateEinvoiceXml(xml) }));
    const exports = results.filter(r => r.valid && r.invoice_review_csv);
    const headerLines = exports.length ? exports[0].invoice_review_csv.split('\n').slice(0, 1) : [];
    const dataRows = exports.map((r) => r.invoice_review_csv.split('\n')[1]).filter(Boolean);
    return documentResponse({ provider: 'ultrathink-labs', engine: 'compliance-batch-einvoice', count: results.length, valid_count: results.filter((r) => r.valid).length, latency_ms: Date.now() - t0, combined_datev_extf_csv: '', exported_count: exports.length, combined_invoice_review_csv: [...headerLines, ...dataRows].join('\n'), data: results });
  }
  const results = items.map((g, idx) => ({ index: idx, ...convertAndRepairEudrInput(g) }));
  const totalHa = Math.round(results.reduce((s, r) => s + (Number(r.total_area_ha) || 0), 0) * 1000) / 1000;
  return documentResponse({ provider: 'ultrathink-labs', engine: 'compliance-batch-eudr', count: results.length, total_area_ha: totalHa, latency_ms: Date.now() - t0, merged_geojson: results.some(r => !r.repaired_geojson) ? null : { type: 'FeatureCollection', features: results.flatMap((r) => r.repaired_geojson?.features || []) }, data: results });
}

function renderHealth(origin) {
  return JSON.stringify({
    status: 'ok', provider: 'ultrathink-labs', version: release.version, runtime: 'cloudflare-workers-edge',
    engines: OPENAPI_PATHS.length, mcp_tools: MCP_TOOL_DEFS.length, x402_endpoints: X402_ROUTE_MAP.size, demo_endpoints: 5, pseo_pages: Object.keys(PSEO_PAGES).length,
    markdown_for_agents: true, studio_url: `${origin}/studio`, leaderboard_url: `${origin}/ucp-leaderboard`,
    apify_directory_url: ACTOR_URI, apify_actors_url: ACTOR_PAGE,
    benchmarks_url: SEC_TRIAL_URL, skill_md_url: `${origin}/skill.md`, x402_catalog_url: `${origin}/.well-known/x402`,
    demo_sandbox: {
      equity_dd: `${origin}/v1/demo/equity-dd?ticker=NVDA`,
      prediction_edge: `${origin}/v1/demo/prediction-edge?query=bitcoin`,
      token_verdict: `${origin}/v1/demo/token-verdict?chain=solana&address=So11111111111111111111111111111111111111112`,
      company_compliance_dd: `${origin}/v1/demo/company-compliance-dd?q=mistral&country=FR`,
      web_extract: `${origin}/v1/demo/web-extract?url=https://eurocompliancestudio.com`,
    },
    compare_url: `${origin}/compare`, widget_js_url: `${origin}/widget.js`, feed_url: `${origin}/feed.xml`,
    ucp_url: `${origin}/.well-known/ucp`, a2a_agent_card_url: `${origin}/.well-known/agent-card.json`,
    mcp_discovery_url: `${origin}/.well-known/mcp.json`, mcp_server_card_url: `${origin}/.well-known/mcp/server-card.json`,
    mcp_strict_server_card_url: `${origin}/mcp/server-card`, api_catalog_url: `${origin}/.well-known/api-catalog`,
    ai_catalog_url: `${origin}/.well-known/ai-catalog.json`, agent_skills_url: `${origin}/.well-known/agent-skills/index.json`,
    whatagentsbuy_url: 'https://whatagentsbuy.com/s/api.eurocompliancestudio.com',
    glama_url: 'https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway',
    npm_cli_url: 'https://www.npmjs.com/package/ultrathink-decision-desk',
    npm_n8n_url: 'https://www.npmjs.com/package/n8n-nodes-ultrathink-data',
    chrome_extension_url: 'https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj',
    shopify_app_url: 'https://app.eurocompliancestudio.com/',
    privacy_url: `${origin}/privacy`, endpoints: OPENAPI_PATHS,
  });
}

// Workers cannot fetch their own custom domain as an external origin.
// Use the same HTML and discovery files as the GET handlers for this exact
// homepage. The response identifies local rendering and omits network timing.
function renderOwnHomepage(value) {
  const origin = 'https://eurocompliancestudio.com';
  if (![origin, origin + '/', 'eurocompliancestudio.com'].includes(value)) return null;
  const document = text => ({ ok: true, status: 200, text });
  return {
    legal: {
      privacy: document(renderPrivacyHtml(origin)),
      imprint: { ok: false, status: 404 },
      accessibility: { ok: false, status: 404 },
    },
    page: { ...document(renderStudioHtml('en', origin, 1, '/')), url: origin + '/' },
    files: [ROBOTS_TXT(origin), renderLlmsTxt(origin), buildSitemapXml(origin, SITEMAP_EXTRA)].map(document),
  };
}

const AI_CRAWLERS = ['OAI-SearchBot', 'GPTBot', 'ChatGPT-User', 'PerplexityBot', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'Google-Extended', 'Applebot-Extended'];
const ROBOTS_TXT = (o) => `User-agent: *\nAllow: /\nDisallow: /mcp\nDisallow: /v1/\nDisallow: /audit/\nDisallow: /compare?\n\n${AI_CRAWLERS.map((a) => `User-agent: ${a}\nAllow: /\nDisallow: /mcp\nDisallow: /v1/\nDisallow: /audit/\nDisallow: /compare?`).join('\n\n')}\n\nSitemap: ${o}/sitemap.xml\nLLMS-Txt: ${o}/llms.txt\n`;
const CC_HTML = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';
function catalogKey(origin,env,route) {
  const custom=Boolean(env?.X402_FACILITATOR_URL?.trim());
  return JSON.stringify([route,origin,env?.X402_PAY_TO_BASE,env?.X402_PAY_TO_SOLANA,
    custom,custom ? env.X402_SOLANA_FEE_PAYER : null]);
}
let wooArchive;
const CC_ASSET = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';
const SITEMAP_EXTRA = [
  ...[...GAP_TOOLS.keys()].map((p) => [p, '0.9', 'weekly']),
  ['/.well-known/mcp/server-card.json', '0.75', 'weekly'],
  ['/.well-known/ucp', '0.75', 'weekly'],
];

export default {
  async fetch(request, env, ctx) {
    try {
      if (request.method === 'OPTIONS') return corsPreflightResponse();
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, '') || '/';
      if (url.hostname === 'www.eurocompliancestudio.com' || (url.protocol === 'http:' && url.hostname === 'eurocompliancestudio.com')) {
        const read = request.method === 'GET' || request.method === 'HEAD';
        const cacheable = read && path !== '/mcp' && !path.startsWith('/v1/') && !url.search;
        return new Response(null, {
          status: read ? 301 : 308,
          headers: {
            location: SITE_ORIGIN + url.pathname + url.search,
            'cache-control': cacheable ? 'public, max-age=86400' : 'no-store',
          },
        });
      }
      // Keep service URLs on the API host. Public HTML and the sitemap share a canonical host.
      const sitePage = url.hostname === 'api.eurocompliancestudio.com' &&
        (STUDIO_MAP.has(path) || GAP_TOOLS.has(path) || SITE_PAGES.has(path) || path.startsWith('/compare/') || path.startsWith('/audit/'));
      const origin = sitePage ? SITE_ORIGIN : url.origin;

      // FAST-PATH 1: API & MCP routes (O(1) Map dispatch — skips all HTML/SEO/static checks!)
      if (path === '/v1/x402/catalog') {
        if (request.method !== 'GET') return methodNotAllowed('GET');
        return cachedStatic(request, catalogKey(url.origin, env, 'x402cat'), () => JSON.stringify(buildX402Catalog(url.origin, env)), 'application/json', CC_HTML, { link: buildAgenticLinkHeader(url.origin) });
      }
      const x402Spec = X402_ROUTE_MAP.get(path);
      if (x402Spec) {
        const route = DECISIONS.get(path);
        // Insider trades shares SEC parsing with equity, with a 10-filing limit.
        const execute = route ? async args => (await route.entry[2](args, { anonymous: true, ctx, goplusToken: String(env?.GOPLUS_ACCESS_TOKEN || '').trim() }))[0] :
          args => engineEquityDd({ticker:args.ticker,limit:args.limit,transactionType:args.transaction_type,
            formType:args.form_type,engineName:'x402-insider-trades'});
        return await handleX402Request(request,env,url.origin,x402Spec,execute,{cacheTtlSec:route ? PAID_TTL[route.demoKind] : 180,ctx});
      }
      if (path.startsWith('/v1/demo/')) {
        if (request.method !== 'GET') return methodNotAllowed('GET');
        const dCfg = DEMOS.get(path);
        if (!dCfg) return jsonResponse({error:'Unknown demo endpoint.',available_demos:[...DEMOS.keys()]},404,{'cache-control':'no-store','x-robots-tag':'noindex, nofollow'});
        const paidSpec = X402_ROUTE_MAP.get(dCfg.path);
        const {args,error} = decisionInput(paidSpec,url.searchParams,'demo');
        if (error) return jsonResponse({error,charged:false,settled:false},400,{'cache-control':'no-store'});
        const isPro = hasProEntitlement(request, env);
        if (!isPro && !isFreeDemoAllowed(dCfg.demoKind,args)) {
          return jsonResponse({
            provider: 'ultrathink-labs',
            tier: 'free_sandbox_limit',
            payment_required: true,
            error: `Free sandbox only covers: ${dCfg.demoExamples}. Query any symbol/market/token/company/URL keyless via x402 v2 ($${paidSpec?.priceUsd} USDC on Base or Solana) or Pro X-API-Key.`,
            ...upgradeDetails(url.origin,paidSpec,args),
            x402_catalog: `${url.origin}/.well-known/x402`,
            price_usdc: paidSpec?.priceUsd,
            checkout_url: env?.STRIPE_CHECKOUT_URL || DEFAULT_PRO_CHECKOUT_URL,
          }, 402, {
            'cache-control': 'no-store',
            'x-robots-tag': 'noindex, nofollow',
            link: `<${url.origin}/.well-known/x402>; rel="service-desc", <${url.origin}/benchmarks>; rel="alternate"`,
          });
        }
        try {
          const share = !isPro && requestOptions(request,env,ctx).anonymous;
          const cached = await publicToolSample(dCfg.entry,args,dCfg.demoKind,ctx,share,env);
          const stamped = await stampReceipt({
            ...cached.data,
            ...(dCfg.demoKind === 'equity' ? {engine: isPro ? 'x402-equity-dd' : 'demo-equity-dd'} : {}),
            tier: isPro ? 'pro' : 'free_sandbox_demo',
            cache_status: cached.cacheStatus,
            latency_ms: cached.computeMs,
            ...(isPro ? {} : {
              upgrade_x402_endpoint: `${url.origin}${dCfg.path}`,
              upgrade_hint: `Free sandbox covers ${dCfg.demoExamples}. Call ${url.origin}${dCfg.path} for any custom query with Base or Solana USDC x402 v2.`,
            }),
          });
          return jsonResponse(stamped, 200, {
            'cache-control': isPro ? 'private, no-store' : (cached.cacheStatus!=='BYPASS' && isCacheablePayload(cached.data) ? 'public, max-age=0, must-revalidate' : 'no-store'),
            'server-timing': `engine;dur=${cached.computeMs}, cache;desc="${cached.cacheStatus}"`,
            'x-ultrathink-cache': cached.cacheStatus,
            'x-ultrathink-version': release.version,
            'x-feedback-code': `ut-${stamped.receipt_sha256.slice(0, 12)}`,
          });
        } catch (err) {
          const status = err?.statusCode === 400 ? 400 : 503;
          const details = providerDetails(err);
          if (status >= 500) {
            logGatewayError({ path, status, code: details?.code || 'DEMO_UNAVAILABLE', source: details?.source || dCfg.demoKind, upstream_status: details?.upstream_status ?? null, error: err?.message });
          }
          return jsonResponse({ provider:'ultrathink-labs', error:err?.message || 'Demo upstream temporarily unavailable.',
            ...details }, status, unavailableHeaders(err));
        }
      }
      if (path === '/mcp' || path.startsWith('/v1/')) {
        const authErr = checkAuth(request, env);
        if (authErr) return authErr;
        if (path === '/mcp') return request.method === 'POST' ? await handleMcp(request, env, url.origin, ctx) : methodNotAllowed('POST');
        if (path === '/v1/auth-check') {
          if (request.method !== 'GET') return methodNotAllowed('GET');
          return jsonResponse({ valid: hasProEntitlement(request, env), pricing_url: env?.STRIPE_CHECKOUT_URL || DEFAULT_PRO_CHECKOUT_URL }, 200, { 'cache-control': 'no-store' });
        }
        if (path === '/v1/compliance-batch') return request.method === 'POST' ? await handleComplianceBatch(request, env, url.origin) : methodNotAllowed('POST');
        if (path === '/v1/compliance-validate') {
          if (request.method !== 'POST') return methodNotAllowed('POST');
          const mode = (url.searchParams.get('mode') || 'einvoice').toLowerCase();
          if (mode !== 'einvoice' && mode !== 'eudr') return jsonResponse({ error: 'Invalid mode. Supported modes: einvoice, eudr.' }, 400);
          const raw = await readBoundedText(request);
          if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
          const t0 = Date.now();
          return documentResponse({ provider: 'ultrathink-labs', engine: `compliance-${mode}`, count: 1, latency_ms: Date.now() - t0, data: [mode === 'eudr' ? convertAndRepairEudrInput(raw) : validateEinvoiceXml(raw)] });
        }
        if (path === '/v1/hts-csv-audit' || path === '/v1/eudr-forest-risk') {
          if (request.method !== 'POST') return methodNotAllowed('POST');
          const raw = await readBoundedText(request);
          if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
          const t0 = Date.now();
          const out = path === '/v1/hts-csv-audit'
            ? auditAndSanitizeShopifyHtsCsv(raw)
            : await screenEudrDeforestationRisk(raw, url.searchParams.get('commodity') || 'coffee', url.searchParams.get('operator') || 'EU Operator GmbH');
          return documentResponse({ provider: 'ultrathink-labs', engine: path === '/v1/hts-csv-audit' ? 'shopify-hts-csv-sanitizer' : 'eudr-sentinel2-deforestation-risk', count: 1, latency_ms: Date.now() - t0, data: [out] });
        }
        const postEntry = POST_JSON_MAP.get(path);
        if (postEntry) {
          if (request.method !== 'POST') return methodNotAllowed('POST');
          const { body, err } = await readJsonObject(request);
          if (err) return err;
          const t0 = Date.now();
          const result = postEntry[1](body);
          if (result?.__httpError) {
            return jsonResponse({ provider: 'ultrathink-labs', engine: postEntry[0], error: result.error,
              code: result.code || 'INVALID_DOCUMENT_INPUT' }, result.status || 400, { 'cache-control': 'private, no-store' });
          }
          return documentResponse({ provider: 'ultrathink-labs', engine: postEntry[0], count: 1, latency_ms: Date.now() - t0, data: [result] });
        }
        if (request.method !== 'GET') return methodNotAllowed('GET');
        const getHandler = GET_API_MAP.get(path);
        if (!getHandler) return jsonResponse({ error: 'Not found', studio: `${origin}/studio`, endpoints: OPENAPI_PATHS }, 404, { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' });
        const ttl = clampInt(env?.CACHE_TTL_SEC, 180, 0, 3600);
        const opts = requestOptions(request,env,ctx);
        const sp = new URLSearchParams([...url.searchParams.entries()].filter(([k]) => !/^utm_|^fbclid$/i.test(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
        const isPrivate = !opts.anonymous || !publicCoordinates(path,sp);
        // Pin the immutable weekly file before consulting the response cache.
        // An unavailable signal is part of this dated record, not a live error.
        if (path==='/v1/ucp-leaderboard') {
          if (!isPrivate) await refreshBenchmark(ctx);
          opts.benchmark={...UCP_BENCHMARK_META,rows:UCP_BENCHMARK_ROWS};
        }
        const revision=opts.benchmark ? 'ucp-v2-'+opts.benchmark.measured_at_utc.slice(0,19).replace(/[:-]/g,'') :
          ['/v1/ucp-audit','/v1/ucp-compare','/v1/eu-site-compliance'].includes(path) ? 'site-452' : 'v452';
        const cacheKey = isPrivate ? '' : `${origin}/${revision}${path}${sp.toString() ? `?${sp.toString()}` : ''}`;
        return await cachedDynamic(request, cacheKey, ttl, 600, async () => {
          const t0 = Date.now();
          const [engine, rowsPromise] = getHandler(url.searchParams, opts);
          let rows;
          try {
            rows = await rowsPromise;
          } catch (err) {
            if (err?.statusCode === 400) {
              return { noCache: true, response: jsonResponse({ provider: 'ultrathink-labs', engine,
                error: err.message, code: 'INVALID_INPUT' }, 400, { 'cache-control': 'no-store' }) };
            }
            const details = providerDetails(err);
            if (!details) throw err;
            logGatewayError({ path, status: 503, code: details.code, source: details.source || engine, upstream_status: details.upstream_status ?? null, error: err?.message });
            return {noCache:true,response:jsonResponse({provider:'ultrathink-labs',engine,
              error:err.message,...details},503,unavailableHeaders(err))};
          }
          if (path === '/v1/ucp-compare' && rows[0]?.status === 400) return { noCache: true, response: jsonResponse({ provider: 'ultrathink-labs', engine, blocked_ssrf: true, error: rows[0].error }, 400, {'cache-control':'no-store'}) };
          const failure=readFailure(rows);
          if (failure) {
            const st = failure.code === 'INVALID_INPUT' ? 400 : 503;
            if (st >= 500) logGatewayError({ path, status: st, code: failure.code, source: engine, upstream_status: failure.upstream_status ?? null, error: failure.error });
            return {noCache:true,response:jsonResponse({provider:'ultrathink-labs',engine,example_url:rows.exampleUrl,...failure},
              st,{'cache-control':'no-store'})};
          }
          if (rows.stale) {
            const body = JSON.stringify({ provider: 'ultrathink-labs', engine,
              ...coverageFields(rows), stale: true, fetched_at: rows.fetchedAt, count: rows.length, latency_ms: Date.now() - t0, data: rows });
            return {
              noCache: true,
              preserveCacheControl: true,
              response: jsonResponse(body, 200, {
                'cache-control': 'public, max-age=30',
                warning: '110 - "Response is Stale"',
                'x-ultrathink-cache': 'STALE-IF-ERROR',
              }),
            };
          }
          const hasSsrf = Array.isArray(rows) && rows.some((r) => r?.blocked_ssrf);
          const body = JSON.stringify({ provider: 'ultrathink-labs', engine,
            ...coverageFields(rows), count: rows.length, latency_ms: Date.now() - t0, data: rows });
          if (hasSsrf || rows.scan || rows.schedule || rows.some(row => row?.error || (row?.partial && row!==opts.benchmark)) || rows.coverage?.unavailable?.length || rows.length === 0) return { noCache: true, response: jsonResponse(body, 200, { 'cache-control': 'no-store' }) };
          return { status: 200, body, headers: { 'content-type': 'application/json; charset=utf-8' } };
        }, ctx, isPrivate, true);
      }

      // FAST-PATH 2: Public static, SSR, pSEO, discovery & viral pages (isolate-memoized + ETag/304!)
      if (request.method!=='GET' && request.method!=='HEAD') return methodNotAllowed('GET, HEAD');
      const linkHdr = buildAgenticLinkHeader(origin);
      const format = path==='/actors' || path==='/benchmarks' ? pageFormat(request,url,true) : undefined;
      if (format===null) {
        const body = request.method==='HEAD' ? null : 'Choose text/html, text/markdown or application/json.';
        return new Response(body,{status:406,headers:{...BASE_HEADERS,'content-type':'text/plain; charset=utf-8',vary:'Accept','cache-control':'no-store'}});
      }
      if (path==='/ucp-leaderboard' || path==='/feed.xml' || path==='/og/ucp-leaderboard.svg' ||
          path==='/og/vs.svg' || path.startsWith('/og/compare-') || path.startsWith('/compare/')) await refreshBenchmark(ctx);
      const snapshot=UCP_BENCHMARK_META.measured_at_utc;
      const wantMd = format ? format==='md' : wantsMarkdownForAgents(request, url);
      if (path==='/actors.json' || path==='/actors') {
        const link = `${linkHdr}, <${ACTOR_URI}>; rel="alternate"; type="application/json", <${ACTOR_PAGE}>; rel="alternate"; type="text/html"`;
        const headers = {vary:'Accept',link};
        if (path==='/actors.json' || format==='json') return cachedStatic(request,`actors-json:${origin}`,actorJson,'application/json',CC_HTML,headers);
        if (wantMd) return cachedStatic(request,`actors-md:${origin}`,actorsMarkdown,'text/markdown',CC_HTML,headers);
        return cachedStatic(request,`actors-html:${origin}`,()=>renderActorsHtml(origin),'text/html',CC_HTML,headers);
      }
      const rootFmt = path === '/' ? pageFormat(request, url, true) : null;
      const isWebRoot = path === '/' && !url.hostname.startsWith('api.') && (
        rootFmt === 'md' || (rootFmt === 'html' && (
          url.hostname === 'eurocompliancestudio.com' ||
          url.hostname === 'www.eurocompliancestudio.com' ||
          /text\/html/i.test(request.headers.get('accept') || '') ||
          url.searchParams.get('format') === 'html'
        ))
      );

      if (isWebRoot) {
        if (rootFmt === 'md' || wantMd) return cachedStatic(request, `home-md:${origin}`, () => renderPageMarkdown('/', origin), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `home:${origin}`, () => renderStudioHtml('en', origin, 1, '/'), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      if (path === '/') return cachedStatic(request, `health-root:${origin}`, () => renderHealth(origin), 'application/json', 'public, max-age=60, stale-while-revalidate=300', { vary: 'Accept', link: linkHdr });
      if (path === '/health') return cachedStatic(request, `health:${origin}`, () => renderHealth(origin), 'application/json', 'public, max-age=60, stale-while-revalidate=300', { link: linkHdr });
      if (path === '/openapi.json') return cachedStatic(request, `oa:${origin}`, () => JSON.stringify(buildOpenApi(origin)), 'application/json', CC_HTML);
      if (path === '/ucp-leaderboard') {
        if (wantMd) return cachedStatic(request, `lb-md:${snapshot}:${origin}`, () => renderPageMarkdown('/ucp-leaderboard', origin), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `lb:${snapshot}:${origin}`, () => renderUcpLeaderboardHtml(origin), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      if (GAP_TOOLS.has(path)) {
        if (wantMd) return cachedStatic(request, `gap-md:${origin}:${path}`, () => renderPageMarkdown(path, origin), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `gap:${origin}:${path}`, () => renderGapToolPage(origin, path), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      if (path === '/mcp-tools-directory') {
        const mcpPageCfg = PSEO_PAGES['/mcp-tools-directory'];
        if (wantMd) return cachedStatic(request, `mcpdir-md:${origin}`, () => renderPageMarkdown(path, origin, { mcpTools: MCP_DIRECTORY_TOOLS }), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `mcpdir:${origin}`, () => renderMcpDirectoryHtml(origin, MCP_DIRECTORY_TOOLS, mcpPageCfg, buildFaqJsonLdObj(mcpPageCfg.faqs)), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      const studioCfg = STUDIO_MAP.get(path);
      if (studioCfg) {
        if (wantMd) return cachedStatic(request, `st-md:${origin}:${path}`, () => renderPageMarkdown(path, origin), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `st:${origin}:${path}`, () => renderStudioHtml(studioCfg.lang, origin, studioCfg.tab, path), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      if (path === '/integrations') {
        if (wantMd) return cachedStatic(request, `integrations-md:${origin}`, () => renderPageMarkdown('/integrations', origin), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `integrations:${origin}`, () => renderIntegrationsHtml(origin), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      if (path === '/privacy') {
        if (wantMd) return cachedStatic(request, `priv-md:${origin}`, () => renderPageMarkdown('/privacy', origin), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `priv:${origin}`, () => renderPrivacyHtml(origin), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      if (path === '/terms') {
        if (wantMd) return cachedStatic(request, `term-md:${origin}`, () => renderPageMarkdown('/terms', origin), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `term:${origin}`, () => renderTermsHtml(origin), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      if (path === '/llms.txt') return cachedStatic(request, `llms:${origin}`, () => renderLlmsTxt(origin), 'text/plain', CC_HTML);
      if (path === '/llms-full.txt') return cachedStatic(request, `llmsf:${origin}`, () => buildLlmsFullTxt(origin), 'text/plain', CC_HTML);
      if (path === '/agents.md' || path === '/AGENTS.md') return cachedStatic(request, `agents:${origin}`, () => buildLlmsFullTxt(origin), 'text/markdown', CC_HTML);
      if (path === `/${INDEXNOW_KEY}.txt`) return cachedStatic(request, 'idxnow', () => INDEXNOW_KEY, 'text/plain', CC_ASSET);
      if (path === '/.well-known/x402' || path === '/.well-known/x402.json' || path === '/.well-known/x402-bazaar.json') return cachedStatic(request, catalogKey(url.origin, env, 'x402cat'), () => JSON.stringify(buildX402Catalog(url.origin, env)), 'application/json', CC_HTML, { link: linkHdr });
      if (path === '/skill.md' || path === '/SKILL.md') return cachedStatic(request, `skillmd:${url.origin}:${env?.X402_PAY_TO_BASE || ''}:${env?.X402_PAY_TO_SOLANA || ''}`, () => renderAgentSkillMd(url.origin, env), 'text/markdown', CC_HTML, { link: linkHdr });
      if (path === '/benchmarks') {
        const payKey = `${env?.X402_PAY_TO_BASE || ''}:${env?.X402_PAY_TO_SOLANA || ''}`;
        if (format==='json') {
          return cachedStatic(request, `bjson:${url.origin}:${payKey}`, () => JSON.stringify(renderBenchmarksJson(url.origin, env)), 'application/json', CC_HTML, { vary: 'Accept', link: linkHdr });
        }
        if (wantMd) return cachedStatic(request, `bmd:${url.origin}:${payKey}`, () => renderBenchmarksMarkdown(url.origin, env), 'text/markdown', CC_HTML, { vary: 'Accept', link: linkHdr });
        return cachedStatic(request, `bhtml:${origin}:${payKey}`, () => renderBenchmarksHtml(origin, env), 'text/html', CC_HTML, { vary: 'Accept', link: linkHdr });
      }
      if (publicSchemas.has(path)) return cachedStatic(request,'profile-schema:'+path,
        ()=>JSON.stringify(publicSchemas.get(path)), 'application/schema+json', CC_HTML);
      if (path === '/.well-known/ucp') return cachedStatic(request, `wkucp:${origin}`, () => JSON.stringify(buildSelfUcpManifest(origin)), 'application/json', CC_HTML, { link: linkHdr });
      if (path === '/.well-known/agent-card.json' || path === '/.well-known/agent.json') return cachedStatic(request, `wka2a:${origin}`, () => JSON.stringify(buildA2aAgentCard(origin, MCP_TOOL_DEFS.length)), 'application/json', CC_HTML, { link: linkHdr });
      if (path === '/.well-known/mcp.json' || path === '/.well-known/mcp/server-card.json') return cachedStatic(request, `wkmcp:${origin}`, () => JSON.stringify(buildMcpDiscoveryJson(origin, MCP_DISCOVERY_TOOLS)), 'application/json', CC_HTML, { link: linkHdr });
      if (path === '/mcp/server-card') return cachedStatic(request, `mcpcard:${origin}`, () => JSON.stringify(buildStrictMcpServerCard(origin, MCP_TOOL_DEFS.length)), 'application/mcp-server-card+json', CC_HTML, { link: linkHdr });
      if (path === '/.well-known/ai-catalog.json') return cachedStatic(request, `aicat:${origin}`, () => JSON.stringify(buildAiCatalogJson(origin, MCP_TOOL_DEFS.length)), 'application/json', CC_HTML, { link: linkHdr });
      if (path === '/.well-known/api-catalog') return cachedStatic(request, `apicat:${origin}`, () => JSON.stringify(buildApiCatalogJson(origin)), 'application/linkset+json', CC_HTML, { link: linkHdr });
      if (path === '/.well-known/agent-skills/index.json') return cachedStatic(request, `askills:${origin}`, () => JSON.stringify(buildAgentSkillsIndex(origin)), 'application/json', CC_HTML, { link: linkHdr });
      if (path === '/robots.txt') return cachedStatic(request, `rob:${origin}`, () => ROBOTS_TXT(origin), 'text/plain', CC_ASSET);
      if (path === '/sitemap.xml') return cachedStatic(request, `sm:${origin}`, () => buildSitemapXml(origin, SITEMAP_EXTRA), 'application/xml', CC_HTML);
      if (path === '/feed.xml') return cachedStatic(request, `feed:${snapshot}:${origin}`, () => renderAtomFeedXml(origin), 'application/atom+xml', CC_HTML);
      if (path === '/favicon.svg') return cachedStatic(request, 'fav', () => FAVICON_SVG, 'image/svg+xml', CC_ASSET);
      if (path === '/favicon.ico') return new Response(null, { status: 301, headers: { ...BASE_HEADERS, location: '/favicon.svg', 'cache-control': CC_ASSET } });
      if (path === '/widget.js') return cachedStatic(request, `wjs:${origin}`, () => renderEmbedWidgetJs(origin), 'application/javascript', CC_ASSET);
      if (path === '/downloads/ultrathink-google-ucp-geo.zip') {
        if (!wooArchive) {
          const php = renderWooCommercePluginPhp();
          const bytes = wordpressArchive(php);
          const etag = fnv1aEtag('zip:' + php);
          const headers = {
            ...BASE_HEADERS,
            'content-type': 'application/zip',
            'cache-control': 'public, no-cache',
            etag,
            'x-edge-cache': 'STATIC-MEM',
            'content-disposition': 'attachment; filename="ultrathink-google-ucp-geo.zip"',
          };
          wooArchive = { bytes, etag, headers };
        }
        const notMod = checkNotModified(request, wooArchive.etag, wooArchive.headers);
        if (notMod) return notMod;
        return new Response(request.method==='HEAD' ? null : wooArchive.bytes, { headers: wooArchive.headers });
      }
      if (path === '/downloads/ultrathink-google-ucp-geo.php') return cachedStatic(request, 'wpphp', renderWooCommercePluginPhp, 'text/plain', 'public, no-cache', { 'content-disposition': 'attachment; filename="ultrathink-google-ucp-geo.php"' });
      if (path === '/badge/ucp' || path === '/badge/geo' || path === '/badge/compliance') {
        const sc = suppliedScore(url.searchParams,'score');
        if (!Number.isInteger(sc)) return textResponse('Supply one integer score from 0 to 100.',
          'text/plain',400,{'cache-control':'no-store'});
        const label = path === '/badge/ucp' ? 'UCP score' : path === '/badge/geo' ? 'AI-Search GEO' : 'EU checks';
        const color = sc >= 85 ? '#047857' : sc >= 60 ? '#1d4ed8' : '#b45309';
        return cachedStatic(request, `bdg:${path}:${sc}`, () => renderTrustBadgeSvg(label, `${sc}/100 · Self-reported`, color), 'image/svg+xml', CC_ASSET);
      }

      // Dynamic prefix routes: /compare, /og/, /audit/
      if (path === '/compare' || (path.startsWith('/compare/') && path.length > 9)) {
        const rawSlug = path.startsWith('/compare/') ? safeDecodeUri(path.slice(9)) : '';
        if (rawSlug === null) return jsonResponse({ error: 'Malformed URL encoding.' }, 400);
        const slug = rawSlug.toLowerCase();
        const pair = slug ? CURATED_MAP.get(slug) : null;
        if (slug && !pair) return jsonResponse({ error: 'Unknown curated matchup slug. Use /compare?a=<domainA>&b=<domainB>.' }, 404);
        const domA = pair ? pair[0] : (url.searchParams.get('a') || 'allbirds.com');
        const domB = pair ? pair[1] : (url.searchParams.get('b') || 'amazon.com');
        const isPrivate = !requestOptions(request,env,ctx).anonymous ||
          !publicCoordinates('/v1/ucp-compare',[['a',domA],['b',domB]]);
        const cacheKey = isPrivate ? '' : `${origin}/audit-v2/__ssr_compare?a=${encodeURIComponent(domA)}&b=${encodeURIComponent(domB)}&s=${encodeURIComponent(slug)}&fmt=${wantMd ? 'md' : 'html'}`;
        return await cachedDynamic(request, cacheKey, 600, 3600, async () => {
          const cmp = await compareTwoDomainsUcp(domA, domB);
          if (cmp.status !== 200) return { noCache: true, response: jsonResponse({ error: cmp.error, blocked_ssrf: true }, 400) };
          if (cmp.partial) {
            const snap = slug ? buildSnapshotComparison(domA, domB) : null;
            if (snap) {
              const snapHeaders = { 'cache-control': 'public, max-age=60', vary: 'Accept', link: linkHdr };
              if (wantMd) {
                const md = renderPageMarkdown(path, origin, { compare: snap });
                return { noCache: true, preserveCacheControl: true, response: textResponse(md, 'text/markdown', 200, { ...snapHeaders, 'x-markdown-tokens': String(Math.max(1, Math.ceil(md.length / 4))), 'content-signal': 'ai-train=yes, search=yes, ai-input=yes' }) };
              }
              return { noCache: true, preserveCacheControl: true, response: textResponse(renderCompareHtml(origin, snap, slug), 'text/html', 200, snapHeaders) };
            }
            return pendingReport(origin, [cmp.domain_a, cmp.domain_b], wantMd, slug);
          }
          if (wantMd) {
            const md = renderPageMarkdown(path, origin, { compare: cmp });
            return { status: 200, body: md, headers: { 'content-type': 'text/markdown; charset=utf-8', vary: 'Accept', link: linkHdr, 'x-markdown-tokens': String(Math.max(1, Math.ceil(md.length / 4))), 'content-signal': 'ai-train=yes, search=yes, ai-input=yes' } };
          }
          return { status: 200, body: renderCompareHtml(origin, cmp, slug), headers: { 'content-type': 'text/html; charset=utf-8', vary: 'Accept', link: linkHdr } };
        }, ctx, isPrivate, true);
      }
      if (path === '/og/vs.svg') {
        const a = normalizePublicDomain(url.searchParams.get('a')) || 'allbirds.com';
        const b = normalizePublicDomain(url.searchParams.get('b')) || 'amazon.com';
        const sa = suppliedScore(url.searchParams,'sa'), sb = suppliedScore(url.searchParams,'sb');
        if (Number.isNaN(sa) || Number.isNaN(sb)) return textResponse('Supply each optional score once as an integer from 0 to 100.',
          'text/plain',400,{'cache-control':'no-store'});
        return cachedOgStatic(request, `ogvs:${snapshot}:${a}:${b}:${sa}:${sb}`, () => renderCompareOgSvg(a, b, sa, sb), 'image/svg+xml', CC_ASSET);
      }
      if (path.startsWith('/og/compare-') && path.endsWith('.svg')) {
        const dec = safeDecodeUri(path.slice(12, -4));
        if (dec === null) return jsonResponse({ error: 'Malformed URL encoding.' }, 400);
        const pair = CURATED_MAP.get(dec.toLowerCase()) || ['allbirds.com', 'amazon.com'];
        return cachedStatic(request, `ogcmp:${snapshot}:${pair[0]}:${pair[1]}`, () => renderCompareOgSvg(pair[0], pair[1]), 'image/svg+xml', CC_ASSET);
      }
      if (path.startsWith('/og/') && path.endsWith('.svg')) {
        const slug = safeDecodeUri(path.slice(4, -4));
        if (slug === null) return jsonResponse({ error: 'Malformed URL encoding.' }, 400);
        const pCfg = PSEO_PAGES[`/${slug}`];
        const gCfg = GAP_TOOLS.get(`/${slug}`);
        const auditDom = slug.startsWith('audit-') ? normalizePublicDomain(slug.slice(6)) : '';
        if (slug === 'ucp-leaderboard' || pCfg || gCfg) {
          const cardTitle = slug === 'ucp-leaderboard'
            ? snapshot.slice(0,4)+' Google UCP & /llms.txt Leaderboard'
            : pCfg?.h1 || gCfg?.h1?.replace(/<[^>]+>/g, '') || 'EuroCompliance Studio';
          const cardSub = slug === 'ucp-leaderboard'
            ? `${snapshot.slice(0,10)} · ${UCP_BENCHMARK_META.complete_count} of ${UCP_BENCHMARK_META.brands_audited} complete · ${UCP_BENCHMARK_META.ucp_adopted_pct}% UCP · ${UCP_BENCHMARK_META.llms_txt_pct}% /llms.txt · ${UCP_BENCHMARK_META.a2a_agent_card_pct}% A2A`
            : pCfg?.desc || gCfg?.ogSub || gCfg?.desc || 'Free Zero-Storage EU Compliance, Google UCP Validator & 41 Remote MCP Tools';
          return cachedStatic(request, `og:${snapshot}:${slug}`, () => renderOgCardSvg(cardTitle, cardSub), 'image/svg+xml', CC_ASSET);
        }
        if (auditDom) {
          return cachedOgStatic(request, `og:audit:${auditDom}`, () => renderOgCardSvg(`${auditDom} — Live UCP & Compliance Audit`, 'Free Zero-Storage EU Compliance, Google UCP Validator & 41 Remote MCP Tools'), 'image/svg+xml', CC_ASSET);
        }
        return cachedStatic(request, 'og:default', () => renderOgCardSvg('EuroCompliance Studio', 'Free Zero-Storage EU Compliance, Google UCP Validator & 41 Remote MCP Tools'), 'image/svg+xml', CC_ASSET);
      }
      if (path.startsWith('/audit/') && path.length > 7) {
        const dec = safeDecodeUri(path.slice(7));
        if (dec === null) return jsonResponse({ error: 'Malformed URL encoding.' }, 400);
        const rawDomain = normalizePublicDomain(dec);
        if (!rawDomain) return jsonResponse({ error: 'Invalid public domain for /audit/<domain>' }, 400);
        const cacheKey = `${origin}/audit-v2/__ssr_audit?d=${encodeURIComponent(rawDomain)}&fmt=${wantMd ? 'md' : 'html'}`;
        return await cachedDynamic(request, cacheKey, 600, 3600, async () => {
          const targetUrl = `https://${rawDomain}`;
          const shared = renderOwnHomepage(targetUrl) ? null : createSharedSiteProbes(targetUrl);
          const [ucpRes, euRes] = await Promise.all([auditUcpAndAgenticCommerce(targetUrl, shared), auditEuSiteCompliance(targetUrl, renderOwnHomepage, shared)]);
          if (ucpRes.blocked_ssrf || euRes.blocked_ssrf) return { noCache: true, response: jsonResponse({ error: 'Private or forbidden target domain' }, 400) };
          if (incompleteUcp(ucpRes) || incompleteEu(euRes)) return pendingReport(origin, [ucpRes], wantMd, '', euRes);
          if (wantMd) {
            const md = renderPageMarkdown(path, origin, { audit: { domain: rawDomain, ucp: ucpRes, eu: euRes } });
            return { status: 200, body: md, headers: { 'content-type': 'text/markdown; charset=utf-8', vary: 'Accept', link: linkHdr, 'x-markdown-tokens': String(Math.max(1, Math.ceil(md.length / 4))), 'content-signal': 'ai-train=yes, search=yes, ai-input=yes' } };
          }
          return { status: 200, body: renderPublicAuditReportHtml(origin, rawDomain, ucpRes, euRes), headers: { 'content-type': 'text/html; charset=utf-8', vary: 'Accept', link: linkHdr } };
        }, ctx, !requestOptions(request,env,ctx).anonymous, true);
      }
      const acceptHdr = request.headers.get('accept') || '';
      const prefersHtml404 = /text\/html/i.test(acceptHdr) && pageFormat(request, url, true) === 'html';
      if (prefersHtml404) {
        const html404 = renderPage({
          origin, canonical: `${origin}/`, robots: 'noindex, nofollow',
          title: '404 — Page Not Found | EuroCompliance Studio',
          desc: 'The requested page could not be found on EuroCompliance Studio.',
          bodyHtml: `<section class="spec-hd"><div class="kicker"><span>HTTP 404</span></div><h1>Page not found</h1><p class="sub">This URL does not match a EuroCompliance Studio tool, benchmark, or discovery endpoint.</p></section>
<div class="card"><div class="row"><a class="btn pri" href="/">Open Studio Home</a><a class="btn" href="/benchmarks">SEC Trial &amp; Benchmarks</a><a class="btn" href="/mcp-tools-directory">41 MCP Tools</a><a class="btn" href="/actors">Apify Actors</a><a class="btn" href="/ucp-leaderboard">Top-100 UCP Leaderboard</a><button type="button" onclick="document.getElementById('cmdBtn')?.click()">Search Tools (⌘K)</button></div></div>`,
        });
        return new Response(request.method === 'HEAD' ? null : html404, {
          status: 404,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            ...BASE_HEADERS,
            'x-frame-options': 'DENY',
            'cache-control': 'no-store',
            'x-robots-tag': 'noindex, nofollow',
            vary: 'Accept',
            link: linkHdr,
          },
        });
      }
      return jsonResponse({ error: 'Not found', studio: `${origin}/studio`, endpoints: OPENAPI_PATHS }, 404, {
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex, nofollow',
        vary: 'Accept',
      });
    } catch (err) {
      let safePath = '/';
      try { safePath = new URL(request.url).pathname; } catch { /* ignore */ }
      logGatewayError({ path: safePath, status: 500, code: 'INTERNAL_ERROR', source: 'gateway', error: err?.message || String(err) });
      return jsonResponse({ error: 'Internal Gateway Error' }, 500, { 'cache-control': 'no-store' });
    }
  },
};
