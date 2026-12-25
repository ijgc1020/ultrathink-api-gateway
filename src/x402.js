import release from '../server.json' with { type:'json' };
import { TokenSourceUnavailable } from './engines_agent_desk.js';
import { decisionInput, decisionKey } from './decision_input.js';
import { hasRepeatedJsonKeys } from './site_inputs.js';
/**
 * Dual-chain x402 v2 Protocol Middleware, Bazaar Schema Registry & Fail-Closed Facilitator Client.
 * Supports Base Mainnet USDC (eip155:8453) and Solana Mainnet USDC (solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp).
 * Zero private keys ever live in this Worker — only public payTo receive addresses.
 */

import { isCacheablePayload, runEdgeCached } from './edge_cache.js';
import { BASE_HEADERS, encodeUtf8, jsonResponse, logGatewayError, readBoundedText, resolveProEntitlement, sha256Hex } from './utils.js';
export { sha256Hex };
import { completeRecord } from './engines_global.js';
import { buildMppChallengeHeader, extractMppCredentialHeader, releaseMppInFlight, settleMppCredential, verifyMppCredentialPreFlight } from './mpp.js';

export const X402_VERSION = 2;
export const BASE_NETWORK = 'eip155:8453';
export const BASE_USDC_ASSET = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
export const SOLANA_NETWORK = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
export const SOLANA_USDC_ASSET = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

// Public Account #2 receive addresses (Phantom-compatible BIP-44/SLIP-10 index 1). Overridable via Worker env.
export const DEFAULT_PAY_TO_BASE = '0xd2eDe8238fBC6aCe4c64627F9369d971935aD26C';
export const DEFAULT_PAY_TO_SOLANA = 'FroU1zanPo3JUNxtqwaNLcjAzpQPAzws9ankrAQAGsK6';

export const FACILITATORS = [
  {
    name: 'payai',
    baseUrl: 'https://facilitator.payai.network',
    solanaFeePayer: 'CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww',
  },
  {
    name: 'dexter',
    baseUrl: 'https://x402.dexter.cash',
    solanaFeePayer: 'DeXterR2kQm8AvRHnNPatWkE46TfAcMeBDjb6FySoAb8',
  },
];

const MAX_PAYMENT_HEADER_BYTES = 32_768;
const FACILITATOR_VERIFY_TIMEOUT_MS = 5_000;
const FACILITATOR_TIMEOUT_MS = 12_000;
const MAX_TIMEOUT_SECONDS = 300;
const PAYMENT_HEADERS_ALLOW = 'Link, Mcp-Session-Id, X-Markdown-Tokens, ETag, PAYMENT-REQUIRED, X-PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, WWW-Authenticate, Payment-Receipt, Server-Timing, X-Ultrathink-Cache, X-Ultrathink-Version, X-Feedback-Code';

const RECEIPT_SCHEMA_PROPS = {
  receipt_sha256: { type: 'string' },
  schema_version: { type: 'string' },
  fields_guaranteed: { type: 'boolean' },
  timestamp_utc: { type: 'string' },
};

// Synthetic flat-book fixture. Keep both sides and all five size bands in the catalog.
function sampleBook(token_id, best_bid, best_ask, total_bid_depth_usd, total_ask_depth_usd) {
  const midpoint = (best_bid+best_ask)/2;
  const curve = price => [100,500,1000,5000,10000].map(size_usd=>({
    size_usd, vwap:price, slippage_bps:Math.round(Math.abs(price-midpoint)*10000/midpoint),
    fillable_pct:100, contracts:Number((size_usd/price).toFixed(6)), full_fill:true,
  }));
  return {token_id,best_bid,best_ask,midpoint,spread_cents:1,spread_bps:Math.round(100/midpoint),
    base_fee_bps:0,dynamic_taker_fee_bps:0,total_bid_depth_usd,total_ask_depth_usd,
    buy_slippage:curve(best_ask),sell_slippage:curve(best_bid)};
}

// Illustrative catalog examples. Use one actual filing per issuer to keep
// the per-filing totals, transaction fields and EDGAR links reproducible.
function filingExample(row) {
  const sold=row.transaction_code==='S';
  const sales=sold ? row.transaction_value_usd : 0;
  return {
    example_notice:'Illustration only. The linked filing is historical. The score and receipt are placeholders.',
    cluster_summary:{
      filing_limit:1, filings_parsed:1, filings_unavailable:0, filings_with_amendments:0,
      transactions_parsed:1, transactions_returned:1,
      totals_scope:'All parsed filings before transaction filtering.',
      scope:'Non-derivative P/S codes include open market and private transactions.',
      open_market_buy_count:0, open_market_sell_count:Number(sold),
      open_market_buy_usd:0, open_market_sell_usd:sales, net_insider_usd:sales ? -sales : 0,
      insider_buy_sell_ratio:sold ? 0 : null, unique_buyers:0, unique_sellers:Number(sold),
      cluster_buy_signal:false, noise_transactions_filtered:Number(!sold), derivative_transactions_count:0,
    },
    insider_trades:[row],
  };
}

