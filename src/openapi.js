/** Thin runtime OpenAPI 3.1.0 loader (full spec externalized to assets/_internal/openapi.json). */

import { readInternalAssetSync, readInternalAssetText } from './asset_loader.js';
import { memoSet } from './utils.js';

const ORIGIN_SENTINEL = 'https://__UT_ORIGIN__';

export const DUTY_NUMBERS = {
  valueUsd: { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 1e12, multipleOf: 0.01, description: 'Customs goods value in USD.' },
  baseRatePct: { type: 'number', minimum: 0, maximum: 1000, multipleOf: 0.000001, description: 'Optional manual base duty rate percentage.' },
  freightUsd: { type: 'number', default: 0, minimum: 0, exclusiveMaximum: 1e12, multipleOf: 0.01, description: 'Shipping and freight cost in USD.' },
  qty: { type: 'integer', default: 10, minimum: 1, maximum: 1000000, description: 'Number of units in the shipment.' },
};

export const OPENAPI_PATHS = [
  '/v1/auth-check', '/v1/ats-jobs', '/v1/seo-geo-audit', '/v1/google-news', '/v1/enrich-domain',
  '/v1/appstore-reviews', '/v1/podcast-leads', '/v1/shopify-catalog', '/v1/substack-posts',
  '/v1/sec-form4-buys', '/v1/biotech-catalysts', '/v1/taiwan-monthly-revenue', '/v1/tariff-hts-lookup',
  '/v1/eu-ted-tenders', '/v1/eu-kyb-registry', '/v1/france-bodacc-events', '/v1/spain-boe-gazette',
  '/v1/china-modelscope-radar', '/v1/eu-ctis-trials', '/v1/global-recalls', '/v1/eu-site-compliance',
  '/v1/compliance-validate', '/v1/compliance-batch', '/v1/ucp-audit', '/v1/ucp-leaderboard',
  '/v1/ucp-compare', '/v1/bfsg-statement', '/v1/import-duty-calc', '/v1/woo-ucp-pack',
  '/v1/gpsr-generator', '/v1/hts-csv-audit', '/v1/eudr-forest-risk', '/v1/cbam-validate',
  '/v1/dpp-generate', '/v1/einvoice-generate', '/v1/ai-attribution-kit', '/v1/cpsc-cpc',
  '/v1/epr-lucid-calc', '/v1/x402/catalog', '/v1/x402/equity-dd', '/v1/x402/insider-trades',
  '/v1/x402/prediction-edge', '/v1/x402/token-verdict', '/v1/x402/company-compliance-dd',
  '/v1/x402/web-extract', '/v1/demo/equity-dd', '/v1/demo/prediction-edge', '/v1/demo/token-verdict',
  '/v1/demo/company-compliance-dd', '/v1/demo/web-extract',
];

const QUERY_NAMES = new Map([
  ['/v1/auth-check', new Set(['strict'])],
  ['/v1/ats-jobs', new Set(['companies', 'keywords', 'remote_only', 'limit'])],
  ['/v1/seo-geo-audit', new Set(['urls', 'check_aux', 'url'])],
  ['/v1/google-news', new Set(['q', 'when', 'country', 'lang', 'limit'])],
  ['/v1/enrich-domain', new Set(['domains', 'domain'])],
  ['/v1/appstore-reviews', new Set(['app_ids', 'countries', 'app_id'])],
  ['/v1/podcast-leads', new Set(['keywords', 'limit', 'q'])],
  ['/v1/shopify-catalog', new Set(['stores', 'limit', 'store'])],
  ['/v1/substack-posts', new Set(['publications', 'limit'])],
  ['/v1/sec-form4-buys', new Set(['min_usd', 'filings'])],
  ['/v1/biotech-catalysts', new Set(['condition', 'limit'])],
  ['/v1/taiwan-monthly-revenue', new Set(['symbols', 'industry', 'min_yoy_pct', 'limit'])],
  ['/v1/tariff-hts-lookup', new Set(['keyword', 'country', 'limit'])],
  ['/v1/eu-ted-tenders', new Set(['countries', 'keyword', 'days', 'limit', 'country'])],
  ['/v1/eu-kyb-registry', new Set(['country', 'q', 'vat_country', 'vat_number', 'limit'])],
  ['/v1/france-bodacc-events', new Set(['q', 'family', 'department', 'limit'])],
  ['/v1/spain-boe-gazette', new Set(['date', 'keyword', 'limit', 'q'])],
  ['/v1/china-modelscope-radar', new Set(['q', 'sort', 'limit'])],
  ['/v1/eu-ctis-trials', new Set(['keyword', 'limit', 'q'])],
  ['/v1/global-recalls', new Set(['q', 'gtin', 'source', 'limit'])],
  ['/v1/eu-site-compliance', new Set(['url'])],
  ['/v1/ucp-audit', new Set(['url'])],
  ['/v1/ucp-leaderboard', new Set()],
  ['/v1/ucp-compare', new Set(['a', 'b'])],
  ['/v1/bfsg-statement', new Set(['url', 'company', 'email', 'lang'])],
  ['/v1/import-duty-calc', new Set(['hts', 'keyword', 'value_usd', 'base_rate_pct', 'freight_usd', 'qty', 'origin', 'dest'])],
  ['/v1/woo-ucp-pack', new Set(['url', 'name', 'platform'])],
  ['/v1/ai-attribution-kit', new Set(['domain'])],
  ['/v1/x402/catalog', new Set()],
  ['/v1/demo/equity-dd', new Set(['ticker', 'limit', 'transaction_type', 'form_type'])],
  ['/v1/demo/prediction-edge', new Set(['query'])],
  ['/v1/demo/token-verdict', new Set(['address', 'chain'])],
  ['/v1/demo/company-compliance-dd', new Set(['q', 'country', 'url'])],
  ['/v1/demo/web-extract', new Set(['url', 'max_chars'])],
]);

export function knownQueryName(path, name) {
  return QUERY_NAMES.get(path)?.has(name) ?? false;
}

let rawTemplate = readInternalAssetSync('openapi.json');
const SPEC_MEMO = new Map();

export async function ensureOpenApi(assets) {
  if (rawTemplate) return rawTemplate;
  const candidate = await readInternalAssetText('openapi.json', assets);
  let parsed;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    throw Object.assign(new Error('OpenAPI specification asset malformed JSON.'), { statusCode: 503 });
  }
  if (!parsed || typeof parsed !== 'object' || typeof parsed.openapi !== 'string' || !parsed.paths || typeof parsed.paths !== 'object') {
    throw Object.assign(new Error('OpenAPI specification asset unexpected schema.'), { statusCode: 503 });
  }
  rawTemplate = candidate;
  return rawTemplate;
}

export function buildOpenApiJson(origin) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  if (!rawTemplate) throw Object.assign(new Error('OpenAPI specification asset not loaded.'), { statusCode: 503 });
  const safeOrigin = JSON.stringify(o).slice(1, -1);
  return rawTemplate.replaceAll(ORIGIN_SENTINEL, safeOrigin);
}

export function buildOpenApi(origin) {
  const o = String(origin || 'https://api.eurocompliancestudio.com').replace(/\/+$/, '');
  const hit = SPEC_MEMO.get(o);
  if (hit) return structuredClone(hit);
  const parsed = JSON.parse(buildOpenApiJson(o));
  memoSet(SPEC_MEMO, o, parsed, 16);
  return structuredClone(parsed);
}
