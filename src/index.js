/**
 * Ultrathink Labs — Cloudflare Workers Edge Data Gateway v2.1 + EuroCompliance Studio
 * 21 live pure-HTTP endpoints + 22 Remote MCP tools + 4-language interactive compliance web app ($0/mo).
 */

import {
  engineAppStore,
  engineAtsJobs,
  engineBiotech,
  engineEnrichDomain,
  engineGoogleNews,
  enginePodcasts,
  engineSecForm4,
  engineSeoGeo,
  engineShopify,
  engineSubstack,
} from './engines_core.js';
import {
  engineChinaModelScope,
  engineEuCtisTrials,
  engineEuLatamKyb,
  engineEuTedTenders,
  engineFranceBodacc,
  engineGlobalProductRecalls,
  engineSpainBoe,
  engineTaiwanRevenue,
  engineTariffLookup,
} from './engines_global.js';
import { auditEuSiteCompliance, validateEinvoiceXml } from './engines_compliance.js';
import { auditUcpAndAgenticCommerce, buildMcpDiscoveryJson, buildSelfUcpManifest, renderOgCardSvg, renderTrustBadgeSvg } from './engines_ucp.js';
import { renderAtomFeedXml, renderPublicAuditReportHtml, renderUcpLeaderboardHtml, UCP_BENCHMARK_META, UCP_BENCHMARK_ROWS } from './leaderboard_html.js';
import { renderPrivacyHtml, renderTermsHtml } from './legal_html.js';
import { buildOpenApi } from './openapi.js';
import { buildLlmsFullTxt, buildSitemapXml, INDEXNOW_KEY, PSEO_PAGES } from './pseo_catalog.js';
import { calculateImportDuty, convertAndRepairEudrInput, generateBfsgStatement, renderGapToolHtml } from './reddit_gap_tools.js';
import { auditAndSanitizeShopifyHtsCsv, buildEuGpsrBlock, buildWooCommerceUcpBundle, renderWave2GapToolHtml } from './wave2_gap_tools.js';
import { buildEuCbamReport, buildEuDppPassport, generateEn16931Invoice, renderWave3ToolHtml, screenEudrDeforestationRisk } from './wave3_gap_tools.js';
import { buildAiAttributionKit, buildCpscCpc, calculateEuEprLucid, renderTier2ToolHtml, renderWooCommercePluginPhp } from './wave3_tier2_tools.js';
import { renderLlmsTxt, renderStudioHtml } from './studio_html.js';
import { checkAuth, clampInt, jsonResponse, parseCsv, parseOptionalNumber, textResponse, validatePolarKey } from './utils.js';
import {
  buildA2aAgentCard,
  buildAgenticLinkHeader,
  compareTwoDomainsUcp,
  CURATED_COMPARISONS,
  markdownAgentResponse,
  normalizePublicDomain,
  renderCompareHtml,
  renderCompareOgSvg,
  renderEmbedWidgetJs,
  renderPageMarkdown,
  wantsMarkdownForAgents,
} from './viral_agentic.js';

const DEFAULT_PRO_CHECKOUT_URL = 'https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api/pricing';
const STUDIO_ROUTES = {
  '/studio': { lang: 'en', tab: 1 },
  '/en': { lang: 'en', tab: 1 },
  '/de': { lang: 'de', tab: 1 },
  '/fr': { lang: 'fr', tab: 1 },
  '/es': { lang: 'es', tab: 1 },
  ...Object.fromEntries(Object.entries(PSEO_PAGES).map(([slug, cfg]) => [slug, { lang: cfg.lang, tab: cfg.tab }])),
};
const MCP_SERVER_INSTRUCTIONS =
  'Ultrathink Labs Edge MCP provides 36 read-only stateless tools for European & global statutory compliance (XRechnung 3.0.2 / Factur-X EN 16931 e-invoice validation & generation, DATEV EXTF CSV, EUDR TRACES CSV/KML/GeoJSON repair & live Copernicus Sentinel-2 deforestation pre-screen, EU CBAM emissions XML, EU ESPR Digital Product Passport GS1 JSON-LD, BFSG/DSGVO/DMARC site scans & Accessibility Statements, EU GPSR storefront safety blocks, US CPSC CPC certificates, EU Packaging EPR LUCID/Triman), Google Universal Commerce Protocol (UCP /.well-known/ucp), WooCommerce UCP packs & AI attribution kits, Google A2A agent card & AI-Search GEO audits, head-to-head brand comparisons, global GTIN safety recalls, US/UK 10-digit HTS tariffs, Shopify CSV HTS sanitization & Section 301 landed duty calculation, and sovereign EU/Asia/US company & market data registries. All tools are non-destructive and store zero user data.';
const MAX_POST_BODY_BYTES = 1_048_576; // 1 MB hard cap against OOM / CPU DoS
const MAX_BATCH_ITEMS = 25;

