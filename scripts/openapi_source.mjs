/** Build-time OpenAPI 3.1.0 generator (emits assets/_internal/openapi.json with https://__UT_ORIGIN__ placeholder). */

import { SEC_TRIAL_URL } from '../src/trial.js';
import release from '../server.json' with { type: 'json' };
import { SITE_VALUE } from '../src/site_inputs.js';
import { documents } from '../src/document_schemas.js';
import { X402_ROUTE_MAP } from '../src/x402.js';
import { TEMPO_USDC_ASSET } from '../src/mpp.js';
import { DEMO_COMPLIANCE_QUERIES, DEMO_EQUITY_TICKERS, DEMO_PREDICTION_QUERIES, DEMO_TOKEN_ADDRESSES } from '../src/edge_cache.js';
import { DUTY_NUMBERS } from '../src/openapi.js';

export const ORIGIN_SENTINEL = 'https://__UT_ORIGIN__';

const p = (name, type = 'string', def, en) => {
  const schema = { type };
  if (def !== undefined) schema.default = def;
  if (en) schema.enum = en;
  return { name, in: 'query', schema };
};

const siteParam = (name, example) => ({
  name, in: 'query', schema: SITE_VALUE, example,
  description: name === 'url' ? 'Public domain or HTTP(S) URL.' : 'Public domain. Supply a and b together.',
});

const JSON_BODY = { required: true, content: { 'application/json': { schema: { type: 'object' } } } };
const BATCH_BODY = {
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['items'],
        properties: {
          mode: { type: 'string', enum: ['einvoice', 'eudr'], default: 'einvoice', description: 'Batch validation mode: einvoice (XML strings) or eudr (GeoJSON/KML/CSV payloads).' },
          items: {
            type: 'array',
            minItems: 1,
            maxItems: 25,
            items: { oneOf: [{ type: 'string' }, { type: 'object' }] },
            description: '1 to 25 e-invoice XML strings (mode="einvoice") or EUDR geometry payloads (mode="eudr").',
          },
        },
      },
    },
  },
};
const TEXT_BODY = {
  required: true,
  content: {
    'text/plain': { schema: { type: 'string' } },
    'application/json': { schema: { type: 'object' } },
    'application/xml': { schema: { type: 'string' } },
    'text/csv': { schema: { type: 'string' } },
    'application/geo+json': { schema: { type: 'object' } },
  },
};
const STD_RES = { 200: { description: 'OK', content: { 'application/json': { schema: { type: 'object' } } } }, 400: { description: 'Invalid request' }, 401: { description: 'Unauthorized' } };

const ref = name => ({ $ref: '#/components/schemas/' + name });
const text = { type: 'string' };
const numeric = { type: 'number' };
const nullableNumber = { type: ['number', 'null'] };
const integer = { type: 'integer' };
const flag = { type: 'boolean' };
const count = { type: 'integer', minimum: 0 };
const filingLimit = { type: 'integer', minimum: 1, maximum: 40, default: 20 };
const purchaseMinimum = { type: 'number', minimum: 0, maximum: 100000000, multipleOf: 0.01, default: 10000 };
const ownerNames = { type: 'array', items: text, description: 'Names on this filing. A joint report can name more than one owner.' };
const secLink = { type: 'string', format: 'uri', description: 'SEC filing index for this transaction or filing total.' };
const list = items => ({ type: 'array', items });
const record = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}) });
const purchaseFields = {
  purchase_transactions: { ...integer, minimum: 1 }, transaction_code: { type: 'string', const: 'P' },
  transaction_date: { ...text, description: 'A single shared date or an empty string. See transaction_dates for multiple dates.' },
  transaction_dates: list({ type: 'string', format: 'date' }),
};
const response = (description, name, headers) => ({
  description, content: { 'application/json': { schema: ref(name) } }, ...(headers ? { headers } : {}),
});
const encoded = description => ({ description, schema: { type: 'string', contentEncoding: 'base64', contentMediaType: 'application/json' } });
const receipt = {
  provider: text, engine: text, latency_ms: numeric, cache_status: text, timestamp_utc: { type: 'string', format: 'date-time' },
  receipt_sha256: { type: 'string', pattern: '^[0-9a-f]{64}$', description: 'Response digest. Check PAYMENT-RESPONSE for settlement.' },
  schema_version: text, fields_guaranteed: flag, partial: flag,
};
const tokenProvider = record({
  status: { type: 'string', enum: ['ok', 'partial', 'unavailable', 'empty', 'not_applicable'] },
  reason: { type: ['string', 'null'] }, upstream_status: { type: ['integer', 'null'] },
}, ['status', 'reason', 'upstream_status']);
const tokenProviders = record({ dexscreener: tokenProvider, goplus: tokenProvider, rugcheck: tokenProvider },
  ['dexscreener', 'goplus', 'rugcheck']);
const problems = list(record({
  source: { type: 'string', enum: ['GOOGLE_NEWS', 'SUBSTACK'] }, source_index: { type: 'integer', minimum: 0 },
  reason: text, guidance: text, upstream_status: { type: ['integer', 'null'] },
  retry_after_seconds: { type: 'integer', minimum: 1, maximum: 86400 },
}, ['source', 'source_index', 'reason', 'guidance']));
const benchmarkSize = 100;
const benchmarkCount = description => ({ ...count, maximum: benchmarkSize, description });
const benchmarkShare = field => ({ ...numeric, minimum: 0, maximum: 100,
  description: `Percentage of the full sample. Divide ${field} by brands_audited and multiply by 100.` });