export const X402_ENDPOINTS = [
  {
    path: '/v1/x402/equity-dd',
    method: 'GET',
    id: 'x402EquityDd',
    priceUsd: 0.02,
    amountAtomic: '20000',
    title: 'SEC Equity Due-Diligence & Insider Cluster Bundle',
    description: 'Review SEC filings, insider transactions, annual company facts and federal awards. Check the reporting dates and source flags.',
    tags: ['finance', 'sec', 'edgar', 'insider-trades', 'due-diligence', 'stocks'],
    inputExample: { ticker: 'NVDA', limit: 1 },
    inputSchema: {
      ticker: { type: 'string', description: 'US ticker symbol (e.g. NVDA, AAPL, AAPL-USD) or 10-digit SEC CIK.' },
      limit: { type: 'integer', minimum: 1, maximum: 8, default: 5, description: 'Maximum recent SEC ownership filings (1-8). One filing can contain multiple transactions.' },
      transaction_type: { type: 'string', description: 'Optional filter: open_market_buy, open_market_sale, option_exercise, award, gift.' },
      form_type: { type: 'string', enum: ['4', '4/A', '5', '5/A'], description: 'Optional SEC form type filter.' },
    },
    outputExample: {
      provider: 'ultrathink-labs',
      engine: 'x402-equity-dd',
      verdict: 'WATCH',
      signal_score: 68,
      company: { ticker: 'NVDA', cik: '0001045810', name: 'NVIDIA CORP', sic: '3674', sic_description: 'Semiconductors & Related Devices', exchanges: ['Nasdaq'] },
      fundamentals:{
        status:"ok", period_end:"2026-01-25",
        revenue_latest_usd:215938000000, operating_margin_pct:60.38,
        cash_period_end:"2026-01-25", debt_period_end:"2026-01-25", shares_period_end:"2026-01-25",
      },
      ...filingExample({
        ticker:"NVDA", name:"GAWEL SCOTT",
        title:"Principal Accounting Officer", reporting_owner_names:["GAWEL SCOTT"],
        form_type:"4", filing_row:1,
        security_title:"Common Stock", table:"non_derivative",
        transaction_type:"Tax withholding share surrender", transaction_code:"F",
        acquired_disposed:"D", transaction_shares:2933,
        transaction_price_per_share:129.86, transaction_value_usd:380879.38,
        shares_owned_after:128018, transaction_date:"2026-12-09",
        filing_date:"2026-12-11", filing_url:"https://www.sec.gov/Archives/edgar/data/1045810/000124382126000011/0001243821-26-000011-index.htm",
      }),
      recent_8k_events: [],
      item_402_restatement_risk: false,
      activist_13d_13g: [],
      federal_contracts_12m: { status: 'ok', count: 0, total_usd: 0, top5_awards_usd: 0, top_awards: [], match_basis: 'recipient_name_search', recipient_identity_verified: false },
      bull_flags: [],
      risk_flags: [],
      sources_checked: ['sec_edgar_submissions', 'sec_edgar_form4_xml', 'sec_xbrl_companyfacts', 'usaspending_awards'],
      receipt_sha256: '0000000000000000000000000000000000000000000000000000000000000000',
      schema_version: '1.0.0',
      fields_guaranteed: true,
      timestamp_utc: '2026-12-13T00:00:00.000Z',
    },
    requiredOutputKeys: ['provider', 'engine', 'verdict', 'signal_score', 'company', 'fundamentals', 'cluster_summary', 'insider_trades', 'recent_8k_events', 'item_402_restatement_risk', 'activist_13d_13g', 'federal_contracts_12m', 'bull_flags', 'risk_flags', 'sources_checked', ...Object.keys(RECEIPT_SCHEMA_PROPS)],
  },
  {
    path: '/v1/x402/insider-trades',
    method: 'GET',
    id: 'x402InsiderTradesDropIn',
    priceUsd: 0.02,
    amountAtomic: '20000',
    title: 'SEC Insider Trades by Filing + Cluster & 8-K Risk Signal',
    description: 'Inspect up to 10 recent SEC ownership filings with transaction and cluster details. The limit counts filings. No date, name or cursor filters.',
    tags: ['insider-trades', 'insider-trading', 'sec', 'stock', 'form-4'],
    inputExample: { ticker: 'AAPL', limit: 1 },
    inputSchema: {
      ticker: { type: 'string', description: 'US ticker symbol (e.g. AAPL, NVDA, AAPL-USD) or CIK.' },
      limit: { type: 'integer', minimum: 1, maximum: 10, default: 5, description: 'Maximum recent SEC ownership filings (1-10). One filing can contain multiple transactions.' },
      transaction_type: { type: 'string', description: 'Optional transaction type filter.' },
      form_type: { type: 'string', enum: ['4', '4/A', '5', '5/A'], description: 'Optional SEC form filter.' },
    },
    outputExample: {
      provider: 'ultrathink-labs',
      engine: 'x402-insider-trades',
      verdict: 'WATCH',
      signal_score: 55,
      company: { ticker: 'AAPL', cik: '0000320193', name: 'Apple Inc.', sic: '3571', sic_description: 'Electronic Computers', exchanges: ['Nasdaq'] },
      fundamentals:{
        status:"ok", period_end:"2026-09-26",
        revenue_latest_usd:478834000000, operating_margin_pct:33.01,
        cash_period_end:"2026-09-26", debt_period_end:"2026-09-26", shares_period_end:"2026-09-26",
      },
      ...filingExample({
        ticker:"AAPL", name:"Newstead Jennifer",
        title:"SVP, GC and Government Affairs", reporting_owner_names:["Newstead Jennifer"],
        form_type:"4", filing_row:1,
        security_title:"Common Stock", table:"non_derivative",
        transaction_type:"Open market or private sale", transaction_code:"S",
        acquired_disposed:"D", transaction_shares:2398,
        transaction_price_per_share:350.37, transaction_value_usd:840187.26,
        shares_owned_after:18006, transaction_date:"2026-12-08",
        filing_date:"2026-12-10", filing_url:"https://www.sec.gov/Archives/edgar/data/320193/000114036126047716/0001140361-26-047716-index.htm",
      }),
      recent_8k_events: [],
      item_402_restatement_risk: false,
      activist_13d_13g: [],
      federal_contracts_12m: { status: 'ok', count: 0, total_usd: 0, top5_awards_usd: 0, top_awards: [], match_basis: 'recipient_name_search', recipient_identity_verified: false },
      bull_flags: [],
      risk_flags: [],
      sources_checked: ['sec_edgar_submissions', 'sec_edgar_form4_xml', 'sec_xbrl_companyfacts', 'usaspending_awards'],
      receipt_sha256: '0000000000000000000000000000000000000000000000000000000000000000',
      schema_version: '1.0.0',
      fields_guaranteed: true,
      timestamp_utc: '2026-12-13T00:00:00.000Z',
    },
    requiredOutputKeys: ['provider', 'engine', 'verdict', 'signal_score', 'company', 'fundamentals', 'cluster_summary', 'insider_trades', 'recent_8k_events', 'item_402_restatement_risk', 'activist_13d_13g', 'federal_contracts_12m', 'bull_flags', 'risk_flags', 'sources_checked', ...Object.keys(RECEIPT_SCHEMA_PROPS)],
  },
  {
    path: '/v1/x402/prediction-edge',
    method: 'GET',
    id: 'x402PredictionEdge',
    priceUsd: 0.015,
    amountAtomic: '15000',
    title: 'Polymarket CLOB Slippage, Dynamic Fee & Kalshi Cross-Venue Edge',
    description: 'Estimate slippage and fees using order book depth. Cross-venue comparisons are indicative and resolution rules require separate verification.',
    tags: ['polymarket', 'kalshi', 'prediction-markets', 'orderbook', 'trading'],
    inputExample: { query: 'bitcoin' },
    inputSchema: {
      query: { type: 'string', description: 'Keyword to find the highest-volume active Polymarket market (e.g. bitcoin, fed, trump).' },
      slug: { type: 'string', description: 'Exact Polymarket market slug (overrides query).' },
      market_id: { type: 'string', description: 'Exact Polymarket Gamma market ID (overrides query).' },
    },
    outputExample: {
      provider: 'ultrathink-labs',
      engine: 'x402-prediction-edge',
      verdict: 'INDICATIVE',
      market: { id: '559651', slug: 'example-market', question: 'Example market?', end_date: '2027-01-01T00:00:00Z', days_to_resolution: 18.5, liquidity_usd: 500000, volume_24h_usd: 250000, outcomes: ['Yes', 'No'], gamma_prices: [0.52, 0.48], url: 'https://polymarket.com/event/example-market' },
      orderbooks: {
        yes: sampleBook('123',0.51,0.52,50000,45000),
        no: sampleBook('456',0.48,0.49,42000,48000),
      },
      kalshi_cross_venue: { status: 'ok', resolution_rules_verified:false, fee_schedule_verified:false,
        comparison_status:'NO_COMPARABLE_MARKET', matched:false, ticker:null, title:null, yes_ask:null, yes_bid:null,
        indicative_net_edge_bps:null, executable_net_edge_bps:null, executable_arbitrage_detected:false, comparisons:[] },
      risk_flags: [],
      sources_checked: ['polymarket_gamma', 'polymarket_clob_book', 'kalshi_events_v2'],
      receipt_sha256: '0000000000000000000000000000000000000000000000000000000000000000',
      schema_version: '1.0.0',
      fields_guaranteed: true,
      timestamp_utc: '2026-12-13T00:00:00.000Z',
    },
    requiredOutputKeys: ['provider', 'engine', 'verdict', 'market', 'orderbooks', 'kalshi_cross_venue', 'risk_flags', 'sources_checked', ...Object.keys(RECEIPT_SCHEMA_PROPS)],
  },
  {
    path: '/v1/x402/token-verdict',
    method: 'GET',
    id: 'x402TokenVerdict',
    priceUsd: 0.02,
    amountAtomic: '20000',
    title: 'Dual-Chain (Solana + Base/EVM) Pre-Trade Token Safety & Liquidity Verdict',
    description: 'Inspect available GoPlus, DexScreener and RugCheck signals. A score cannot establish token safety.',
    tags: ['crypto', 'solana', 'base', 'token-security', 'rugcheck', 'defi'],
    inputExample: { chain: 'solana', address: 'So11111111111111111111111111111111111111112' },
    inputSchema: {
      address: { type: 'string', description: 'Token contract address (Solana base58 mint or EVM 0x40-hex address).' },
      chain: { type: 'string', enum: ['solana', 'base', 'ethereum', 'arbitrum', 'polygon', 'bsc'], description: 'Target chain (auto-detected from address format if omitted).' },
    },
    outputExample: {
      provider: 'ultrathink-labs',
      engine: 'x402-token-verdict',
      verdict: 'CLEAR',
      partial: false,
      source_status: {
        goplus: { status: 'ok', reason: null, upstream_status: 200 },
        rugcheck: { status: 'ok', reason: null, upstream_status: 200 },
        dexscreener: { status: 'ok', reason: null, upstream_status: 200 },
      },
      safety_score: 96,
      risk_breakdown: { contract_score: 100, liquidity_score: 100, holder_score: 90, tax_score: 100 },
      chain: 'solana',
      address: 'So11111111111111111111111111111111111111112',
      token: { name: 'Wrapped SOL', symbol: 'SOL', price_usd: 150.0, fdv_usd: 85000000000, holder_count: 1000000 },
      security: { is_honeypot: false, buy_tax_pct: 0, sell_tax_pct: 0, mint_authority_active: false, freeze_authority_active: false, is_proxy: false, hidden_owner: false, top10_holder_pct: 12.5, rugcheck_score: 1, lp_locked_pct: 0 },
      liquidity: { total_liquidity_usd: 50000000, volume_24h_usd: 250000000, pair_count: 25, primary_dex: 'orca', oldest_pair_age_hours: 8760, txns_24h_buys: 50000, txns_24h_sells: 48000 },
      hard_vetoes: [],
      warnings: [],
      positive_signals: ['DEEP_LIQUIDITY', 'NO_ACTIVE_MINT_OR_FREEZE_AUTHORITY'],
      sources_checked: ['goplus_security', 'dexscreener', 'rugcheck'],
      receipt_sha256: '0000000000000000000000000000000000000000000000000000000000000000',
      schema_version: '1.0.0',
      fields_guaranteed: true,
      timestamp_utc: '2026-12-13T00:00:00.000Z',
    },
    requiredOutputKeys: ['provider', 'engine', 'verdict', 'partial', 'source_status', 'safety_score', 'risk_breakdown', 'chain', 'address', 'token', 'security', 'liquidity', 'hard_vetoes', 'warnings', 'positive_signals', 'sources_checked', ...Object.keys(RECEIPT_SCHEMA_PROPS)],
  },
  {
    path: '/v1/x402/company-compliance-dd',
    method: 'GET',
    id: 'x402CompanyComplianceDd',
    priceUsd: 0.05,
    amountAtomic: '50000',
    title: 'Pan-EU / LATAM / Global KYB + Site Regulatory & UCP Compliance Dossier',
    description: 'Review public company records, VAT status, matched French BODACC notices and optional website checks. Ambiguous matches require review.',
    tags: ['kyb', 'compliance', 'eu', 'gdpr', 'bfsg', 'ucp', 'due-diligence'],
    inputExample: { q: 'mistral', country: 'FR', url: 'https://mistral.ai' },
    inputSchema: {
      q: { type: 'string', description: 'Company name, SIREN or LEI. For PL supply a 10-digit NIP, CZ an 8-digit ICO, BR a 14-digit CNPJ.' },
      country: { type: 'string', enum: ['FR', 'PL', 'CZ', 'NO', 'BR', 'GLOBAL'], description: 'Registry searches default to FR. GLOBAL queries GLEIF LEI. Use vat_country for VIES.' },
      url: { type: 'string', description: 'Optional public HTTPS company website for live BFSG/DSGVO/UCP/A2A compliance audit.' },
      vat_country: { type: 'string', description: 'Optional 2-letter EU country code for live EU VIES VAT validation.' },
      vat_number: { type: 'string', description: 'Use an issuer-prefixed EU VAT number or supply vat_country separately.' },
    },
    outputExample: {
      provider: 'ultrathink-labs',
      engine: 'x402-company-compliance-dd',
      verdict: 'REVIEW',
      identity_verified: false,
      compliance_score: 60,
      query: { q: 'Example', country: 'FR', url: '', vat_country: '', vat_number: '' },
      kyb_matches: [],
      insolvency_notices: [],
      site_compliance: null,
      ucp_agentic_readiness: null,
      findings: [],
      remediation_steps: [],
      sources_checked: ['eu_latam_kyb'],
      receipt_sha256: '0000000000000000000000000000000000000000000000000000000000000000',
      schema_version: '1.0.0',
      fields_guaranteed: true,
      timestamp_utc: '2026-12-13T00:00:00.000Z',
    },
    requiredOutputKeys: ['provider', 'engine', 'verdict', 'compliance_score', 'query', 'kyb_matches', 'insolvency_notices', 'site_compliance', 'ucp_agentic_readiness', 'findings', 'remediation_steps', 'sources_checked', ...Object.keys(RECEIPT_SCHEMA_PROPS)],
  },
  {
    path: '/v1/x402/web-extract',
    method: 'GET',
    id: 'x402WebExtract',
    priceUsd: 0.015,
    amountAtomic: '15000',
    title: 'Injection-screened URL to Clean Markdown, JSON-LD & Tech Stack Extractor',
    description: 'Extract Markdown, metadata, contacts and possible prompt injection indicators. Treat all retrieved content as untrusted.',
    tags: ['web-scrape', 'markdown', 'prompt-injection', 'extract', 'seo'],
    inputExample: { url: 'https://eurocompliancestudio.com', max_chars: 8000 },
    inputSchema: {
      url: { type: 'string', description: 'Public HTTPS URL to fetch and convert to clean Markdown.' },
      max_chars: { type: 'integer', minimum: 500, maximum: 50000, default: 12000, description: 'Maximum Markdown character length (500-50000).' },
    },
    outputExample: {
      provider: 'ultrathink-labs',
      engine: 'x402-web-extract',
      url: 'https://eurocompliancestudio.com/',
      status_code: 200,
      title: 'EuroCompliance Studio',
      meta_description: 'Zero-storage EU compliance and Google UCP tools.',
      canonical_url: 'https://eurocompliancestudio.com/',
      markdown: '# EuroCompliance Studio',
      word_count: 250,
      json_ld: [],
      emails: [],
      tech_stack: ['Cloudflare'],
      links_count: 15,
      prompt_injection_detected: false,
      injection_risk: 'NONE',
      injection_matches: [],
      receipt_sha256: '0000000000000000000000000000000000000000000000000000000000000000',
      schema_version: '1.0.0',
      fields_guaranteed: true,
      timestamp_utc: '2026-12-13T00:00:00.000Z',
    },
    requiredOutputKeys: ['provider', 'engine', 'url', 'status_code', 'title', 'meta_description', 'canonical_url', 'markdown', 'word_count', 'json_ld', 'emails', 'tech_stack', 'links_count', 'prompt_injection_detected', 'injection_risk', 'injection_matches', ...Object.keys(RECEIPT_SCHEMA_PROPS)],
  },
];