const MCP_TOOLS = {
  ats_direct_jobs: ['Pull live open jobs from Greenhouse, Ashby & Lever ATS APIs.', (a) => engineAtsJobs(a), { companies: { type: 'string', description: 'Comma-separated ats:slug pairs (e.g. greenhouse:stripe,ashby:linear)' }, keywords: { type: 'string' }, limit: { type: 'integer' } }],
  seo_geo_audit: ['Audit URLs for 0-100 Technical SEO & llms.txt AI-Search (GEO) readiness.', (a) => engineSeoGeo(a), { urls: { type: 'string', description: 'Public HTTPS URL(s) to audit' } }],
  ucp_commerce_audit: ['Audit a domain for Google Universal Commerce Protocol (/.well-known/ucp), Google A2A agent card, Markdown-for-Agents, /llms.txt, and AI bot access.', async (a) => [await auditUcpAndAgenticCommerce(a.url || 'https://eurocompliancestudio.com')], { url: { type: 'string', description: 'Public store or website HTTPS URL to audit for /.well-known/ucp' } }],
  ucp_compare: ['Compare two public domains head-to-head on Google UCP (/.well-known/ucp), A2A agent card, /llms.txt, and AI crawler permissions.', async (a) => [await compareTwoDomainsUcp(a.a || 'allbirds.com', a.b || 'amazon.com')], { a: { type: 'string', description: 'First public domain (e.g. allbirds.com)' }, b: { type: 'string', description: 'Second public domain (e.g. amazon.com)' } }],
  google_news_intel: ['Fetch Google News articles and publishers for any query.', (a) => engineGoogleNews(a), { queries: { type: 'string', description: 'Search topic or ticker' }, when: { type: 'string' }, limit: { type: 'integer' } }],
  enrich_domain_tech: ['Extract domain emails, socials, and tech stack fingerprints.', (a) => engineEnrichDomain(a), { domains: { type: 'string', description: 'Public domain(s) to enrich' } }],
  appstore_reviews: ['Extract live 2026 Apple App Store reviews with bug/paywall tags.', (a) => engineAppStore(a), { appIds: { type: 'string', description: 'Apple App Store numeric ID(s)' }, countries: { type: 'string' } }],
  podcast_host_leads: ['Find niche podcasts with verified <itunes:email> host booking emails.', (a) => enginePodcasts(a), { keywords: { type: 'string' }, limit: { type: 'integer' } }],
  shopify_catalog_apps: ['Extract Shopify products, pricing & installed app stacks.', (a) => engineShopify(a), { stores: { type: 'string', description: 'Shopify store domain(s)' }, limit: { type: 'integer' } }],
  substack_archive: ['Fetch Substack newsletter archive posts and engagement counts.', (a) => engineSubstack(a), { publications: { type: 'string' }, limit: { type: 'integer' } }],
  sec_form4_cash_buys: ['Parse SEC EDGAR Form 4 XML for Code-P executive open-market cash buys.', (a) => engineSecForm4(a), { limit: { type: 'integer' }, minUsd: { type: 'number' } }],
  biotech_phase3_catalysts: ['Surface US ClinicalTrials.gov Phase-3 clinical trial catalysts.', (a) => engineBiotech(a), { condition: { type: 'string' }, limit: { type: 'integer' } }],
  taiwan_monthly_revenue: ['Fetch Taiwan TWSE monthly revenue (TSMC/Foxconn/AI supply chain) in English JSON.', (a) => engineTaiwanRevenue(a), { symbols: { type: 'string', description: 'TWSE ticker(s), e.g. 2330,2317' }, limit: { type: 'integer' } }],
  tariff_hts_lookup: ['Look up 10-digit USITC HTS & UK HMRC customs tariffs + Section 301 flags.', (a) => engineTariffLookup(a), { keyword: { type: 'string' }, country: { type: 'string', enum: ['US', 'UK'] }, limit: { type: 'integer' } }],
  eu_ted_tenders: ['Search official EU TED v3 public procurement tenders across 27 countries.', (a) => engineEuTedTenders(a), { countries: { type: 'string' }, keyword: { type: 'string' }, daysBack: { type: 'integer' }, limit: { type: 'integer' } }],
  eu_latam_kyb_registry: ['Query FR INSEE, PL Biala Lista, CZ ARES, NO Brreg, BR CNPJ, GLEIF LEI or EU VIES VAT.', (a) => engineEuLatamKyb(a), { country: { type: 'string' }, query: { type: 'string' }, vatCountry: { type: 'string' }, vatNumber: { type: 'string' } }],
  france_bodacc_events: ['Fetch real-time French BODACC insolvency, M&A and liquidation notices.', (a) => engineFranceBodacc(a), { query: { type: 'string' }, family: { type: 'string' }, limit: { type: 'integer' } }],
  spain_boe_gazette: ['Fetch Spain Official State Gazette (BOE) daily laws, grants and tenders.', (a) => engineSpainBoe(a), { dateYmd: { type: 'string' }, keyword: { type: 'string' }, limit: { type: 'integer' } }],
  china_modelscope_radar: ['Track newly updated open-weights AI models on China Alibaba ModelScope.', (a) => engineChinaModelScope(a), { query: { type: 'string' }, limit: { type: 'integer' } }],
  eu_ctis_clinical_trials: ['Search official EU CTIS public clinical trials.', (a) => engineEuCtisTrials(a), { keyword: { type: 'string' }, limit: { type: 'integer' } }],
  global_product_recalls: ['Search global product safety recalls across FR RappelConso (GTIN), US CPSC & EU RASFF.', (a) => engineGlobalProductRecalls(a), { query: { type: 'string' }, gtin: { type: 'string' }, source: { type: 'string', enum: ['ALL', 'FR', 'US', 'EU'] }, limit: { type: 'integer' } }],
  eu_site_compliance: ['Audit a website for EU BFSG accessibility, DSGVO Google Fonts, Impressum, DMARC/SPF & llms.txt.', async (a) => [await auditEuSiteCompliance(a.url || 'https://apify.com')], { url: { type: 'string', description: 'Public HTTPS URL to audit' } }],
  validate_einvoice_xml: ['Validate XRechnung 3.0.2 / ZUGFeRD / Factur-X EN 16931 XML and export DATEV EXTF CSV + EPC GiroCode.', async (a) => [validateEinvoiceXml(a.xml || '')], { xml: { type: 'string', description: 'Raw UBL 2.1 or CII XML invoice document' } }],
  repair_eudr_geojson: ['Convert & auto-repair EU EUDR TRACES-NT CSV, Google Earth KML, or GeoJSON polygons (swaps inverted [lat,lon], converts ISO-3->ISO-2, coerces Area, strips holes, fixes winding).', async (a) => [convertAndRepairEudrInput(a.input || a.geojson || a)], { geojson: { type: 'object', description: 'GeoJSON FeatureCollection or Polygon geometry' }, input: { type: 'string', description: 'Raw CSV, Google Earth KML, or GeoJSON string' } }],
  generate_bfsg_statement: ['Scan a live URL and generate a localized EU EAA / German BFSG Accessibility Statement (DE/EN/FR/ES HTML + Markdown).', async (a) => [await generateBfsgStatement(a)], { url: { type: 'string', description: 'Public HTTPS URL to scan' }, company: { type: 'string' }, email: { type: 'string' }, lang: { type: 'string', enum: ['en', 'de', 'fr', 'es'] } }],
  calculate_import_duty: ['Validate 10-digit HTS code (detect Shopify CSV truncation/leading-zero loss), query live USITC/HMRC rates & compute US/UK landed duty + Section 301 + MPF.', async (a) => [await calculateImportDuty(a)], { hts: { type: 'string', description: '10-digit HTS code (e.g. 8471.30.0100)' }, keyword: { type: 'string' }, valueUsd: { type: 'number' }, freightUsd: { type: 'number' }, qty: { type: 'integer' }, origin: { type: 'string' }, dest: { type: 'string', enum: ['US', 'UK'] } }],
  generate_woocommerce_ucp_pack: ['Generate a /.well-known/ucp JSON manifest, agents.md, WordPress PHP router & Nginx config for WooCommerce or custom stores.', async (a) => [buildWooCommerceUcpBundle({ storeUrl: a.url, storeName: a.name, platform: a.platform })], { url: { type: 'string', description: 'Store HTTPS URL' }, name: { type: 'string' }, platform: { type: 'string' } }],
  generate_eu_gpsr_safety_block: ['Generate EU GPSR (Regulation (EU) 2023/988) Manufacturer & EU Responsible Person storefront safety blocks in HTML, Shopify Liquid & Markdown.', async (a) => [buildEuGpsrBlock(a)], { productName: { type: 'string' }, sku: { type: 'string' }, gtin: { type: 'string' }, manufacturerName: { type: 'string' }, manufacturerAddress: { type: 'string' }, manufacturerEmail: { type: 'string' }, euRpName: { type: 'string' }, euRpAddress: { type: 'string' }, euRpEmail: { type: 'string' }, warnings: { type: 'string' } }],
  sanitize_shopify_hts_csv: ['Audit & sanitize a Shopify products_export.csv for stripped leading zeros (9-digit HTS -> 10-digit) and 6-digit HTS truncations.', async (a) => [auditAndSanitizeShopifyHtsCsv(a.csv || '')], { csv: { type: 'string', description: 'Raw Shopify products_export.csv text' } }],
  check_eudr_forest_risk: ['Pre-screen farm CSV/KML/GeoJSON plots against live Copernicus Sentinel-2 (2020 EUDR cutoff vs 2026) STAC scenes, sovereign country match, EU 2025/1093 tier & TRACES-NT DDS XML stub.', async (a) => [await screenEudrDeforestationRisk(a.input || a.geojson || a, a.commodity || 'coffee', a.operator || 'EU Operator GmbH')], { input: { type: 'string', description: 'CSV, KML, or GeoJSON plot input' }, commodity: { type: 'string' }, operator: { type: 'string' } }],
  validate_cbam_xml: ['Check EU CBAM Annex I CN-code scope, compute direct & indirect embedded emissions (tCO2e) & certificate exposure, and generate EU CBAM Quarterly XML.', async (a) => [buildEuCbamReport(a)], { cnCode: { type: 'string' }, massTonnes: { type: 'number' }, originCountry: { type: 'string' }, importerEori: { type: 'string' }, euEtsPriceEurPerT: { type: 'number' } }],
  generate_eu_dpp: ['Validate GS1 GTIN Mod-10 check digit, build GS1 Digital Link URI & generate EU ESPR Digital Product Passport JSON-LD + Shopify Metafield JSON.', async (a) => [buildEuDppPassport(a)], { productName: { type: 'string' }, brand: { type: 'string' }, gtin: { type: 'string' }, serial: { type: 'string' }, domain: { type: 'string' }, carbonFootprintKg: { type: 'number' }, recycledContentPct: { type: 'number' } }],
  generate_einvoice_xml: ['Generate self-validated UBL 2.1 XRechnung 3.0.2 or CII Factur-X 1.0 XML with § 19 UStG / FR Art. 293 B support + EPC GiroCode + DATEV EXTF CSV.', async (a) => [generateEn16931Invoice(a)], { format: { type: 'string', enum: ['xrechnung', 'factur-x'] }, taxScheme: { type: 'string', enum: ['standard', 'kleinunternehmer_de', 'franchise_tva_fr'] }, invoiceNumber: { type: 'string' }, sellerName: { type: 'string' }, sellerVat: { type: 'string' }, sellerIban: { type: 'string' }, buyerName: { type: 'string' } }],
  get_ai_attribution_kit: ['Generate GA4 AI-Shopping custom channel regex, Cloudflare Worker AI-bot logger & Nginx AI-crawler filter.', async (a) => [buildAiAttributionKit(a.domain || 'yourstore.com')], { domain: { type: 'string' } }],
  generate_cpsc_cpc: ["Generate a 7-element US CPSC Children's Product Certificate (16 CFR 1110) & CPSIA Sec. 103 tracking label.", async (a) => [buildCpscCpc(a)], { productName: { type: 'string' }, sku: { type: 'string' }, importerName: { type: 'string' }, mfgDateLocation: { type: 'string' }, testDateLocation: { type: 'string' } }],
  calculate_eu_epr_lucid: ['Calculate annual EU packaging mass (kg) & obligations for Germany VerpackG (LUCID) and France AGEC/CITEO Triman.', async (a) => [calculateEuEprLucid(a)], { annualOrders: { type: 'integer' }, paperCardboardGrams: { type: 'number' }, plasticGrams: { type: 'number' }, glassGrams: { type: 'number' } }],
};