const observed = description => ({ type: ['boolean', 'null'], description: description + ' False means checked and absent. Null means unavailable.' });
const benchmarkRow = {
  domain: { ...text, description: 'Public storefront or site domain.' },
  brand: { ...text, description: 'Brand name in the sample.' },
  sector: { ...text, description: 'Industry grouping in the sample.' },
  region: { ...text, description: 'Market label in the sample.' },
  score: { type: ['integer', 'null'], minimum: 0, maximum: 100, description: 'Discovery score out of 100. Incomplete rows have no score.' },
  has_ucp: observed('A UCP profile was detected.'),
  ucp_version: { type: ['string', 'null'], description: 'Reported UCP version. An empty string means none was recorded. Null means the profile check was unavailable.' },
  has_llms_txt: observed('An llms.txt file was detected.'),
  has_a2a: observed('An A2A agent card was detected.'),
  blocked_ai_bots: { type: ['array', 'null'], items: text, description: 'Tracked AI crawlers with observed robots.txt blocks. An empty array means none detected. Null means robots.txt was unavailable.' },
  partial: { ...flag, description: 'At least one check was unavailable. Exclude this row from score comparisons.' },
  unavailable: { ...list({ type: 'string', enum: ['ucp', 'llms.txt', 'robots.txt', 'a2a'] }), uniqueItems: true,
    description: 'Checks without measurements for this domain. Corresponding signal values are null.' },
};
const signalAvailability = (check, ...fields) => {
  const properties = type => Object.fromEntries(fields.map(field => [field, type]));
  return {
    if: { properties: { unavailable: { contains: { const: check } } } },
    then: { properties: properties({ type: 'null' }) },
    else: { properties: properties({ not: { type: 'null' } }) },
  };
};
const benchmarkSnapshot = {
  measured_at_utc: { type: 'string', format: 'date-time', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$',
    description: 'UTC measurement time of the stored sample. Requests do not rerun the checks.' },
  brands_audited: { ...integer, const: benchmarkSize, description: 'Sample size including incomplete rows.' },
  complete_count: benchmarkCount('Brands for which all four checks were available.'),
  partial_count: benchmarkCount('Brands missing one or more checks.'),
  partial: { ...flag, description: 'True when partial_count is greater than zero.' },
  coverage: record({
    ucp: benchmarkCount('Brands with a known UCP result.'),
    llms_txt: benchmarkCount('Brands with a known llms.txt result.'),
    robots: benchmarkCount('Brands with a known robots.txt result.'),
    a2a: benchmarkCount('Brands with a known A2A result.'),
  }, ['ucp', 'llms_txt', 'robots', 'a2a']),
  ucp_adopted_count: benchmarkCount('Brands with a detected UCP profile.'),
  ucp_adopted_pct: benchmarkShare('ucp_adopted_count'),
  llms_txt_count: benchmarkCount('Brands with a detected llms.txt file.'),
  llms_txt_pct: benchmarkShare('llms_txt_count'),
  a2a_agent_card_count: benchmarkCount('Brands with a detected A2A agent card.'),
  a2a_agent_card_pct: benchmarkShare('a2a_agent_card_count'),
  blocking_ai_bots_count: benchmarkCount('Brands with at least one tracked crawler blocked.'),
  blocking_ai_bots_pct: benchmarkShare('blocking_ai_bots_count'),
  avg_score: { ...numeric, minimum: 0, maximum: 100, description: 'Mean score of complete rows only.' },
  rows: { ...list(ref('UcpBenchmarkRow')), minItems: benchmarkSize, maxItems: benchmarkSize,
    description: 'Complete rows in descending score order, followed by incomplete rows without scores.' },
};
const schemas = {
  UcpBenchmarkRow: {
    ...record(benchmarkRow, Object.keys(benchmarkRow)),
    if: { properties: { partial: { const: true } } },
    then: { properties: { score: { type: 'null' }, unavailable: { minItems: 1 } } },
    else: { properties: { score: integer, unavailable: { maxItems: 0 } } },
    allOf: [
      signalAvailability('ucp', 'has_ucp', 'ucp_version'), signalAvailability('llms.txt', 'has_llms_txt'),
      signalAvailability('robots.txt', 'blocked_ai_bots'), signalAvailability('a2a', 'has_a2a'),
    ],
  },
  CatalogTemplate: record({
    count: integer, data: list(record({
      platform: text, store_url: { ...text, format: 'uri' }, store_name: text, profile_scope: text, installation_note: text,
      ucp_manifest: { type: 'object', description: 'Manual template. WooCommerce Store API visibility may include hidden or protected product names.' },
      plugin_manifest: { type: 'object', description: 'Preview of the separate filtered product index served by the WooCommerce plugin.' },
      agents_md: text, robots_txt_snippet: text, wordpress_functions_php: text, nginx_location_block: text, verify_url: text,
    }, ['platform', 'store_url', 'profile_scope', 'installation_note', 'ucp_manifest'])),
  }, ['count', 'data']),
  LiveUcp: {
    ...record({
      domain: text, url: text, partial: flag, unavailable: list(text), issues: list(text),
      agentic_commerce_score: { type: ['integer', 'null'], minimum: 0, maximum: 100 },
      has_ucp_manifest: observed('Profile detected.'), ucp_valid: observed('Local structure checks passed.'),
      ucp_version: { type: ['string', 'null'] }, ucp_signing_keys_count: { type: ['integer', 'null'], minimum: 0 },
      ucp_transports: { type: ['array', 'null'], items: text }, ucp_capabilities: { type: ['array', 'null'], items: text },
      has_llms_txt: observed('llms.txt detected.'), has_a2a_agent_card: observed('Agent card detected.'),
      supports_markdown_for_agents: observed('Markdown returned.'),
      blocked_ai_bots: { type: ['array', 'null'], items: text }, embed_badge_markdown: text,
    }, ['partial', 'unavailable', 'agentic_commerce_score', 'has_ucp_manifest', 'ucp_valid', 'blocked_ai_bots']),
    if: { properties: { partial: { const: true } } },
    then: { properties: { agentic_commerce_score: { type: 'null' }, unavailable: { minItems: 1 } } },
    else: { properties: { agentic_commerce_score: integer, unavailable: { maxItems: 0 } } },
  },
  LiveUcpReport: record({ example_url: text, partial: flag, count, data: list(ref('LiveUcp')) }, ['count', 'data']),
  UcpComparison: record({ example_domains: record({ a: text, b: text }, ['a', 'b']), partial: flag, count, data: list(record({
    partial: flag, domain_a: ref('LiveUcp'), domain_b: ref('LiveUcp'),
    winner: { type: ['string', 'null'] }, score_margin: nullableNumber,
  }, ['domain_a', 'domain_b', 'winner', 'score_margin'])) }, ['count', 'data']),
  SiteChecks: record({ example_url: text, partial: flag, count, data: list(record({
    partial: flag, unavailable: list(text), compliance_score: nullableNumber,
    bfsg_accessibility: record({ has_accessibility_statement: observed('Accessibility statement detected.') }),
    dsgvo_privacy: record({ has_impressum: observed('Imprint detected.'), has_privacy_policy: observed('Privacy policy detected.') }),
    ai_search_geo: record({ has_llms_txt: observed('llms.txt detected.'), blocked_ai_bots: { type: ['array', 'null'], items: text } }),
    email_auth: record({ has_dmarc: observed('DMARC detected.'), has_spf: observed('SPF detected.') }),
  })) }, ['count', 'data']),
  UcpBenchmarkSnapshot: record(benchmarkSnapshot, Object.keys(benchmarkSnapshot)),
  UcpBenchmark: {
    ...record({
      provider: text, engine: text, latency_ms: numeric,
      count: { ...integer, const: 1, description: 'Number of snapshots. Find the brand count in data[0].brands_audited.' },
      partial: { ...flag, description: 'Present and true when any row in the snapshot is incomplete.' },
      data: { ...list(ref('UcpBenchmarkSnapshot')), minItems: 1, maxItems: 1 },
    }, ['provider', 'engine', 'latency_ms', 'count', 'data']),
    if: { properties: { data: { contains: { properties: { partial: { const: true } } } } } },
    then: { required: ['partial'], properties: { partial: { const: true } } },
    else: { properties: { partial: { const: false } } },
  },
  TokenResult: record({
    ...receipt, verdict: { type: 'string', enum: ['CLEAR', 'WARN', 'AVOID'] }, source_status: tokenProviders,
    chain: text, address: text, safety_score: integer, sources_checked: list(text), warnings: list(text), hard_vetoes: list(text),
  }, ['provider', 'engine', 'verdict', 'source_status', 'partial', 'chain', 'address', 'safety_score']),
  FeedResult: record({
    provider: text, engine: text, count: integer, data: list({ type: 'object' }), partial: flag,
    coverage: record({ checked: list(text), unavailable: list(text) }), source_issues: problems, example_query: text,
    feed: record({ cache_status: text, fetched_at: { type: 'string', format: 'date-time' }, max_age_seconds: integer }),
  }, ['count', 'data']),
  FeedError: record({ error: text, code: text, upstream_status: integer, retry_after_seconds: integer, source_issues: problems, search_url: text }, ['error', 'code']),
  BaseDuty: record({
    provider: text, engine: text, count: integer, partial: { type: 'boolean', const: true },
    data: list(record({
      origin_country: text, origin_defaulted: flag, destination: text, estimate_available: flag,
      estimate_scope: { type: 'string', const: 'base_duty_only' }, partial_reason: text, valuation_assumption: text,
      estimate_status: { type: 'string', enum: ['user_scenario', 'base_estimate', 'column_2_origin', 'code_required', 'unsupported_origin',
        'special_chapter', 'schedule_unconfirmed', 'no_unique_match', 'uk_rate_required', 'rate_unavailable'] },
      rate_source: { type: ['string', 'null'] }, breakdown_usd: { type: ['object', 'null'],
        properties: { base_duty_usd: numeric, applied_base_rate_pct: numeric, subtotal_usd: numeric, total_landed_cost_usd: { type: 'null' } } },
      hts_validation: record({ warnings: list(text) }), official_url: text,
    }, ['origin_country', 'origin_defaulted', 'estimate_available', 'estimate_status', 'estimate_scope', 'breakdown_usd'])),
  }, ['count', 'partial', 'data']),
  DecisionResult: record(receipt, ['provider', 'engine', 'timestamp_utc', 'receipt_sha256']),
  Form4Error: record({
    provider: text, engine: text, error: text, code: text, upstream_status: { type: ['integer', 'null'] },
  }, ['error', 'code']),
  Form4Scan: record({
    filings_requested: { ...count, minimum: 1, maximum: 40 },
    filings_checked: { ...count, maximum: 40, description: 'Distinct accessions inspected before purchase and amount filters.' },
    atom_entries: { ...count, maximum: 100 }, unique_filings: count, amendments_checked: count,
    with_purchases: count, below_threshold: count,
    min_usd: numeric, complete: { ...flag, description: 'False if the available feed did not cover the requested scan.' },
    checked_at: { type: 'string', format: 'date-time' }, newest_entry_at: { type: 'string', format: 'date-time' },
  }, ['filings_requested', 'filings_checked', 'atom_entries', 'unique_filings', 'amendments_checked',
    'with_purchases', 'below_threshold', 'min_usd', 'complete', 'checked_at', 'newest_entry_at']),
  Form4Purchases: record({
    provider: text, engine: text, count, partial: flag, latency_ms: numeric, scan: ref('Form4Scan'),
    data: list(record({
      accession: text, form_type: { type: 'string', enum: ['4', '4/A'] }, ticker: text, issuer_name: text, issuer_cik: text,
      insider_name: text, insider_role: text, reporting_owner_names: ownerNames, filing_url: secLink,
      ...purchaseFields, security_count: { ...integer, minimum: 1 }, security_title: { type: ['string', 'null'] },
      mixed_security_classes: { ...flag, description: 'If true, use securities for shares and prices. Combining these across classes would be misleading.' },
      shares_bought: nullableNumber, total_usd: { ...numeric, description: 'Total for all qualifying Code P purchases in this filing.' },
      price_per_share_usd: { ...nullableNumber, description: 'Share-weighted price in USD for one security class. Null when there are multiple classes.' },
      securities: list(record({
        ...purchaseFields, security_title: text, shares_bought: numeric, total_usd: numeric, price_per_share_usd: numeric,
      })),
    })),
  }, ['count', 'data', 'scan']),
  SecResult: record({
    ...receipt, verdict: { type: 'string', description: 'Research label. Review risk flags and source coverage independently.' },
    signal_score: integer, risk_flags: list(text), bull_flags: list(text), sources_checked: list(text),
    company: record({ ticker: text, cik: text, name: text }),
    fundamentals: record({
      status: text,
      accounting_standard: { type: ['string', 'null'] },
      revenue_latest_usd: nullableNumber,
      revenue_period_start: { type: ['string', 'null'] },
      revenue_period_end: { type: ['string', 'null'] },
      revenue_yoy_pct: nullableNumber,
      net_income_latest_usd: nullableNumber,
      net_income_period_start: { type: ['string', 'null'] },
      net_income_period_end: { type: ['string', 'null'] },
      operating_income_period_start: { type: ['string', 'null'] },
      operating_income_period_end: { type: ['string', 'null'] },
      operating_margin_pct: nullableNumber,
      cash_and_equivalents_usd: nullableNumber,
      cash_period_end: { type: ['string', 'null'] },
      long_term_debt_usd: nullableNumber,
      debt_period_end: { type: ['string', 'null'] },
      shares_outstanding: nullableNumber,
      shares_period_end: { type: ['string', 'null'] },
      period_end: { type: ['string', 'null'] },
      latest_annual_filing_form: { type: ['string', 'null'] },
      latest_annual_filing_date: { type: ['string', 'null'] },
      latest_annual_report_date: { type: ['string', 'null'] },
      xbrl_filing_lag_days: nullableNumber,
      xbrl_data_stale: { type: ['boolean', 'null'] },
    }),
    cluster_summary: record({
      filings_parsed: count, filings_unavailable: count, scope: text, filing_limit: { ...integer, minimum: 1, maximum: 10 },
      filings_with_amendments: { ...count, description: 'Amended filings in this sample. Check for repeated transactions.' },
      transactions_parsed: { ...count, description: 'Transaction rows before filters.' },
      transactions_returned: { ...count, description: 'Rows returned in insider_trades after filters.' },
      totals_scope: text, noise_transactions_filtered: count, derivative_transactions_count: count,
      open_market_buy_count: integer, open_market_sell_count: integer,
      open_market_buy_usd: numeric, open_market_sell_usd: numeric, net_insider_usd: numeric,
      unique_buyers: integer, unique_sellers: integer, cluster_buy_signal: flag, insider_buy_sell_ratio: nullableNumber,
    }),
    insider_trades: list(record({
      ticker: { ...text, description: 'Symbol reported in the filing. Can differ from company.ticker for multiple share classes.' },
      name: text, title: text, reporting_owner_names: ownerNames, form_type: { type: 'string', enum: ['4', '4/A', '5', '5/A'] },
      filing_row: { ...integer, minimum: 1, description: 'One-based position in the filing before filtering.' },
      table: { type: 'string', enum: ['non_derivative', 'derivative'] }, security_title: { type: ['string', 'null'] },
      transaction_code: text, transaction_type: text, acquired_disposed: { type: ['string', 'null'], enum: ['A', 'D', null] },
      transaction_date: { type: ['string', 'null'], format: 'date' }, transaction_shares: numeric,
      transaction_price_per_share: { ...nullableNumber, description: 'Null means unknown. A reported zero stays zero.' },
      transaction_value_usd: { ...nullableNumber, description: 'Rounded to cents per row. Aggregate values round after summing.' },
      shares_owned_after: nullableNumber, filing_url: secLink, filing_date: { type: 'string', format: 'date' },
    })),
    recent_8k_events: list(record({ form: text, filing_date: text, filing_url: text, items: list(text) })),
    item_402_restatement_risk: flag, activist_13d_13g: list(record({ form: text, filing_date: text, filing_url: text })),
    federal_contracts_12m: record({
      status: { type: 'string', enum: ['ok', 'not_applicable', 'unavailable'] }, count: { type: ['integer', 'null'] }, total_usd: nullableNumber, top5_awards_usd: nullableNumber,
      match_basis: { type: 'string', const: 'recipient_name_search' },
      recipient_identity_verified: { type: 'boolean', const: false, description: 'Award search matches are leads only. They do not establish the issuer as recipient or add points.' },
    }),
  }, X402_ROUTE_MAP.get('/v1/x402/equity-dd').requiredOutputKeys),
  Challenge: record({
    x402Version: { type: 'integer', const: 2 }, error: text, resource: record({ url: text, description: text, mimeType: text }),
    accepts: list(record({
      network: text, scheme: { type: 'string', const: 'exact' }, asset: text, payTo: text,
      amount: { type: 'string', pattern: '^[0-9]+$', description: 'Atomic USDC units. 20000 equals 0.020 USDC.' },
      maxTimeoutSeconds: integer, extra: { type: 'object' },
    }, ['scheme', 'network', 'asset', 'payTo', 'amount'])),
    extensions: record({ bazaar: { type: 'object' } }),
  }, ['x402Version', 'accepts', 'resource']),
  DecisionError: record({ error: text, code: text, charged: flag, settled: flag, source: text, source_status: tokenProviders }, ['error']),
  SettlementUnknown: record({
    error: text, code: { type: 'string', const: 'SETTLEMENT_UNKNOWN' }, charged: { type: 'null' }, settled: { type: 'null' },
  }, ['error', 'code', 'charged', 'settled']),
  DemoLimit: record({
    error: text, payment_required: { type: 'boolean', const: true }, price_usdc: numeric, next_step: text,
    x402_endpoint: { type: 'string', format: 'uri', description: 'Base route for a separate unsigned quote request.' },
    request_url: { type: 'string', format: 'uri', description: 'Optional URL with normalized arguments. If absent, use the original arguments on x402_endpoint.' },
    request_fields: list(text), x402_catalog: { type: 'string', format: 'uri' },
  }, ['error', 'payment_required', 'x402_endpoint', 'request_fields', 'price_usdc']),
};