export const X402_ROUTE_MAP = new Map(X402_ENDPOINTS.map((e) => [e.path, e]));

export function getPayToConfig(env) {
  return {
    base: String(env?.X402_PAY_TO_BASE || DEFAULT_PAY_TO_BASE).trim(),
    solana: String(env?.X402_PAY_TO_SOLANA || DEFAULT_PAY_TO_SOLANA).trim(),
  };
}

export function getFacilitatorList(env) {
  const override = String(env?.X402_FACILITATOR_URL || '').trim();
  if (!override) return FACILITATORS;
  return [
    { name: 'custom', baseUrl: override.replace(/\/+$/, ''), solanaFeePayer: String(env?.X402_SOLANA_FEE_PAYER || FACILITATORS[0].solanaFeePayer).trim() },
    ...FACILITATORS,
  ];
}

const B64_CHUNK = 8192;
export function toBase64Utf8(str) {
  const bytes = encodeUtf8(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += B64_CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + B64_CHUNK));
  }
  return btoa(bin);
}

const FATAL_UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });

export function fromBase64Utf8(b64) {
  const trimmed = String(b64 || '').trim();
  if (!trimmed || trimmed.length > MAX_PAYMENT_HEADER_BYTES || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(trimmed)) return null;
  const clean = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  if (clean.replace(/=+$/, '').length % 4 === 1) return null;
  const padded = clean.length % 4 ? clean + '='.repeat(4 - (clean.length % 4)) : clean;
  try {
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return FATAL_UTF8_DECODER.decode(bytes);
  } catch {
    return null;
  }
}