async function readBoundedText(request) {
  const cl = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(cl) && cl > MAX_POST_BODY_BYTES) return null;
  const text = await request.text();
  if (text.length > MAX_POST_BODY_BYTES) return null;
  return text;
}

async function routeGetApi(pathname, sp) {
  switch (pathname) {
    case '/v1/ats-jobs':
      return ['ats-direct-jobs-api', await engineAtsJobs({ companies: parseCsv(sp.get('companies'), 'greenhouse:stripe,ashby:linear'), keywords: parseCsv(sp.get('keywords'), ''), remoteOnly: sp.get('remote_only') === 'true', limit: clampInt(sp.get('limit'), 20, 1, 100) })];
    case '/v1/seo-geo-audit':
      return ['technical-seo-audit-pro', await engineSeoGeo({ urls: parseCsv(sp.get('urls') || sp.get('url'), 'https://apify.com'), checkAux: sp.get('check_aux') !== 'false' })];
    case '/v1/google-news':
      return ['google-news-intelligence', await engineGoogleNews({ queries: parseCsv(sp.get('q'), 'NVIDIA'), when: sp.get('when') || '7d', country: sp.get('country') || 'US', lang: sp.get('lang') || 'en', limit: clampInt(sp.get('limit'), 15, 1, 50) })];
    case '/v1/enrich-domain':
      return ['website-contact-email-tech-extractor', await engineEnrichDomain({ domains: parseCsv(sp.get('domains') || sp.get('domain'), 'apify.com') })];
    case '/v1/appstore-reviews':
      return ['appstore-reviews-intelligence', await engineAppStore({ appIds: parseCsv(sp.get('app_ids') || sp.get('app_id'), '1232780281'), countries: parseCsv(sp.get('countries'), 'us') })];
    case '/v1/podcast-leads':
      return ['podcast-leads-transcript-finder', await enginePodcasts({ keywords: parseCsv(sp.get('keywords') || sp.get('q'), 'SaaS founders'), limit: clampInt(sp.get('limit'), 6, 1, 15) })];
    case '/v1/shopify-catalog':
      return ['shopify-store-catalog-intel', await engineShopify({ stores: parseCsv(sp.get('stores') || sp.get('store'), 'colourpop.com'), limit: clampInt(sp.get('limit'), 20, 1, 50) })];
    case '/v1/substack-posts':
      return ['substack-newsletter-extractor', await engineSubstack({ publications: parseCsv(sp.get('publications') || sp.get('pub'), 'https://www.lennysnewsletter.com'), limit: clampInt(sp.get('limit'), 10, 1, 30) })];
    case '/v1/sec-form4-buys':
      return ['sec-edgar-insider-clusters', await engineSecForm4({ limit: clampInt(sp.get('filings'), 20, 1, 40), minUsd: clampInt(sp.get('min_usd'), 10000, 0, 100_000_000) })];
    case '/v1/biotech-catalysts':
      return ['biotech-fda-catalyst-radar', await engineBiotech({ condition: sp.get('condition') || '', limit: clampInt(sp.get('limit'), 15, 1, 50) })];
    case '/v1/taiwan-monthly-revenue':
      return ['taiwan-semiconductor-monthly-revenue', await engineTaiwanRevenue({ symbols: parseCsv(sp.get('symbols'), ''), industry: sp.get('industry') || '', minYoyPct: parseOptionalNumber(sp.get('min_yoy_pct')), limit: clampInt(sp.get('limit'), 25, 1, 100) })];
    case '/v1/tariff-hts-lookup':
      return ['us-uk-hts-tariff-duty-api', await engineTariffLookup({ keyword: sp.get('keyword') || sp.get('q') || 'laptop', country: sp.get('country') || 'US', limit: clampInt(sp.get('limit'), 15, 1, 50) })];
    case '/v1/eu-ted-tenders':
      return ['eu-ted-procurement-tenders', await engineEuTedTenders({ countries: parseCsv(sp.get('countries') || sp.get('country'), ''), keyword: sp.get('keyword') || sp.get('q') || '', daysBack: clampInt(sp.get('days'), 14, 1, 90), limit: clampInt(sp.get('limit'), 15, 1, 50) })];
    case '/v1/eu-kyb-registry':
      return ['eu-latam-kyb-company-registry', await engineEuLatamKyb({ query: sp.get('q') || sp.get('query') || 'mistral', country: sp.get('country') || 'FR', vatCountry: sp.get('vat_country') || '', vatNumber: sp.get('vat_number') || '', limit: clampInt(sp.get('limit'), 10, 1, 20) })];
    case '/v1/france-bodacc-events':
      return ['france-bodacc-insolvency-events', await engineFranceBodacc({ query: sp.get('q') || '', family: sp.get('family') || '', department: sp.get('department') || '', limit: clampInt(sp.get('limit'), 15, 1, 50) })];
    case '/v1/spain-boe-gazette':
      return ['spain-boe-regulatory-gazette', await engineSpainBoe({ dateYmd: sp.get('date') || '', keyword: sp.get('keyword') || sp.get('q') || '', limit: clampInt(sp.get('limit'), 25, 1, 50) })];
    case '/v1/china-modelscope-radar':
      return ['china-modelscope-ai-radar', await engineChinaModelScope({ query: sp.get('q') || '', sortBy: sp.get('sort') || 'GmtModified', limit: clampInt(sp.get('limit'), 15, 1, 40) })];
    case '/v1/eu-ctis-trials':
      return ['eu-ctis-clinical-trials', await engineEuCtisTrials({ keyword: sp.get('keyword') || sp.get('q') || 'oncology', limit: clampInt(sp.get('limit'), 15, 1, 30) })];
    case '/v1/global-recalls':
      return ['global-gtin-product-recalls', await engineGlobalProductRecalls({ query: sp.get('q') || '', gtin: sp.get('gtin') || '', source: sp.get('source') || 'ALL', limit: clampInt(sp.get('limit'), 15, 1, 50) })];
    case '/v1/eu-site-compliance':
      return ['eu-site-compliance-auditor', [await auditEuSiteCompliance(sp.get('url') || 'https://apify.com')]];
    case '/v1/ucp-audit':
      return ['google-ucp-agentic-commerce-auditor', [await auditUcpAndAgenticCommerce(sp.get('url') || 'https://eurocompliancestudio.com')]];
    case '/v1/ucp-leaderboard':
      return ['google-ucp-2026-global-benchmark', [{ ...UCP_BENCHMARK_META, rows: UCP_BENCHMARK_ROWS }]];
    case '/v1/ucp-compare': {
      const cmp = await compareTwoDomainsUcp(sp.get('a') || 'allbirds.com', sp.get('b') || 'amazon.com');
      return ['google-ucp-head-to-head-compare', [cmp]];
    }
    case '/v1/bfsg-statement':
      return ['eu-bfsg-eaa-statement-generator', [await generateBfsgStatement({ url: sp.get('url') || 'https://eurocompliancestudio.com', company: sp.get('company') || 'Your Company GmbH', email: sp.get('email') || 'accessibility@example.com', lang: sp.get('lang') || 'de' })]];
    case '/v1/import-duty-calc':
      return ['us-uk-hts-import-duty-calculator', [await calculateImportDuty({ hts: sp.get('hts') || '', keyword: sp.get('keyword') || sp.get('q') || '', valueUsd: parseOptionalNumber(sp.get('value_usd')) ?? 1000, freightUsd: parseOptionalNumber(sp.get('freight_usd')) ?? 0, qty: clampInt(sp.get('qty'), 10, 1, 1_000_000), origin: sp.get('origin') || 'CN', dest: sp.get('dest') || 'US' })]];
    case '/v1/woo-ucp-pack':
      return ['woocommerce-google-ucp-pack', [buildWooCommerceUcpBundle({ storeUrl: sp.get('url') || 'https://your-woo-store.com', storeName: sp.get('name') || 'My Store', platform: sp.get('platform') || 'woocommerce' })]];
    case '/v1/ai-attribution-kit':
      return ['ai-shopping-crawler-attribution-kit', [buildAiAttributionKit(sp.get('domain') || 'yourstore.com')]];
    default:
      return null;
  }
}