const secScope = 'The limit counts recent ownership filings. A filing may contain zero or many transactions. The transaction filter affects the trade list. Cluster totals use the full filing sample and include private P/S transactions. Omit unused filters. Name, date and cursor filters are unsupported.';
function queryParameters(spec, demo = false) {
  return Object.entries(spec.inputSchema).map(([name, { description, ...schema }]) => {
    const param = { name, in: 'query', schema: { ...schema }, description };
    if (name === 'ticker' && demo) Object.assign(param.schema, { default: 'NVDA', enum: [...DEMO_EQUITY_TICKERS] });
    if (name === 'transaction_type') param.description = 'Use one SEC code for an exact match, e.g. S for sales or F for tax withholding. Other text may match multiple descriptions.';
    if (name === 'max_chars' && demo) {
      Object.assign(param.schema, { maximum: 12000, default: 6000 });
      param.description = 'Maximum Markdown length in characters for the free REST sample.';
    }
    if (name === 'url' && demo) param.schema.default = 'https://eurocompliancestudio.com';
    if (spec.inputExample[name] !== undefined) param.example = spec.inputExample[name];
    if (!demo && (name === 'ticker' || name === 'address' || (name === 'url' && spec.path.endsWith('/web-extract')))) param.required = true;
    return param;
  });
}