export async function stampReceipt(payload) {
  const timestamp_utc = new Date().toISOString();
  const base = { ...payload, schema_version: '1.0.0', fields_guaranteed: true, timestamp_utc };
  delete base.receipt_sha256;
  const receipt_sha256 = await sha256Hex(JSON.stringify(base));
  return { ...base, receipt_sha256 };
}

export function buildAccepts(spec, env) {
  const payTo = getPayToConfig(env);
  const primarySolFeePayer = getFacilitatorList(env)[0].solanaFeePayer;
  const accepts = [];
  if (payTo.base) {
    accepts.push({
      scheme: 'exact',
      network: BASE_NETWORK,
      asset: BASE_USDC_ASSET,
      amount: spec.amountAtomic,
      payTo: payTo.base,
      maxTimeoutSeconds: MAX_TIMEOUT_SECONDS,
      extra: { name: 'USD Coin', version: '2' },
    });
  }
  if (payTo.solana) {
    accepts.push({
      scheme: 'exact',
      network: SOLANA_NETWORK,
      asset: SOLANA_USDC_ASSET,
      amount: spec.amountAtomic,
      payTo: payTo.solana,
      maxTimeoutSeconds: MAX_TIMEOUT_SECONDS,
      extra: { feePayer: primarySolFeePayer },
    });
  }
  return accepts;
}

function canonicalQuerySchema(fields) {
  const rules = fields.ticker ? {required:['ticker']}
    : fields.address ? {required:['address']}
    : fields.vat_number ? {anyOf:['q','url','vat_number'].map(key=>({required:[key]})),dependentRequired:{vat_country:['vat_number']}}
    : fields.url ? {required:['url']} : {not:{required:['slug','market_id']}};
  return {type:'object',properties:fields,additionalProperties:false,...rules};
}

export function buildPaymentRequiredObject(spec, origin, env, errorMessage = 'Payment Required') {
  const resourceUrl = `${origin.replace(/\/+$/, '')}${spec.path}`;
  const accepts = buildAccepts(spec, env);
  return {
    x402Version: X402_VERSION,
    error: errorMessage,
    resource: {
      url: resourceUrl,
      description: spec.description,
      mimeType: 'application/json',
      serviceName: 'Ultrathink Agent Decision Desk',
      tags: spec.tags,
      iconUrl: `${origin.replace(/\/+$/, '')}/favicon.svg`,
    },
    accepts,
    extensions: {
      bazaar: {
        info: {
          input: { type: 'http', method: spec.method, queryParams: spec.inputExample, discoverable: true },
          output: { type: 'json', example: spec.outputExample },
        },
        schema: {
          $schema: 'https://json-schema.org/draft/2020-12/schema',
          type: 'object',
          properties: {
            input: {
              type: 'object',
              properties: {
                type: { type: 'string', const: 'http' },
                method: { type: 'string', enum: [spec.method] },
                queryParams: canonicalQuerySchema(spec.inputSchema),
              },
              required: spec.inputSchema.market_id ? ['type','method'] : ['type','method','queryParams'],
            },
            output: {
              type: 'object',
              properties: {
                type: { type: 'string', const: 'json' },
                example: { type: 'object', required: spec.requiredOutputKeys },
              },
              required: ['type'],
            },
          },
          required: ['input'],
        },
      },
    },
  };
}