async function handleMcp(request) {
  const raw = await readBoundedText(request);
  if (raw === null) return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Payload exceeds 1 MB limit' } }, 413);
  let body;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON' } }, 400);
  }
  const { id = null, method, params } = body && typeof body === 'object' ? body : {};
  if (method === 'initialize') {
    return jsonResponse({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        serverInfo: { name: 'ultrathink-labs-edge-mcp', version: '3.0.0' },
        instructions: MCP_SERVER_INSTRUCTIONS,
        capabilities: { tools: {} },
      },
    });
  }
  if (method === 'tools/list') {
    return jsonResponse({
      jsonrpc: '2.0',
      id,
      result: {
        tools: Object.entries(MCP_TOOLS).map(([name, [description, , properties]]) => ({
          name,
          description,
          inputSchema: { type: 'object', properties: properties || {} },
          annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
        })),
      },
    });
  }
  if (method === 'tools/call') {
    const entry = MCP_TOOLS[params?.name];
    if (!entry) return jsonResponse({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${params?.name}` } });
    const args = params?.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {};
    try {
      const t0 = Date.now();
      const rows = await entry[1](args);
      return jsonResponse({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify({ count: rows.length, latency_ms: Date.now() - t0, data: rows.slice(0, 25) }) }] },
      });
    } catch (err) {
      return jsonResponse({ jsonrpc: '2.0', id, error: { code: -32602, message: `Tool execution error: ${err?.message || 'Invalid arguments'}` } }, 400);
    }
  }
  return jsonResponse({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unsupported method: ${method}` } });
}