function x402BodySchema(spec) {
  const properties = Object.fromEntries(
    Object.entries(spec.inputSchema).map(([name, { description, ...schema }]) => [name, { ...schema, ...(description ? { description } : {}) }]),
  );
  const rules = spec.inputSchema.ticker ? { required: ['ticker'] }
    : spec.inputSchema.address ? { required: ['address'] }
    : spec.inputSchema.vat_number ? { anyOf: ['q', 'url', 'vat_number'].map((k) => ({ required: [k] })), dependentRequired: { vat_country: ['vat_number'] } }
    : spec.inputSchema.url ? { required: ['url'] }
    : { not: { required: ['slug', 'market_id'] } };
  return { type: 'object', properties, additionalProperties: false, ...rules };
}

function decisionResponses(paid, sec, token) {
  const result = sec ? 'SecResult' : token ? 'TokenResult' : 'DecisionResult';
  return {
    200: response('JSON record. Check source status and partial coverage.', result, paid ? {
      'PAYMENT-RESPONSE': encoded('Settlement receipt when paid via x402. Absent with Pro access.'),
      'Payment-Receipt': { description: 'Base64url MPP receipt when paid via Tempo MPP. Absent with x402 or Pro access.', schema: { type: 'string', contentEncoding: 'base64url' } },
    } : undefined),
    400: response('Invalid request. Correct the input before retrying.', 'DecisionError'),
    402: paid ? response('Unsigned quote or rejected authorization. Inspect the challenge before proceeding.', 'Challenge', {
      'PAYMENT-REQUIRED': encoded('x402 v2 payment challenge. Review the network, asset, amount and payee.'),
      'WWW-Authenticate': { description: 'MPP Payment challenge (Tempo Mainnet USDC.e charge intent) when MPP is enabled.', schema: text },
    }) : response('Outside the free demo. No PAYMENT-REQUIRED header. Request an unsigned quote on the indicated x402 route with the same arguments.', 'DemoLimit'),
    ...(paid ? { 502: response('Settlement outcome unknown. Reconcile before retrying.', 'SettlementUnknown') } : {}),
    503: response(paid ? 'Verification or required data unavailable. Settlement skipped.' : 'Demo data unavailable.', 'DecisionError'),
  };
}

