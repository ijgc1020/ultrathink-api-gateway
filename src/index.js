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
import { auditEuSiteCompliance, validateAndRepairEudrGeoJson, validateEinvoiceXml } from './engines_compliance.js';
import { renderPrivacyHtml, renderTermsHtml } from './legal_html.js';
import { buildOpenApi } from './openapi.js';
import { renderLlmsTxt, renderStudioHtml } from './studio_html.js';
import { checkAuth, clampInt, jsonResponse, parseCsv, parseOptionalNumber, textResponse, validatePolarKey } from './utils.js';

const POLAR_CHECKOUT_URL = 'https://buy.polar.sh/polar_cl_ytJMazKsPNhlQhYWz2clvM6f2QXoHEME4RItd1BKRAN';
const STUDIO_ROUTES = {
  '/studio': { lang: 'en', tab: 1 },
  '/en': { lang: 'en', tab: 1 },
  '/de': { lang: 'de', tab: 1 },
  '/fr': { lang: 'fr', tab: 1 },
  '/es': { lang: 'es', tab: 1 },
  '/xrechnung-viewer': { lang: 'de', tab: 1 },
  '/eudr-geojson-validator': { lang: 'en', tab: 2 },
  '/factur-x-validateur': { lang: 'fr', tab: 1 },
  '/bfsg-accessibility-check': { lang: 'de', tab: 3 },
};
const MAX_POST_BODY_BYTES = 1_048_576; // 1 MB hard cap against OOM / CPU DoS
const MAX_BATCH_ITEMS = 25;