async function hasProEntitlement(request, env) {
  const h = request.headers;
  if (env?.RAPIDAPI_PROXY_SECRET && h.get('x-rapidapi-proxy-secret') === env.RAPIDAPI_PROXY_SECRET) return true;
  const validKeys = new Set(parseCsv(env?.GATEWAY_API_KEYS, ''));
  const bearer = (h.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const key = (h.get('x-polar-license-key') || h.get('x-api-key') || bearer || '').trim();
  if (!key) return false;
  if (validKeys.has(key)) return true;
  return validatePolarKey(key, env);
}

async function handleComplianceBatch(request, env) {
  if (!(await hasProEntitlement(request, env))) {
    return jsonResponse(
      {
        error: 'Pro API Key or RapidAPI subscription required for multi-file batch processing (up to 25 invoices or GeoJSON plots per call).',
        checkout_url: env?.STRIPE_CHECKOUT_URL || DEFAULT_PRO_CHECKOUT_URL,
      },
      402,
    );
  }
  const raw = await readBoundedText(request);
  if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
  let body;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }
  const mode = String(body?.mode || 'einvoice').toLowerCase();
  const items = Array.isArray(body?.items) ? body.items.slice(0, MAX_BATCH_ITEMS) : [];
  if ((mode !== 'einvoice' && mode !== 'eudr') || !items.length) {
    return jsonResponse({ error: 'Supply mode ("einvoice"|"eudr") and non-empty items array (max 25).' }, 400);
  }
  const t0 = Date.now();
  if (mode === 'einvoice') {
    const results = items.map((xml, idx) => ({ index: idx, ...validateEinvoiceXml(xml) }));
    const headerLines = results[0]?.datev_extf_csv ? results[0].datev_extf_csv.split('\n').slice(0, 2) : [];
    const dataRows = results.map((r) => (r.datev_extf_csv || '').split('\n')[2]).filter(Boolean);
    return jsonResponse({
      provider: 'ultrathink-labs',
      engine: 'compliance-batch-einvoice',
      count: results.length,
      valid_count: results.filter((r) => r.valid).length,
      latency_ms: Date.now() - t0,
      combined_datev_extf_csv: [...headerLines, ...dataRows].join('\n'),
      data: results,
    });
  }
  const results = items.map((g, idx) => ({ index: idx, ...convertAndRepairEudrInput(g) }));
  const mergedFeatures = results.flatMap((r) => r.repaired_geojson?.features || []);
  const totalHa = Math.round(results.reduce((s, r) => s + (Number(r.total_area_ha) || 0), 0) * 1000) / 1000;
  return jsonResponse({
    provider: 'ultrathink-labs',
    engine: 'compliance-batch-eudr',
    count: results.length,
    total_area_ha: totalHa,
    latency_ms: Date.now() - t0,
    merged_geojson: { type: 'FeatureCollection', features: mergedFeatures },
    data: results,
  });
}