const ENDPOINTS = [
  ['/v1/auth-check', 'get', 'checkProAuth', 'Check whether supplied X-API-Key, X-Polar-License-Key, Bearer token, or RapidAPI proxy secret has Pro entitlement', [p('strict', 'string', undefined, ['1'])]],
  ['/v1/ats-jobs', 'get', 'getAtsJobs', 'Direct ATS Jobs (Greenhouse, Lever & Ashby)', [p('companies', 'string', 'greenhouse:stripe,ashby:linear'), p('keywords'), p('remote_only', 'boolean'), p('limit', 'integer', 20)]],
  ['/v1/seo-geo-audit', 'get', 'auditSeoGeo', 'Technical SEO & llms.txt AI-Search (GEO) Auditor', [p('urls', 'string', 'https://apify.com'), p('check_aux', 'boolean', true)]],
  ['/v1/google-news', 'get', 'getGoogleNews', 'Google News articles and publishers. An omitted or empty q requests the NVIDIA example.', [p('q', 'string', 'NVIDIA'), p('when', 'string', '7d'), p('country', 'string', 'US'), p('lang', 'string', 'en'), p('limit', 'integer', 15)]],
  ['/v1/enrich-domain', 'get', 'enrichDomain', 'B2B Domain Emails, Socials & Tech Stack', [p('domains', 'string', 'apify.com')]],
  ['/v1/appstore-reviews', 'get', 'getAppStoreReviews', 'Live 2026 Apple App Store Reviews', [p('app_ids', 'string', '1232780281'), p('countries', 'string', 'us')]],
  ['/v1/podcast-leads', 'get', 'getPodcastLeads', 'Podcast Host Booking Emails & RSS Feeds', [p('keywords', 'string', 'SaaS founders'), p('limit', 'integer', 6)]],
  ['/v1/shopify-catalog', 'get', 'getShopifyCatalog', 'Shopify Store Products & Installed App Stack', [p('stores', 'string', 'colourpop.com'), p('limit', 'integer', 20)]],
  ['/v1/substack-posts', 'get', 'getSubstackPosts', 'Substack Newsletter Archives', [p('publications', 'string', 'https://www.lennysnewsletter.com'), p('limit', 'integer', 10)]],
  ['/v1/sec-form4-buys', 'get', 'getSecForm4Buys', 'SEC EDGAR Form 4 priced non-derivative purchases, including private transactions', [
    { name: 'min_usd', in: 'query', required: false, schema: purchaseMinimum, description: 'Minimum total purchase value per filing in USD. Use at most two decimal places.' },
    { name: 'filings', in: 'query', required: false, schema: filingLimit, description: 'Number of distinct Form 4 or 4/A accessions to inspect.' },
  ]],
  ['/v1/biotech-catalysts', 'get', 'getBiotechCatalysts', 'US ClinicalTrials.gov Phase-3 Biotech Catalysts', [p('condition'), p('limit', 'integer', 15)]],
  ['/v1/taiwan-monthly-revenue', 'get', 'getTaiwanMonthlyRevenue', 'Taiwan TWSE Monthly Revenue (TSMC/Foxconn/AI Supply Chain, English ISO JSON)', [{ name: 'symbols', in: 'query', schema: { type: 'string' }, example: '2330,2317,2454,2382,6669', description: 'Optional comma-separated TWSE stock symbols. When omitted, returns top-25 issuers.' }, p('industry'), p('min_yoy_pct', 'number'), p('limit', 'integer', 25)]],
  ['/v1/tariff-hts-lookup', 'get', 'lookupTariffHts', 'Dated USITC tariff schedule and UK HMRC code search. Check edition, classification and Chapter 99 references.', [p('keyword', 'string', 'laptop'), p('country', 'string', 'US', ['US', 'UK']), p('limit', 'integer', 15)]],
  ['/v1/eu-ted-tenders', 'get', 'getEuTedTenders', 'EU TED v3 Multi-Country Public Procurement Tenders (27 EU Nations)', [p('countries'), p('keyword'), p('days', 'integer', 14), p('limit', 'integer', 15)]],
  ['/v1/eu-kyb-registry', 'get', 'queryEuLatamKyb', 'Company registry or VAT lookup. Check the named source and its coverage, including any fallback to GLEIF.', [
    { name: 'country', in: 'query', schema: { type: 'string', enum: ['FR', 'PL', 'CZ', 'NO', 'BR', 'GLOBAL'] }, example: 'FR', description: 'Registry country code (defaults to FR for registry lookups; omit for VIES VAT-only lookups).' },
    { name: 'q', in: 'query', schema: { type: 'string' }, example: 'mistral', description: 'Company name, SIREN, NIP, ICO, CNPJ, or LEI (defaults to "mistral" for registry lookups when omitted without VAT parameters).' },
    p('vat_country'), p('vat_number'),
    { name: 'limit', in: 'query', schema: { type: 'integer', default: 10, minimum: 1, maximum: 20 } },
  ]],
  ['/v1/france-bodacc-events', 'get', 'getFranceBodaccEvents', 'France BODACC Official Corporate Insolvency, M&A & Deregistration Events', [p('q'), p('family'), p('department'), p('limit', 'integer', 15)]],
  ['/v1/spain-boe-gazette', 'get', 'getSpainBoeGazette', 'Spain Official State Gazette (BOE) Daily Laws, Grants & Tenders', [p('date'), p('keyword'), p('limit', 'integer', 25)]],
  ['/v1/china-modelscope-radar', 'get', 'getChinaModelScopeRadar', 'China Alibaba ModelScope Open-Weights AI Model Releases', [p('q'), p('sort', 'string', 'GmtModified'), p('limit', 'integer', 15)]],
  ['/v1/eu-ctis-trials', 'get', 'getEuCtisTrials', 'EU Clinical Trials Information System (CTIS) Public Trial Search', [p('keyword', 'string', 'oncology'), p('limit', 'integer', 15)]],
  ['/v1/global-recalls', 'get', 'getGlobalProductRecalls', 'Global GTIN/EAN Product Safety Recalls (FR RappelConso + US CPSC + EU RASFF)', [p('q'), p('gtin'), p('source', 'string', 'ALL', ['ALL', 'FR', 'US', 'EU']), p('limit', 'integer', 15)]],
  ['/v1/eu-site-compliance', 'get', 'auditEuSiteCompliance', 'EU/DACH Multi-Compliance Scanner (BFSG/EAA + DSGVO Google Fonts + Impressum + DMARC/SPF + llms.txt)', [siteParam('url', 'https://apify.com')]],
  ['/v1/compliance-validate', 'post', 'validateCompliancePayload', 'Review invoice XML structure and arithmetic or inspect EUDR geometry. Check the output before submission.', [p('mode', 'string', 'einvoice', ['einvoice', 'eudr'])], TEXT_BODY],
  ['/v1/compliance-batch', 'post', 'batchComplianceValidate', 'Pro Batch Invoice review CSV & EUDR GeoJSON Merger (Up to 25 Files, Pro API Key Required)', [], BATCH_BODY],
  ['/v1/ucp-audit', 'get', 'auditUcpCommerce', 'Google Universal Commerce Protocol (/.well-known/ucp) Validator, AI Bot Checker & Manifest Generator', [siteParam('url', 'https://eurocompliancestudio.com')]],
  ['/v1/ucp-leaderboard', 'get', 'getUcpBenchmarkLeaderboard', 'Stored UCP, A2A, llms.txt and robots.txt benchmark'],
  ['/v1/ucp-compare', 'get', 'compareDomainsUcp', 'Head-to-Head Google UCP, A2A Agent Card, /llms.txt & AI Bot Comparison of Any Two Public Domains', [siteParam('a', 'allbirds.com'), siteParam('b', 'amazon.com')]],
  ['/v1/bfsg-statement', 'get', 'generateBfsgAccessibilityStatement', 'Scan a live website and generate a localized EU EAA / German BFSG Accessibility Statement (EN/DE/FR/ES)', [p('url', 'string', 'https://eurocompliancestudio.com'), p('company', 'string', 'Your Company GmbH'), p('email', 'string', 'accessibility@example.com'), p('lang', 'string', 'de', ['en', 'de', 'fr', 'es'])]],
  ['/v1/import-duty-calc', 'get', 'calculateImportDutyLandedCost', 'Look up codes or estimate base duty. Supply base_rate_pct for a manual scenario. Excludes fees and additional tariffs.', [p('hts'), p('keyword'), { name: 'value_usd', in: 'query', required: true, schema: DUTY_NUMBERS.valueUsd }, { name: 'base_rate_pct', in: 'query', schema: DUTY_NUMBERS.baseRatePct }, { name: 'freight_usd', in: 'query', schema: DUTY_NUMBERS.freightUsd }, { name: 'qty', in: 'query', schema: DUTY_NUMBERS.qty }, p('origin', 'string', 'CN'), p('dest', 'string', 'US', ['US', 'UK'])]],
  ['/v1/woo-ucp-pack', 'get', 'generateWooCommerceUcpPack', 'Generate a catalog discovery profile for a public WooCommerce store or an example to adapt. No checkout or payment implementation.', [p('url', 'string', 'https://your-woo-store.com'), p('name', 'string', 'My Store'), p('platform', 'string', 'woocommerce', ['woocommerce', 'manual', 'custom', 'nextjs', 'magento'])]],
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
  ['/v1/x402/equity-dd', 'get', 'getX402EquityDd', 'SEC annual facts, ownership filings, 8-K events and federal award matches'],
  ['/v1/x402/insider-trades', 'get', 'getX402InsiderTrades', 'SEC ownership filings, transaction rows and cluster totals'],
  ['/v1/x402/prediction-edge', 'get', 'getX402PredictionEdge', 'Polymarket depth, slippage estimates and indicative Kalshi comparison'],
  ['/v1/x402/token-verdict', 'get', 'getX402TokenVerdict', 'Token risk and liquidity observations on supported chains'],
  ['/v1/x402/company-compliance-dd', 'get', 'getX402CompanyComplianceDd', 'Company or VAT lookup with optional website checks'],
  ['/v1/x402/web-extract', 'get', 'getX402WebExtract', 'Extract Markdown and metadata from a public website'],
  ['/v1/demo/equity-dd', 'get', 'getDemoEquityDd', 'Free SEC filing sample for five tickers', queryParameters(X402_ROUTE_MAP.get('/v1/x402/equity-dd'), true)],
  ['/v1/demo/prediction-edge', 'get', 'getDemoPredictionEdge', 'Free market depth and slippage sample', [p('query', 'string', 'bitcoin', [...DEMO_PREDICTION_QUERIES].filter(Boolean))]],
  ['/v1/demo/token-verdict', 'get', 'getDemoTokenVerdict', 'Free token risk sample for wrapped SOL, Solana USDC, Base USDC and Base WETH', [p('address', 'string', 'So11111111111111111111111111111111111111112', [...DEMO_TOKEN_ADDRESSES]), p('chain', 'string', undefined, ['solana', 'base'])]],
  ['/v1/demo/company-compliance-dd', 'get', 'getDemoCompanyComplianceDd', 'Free company lookup sample', [p('q', 'string', 'mistral', [...DEMO_COMPLIANCE_QUERIES]), p('country', 'string', 'FR', X402_ROUTE_MAP.get('/v1/x402/company-compliance-dd').inputSchema.country.enum), p('url', 'string', undefined, ['https://eurocompliancestudio.com', 'https://example.com', 'https://mistral.ai'])]],
  ['/v1/demo/web-extract', 'get', 'getDemoWebExtract', 'Free extraction sample for eurocompliancestudio.com and example.com', queryParameters(X402_ROUTE_MAP.get('/v1/x402/web-extract'), true)],
];

