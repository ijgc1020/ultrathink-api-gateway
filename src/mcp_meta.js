/** Asset-backed loader for assets/_internal/mcp_meta.json (41 MCP tool schemas, outputSchemas & prompts). */

import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';

export const MCP_VERTICALS = new Map([
  ['desk', new Set(['equity_dd_verdict', 'prediction_market_edge', 'token_safety_verdict', 'company_compliance_dd', 'safe_web_extract'])],
  ['sec', new Set(['equity_dd_verdict', 'sec_form4_cash_buys', 'biotech_phase3_catalysts', 'taiwan_monthly_revenue'])],
  ['markets', new Set(['prediction_market_edge', 'google_news_intel'])],
  ['crypto', new Set(['token_safety_verdict'])],
  ['eu', new Set([
    'validate_einvoice_xml', 'generate_einvoice_xml', 'repair_eudr_geojson', 'check_eudr_forest_risk',
    'validate_cbam_xml', 'generate_eu_gpsr_safety_block', 'generate_eu_dpp', 'calculate_eu_epr_lucid',
    'generate_bfsg_statement', 'eu_site_compliance', 'eu_latam_kyb_registry', 'company_compliance_dd',
    'eu_ted_tenders', 'france_bodacc_events', 'spain_boe_gazette', 'tariff_hts_lookup',
    'calculate_import_duty', 'global_product_recalls', 'generate_cpsc_cpc', 'sanitize_shopify_hts_csv',
    'eu_ctis_clinical_trials',
  ])],
  ['web', new Set([
    'safe_web_extract', 'seo_geo_audit', 'ucp_commerce_audit', 'ucp_compare', 'enrich_domain_tech',
    'shopify_catalog_apps', 'generate_woocommerce_ucp_pack', 'get_ai_attribution_kit', 'substack_archive',
    'appstore_reviews', 'podcast_host_leads', 'ats_direct_jobs', 'china_modelscope_radar',
  ])],
]);

let state = null;

function hydrate(raw) {
  if (!raw || !Array.isArray(raw.tools)) return null;
  let toolsListJsonCache = null;
  let inputPropsCache = null;
  const verticalCache = new Map();
  const getVerticalToolsJson = (k) => {
    const key = String(k || '').toLowerCase();
    if (verticalCache.has(key)) return verticalCache.get(key);
    const set = MCP_VERTICALS.get(key);
    if (!set) return undefined;
    const serialized = JSON.stringify(raw.tools.filter((t) => set.has(t.name)));
    verticalCache.set(key, serialized);
    return serialized;
  };
  const verticalListJson = {
    get: getVerticalToolsJson,
    has: (k) => MCP_VERTICALS.has(String(k || '').toLowerCase()),
  };
  state = {
    tools: raw.tools,
    get toolsListJson() {
      if (toolsListJsonCache === null) toolsListJsonCache = JSON.stringify(raw.tools);
      return toolsListJsonCache;
    },
    verticalListJson,
    getVerticalToolsJson,
    discoveryTools: raw.discoveryTools || [],
    directoryTools: raw.directoryTools || [],
    get inputProps() {
      if (inputPropsCache === null) {
        inputPropsCache = Object.fromEntries(
          Object.entries(raw.inputProps || {}).map(([name, keys]) => [name, new Set(keys)]),
        );
      }
      return inputPropsCache;
    },
    prompts: raw.prompts || [],
  };
  return state;
}

const isValidMcpMeta = (d) => Boolean(d && typeof d === 'object' && !Array.isArray(d) && Array.isArray(d.tools) && d.tools.length > 0);
const localRaw = readInternalAssetSync('mcp_meta.json');
if (localRaw) hydrate(JSON.parse(localRaw));

export function clearMcpMetaCache() {
  state = null;
}

export async function ensureMcpMeta(assets) {
  if (state) return state;
  return hydrate(await readInternalAssetJson('mcp_meta.json', assets, isValidMcpMeta));
}

export function getMcpMeta() {
  if (!state) throw Object.assign(new Error('MCP metadata asset not loaded.'), { statusCode: 503 });
  return state;
}