// One rendered unsigned challenge per route and isolate. Never retain a
// request, selector, signature, facilitator rejection, or response stream.
const publicChallenges = new WeakMap();
export function paymentRequiredResponse(spec, origin, env, errorMessage = 'Payment Required', extra = {}, extraHeaders = null) {
  const isDefaultMsg = arguments.length <= 3 || (errorMessage === 'Payment Required' && !Object.keys(extra).length);
  const standard = isDefaultMsg && X402_ROUTE_MAP.get(spec.path) === spec;
  const key = standard && JSON.stringify([origin,spec.amountAtomic,env?.X402_PAY_TO_BASE,env?.X402_PAY_TO_SOLANA,
    env?.X402_FACILITATOR_URL?.trim() ? getFacilitatorList(env)[0].solanaFeePayer : FACILITATORS[0].solanaFeePayer]);
  const hit = standard && publicChallenges.get(spec);
  if (hit && hit.key===key) return jsonResponse(hit.body,402,extraHeaders ? { ...hit.headers, ...extraHeaders } : hit.headers);
  // The same challenge travels in two headers. Keep space for proxy headers
  // under the 16 KiB client limit, including on facilitator rejections.
  const message = encodeUtf8(JSON.stringify(errorMessage)).length > 200 ? 'Payment Required' : errorMessage;
  const challenge = buildPaymentRequiredObject(spec, origin, env, message);
  if (spec.id === 'x402PredictionEdge') {
    // One illustrative size per side here. Preserve all five in the catalog.
    const output = challenge.extensions.bazaar.info.output;
    const { yes, no } = output.example.orderbooks;
    const compact = book => ({
      ...book, buy_slippage: book.buy_slippage.slice(0, 1), sell_slippage: book.sell_slippage.slice(0, 1),
    });
    output.example = { ...output.example, orderbooks: { yes: compact(yes), no: compact(no) } };
  }
  if (spec.id === 'x402EquityDd' || spec.id === 'x402InsiderTradesDropIn') {
    // Include an auditable transaction and its matching summary. The catalog
    // carries the complete row and all additional coverage fields.
    const output = challenge.extensions.bazaar.info.output;
    const {company,cluster_summary:s,insider_trades:[r]} = output.example;
    output.example = {
      ...output.example,
      example_notice:'Illustration. Score and receipt are placeholders.',
      company:{ticker:company.ticker,cik:company.cik,name:company.name},
      cluster_summary:{filings_parsed:s.filings_parsed,transactions_returned:s.transactions_returned,
        open_market_buy_usd:s.open_market_buy_usd,open_market_sell_usd:s.open_market_sell_usd,net_insider_usd:s.net_insider_usd},
      insider_trades:[{ticker:r.ticker,transaction_code:r.transaction_code,
        transaction_shares:r.transaction_shares,transaction_price_per_share:r.transaction_price_per_share,
        transaction_value_usd:r.transaction_value_usd,filing_row:r.filing_row,filing_url:r.filing_url}],
    };
  }
  const serialized = JSON.stringify(challenge);
  const encoded = toBase64Utf8(serialized);
  const headers = {
    'cache-control':'no-store',
    'x-robots-tag':'noindex, nofollow',
    link:`<${origin}/.well-known/x402>; rel="service-desc", <${origin}/benchmarks>; rel="alternate"`,
    'payment-required':encoded,
    'x-payment-required':encoded,
    'access-control-expose-headers':PAYMENT_HEADERS_ALLOW,
  };
  if (standard) publicChallenges.set(spec,{key,body:serialized,headers});
  const finalHeaders = extraHeaders ? { ...headers, ...extraHeaders } : headers;
  return jsonResponse(Object.keys(extra).length ? {...challenge,...extra} : serialized,402,finalHeaders);
}

function addressesEqual(network, a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  if (network === BASE_NETWORK) return a.toLowerCase() === b.toLowerCase();
  return a === b;
}

function isCanonicalUintString(v) {
  return typeof v === 'string' && /^(0|[1-9]\d{0,77})$/.test(v);
}

export function parseAndMatchPaymentHeader(rawHeader, accepts) {
  const decoded = fromBase64Utf8(rawHeader);
  if (!decoded) return { ok: false, reason: 'invalid_base64_payment_header' };
  let paymentPayload;
  try {
    paymentPayload = JSON.parse(decoded);
  } catch {
    return { ok: false, reason: 'invalid_json_payment_header' };
  }
  if (hasRepeatedJsonKeys(decoded)) return { ok: false, reason: 'duplicate_json_keys' };
  if (!paymentPayload || typeof paymentPayload !== 'object' || Array.isArray(paymentPayload)) {
    return { ok: false, reason: 'invalid_payment_payload_shape' };
  }
  if (paymentPayload.x402Version !== X402_VERSION) {
    return { ok: false, reason: 'unsupported_x402_version' };
  }
  const accepted = paymentPayload.accepted;
  if (!accepted || typeof accepted !== 'object' || Array.isArray(accepted)) {
    return { ok: false, reason: 'missing_accepted_requirements' };
  }
  const reqNet = String(accepted.network || '').trim();
  const reqScheme = String(accepted.scheme || '').toLowerCase();
  if (reqScheme !== 'exact') return { ok: false, reason: 'unsupported_payment_scheme' };

  const matched = accepts.find((a) => a.network === reqNet && a.scheme === 'exact');
  if (!matched) return { ok: false, reason: 'unsupported_network' };

  if (!accepted.asset || !addressesEqual(reqNet, accepted.asset, matched.asset)) {
    return { ok: false, reason: 'asset_mismatch' };
  }
  if (!accepted.payTo || !addressesEqual(reqNet, accepted.payTo, matched.payTo)) {
    return { ok: false, reason: 'payto_mismatch' };
  }
  const offeredAmt = accepted.amount;
  if (!isCanonicalUintString(offeredAmt)) {
    return { ok: false, reason: 'invalid_payment_amount' };
  }
  if (BigInt(offeredAmt) < BigInt(matched.amount)) {
    return { ok: false, reason: 'insufficient_payment_amount' };
  }
  if (offeredAmt !== matched.amount) return { ok:false, reason:'payment_amount_mismatch' };

  // Strict chain-specific payload checks before burning outbound facilitator subrequests
  let effectiveReq = matched;
  if (reqNet === BASE_NETWORK) {
    const sig = paymentPayload.payload?.signature;
    if (typeof sig !== 'string' || !/^0x[0-9a-fA-F]{64,}$/.test(sig.trim())) {
      return { ok: false, reason: 'missing_or_invalid_evm_signature' };
    }
    const auth = paymentPayload.payload?.authorization;
    if (!auth || typeof auth !== 'object' || Array.isArray(auth)) {
      return { ok: false, reason: 'missing_evm_authorization' };
    }
    if (!auth.to || !addressesEqual(BASE_NETWORK, auth.to, matched.payTo)) {
      return { ok: false, reason: 'authorization_recipient_mismatch' };
    }
    if (!isCanonicalUintString(auth.value)) {
      return { ok: false, reason: 'invalid_authorization_value' };
    }
    if (BigInt(auth.value) < BigInt(matched.amount)) {
      return { ok: false, reason: 'authorization_amount_below_price' };
    }
    if (auth.value !== matched.amount) return { ok:false, reason:'authorization_amount_mismatch' };
  } else if (reqNet === SOLANA_NETWORK) {
    const tx = paymentPayload.payload?.transaction;
    if (typeof tx !== 'string' || tx.trim().length < 32) {
      return { ok: false, reason: 'missing_solana_transaction' };
    }
    const advertisedFeePayers = new Set(FACILITATORS.map((f) => f.solanaFeePayer));
    if (matched.extra?.feePayer) advertisedFeePayers.add(matched.extra.feePayer);
    const fp = accepted.extra?.feePayer;
    if (fp) {
      if (!advertisedFeePayers.has(String(fp))) {
        return { ok: false, reason: 'solana_feepayer_mismatch' };
      }
      // Propagate the client-selected supported feePayer so facilitator routing matches!
      effectiveReq = { ...matched, extra: { ...matched.extra, feePayer: String(fp) } };
    }
  }
  return { ok: true, paymentPayload, paymentRequirements: effectiveReq };
}