const MCP_TOOLS = {
  ats_direct_jobs: ['Pull live open jobs from Greenhouse, Ashby & Lever ATS APIs.', (a) => engineAtsJobs(a)],
  seo_geo_audit: ['Audit URLs for 0-100 Technical SEO & llms.txt AI-Search (GEO) readiness.', (a) => engineSeoGeo(a)],
  google_news_intel: ['Fetch Google News articles and publishers for any query.', (a) => engineGoogleNews(a)],
  enrich_domain_tech: ['Extract domain emails, socials, and tech stack fingerprints.', (a) => engineEnrichDomain(a)],
  appstore_reviews: ['Extract live 2026 Apple App Store reviews with bug/paywall tags.', (a) => engineAppStore(a)],
  podcast_host_leads: ['Find niche podcasts with verified <itunes:email> host booking emails.', (a) => enginePodcasts(a)],
  shopify_catalog_apps: ['Extract Shopify products, pricing & installed app stacks.', (a) => engineShopify(a)],
  substack_archive: ['Fetch Substack newsletter archive posts and engagement counts.', (a) => engineSubstack(a)],
  sec_form4_cash_buys: ['Parse SEC EDGAR Form 4 XML for Code-P executive open-market cash buys.', (a) => engineSecForm4(a)],
  biotech_phase3_catalysts: ['Surface US ClinicalTrials.gov Phase-3 clinical trial catalysts.', (a) => engineBiotech(a)],
  taiwan_monthly_revenue: ['Fetch Taiwan TWSE monthly revenue (TSMC/Foxconn/AI supply chain) in English JSON.', (a) => engineTaiwanRevenue(a)],
  tariff_hts_lookup: ['Look up 10-digit USITC HTS & UK HMRC customs tariffs + Section 301 flags.', (a) => engineTariffLookup(a)],
  eu_ted_tenders: ['Search official EU TED v3 public procurement tenders across 27 countries.', (a) => engineEuTedTenders(a)],
  eu_latam_kyb_registry: ['Query FR INSEE, PL Biala Lista, CZ ARES, NO Brreg, BR CNPJ, GLEIF LEI or EU VIES VAT.', (a) => engineEuLatamKyb(a)],
  france_bodacc_events: ['Fetch real-time French BODACC insolvency, M&A and liquidation notices.', (a) => engineFranceBodacc(a)],
  spain_boe_gazette: ['Fetch Spain Official State Gazette (BOE) daily laws, grants and tenders.', (a) => engineSpainBoe(a)],
  china_modelscope_radar: ['Track newly updated open-weights AI models on China Alibaba ModelScope.', (a) => engineChinaModelScope(a)],
  eu_ctis_clinical_trials: ['Search official EU CTIS public clinical trials.', (a) => engineEuCtisTrials(a)],
  global_product_recalls: ['Search global product safety recalls across FR RappelConso (GTIN), US CPSC & EU RASFF.', (a) => engineGlobalProductRecalls(a)],
  eu_site_compliance: ['Audit a website for EU BFSG accessibility, DSGVO Google Fonts, Impressum, DMARC/SPF & llms.txt.', async (a) => [await auditEuSiteCompliance(a.url || 'https://apify.com')]],
  validate_einvoice_xml: ['Validate XRechnung 3.0.2 / ZUGFeRD / Factur-X EN 16931 XML and export DATEV EXTF CSV + EPC GiroCode.', async (a) => [validateEinvoiceXml(a.xml || '')]],
  repair_eudr_geojson: ['Validate & auto-repair EU EUDR TRACES-NT GeoJSON polygons (area ha, holes, winding, precision).', async (a) => [validateAndRepairEudrGeoJson(a.geojson || a)]],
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
    return jsonResponse({ jsonrpc: '2.0', id, result: { protocolVersion: '2024-11-05', serverInfo: { name: 'ultrathink-labs-edge-mcp', version: '2.1.0' }, capabilities: { tools: {} } } });
  }
  if (method === 'tools/list') {
    return jsonResponse({
      jsonrpc: '2.0',
      id,
      result: { tools: Object.entries(MCP_TOOLS).map(([name, [description]]) => ({ name, description, inputSchema: { type: 'object', properties: {} } })) },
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
        error: 'Pro License Key required for multi-file batch processing (up to 25 invoices or GeoJSON plots per call).',
        checkout_url: POLAR_CHECKOUT_URL,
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
  const results = items.map((g, idx) => ({ index: idx, ...validateAndRepairEudrGeoJson(g) }));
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

      if (path in STUDIO_ROUTES) {
        const cfg = STUDIO_ROUTES[path];
        return textResponse(renderStudioHtml(cfg.lang, url.origin, cfg.tab, path), 'text/html', 200, { 'cache-control': 'public, max-age=300' });
      }
      if (path === '/privacy') return textResponse(renderPrivacyHtml(url.origin), 'text/html', 200, { 'cache-control': 'public, max-age=600' });
      if (path === '/terms') return textResponse(renderTermsHtml(url.origin), 'text/html', 200, { 'cache-control': 'public, max-age=600' });
      if (path === '/llms.txt') return textResponse(renderLlmsTxt(url.origin), 'text/plain', 200, { 'cache-control': 'public, max-age=600' });
      if (path === '/robots.txt') {
        return textResponse(`User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`, 'text/plain', 200, { 'cache-control': 'public, max-age=3600' });
      }
      if (path === '/sitemap.xml') {
        const urls = ['/studio', '/en', '/de', '/fr', '/es', '/xrechnung-viewer', '/eudr-geojson-validator', '/factur-x-validateur', '/bfsg-accessibility-check', '/privacy', '/terms', '/openapi.json', '/llms.txt']
          .map((p) => `<url><loc>${url.origin}${p}</loc></url>`)
          .join('');
        return textResponse(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, 'application/xml', 200);
      }
      if (path === '/' || path === '/health') {
        const paths = Object.keys(buildOpenApi(url.origin).paths);
        return jsonResponse({
          status: 'ok',
          provider: 'ultrathink-labs',
          version: '2.2.0',
          runtime: 'cloudflare-workers-edge',
          engines: paths.length,
          mcp_tools: Object.keys(MCP_TOOLS).length,
          studio_url: `${url.origin}/studio`,
          privacy_url: `${url.origin}/privacy`,
          endpoints: paths,
        });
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
      if (path === '/v1/compliance-validate') {
        if (request.method !== 'POST') return jsonResponse({ error: 'Method Not Allowed. Use POST /v1/compliance-validate.' }, 405);
        const mode = (url.searchParams.get('mode') || 'einvoice').toLowerCase();
        if (mode !== 'einvoice' && mode !== 'eudr') {
          return jsonResponse({ error: 'Invalid mode. Supported modes: einvoice, eudr.' }, 400);
        }
        const raw = await readBoundedText(request);
        if (raw === null) return jsonResponse({ error: 'Payload Too Large (max 1 MB).' }, 413);
        const t0 = Date.now();
        const out = mode === 'eudr' ? validateAndRepairEudrGeoJson(raw) : validateEinvoiceXml(raw);
        return jsonResponse({ provider: 'ultrathink-labs', engine: `compliance-${mode}`, count: 1, latency_ms: Date.now() - t0, data: [out] });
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