export default {
  async fetch(request, env, ctx) {
    try {
      if (request.method === 'OPTIONS') return jsonResponse({ ok: true }, 204);
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, '') || '/';
      const linkHdr = buildAgenticLinkHeader(url.origin);
      const wantMd = wantsMarkdownForAgents(request, url);

      if (path === '/' && !url.hostname.startsWith('api.') && (wantMd || (request.headers.get('accept') || '').includes('text/html'))) {
        if (wantMd) return markdownAgentResponse(renderPageMarkdown('/', url.origin), url.origin);
        return textResponse(renderStudioHtml('en', url.origin, 1, '/'), 'text/html', 200, { 'cache-control': 'public, max-age=300', vary: 'Accept', link: linkHdr });
      }
      if (path === '/' && (url.hostname === 'eurocompliancestudio.com' || url.hostname === 'www.eurocompliancestudio.com') && !(request.headers.get('accept') || '').startsWith('application/json')) {
        if (wantMd) return markdownAgentResponse(renderPageMarkdown('/', url.origin), url.origin);
        return textResponse(renderStudioHtml('en', url.origin, 1, '/'), 'text/html', 200, { 'cache-control': 'public, max-age=300', vary: 'Accept', link: linkHdr });
      }
      if (path === '/ucp-leaderboard') {
        if (wantMd) return markdownAgentResponse(renderPageMarkdown('/ucp-leaderboard', url.origin), url.origin);
        return textResponse(renderUcpLeaderboardHtml(url.origin), 'text/html', 200, { 'cache-control': 'public, max-age=600', vary: 'Accept', link: linkHdr });
      }
      if (path === '/compare' || (path.startsWith('/compare/') && path.length > 9)) {
        const slug = path.startsWith('/compare/') ? decodeURIComponent(path.slice(9)).toLowerCase() : '';
        const pair = slug ? CURATED_COMPARISONS[slug] : null;
        if (slug && !pair) return jsonResponse({ error: 'Unknown curated matchup slug. Use /compare?a=<domainA>&b=<domainB>.' }, 404);
        const domA = pair ? pair[0] : (url.searchParams.get('a') || 'allbirds.com');
        const domB = pair ? pair[1] : (url.searchParams.get('b') || 'amazon.com');
        const cmp = await compareTwoDomainsUcp(domA, domB);
        if (cmp.status !== 200) return jsonResponse({ error: cmp.error, blocked_ssrf: true }, 400);
        if (wantMd) return markdownAgentResponse(renderPageMarkdown(path, url.origin, { compare: cmp }), url.origin);
        return textResponse(renderCompareHtml(url.origin, cmp, slug), 'text/html', 200, { 'cache-control': 'public, max-age=600', vary: 'Accept', link: linkHdr });
      }
      const GAP_TOOL_ROUTES = {
        '/eudr-csv-kml-converter': () => renderGapToolHtml(url.origin, 'eudr-csv-kml'),
        '/bfsg-statement-generator': () => renderGapToolHtml(url.origin, 'bfsg-statement'),
        '/us-import-duty-calculator': () => renderGapToolHtml(url.origin, 'us-import-duty'),
        '/zugferd-pdf-extractor': () => renderWave2GapToolHtml(url.origin, 'zugferd-pdf'),
        '/woocommerce-ucp-generator': () => renderWave2GapToolHtml(url.origin, 'woo-ucp'),
        '/eu-gpsr-safety-generator': () => renderWave2GapToolHtml(url.origin, 'eu-gpsr'),
        '/shopify-hts-csv-sanitizer': () => renderWave2GapToolHtml(url.origin, 'shopify-hts-csv'),
        '/eudr-deforestation-check': () => renderWave3ToolHtml(url.origin, 'eudr-forest'),
        '/eu-cbam-xml-builder': () => renderWave3ToolHtml(url.origin, 'eu-cbam'),
        '/eu-dpp-passport-generator': () => renderWave3ToolHtml(url.origin, 'eu-dpp'),
        '/xrechnung-generator': () => renderWave3ToolHtml(url.origin, 'xrechnung-gen'),
        '/factur-x-generateur': () => renderWave3ToolHtml(url.origin, 'facturx-gen'),
        '/en16931-invoice-generator': () => renderWave3ToolHtml(url.origin, 'en16931-gen'),
        '/ai-crawler-analytics-kit': () => renderTier2ToolHtml(url.origin, 'ai-analytics'),
        '/cpsc-cpc-generator': () => renderTier2ToolHtml(url.origin, 'cpsc-cpc'),
        '/gobd-archive-hasher': () => renderTier2ToolHtml(url.origin, 'gobd-hasher'),
        '/eu-epr-lucid-calculator': () => renderTier2ToolHtml(url.origin, 'eu-epr'),
      };
      if (path in GAP_TOOL_ROUTES) {
        if (wantMd) return markdownAgentResponse(renderPageMarkdown(path, url.origin), url.origin);
        return textResponse(GAP_TOOL_ROUTES[path](), 'text/html', 200, { 'cache-control': 'public, max-age=600', vary: 'Accept', link: linkHdr });
      }
      if (path === '/downloads/ultrathink-google-ucp-geo.php') {
        return textResponse(renderWooCommercePluginPhp(), 'text/plain', 200, {
          'cache-control': 'public, max-age=3600',
          'content-disposition': 'attachment; filename="ultrathink-google-ucp-geo.php"',
        });
      }
      if (path === '/widget.js') {
        return textResponse(renderEmbedWidgetJs(url.origin), 'application/javascript', 200, { 'cache-control': 'public, max-age=3600' });
      }
      if (path === '/feed.xml') {
        return textResponse(renderAtomFeedXml(url.origin), 'application/atom+xml', 200, { 'cache-control': 'public, max-age=600' });
      }
      if (path === '/og/vs.svg') {
        const a = url.searchParams.get('a') || 'allbirds.com';
        const b = url.searchParams.get('b') || 'amazon.com';
        const sa = parseOptionalNumber(url.searchParams.get('sa'));
        const sb = parseOptionalNumber(url.searchParams.get('sb'));
        return textResponse(renderCompareOgSvg(a, b, sa, sb), 'image/svg+xml', 200, { 'cache-control': 'public, max-age=3600' });
      }
      if (path.startsWith('/og/compare-') && path.endsWith('.svg')) {
        const slug = decodeURIComponent(path.slice(12, -4)).toLowerCase();
        const pair = CURATED_COMPARISONS[slug] || ['allbirds.com', 'amazon.com'];
        return textResponse(renderCompareOgSvg(pair[0], pair[1]), 'image/svg+xml', 200, { 'cache-control': 'public, max-age=3600' });
      }
      if (path.startsWith('/og/') && path.endsWith('.svg')) {
        const slug = decodeURIComponent(path.slice(4, -4));
        const pCfg = PSEO_PAGES[`/${slug}`];
        const cardTitle = slug === 'ucp-leaderboard'
          ? '2026 Google UCP & /llms.txt Leaderboard'
          : slug.startsWith('audit-')
            ? `${slug.slice(6)} — Live UCP & Compliance Audit`
            : pCfg?.h1 || 'EuroCompliance Studio';
        const cardSub = slug === 'ucp-leaderboard'
          ? 'Top 100 Global Brands Measured Live: 18% Google UCP · 48% /llms.txt · 1% A2A'
          : pCfg?.desc || 'Free Zero-Storage EU Compliance, Google UCP Validator & 24 Remote MCP Tools';
        return textResponse(renderOgCardSvg(cardTitle, cardSub), 'image/svg+xml', 200, { 'cache-control': 'public, max-age=3600' });
      }
      if (path.startsWith('/audit/') && path.length > 7) {
        const rawDomain = normalizePublicDomain(decodeURIComponent(path.slice(7)));
        if (!rawDomain) {
          return jsonResponse({ error: 'Invalid public domain for /audit/<domain>' }, 400);
        }
        const targetUrl = `https://${rawDomain}`;
        const [ucpRes, euRes] = await Promise.all([auditUcpAndAgenticCommerce(targetUrl), auditEuSiteCompliance(targetUrl)]);
        if (ucpRes.blocked_ssrf || euRes.blocked_ssrf) return jsonResponse({ error: 'Private or forbidden target domain' }, 400);
        if (wantMd) return markdownAgentResponse(renderPageMarkdown(path, url.origin, { audit: { domain: rawDomain, ucp: ucpRes, eu: euRes } }), url.origin);
        return textResponse(renderPublicAuditReportHtml(url.origin, rawDomain, ucpRes, euRes), 'text/html', 200, { 'cache-control': 'public, max-age=600', vary: 'Accept', link: linkHdr });
      }
      if (path in STUDIO_ROUTES) {
        if (wantMd) return markdownAgentResponse(renderPageMarkdown(path, url.origin), url.origin);
        const cfg = STUDIO_ROUTES[path];
        return textResponse(renderStudioHtml(cfg.lang, url.origin, cfg.tab, path), 'text/html', 200, { 'cache-control': 'public, max-age=300', vary: 'Accept', link: linkHdr });
      }
      if (path === '/privacy') return textResponse(renderPrivacyHtml(url.origin), 'text/html', 200, { 'cache-control': 'public, max-age=600' });
      if (path === '/terms') return textResponse(renderTermsHtml(url.origin), 'text/html', 200, { 'cache-control': 'public, max-age=600' });
      if (path === '/llms.txt') return textResponse(renderLlmsTxt(url.origin), 'text/plain', 200, { 'cache-control': 'public, max-age=600' });
      if (path === '/llms-full.txt') return textResponse(buildLlmsFullTxt(url.origin), 'text/plain', 200, { 'cache-control': 'public, max-age=600' });
      if (path === '/agents.md' || path === '/AGENTS.md') return textResponse(buildLlmsFullTxt(url.origin), 'text/markdown', 200, { 'cache-control': 'public, max-age=600' });
      if (path === `/${INDEXNOW_KEY}.txt`) return textResponse(INDEXNOW_KEY, 'text/plain', 200, { 'cache-control': 'public, max-age=86400' });
      if (path === '/.well-known/ucp') return jsonResponse(buildSelfUcpManifest(url.origin), 200, { 'cache-control': 'public, max-age=600', link: linkHdr });
      if (path === '/.well-known/agent-card.json' || path === '/.well-known/agent.json') {
        return jsonResponse(buildA2aAgentCard(url.origin, Object.keys(MCP_TOOLS).length), 200, { 'cache-control': 'public, max-age=600', link: linkHdr });
      }
      if (path === '/.well-known/mcp.json') {
        const toolList = Object.entries(MCP_TOOLS).map(([name, [description]]) => ({ name, description }));
        return jsonResponse(buildMcpDiscoveryJson(url.origin, toolList), 200, { 'cache-control': 'public, max-age=600', link: linkHdr });
      }
      if (path === '/badge/ucp' || path === '/badge/geo' || path === '/badge/compliance') {
        const scoreRaw = clampInt(url.searchParams.get('score'), 95, 0, 100);
        const label = path === '/badge/ucp' ? 'Google UCP Ready' : path === '/badge/geo' ? 'AI-Search GEO' : 'EU Compliance';
        const color = scoreRaw >= 85 ? '#10b981' : scoreRaw >= 60 ? '#06b6d4' : '#f59e0b';
        return textResponse(renderTrustBadgeSvg(label, `${scoreRaw}/100 · Audited`, color), 'image/svg+xml', 200, { 'cache-control': 'public, max-age=3600' });
      }
      if (path === '/robots.txt') {
        const robots = [
          'User-agent: *',
          'Allow: /',
          '',
          'User-agent: OAI-SearchBot',
          'Allow: /',
          'User-agent: GPTBot',
          'Allow: /',
          'User-agent: PerplexityBot',
          'Allow: /',
          'User-agent: ClaudeBot',
          'Allow: /',
          'User-agent: Google-Extended',
          'Allow: /',
          '',
          `Sitemap: ${url.origin}/sitemap.xml`,
          `LLMS-Txt: ${url.origin}/llms.txt`,
          '',
        ].join('\n');
        return textResponse(robots, 'text/plain', 200, { 'cache-control': 'public, max-age=3600' });
      }
      if (path === '/sitemap.xml') {
        const extraPaths = [
          ['/compare', '0.9', 'daily'],
          ...Object.keys(GAP_TOOL_ROUTES).map((p) => [p, '0.9', 'weekly']),
          ...Object.keys(CURATED_COMPARISONS).map((s) => [`/compare/${s}`, '0.85', 'weekly']),
        ];
        return textResponse(buildSitemapXml(url.origin, extraPaths), 'application/xml', 200, { 'cache-control': 'public, max-age=600' });
      }
      if (path === '/' || path === '/health') {
        const paths = Object.keys(buildOpenApi(url.origin).paths);
        return jsonResponse(
          {
            status: 'ok',
            provider: 'ultrathink-labs',
            version: '3.0.0',
            runtime: 'cloudflare-workers-edge',
            engines: paths.length,
            mcp_tools: Object.keys(MCP_TOOLS).length,
            pseo_pages: Object.keys(PSEO_PAGES).length,
            markdown_for_agents: true,
            studio_url: `${url.origin}/studio`,
            leaderboard_url: `${url.origin}/ucp-leaderboard`,
            compare_url: `${url.origin}/compare`,
            widget_js_url: `${url.origin}/widget.js`,
            feed_url: `${url.origin}/feed.xml`,
            ucp_url: `${url.origin}/.well-known/ucp`,
            a2a_agent_card_url: `${url.origin}/.well-known/agent-card.json`,
            mcp_discovery_url: `${url.origin}/.well-known/mcp.json`,
            privacy_url: `${url.origin}/privacy`,
            endpoints: paths,
          },
          200,
          { link: linkHdr },
        );
      }
      if (path === '/openapi.json') {
        return jsonResponse(buildOpenApi(url.origin), 200, { 'cache-control': 'public, max-age=300' });
      }

      const authErr = await checkAuth(request, env);
      if (authErr) return authErr;

      if (path === '/mcp') {
        if (request.method !== 'POST') return jsonResponse({ error: 'Method Not Allowed. Use POST /mcp.' }, 405);
        return handleMcp(request);
      }
      if (path === '/v1/compliance-batch') {
        if (request.method !== 'POST') return jsonResponse({ error: 'Method Not Allowed. Use POST /v1/compliance-batch.' }, 405);
        return handleComplianceBatch(request, env);
      }
      if (path === '/v1/auth-check') {
        const valid = await hasProEntitlement(request, env);
        return jsonResponse({ valid, pricing_url: env?.STRIPE_CHECKOUT_URL || DEFAULT_PRO_CHECKOUT_URL });
      }
      if (path === '/v1/compliance-validate') {
        if (request.method !== 'POST') return jsonResponse({ error: 'Method Not Allowed. Use POST /v1/compliance-validate.' }, 405);
        const mode = (url.searchParams.get('mode') || 'einvoice').toLowerCase();
        if (mode !== 'einvoice' && mode !== 'eudr') {
          return jsonResponse({ error: 'Invalid mode. Supported modes: einvoice, eudr.' }, 400);
        }
        const raw = await readBoundedText(request);
        if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
        const t0 = Date.now();
        const out = mode === 'eudr' ? convertAndRepairEudrInput(raw) : validateEinvoiceXml(raw);
        return jsonResponse({ provider: 'ultrathink-labs', engine: `compliance-${mode}`, count: 1, latency_ms: Date.now() - t0, data: [out] });
      }
      if (path === '/v1/gpsr-generator') {
        if (request.method !== 'POST') return jsonResponse({ error: 'Method Not Allowed. Use POST /v1/gpsr-generator.' }, 405);
        const raw = await readBoundedText(request);
        if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
        let body;
        try { body = JSON.parse(raw || '{}'); } catch { return jsonResponse({ error: 'Invalid JSON body.' }, 400); }
        const t0 = Date.now();
        return jsonResponse({ provider: 'ultrathink-labs', engine: 'eu-gpsr-safety-generator', count: 1, latency_ms: Date.now() - t0, data: [buildEuGpsrBlock(body)] });
      }
      if (path === '/v1/hts-csv-audit') {
        if (request.method !== 'POST') return jsonResponse({ error: 'Method Not Allowed. Use POST /v1/hts-csv-audit.' }, 405);
        const raw = await readBoundedText(request);
        if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
        const t0 = Date.now();
        return jsonResponse({ provider: 'ultrathink-labs', engine: 'shopify-hts-csv-sanitizer', count: 1, latency_ms: Date.now() - t0, data: [auditAndSanitizeShopifyHtsCsv(raw)] });
      }
      if (path === '/v1/eudr-forest-risk') {
        if (request.method !== 'POST') return jsonResponse({ error: 'Method Not Allowed. Use POST /v1/eudr-forest-risk.' }, 405);
        const raw = await readBoundedText(request);
        if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
        const t0 = Date.now();
        const out = await screenEudrDeforestationRisk(raw, url.searchParams.get('commodity') || 'coffee', url.searchParams.get('operator') || 'EU Operator GmbH');
        return jsonResponse({ provider: 'ultrathink-labs', engine: 'eudr-sentinel2-deforestation-risk', count: 1, latency_ms: Date.now() - t0, data: [out] });
      }
      if (path === '/v1/cbam-validate' || path === '/v1/dpp-generate' || path === '/v1/einvoice-generate' || path === '/v1/cpsc-cpc' || path === '/v1/epr-lucid-calc') {
        if (request.method !== 'POST') return jsonResponse({ error: `Method Not Allowed. Use POST ${path}.` }, 405);
        const raw = await readBoundedText(request);
        if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
        let body;
        try { body = JSON.parse(raw || '{}'); } catch { return jsonResponse({ error: 'Invalid JSON body.' }, 400); }
        const t0 = Date.now();
        const handlers = {
          '/v1/cbam-validate': ['eu-cbam-emissions-xml', buildEuCbamReport],
          '/v1/dpp-generate': ['eu-dpp-gs1-passport', buildEuDppPassport],
          '/v1/einvoice-generate': ['en16931-einvoice-generator', generateEn16931Invoice],
          '/v1/cpsc-cpc': ['us-cpsc-cpc-generator', buildCpscCpc],
          '/v1/epr-lucid-calc': ['eu-packaging-epr-lucid', calculateEuEprLucid],
        };
        const [eng, fn] = handlers[path];
        return jsonResponse({ provider: 'ultrathink-labs', engine: eng, count: 1, latency_ms: Date.now() - t0, data: [fn(body)] });
      }

      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Method Not Allowed. Use GET for data query routes.' }, 405);
      }

      const ttl = clampInt(env?.CACHE_TTL_SEC, 180, 0, 3600);
      const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
      if (cache) {
        const hit = await cache.match(new Request(url.toString()));
        if (hit) return hit;
      }
      const t0 = Date.now();
      const res = await routeGetApi(path, url.searchParams);
      if (!res) return jsonResponse({ error: 'Not found', studio: `${url.origin}/studio`, endpoints: Object.keys(buildOpenApi(url.origin).paths) }, 404);
      const [engine, rows] = res;
      if (path === '/v1/ucp-compare' && rows[0]?.status === 400) {
        return jsonResponse({ provider: 'ultrathink-labs', engine, blocked_ssrf: true, error: rows[0].error }, 400);
      }
      const response = jsonResponse(
        { provider: 'ultrathink-labs', engine, count: rows.length, latency_ms: Date.now() - t0, data: rows },
        200,
        { 'cache-control': `public, max-age=${ttl}` },
      );
      if (cache && ctx?.waitUntil) ctx.waitUntil(cache.put(new Request(url.toString()), response.clone()));
      return response;
    } catch (err) {
      return jsonResponse({ error: 'Internal Gateway Error', message: err?.message || 'Unexpected error' }, 500);
    }
  },
};