// Enforce published top-level types on both fresh computations and cache hits.
// A site report is optional on company-only searches. Derive other field types
// from the same example used for discovery so those contracts stay aligned.
function completeOutput(spec, result) {
  return spec.requiredOutputKeys.every(key => {
    if (Object.hasOwn(RECEIPT_SCHEMA_PROPS,key)) return true;
    if (!Object.hasOwn(result,key)) return false;
    const value = result[key], example = spec.outputExample[key];
    if (example === null && value === null) return !result.query?.url;
    if (Array.isArray(example)) return Array.isArray(value) &&
      (key !== 'sources_checked' || (value.length > 0 && value.every(s => typeof s === 'string' && s.trim())));
    if (typeof value !== typeof example) return false;
    if (typeof value === 'number') return Number.isFinite(value);
    if (typeof value === 'object') return value !== null && !Array.isArray(value) && Object.keys(value).length > 0;
    if (typeof value === 'string') return ['title','canonical_url','meta_description'].includes(key) || !!value.trim();
    return typeof value === 'boolean';
  });
}

// A partial reply is not evidence of either approval or rejection. Never
// follow redirects with a payment payload or retry an ambiguous settlement.
async function facilitatorReply(res) {
  if (![200,400,402].includes(res.status) || res.redirected || res.headers.has('content-range') ||
      res.headers.get('cf-mitigated') === 'challenge') {
    res.body?.cancel().catch(() => {});
    return null;
  }
  try {
    const text = await readBoundedText(res, 64 * 1024, true);
    const data = text && JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        data.partial || data.truncated || data.incomplete || data.pending ||
        (data.complete != null && data.complete !== true)) return null;
    return data;
  } catch { return null; }
}

function confirmedReply(data, statusPattern) {
  return completeRecord(data) && !data.invalidReason && !data.errorReason && !data.errorMessage &&
    !data.errorCode && !data.error_code && !data.error_message && !data.error_reason &&
    (data.success == null || data.success === true) && (data.ok == null || data.ok === true) &&
    (data.status == null || data.status === 200 || (typeof data.status === 'string' && statusPattern.test(data.status.trim())));
}

