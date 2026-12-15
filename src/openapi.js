/** Data-driven OpenAPI 3.1.0 specification builder for Ultrathink Edge Gateway v4.2 (50 live endpoints, memoized). */

import { documents } from './document_schemas.js';
import { memoSet } from './utils.js';

const p = (name, type = 'string', def, en) => {
  const schema = { type };
  if (def !== undefined) schema.default = def;
  if (en) schema.enum = en;
  return { name, in: 'query', schema };
};

const JSON_BODY = { required: true, content: { 'application/json': { schema: { type: 'object' } } } };
const TEXT_BODY = { required: true, content: { 'text/plain': { schema: { type: 'string' } }, 'application/json': { schema: { type: 'object' } } } };
const STD_RES = { 200: { description: 'OK', content: { 'application/json': { schema: { type: 'object' } } } }, 400: { description: 'Invalid request' }, 401: { description: 'Unauthorized' } };

/** [path, method, operationId, summary, params?, reqBody?, extraRes?] */
const ENDPOINTS = [
  ['/v1/auth-check', 'get', 'checkProAuth', 'Check whether supplied X-API-Key or RapidAPI proxy secret has Pro entitlement'],
  ['/v1/ats-jobs', 'get', 'getAtsJobs', 'Direct ATS Jobs (Greenhouse, Lever & Ashby)', [p('companies', 'string', 'greenhouse:stripe,ashby:linear'), p('keywords'), p('remote_only', 'boolean'), p('limit', 'integer', 20)]],
  ['/v1/seo-geo-audit', 'get', 'auditSeoGeo', 'Technical SEO & llms.txt AI-Search (GEO) Auditor', [p('urls', 'string', 'https://apify.com'), p('check_aux', 'boolean', true)]],
  ['/v1/google-news', 'get', 'getGoogleNews', 'Google News articles and publishers. An omitted or empty q requests the NVIDIA example.', [p('q', 'string', 'NVIDIA'), p('when', 'string', '7d'), p('country', 'string', 'US'), p('lang', 'string', 'en'), p('limit', 'integer', 15)]],
  ['/v1/enrich-domain', 'get', 'enrichDomain', 'B2B Domain Emails, Socials & Tech Stack', [p('domains', 'string', 'apify.com')]],
  ['/v1/appstore-reviews', 'get', 'getAppStoreReviews', 'Live 2026 Apple App Store Reviews', [p('app_ids', 'string', '1232780281'), p('countries', 'string', 'us')]],
  ['/v1/podcast-leads', 'get', 'getPodcastLeads', 'Podcast Host Booking Emails & RSS Feeds', [p('keywords', 'string', 'SaaS founders'), p('limit', 'integer', 6)]],
  ['/v1/shopify-catalog', 'get', 'getShopifyCatalog', 'Shopify Store Products & Installed App Stack', [p('stores', 'string', 'colourpop.com'), p('limit', 'integer', 20)]],
  ['/v1/substack-posts', 'get', 'getSubstackPosts', 'Substack Newsletter Archives', [p('publications', 'string', 'https://www.lennysnewsletter.com'), p('limit', 'integer', 10)]],
  ['/v1/sec-form4-buys', 'get', 'getSecForm4Buys', 'SEC EDGAR Form 4 priced non-derivative purchases, including private transactions', [{name:'min_usd',in:'query',schema:{type:'number',default:10000,minimum:0,maximum:100000000,multipleOf:0.01}}, p('filings', 'integer', 20)]],
  ['/v1/biotech-catalysts', 'get', 'getBiotechCatalysts', 'US ClinicalTrials.gov Phase-3 Biotech Catalysts', [p('condition'), p('limit', 'integer', 15)]],
  ['/v1/taiwan-monthly-revenue', 'get', 'getTaiwanMonthlyRevenue', 'Taiwan TWSE Monthly Revenue (TSMC/Foxconn/AI Supply Chain, English ISO JSON)', [p('symbols', 'string', '2330,2317,2454,2382,6669'), p('industry'), p('min_yoy_pct', 'number'), p('limit', 'integer', 25)]],
  ['/v1/tariff-hts-lookup', 'get', 'lookupTariffHts', 'Dated USITC tariff schedule and UK HMRC code search. Check edition, classification and Chapter 99 references.', [p('keyword', 'string', 'laptop'), p('country', 'string', 'US', ['US', 'UK']), p('limit', 'integer', 15)]],
  ['/v1/eu-ted-tenders', 'get', 'getEuTedTenders', 'EU TED v3 Multi-Country Public Procurement Tenders (27 EU Nations)', [p('countries'), p('keyword'), p('days', 'integer', 14), p('limit', 'integer', 15)]],
  ['/v1/eu-kyb-registry', 'get', 'queryEuLatamKyb', 'Pan-EU & LATAM KYB Registry (FR INSEE, PL Biala Lista, CZ ARES, NO Brreg, BR CNPJ, GLEIF LEI, EU VIES VAT)', [p('country', 'string', 'FR', ['FR', 'PL', 'CZ', 'NO', 'BR', 'GLOBAL']), p('q', 'string', 'mistral'), p('vat_country'), p('vat_number'), p('limit', 'integer', 10)]],
  ['/v1/france-bodacc-events', 'get', 'getFranceBodaccEvents', 'France BODACC Official Corporate Insolvency, M&A & Deregistration Events', [p('q'), p('family'), p('department'), p('limit', 'integer', 15)]],
  ['/v1/spain-boe-gazette', 'get', 'getSpainBoeGazette', 'Spain Official State Gazette (BOE) Daily Laws, Grants & Tenders', [p('date'), p('keyword'), p('limit', 'integer', 25)]],
  ['/v1/china-modelscope-radar', 'get', 'getChinaModelScopeRadar', 'China Alibaba ModelScope Open-Weights AI Model Releases', [p('q'), p('sort', 'string', 'GmtModified'), p('limit', 'integer', 15)]],
  ['/v1/eu-ctis-trials', 'get', 'getEuCtisTrials', 'EU Clinical Trials Information System (CTIS) Public Trial Search', [p('keyword', 'string', 'oncology'), p('limit', 'integer', 15)]],
  ['/v1/global-recalls', 'get', 'getGlobalProductRecalls', 'Global GTIN/EAN Product Safety Recalls (FR RappelConso + US CPSC + EU RASFF)', [p('q'), p('gtin'), p('source', 'string', 'ALL', ['ALL', 'FR', 'US', 'EU']), p('limit', 'integer', 15)]],
  ['/v1/eu-site-compliance', 'get', 'auditEuSiteCompliance', 'EU/DACH Multi-Compliance Scanner (BFSG/EAA + DSGVO Google Fonts + Impressum + DMARC/SPF + llms.txt)', [p('url', 'string', 'https://apify.com')]],
  ['/v1/compliance-validate', 'post', 'validateCompliancePayload', 'Deterministic EN 16931 XRechnung/Factur-X XML Validator & EU EUDR TRACES CSV/KML/GeoJSON Auto-Repairer', [p('mode', 'string', 'einvoice', ['einvoice', 'eudr'])], TEXT_BODY],
  ['/v1/compliance-batch', 'post', 'batchComplianceValidate', 'Pro Batch Invoice review CSV & EUDR GeoJSON Merger (Up to 25 Files, Pro API Key Required)', [], JSON_BODY, { 402: { description: 'Pro API Key Required' } }],
  ['/v1/ucp-audit', 'get', 'auditUcpCommerce', 'Google Universal Commerce Protocol (/.well-known/ucp) Validator, AI Bot Checker & Manifest Generator', [p('url', 'string', 'https://eurocompliancestudio.com')]],
  ['/v1/ucp-leaderboard', 'get', 'getUcpBenchmarkLeaderboard', '2026 Global Google UCP (/.well-known/ucp), A2A & /llms.txt Adoption Benchmark Dataset (Top 100 Brands)'],
  ['/v1/ucp-compare', 'get', 'compareDomainsUcp', 'Head-to-Head Google UCP, A2A Agent Card, /llms.txt & AI Bot Comparison of Any Two Public Domains', [p('a', 'string', 'allbirds.com'), p('b', 'string', 'amazon.com')]],
  ['/v1/bfsg-statement', 'get', 'generateBfsgAccessibilityStatement', 'Scan a live website and generate a localized EU EAA / German BFSG Accessibility Statement (EN/DE/FR/ES)', [p('url', 'string', 'https://eurocompliancestudio.com'), p('company', 'string', 'Your Company GmbH'), p('email', 'string', 'accessibility@example.com'), p('lang', 'string', 'de', ['en', 'de', 'fr', 'es'])]],
  ['/v1/import-duty-calc', 'get', 'calculateImportDutyLandedCost', 'Look up codes or estimate base duty. Supply base_rate_pct for a manual scenario. Excludes fees and additional tariffs.', [p('hts'), p('keyword'), {name:'value_usd',in:'query',required:true,schema:{type:'number',exclusiveMinimum:0,multipleOf:0.01}}, {name:'base_rate_pct',in:'query',schema:{type:'number',minimum:0,maximum:1000}}, p('freight_usd', 'number', 0), p('qty', 'integer', 10), p('origin', 'string', 'CN'), p('dest', 'string', 'US', ['US', 'UK'])]],
  ['/v1/woo-ucp-pack', 'get', 'generateWooCommerceUcpPack', 'Generate WooCommerce / Custom Store /.well-known/ucp Manifest, agents.md, WordPress PHP Router & Nginx Config', [p('url', 'string', 'https://your-woo-store.com'), p('name', 'string', 'My Store'), p('platform', 'string', 'woocommerce')]],
  ['/v1/gpsr-generator', 'post', 'generateEuGpsrSafetyBlock', 'Generate EU GPSR (Reg. 2023/988) Manufacturer & Responsible Person Safety Block in HTML, Shopify Liquid & Markdown', [], JSON_BODY],
  ['/v1/hts-csv-audit', 'post', 'auditSanitizeShopifyHtsCsv', 'Audit & Sanitize Bulk Shopify products_export.csv for 10-Digit HTS Stripped Leading Zeros & 6-Digit Truncations', [], TEXT_BODY],
  ['/v1/eudr-forest-risk', 'post', 'screenEudrDeforestationRisk', 'Live Copernicus Sentinel-2 (2020 Cutoff vs 2026) EUDR Deforestation Pre-Screen, Sovereign GPS Check & TRACES-NT DDS XML Stub', [p('commodity', 'string', 'coffee'), p('operator', 'string', 'EU Operator GmbH')], TEXT_BODY],
  ['/v1/cbam-validate', 'post', 'buildEuCbamReport', 'EU CBAM Annex I CN-Code Eligibility, Embedded Emissions (tCO2e) Calculator & Quarterly XML Builder', [], JSON_BODY],
  ['/v1/dpp-generate', 'post', 'buildEuDppPassport', 'EU Digital Product Passport (DPP/ESPR) GS1 Mod-10 GTIN Validator, Digital Link URI & JSON-LD Generator', [], JSON_BODY],
  ['/v1/einvoice-generate', 'post', 'generateEn16931Invoice', 'Generate and Check Draft UBL 2.1 XRechnung 3.0.2 or CII Factur-X 1.0 XML (Supports § 19 UStG & FR Art. 293 B)', [], JSON_BODY],
  ['/v1/ai-attribution-kit', 'get', 'getAiAttributionKit', 'Generate GA4 AI-Shopping Channel Regex, Cloudflare Worker AI-Crawler Logger & Nginx AI-Bot Log Filter', [p('domain', 'string', 'yourstore.com')]],
  ['/v1/cpsc-cpc', 'post', 'generateCpscCpc', "Prepare Draft US CPSC Children's Product Certificate (16 CFR 1110) & CPSIA Sec. 103 Tracking Label", [], JSON_BODY],
  ['/v1/epr-lucid-calc', 'post', 'calculateEuEprLucid', 'EU Packaging EPR Calculator (Germany VerpackG LUCID & France AGEC/CITEO Triman Annual kg & Fee Estimate)', [], JSON_BODY],
  ['/v1/x402/catalog', 'get', 'getX402Catalog', 'Machine-Readable Dual-Chain (Base + Solana USDC) x402 v2 Discovery Catalog & Bazaar Schemas'],
  ['/v1/x402/equity-dd', 'get', 'getX402EquityDd', 'x402 v2 ($0.02 Base+Solana USDC): Fused SEC EDGAR Form 4 Insider Clusters, 8-K Item 4.02 Risk, 13D/13G, USAspending Contracts & Verdict', [{ ...p('ticker'), required:true, example:'NVDA' }, { name:'limit', in:'query', description:'Maximum recent ownership filings. A filing can include multiple transactions.', schema:{ type:'integer', minimum:1, maximum:8, default:5 } }, p('transaction_type'), p('form_type', 'string', undefined, ['4', '4/A', '5', '5/A'])], undefined, { 402: { description: 'x402 v2 Payment Required ($0.02 USDC on Base or Solana)' } }],
  ['/v1/x402/insider-trades', 'get', 'getX402InsiderTrades', 'x402 v2 ($0.02 Base+Solana USDC): SEC Insider Trades by Filing, Cluster Scoring and 8-K Risk', [{ ...p('ticker'), required:true, example:'AAPL' }, { name:'limit', in:'query', description:'Maximum recent ownership filings. A filing can include multiple transactions.', schema:{ type:'integer', minimum:1, maximum:10, default:5 } }, p('transaction_type'), p('form_type', 'string', undefined, ['4', '4/A', '5', '5/A'])], undefined, { 402: { description: 'x402 v2 Payment Required ($0.02 USDC on Base or Solana)' } }],
  ['/v1/x402/prediction-edge', 'get', 'getX402PredictionEdge', 'x402 v2 ($0.015 Base+Solana USDC): Polymarket CLOB Orderbook Depth, 5-Size VWAP Slippage ($100-$10k), Dynamic Taker Fee & indicative Kalshi comparison', [p('query', 'string', 'bitcoin'), p('slug'), p('market_id')], undefined, { 402: { description: 'x402 v2 Payment Required ($0.015 USDC on Base or Solana)' } }],
  ['/v1/x402/token-verdict', 'get', 'getX402TokenVerdict', 'x402 v2 ($0.02 Base+Solana USDC): Dual-Chain Solana + Base/EVM Pre-Trade Token Safety & Liquidity Verdict (GoPlus + DexScreener + RugCheck)', [p('address', 'string', 'So11111111111111111111111111111111111111112'), p('chain', 'string', 'solana', ['solana', 'base', 'ethereum', 'arbitrum', 'polygon', 'bsc'])], undefined, { 402: { description: 'x402 v2 Payment Required ($0.02 USDC on Base or Solana)' } }],
  ['/v1/x402/company-compliance-dd', 'get', 'getX402CompanyComplianceDd', 'x402 v2 ($0.05 Base+Solana USDC): Pan-EU / LATAM / Global KYB + France BODACC Insolvency + Live EU Site Compliance & Google UCP Dossier', [p('q', 'string', 'mistral'), p('country', 'string', 'FR', ['FR', 'PL', 'CZ', 'NO', 'BR', 'GLOBAL']), p('url'), p('vat_country'), p('vat_number')], undefined, { 402: { description: 'x402 v2 Payment Required ($0.05 USDC on Base or Solana)' } }],
  ['/v1/x402/web-extract', 'get', 'getX402WebExtract', 'x402 v2 ($0.015 Base+Solana USDC): SSRF-Hardened URL to Clean Markdown, Headings, OpenGraph, JSON-LD, Contacts, Tech Stack & Prompt-Injection Scanner', [p('url', 'string', 'https://eurocompliancestudio.com'), p('max_chars', 'integer', 12000)], undefined, { 402: { description: 'x402 v2 Payment Required ($0.015 USDC on Base or Solana)' } }],
  ['/v1/demo/equity-dd', 'get', 'getDemoEquityDd', 'FREE Sandbox Preview (NVDA/AAPL/MSFT/GOOGL/TSLA): Live SEC Form 4 Clusters, SEC XBRL Fundamentals, 8-K Risk & Verdict', [p('ticker', 'string', 'NVDA', ['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'TSLA'])]],
  ['/v1/demo/prediction-edge', 'get', 'getDemoPredictionEdge', 'FREE Sandbox Preview (bitcoin/eth/fed/ai): Live Polymarket CLOB 5-Size Slippage, Dynamic Taker Fee & Kalshi Cross-Venue Match', [p('query', 'string', 'bitcoin', ['bitcoin', 'eth', 'fed', 'ai'])]],
  ['/v1/demo/token-verdict', 'get', 'getDemoTokenVerdict', 'FREE Sandbox Preview (SOL/USDC/WETH): Live Dual-Chain Solana + Base Token Safety & Liquidity Verdict', [p('address', 'string', 'So11111111111111111111111111111111111111112'), p('chain', 'string', 'solana', ['solana', 'base'])]],
  ['/v1/demo/company-compliance-dd', 'get', 'getDemoCompanyComplianceDd', 'FREE Sandbox Preview (mistral/sap/spotify): Live Pan-EU KYB + BODACC Insolvency + Site Compliance Dossier', [p('q', 'string', 'mistral', ['mistral', 'sap', 'spotify']), p('country', 'string', 'FR')]],
  ['/v1/demo/web-extract', 'get', 'getDemoWebExtract', 'FREE Sandbox Preview (eurocompliancestudio.com/example.com): Live Injection-screened URL to Clean Markdown', [p('url', 'string', 'https://eurocompliancestudio.com')]],
];

export const OPENAPI_PATHS = ENDPOINTS.map(([path]) => path);
const SPEC_MEMO = new Map();

export function buildOpenApi(origin) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const hit = SPEC_MEMO.get(o);
  if (hit) return hit;
  const paths = {};
  for (const [path, method, operationId, summary, parameters, requestBody, extraRes] of ENDPOINTS) {
    const op = { operationId, summary, responses: { ...STD_RES, ...(extraRes || {}) } };
    if (path === '/v1/compliance-batch') op.security = [{ ApiKeyAuth: [] }];
    else if (!path.startsWith('/v1/x402/') || path === '/v1/x402/catalog') op.security = [];
    if (parameters?.length) op.parameters = parameters;
    if (documents.has(path)) {
      op.requestBody = { required: true, content: { 'application/json': { schema: documents.get(path) } } };
    } else if (requestBody) op.requestBody = requestBody;
    if (method === 'get' && !path.startsWith('/v1/x402/')) op.responses[503] = { description: 'Required source unavailable. Retry later.' };
    if (path.startsWith('/v1/x402/') && path !== '/v1/x402/catalog') {
      op.responses[502] = { description: 'SETTLEMENT_UNKNOWN. Reconcile the transaction before retrying.' };
      op.responses[503] = { description: 'Verification or required data unavailable. Settlement skipped.' };
    }
    if (path === '/v1/compliance-batch') op.responses[402] = { description: 'Pro subscription required.' };
    paths[path] = { [method]: op };
  }
  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'Ultrathink Labs Global Edge Data, Google UCP, EU Compliance & x402 v2 Agent Decision API',
      version: '4.2.5',
      contact: {
        name: 'Ultrathink Labs',
        email: 'ijgc1020pr@gmail.com',
        url: 'https://eurocompliancestudio.com',
      },
      description: '50 Cloudflare Edge API endpoints (6 dual-chain Base+Solana x402 v2 APIs + 5 keyless Free Sandbox Demo routes + 39 compliance/data APIs) & 41 Remote MCP tools covering SEC XBRL + Form 4 Insider DD, Polymarket CLOB 5-size slippage + indicative Kalshi comparison, Solana+Base token safety, EU EN 16931/EUDR/CBAM/DPP/KYB, and injection-screened web extraction.',
    },
    servers: [{ url: o }],
    components: {
      securitySchemes: {
        ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
        BearerAuth: { type: 'http', scheme: 'bearer' },
      },
    },
    paths,
  };
  return memoSet(SPEC_MEMO, o, spec, 16);
}