export function generateOpenApiTemplate() {
  const o = ORIGIN_SENTINEL;
  const paths = {};
  for (const [path, method, operationId, summary, parameters, requestBody] of ENDPOINTS) {
    const op = { operationId, summary, responses: { ...STD_RES } };
    if (path === '/v1/compliance-batch') op.security = [{ ApiKeyAuth: [] }];
    else if (!path.startsWith('/v1/x402/') || path === '/v1/x402/catalog') op.security = [];
    if (parameters?.length) op.parameters = parameters;
    if (documents.has(path)) {
      op.requestBody = { required: true, content: { 'application/json': { schema: documents.get(path) } } };
    } else if (requestBody) op.requestBody = requestBody;
    if (method === 'get' && !path.startsWith('/v1/x402/')) op.responses[503] = { description: 'Required source unavailable. Retry later.' };
    if (path === '/v1/woo-ucp-pack') {
      op.description = 'WooCommerce returns two profiles. Preview plugin_manifest for the filtered index at /ultrathink/v1/products or review the existing public Store API before using ucp_manifest. Choose one. Other platforms return a manual example only.';
      op.responses[200] = response('Catalog discovery templates.', 'CatalogTemplate');
    }
    if (path === '/v1/ucp-audit') {
      op.description = 'Live structure and discovery checks. Supply url once as a nonempty string. Omitting url requests the EuroCompliance Studio example and sets example_url. Inspect partial and unavailable. An incomplete audit has a null score. A missing file and an unavailable source are separate states. A generated profile is a template.';
      op.responses[200] = response('Live UCP signals and availability.', 'LiveUcpReport');
    }
    if (path === '/v1/ucp-compare') {
      op.description = 'Supply a and b once each as nonempty strings. Omitting both requests an Allbirds and Amazon comparison labeled example_domains. No winner or margin is assigned when either side is incomplete.';
      op.responses[200] = response('Two site reports with a conditional winner and margin.', 'UcpComparison');
    }
    if (path === '/v1/eu-site-compliance') {
      op.description = 'Supply url once as a nonempty string. Omitting url requests the Apify example and sets example_url. Check partial and unavailable before using a score. Missing observations are null. Scores covering only completed checks are provisional.';
      op.responses[200] = response('EU site discovery and coverage.', 'SiteChecks');
    }
    if (path === '/v1/ucp-leaderboard') {
      op.description = 'Read data[0].measured_at_utc for the snapshot time and data[0].rows for all 100 brands. Check coverage before interpreting detection percentages. Missing checks are unknown. Only complete rows contribute to avg_score.';
      op.responses[200] = response('One dated snapshot with check coverage and nullable measurements.', 'UcpBenchmark');
    }
    if (path === '/v1/import-duty-calc') {
      op.description = 'Specify one code or keyword. Origin defaults to CN. US estimates cover Column 1 general rates only and are withheld for Column 2 origins. For the UK, supply a verified percentage to model a manual scenario. No preferential rates, additional duties, fees or trade permissions are determined.';
      op.responses[200] = response('Base estimate, unverified user scenario or withheld result. Check estimate_status and warnings.', 'BaseDuty');
    }
    if (path === '/v1/google-news' || path === '/v1/substack-posts') {
      op.description = (path.endsWith('substack-posts') ? 'Supply one to three public publications. ' : 'Supply one to five search terms. ') +
        'Check partial and source_issues for missing inputs. source_index counts from zero. Respect provider limits.';
      op.responses[200] = response('Completed or partially covered feed.', 'FeedResult');
      op.responses[503] = response('Source unavailable. Follow the guidance for each affected input.', 'FeedError', {
        'Retry-After': { description: 'Wait at least this many seconds when supplied.', schema: integer },
      });
    }
    if (path === '/v1/google-news') {
      op.description += ' Use q in REST. Separate searches with commas or repeat q. Supply other fields once. Up to 50 articles can be returned.';
      op.parameters = parameters.map(pm => pm.name === 'limit' ? { ...pm, schema: { ...pm.schema, minimum: 1, maximum: 50 } } : pm);
    }
    if (path === '/v1/eu-kyb-registry') {
      op.description = 'Use q for a company search (registry default FR). For VIES, supply an issuer-prefixed VAT number or both vat_country and vat_number. Validation alone cannot establish a company identity. Supply each field once.';
    }
    if (path === '/v1/sec-form4-buys') {
      op.description = 'Scan up to 100 recent SEC Atom entries for distinct Form 4 and 4/A accessions. Each row sums priced non-derivative Code P purchases in one filing. Purchases can be private and amendments can repeat trades. Check scan.complete before interpreting a short or empty sample. If mixed_security_classes is true, read shares and prices from securities.';
      op.responses[200] = response('Purchase totals and scan coverage. A partial scan can return no matches.', 'Form4Purchases');
      op.responses[400] = response('Invalid query. Check filings and min_usd.', 'Form4Error');
      op.responses[503] = response('SEC filing source unavailable. Retry later.', 'Form4Error');
    }
    const paid = X402_ROUTE_MAP.get(path);
    if (paid || path.startsWith('/v1/demo/')) {
      const sec = Boolean(paid?.inputSchema.ticker) || path === '/v1/demo/equity-dd';
      const token = path.endsWith('/token-verdict');
      op.responses = decisionResponses(paid, sec, token);
      if (sec) op.description = secScope;
      if (path === '/v1/demo/token-verdict') op.description = 'Leave both arguments out for wrapped SOL. When specifying a chain, also supply its matching address.';
      if (paid) {
        op.summary = summary + ' · ' + paid.priceUsd.toFixed(3) + ' USDC';
        op.parameters = queryParameters(paid);
        op.security = [{ ApiKeyAuth: [] }, { PolarLicenseAuth: [] }, { PaymentSignature: [] }, { PaymentAuth: [] }, {}];
        op['x-payment-info'] = {
          price: {
            mode: 'fixed',
            currency: 'USD',
            amount: paid.priceUsd.toFixed(3),
          },
          protocols: [
            { mpp: { method: 'tempo', intent: 'charge', currency: 'USD' } },
            { x402: {} },
          ],
          offers: [{
            method: 'tempo',
            intent: 'charge',
            amount: String(paid.amountAtomic),
            currency: TEMPO_USDC_ASSET,
            description: summary,
          }],
        };
        op.description = 'Send an unsigned GET, HEAD, or POST (JSON body) without credentials for a quote. For execution, use a Pro/Polar key, an authorized x402 v2 client on Base or Solana, or an MPP Tempo USDC.e client. Preserve the original URL and query. Catalog examples are illustrative. Reconcile any signed timeout before retrying.' + (sec ? ' ' + secScope : '');
        if (path.endsWith('/company-compliance-dd')) op.description += ' Supply q, url or vat_number. FR is the registry default only. For VIES, use an issuer-prefixed VAT number or both vat_country and vat_number.';
        if (path.endsWith('/prediction-edge')) op.description += ' Use only one of slug and market_id.';
      }
      if (token) op.description += ' Check source_status for each provider. Incomplete contract, fee or required chain evidence prevents a CLEAR label. Token coverage failures do not settle.';
      if (sec) op.externalDocs = { url: SEC_TRIAL_URL, description: 'Try SEC research, download a source-linked CSV and preview unsigned quotes' };
    }
    if (path === '/v1/compliance-batch') op.responses[402] = { description: 'Pro subscription required.' };
    if (paid) {
      const { parameters: _omitParams, ...postBase } = op;
      const postOp = {
        ...postBase,
        operationId: operationId.replace(/^get/, 'post'),
        requestBody: {
          required: false,
          description: 'JSON object of route arguments (send {} or omit for an unsigned HTTP 402 quote).',
          content: { 'application/json': { schema: x402BodySchema(paid) } },
        },
      };
      paths[path] = { [method]: op, post: postOp };
    } else {
      paths[path] = { [method]: op };
    }
  }
  return {
    openapi: '3.1.0',
    'x-service-info': {
      categories: ['data', 'search', 'blockchain', 'web'],
      docs: {
        homepage: 'https://eurocompliancestudio.com',
        apiReference: `${o}/openapi.json`,
        llms: `${o}/llms.txt`,
      },
    },
    info: {
      title: 'Ultrathink Labs Global Edge Data, Google UCP, EU Compliance & x402 v2 Agent Decision API',
      version: release.version,
      contact: {
        name: 'Ultrathink Labs',
        email: 'ijgc1020pr@gmail.com',
        url: 'https://eurocompliancestudio.com',
      },
      description: '50 REST endpoints with five free demos and six x402 v2 routes. Explore SEC filings, market data, public registries and document checks. The MCP server offers 41 tools.',
    },
    servers: [{ url: o }],
    components: {
      schemas,
      securitySchemes: {
        PaymentSignature: { type: 'apiKey', in: 'header', name: 'PAYMENT-SIGNATURE', description: 'Base64 x402 v2 authorization for a reviewed quote. Omit when requesting a quote.' },
        PaymentAuth: { type: 'http', scheme: 'payment', description: 'MPP Payment credential (Authorization: Payment <base64url>) for Tempo Mainnet USDC.e.' },
        ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
        PolarLicenseAuth: { type: 'apiKey', in: 'header', name: 'X-Polar-License-Key', description: 'Self-serve Direct Pro Polar license key.' },
        BearerAuth: { type: 'http', scheme: 'bearer' },
      },
    },
    paths,
  };
}