async function callFacilitator(facilitators, endpoint, bodyObj, fetchImpl = fetch) {
  let lastErr = 'facilitator_unavailable';
  const payloadStr = JSON.stringify(bodyObj);
  const timeoutMs = endpoint === '/verify' ? FACILITATOR_VERIFY_TIMEOUT_MS : FACILITATOR_TIMEOUT_MS;
  for (const fac of facilitators) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`${fac.baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', 'accept-encoding': 'identity', 'user-agent': `UltrathinkLabs-x402/${release.version}` },
        body: payloadStr,
        redirect: 'manual',
        signal: controller.signal,
      });
      if (endpoint === '/verify' && (res.status >= 500 || res.status === 429 || res.status === 403 || res.status === 408)) {
        res.body?.cancel().catch(() => {});
        lastErr = `facilitator_http_${res.status}`;
        continue;
      }
      const data = await facilitatorReply(res);
      if (data === null && endpoint === '/verify') {
        lastErr = `facilitator_invalid_reply_${res.status}`;
        continue;
      }
      return { ok: res.status === 200, status: res.status, facilitator: fac.name, data };
    } catch (err) {
      lastErr = err?.name === 'AbortError' ? 'facilitator_timeout' : 'facilitator_network_error';
      if (endpoint === '/settle') break;
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: 503, facilitator: 'none', data: { isValid: false, success: false, invalidReason: lastErr } };
}

async function dualPaymentRequiredResponse(spec, origin, env, errorMessage, extra) {
  const mppHeader = await buildMppChallengeHeader(spec, origin, env, getPayToConfig(env).base);
  const mppHdrs = mppHeader ? { 'www-authenticate': mppHeader } : null;
  if (errorMessage === undefined && extra === undefined) {
    return mppHdrs
      ? paymentRequiredResponse(spec, origin, env, 'Payment Required', {}, mppHdrs)
      : paymentRequiredResponse(spec, origin, env);
  }
  return paymentRequiredResponse(spec, origin, env, errorMessage, extra, mppHdrs);
}

/**
 * Full dual-protocol x402 v2 + MPP (Tempo Mainnet USDC.e) guarded execution flow:
 * 1) Pro API key entitlement -> execute directly (charged_usdc: '0.0000')
 * 2) Missing PAYMENT-SIGNATURE / X-PAYMENT / Authorization: Payment -> HTTP 402 with x402 + MPP challenge
 * 3) Local strict validation + Facilitator /verify (x402) or HMAC pre-flight (MPP) -> fail closed on invalid
 * 4) Execute engine -> never settle on 4xx/5xx error (agents never pay for outages!)
 * 5) Facilitator /settle (x402) or Tempo RPC broadcast/receipt verify (MPP) -> fail closed if settlement fails
 * 6) Return HTTP 200 + PAYMENT-RESPONSE / Payment-Receipt header + SHA-256 cryptographic receipt
 */
const MAX_X402_POST_BYTES = 16 * 1024;
const X402_INT_FIELDS = new Set(['limit', 'max_chars', 'maxChars']);

async function extractX402InputEntries(request, spec) {
  const sp = new URL(request.url).searchParams;
  if (request.method !== 'POST') return { entries: sp };
  const raw = await readBoundedText(request, MAX_X402_POST_BYTES);
  if (raw === null) return { status: 413, error: 'Payload Too Large (max 16 KB).' };
  if (!raw.trim()) return { entries: [...sp] };
  const ct = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/json') {
    return { status: 415, error: 'Unsupported Media Type. Send Content-Type: application/json for POST bodies.' };
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return { status: 400, error: 'Invalid JSON body.' };
  }
  if (hasRepeatedJsonKeys(raw)) {
    return { status: 400, error: 'Duplicate JSON keys are not allowed.' };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { status: 400, error: 'Request body must be a JSON object.' };
  }
  const entries = [...sp];
  for (const [k, v] of Object.entries(body)) {
    if (v === null || typeof v === 'boolean' || typeof v === 'object') {
      return { status: 400, error: `Invalid value type for ${k}.` };
    }
    if (typeof v === 'number') {
      const rule = Object.hasOwn(spec.inputSchema, k) ? spec.inputSchema[k] : null;
      const isIntField = rule?.type === 'integer' || X402_INT_FIELDS.has(k);
      if (!isIntField) return { status: 400, error: `Provide a nonempty string for ${k}.` };
      entries.push([k, Number.isFinite(v) ? String(v) : 'NaN']);
    } else {
      entries.push([k, v]);
    }
  }
  return { entries };
}

export async function handleX402Request(request, env, origin, spec, executor, opts = {}) {
  if (request.method === 'HEAD' && spec.method === 'GET') {
    const { error: queryError } = decisionInput(spec, new URL(request.url).searchParams, 'quote');
    if (queryError) {
      return new Response(null, { status: 400, headers: { ...BASE_HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    }
    const quote = await dualPaymentRequiredResponse(spec, origin, env);
    quote.body?.cancel?.().catch?.(() => {});
    return new Response(null, { status: quote.status, headers: quote.headers });
  }
  if (request.method !== spec.method && !(spec.method === 'GET' && request.method === 'POST')) {
    return jsonResponse({ error: `Method Not Allowed. Use ${spec.method === 'GET' ? 'GET, HEAD, or POST' : spec.method}.` }, 405, { allow: spec.method === 'GET' ? 'GET, HEAD, POST' : spec.method, 'cache-control': 'no-store' });
  }

  const parsedInput = await extractX402InputEntries(request, spec);
  if (parsedInput.error) {
    const errCode = parsedInput.status === 413 ? 'PAYLOAD_TOO_LARGE' : parsedInput.status === 415 ? 'UNSUPPORTED_MEDIA_TYPE' : (spec.inputSchema.ticker ? 'INVALID_SEC_QUERY' : 'INVALID_DECISION_QUERY');
    return jsonResponse({ error: parsedInput.error, code: errCode, charged: false, settled: false }, parsedInput.status || 400, { 'cache-control': 'no-store' });
  }

  const ent = await resolveProEntitlement(request, env, opts.ctx || null);
  const proEntitled = ent.entitled;
  const rawSig = (request.headers.get('payment-signature') || request.headers.get('x-payment') || '').trim();
  const rawMpp = !rawSig ? extractMppCredentialHeader(request) : null;

  const {args, error:queryError} = decisionInput(spec, parsedInput.entries, proEntitled || rawSig || rawMpp ? 'execute' : 'quote');
  if (queryError) {
    return jsonResponse({ error: queryError, code: spec.inputSchema.ticker ? 'INVALID_SEC_QUERY' : 'INVALID_DECISION_QUERY', charged: false, settled: false }, 400, { 'cache-control': 'no-store' });
  }
  if (!proEntitled && !rawSig && !rawMpp) {
    if (ent.unavailable) {
      return jsonResponse({ code: 'VERIFICATION_UNAVAILABLE', charged: false, settled: false, error: 'License key verification unavailable.' }, 503, { 'cache-control': 'no-store' });
    }
    return await dualPaymentRequiredResponse(spec, origin, env);
  }

  const fetchImpl = opts.fetchImpl || fetch;
  const facilitators = getFacilitatorList(env);
  let matched = null;
  let mppVerified = null;
  let verifyPayer = null, verifiedBy = null;

  if (!proEntitled && rawMpp) {
    if (rawMpp.malformed) {
      return await dualPaymentRequiredResponse(spec, origin, env, 'Invalid MPP credential: malformed_payment_header', { invalidReason: 'malformed_payment_header' });
    }
    const mppCheck = await verifyMppCredentialPreFlight(rawMpp.token, spec, origin, env, getPayToConfig(env).base, fetchImpl);
    if (!mppCheck.ok) {
      if (mppCheck.status === 503) {
        return jsonResponse({ code: 'MPP_UNAVAILABLE', charged: false, settled: false, error: 'MPP payment verification unavailable.' }, 503, { 'cache-control': 'no-store' });
      }
      return await dualPaymentRequiredResponse(spec, origin, env, `Invalid MPP credential: ${mppCheck.reason}`, { invalidReason: mppCheck.reason });
    }
    mppVerified = mppCheck;
  } else if (!proEntitled) {
    const accepts = buildAccepts(spec, env);
    const parsed = parseAndMatchPaymentHeader(rawSig, accepts);
    if (!parsed.ok) {
      return await dualPaymentRequiredResponse(spec, origin, env, `Invalid payment header: ${parsed.reason}`, { invalidReason: parsed.reason });
    }
    matched = parsed;
    // For Solana, only route to facilitators whose feePayer matches the signed requirement
    const candidateFacs = matched.paymentRequirements.network === SOLANA_NETWORK
      ? facilitators.filter((f) => f.solanaFeePayer === matched.paymentRequirements.extra?.feePayer)
      : facilitators;
    const activeFacs = candidateFacs.length ? candidateFacs : facilitators.slice(0, 1);

    const verifyBody = {
      x402Version: X402_VERSION,
      paymentPayload: matched.paymentPayload,
      paymentRequirements: matched.paymentRequirements,
    };
    const vRes = await callFacilitator(activeFacs, '/verify', verifyBody, fetchImpl);
    if (vRes.status >= 500 || typeof vRes.data?.isValid !== 'boolean' ||
      (vRes.data.isValid && (!vRes.ok || !confirmedReply(vRes.data,/^(200|ok|valid|verified|success|complete|completed)$/i) ||
        (vRes.data.network != null && vRes.data.network !== matched.paymentRequirements.network)))) {
      logGatewayError({ path: spec.path, status: 503, code: 'VERIFICATION_UNAVAILABLE', source: vRes.facilitator || 'facilitator', upstream_status: vRes.status, error: 'Payment verification unavailable' });
      return jsonResponse({ code:'VERIFICATION_UNAVAILABLE', charged:false, settled:false,
        error:'Payment verification unavailable. Settlement skipped.' },503,{'cache-control':'no-store'});
    }
    if (!vRes.data.isValid) {
      const reason = vRes.data?.invalidReason || vRes.data?.error || 'payment_verification_failed';
      return await dualPaymentRequiredResponse(spec, origin, env, `Payment verification rejected: ${reason}`, { invalidReason: reason, facilitator: vRes.facilitator });
    }
    verifyPayer = vRes.data.payer || null;
    verifiedBy = activeFacs.find(f => f.name === vRes.facilitator);
  }

  let mppSettling = false;
  let result;
  let cacheStatus = 'BYPASS';
  let engineMs = 0;
  let stamped;
  let feedbackCode;
  let extraHeaders;
  try {
    // Validate before caching. A missing response field is a failed computation.
    const check = res => {
      if (res?.__httpError) return res;
      if (!res || res.error || !completeOutput(spec, res)) {
        throw new Error('Incomplete data from the upstream engine.');
      }
      return res;
    };
    const checked = async () => check(await executor(args));
    const t0 = Date.now();
    try {
      const cacheKey = opts.cacheKey ?? decisionKey(spec,args);
      if (cacheKey && opts.cacheTtlSec > 0) {
        const cached = await runEdgeCached(cacheKey, opts.cacheTtlSec, checked, opts.ctx || null, null, { clone: false });
        result = check(cached.data);
        cacheStatus = cached.cacheStatus;
      } else {
        result = await checked();
      }
    } catch (err) {
      const status = err?.statusCode === 400 ? 400 : 503;
      if (status >= 500) {
        logGatewayError({
          path: spec.path,
          status,
          code: err instanceof TokenSourceUnavailable ? err.code : 'UPSTREAM_UNAVAILABLE',
          source: err instanceof TokenSourceUnavailable ? err.source : spec.id,
          upstream_status: err?.statusCode || null,
          error: err?.message || 'Upstream data source unavailable',
        });
      }
      return jsonResponse({
        provider: 'ultrathink-labs',
        engine: spec.id,
        charged: false,
        settled: false,
        ...(err instanceof TokenSourceUnavailable ? {code:err.code,source:err.source,source_status:err.source_status} : {}),
        error: err?.message || 'Upstream data source unavailable; payment was not settled.',
      }, status, { 'cache-control': 'no-store' });
    }

    if (result?.__httpError) {
      return jsonResponse({
        provider: 'ultrathink-labs',
        engine: spec.id,
        charged: false,
        settled: false,
        error: result.error || 'Invalid request; payment was not settled.',
      }, result.status || 400, { 'cache-control': 'no-store' });
    }

    if ((matched || mppVerified) && !isCacheablePayload(result)) {
      const code = spec.id === 'x402TokenVerdict' && result.source_status ? 'TOKEN_COVERAGE_INCOMPLETE' : 'INCOMPLETE_COVERAGE';
      logGatewayError({ path: spec.path, status: 503, code, source: spec.id, error: 'Incomplete source coverage. Settlement skipped.' });
      return jsonResponse({ provider: 'ultrathink-labs', engine: spec.id, code, charged: false, settled: false,
        ...(spec.id==='x402TokenVerdict' && result.source_status ?
          {source_status:result.source_status} : {}),
        error: 'Incomplete source coverage. Settlement skipped.' }, 503, { 'cache-control': 'no-store' });
    }
    engineMs = Date.now() - t0;
    stamped = await stampReceipt({ ...result, cache_status: cacheStatus, latency_ms: engineMs });
    feedbackCode = `ut-${stamped.receipt_sha256.slice(0, 12)}`;

    extraHeaders = {
      'cache-control': 'private, no-store',
      'access-control-expose-headers': PAYMENT_HEADERS_ALLOW,
      'server-timing': `engine;dur=${engineMs}, cache;desc="${cacheStatus}"`,
      'x-ultrathink-cache': cacheStatus,
      'x-ultrathink-version': release.version,
      'x-feedback-code': feedbackCode,
    };

    if (!proEntitled && mppVerified) {
      mppSettling = true;
    }
  } finally {
    if (mppVerified && !mppSettling) releaseMppInFlight(mppVerified);
  }

  if (!proEntitled && mppVerified) {
    const mppSettle = await settleMppCredential(mppVerified, env, fetchImpl);
    if (!mppSettle.ok) {
      if (mppSettle.status === 503) {
        logGatewayError({ path: spec.path, status: 503, code: 'MPP_REPLAY_UNAVAILABLE', source: 'tempo-mpp', upstream_status: 503, error: mppSettle.reason });
        return jsonResponse({ provider: 'ultrathink-labs', engine: spec.id, charged: null, settled: null,
          code: 'MPP_REPLAY_UNAVAILABLE', error: 'Replay verification store unavailable. Retry shortly.' },
          503, { 'cache-control': 'no-store', 'x-feedback-code': feedbackCode });
      }
      if (mppSettle.status === 502) {
        logGatewayError({ path: spec.path, status: 502, code: 'SETTLEMENT_UNKNOWN', source: 'tempo-mpp', upstream_status: 502, error: mppSettle.reason });
        return jsonResponse({ provider: 'ultrathink-labs', engine: spec.id, charged: null, settled: null,
          code: 'SETTLEMENT_UNKNOWN', error: 'Check the Tempo transaction before retrying.' },
          502, { 'cache-control': 'no-store', 'x-feedback-code': feedbackCode });
      }
      return await dualPaymentRequiredResponse(spec, origin, env, `MPP settlement failed: ${mppSettle.reason}`, { invalidReason: mppSettle.reason });
    }
    extraHeaders['payment-receipt'] = mppSettle.receiptHeader;
  } else if (!proEntitled && matched) {
    // A network failure after submission does not establish whether funds moved.
    // Never automatically resubmit to a different facilitator.
    const settleBody = {
      x402Version: X402_VERSION,
      paymentPayload: matched.paymentPayload,
      paymentRequirements: matched.paymentRequirements,
    };
    const sRes = await callFacilitator([verifiedBy], '/settle', settleBody, fetchImpl);
    const receipt = sRes.data;
    const tx = receipt?.transaction ?? receipt?.txHash;
    const ambiguous = sRes.status >= 500 || typeof receipt?.success !== 'boolean' ||
      (receipt?.success === false && (receipt.transaction || receipt.txHash ||
        (receipt.status != null && !/^(200|400|402|rejected|declined|failed|error|invalid)$/i.test(String(receipt.status).trim())))) ||
      (receipt?.success === true && (!sRes.ok || !confirmedReply(receipt,/^(200|ok|settled|confirmed|success|complete|completed)$/i) || receipt.isValid === false ||
        typeof tx !== 'string' || !tx.trim() || (receipt.txHash != null && !addressesEqual(matched.paymentRequirements.network, receipt.txHash, tx)) ||
        receipt.network !== matched.paymentRequirements.network ||
        (receipt.payer && verifyPayer && !addressesEqual(matched.paymentRequirements.network, receipt.payer, verifyPayer))));
    if (ambiguous) {
      logGatewayError({ path: spec.path, status: 502, code: 'SETTLEMENT_UNKNOWN', source: sRes.facilitator || 'facilitator', upstream_status: sRes.status, error: 'Ambiguous settlement outcome' });
      return jsonResponse({ provider: 'ultrathink-labs', engine: spec.id, charged: null, settled: null,
        code: 'SETTLEMENT_UNKNOWN', error: 'Check the transaction with your payment provider before retrying.' },
        502, { 'cache-control': 'no-store', 'x-feedback-code': feedbackCode });
    }
    if (!sRes.ok || !sRes.data.success) {
      const reason = sRes.data?.errorReason || sRes.data?.invalidReason || sRes.data?.error || 'payment_settlement_failed';
      return await dualPaymentRequiredResponse(spec, origin, env, `Payment settlement failed: ${reason}`, { invalidReason: reason, facilitator: sRes.facilitator });
    }
    const paymentResp = {
      success: true,
      transaction: sRes.data.transaction || sRes.data.txHash || '',
      network: sRes.data.network || matched.paymentRequirements.network,
      payer: sRes.data.payer || verifyPayer || '',
      amount_usdc: spec.priceUsd.toFixed(4),
      facilitator: sRes.facilitator,
    };
    const encodedResp = toBase64Utf8(JSON.stringify(paymentResp));
    extraHeaders['payment-response'] = encodedResp;
    extraHeaders['x-payment-response'] = encodedResp;
  }

  return jsonResponse(stamped, 200, extraHeaders);
}
