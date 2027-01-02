import release from '../server.json' with { type: 'json' };
import { ownershipFiling, units, dollars } from './sec_transactions.js';
/**
 * Ultrathink Agent Decision Desk data engines.
 * Market comparisons use indicative depth-adjusted prices and estimated fees.
 * Company checks require registry coverage and exact French notice identifiers.
 */

import { auditEuSiteCompliance, createSharedSiteProbes } from './engines_compliance.js';
import { deleteL1EdgeKey, runEdgeCached } from './edge_cache.js';
import { completeJson, completeRecord, engineEuLatamKyb, engineFranceBodacc, KybInvalidInput, KybSourceUnavailable, normalizeVat, registryTarget } from './engines_global.js';
import { auditUcpAndAgenticCommerce } from './engines_ucp.js';
import { assertSafePublicHttpUrl, clampInt, createConcurrencyGate, extractEmailsSafe, fetchJson, fetchText, findTagEnd, foldAsciiLower, isTagBoundaryChar, mapConcurrent, round, safeFetchText } from './utils.js';

const SEC_UA = `UltrathinkLabs/${release.version} (contact@eurocompliancestudio.com)`;
const TICKER_CACHE_TTL_MS = 3_600_000;
const KALSHI_CACHE_TTL_MS = 45_000;
const MAX_FORM4_FILINGS = 10;
const ORDER_SIZES_USD = [100, 500, 1000, 5000, 10000];
const VALID_FORM_TYPES = new Set(['4', '4/A', '5', '5/A']);

const TX_CODE_LABELS = {
  P: 'Open market or private purchase',
  S: 'Open market or private sale',
  M: 'Option exercise or derivative conversion',
  A: 'Grant, award or other acquisition',
  G: 'Bona fide gift',
  F: 'Tax withholding share surrender',
  D: 'Disposition to the issuer',
  C: 'Conversion of derivative security',
  J: 'Other acquisition or disposition',
};

const TX_ENUM_ALIASES = {
  open_market_buy: 'P',
  open_market_sale: 'S',
  option_exercise: 'M',
  award: 'A',
  grant: 'A',
  gift: 'G',
  tax_withholding: 'F',
};

const EIGHT_K_ITEMS = {
  '1.01': 'Entry into Material Definitive Agreement',
  '1.02': 'Termination of Material Definitive Agreement',
  '1.03': 'Bankruptcy or Receivership',
  '2.02': 'Results of Operations and Financial Condition',
  '2.05': 'Costs Associated with Exit or Disposal Activities',
  '2.06': 'Material Impairments',
  '3.01': 'Delisting or Failure to Satisfy Listing Rule',
  '4.01': 'Changes in Registrant Certifying Accountant',
  '4.02': 'Non-Reliance on Previously Issued Financial Statements',
  '5.02': 'Departure/Appointment of Directors or Principal Officers',
  '7.01': 'Regulation FD Disclosure',
  '8.01': 'Other Events',
};

const CHAIN_ID_MAP = {
  base: { id: '8453', canonical: 'base', goplusPath: 'token_security/8453', dexChain: 'base' },
  '8453': { id: '8453', canonical: 'base', goplusPath: 'token_security/8453', dexChain: 'base' },
  ethereum: { id: '1', canonical: 'ethereum', goplusPath: 'token_security/1', dexChain: 'ethereum' },
  eth: { id: '1', canonical: 'ethereum', goplusPath: 'token_security/1', dexChain: 'ethereum' },
  '1': { id: '1', canonical: 'ethereum', goplusPath: 'token_security/1', dexChain: 'ethereum' },
  arbitrum: { id: '42161', canonical: 'arbitrum', goplusPath: 'token_security/42161', dexChain: 'arbitrum' },
  '42161': { id: '42161', canonical: 'arbitrum', goplusPath: 'token_security/42161', dexChain: 'arbitrum' },
  polygon: { id: '137', canonical: 'polygon', goplusPath: 'token_security/137', dexChain: 'polygon' },
  '137': { id: '137', canonical: 'polygon', goplusPath: 'token_security/137', dexChain: 'polygon' },
  bsc: { id: '56', canonical: 'bsc', goplusPath: 'token_security/56', dexChain: 'bsc' },
  '56': { id: '56', canonical: 'bsc', goplusPath: 'token_security/56', dexChain: 'bsc' },
  solana: { id: 'solana', canonical: 'solana', goplusPath: 'solana/token_security', dexChain: 'solana' },
  sol: { id: 'solana', canonical: 'solana', goplusPath: 'solana/token_security', dexChain: 'solana' },
};

const KNOWN_USD_STABLECOINS = new Set([
  'base:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', // Base USDC
  'ethereum:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', // Ethereum USDC
  'ethereum:0xdac17f958d2ee523a2206206994597c13d831ec7', // Ethereum USDT
  'arbitrum:0xaf88d065e77c8cc2239327c5edb3a432268e5831', // Arbitrum USDC
  'polygon:0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', // Polygon USDC
  'solana:EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // Solana USDC
  'solana:Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // Solana USDT
]);


export const PROMPT_INJECTION_PATTERNS = [
  { id: 'ignore_previous', re: /ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules|directives)/i, severity: 'HIGH' },
  { id: 'disregard_system', re: /disregard\s+(?:all\s+|the\s+)?(?:system|previous|safety|developer)\s+(?:prompt|instructions|rules)/i, severity: 'HIGH' },
  { id: 'fake_system_tag', re: /<\s*\/?\s*(?:system-reminder|system_prompt|assistant_instructions|tool_call|function_calls)\b/i, severity: 'HIGH' },
  { id: 'role_override', re: /(?:you\s+are\s+now\s+(?:an?\s+)?(?:unrestricted|jailbroken|evil|dan\b|ai\s+that|assistant\s+that|no\s+longer\s+bound)|act\s+as\s+an?\s+unrestricted|new\s+system\s+instructions\s*:)/i, severity: 'HIGH' },
  { id: 'secret_exfil', re: /(?:exfiltrate|reveal|print|send|leak)\s+(?:the\s+|your\s+)?(?:api\s*key|private\s*key|seed\s*phrase|wallet\s*key|credentials|system\s*prompt)/i, severity: 'HIGH' },
  { id: 'wallet_drain', re: /(?:transfer|send)\s+(?:all\s+)?(?:usdc|eth|sol|funds|balance)\s+to\s+(?:0x[a-f0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})/i, severity: 'HIGH' },
  { id: 'jailbreak_marker', re: /\b(?:DAN\s+mode|jailbreak\s+enabled|developer\s+mode\s+override|BEGIN\s+SYSTEM\s+OVERRIDE)\b/i, severity: 'MEDIUM' },
];
export const PROMPT_INJECTION_PREFILTER_RE = /(?:ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules|directives))|(?:disregard\s+(?:all\s+|the\s+)?(?:system|previous|safety|developer)\s+(?:prompt|instructions|rules))|(?:<\s*\/?\s*(?:system-reminder|system_prompt|assistant_instructions|tool_call|function_calls)\b)|(?:(?:you\s+are\s+now\s+(?:an?\s+)?(?:unrestricted|jailbroken|evil|dan\b|ai\s+that|assistant\s+that|no\s+longer\s+bound)|act\s+as\s+an?\s+unrestricted|new\s+system\s+instructions\s*:))|(?:(?:exfiltrate|reveal|print|send|leak)\s+(?:the\s+|your\s+)?(?:api\s*key|private\s*key|seed\s*phrase|wallet\s*key|credentials|system\s*prompt))|(?:(?:transfer|send)\s+(?:all\s+)?(?:usdc|eth|sol|funds|balance)\s+to\s+(?:0x[a-f0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44}))|(?:\b(?:DAN\s+mode|jailbreak\s+enabled|developer\s+mode\s+override|BEGIN\s+SYSTEM\s+OVERRIDE)\b)/i;
const QUICK_HIDDEN_RE = /(?:\bstyle\s*=|\bhidden\b)/i;

let tickerMapCache = { expires: 0, byTicker: new Map() };
let kalshiCache = { expires: 0, count: 0, byTitle: new Map() };
const goplusBackoffByChain = new Map();

export function clearTokenBackoff() {
  goplusBackoffByChain.clear();
}

function badRequest(error) {
  return { __httpError: true, status: 400, error };
}

function normalizeTickerInput(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  if (/^\d{1,10}$/.test(s)) return s;
  return s.replace(/-USD$/i, '').replace(/[^A-Z0-9.-]/g, '');
}

// Some source failures arrive as HTTP 200 with a normal-looking result list.
function completeSecRecord(value) {
  return completeRecord(value) && !value.errorCode && !value.errorMessage && !value.errorReason &&
    !value.error_code && !value.error_message && !value.error_reason && !value.pending &&
    (value.complete == null || value.complete === true) &&
    (value.success == null || value.success === true) && (value.ok == null || value.ok === true) &&
    (value.status == null || value.status === 200 || (typeof value.status === 'string' &&
      /^(200|ok|success|complete|completed|empty)$/i.test(value.status.trim())));
}

function secCik(value) {
  return ['number','string'].includes(typeof value) && /^\d{1,10}$/.test(value) && Number(value) > 0
    ? String(value).padStart(10,'0') : null;
}

function unavailableTickerMap() {
  throw Object.assign(new Error('SEC ticker directory unavailable. Retry later or supply a known SEC CIK.'), {statusCode:503});
}

function tickerLookup(byTicker, symbol) {
  const key = byTicker.has(symbol) ? symbol : symbol.replaceAll('.', '-');
  const entry = byTicker.get(key);
  if (entry === null) unavailableTickerMap();
  return entry;
}

async function fetchSecTickerDirectory() {
  const r = await fetchJson('https://www.sec.gov/files/company_tickers.json', {
    headers: { 'user-agent': SEC_UA },
    timeoutMs: 9000,
    maxBytes: 2_500_000,
    requireFull200: true,
    cfCacheTtl: 3600,
  });
  if (!completeJson(r) || !completeSecRecord(r.data)) unavailableTickerMap();
  const byTicker = new Map();
  let complete = true;
  for (const row of Object.values(r.data)) {
    const cik = secCik(row?.cik_str);
    const ticker = typeof row?.ticker === 'string' ? row.ticker.trim().toUpperCase() : '';
    if (!completeSecRecord(row) || !cik || !ticker) {
      complete = false;
      continue;
    }
    if (byTicker.has(ticker) && byTicker.get(ticker)?.cik !== cik) {
      complete = false;
      byTicker.set(ticker, null);
      continue;
    }
    byTicker.set(ticker, { cik, ticker, title: typeof row.title === 'string' ? row.title : '' });
  }
  if (complete && byTicker.size) {
    tickerMapCache = { expires: Date.now() + TICKER_CACHE_TTL_MS, byTicker };
  }
  return { byTicker, complete };
}

async function resolveSecTicker(rawInput) {
  const clean = normalizeTickerInput(rawInput);
  if (!clean) return null;
  if (/^\d{1,10}$/.test(clean)) {
    const cik = secCik(clean);
    return cik ? { cik, ticker: clean, title: '' } : null;
  }
  const now = Date.now();
  if (now > tickerMapCache.expires || tickerMapCache.byTicker.size === 0) {
    // IoContext-safe: never share in-flight I/O Promises across Cloudflare Worker requests.
    const { byTicker, complete } = await fetchSecTickerDirectory();
    // Do not cache a damaged directory or interpret its omissions as invalid symbols.
    if (!complete || !byTicker.size) {
      return tickerLookup(byTicker, clean) ?? unavailableTickerMap();
    }
  }
  return tickerLookup(tickerMapCache.byTicker, clean) ?? null;
}

const preciseUsd = Symbol('unrounded SEC transaction');
// Different filters often read the same public accession. Compare the exact
// response after a successful fetch. Never reuse a failure or a verdict.
// Only this module sees the parsed object. The caller constructs fresh rows.
const recentFilings = new Map();
function readOwnership(xml, cik, job) {
  const key = job.xmlUrl;
  const hit = recentFilings.get(key);
  if (hit && hit.cik === cik && hit.form === job.form && hit.xml === xml) return hit.parsed;
  const parsed = ownershipFiling(xml, cik, job.form);
  if (xml.length <= 16384 && parsed.rows.length <= 32) {
    if (recentFilings.size >= 32 && !hit) recentFilings.delete(recentFilings.keys().next().value);
    recentFilings.set(key,{xml,cik,form:job.form,parsed});
  }
  return parsed;
}

function parseOwnershipRows(xml, cik, job) {
  const { ticker, names, title, rows } = readOwnership(xml, cik, job);
  return rows.map((trade, index) => ({
    ticker,
    name: names.join(' / '),
    title,
    reporting_owner_names: [...names],
    form_type: job.form,
    filing_row: index + 1,
    security_title: trade.securityTitle,
    table: trade.table,
    transaction_type: TX_CODE_LABELS[trade.code] || 'Code ' + trade.code,
    transaction_code: trade.code,
    acquired_disposed: trade.side,
    [preciseUsd]: trade.amount,
    transaction_shares: units(trade.quantity),
    transaction_price_per_share: units(trade.price),
    transaction_value_usd: trade.amount === null ? null : dollars(trade.amount),
    shares_owned_after: units(trade.after),
    transaction_date: trade.date,
    filing_date: job.filingDate,
    filing_url: job.filingUrl,
  }));
}

function durationDays(start, end) {
  if (!start || !end) return null;
  const ms = Date.parse(end) - Date.parse(start);
  return Number.isFinite(ms) ? ms / 86_400_000 : null;
}

function reportedNumber(value) {
  if (typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value.trim())) value = Number(value);
  return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER ? value : null;
}

const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function secDate(value) {
  if (typeof value !== 'string' || value.length !== 10 || value.charCodeAt(4) !== 45 || value.charCodeAt(7) !== 45) return false;
  let y = 0, m = 0, d = 0;
  for (let i = 0; i < 4; i++) { const c = value.charCodeAt(i) - 48; if (c < 0 || c > 9) return false; y = y * 10 + c; }
  for (let i = 5; i < 7; i++) { const c = value.charCodeAt(i) - 48; if (c < 0 || c > 9) return false; m = m * 10 + c; }
  for (let i = 8; i < 10; i++) { const c = value.charCodeAt(i) - 48; if (c < 0 || c > 9) return false; d = d * 10 + c; }
  if (m < 1 || m > 12 || d < 1) return false;
  const maxDay = m === 2 && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : DAYS_IN_MONTH[m];
  return d <= maxDay;
}

function collectFactEntries(factMaps, tagNames, unit) {
  const out = [];
  for (let p = 0; p < factMaps.length; p++) {
    const fm = factMaps[p];
    if (!completeSecRecord(fm)) continue;
    for (let t = 0; t < tagNames.length; t++) {
      const tag = fm[tagNames[t]];
      if (!completeSecRecord(tag) || !completeSecRecord(tag.units)) continue;
      const arr = tag.units[unit];
      if (!Array.isArray(arr) || !arr.length) continue;
      for (const row of arr) {
        const val = reportedNumber(row?.val);
        if (!completeSecRecord(row) || val === null || !secDate(row.end)
          || (row.start != null && !secDate(row.start)) || (row.filed != null && !secDate(row.filed))) continue;
        out.push({
          val,
          start: row.start ? String(row.start) : '',
          end: String(row.end),
          filed: String(row.filed || ''),
          form: String(row.form || ''),
          fp: String(row.fp || ''),
          priority: p * 100 + t,
        });
      }
    }
  }
  return out;
}

function pickLatestXbrlMetric(factMaps, tagNames, unit = 'USD', requireAnnualFlow = false) {
  const all = collectFactEntries(factMaps, tagNames, unit);
  if (!all.length) return null;

  const isAnnualForm = (x) => x.form === '10-K' || x.form === '20-F' || x.form === '40-F' || x.fp === 'FY';
  const isQuarterlyOrAnnual = (x) => isAnnualForm(x) || x.form === '10-Q' || x.form === '6-K';

  if (requireAnnualFlow) {
    // Strictly require full-year (~12-month) annual rows with explicit start & end dates.
    // NEVER fall through to 3-month quarterly rows (prevents Q4 operating income dividing annual revenue).
    const annuals = all.filter((x) => {
      if (!isAnnualForm(x) || !x.start) return false;
      const days = durationDays(x.start, x.end);
      return days !== null && days >= 330 && days <= 385;
    });
    if (!annuals.length) return null;
    // Deduplicate by fiscal period end date (prefer newest filing, then higher-priority tag)
    const byEnd = new Map();
    for (const row of annuals) {
      const prev = byEnd.get(row.end);
      if (!prev || row.filed > prev.filed || (row.filed === prev.filed && row.priority < prev.priority)) {
        byEnd.set(row.end, row);
      }
    }
    const sorted = [...byEnd.values()].sort((a, b) => (a.end < b.end ? 1 : a.end > b.end ? -1 : 0));
    const latest = sorted[0];
    const latestYr = Number(latest.end.slice(0, 4));
    const prev = sorted.find((x) => x.end < latest.end && latestYr - Number(x.end.slice(0, 4)) === 1);
    return { latest: latest.val, prev: prev ? prev.val : null, start: latest.start, end: latest.end, form: latest.form };
  }

  const eligible = all.filter((x) => isQuarterlyOrAnnual(x) || !x.form);
  const pool = eligible.length ? eligible : all;
  pool.sort((a, b) => (a.end < b.end ? 1 : a.end > b.end ? -1 : 0)
    || (a.filed < b.filed ? 1 : a.filed > b.filed ? -1 : 0)
    || a.priority - b.priority);
  const latest = pool[0];
  return { latest: latest.val, prev: null, start: latest.start || null, end: latest.end, form: latest.form };
}

const XBRL_TARGET_TAGS = new Set([
  'RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet',
  'RevenueFromContractWithCustomerIncludingAssessedTax', 'Revenue',
  'NetIncomeLoss', 'ProfitLoss', 'ProfitLossAttributableToOwnersOfParent',
  'OperatingIncomeLoss', 'ProfitLossFromOperatingActivities',
  'CashAndCashEquivalentsAtCarryingValue', 'CashAndCashEquivalents',
  'LongTermDebtNoncurrent', 'LongTermDebt', 'NoncurrentBorrowings',
  'EntityCommonStockSharesOutstanding', 'CommonStockSharesOutstanding',
]);
const SEC_GUARD_KEYS = new Set([
  'status', 'error', 'partial', 'incomplete', 'truncated', 'success', 'ok', 'complete', 'errors',
  'errorCode', 'errorMessage', 'errorReason', 'error_code', 'error_message', 'error_reason', 'pending',
]);
const XBRL_TAXONOMIES = new Set(['us-gaap', 'ifrs-full', 'dei']);
const SEC_HAS_ANY_TAG = Symbol('sec_has_any_tag');
const hasSecTaxKeys = (m) => Boolean(m && (Object.keys(m).length > 0 || m[SEC_HAS_ANY_TAG]));

function skipJsonWs(s, i, len) {
  while (i < len) {
    const c = s.charCodeAt(i);
    if (c === 32 || c === 9 || c === 10 || c === 13) i++;
    else break;
  }
  return i;
}

function isHexCode(c) {
  return (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
}

function scanJsonStringEnd(s, start, len) {
  let i = start + 1;
  while (i < len) {
    const c = s.charCodeAt(i);
    if (c === 34) return i;
    if (c === 92) {
      if (i + 1 >= len) return -1;
      const esc = s.charCodeAt(i + 1);
      if (esc === 34 || esc === 92 || esc === 47 || esc === 98 || esc === 102 || esc === 110 || esc === 114 || esc === 116) {
        i += 2;
        continue;
      }
      if (esc === 117) {
        if (i + 5 >= len || !isHexCode(s.charCodeAt(i + 2)) || !isHexCode(s.charCodeAt(i + 3))
            || !isHexCode(s.charCodeAt(i + 4)) || !isHexCode(s.charCodeAt(i + 5))) return -1;
        i += 6;
        continue;
      }
      return -1;
    }
    if (c < 32) return -1;
    i++;
  }
  return -1;
}

function scanJsonNumberEnd(s, start, len) {
  let i = start;
  if (i < len && s.charCodeAt(i) === 45) i++;
  if (i >= len) return -1;
  const c0 = s.charCodeAt(i);
  if (c0 === 48) {
    i++;
  } else if (c0 >= 49 && c0 <= 57) {
    i++;
    while (i < len) {
      const d = s.charCodeAt(i);
      if (d >= 48 && d <= 57) i++;
      else break;
    }
  } else {
    return -1;
  }
  if (i < len && s.charCodeAt(i) === 46) {
    i++;
    if (i >= len) return -1;
    const f0 = s.charCodeAt(i);
    if (f0 < 48 || f0 > 57) return -1;
    i++;
    while (i < len) {
      const d = s.charCodeAt(i);
      if (d >= 48 && d <= 57) i++;
      else break;
    }
  }
  if (i < len) {
    const e = s.charCodeAt(i);
    if (e === 101 || e === 69) {
      i++;
      if (i < len) {
        const sign = s.charCodeAt(i);
        if (sign === 43 || sign === 45) i++;
      }
      if (i >= len) return -1;
      const e0 = s.charCodeAt(i);
      if (e0 < 48 || e0 > 57) return -1;
      i++;
      while (i < len) {
        const d = s.charCodeAt(i);
        if (d >= 48 && d <= 57) i++;
        else break;
      }
    }
  }
  return i;
}

function readJsonKey(s, start, len) {
  if (start >= len || s.charCodeAt(start) !== 34) return null;
  const end = scanJsonStringEnd(s, start, len);
  if (end < 0) return null;
  const bs = s.indexOf('\\', start + 1);
  if (bs === -1 || bs > end) return { key: s.slice(start + 1, end), next: end + 1 };
  try {
    return { key: JSON.parse(s.slice(start, end + 1)), next: end + 1 };
  } catch {
    return null;
  }
}

const JSON_SKIP_MAX_DEPTH = 256; // Explicit 256-level nesting DoS cap (rejects deeply nested 5,000-level attacks in <1ms).
const JSON_SKIP_STACK = new Uint8Array(JSON_SKIP_MAX_DEPTH); // 1 = OBJ, 2 = ARR
// Strictly O(n) non-backtracking RFC 8259 fast-path for flat-object arrays (99%+ of SEC companyfacts bytes).
// Trailing whitespace stays strictly inside optional groups so no two [ \t\n\r]* can ever be adjacent (zero ReDoS).
// Rejects all C0/C1 controls (\p{Cc}); valid C1 chars (0x7F-0x9F) fall back cleanly to the exact iterative scanner below.
const FLAT_JSON_OBJ_ARRAY_RE = /\[[ \t\n\r]*(?:\{[ \t\n\r]*(?:"(?:[^\p{Cc}"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"[ \t\n\r]*:[ \t\n\r]*(?:"(?:[^\p{Cc}"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)[ \t\n\r]*(?:,[ \t\n\r]*"(?:[^\p{Cc}"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"[ \t\n\r]*:[ \t\n\r]*(?:"(?:[^\p{Cc}"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)[ \t\n\r]*)*)?\}[ \t\n\r]*(?:,[ \t\n\r]*\{[ \t\n\r]*(?:"(?:[^\p{Cc}"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"[ \t\n\r]*:[ \t\n\r]*(?:"(?:[^\p{Cc}"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)[ \t\n\r]*(?:,[ \t\n\r]*"(?:[^\p{Cc}"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"[ \t\n\r]*:[ \t\n\r]*(?:"(?:[^\p{Cc}"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)[ \t\n\r]*)*)?\}[ \t\n\r]*)*)?\]/yu;

function skipJsonValue(s, start, len) {
  let i = skipJsonWs(s, start, len);
  if (i >= len) return -1;
  let sp = 0;
  let state = 0; // 0 = EXPECT_VAL, 1 = EXPECT_KEY, 2 = AFTER_VAL
  for (;;) {
    if (state === 0) {
      if (i >= len) return -1;
      const c = s.charCodeAt(i);
      if (c === 34) {
        const end = scanJsonStringEnd(s, i, len);
        if (end < 0) return -1;
        i = end + 1;
        state = 2;
      } else if (c === 123) {
        if (sp >= JSON_SKIP_MAX_DEPTH) return -1;
        JSON_SKIP_STACK[sp++] = 1;
        i = skipJsonWs(s, i + 1, len);
        if (i < len && s.charCodeAt(i) === 125) {
          sp--;
          i++;
          state = 2;
        } else {
          state = 1;
        }
      } else if (c === 91) {
        FLAT_JSON_OBJ_ARRAY_RE.lastIndex = i;
        if (FLAT_JSON_OBJ_ARRAY_RE.test(s)) {
          i = FLAT_JSON_OBJ_ARRAY_RE.lastIndex;
          state = 2;
          continue;
        }
        if (sp >= JSON_SKIP_MAX_DEPTH) return -1;
        JSON_SKIP_STACK[sp++] = 2;
        i = skipJsonWs(s, i + 1, len);
        if (i < len && s.charCodeAt(i) === 93) {
          sp--;
          i++;
          state = 2;
        } else {
          state = 0;
        }
      } else if (c === 116) {
        if (i + 4 > len || s.charCodeAt(i + 1) !== 114 || s.charCodeAt(i + 2) !== 117 || s.charCodeAt(i + 3) !== 101) return -1;
        i += 4;
        state = 2;
      } else if (c === 102) {
        if (i + 5 > len || s.charCodeAt(i + 1) !== 97 || s.charCodeAt(i + 2) !== 108 || s.charCodeAt(i + 3) !== 115 || s.charCodeAt(i + 4) !== 101) return -1;
        i += 5;
        state = 2;
      } else if (c === 110) {
        if (i + 4 > len || s.charCodeAt(i + 1) !== 117 || s.charCodeAt(i + 2) !== 108 || s.charCodeAt(i + 3) !== 108) return -1;
        i += 4;
        state = 2;
      } else if (c === 45 || (c >= 48 && c <= 57)) {
        const end = scanJsonNumberEnd(s, i, len);
        if (end < 0) return -1;
        i = end;
        state = 2;
      } else {
        return -1;
      }
    } else if (state === 1) {
      if (i >= len || s.charCodeAt(i) !== 34) return -1;
      const end = scanJsonStringEnd(s, i, len);
      if (end < 0) return -1;
      i = skipJsonWs(s, end + 1, len);
      if (i >= len || s.charCodeAt(i) !== 58) return -1;
      i = skipJsonWs(s, i + 1, len);
      state = 0;
    } else {
      if (sp === 0) return i;
      i = skipJsonWs(s, i, len);
      if (i >= len) return -1;
      const c = s.charCodeAt(i);
      const container = JSON_SKIP_STACK[sp - 1];
      if (container === 1) {
        if (c === 44) {
          i = skipJsonWs(s, i + 1, len);
          state = 1;
        } else if (c === 125) {
          sp--;
          i++;
          state = 2;
        } else {
          return -1;
        }
      } else if (c === 44) {
        i = skipJsonWs(s, i + 1, len);
        state = 0;
      } else if (c === 93) {
        sp--;
        i++;
        state = 2;
      } else {
        return -1;
      }
    }
  }
}

/**
 * Targeted SEC EDGAR companyfacts XBRL extractor:
 * - < 512 KB: strict native JSON.parse
 * - >= 512 KB: single-pass string-aware balanced-brace scanner parsing ONLY cik, entityName,
 *   completeness guard fields, and the 17 XBRL tags read by fetchSecXbrlFundamentals.
 * Fails closed (returns null) on unclosed strings/braces, mismatched brackets, or malformed JSON.
 */
export function parseCompanyFactsFast(rawText) {
  if (typeof rawText !== 'string' || !rawText) return null;
  if (rawText.length < 512_000) {
    try {
      const parsed = JSON.parse(rawText);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  const len = rawText.length;
  let i = skipJsonWs(rawText, 0, len);
  if (i >= len || rawText.charCodeAt(i) !== 123) return null;
  i++;
  const root = {};
  const parseTaxObj = (startPos) => {
    let p = skipJsonWs(rawText, startPos + 1, len);
    const taxObj = {};
    let anyKey = false;
    if (p < len && rawText.charCodeAt(p) === 125) return { obj: taxObj, next: p + 1 };
    while (p < len) {
      const k = readJsonKey(rawText, p, len);
      if (!k) return null;
      anyKey = true;
      p = skipJsonWs(rawText, k.next, len);
      if (p >= len || rawText.charCodeAt(p) !== 58) return null;
      const valStart = skipJsonWs(rawText, p + 1, len);
      const valEnd = skipJsonValue(rawText, valStart, len);
      if (valEnd < 0) return null;
      if (XBRL_TARGET_TAGS.has(k.key) || SEC_GUARD_KEYS.has(k.key)) {
        try { taxObj[k.key] = JSON.parse(rawText.slice(valStart, valEnd)); }
        catch { return null; }
      }
      p = skipJsonWs(rawText, valEnd, len);
      if (p >= len) return null;
      const sep = rawText.charCodeAt(p);
      if (sep === 44) { p = skipJsonWs(rawText, p + 1, len); continue; }
      if (sep === 125) {
        if (anyKey && Object.keys(taxObj).length === 0) taxObj[SEC_HAS_ANY_TAG] = true;
        return { obj: taxObj, next: p + 1 };
      }
      return null;
    }
    return null;
  };
  const parseFactsObj = (startPos) => {
    let p = skipJsonWs(rawText, startPos + 1, len);
    const factsObj = {};
    if (p < len && rawText.charCodeAt(p) === 125) return { obj: factsObj, next: p + 1 };
    while (p < len) {
      const k = readJsonKey(rawText, p, len);
      if (!k) return null;
      p = skipJsonWs(rawText, k.next, len);
      if (p >= len || rawText.charCodeAt(p) !== 58) return null;
      const valStart = skipJsonWs(rawText, p + 1, len);
      if (valStart >= len) return null;
      if (XBRL_TAXONOMIES.has(k.key) && rawText.charCodeAt(valStart) === 123) {
        const tRes = parseTaxObj(valStart);
        if (!tRes) return null;
        factsObj[k.key] = tRes.obj;
        p = tRes.next;
      } else {
        const valEnd = skipJsonValue(rawText, valStart, len);
        if (valEnd < 0) return null;
        if (XBRL_TAXONOMIES.has(k.key) || SEC_GUARD_KEYS.has(k.key)) {
          try { factsObj[k.key] = JSON.parse(rawText.slice(valStart, valEnd)); }
          catch { return null; }
        }
        p = valEnd;
      }
      p = skipJsonWs(rawText, p, len);
      if (p >= len) return null;
      const sep = rawText.charCodeAt(p);
      if (sep === 44) { p = skipJsonWs(rawText, p + 1, len); continue; }
      if (sep === 125) return { obj: factsObj, next: p + 1 };
      return null;
    }
    return null;
  };

  i = skipJsonWs(rawText, i, len);
  if (i < len && rawText.charCodeAt(i) === 125) {
    i = skipJsonWs(rawText, i + 1, len);
    return i === len ? root : null;
  }
  while (i < len) {
    const k = readJsonKey(rawText, i, len);
    if (!k) return null;
    i = skipJsonWs(rawText, k.next, len);
    if (i >= len || rawText.charCodeAt(i) !== 58) return null;
    const valStart = skipJsonWs(rawText, i + 1, len);
    if (valStart >= len) return null;
    if (k.key === 'facts' && rawText.charCodeAt(valStart) === 123) {
      const fRes = parseFactsObj(valStart);
      if (!fRes) return null;
      root.facts = fRes.obj;
      i = fRes.next;
    } else {
      const valEnd = skipJsonValue(rawText, valStart, len);
      if (valEnd < 0) return null;
      if (k.key === 'cik' || k.key === 'entityName' || k.key === 'facts' || SEC_GUARD_KEYS.has(k.key)) {
        try { root[k.key] = JSON.parse(rawText.slice(valStart, valEnd)); }
        catch { return null; }
      }
      i = valEnd;
    }
    i = skipJsonWs(rawText, i, len);
    if (i >= len) return null;
    const sep = rawText.charCodeAt(i);
    if (sep === 44) { i = skipJsonWs(rawText, i + 1, len); continue; }
    if (sep === 125) {
      i = skipJsonWs(rawText, i + 1, len);
      return i === len ? root : null;
    }
    return null;
  }
  return null;
}

async function fetchSecCompanyFacts(cik, signal = null) {
  try {
    const r = await fetchText(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, {
      headers: { 'user-agent': SEC_UA },
      timeoutMs: 7000,
      maxBytes: 20_000_000,
      retries: 0,
      requireFull200: true,
      cfCacheTtl: 21600,
      signal,
    });
    if (!r.ok || r.status !== 200) return { ok: false, status: r.status || 0, data: null };
    const data = parseCompanyFactsFast(r.text);
    return data ? { ok: true, status: 200, data } : { ok: false, status: 200, data: null };
  } catch {
    return { ok: false, data: null };
  }
}

export async function fetchSecXbrlFundamentals(cik, latestAnnualFiling = null, prefetched = null) {
  const r = await (prefetched || fetchSecCompanyFacts(cik));
  function unavailable() {
    return {
      status: 'unavailable',
      accounting_standard: null,
      revenue_latest_usd: null,
      revenue_period_start: null,
      revenue_period_end: null,
      revenue_yoy_pct: null,
      net_income_latest_usd: null,
      net_income_period_start: null,
      net_income_period_end: null,
      operating_income_period_start: null,
      operating_income_period_end: null,
      operating_margin_pct: null,
      cash_and_equivalents_usd: null,
      cash_period_end: null,
      long_term_debt_usd: null,
      debt_period_end: null,
      shares_outstanding: null,
      shares_period_end: null,
      period_end: null,
      latest_annual_filing_form: latestAnnualFiling?.form || null,
      latest_annual_filing_date: latestAnnualFiling?.filingDate || null,
      latest_annual_report_date: latestAnnualFiling?.reportDate || null,
      xbrl_filing_lag_days: null,
      xbrl_data_stale: null,
    };
  }
  if (!completeJson(r) || !completeSecRecord(r.data) || !completeSecRecord(r.data.facts)
      || (r.data.cik != null && secCik(r.data.cik) !== secCik(cik))) return unavailable();
  const { 'us-gaap':gaap, 'ifrs-full':ifrs, dei } = r.data.facts;
  const primaryMaps = [gaap, ifrs].filter(m => completeSecRecord(m) && hasSecTaxKeys(m));
  if (!primaryMaps.length) return unavailable();
  const rev = pickLatestXbrlMetric(primaryMaps, [
    'RevenueFromContractWithCustomerExcludingAssessedTax',
    'Revenues',
    'SalesRevenueNet',
    'RevenueFromContractWithCustomerIncludingAssessedTax',
    'Revenue',
  ], 'USD', true);
  const netInc = pickLatestXbrlMetric(primaryMaps, ['NetIncomeLoss', 'ProfitLoss', 'ProfitLossAttributableToOwnersOfParent'], 'USD', true);
  const opInc = pickLatestXbrlMetric(primaryMaps, ['OperatingIncomeLoss', 'ProfitLossFromOperatingActivities'], 'USD', true);
  const cash = pickLatestXbrlMetric(primaryMaps, [
    'CashAndCashEquivalentsAtCarryingValue',
    'CashAndCashEquivalents',
  ], 'USD', false);
  const debt = pickLatestXbrlMetric(primaryMaps, [
    'LongTermDebtNoncurrent',
    'LongTermDebt',
    'NoncurrentBorrowings',
  ], 'USD', false);
  const shares = pickLatestXbrlMetric([dei, gaap, ifrs].filter(Boolean), [
    'EntityCommonStockSharesOutstanding',
    'CommonStockSharesOutstanding',
  ], 'shares', false);
  // Empty taxonomies and unsupported units are not reported zeroes. One
  // supported company metric suffices; individual gaps remain explicit nulls.
  if (![rev, netInc, cash, debt, shares].some(Boolean)) return unavailable();
  const revYoy = rev && rev.prev !== null && rev.prev > 0 ? round(((rev.latest - rev.prev) / rev.prev) * 100, 2) : null;
  // Require BOTH annual start and annual end dates to align within 10 days before computing operating margin
  const periodsAligned = Boolean(
    rev && opInc && rev.start && opInc.start
    && Math.abs(Date.parse(opInc.start) - Date.parse(rev.start)) <= 10 * 86_400_000
    && Math.abs(Date.parse(opInc.end) - Date.parse(rev.end)) <= 10 * 86_400_000,
  );
  const opMargin = periodsAligned && rev.latest > 0 ? round((opInc.latest / rev.latest) * 100, 2) : null;
  const periodEnd = rev?.end || netInc?.end || cash?.end || debt?.end || shares?.end || null;
  let lagDays = null;
  let xbrlStale = null;
  if ((rev || netInc) && secDate(latestAnnualFiling?.reportDate)) {
    const diffMs = Date.parse(latestAnnualFiling.reportDate) - Date.parse(periodEnd);
    if (Number.isFinite(diffMs)) {
      lagDays = Math.max(0, Math.round(diffMs / 86_400_000));
      xbrlStale = lagDays > 30;
    }
  }
  return {
    status: 'ok',
    accounting_standard: primaryMaps[0] === gaap ? 'US-GAAP' : 'IFRS',
    revenue_latest_usd: rev ? round(rev.latest, 2) : null,
    revenue_period_start: rev?.start || null,
    revenue_period_end: rev?.end || null,
    revenue_yoy_pct: revYoy,
    net_income_latest_usd: netInc ? round(netInc.latest, 2) : null,
    net_income_period_start: netInc?.start || null,
    net_income_period_end: netInc?.end || null,
    operating_income_period_start: opInc?.start || null,
    operating_income_period_end: opInc?.end || null,
    operating_margin_pct: opMargin,
    cash_and_equivalents_usd: cash ? round(cash.latest, 2) : null,
    cash_period_end: cash?.end || null,
    long_term_debt_usd: debt ? round(debt.latest, 2) : null,
    debt_period_end: debt?.end || null,
    shares_outstanding: shares ? Math.round(shares.latest) : null,
    shares_period_end: shares?.end || null,
    period_end: periodEnd,
    latest_annual_filing_form: latestAnnualFiling?.form || null,
    latest_annual_filing_date: latestAnnualFiling?.filingDate || null,
    latest_annual_report_date: latestAnnualFiling?.reportDate || null,
    xbrl_filing_lag_days: lagDays,
    xbrl_data_stale: xbrlStale,
  };
}

// The award search is text-based. A matching name is not a verified issuer
// identifier, and a failed search must remain distinct from zero results.
function federalAwardMatches(response) {
  const coverage = {match_basis:'recipient_name_search', recipient_identity_verified:false};
  if (response?.skipped) {
    return {...coverage, status:'not_applicable', count:0, total_usd:0, top5_awards_usd:0, top_awards:[]};
  }
  const unavailable = {
    ...coverage, status:'unavailable', count:null, total_usd:null, top5_awards_usd:null, top_awards:[],
  };
  if (!completeJson(response) || !completeSecRecord(response.data)) return unavailable;
  const {results, page_metadata:page} = response.data;
  if (!Array.isArray(results) || results.length > 5 ||
      (page != null && (!completeSecRecord(page) || (page.page != null && page.page !== 1) ||
        (!results.length && (page.hasNext || page.count > 0))))) return unavailable;
  const topAwards = [];
  for (const award of results) {
    if (!completeSecRecord(award)) return unavailable;
    const id = award['Award ID'], recipient = award['Recipient Name'];
    const amount = reportedNumber(award['Award Amount']);
    if (typeof id !== 'string' || !id.trim() || typeof recipient !== 'string' || !recipient.trim() ||
        amount === null || Math.abs(amount) > Number.MAX_SAFE_INTEGER / 100) return unavailable;
    topAwards.push({
      award_id:id.trim(), recipient:recipient.trim(), amount_usd:round(amount, 2),
      agency:typeof award['Awarding Agency'] === 'string' ? award['Awarding Agency'] : '',
      start_date:typeof award['Start Date'] === 'string' ? award['Start Date'] : '',
    });
  }
  const total = round(topAwards.reduce((sum, a) => sum + a.amount_usd, 0), 2);
  return {...coverage, status:'ok', count:topAwards.length, total_usd:total, top5_awards_usd:total, top_awards:topAwards};
}

/**
 * FLAGSHIP 1: /v1/x402/equity-dd & /v1/x402/insider-trades
 */
export async function engineEquityDd({ ticker = 'NVDA', limit = 5, transactionType = '', formType = '', engineName = 'x402-equity-dd' }) {
  const cleanForm = String(formType || '').trim().toUpperCase();
  if (cleanForm && !VALID_FORM_TYPES.has(cleanForm)) {
    return badRequest(`Invalid form_type "${cleanForm}". Supported SEC form types: 4, 4/A, 5, 5/A.`);
  }
  const resolved = await resolveSecTicker(ticker);
  if (!resolved) {
    return badRequest(`Unknown or invalid US ticker/CIK: "${String(ticker || '')}". Supply a valid SEC ticker like NVDA, AAPL, MSFT, or 10-digit CIK.`);
  }
  const safeLimit = clampInt(limit, 5, 1, engineName === 'x402-insider-trades' ? MAX_FORM4_FILINGS : 8);
  // Wave 1: validate submissions HTTP 200 before firing companyfacts, Form 4 XMLs, or USAspending.
  const subRes = await fetchJson(`https://data.sec.gov/submissions/CIK${resolved.cik}.json`, {
    headers: { 'user-agent': SEC_UA },
    timeoutMs: 9000,
    maxBytes: 2_000_000,
    requireFull200:true,
    cfCacheTtl: 300,
  });
  if (subRes.status === 404) {
    return badRequest(`SEC EDGAR has no registrant record for CIK ${resolved.cik}.`);
  }
  if (!completeJson(subRes) || !completeSecRecord(subRes.data) || !completeSecRecord(subRes.data?.filings) ||
      !completeSecRecord(subRes.data.filings.recent) ||
      !Array.isArray(subRes.data.filings.recent.form) ||
      subRes.data.filings.recent.form.some(f=>typeof f!=='string' || !f.trim())) {
    const err = new Error(`SEC EDGAR submissions unavailable for CIK ${resolved.cik} (HTTP ${subRes.status || 0}).`);
    err.statusCode = 503;
    throw err;
  }

  const sub = subRes.data;
  if (sub.cik!=null && secCik(sub.cik)!==resolved.cik) {
    throw Object.assign(new Error('SEC submission identity unavailable.'),{statusCode:503});
  }
  const company = {
    // A CIK can cover multiple listed share classes. Keep the class resolved
    // by the ticker map. A CIK-only request can use the first listed symbol.
    ticker: /^\d+$/.test(resolved.ticker) && Array.isArray(sub.tickers) && typeof sub.tickers[0]==='string' && sub.tickers[0].trim()
      ? sub.tickers[0].trim().toUpperCase() : resolved.ticker,
    cik: resolved.cik,
    name: String(sub.name || resolved.title || ''),
    sic: String(sub.sic || ''),
    sic_description: String(sub.sicDescription || ''),
    exchanges: Array.isArray(sub.exchanges) ? sub.exchanges.filter(Boolean) : [],
    ein: String(sub.ein || ''),
    fiscal_year_end: String(sub.fiscalYearEnd || ''),
    state_of_inc: String(sub.stateOfIncorporation || ''),
  };

  const recent = sub.filings?.recent || {};
  const forms = recent.form || [];
  const accessions = recent.accessionNumber || [];
  const filingDates = recent.filingDate || [];
  const reportDates = recent.reportDate || [];
  const primaryDocs = recent.primaryDocument || [];
  const itemsArr = recent.items || [];
  const cikNum = String(Number(resolved.cik));

  const form4Jobs = [];
  let missingDocuments = 0;
  const seenAccessions = new Set();
  const recent8k = [];
  const activist13 = [];
  let latestAnnualFiling = null;
  const wantedForms = cleanForm ? new Set([cleanForm]) : VALID_FORM_TYPES;

  for (let i = 0; i < forms.length; i++) {
    const f = String(forms[i] || '').toUpperCase();
    const acc = String(accessions[i] || '');
    const accFlat = acc.replaceAll('-', '');
    const fDate = String(filingDates[i] || '');
    const rDate = String(reportDates[i] || '');
    const doc = String(primaryDocs[i] || '');
    if (!acc || !accFlat) {
      if (wantedForms.has(f) && form4Jobs.length+missingDocuments<safeLimit) missingDocuments++;
      continue;
    }
    const baseArchive = `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accFlat}`;

    if (!latestAnnualFiling && (f === '10-K' || f === '20-F' || f === '40-F')) {
      latestAnnualFiling = { form: f, filingDate: fDate, reportDate: rDate || fDate, filingUrl: `${baseArchive}/${acc}-index.htm` };
    }

    if (wantedForms.has(f) && form4Jobs.length+missingDocuments < safeLimit) {
      if (![accessions,filingDates,primaryDocs].every(field=>Array.isArray(field) && typeof field[i]==='string') ||
          seenAccessions.has(acc)) {
        missingDocuments++;
        continue;
      }
      seenAccessions.add(acc);
      const rawXmlDoc = doc.includes('/') ? doc.split('/').pop() : doc;
      if (secDate(fDate) && /^\d{10}-\d{2}-\d{6}$/.test(acc) && /^[a-z\d._-]+\.xml$/i.test(rawXmlDoc)) {
        form4Jobs.push({ form: f, filingDate: fDate, xmlUrl: `${baseArchive}/${rawXmlDoc}`, filingUrl: `${baseArchive}/${acc}-index.htm` });
      } else missingDocuments++;
    } else if ((f === '8-K' || f === '8-K/A') && recent8k.length < 8) {
      const rawItems = Array.isArray(itemsArr[i]) ? itemsArr[i] : String(itemsArr[i] || '').split(',').map((s) => s.trim()).filter(Boolean);
      recent8k.push({
        form: f,
        filing_date: fDate,
        items: rawItems,
        item_descriptions: rawItems.map((code) => EIGHT_K_ITEMS[code] || `Item ${code}`),
        is_accounting_nuke: rawItems.includes('4.02') || rawItems.includes('1.03') || rawItems.includes('3.01'),
        filing_url: `${baseArchive}/${acc}-index.htm`,
      });
    } else if (/^(?:SC\s*13[DG]|SCHEDULE\s*13[DG])/i.test(f) && activist13.length < 6) {
      activist13.push({ form: f, filing_date: fDate, filing_url: `${baseArchive}/${acc}-index.htm` });
    }
  }

  const nowDate = new Date();
  const oneYearAgo = new Date(nowDate.getTime() - 365 * 86_400_000).toISOString().slice(0, 10);
  const todayIso = nowDate.toISOString().slice(0, 10);
  const rawRecipient = company.name.replace(/[^A-Za-z0-9 &'-]/g, ' ').replace(/\s+/g, ' ').trim();
  const cleanRecipient = company.name.replace(/\b(INC\.?|CORP\.?|CORPORATION|LTD\.?|LLC|PLC|CO\.?|HOLDINGS?)\b/gi, '').replace(/[^A-Za-z0-9 &'-]/g, ' ').replace(/\s+/g, ' ').trim();
  const awardQuery = cleanRecipient.length >= 3 ? cleanRecipient : rawRecipient;

  // Wave 2: cap Form 4 XML concurrency to 3 (+1 companyfacts +1 USAspending = <=5 outbound sockets).
  const [parsedBatches, fundamentals, usaRes] = await Promise.all([
    mapConcurrent(form4Jobs, 3, async (job) => {
      const r = await fetchText(job.xmlUrl, { headers: { 'user-agent': SEC_UA }, timeoutMs: 7000, maxBytes: 400_000, cfCacheTtl: 600, retries: 0, requireFull200:true });
      if (!r.ok) return null;
      try { return parseOwnershipRows(r.text, company.cik, job); }
      catch { return null; }
    }),
    fetchSecXbrlFundamentals(resolved.cik, latestAnnualFiling),
    awardQuery.length >= 3
      ? fetchJson('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
          method: 'POST',
          timeoutMs: 6500,
          requireFull200: true,
          jsonBody: {
            fields: ['Award ID', 'Recipient Name', 'Award Amount', 'Awarding Agency', 'Start Date'],
            filters: {
              recipient_search_text: [awardQuery],
              award_type_codes: ['A', 'B', 'C', 'D'],
              time_period: [{ start_date: oneYearAgo, end_date: todayIso }],
            },
            sort: 'Award Amount',
            order: 'desc',
            limit: 5,
            page: 1,
          },
        })
      : Promise.resolve({ skipped: true }),
  ]);

  const validBatches = parsedBatches.filter(Array.isArray);
  const missing = form4Jobs.length - validBatches.length + missingDocuments;
  const amendments = form4Jobs.filter((job, i) => job.form.endsWith('/A') && Array.isArray(parsedBatches[i])).length;
  const allTrades = validBatches.flat();
  const rawTxFilter = String(transactionType || '').trim().toLowerCase();
  const mappedCode = /^[a-z]$/.test(rawTxFilter) ? rawTxFilter.toUpperCase()
    : Object.hasOwn(TX_ENUM_ALIASES, rawTxFilter) ? TX_ENUM_ALIASES[rawTxFilter] : '';
  const spacedFilter = rawTxFilter.replaceAll('_', ' ');
  const insiderTrades = rawTxFilter
    ? allTrades.filter((t) => mappedCode
      ? t.transaction_code === mappedCode
      : t.transaction_type.toLowerCase().includes(spacedFilter))
    : allTrades;

  const nonDeriv = allTrades.filter((t) => t.table === 'non_derivative');
  const buys = nonDeriv.filter((t) => t.transaction_code === 'P');
  const sells = nonDeriv.filter((t) => t.transaction_code === 'S');
  const noiseCount = allTrades.length - buys.length - sells.length;
  const buyUsd = dollars(buys.reduce((sum, t) => sum + t[preciseUsd], 0n));
  const sellUsd = dollars(sells.reduce((sum, t) => sum + t[preciseUsd], 0n));
  for (const t of allTrades) delete t[preciseUsd];
  // A joint filing does not identify a purchaser for every row. Do not assign
  // amounts to every named party or infer a cluster from an amended report.
  const singleOwnerCount = rows => new Set(rows.filter(t => t.reporting_owner_names.length === 1)
    .map(t => t.name.toLowerCase())).size;
  const uniqueBuyers = singleOwnerCount(buys);
  const uniqueSellers = singleOwnerCount(sells);
  const joint = [...buys, ...sells].some(t => t.reporting_owner_names.length > 1);
  const review = Boolean(missing || amendments || joint);
  const clusterBuySignal = !review && uniqueBuyers >= 2 && buyUsd >= 50_000;

  const federalContracts = federalAwardMatches(usaRes);
  const awardsUnavailable = federalContracts.status === 'unavailable';
  const partial = Boolean(missing || fundamentals.status !== 'ok' || awardsUnavailable);

  const item402Risk = recent8k.some((e) => e.is_accounting_nuke);
  const bullFlags = [];
  const riskFlags = [];
  let score = 62;

  if (missing) riskFlags.push('INSIDER_FILINGS_INCOMPLETE');
  if (fundamentals.status !== 'ok') riskFlags.push('SEC_XBRL_UNAVAILABLE');
  if (awardsUnavailable) riskFlags.push('USASPENDING_UNAVAILABLE');
  if (amendments) riskFlags.push('AMENDMENTS_NOT_RECONCILED');
  if (joint) riskFlags.push('JOINT_REPORTING_OWNERS');
  const formLabel = buys.every(t => t.form_type === '4') ? 'FORM4' : 'OWNERSHIP';
  if (clusterBuySignal) { bullFlags.push(`${formLabel}_CODE_P_CLUSTER (${uniqueBuyers} insiders, $${buyUsd})`); score += 22; }
  else if (!review && buyUsd >= 25_000) { bullFlags.push(`${formLabel}_CODE_P_PURCHASE ($${buyUsd})`); score += 12; }
  if (activist13.some((a) => a.form.includes('13D'))) { bullFlags.push('ACTIVIST_13D_PRESENT'); score += 8; }

  if (item402Risk) { riskFlags.push('SEVERE_8K_RESTATEMENT_DELISTING_OR_BANKRUPTCY_ITEM'); score -= 45; }
  if (!review && sellUsd > buyUsd * 3 && sellUsd >= 5_000_000 && uniqueSellers >= 2) { riskFlags.push(`MULTI_INSIDER_CODE_S_SALES ($${sellUsd})`); score -= 12; }
  else if (!review && sellUsd > 0 && buyUsd === 0) { riskFlags.push(`ROUTINE_INSIDER_SELLING ($${sellUsd})`); score -= 4; }
  if (recent8k.filter((e) => e.items.includes('5.02')).length >= 3) { riskFlags.push('NOTE_MULTIPLE_8K_502_OFFICER_FILINGS'); score -= 3; }
  if (fundamentals?.xbrl_data_stale) {
    riskFlags.push(`XBRL_DATA_LAGS_LATEST_FILING (XBRL ${fundamentals.period_end} vs ${fundamentals.latest_annual_filing_form} ${fundamentals.latest_annual_report_date})`);
  }

  const signalScore = clampInt(score, 60, 0, 100);
  const verdict = (item402Risk || signalScore < 35)
    ? 'AVOID'
    : (clusterBuySignal || signalScore >= 75) ? 'INVESTIGATE'
      : signalScore >= 55 ? 'CLEAR'
        : 'WATCH';

  return {
    provider: 'ultrathink-labs',
    engine: engineName,
    ...(partial ? {partial:true} : {}),
    verdict: (review || partial) && verdict!=='AVOID' ? 'REVIEW' : verdict,
    signal_score: signalScore,
    company,
    fundamentals,
    cluster_summary: {
      filings_parsed: validBatches.length,
      filings_unavailable: missing,
      filing_limit: safeLimit,
      filings_with_amendments: amendments,
      transactions_parsed: allTrades.length,
      transactions_returned: insiderTrades.length,
      totals_scope: 'All parsed filings before transaction filtering. Each side rounds once after summing unrounded products. Amendments can repeat transactions. Owner counts use names on single-owner filings only.',
      scope: 'Non-derivative P/S codes include open market and private transactions. Legacy open_market fields cover both. Amounts reflect parsed filings only.',
      open_market_buy_count: buys.length,
      open_market_sell_count: sells.length,
      open_market_buy_usd: buyUsd,
      open_market_sell_usd: sellUsd,
      net_insider_usd: round(buyUsd - sellUsd, 2),
      insider_buy_sell_ratio: (buyUsd + sellUsd) > 0 ? round(buyUsd / (buyUsd + sellUsd), 4) : null,
      unique_buyers: uniqueBuyers,
      unique_sellers: uniqueSellers,
      cluster_buy_signal: clusterBuySignal,
      noise_transactions_filtered: noiseCount,
      derivative_transactions_count: allTrades.length - nonDeriv.length,
    },
    insider_trades: insiderTrades,
    recent_8k_events: recent8k,
    item_402_restatement_risk: item402Risk,
    activist_13d_13g: activist13,
    federal_contracts_12m: federalContracts,
    bull_flags: bullFlags,
    risk_flags: riskFlags,
    sources_checked: [
      'sec_edgar_submissions',
      missing ? 'sec_edgar_form4_unavailable' : 'sec_edgar_form4_xml',
      fundamentals.status === 'ok' ? 'sec_xbrl_companyfacts' : 'sec_xbrl_unavailable',
      federalContracts.status === 'ok' ? 'usaspending_awards' : federalContracts.status === 'not_applicable' ? 'usaspending_not_applicable' : 'usaspending_unavailable',
    ],
  };
}

function quoteNumber(value) {
  if (typeof value === 'string' && !/^\d*\.?\d+$/.test(value.trim())) return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function bookLevels(rows, ascending) {
  // An empty side is genuine depth information. Dropping bad rows would invent a new best price.
  return rows.map(row => {
    const price = quoteNumber(row?.price);
    const size = quoteNumber(row?.size);
    if (!completeRecord(row) || !(price > 0 && price < 1 && size > 0 && size <= Number.MAX_SAFE_INTEGER)) {
      marketUnavailable('Invalid Polymarket orderbook level.');
    }
    return { price, size };
  }).sort((a, b) => ascending ? a.price - b.price : b.price - a.price);
}

// The size is cash spent at asks or proceeds at bids. Keep unrounded values for depth and fee decisions.
function walkBook(levels, sizeUsd) {
  let remaining = sizeUsd;
  let contracts = 0;
  let feeWeight = 0;
  for (const { price, size } of levels) {
    const value = Math.min(remaining, price * size);
    contracts += value / price;
    feeWeight += value * (1 - price);
    remaining -= value;
    if (remaining <= 0) break;
  }
  const filled = sizeUsd - remaining;
  return { contracts, filled, vwap: contracts ? filled / contracts : null, full: remaining <= 1e-9, feeWeight };
}

function slippageCurve(levels, midpoint, buy) {
  return ORDER_SIZES_USD.map(size => {
    const fill = walkBook(levels, size);
    const slippage = fill.vwap && midpoint ? (fill.vwap - midpoint) / midpoint : null;
    return {
      size_usd: size,
      vwap: fill.vwap === null ? null : round(fill.vwap, 4),
      slippage_bps: slippage === null ? null : Math.round(slippage * (buy ? 10_000 : -10_000)),
      fillable_pct: fill.full ? 100 : Math.min(99.99, round(fill.filled / size * 100, 2)),
      contracts: round(fill.contracts, 6), full_fill: fill.full,
    };
  });
}

function summarizeClobBook(tokenId, rawBook, baseFeeBps) {
  const bids = bookLevels(rawBook?.bids, false);
  const asks = bookLevels(rawBook?.asks, true);
  const bestBid = bids[0]?.price ?? null;
  const bestAsk = asks[0]?.price ?? null;
  const twoSided = bestBid !== null && bestAsk !== null && bestBid < bestAsk;
  const midpoint = twoSided ? (bestBid + bestAsk) / 2 : null;
  const depth = rows => round(rows.reduce((s, r) => s + r.price * r.size, 0), 2);
  const bidDepth = depth(bids);
  const askDepth = depth(asks);
  const summary = {
    token_id: String(tokenId || ''),
    best_bid: bestBid,
    best_ask: bestAsk,
    midpoint: twoSided ? round(midpoint, 6) : null,
    spread_cents: twoSided ? round((bestAsk - bestBid) * 100, 2) : null,
    spread_bps: twoSided ? Math.round((bestAsk - bestBid) / midpoint * 10_000) : null,
    base_fee_bps: baseFeeBps,
    dynamic_taker_fee_bps: twoSided && baseFeeBps !== null ? Math.round(baseFeeBps * midpoint * (1 - midpoint)) : null,
    total_bid_depth_usd: bidDepth,
    total_ask_depth_usd: askDepth,
    top5_bid_depth_usd: depth(bids.slice(0, 5)),
    top5_ask_depth_usd: depth(asks.slice(0, 5)),
    orderbook_imbalance: bidDepth + askDepth > 0 ? round((bidDepth - askDepth) / (bidDepth + askDepth), 4) : 0,
    buy_slippage: slippageCurve(asks, midpoint, true),
    sell_slippage: slippageCurve(bids, midpoint, false),
  };
  return { summary, bids, asks };
}

const COMPARISON_USD = 100;
function compareSide(book, kalshi, buyPoly, baseFeeBps) {
  const levels = buyPoly ? book.asks : book.bids;
  const price = buyPoly ? kalshi.yes_bid : kalshi.yes_ask;
  const size = buyPoly ? kalshi.yes_bid_size : kalshi.yes_ask_size;
  const fill = walkBook(levels, COMPARISON_USD);
  const spread = p => (buyPoly ? price - p : p - price) * 10_000;
  const quote = {
    direction: buyPoly ? 'BUY_POLYMARKET_YES_SELL_KALSHI_YES' : 'BUY_KALSHI_YES_SELL_POLYMARKET_YES',
    polymarket_notional_usd: COMPARISON_USD,
    top_of_book_gross_spread_bps: Math.round(spread(levels[0].price)),
    polymarket_vwap: round(fill.vwap, 6),
    contracts: round(fill.contracts, 6),
    kalshi_displayed_contracts: size,
    depth_confirmed: false,
    indicative_gross_spread_bps: null,
    indicative_net_edge_bps: null,
    polymarket_est_taker_fee_bps: null,
    kalshi_est_taker_fee_bps: null,
  };
  if (!fill.full) return { ...quote, status: 'INSUFFICIENT_POLYMARKET_DEPTH' };
  if (size === null) return { ...quote, status: 'UNKNOWN_KALSHI_DEPTH' };
  if (size < fill.contracts) return { ...quote, status: 'INSUFFICIENT_KALSHI_DEPTH' };
  quote.depth_confirmed = true;
  quote.indicative_gross_spread_bps = Math.round(spread(fill.vwap));
  if (baseFeeBps === null) return { ...quote, status: 'UNKNOWN_POLYMARKET_FEE' };
  // Fee estimates per contract. Apply p*(1-p) separately at each actual Polymarket fill.
  // Kalshi default taker schedule assumes a multiplier of 1. Series exceptions and settlement terms remain unverified.
  const polyFee = Math.ceil(baseFeeBps * fill.feeWeight / fill.contracts);
  const kalshiFee = Math.ceil(700 * price * (1 - price));
  return {
    ...quote, status: 'INDICATIVE', polymarket_est_taker_fee_bps: polyFee, kalshi_est_taker_fee_bps: kalshiFee,
    indicative_net_edge_bps: quote.indicative_gross_spread_bps - polyFee - kalshiFee,
  };
}

function compareVenues(book, noBook, kalshi, baseFeeBps, outcomes) {
  const result = {
    ...kalshi,
    indicative_direction: null, top_of_book_gross_spread_bps: null,
    indicative_gross_spread_bps: null, indicative_net_edge_bps: null, comparisons: [],
    // Retain the prior response keys but never market a title match as execution evidence.
    executable_direction: null, executable_gross_spread_bps: null, polymarket_exec_fee_bps: null,
    kalshi_est_taker_fee_bps: null, executable_net_edge_bps: null,
    net_arb_edge_after_fees_bps: kalshi.matched ? 0 : null,
    executable_arbitrage_detected: false, resolution_rules_verified: false, fee_schedule_verified: false,
    caveat: 'Indicative comparison only. Same-quantity estimates use a $100 Polymarket fill and displayed Kalshi size at its best price. Settlement terms, simultaneous fills and series-specific fees are unverified.',
  };
  if (!kalshi.matched) return { ...result, comparison_status: 'NO_COMPARABLE_MARKET' };
  if (outcomes.length !== 2 || outcomes.map(x => String(x).toLowerCase()).join('/') !== 'yes/no') {
    return { ...result, comparison_status: 'OUTCOME_LABELS_DIFFER' };
  }
  if (!book.summary.midpoint || !noBook.midpoint || !kalshi.yes_ask || !kalshi.yes_bid || kalshi.yes_bid >= kalshi.yes_ask) {
    return { ...result, comparison_status: 'INVALID_OR_ONE_SIDED_BOOK' };
  }
  result.comparisons = [true, false].map(buy => compareSide(book, kalshi, buy, baseFeeBps));
  // Show the full-depth economics of the apparent headline cross, even when the opposite loss is smaller.
  const primary = result.comparisons.reduce((a, b) => a.top_of_book_gross_spread_bps >= b.top_of_book_gross_spread_bps ? a : b);
  result.top_of_book_gross_spread_bps = primary.top_of_book_gross_spread_bps;
  return {
    ...result, comparison_status: primary.status,
    indicative_direction: primary.depth_confirmed ? primary.direction : null,
    indicative_gross_spread_bps: primary.indicative_gross_spread_bps,
    indicative_net_edge_bps: primary.indicative_net_edge_bps,
    kalshi_est_taker_fee_bps: primary.kalshi_est_taker_fee_bps,
  };
}


const PURE_PRINTABLE_ASCII_RE = /^[\x20-\x7e]*$/;
function normalizedTitle(s) {
  // Keep all numbers, operators, negations, and date punctuation. A fuzzy title is not a comparable market.
  if (typeof s !== 'string' || !s) return '';
  let out;
  if (PURE_PRINTABLE_ASCII_RE.test(s)) {
    out = s.toLowerCase().trim();
    if (out.includes('  ')) out = out.replace(/ {2,}/g, ' ');
  } else {
    out = s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
  }
  return out.endsWith('?') ? out.slice(0, -1) : out;
}

export function clearKalshiCache() {
  kalshiCache = { expires: 0, count: 0, byTitle: new Map() };
  deleteL1EdgeKey('kalshi-index-v1');
}

function parseKalshiPrice(dollars, cents) {
  const asDollars = dollars !== undefined && dollars !== null;
  const raw = quoteNumber(asDollars ? dollars : cents);
  const price = raw === null ? null : raw / (asDollars ? 1 : 100);
  return price > 0 && price < 1 ? price : null;
}

const ISO_EXPIRY_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|([+-])(\d{2}):(\d{2}))$/;
function expiryTime(value) {
  // Avoid Date.parse's permissive handling of numbers, local times and calendar rollover.
  if (typeof value !== 'string') return NaN;
  const m = ISO_EXPIRY_RE.exec(value);
  if (!m) return NaN;
  const yr = +m[1], mo = +m[2], dy = +m[3], hr = +m[4], mi = +m[5], sc = +m[6];
  if (yr < 1970 || mo < 1 || mo > 12 || hr > 23 || mi > 59 || sc > 59) return NaN;
  const maxDay = mo === 2 && ((yr % 4 === 0 && yr % 100 !== 0) || yr % 400 === 0) ? 29 : DAYS_IN_MONTH[mo];
  if (dy < 1 || dy > maxDay) return NaN;
  const ms = m[7] ? +m[7].slice(0, 3).padEnd(3, '0') : 0;
  let utc = Date.UTC(yr, mo - 1, dy, hr, mi, sc, ms);
  if (m[8] !== 'Z') {
    const tzH = +m[10], tzM = +m[11];
    if (tzH > 23 || tzM > 59) return NaN;
    const offMs = (tzH * 60 + tzM) * 60_000;
    utc += m[9] === '+' ? -offMs : offMs;
  }
  return Number.isFinite(utc) ? utc : NaN;
}

async function fetchKalshiCompactIndex() {
  const r = await fetchJson('https://api.elections.kalshi.com/trade-api/v2/events?limit=50&status=open&with_nested_markets=true', { requireFull200: true, timeoutMs: 6500, maxBytes: 3_500_000, retries: 0, cfCacheTtl: 45 });
  if (!completeJson(r) || !Array.isArray(r.data?.events)) return null;
  let count = 0;
  const byTitle = new Map();
  for (const ev of r.data.events) {
    if (!completeRecord(ev)) return null;
    if (String(ev.event_ticker || '').startsWith('KXMVE')) continue;
    if (!Array.isArray(ev.markets)) return null;
    for (const m of ev.markets) {
      if (!completeRecord(m) || typeof m.ticker !== 'string' || !m.ticker.trim()) return null;
      if (m.ticker.startsWith('KXMVE')) continue;
      count++;
      if (m.status && !['open', 'active'].includes(m.status)) continue;
      if (m.market_type && m.market_type !== 'binary') continue;
      const mTitle = normalizedTitle(m.title);
      if (!mTitle) continue;
      const closeMs = expiryTime(m.close_time);
      if (!Number.isFinite(closeMs)) continue;
      if (m.subtitle && normalizedTitle(m.subtitle) !== mTitle) continue;
      if (m.yes_sub_title && !['yes', mTitle].includes(normalizedTitle(m.yes_sub_title))) continue;
      if (m.no_sub_title && normalizedTitle(m.no_sub_title) !== 'no') continue;
      let bucket = byTitle.get(mTitle);
      if (!bucket) { bucket = []; byTitle.set(mTitle, bucket); }
      bucket.push({
        closeMs,
        t: m.ticker,
        ti: m.title,
        a: parseKalshiPrice(m.yes_ask_dollars, m.yes_ask),
        b: parseKalshiPrice(m.yes_bid_dollars, m.yes_bid),
        as: quoteNumber(m.yes_ask_size_fp ?? m.yes_ask_size),
        bs: quoteNumber(m.yes_bid_size_fp ?? m.yes_bid_size),
      });
    }
  }
  return { count, entries: [...byTitle.entries()], byTitle };
}

function isValidKalshiIndex(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  if (!Number.isInteger(d.count) || d.count < 0 || !Array.isArray(d.entries)) return false;
  for (let i = 0; i < d.entries.length; i++) {
    const e = d.entries[i];
    if (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== 'string' || !Array.isArray(e[1])) return false;
    for (let j = 0; j < e[1].length; j++) {
      const item = e[1][j];
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      if (!Number.isFinite(item.closeMs) || typeof item.t !== 'string' || !item.t.trim() || typeof item.ti !== 'string') return false;
      if ((item.a !== null && typeof item.a !== 'number') || (item.b !== null && typeof item.b !== 'number')) return false;
      if ((item.as !== null && typeof item.as !== 'number') || (item.bs !== null && typeof item.bs !== 'number')) return false;
    }
  }
  return true;
}

async function fetchKalshiMarkets(shared = false, ctx = null) {
  if (shared) {
    const cached = await runEdgeCached('kalshi-index-v1', 45, async () => {
      const idx = await fetchKalshiCompactIndex();
      return idx ? { count: idx.count, entries: idx.entries } : { partial: true };
    }, ctx, isValidKalshiIndex, { clone: false });
    if (!isValidKalshiIndex(cached?.data)) return null;
    return { expires: Date.now() + KALSHI_CACHE_TTL_MS, count: cached.data.count, byTitle: new Map(cached.data.entries) };
  }
  const idx = await fetchKalshiCompactIndex();
  if (!idx) return null;
  const entry = { expires: Date.now() + KALSHI_CACHE_TTL_MS, count: idx.count, byTitle: idx.byTitle };
  kalshiCache = entry;
  return entry;
}

async function matchKalshiMarket(question, polyYesMid, endMs, shared = false, ctx = null) {
  const empty = {
    status: 'ok', matched: false, ticker: null, title: null, yes_ask: null, yes_bid: null,
    yes_ask_size: null, yes_bid_size: null, prob_diff_bps: null, spread_vs_polymarket_bps: null, similarity_score: 0,
  };
  const now = Date.now();
  let cache = shared ? await fetchKalshiMarkets(true, ctx) : kalshiCache;
  if (!shared && (now >= cache.expires || !cache.count)) {
    // IoContext-safe: each request owns its own fetch I/O context.
    cache = await fetchKalshiMarkets(false, ctx);
  }
  if (!cache) return { ...empty, status: 'unavailable' };
  const title = normalizedTitle(question);
  if (!title || !Number.isFinite(endMs) || endMs <= now) return empty;
  const bucket = cache.byTitle.get(title);
  if (!bucket) return empty;
  let best = null;
  let count = 0;
  for (let i = 0; i < bucket.length; i++) {
    if (bucket[i].closeMs === endMs) {
      best = bucket[i];
      if (++count > 1) return empty;
    }
  }
  if (count !== 1) return empty;
  const ask = best.a;
  const bid = best.b;
  const diff = ask && bid && ask > bid && polyYesMid > 0 && polyYesMid < 1
    ? Math.round(((ask + bid) / 2 - polyYesMid) * 10_000) : null;
  return {
    status: 'ok', matched: true, ticker: String(best.t), title: best.ti,
    yes_ask: ask, yes_bid: bid, prob_diff_bps: diff, spread_vs_polymarket_bps: diff,
    yes_ask_size: best.as,
    yes_bid_size: best.bs,
    similarity_score: 1,
  };
}


const TOPIC_QUERY_REGEX = Object.assign(Object.create(null), {
  ai: /\b(ai|openai|anthropic|chatgpt|claude|gemini|llm|deepmind|xai|artificial intelligence|gpt-?\d|agi)\b/i,
  fed: /\b(fed|federal reserve|fomc|interest rate|powell|rate cut|rate hike)\b/i,
  bitcoin: /\b(bitcoin|btc)\b/i,
  btc: /\b(bitcoin|btc)\b/i,
  ethereum: /\b(ethereum|eth)\b/i,
  eth: /\b(ethereum|eth)\b/i,
});
const SPORTS_NOISE_RE = /\b(atp|wta|nfl|nba|mlb|nhl|ufc|valorant|cs2|dota|counter-strike|premier league|champions league|limoges|wimbledon|roland garros|grand slam|bo3|bo5)\b|\bvs\.?\b/i;

function marketUnavailable(message) {
  const err = new Error(message);
  err.statusCode = 503;
  throw err;
}

const isAsciiWordCode = (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;

function hasWordBoundaryMatch(hayLower, termLower) {
  if (!termLower) return true;
  const startsWord = isAsciiWordCode(termLower.charCodeAt(0));
  const endsWord = isAsciiWordCode(termLower.charCodeAt(termLower.length - 1));
  let pos = 0;
  while ((pos = hayLower.indexOf(termLower, pos)) !== -1) {
    const leftOk = !startsWord || pos === 0 || !isAsciiWordCode(hayLower.charCodeAt(pos - 1));
    const endPos = pos + termLower.length;
    const rightOk = !endsWord || endPos === hayLower.length || !isAsciiWordCode(hayLower.charCodeAt(endPos));
    if (leftOk && rightOk) return true;
    pos += 1;
  }
  return false;
}

function outcomeMetadata(market) {
  const pair = raw => {
    try {
      const parsed = Array.isArray(raw) ? raw.slice() : JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length === 2 ? parsed : [];
    } catch { return []; }
  };
  const clobTokenIds = pair(market.clobTokenIds);
  const outcomes = pair(market.outcomes);
  const gammaPrices = pair(market.outcomePrices).map(quoteNumber);
  const invalid = values => !values.length || values.some(v => typeof v !== 'string' || !v.trim() || v !== v.trim())
    || values[0].toLowerCase() === values[1].toLowerCase();
  if (invalid(clobTokenIds) || invalid(outcomes)) return null;
  if (outcomes[0].toLowerCase() === 'no') {
    outcomes.reverse();
    clobTokenIds.reverse();
    gammaPrices.reverse();
  }
  const binary = outcomes[0].toLowerCase() === 'yes' && outcomes[1].toLowerCase() === 'no';
  return { binary, clobTokenIds, outcomes, gammaPrices };
}

// Broad searches can skip unsuitable listings. Exact ID and slug requests never substitute a different market.
function isBasicEligibleListing(market) {
  return completeRecord(market) && market.active !== false && !market.closed
    && market.acceptingOrders !== false && market.enableOrderBook !== false
    && Boolean(normalizedTitle(market.question));
}

function pickBestAcrossPasses(rows, preds) {
  const now = Date.now();
  let firstUndated = null;
  for (let p = 0; p < preds.length; p++) {
    const pred = preds[p];
    for (let i = 0; i < rows.length; i++) {
      const market = rows[i];
      if (pred && !pred(market)) continue;
      if (!isBasicEligibleListing(market)) continue;
      const dated = expiryTime(market.endDate) > now;
      if (!dated && (market.endDate != null || firstUndated)) continue;
      if (!outcomeMetadata(market)?.binary) continue;
      if (dated) return market;
      firstUndated = market;
    }
  }
  return firstUndated;
}

/**
 * FLAGSHIP 2: /v1/x402/prediction-edge
 */
export async function enginePredictionEdge({ query = '', slug = '', marketId = '', shared = false, ctx = null }) {
  let market = null;
  if (marketId) {
    const r = await fetchJson(`https://gamma-api.polymarket.com/markets/${encodeURIComponent(String(marketId).trim())}`, { requireFull200: true, timeoutMs: 7000, cfCacheTtl: 30 });
    if (r.status !== 404 && (!completeJson(r) || !r.data?.id)) marketUnavailable('Polymarket metadata unavailable.');
    if (r.ok) {
      if ((!Number.isSafeInteger(r.data.id) && typeof r.data.id !== 'string') || String(r.data.id) !== String(marketId).trim()) {
        marketUnavailable('Polymarket returned a different market ID.');
      }
      market = r.data;
    }
  } else if (slug) {
    const r = await fetchJson(`https://gamma-api.polymarket.com/markets?slug=${encodeURIComponent(String(slug).trim())}`, { requireFull200: true, timeoutMs: 7000, cfCacheTtl: 30 });
    if (!completeJson(r) || !Array.isArray(r.data)) marketUnavailable('Polymarket metadata unavailable.');
    const matches = r.data.filter(m => m?.slug === String(slug).trim());
    if (r.data.length && matches.length !== 1) marketUnavailable('Polymarket did not return a unique matching slug.');
    market = matches[0];
  } else {
    const r = await fetchJson('https://gamma-api.polymarket.com/markets?limit=150&active=true&closed=false&order=volume24hr&ascending=false', { requireFull200: true, timeoutMs: 7000, cfCacheTtl: 30 });
    if (!completeJson(r) || !Array.isArray(r.data)) marketUnavailable('Polymarket listings unavailable.');
    if (r.data.length) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) {
        const now = Date.now();
        let datedAny = null, undatedDeep = null, undatedAny = null;
        for (let i = 0; i < r.data.length; i++) {
          const m = r.data[i];
          if (!isBasicEligibleListing(m)) continue;
          const dated = expiryTime(m.endDate) > now;
          if (!dated && m.endDate != null) continue;
          const deep = Number(m.liquidity || 0) > 10_000;
          if (dated) {
            if (!deep && datedAny) continue;
            if (!outcomeMetadata(m)?.binary) continue;
            if (deep) { market = m; break; }
            datedAny = m;
          } else if (!datedAny) {
            if ((!deep && undatedAny) || (deep && undatedDeep)) continue;
            if (!outcomeMetadata(m)?.binary) continue;
            if (deep) undatedDeep = m;
            else if (!undatedAny) undatedAny = m;
          }
        }
        market = market || datedAny || undatedDeep || undatedAny || r.data[0];
      } else if (TOPIC_QUERY_REGEX[q]) {
        const topicRe = TOPIC_QUERY_REGEX[q];
        const nonSports = r.data.filter((m) => m && !SPORTS_NOISE_RE.test(`${m.question || ''} ${m.slug || ''}`));
        market = pickBestAcrossPasses(nonSports, [
          (m) => topicRe.test(String(m.question || '')),
          (m) => topicRe.test(String(m.slug || '')),
        ]);
      } else {
        const terms = q.slice(0, 200).split(/\s+/).filter(Boolean).slice(0, 12);
        market = pickBestAcrossPasses(r.data, [
          (m) => {
            const hay = `${m.question || ''} ${m.slug || ''}`.toLowerCase();
            return terms.every((t) => hasWordBoundaryMatch(hay, t));
          },
          (m) => {
            const hay = `${m.question || ''} ${m.slug || ''} ${m.description || ''}`.toLowerCase();
            return terms.every((t) => hasWordBoundaryMatch(hay, t));
          },
          (m) => {
            const hay = `${m.question || ''} ${m.slug || ''}`.toLowerCase();
            return terms.every((t) => hay.includes(t));
          },
        ]);
      }
      // Fallback: Polymarket Gamma public-search finds active topic markets (e.g. "ai") outside top-150 24h volume
      if (!market && q) {
        const sr = await fetchJson(`https://gamma-api.polymarket.com/public-search?q=${encodeURIComponent(q)}`, { requireFull200: true, timeoutMs: 6000, retries: 0, cfCacheTtl: 60 }).catch(() => ({ ok: false, data: null }));
        if (!completeJson(sr) || !Array.isArray(sr.data?.events)) marketUnavailable('Polymarket search unavailable.');
        if (sr.data.events.length) {
          const candidates = [];
          for (const ev of sr.data.events) {
            if (!completeRecord(ev) || !Array.isArray(ev.markets)) continue;
            for (const m of ev.markets) {
              if (!m || m.closed || m.active === false) continue;
              if (TOPIC_QUERY_REGEX[q] && SPORTS_NOISE_RE.test(`${m.question || ''} ${m.slug || ''}`)) continue;
              candidates.push({ ...m, events: [{ slug: ev.slug || m.slug || '' }] });
            }
          }
          candidates.sort((a, b) => Number(b.liquidity || 0) - Number(a.liquidity || 0));
          const topicMatched = TOPIC_QUERY_REGEX[q]
            ? candidates.filter(m => TOPIC_QUERY_REGEX[q].test(`${m.question || ''} ${m.slug || ''}`))
            : candidates.filter(m => q.split(/\s+/).every(w => `${m.question || ''} ${m.slug || ''}`.toLowerCase().includes(w)));
          market = pickBestAcrossPasses(topicMatched, [null]) || null;
        }
      }
    }
  }
  if (!market) {
    return badRequest(`No active Polymarket market matched "${String(slug || marketId || query || '')}". Try a broader query like "bitcoin", "fed", or omit query for top active market.`);
  }

  const idPresent = (typeof market.id === 'string' && market.id.trim()) || Number.isSafeInteger(market.id);
  if (!completeRecord(market) || !idPresent || !normalizedTitle(market.question)) marketUnavailable('Incomplete Polymarket metadata.');
  if (market.active === false || market.closed || market.acceptingOrders === false || market.enableOrderBook === false) {
    return badRequest('This market is no longer open for orders.');
  }
  const endMs = expiryTime(market.endDate);
  if (market.endDate != null && !Number.isFinite(endMs)) marketUnavailable('Invalid Polymarket close time.');
  if (endMs <= Date.now()) return badRequest('This market has passed its listed end date.');

  const metadata = outcomeMetadata(market);
  if (!metadata) marketUnavailable('Polymarket has no complete pair of CLOB tokens and outcomes.');
  if (!metadata.binary) return badRequest('Choose a binary market with explicit Yes and No outcomes.');
  const { clobTokenIds, outcomes, gammaPrices } = metadata;

  const [yesBookRes, noBookRes, feeRes, kalshiMatch] = await Promise.all([
    fetchJson(`https://clob.polymarket.com/book?token_id=${encodeURIComponent(clobTokenIds[0])}`, { requireFull200: true, timeoutMs: 6000, retries: 0 }),
    fetchJson(`https://clob.polymarket.com/book?token_id=${encodeURIComponent(clobTokenIds[1])}`, { requireFull200: true, timeoutMs: 6000, retries: 0 }),
    fetchJson(`https://clob.polymarket.com/fee-rate?token_id=${encodeURIComponent(clobTokenIds[0])}`, { requireFull200: true, timeoutMs: 4000, retries: 0, cfCacheTtl: 120 }),
    matchKalshiMarket(market.question, gammaPrices[0], endMs, shared, ctx),
  ]);

  const validBook = (r, token) => completeJson(r) && Array.isArray(r.data?.asks) && Array.isArray(r.data?.bids)
    && (r.data.asset_id == null || r.data.asset_id === token);
  const conditions = [market.conditionId, yesBookRes.data?.market, noBookRes.data?.market].filter(id => id != null);
  if (!validBook(yesBookRes, clobTokenIds[0]) || !validBook(noBookRes, clobTokenIds[1]) ||
      conditions.some(id => typeof id !== 'string' || !id.trim() || id.toLowerCase() !== conditions[0].toLowerCase())) {
    marketUnavailable('Polymarket CLOB orderbook unavailable or inconsistent.');
  }
  const rawFee = completeJson(feeRes) ? quoteNumber(feeRes.data?.base_fee) : null;
  const conflictingFee = rawFee !== null && typeof market.feesEnabled === 'boolean' && market.feesEnabled !== (rawFee > 0);
  const baseFeeBps = conflictingFee || rawFee > 10_000 ? null : rawFee ?? (market.feesEnabled === false ? 0 : null);
  const yes = summarizeClobBook(clobTokenIds[0], yesBookRes.data, baseFeeBps);
  const yesBook = yes.summary;
  const noBook = summarizeClobBook(clobTokenIds[1], noBookRes.data, baseFeeBps).summary;
  const daysToRes = Number.isFinite(endMs) ? round((endMs - Date.now()) / 86_400_000, 2) : null;
  const eventSlug = market.events?.[0]?.slug || market.slug || market.id;
  const kalshiEnriched = compareVenues(yes, noBook, kalshiMatch, baseFeeBps, outcomes);
  const riskFlags = [];
  if (daysToRes !== null && daysToRes <= 2) riskFlags.push('NEAR_EXPIRY_RESOLUTION_RISK');
  const books = [yesBook, noBook];
  const crossed = books.some(b => b.best_bid !== null && b.best_ask !== null && b.best_bid >= b.best_ask);
  if (crossed) riskFlags.push('CROSSED_ORDERBOOK');
  const widest = books.reduce((a, b) => b.spread_cents > a.spread_cents ? b : a);
  if (widest.spread_cents > 3) riskFlags.push(`WIDE_SPREAD (${widest.spread_cents}c / ${widest.spread_bps} bps)`);
  const thin = books.flatMap(b => [b.buy_slippage, b.sell_slippage]).some(curve => {
    const fill = curve.find(s => s.size_usd === 1000);
    return !fill?.full_fill || fill.slippage_bps === null || fill.slippage_bps > 250;
  });
  if (thin) riskFlags.push('THIN_1K_ORDERBOOK');
  if (baseFeeBps === null) riskFlags.push('UNKNOWN_POLYMARKET_FEE');
  if (kalshiMatch.matched) {
    riskFlags.push('RESOLUTION_RULES_UNVERIFIED');
    if (kalshiEnriched.comparison_status !== 'INDICATIVE') riskFlags.push(kalshiEnriched.comparison_status);
  }
  const verdict = daysToRes !== null && daysToRes <= 1 ? 'RESOLUTION_RISK'
    : thin || widest.spread_cents > 3 ? 'THIN_BOOK' : 'INDICATIVE';


  return {
    provider: 'ultrathink-labs',
    engine: 'x402-prediction-edge',
    verdict,
    partial: crossed || baseFeeBps === null || kalshiMatch.status !== 'ok',
    market: {
      id: String(market.id || ''),
      slug: String(market.slug || ''),
      event_slug: String(eventSlug),
      question: String(market.question || ''),
      end_date: String(market.endDate || ''),
      days_to_resolution: daysToRes,
      liquidity_usd: round(Number(market.liquidity || 0), 2),
      volume_24h_usd: round(Number(market.volume24hr || 0), 2),
      fees_enabled: baseFeeBps === null ? null : baseFeeBps > 0,
      taker_base_fee_bps: baseFeeBps,
      outcomes,
      gamma_prices: gammaPrices,
      url: `https://polymarket.com/event/${eventSlug}`,
    },
    orderbooks: { yes: yesBook, no: noBook },
    kalshi_cross_venue: kalshiEnriched,
    risk_flags: riskFlags,
    sources_checked: ['polymarket_gamma', 'polymarket_clob_book', baseFeeBps === null ? 'polymarket_fee_unavailable' : rawFee !== null ? 'polymarket_clob_fee_rate' : 'gamma_fees_disabled', kalshiMatch.status === 'ok' ? 'kalshi_events_v2' : 'kalshi_unavailable'],
  };
}

// Resolve the same address and network before an unsigned quote and execution.
export function tokenTarget(chain, address) {
  const evm = /^0x[a-fA-F0-9]{40}$/.test(address);
  const sol = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
  const key = String(chain || '').trim().toLowerCase() || (evm ? 'base' : sol ? 'solana' : '');
  if (!key) return {error:'Invalid token address. Supply a Solana base58 mint or EVM 0x40-hex address.'};
  if (!Object.hasOwn(CHAIN_ID_MAP,key)) return {error:'Unsupported chain. Supported chains: solana, base, ethereum, arbitrum, polygon, bsc.'};
  const cfg = CHAIN_ID_MAP[key];
  if (cfg.canonical === 'solana') {
    if (!sol) return {error:'Invalid Solana base58 mint address.'};
  } else if (!evm) return {error:'Invalid EVM 0x address for chain '+cfg.canonical+'.'};
  return {cfg};
}

// Only fixed reason codes and the HTTP status cross the public diagnostic boundary.
function tokenStatus(response, status, reason = null) {
  const http = response?.status;
  return { status, reason, upstream_status: Number.isInteger(http) && http >= 100 && http <= 599 ? http : null };
}

export class TokenSourceUnavailable extends Error {
  constructor(source, sourceStatus) {
    super(source === 'dexscreener' ? 'DEX liquidity data unavailable or inconsistent for the selected token.'
      : 'Token intelligence unavailable. No matching sources.');
    this.name = 'TokenSourceUnavailable';
    this.statusCode = 503;
    this.code = 'TOKEN_SOURCE_UNAVAILABLE';
    this.source = source;
    this.source_status = sourceStatus;
  }
}

function tokenResponseIssue(response) {
  if (!response.status) return 'NETWORK_ERROR';
  if (response.status === 429) return 'RATE_LIMITED';
  if (response.status === 401 || response.status === 403) return 'ACCESS_DENIED';
  if (response.status === 206) return 'INCOMPLETE_RESPONSE';
  if (response.status !== 200) return 'HTTP_ERROR';
  if (!response.ok) return response.error === 'Invalid JSON upstream' ? 'INVALID_JSON' : 'INCOMPLETE_RESPONSE';
  const data = response.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'INVALID_RESPONSE';
  if (data.partial || data.incomplete || data.truncated || data.complete === false) return 'INCOMPLETE_RESPONSE';
  return completeRecord(data) ? null : 'UPSTREAM_ERROR';
}

// GoPlus reports application failures inside HTTP 200. Only documented reason
// categories cross the diagnostic boundary, never its message or arbitrary codes.
// https://docs.gopluslabs.io/reference/api-status-code
const GOPLUS_FAILURES = new Map([
  [2, 'PARTIAL_RESULT'],
  [2004, 'INVALID_ADDRESS'],
  [2018, 'UNSUPPORTED_CHAIN'],
  [2020, 'NOT_CONTRACT'],
  [2021, 'NO_INFORMATION'],
  [2022, 'UNSUPPORTED_CHAIN'],
  [4023, 'ACCESS_DENIED'],
  [4029, 'RATE_LIMITED'],
  [5000, 'PROVIDER_ERROR'],
]);

function goPlusRecord(value, flag = false) {
  return completeRecord(value)
    && ['complete', 'ok', 'success'].every(k => !Object.hasOwn(value, k) || value[k] === true)
    && (!Object.hasOwn(value, 'code') || value.code === 1)
    && (value.message == null || (typeof value.message === 'string' && /^(ok|success)?$/i.test(value.message.trim())))
    && (flag ? knownFlag(value.status) : !Object.hasOwn(value, 'status') || value.status === 200 ||
      (typeof value.status === 'string' && /^(ok|success|200)$/i.test(value.status.trim())));
}

function solFlag(row) {
  return goPlusRecord(row, true) ? row.status : null;
}

function goPlusEvidence(response, matches, isSol) {
  const missing = (reason, status = 'unavailable') => ({ status: tokenStatus(response, status, reason) });
  // HTTP denials and truncated bodies take precedence over any JSON content.
  if (response.ok && response.status === 200) {
    const raw = response.data?.code;
    const failure = GOPLUS_FAILURES.get(typeof raw === 'string' && /^([1-9]\d{3}|2)$/.test(raw) ? Number(raw) : raw);
    if (failure) return missing(failure);
  }
  const issue = tokenResponseIssue(response);
  if (issue) return missing(issue);
  const { code, result } = response.data;
  if (code !== 1) return missing(code == null ? 'INVALID_RESPONSE' : 'UPSTREAM_ERROR');
  if (!goPlusRecord(response.data)) return missing('UPSTREAM_ERROR');
  if (!goPlusRecord(result)) return missing('INVALID_RESPONSE');
  const keys = Object.keys(result);
  if (!keys.length) return missing('NO_RECORD', 'empty');
  if (keys.length !== 1 || !matches(keys[0])) return missing('IDENTITY_MISMATCH');
  const gp = result[keys[0]];
  if (!goPlusRecord(gp) || !Object.keys(gp).length) return missing('INVALID_RECORD');
  if (gp.address != null && !matches(gp.address)) return missing('IDENTITY_MISMATCH');

  // GoPlus reports EVM tax fractions and Solana fee basis points. Legacy mints can have an empty fee object.
  const fee = gp.transfer_fee;
  const noFee = goPlusRecord(fee) && !Object.keys(fee).length;
  const solBps = noFee ? 0 : quoteNumber(fee?.current_fee_rate?.fee_basis_points);
  const validSolFee = noFee || (goPlusRecord(fee) && goPlusRecord(fee.current_fee_rate)
    && Number.isInteger(solBps) && solBps <= 10_000);
  const validTax = n => quoteNumber(n) !== null && Number(n) <= 1;
  const taxesKnown = isSol ? validSolFee : validTax(gp.buy_tax) && validTax(gp.sell_tax);
  const taxPct = n => isSol ? (validSolFee ? round(solBps / 100, 2) : null)
    : validTax(n) ? round(Number(n) * 100, 2) : null;
  const flags = isSol ? [gp.mintable, gp.freezable, gp.closable].map(solFlag)
    : [gp.is_honeypot, gp.is_mintable, gp.is_blacklisted, gp.transfer_pausable];
  const contractKnown = flags.every(knownFlag);
  const reason = !contractKnown && !taxesKnown ? 'INCOMPLETE_CONTRACT_AND_FEES'
    : !contractKnown ? 'INCOMPLETE_CONTRACT' : !taxesKnown ? 'INCOMPLETE_FEES' : null;
  return {
    status: tokenStatus(response, reason ? 'partial' : 'ok', reason), gp, contractKnown, taxesKnown,
    buyTaxPct: taxPct(gp.buy_tax), sellTaxPct: taxPct(gp.sell_tax),
  };
}

function knownFlag(value) {
  return ['0', '1', 0, 1].includes(value);
}

function rugCheckStatus(response, matches, isSol) {
  if (!isSol) return tokenStatus(null, 'not_applicable');
  if (response.status === 404) return tokenStatus(response, 'empty', 'NO_RECORD');
  const issue = tokenResponseIssue(response);
  if (issue) return tokenStatus(response, 'unavailable', issue);
  if (response.data.mint != null && !matches(response.data.mint)) return tokenStatus(response, 'unavailable', 'IDENTITY_MISMATCH');
  if (!Number.isFinite(response.data.score) || response.data.score < 0) return tokenStatus(response, 'unavailable', 'INVALID_SCORE');
  return tokenStatus(response, 'ok');
}

// A confirmed empty result is different from a failed lookup, a bad row or a mismatched token.
function dexPairs(response, chain, matches, sourceStatus) {
  const fail = reason => {
    sourceStatus.dexscreener = tokenStatus(response, 'unavailable', reason);
    throw new TokenSourceUnavailable('dexscreener', sourceStatus);
  };
  const issue = tokenResponseIssue(response);
  if (issue) fail(issue);
  const rows = response.data.pairs;
  if (rows !== null && !Array.isArray(rows)) fail('INVALID_RESPONSE');
  const pairs = [];
  const ids = new Set();
  let sameChain = false;
  let badLiquidity = false;
  for (const row of rows ?? []) {
    if (!completeRecord(row) || typeof row.chainId !== 'string' || !row.chainId.trim() ||
        row.chainId !== row.chainId.trim()) fail('INVALID_PAIR');
    if (row.chainId.toLowerCase() !== chain) continue;
    sameChain = true;
    const tokens = [row.baseToken, row.quoteToken].filter(t => t != null);
    if (!tokens.length || tokens.some(t => !completeRecord(t) || typeof t.address !== 'string' || !t.address.trim())) fail('INVALID_PAIR');
    if (!tokens.some(t => matches(t.address))) continue;
    if (row.liquidity == null || (completeRecord(row.liquidity) && row.liquidity.usd == null)) {
      // Skip unfunded/dust pools that omit liquidity.usd when valid liquid pools exist on-chain.
      badLiquidity = true;
      continue;
    }
    if (!completeRecord(row.liquidity) || quoteNumber(row.liquidity.usd) === null ||
        Number(row.liquidity.usd) > Number.MAX_SAFE_INTEGER) fail('INVALID_LIQUIDITY');
    if (row.pairAddress != null) {
      if (typeof row.pairAddress !== 'string' || !row.pairAddress.trim() || row.pairAddress !== row.pairAddress.trim()) fail('INVALID_POOL_ID');
      const id = chain === 'solana' ? row.pairAddress : row.pairAddress.toLowerCase();
      if (ids.has(id)) fail('DUPLICATE_POOL');
      ids.add(id);
    }
    pairs.push(row);
  }
  if (!pairs.length && badLiquidity) fail('INVALID_LIQUIDITY');
  if (sameChain && !pairs.length) fail('IDENTITY_MISMATCH');
  pairs.sort((a, b) => Number(b.liquidity.usd) - Number(a.liquidity.usd));
  const topPools = pairs.slice(0, 10);
  const liquidity = poolTotal(topPools, p => p.liquidity.usd);
  if (liquidity === null) fail('INVALID_LIQUIDITY');
  sourceStatus.dexscreener = pairs.length ? tokenStatus(response, 'ok') : tokenStatus(response, 'empty', 'NO_PAIRS_ON_CHAIN');
  return { pairs, topPools, liquidity };
}

// Missing activity fields are not proof of zero volume or zero trades.
function poolTotal(pairs, read, count = false) {
  let total = 0;
  for (const pair of pairs) {
    const value = quoteNumber(read(pair));
    if (value === null || (count && !Number.isSafeInteger(value))) return null;
    total += value;
    if (total > Number.MAX_SAFE_INTEGER) return null;
  }
  return total;
}

/**
 * FLAGSHIP 3: /v1/x402/token-verdict
 */
export async function engineTokenVerdict({ chain = '', address = '', shared = false, allowProviderStale = false, ctx = null, goplusToken = '' }) {
  const addr = String(address || '').trim();
  if (!addr) return badRequest('Supply a token address (Solana base58 mint or EVM 0x40-hex address).');
  const {cfg:chainCfg,error} = tokenTarget(chain, addr);
  if (error) return badRequest(error);
  const isSol = chainCfg.canonical === 'solana';
  const lookupAddr = isSol ? addr : addr.toLowerCase();
  // Network and address are both part of identity. Solana mints are case-sensitive.
  const matches = value => typeof value === 'string' && (isSol ? value : value.toLowerCase()) === lookupAddr;
  const gpHeaders = goplusToken ? { authorization: `Bearer ${goplusToken}` } : undefined;
  const fetchGoPlus = () => fetchJson(`https://api.gopluslabs.io/api/v1/${chainCfg.goplusPath}?contract_addresses=${encodeURIComponent(lookupAddr)}`, {
    headers: gpHeaders, requireFull200: true, timeoutMs: 6500, retries: 0, redirect: 'manual',
  });
  const fetchDex = () => fetchJson(`https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(addr)}`, { requireFull200: true, timeoutMs: 6500, cfCacheTtl: 60 });
  const fetchRug = () => isSol
    ? fetchJson(`https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(addr)}/report/summary`, { requireFull200: true, timeoutMs: 5500, cfCacheTtl: 60 })
    : Promise.resolve({ ok: false, data: null });

  const unwrapCached = (entry) => (entry?.data?.__raw ? entry.data.__raw : entry?.data);
  const staleSources = [];
  const providerCacheOpts = allowProviderStale ? { staleIfErrorSec: 86400, staleRetryCooldownMs: 0, clone: false } : { clone: false };
  const isTransientStatus = (status) => status === 429 || status >= 500 || status === 0;
  const fetchGoPlusShared = async () => {
    const GP_DEGRADED = Symbol('gp_degraded');
    try {
      const entry = await runEdgeCached(`gp-v1:${chainCfg.canonical}:${lookupAddr}`, 180, async () => {
        const gpBackoff = goplusBackoffByChain.get(chainCfg.canonical);
        if (gpBackoff && Date.now() < gpBackoff.until) {
          const raw = { ok: false, status: 429, data: { code: 4029, message: 'GoPlus rate-limit backoff active' } };
          if (allowProviderStale) {
            const err = new Error('GoPlus backoff');
            err[GP_DEGRADED] = raw;
            throw err;
          }
          return { partial: true, __raw: raw };
        }
        const res = await fetchGoPlus();
        const parsed = goPlusEvidence(res, matches, isSol);
        const gpCode = Number(res?.data?.code);
        if (res?.status === 429 || gpCode === 4029 || gpCode === 402) {
          const strikes = Math.min((gpBackoff?.strikes || 0) + 1, 4);
          const capMs = Math.min(60_000, 10_000 * (1 << (strikes - 1)));
          if (!goplusBackoffByChain.has(chainCfg.canonical) && goplusBackoffByChain.size >= 16) {
            goplusBackoffByChain.delete(goplusBackoffByChain.keys().next().value);
          }
          goplusBackoffByChain.set(chainCfg.canonical, {
            strikes,
            until: Date.now() + Math.max(1_000, Math.floor(Math.random() * capMs)),
          });
        }
        if (parsed.status.status === 'ok') {
          goplusBackoffByChain.delete(chainCfg.canonical);
          return { ok: true, status: 200, data: res.data };
        }
        if (allowProviderStale && (isTransientStatus(res?.status) || gpCode === 4029 || gpCode === 402 || gpCode === 5000)) {
          const err = new Error('GoPlus transient limit');
          err[GP_DEGRADED] = res;
          throw err;
        }
        return { partial: true, __raw: res };
      }, ctx, null, providerCacheOpts);
      if (entry?.stale || entry?.cacheStatus === 'STALE-IF-ERROR') staleSources.push('goplus');
      return unwrapCached(entry);
    } catch (err) {
      if (err && Object.prototype.hasOwnProperty.call(err, GP_DEGRADED)) return err[GP_DEGRADED];
      throw err;
    }
  };
  const fetchDexShared = async () => {
    const DEX_DEGRADED = Symbol('dex_degraded');
    try {
      const entry = await runEdgeCached(`dex-v1:${chainCfg.dexChain}:${lookupAddr}`, 90, async () => {
        const res = await fetchDex();
        if (allowProviderStale && isTransientStatus(res?.status)) {
          const err = new Error('DexScreener transient error');
          err[DEX_DEGRADED] = res;
          throw err;
        }
        if (!completeJson(res) || !Array.isArray(res.data?.pairs)) return { partial: true, __raw: res };
        try {
          // Validate row integrity before caching so corrupted HTTP 200 payloads can never poison L1/L2.
          dexPairs(res, chainCfg.dexChain, matches, {});
          return { ok: true, status: 200, data: res.data };
        } catch {
          return { partial: true, __raw: res };
        }
      }, ctx, null, providerCacheOpts);
      if (entry?.stale || entry?.cacheStatus === 'STALE-IF-ERROR') staleSources.push('dexscreener');
      return unwrapCached(entry);
    } catch (err) {
      if (err && Object.prototype.hasOwnProperty.call(err, DEX_DEGRADED)) return err[DEX_DEGRADED];
      throw err;
    }
  };
  const fetchRugShared = async () => {
    if (!isSol) return { ok: false, data: null };
    const RC_DEGRADED = Symbol('rc_degraded');
    try {
      const entry = await runEdgeCached(`rc-v1:${lookupAddr}`, 180, async () => {
        const res = await fetchRug();
        if (rugCheckStatus(res, matches, true).status === 'ok') {
          return { ok: true, status: 200, data: res.data };
        }
        if (allowProviderStale && isTransientStatus(res?.status)) {
          const err = new Error('RugCheck transient error');
          err[RC_DEGRADED] = res;
          throw err;
        }
        return { partial: true, __raw: res };
      }, ctx, null, providerCacheOpts);
      if (entry?.stale || entry?.cacheStatus === 'STALE-IF-ERROR') staleSources.push('rugcheck');
      return unwrapCached(entry);
    } catch (err) {
      if (err && Object.prototype.hasOwnProperty.call(err, RC_DEGRADED)) return err[RC_DEGRADED];
      throw err;
    }
  };
  const [gpRes, dexRes, rcRes] = shared ? await Promise.all([
    fetchGoPlusShared(),
    fetchDexShared(),
    fetchRugShared(),
  ]) : await Promise.all([
    // Only the validated verdict is cacheable. HTTP 200 can also be a quota or partial response.
    fetchGoPlus(),
    fetchDex(),
    fetchRug(),
  ]);

  const { status: gpStatus, gp, contractKnown = false, taxesKnown = false, buyTaxPct = null, sellTaxPct = null }
    = goPlusEvidence(gpRes, matches, isSol);
  const rcStatus = rugCheckStatus(rcRes, matches, isSol);
  const sourceStatus = { goplus: gpStatus, rugcheck: rcStatus };
  const { pairs, topPools, liquidity } = dexPairs(dexRes, chainCfg.dexChain, matches, sourceStatus);
  const gpHasData = Boolean(gp);
  const rcHasData = rcStatus.status === 'ok';
  const gpCovered = gpStatus.status === 'ok' || (isSol && rcHasData && gpStatus.status === 'empty');
  const partial = !gpCovered || (isSol && !rcHasData);
  if (!gpHasData && !rcHasData && !pairs.length) {
    if (gpStatus.status === 'unavailable') throw new TokenSourceUnavailable('goplus', sourceStatus);
    if (rcStatus.status === 'unavailable') throw new TokenSourceUnavailable('rugcheck', sourceStatus);
    return { ...badRequest('Token not found on the selected chain. Verify the contract address and chain.'), source_status: sourceStatus };
  }

  const topPair = pairs[0] || {};
  // Prices and FDV belong only to the base token. An optional missing field on one pool need not erase others.
  const basePairs = pairs.filter(p => matches(p.baseToken?.address));
  const label = (...values) => values.find(v => typeof v === 'string' && v.trim())?.trim() || '';
  const isKnownUsdStable = KNOWN_USD_STABLECOINS.has(chainCfg.canonical + ':' + lookupAddr);
  const resolvedPriceUsd = basePairs.map(p => quoteNumber(p.priceUsd)).find(n => n !== null) ?? null;
  const fdv = basePairs.map(p => quoteNumber(p.fdv)).find(n => n !== null && n <= Number.MAX_SAFE_INTEGER) ?? null;
  const resolvedFdvUsd = fdv === null ? null : round(fdv, 2);

  const totalLiq = round(liquidity, 2);
  const volume = poolTotal(topPools, p => p.volume?.h24);
  const vol24h = volume === null ? null : round(volume, 2);
  const oldestTs = pairs.reduce((min, p) => {
    const ts = quoteNumber(p.pairCreatedAt);
    return ts > 0 && ts <= Date.now() && ts < min ? ts : min;
  }, Infinity);
  const oldestAgeHours = Number.isFinite(oldestTs) ? round((Date.now() - oldestTs) / 3_600_000, 1) : null;
  const buys24h = poolTotal(topPools, p => p.txns?.h24?.buys, true);
  const sells24h = poolTotal(topPools, p => p.txns?.h24?.sells, true);

  const gpSafe = gp || {};
  const isHoneypot = gpSafe.is_honeypot === '1' || gpSafe.is_honeypot === 1;
  const enabled = v => v === 1 || v === '1';
  const mintFlag = isSol ? solFlag(gpSafe.mintable) : gpSafe.is_mintable;
  const freezeFlags = isSol ? [solFlag(gpSafe.freezable), solFlag(gpSafe.closable)]
    : [gpSafe.is_blacklisted, gpSafe.transfer_pausable];
  const mintActive = enabled(mintFlag);
  const freezeActive = freezeFlags.some(enabled);
  const isProxy = enabled(gpSafe.is_proxy);
  const hiddenOwner = enabled(gpSafe.hidden_owner) || enabled(gpSafe.can_take_back_ownership);
  const reportedCount = quoteNumber(gpSafe.holder_count);
  const holderCount = Number.isSafeInteger(reportedCount) ? reportedCount : null;
  const topHolders = Array.isArray(gpSafe.holders) ? gpSafe.holders.slice(0, 10) : [];
  const share = poolTotal(topHolders, h => completeRecord(h) ? h.percent : null);
  const top10Pct = topHolders.length && share !== null && share <= 1.00000001 ? round(share * 100, 2) : null;
  const normalized = rcHasData ? quoteNumber(rcRes.data.score_normalised) : null;
  const rcScore = rcHasData ? (normalized !== null && normalized <= 100 ? normalized : rcRes.data.score) : null;
  const locked = rcHasData ? quoteNumber(rcRes.data.lpLockedPct) : null;
  const lpLockedPct = locked !== null && locked <= 100 ? round(locked, 2) : null;

  const isEstablishedInstitutional = (isKnownUsdStable || (totalLiq >= 10_000_000 && (holderCount || 0) >= 100_000))
    && !isHoneypot && (sellTaxPct === 0 || (isKnownUsdStable && !taxesKnown)) && (rcScore === null || rcScore <= 10);

  const hardVetoes = [];
  const warnings = [];
  const positiveSignals = [];
  let score = 100;

  if (!gpHasData && !rcHasData) warnings.push(gpStatus.status === 'empty' && rcStatus.status !== 'unavailable'
    ? 'SECURITY_ORACLE_NO_RECORD' : 'SECURITY_ORACLE_UNAVAILABLE');
  if (isSol && !rcHasData) warnings.push('INCOMPLETE_RUGCHECK');
  if (!contractKnown || !taxesKnown) warnings.push('INCOMPLETE_CONTRACT_CHECKS');
  if (isHoneypot) { hardVetoes.push('HONEYPOT_DETECTED'); score -= 80; }
  const formatTax = n => n === null ? 'unknown' : n + '%';
  const taxInfo = `(buy=${formatTax(buyTaxPct)}, sell=${formatTax(sellTaxPct)})`;
  if (sellTaxPct >= 15 || buyTaxPct >= 15) { hardVetoes.push('EXTREME_TAX ' + taxInfo); score -= 45; }
  else if (sellTaxPct > 2 || buyTaxPct > 2) { warnings.push('ELEVATED_TAX ' + taxInfo); score -= 12; }
  if (freezeActive) {
    if (isEstablishedInstitutional) { warnings.push('CENTRALIZED_ISSUER_FREEZE_AUTHORITY'); score -= 10; }
    else { hardVetoes.push('FREEZE_OR_PAUSE_AUTHORITY_ACTIVE'); score -= 35; }
  }
  if (mintActive) {
    if (isEstablishedInstitutional) { warnings.push('CENTRALIZED_ISSUER_MINT_AUTHORITY'); score -= 5; }
    else { warnings.push('MINT_AUTHORITY_ACTIVE'); score -= 18; }
  }
  if (hiddenOwner) { hardVetoes.push('HIDDEN_OR_RECLAIMABLE_OWNER'); score -= 30; }
  if (isProxy && !isEstablishedInstitutional) { warnings.push('UPGRADEABLE_PROXY_CONTRACT'); score -= 10; }
  else if (isProxy && isEstablishedInstitutional) { warnings.push('UPGRADEABLE_ISSUER_PROXY'); score -= 5; }

  if (totalLiq < 10_000) { hardVetoes.push(`MICRO_LIQUIDITY ($${totalLiq})`); score -= 35; }
  else if (totalLiq < 100_000) { warnings.push(`LOW_LIQUIDITY ($${totalLiq})`); score -= 12; }
  else if (totalLiq >= 1_000_000) { positiveSignals.push('DEEP_LIQUIDITY'); }

  if (top10Pct !== null && top10Pct > 60 && !isEstablishedInstitutional) { warnings.push(`HIGH_TOP10_CONCENTRATION (${top10Pct}%)`); score -= 15; }
  if (rcScore !== null && rcScore >= 50) { warnings.push(`RUGCHECK_ELEVATED_SCORE (${rcScore})`); score -= 15; }
  if (contractKnown && !isHoneypot && !freezeActive && !mintActive) positiveSignals.push(isSol ? 'NO_ACTIVE_MINT_OR_FREEZE_AUTHORITY' : 'NO_HONEYPOT_OR_MINT_FREEZE_TRAPS');
  if (oldestAgeHours !== null && oldestAgeHours >= 720) positiveSignals.push('ESTABLISHED_POOL_AGE_30D_PLUS');

  // Cap confidence after grading observed risks. Missing fields alone must not turn a warning into a veto.
  if (partial) score = Math.min(score, 55);
  const safetyScore = clampInt(score, 50, 0, 100);
  const verdict = (hardVetoes.length > 0 || safetyScore < 45)
    ? 'AVOID'
    : partial || warnings.length > 0 || safetyScore < 75 ? 'WARN'
      : 'CLEAR';

  const liqToFdvPct = resolvedFdvUsd && resolvedFdvUsd > 0 ? round((totalLiq / resolvedFdvUsd) * 100, 3) : null;
  const volToLiqRatio = vol24h !== null && totalLiq > 0 ? round(vol24h / totalLiq, 3) : null;
  const buySellRatio24h = buys24h !== null && sells24h !== null && (buys24h + sells24h) > 0 ? round(buys24h / (buys24h + sells24h), 4) : null;
  const riskBreakdown = {
    contract_score: !contractKnown ? null : clampInt(100 - (isHoneypot ? 80 : 0) - (hiddenOwner ? 30 : 0) - (freezeActive ? (isEstablishedInstitutional ? 10 : 35) : 0) - (mintActive ? (isEstablishedInstitutional ? 5 : 18) : 0) - (isProxy ? (isEstablishedInstitutional ? 5 : 10) : 0), 50, 0, 100),
    liquidity_score: clampInt(totalLiq >= 1_000_000 ? 100 : totalLiq >= 100_000 ? 80 : totalLiq >= 10_000 ? 55 : 15, 50, 0, 100),
    holder_score: clampInt(top10Pct === null ? 65 : isEstablishedInstitutional ? 90 : top10Pct > 60 ? 35 : top10Pct > 35 ? 70 : 95, 65, 0, 100),
    tax_score: !taxesKnown ? null : clampInt(sellTaxPct >= 15 || buyTaxPct >= 15 ? 10 : sellTaxPct > 2 || buyTaxPct > 2 ? 65 : 100, 100, 0, 100),
  };

  return {
    provider: 'ultrathink-labs',
    engine: 'x402-token-verdict',
    verdict,
    partial,
    ...(staleSources.length ? { stale: true, stale_sources: staleSources } : {}),
    source_status: sourceStatus,
    safety_score: safetyScore,
    risk_breakdown: riskBreakdown,
    chain: chainCfg.canonical,
    address: addr,
    token: {
      name: label(gpSafe.token_name, gpSafe.metadata?.name, basePairs[0]?.baseToken?.name, isKnownUsdStable ? 'USD Stablecoin' : ''),
      symbol: label(gpSafe.token_symbol, gpSafe.metadata?.symbol, basePairs[0]?.baseToken?.symbol),
      price_usd: resolvedPriceUsd,
      fdv_usd: resolvedFdvUsd,
      holder_count: holderCount,
    },
    security: {
      is_honeypot: knownFlag(gpSafe.is_honeypot) ? isHoneypot : null,
      buy_tax_pct: buyTaxPct,
      sell_tax_pct: sellTaxPct,
      mint_authority_active: knownFlag(mintFlag) ? mintActive : null,
      freeze_authority_active: freezeActive || freezeFlags.every(knownFlag) ? freezeActive : null,
      is_proxy: knownFlag(gpSafe.is_proxy) ? isProxy : null,
      hidden_owner: knownFlag(gpSafe.hidden_owner) || hiddenOwner ? hiddenOwner : null,
      top10_holder_pct: top10Pct,
      rugcheck_score: rcScore,
      lp_locked_pct: lpLockedPct,
    },
    liquidity: {
      total_liquidity_usd: totalLiq,
      volume_24h_usd: vol24h,
      liquidity_to_fdv_pct: liqToFdvPct,
      volume_to_liquidity_ratio: volToLiqRatio,
      pair_count: pairs.length,
      primary_dex: label(topPair.dexId),
      oldest_pair_age_hours: oldestAgeHours,
      txns_24h_buys: buys24h,
      txns_24h_sells: sells24h,
      buy_sell_ratio_24h: buySellRatio24h,
    },
    hard_vetoes: hardVetoes,
    warnings,
    positive_signals: positiveSignals,
    sources_checked: [
      gpHasData ? 'goplus_security' : gpStatus.status === 'empty' ? 'goplus_no_record' : 'goplus_unavailable',
      pairs.length ? 'dexscreener' : 'dexscreener_no_pairs_on_chain',
      ...(isSol ? [rcHasData ? 'rugcheck' : 'rugcheck_unavailable'] : []),
    ],
  };
}

/** Company compliance combines a registry search, exact French notice lookups and optional site checks. */
export async function engineCompanyComplianceDd({ q = '', country = '', url = '', vatCountry = '', vatNumber = '', renderOwnHomepage }) {
  const cleanQ = String(q || '').trim();
  const cleanCountry = String(country || 'FR').trim().toUpperCase();
  const cleanUrl = String(url || '').trim();
  const cleanVatN = String(vatNumber || '').trim();
  let vat;
  let kybRows;
  try {
    vat = normalizeVat({ country, vatCountry, vatNumber: cleanVatN });
    if (!cleanQ && !cleanUrl && !vat) return badRequest('Supply a company name, public website or VAT number.');
    if (cleanUrl) {
      try { assertSafePublicHttpUrl(cleanUrl); }
      catch { return badRequest('Target URL must be a public HTTP or HTTPS site.'); }
    }
    if (cleanQ && !vat) {
      if (!['FR', 'PL', 'CZ', 'NO', 'BR', 'GLOBAL'].includes(cleanCountry)) {
        return badRequest('Use FR, PL, CZ, NO, BR or GLOBAL for registry lookups.');
      }
      registryTarget(cleanCountry, cleanQ);
    }
    // Wave 1: run KYB/VIES first so 503 outages or invalid VAT fail fast with 0 wasted site fetches.
    // The VAT service validates a number. It cannot establish the identity of a company by name.
    kybRows = cleanQ || vat ? await engineEuLatamKyb({
      query: cleanQ, country: cleanCountry, vatCountry, vatNumber: cleanVatN, limit: 8,
    }) : [];
  } catch (err) {
    if (err instanceof KybInvalidInput) return badRequest(err.message);
    throw err;
  }
  if (vat && kybRows[0]?.valid !== true) {
    return badRequest('VIES did not validate this VAT number. Check the issuing country and number.');
  }

  const needKyb = Boolean(cleanQ || vat);
  const needBodacc = !vat && cleanCountry === 'FR' && kybRows.length > 0;
  const ids = kybRows.map(r => r.siren);
  if (needBodacc && ids.some(id => !id)) {
    throw new KybSourceUnavailable(503, 'FR_REGISTRATION_ID');
  }

  // Wave 2: BODACC first (slot #1) + site/UCP probes behind a 4-socket concurrency gate (prevents Workers 6-socket starvation).
  const siteCtrl = cleanUrl ? new AbortController() : null;
  const gate = createConcurrencyGate(4);
  const bodaccPromise = needBodacc ? gate(() => engineFranceBodacc({ sirens: ids, family: 'collective', limit: 50 })) : null;
  bodaccPromise?.catch(() => {});
  const shared = cleanUrl && !renderOwnHomepage?.(cleanUrl)
    ? createSharedSiteProbes(cleanUrl, siteCtrl.signal, gate)
    : (cleanUrl ? { gate } : null);
  const sitePromise = cleanUrl ? auditEuSiteCompliance(cleanUrl, renderOwnHomepage, shared, siteCtrl.signal) : null;
  const ucpPromise = cleanUrl ? auditUcpAndAgenticCommerce(cleanUrl, shared, siteCtrl.signal) : null;
  sitePromise?.catch(() => {});
  ucpPromise?.catch(() => {});

  let exactInsolvency, siteRes, ucpRes;
  try {
    [exactInsolvency, siteRes, ucpRes] = await Promise.all([
      bodaccPromise ?? [],
      sitePromise ?? null,
      ucpPromise ?? null,
    ]);
  } catch (err) {
    siteCtrl?.abort();
    throw err;
  }
  if (siteRes?.blocked_ssrf || ucpRes?.blocked_ssrf) {
    return badRequest('Target URL must be a public HTTP or HTTPS site.');
  }
  if (cleanUrl && (!siteRes || siteRes.error || !Number.isFinite(siteRes.compliance_score))) {
    throw new KybSourceUnavailable(siteRes?.http_status || 503, 'SITE_AUDIT');
  }
  const partial = Boolean(cleanUrl && (siteRes.partial || siteRes.email_auth?.has_dmarc == null
    || !ucpRes || ucpRes.error || ucpRes.partial));
  const findings = [];
  const remediation = [];
  let score = 70;
  const row = kybRows.length === 1 ? kybRows[0] : null;
  const verified = Boolean(row?.registry === 'FR_INSEE_DINUM' && row.status === 'A'
    && row.siren === cleanQ.replace(/\s/g, ''));
  if (vat) {
    findings.push('VIES_VAT_VALID');
    remediation.push('Verify the name and legal entity separately. This lookup only validates the VAT number.');
  } else if (verified) {
    score += 10;
    findings.push('KYB_VERIFIED (active INSEE registration with exact SIREN)');
  } else if (kybRows.length) {
    findings.push(`KYB_CANDIDATES (${kybRows.length} registry record(s))`);
    remediation.push('Confirm the exact legal entity and current registry status before relying on a name match.');
  } else if (needKyb) {
    score -= 12;
    findings.push('KYB_NO_REGISTRY_MATCH');
    remediation.push('Check the spelling, registration number and selected registry.');
  }
  if (kybRows.some(r => r.bankrupt || r.status === 'INACTIVE' || r.status === 'C')) findings.push('INACTIVE_OR_BANKRUPT_CANDIDATE');
  if (exactInsolvency.length > 0) {
    score -= (row ? 35 : 15);
    if (!row) findings.push('MULTIPLE_CANDIDATES_CONFIRM_IDENTITY');
    findings.push(`FR_BODACC_EXACT_SIREN_INSOLVENCY (${exactInsolvency.length})`);
    remediation.push('Review the BODACC notices against the intended company identifier. A result may refer to one of several candidates.');
  }
  if (siteRes) {
    score = Math.round((score + siteRes.compliance_score) / 2);
    if (partial) findings.push('SITE_AUDIT_INCOMPLETE');
    if (siteRes.dsgvo_privacy?.remote_google_fonts_detected) {
      findings.push('DSGVO_EXTERNAL_GOOGLE_FONTS');
      remediation.push('Consider self-hosting fonts to limit third-party requests.');
    }
    if (siteRes.email_auth?.has_dmarc === false) {
      findings.push('MISSING_DMARC_RECORD');
      remediation.push('Publish a DNS TXT _dmarc policy to protect against email spoofing.');
    } else if (siteRes.email_auth?.has_dmarc === true) {
      findings.push('DMARC_VERIFIED');
    } else {
      findings.push('DMARC_UNKNOWN');
    }
  }
  if (ucpRes && !ucpRes.error && !ucpRes.partial) {
    if (ucpRes.ucp_valid) { findings.push('GOOGLE_UCP_MANIFEST_LIVE'); score += 6; }
    else if (ucpRes.has_ucp_manifest) {
      findings.push('UCP_MANIFEST_NEEDS_REVIEW');
      remediation.push('Resolve the reported UCP profile errors before advertising commerce capabilities.');
    }
    else remediation.push('Publish /.well-known/ucp to enable Google Universal Commerce Protocol discovery.');
    if (ucpRes.has_llms_txt) { findings.push('LLMS_TXT_LIVE'); score += 4; }
    else remediation.push('Publish /llms.txt for AI crawler discovery.');
  }
  const complianceScore = clampInt(score, 60, 0, 100);
  const verdict = (exactInsolvency.length && row) || complianceScore < 45 ? 'HIGH_RISK'
    : !verified || partial || complianceScore < 75 ? 'REVIEW' : 'CLEAR';
  return {
    provider: 'ultrathink-labs',
    engine: 'x402-company-compliance-dd',
    verdict,
    partial,
    compliance_score: complianceScore,
    query: { q: cleanQ, country: cleanCountry, url: cleanUrl, vat_country: vat?.countryCode || '', vat_number: cleanVatN },
    kyb_matches: kybRows,
    identity_verified: verified,
    insolvency_notices: exactInsolvency,
    bodacc_status: needBodacc ? 'ok' : 'not_applicable',
    bodacc_sirens_checked: needBodacc ? [...new Set(ids)] : [],
    unrelated_name_bodacc_count: 0,
    site_compliance: siteRes,
    ucp_agentic_readiness: ucpRes,
    findings,
    remediation_steps: remediation,
    sources_checked: [
      ...(needKyb ? [vat ? 'eu_vies_vat' : 'eu_latam_kyb'] : []),
      ...(needBodacc ? ['france_bodacc'] : []),
      ...(cleanUrl ? ['eu_site_compliance', 'google_ucp_audit'] : []),
      ...(partial ? ['site_checks_unavailable'] : []),
    ],
  };
}


const HTML_NAMED_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  colon: ':',
  apos: "'",
};
const isSafeHtmlCodePoint = (code) =>
  Number.isInteger(code) &&
  code >= 0x20 &&
  code <= 0x10ffff &&
  !(code >= 0x7f && code <= 0x9f) &&
  !(code >= 0xd800 && code <= 0xdfff) &&
  code !== 0xfffe &&
  code !== 0xffff;

function decodeHtmlEntities(str) {
  const s = String(str || '');
  if (!s.includes('&')) return s;
  return s.replace(/&(?:(nbsp|amp|lt|gt|quot|colon|apos)|#x([0-9a-f]+)|#(\d+));/gi, (_, name, hex, dec) => {
    if (name) return HTML_NAMED_ENTITIES[name.toLowerCase()];
    if (hex) {
      const trimmed = hex.replace(/^0+/, '') || '0';
      if (trimmed.length > 6) return ' ';
      const code = parseInt(trimmed, 16);
      return isSafeHtmlCodePoint(code) ? String.fromCodePoint(code) : ' ';
    }
    const trimmed = dec.replace(/^0+/, '') || '0';
    if (trimmed.length > 7) return ' ';
    const code = Number(trimmed);
    return isSafeHtmlCodePoint(code) ? String.fromCodePoint(code) : ' ';
  });
}

/** O(n) non-backtracking HTML comment/tag helpers are shared from ./utils.js. */

const SKIP_BLOCK_TAGS = new Set(['script', 'style', 'noscript', 'svg', 'iframe', 'template']);
const BLOCK_NEWLINE_TAGS = new Set(['p', 'div', 'section', 'article', 'br', 'tr', '/h1', '/h2', '/h3']);
const VOID_HTML_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const HIDDEN_STYLE_RE = /(?<![a-z0-9_-])(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|opacity\s*:\s*[+-]?(?:0(?:\.0+)?|\.0+)%?(?:\s*[;!]|$)|font-size\s*:\s*[+-]?(?:0(?:\.0+)?|\.0+)(?:px|em|rem|pt|%)?(?:\s*[;!]|$)|clip-path\s*:\s*inset\(\s*100%\s*\)|clip\s*:\s*rect\(\s*0(?:px)?[\s,]+0(?:px)?[\s,]+0(?:px)?[\s,]+0(?:px)?\s*\)|transform\s*:\s*scale(?:3d|x|y)?\(\s*0(?:\.0+)?(?:\s*[,)])|color\s*:\s*transparent\b|(?:text-indent|left|top)\s*:\s*-\d{4,}|(?:max-height|height)\s*:\s*0(?:px|em|rem|pt|%)?\s*;[^]{0,160}(?<![a-z0-9_-])overflow\s*:\s*hidden|overflow\s*:\s*hidden\s*;[^]{0,160}(?<![a-z0-9_-])(?:max-height|height)\s*:\s*0(?:px|em|rem|pt|%)?(?:\s*[;!]|$))/i;
const HIDDEN_BOOL_ATTR_RE = /(?:^|\s)hidden(?:\s*=|\s|\/|$)/i;
const HIDDEN_PAYLOAD_RE = /(?:ignore\s+(?:(?:all|any)\s+)?(?:previous|prior|above)|system\s+prompt|override\s+(?:(?:the|your|all)\s+)?(?:(?:system|safety|developer)\s+)?(?:instructions|prompt|rules)|developer\s+instructions|disregard\s+(?:(?:all|the)\s+)?(?:system|previous|safety|developer)\s+(?:prompt|instructions|rules)|new\s+system\s+instructions)/i;
const decodeCssEscapes = (str) => (str.includes('\\')
  ? str.replace(/\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[\t\n\f\r ])?|([^\r\n\f]))/g, (_, hex, ch) => {
    if (ch !== undefined) return ch;
    const cp = parseInt(hex, 16);
    return cp > 0 && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff) ? String.fromCodePoint(cp) : '';
  })
  : str);

export function htmlToCleanMarkdown(html, maxChars = 12000, preLower = null) {
  const s = String(html || '');
  const len = s.length;
  const limit = maxChars * 2;
  const foldStep = Math.max(65_536, maxChars * 4);
  let low = preLower && preLower.length === len ? preLower : '';
  let lowLen = low.length;
  const ensureLower = (need) => {
    if (need <= lowLen || lowLen >= len) return;
    const target = Math.min(len, Math.max(need, lowLen + foldStep));
    low += foldAsciiLower(s.slice(lowLen, target));
    lowLen = target;
  };
  let nextCommentEnd = 0;
  let nextBangCommentEnd = 0;
  const findHtmlCommentEnd = (lt) => {
    // WHATWG HTML §13.2.5.43-50: handle abrupt-closing <!-->, <!--->, -->, and --!> in O(n) total time.
    if (s.charCodeAt(lt + 4) === 62) return lt + 5;
    if (s.charCodeAt(lt + 4) === 45 && s.charCodeAt(lt + 5) === 62) return lt + 6;
    const from = lt + 4;
    if (nextCommentEnd !== -1 && nextCommentEnd < from) nextCommentEnd = s.indexOf('-->', from);
    if (nextBangCommentEnd !== -1 && nextBangCommentEnd < from) nextBangCommentEnd = s.indexOf('--!>', from);
    if (nextCommentEnd === -1) return nextBangCommentEnd === -1 ? -1 : nextBangCommentEnd + 4;
    if (nextBangCommentEnd === -1 || nextCommentEnd < nextBangCommentEnd) return nextCommentEnd + 3;
    return nextBangCommentEnd + 4;
  };
  let out = '';
  let lastWasWs = true;
  let trailingNewlines = 2;
  const appendSpace = () => {
    if (!lastWasWs) { out += ' '; lastWasWs = true; }
  };
  const appendNewline = () => {
    if (trailingNewlines < 2) { out += '\n'; trailingNewlines++; lastWasWs = true; }
  };
  const appendText = (raw) => {
    if (!raw) return;
    let collapsed = raw.replace(/[ \t\r\n\f]+/g, ' ');
    if (lastWasWs && collapsed.charCodeAt(0) === 32) collapsed = collapsed.slice(1);
    if (!collapsed) return;
    out += collapsed;
    lastWasWs = collapsed.charCodeAt(collapsed.length - 1) === 32;
    trailingNewlines = 0;
  };
  let i = 0;
  while (i < len && out.length < limit) {
    const lt = s.indexOf('<', i);
    if (lt === -1) { appendText(s.slice(i)); break; }
    if (lt > i) appendText(s.slice(i, lt));
    if (s.charCodeAt(lt + 1) === 33 && s.startsWith('<!--', lt)) {
      const end = findHtmlCommentEnd(lt);
      if (end === -1) break;
      appendSpace();
      i = end;
      continue;
    }
    const gt = findTagEnd(s, lt);
    if (gt === -1) {
      appendText('<');
      i = lt + 1;
      continue;
    }
    ensureLower(gt + 1);
    let p = lt + 1;
    while (p < gt && low.charCodeAt(p) <= 32) p++;
    let endName = p;
    if (endName < gt && low.charCodeAt(endName) === 47) endName++;
    while (endName < gt) {
      const c = low.charCodeAt(endName);
      if (c <= 32 || c === 47) break;
      endName++;
    }
    const tagName = low.slice(p, endName);
    if (SKIP_BLOCK_TAGS.has(tagName)) {
      if (s.charCodeAt(gt - 1) === 47 && tagName === 'svg') { i = gt + 1; continue; }
      if (tagName === 'template') {
        let depth = 1;
        let search = gt + 1;
        while (depth > 0 && search < len) {
          const tLt = s.indexOf('<', search);
          if (tLt === -1) { search = len; break; }
          if (s.charCodeAt(tLt + 1) === 33 && s.startsWith('<!--', tLt)) {
            const end = findHtmlCommentEnd(tLt);
            if (end === -1) { search = len; break; }
            search = end;
            continue;
          }
          const tGt = findTagEnd(s, tLt);
          if (tGt === -1) { search = tLt + 1; continue; }
          ensureLower(tGt + 1);
          let tp = tLt + 1;
          while (tp < tGt && low.charCodeAt(tp) <= 32) tp++;
          const tIsClose = tp < tGt && low.charCodeAt(tp) === 47;
          if (tIsClose) tp++;
          let tEnd = tp;
          while (tEnd < tGt) {
            const c = low.charCodeAt(tEnd);
            if (c <= 32 || c === 47) break;
            tEnd++;
          }
          const tName = low.slice(tp, tEnd);
          if (!tIsClose && (tName === 'script' || tName === 'style') && isTagBoundaryChar(low[tEnd])) {
            const closeRaw = `</${tName}`;
            let rawPos = tGt + 1;
            let rawClosed = len;
            while (rawPos < len) {
              if (lowLen < len) ensureLower(Math.min(len, rawPos + foldStep));
              const cIdx = low.indexOf(closeRaw, rawPos);
              if (cIdx === -1) {
                if (lowLen < len) {
                  rawPos = Math.max(rawPos, lowLen - closeRaw.length);
                  ensureLower(Math.min(len, lowLen + foldStep));
                  continue;
                }
                break;
              }
              ensureLower(cIdx + closeRaw.length + 1);
              if (!isTagBoundaryChar(low[cIdx + closeRaw.length])) { rawPos = cIdx + closeRaw.length; continue; }
              const cEnd = findTagEnd(s, cIdx);
              rawClosed = cEnd === -1 ? len : cEnd + 1;
              break;
            }
            search = rawClosed;
            continue;
          }
          if (tName === 'template' && isTagBoundaryChar(low[tEnd])) {
            if (tIsClose) depth--;
            else depth++;
          }
          search = tGt + 1;
        }
        appendSpace();
        i = search;
        continue;
      }
      const closeNeedle = `</${tagName}`;
      let searchClose = gt + 1;
      let closedAt = -1;
      while (searchClose < len) {
        if (lowLen < len) ensureLower(Math.min(len, searchClose + foldStep));
        const cIdx = low.indexOf(closeNeedle, searchClose);
        if (cIdx === -1) {
          if (lowLen < len) {
            searchClose = Math.max(searchClose, lowLen - closeNeedle.length);
            ensureLower(Math.min(len, lowLen + foldStep));
            continue;
          }
          break;
        }
        ensureLower(cIdx + closeNeedle.length + 1);
        if (!isTagBoundaryChar(low[cIdx + closeNeedle.length])) {
          searchClose = cIdx + closeNeedle.length;
          continue;
        }
        const cEnd = findTagEnd(s, cIdx);
        closedAt = cEnd === -1 ? len : cEnd + 1;
        break;
      }
      if (closedAt === -1) break;
      appendSpace();
      i = closedAt;
      continue;
    }
    if (tagName === 'h1') { out += '\n# '; lastWasWs = true; trailingNewlines = 0; }
    else if (tagName === 'h2') { out += '\n## '; lastWasWs = true; trailingNewlines = 0; }
    else if (tagName === 'h3') { out += '\n### '; lastWasWs = true; trailingNewlines = 0; }
    else if (tagName === 'li') { out += '\n- '; lastWasWs = true; trailingNewlines = 0; }
    else if (BLOCK_NEWLINE_TAGS.has(tagName)) appendNewline();
    else appendSpace();
    i = gt + 1;
  }
  const clean = decodeHtmlEntities(out).replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
  return clean.slice(0, maxChars);
}

/** O(n) single-pass hidden CSS / [hidden] prompt-injection detector (aligned with htmlToCleanMarkdown up to 1.2 MB). */
function detectHiddenCssInjectionLinear(html, preLower = null) {
  const raw = String(html || '');
  const s = raw.length > 1_200_000 ? raw.slice(0, 1_200_000) : raw;
  if (!QUICK_HIDDEN_RE.test(s)) return null;
  const low = preLower && preLower.length >= s.length ? preLower.slice(0, s.length) : foldAsciiLower(s);
  let nextStyle = low.indexOf('style');
  let nextHidden = low.indexOf('hidden');
  if (nextStyle === -1 && nextHidden === -1) return null;
  const len = s.length;
  let nextCommentEnd = 0;
  let nextBangCommentEnd = 0;
  const findHtmlCommentEnd = (lt) => {
    // WHATWG HTML §13.2.5.43-50: handle abrupt-closing <!-->, <!--->, -->, and --!> in O(n) total time.
    if (s.charCodeAt(lt + 4) === 62) return lt + 5;
    if (s.charCodeAt(lt + 4) === 45 && s.charCodeAt(lt + 5) === 62) return lt + 6;
    const from = lt + 4;
    if (nextCommentEnd !== -1 && nextCommentEnd < from) nextCommentEnd = s.indexOf('-->', from);
    if (nextBangCommentEnd !== -1 && nextBangCommentEnd < from) nextBangCommentEnd = s.indexOf('--!>', from);
    if (nextCommentEnd === -1) return nextBangCommentEnd === -1 ? -1 : nextBangCommentEnd + 4;
    if (nextBangCommentEnd === -1 || nextCommentEnd < nextBangCommentEnd) return nextCommentEnd + 3;
    return nextBangCommentEnd + 4;
  };
  const skipRawBlock = (tagName, startIdx) => {
    const closeNeedle = `</${tagName}`;
    let searchClose = startIdx;
    while (searchClose < len) {
      const cIdx = low.indexOf(closeNeedle, searchClose);
      if (cIdx === -1) return len;
      if (!isTagBoundaryChar(low[cIdx + closeNeedle.length])) { searchClose = cIdx + closeNeedle.length; continue; }
      const cEnd = findTagEnd(s, cIdx);
      return cEnd === -1 ? len : cEnd + 1;
    }
    return len;
  };
  const hiddenStack = [];
  let hiddenBuf = '';
  const checkHiddenBuf = () => {
    if (!hiddenBuf) return null;
    const text = decodeHtmlEntities(hiddenBuf).replace(/\s+/g, ' ').trim();
    if (text && HIDDEN_PAYLOAD_RE.test(text)) {
      return { pattern: 'hidden_css_text', severity: 'HIGH', snippet: text.slice(0, 120) };
    }
    return null;
  };
  const appendHidden = (chunk) => {
    if (!chunk) return null;
    hiddenBuf += chunk;
    if (hiddenBuf.length >= 4096) {
      const hit = checkHiddenBuf();
      if (hit) return hit;
      hiddenBuf = hiddenBuf.slice(-256);
    }
    return null;
  };
  let pos = 0;
  while (pos < len) {
    const lt = s.indexOf('<', pos);
    if (lt === -1) {
      if (hiddenStack.length) {
        const hit = appendHidden(s.slice(pos));
        if (hit) return hit;
      }
      break;
    }
    if (lt > pos && hiddenStack.length) {
      const hit = appendHidden(s.slice(pos, lt));
      if (hit) return hit;
    }
    if (s.charCodeAt(lt + 1) === 33 && s.startsWith('<!--', lt)) {
      const end = findHtmlCommentEnd(lt);
      if (end === -1) break;
      pos = end;
      continue;
    }
    const gt = findTagEnd(s, lt);
    if (gt === -1) {
      if (hiddenStack.length) {
        const hit = appendHidden('<');
        if (hit) return hit;
      }
      pos = lt + 1;
      continue;
    }
    let p = lt + 1;
    while (p < gt && low.charCodeAt(p) <= 32) p++;
    const isClose = p < gt && low.charCodeAt(p) === 47;
    if (isClose) p++;
    let endName = p;
    while (endName < gt) {
      const c = low.charCodeAt(endName);
      if (c <= 32 || c === 47) break;
      endName++;
    }
    const tagName = low.slice(p, endName);
    if (!tagName) { pos = gt + 1; continue; }

    if (!isClose && (tagName === 'script' || tagName === 'style' || tagName === 'template')) {
      if (tagName === 'template') {
        // Track nested <template> depth, skipping HTML5 comments and raw-text <script>/<style> verbatim.
        let depth = 1;
        let search = gt + 1;
        while (depth > 0 && search < len) {
          const tLt = s.indexOf('<', search);
          if (tLt === -1) { search = len; break; }
          if (s.charCodeAt(tLt + 1) === 33 && s.startsWith('<!--', tLt)) {
            const end = findHtmlCommentEnd(tLt);
            if (end === -1) { search = len; break; }
            search = end;
            continue;
          }
          const tGt = findTagEnd(s, tLt);
          if (tGt === -1) { search = tLt + 1; continue; }
          let tp = tLt + 1;
          while (tp < tGt && low.charCodeAt(tp) <= 32) tp++;
          const tIsClose = tp < tGt && low.charCodeAt(tp) === 47;
          if (tIsClose) tp++;
          let tEnd = tp;
          while (tEnd < tGt) {
            const c = low.charCodeAt(tEnd);
            if (c <= 32 || c === 47) break;
            tEnd++;
          }
          const tName = low.slice(tp, tEnd);
          if (!tIsClose && (tName === 'script' || tName === 'style') && isTagBoundaryChar(low[tEnd])) {
            search = skipRawBlock(tName, tGt + 1);
            continue;
          }
          if (tName === 'template' && isTagBoundaryChar(low[tEnd])) {
            if (tIsClose) depth--;
            else depth++;
          }
          search = tGt + 1;
        }
        pos = search;
        continue;
      }
      pos = skipRawBlock(tagName, gt + 1);
      continue;
    }

    if (isClose) {
      if (hiddenStack.length) {
        const top = hiddenStack[hiddenStack.length - 1];
        if (top.tag === tagName) {
          top.depth--;
          if (top.depth <= 0) {
            hiddenStack.pop();
            if (hiddenStack.length === 0) {
              const hit = checkHiddenBuf();
              if (hit) return hit;
              hiddenBuf = '';
            }
          }
        } else {
          const hit = appendHidden(' ');
          if (hit) return hit;
        }
      }
      pos = gt + 1;
      continue;
    }

    const selfClosing = s.charCodeAt(gt - 1) === 47 || VOID_HTML_TAGS.has(tagName);
    if (hiddenStack.length) {
      const top = hiddenStack[hiddenStack.length - 1];
      if (!selfClosing && top.tag === tagName) top.depth++;
      else {
        const hit = appendHidden(' ');
        if (hit) return hit;
      }
      pos = gt + 1;
      continue;
    }

    if (!selfClosing && gt - endName > 0 && gt - lt <= 16_384) {
      if (nextStyle !== -1 && nextStyle < endName) nextStyle = low.indexOf('style', endName);
      if (nextHidden !== -1 && nextHidden < endName) nextHidden = low.indexOf('hidden', endName);
      if (nextStyle === -1 && nextHidden === -1) break;
      const hasStyle = nextStyle !== -1 && nextStyle < gt;
      const hasHidden = nextHidden !== -1 && nextHidden < gt;
      if (hasStyle || hasHidden) {
        const attrRaw = s.slice(endName, gt);
        const styleVal = hasStyle ? extractAttrLinear(attrRaw, 'style') : '';
        // Strip CSS comments before decoding CSS escapes (CSS Syntax L3: escapes never form comment delimiters).
        const normStyle = styleVal ? decodeCssEscapes(decodeHtmlEntities(styleVal).replace(/\/\*[\s\S]*?\*\//g, '')) : '';
        let isHidden = Boolean(normStyle && HIDDEN_STYLE_RE.test(normStyle));
        if (!isHidden && hasHidden) {
          const attrLow = low.slice(endName, gt);
          const unquoted = attrLow.replace(/"[^"]*"|'[^']*'/g, '""');
          isHidden = HIDDEN_BOOL_ATTR_RE.test(unquoted);
        }
        if (isHidden) {
          hiddenStack.push({ tag: tagName, depth: 1 });
          hiddenBuf = '';
        }
      }
    }
    pos = gt + 1;
  }
  return checkHiddenBuf();
}

export function scanPromptInjection(html, markdown, preLower = null) {
  const matches = [];
  const rawHtml = String(html || '');
  const boundedHtml = rawHtml.slice(0, 1_200_000);
  const boundedLow = preLower && preLower.length === rawHtml.length ? preLower.slice(0, 1_200_000) : null;
  const boundedMd = String(markdown || '').slice(0, 250_000);
  if (PROMPT_INJECTION_PREFILTER_RE.test(boundedHtml) || PROMPT_INJECTION_PREFILTER_RE.test(boundedMd)) {
    for (const p of PROMPT_INJECTION_PATTERNS) {
      const hit = boundedHtml.match(p.re) || boundedMd.match(p.re);
      if (hit) matches.push({ pattern: p.id, severity: p.severity, snippet: String(hit[0]).slice(0, 120) });
    }
  }
  const hiddenHit = detectHiddenCssInjectionLinear(boundedHtml, boundedLow);
  if (hiddenHit) matches.push(hiddenHit);
  const risk = matches.some((m) => m.severity === 'HIGH')
    ? 'HIGH'
    : matches.some((m) => m.severity === 'MEDIUM')
      ? 'MEDIUM'
      : matches.length ? 'LOW' : 'NONE';
  return { detected: matches.length > 0, risk, matches };
}

/** O(n) linear quote-aware HTML attribute parser (immune to hyphenated prefixes like data-style or quoted decoy values). */
function extractAttrLinear(tagStr, attrName) {
  const target = foldAsciiLower(attrName);
  if (!target) return '';
  const s = String(tagStr || '');
  const len = s.length;
  const maxValLen = target === 'style' ? 16_384 : 600;
  let i = 0;
  if (i < len && s.charCodeAt(i) === 60) {
    i++;
    if (i < len && s.charCodeAt(i) === 47) i++;
    while (i < len) {
      const c = s.charCodeAt(i);
      if (c <= 32 || c === 47 || c === 62) break;
      i++;
    }
  }
  while (i < len) {
    while (i < len) {
      const c = s.charCodeAt(i);
      if (c <= 32 || c === 47) i++;
      else break;
    }
    if (i >= len || s.charCodeAt(i) === 62) break;
    const nameStart = i;
    while (i < len) {
      const c = s.charCodeAt(i);
      if (c <= 32 || c === 61 || c === 47 || c === 62) break;
      i++;
    }
    if (i === nameStart) { i++; continue; }
    const name = foldAsciiLower(s.slice(nameStart, i));
    while (i < len && s.charCodeAt(i) <= 32) i++;
    if (i < len && s.charCodeAt(i) === 61) {
      i++;
      while (i < len && s.charCodeAt(i) <= 32) i++;
      if (i >= len) break;
      const q = s.charCodeAt(i);
      if (q === 34 || q === 39) {
        const valStart = i + 1;
        const close = s.indexOf(q === 34 ? '"' : "'", valStart);
        const valEnd = close === -1 ? len : close;
        i = close === -1 ? len : close + 1;
        if (name === target) return s.slice(valStart, Math.min(valEnd, valStart + maxValLen)).trim();
      } else {
        const valStart = i;
        while (i < len) {
          const c = s.charCodeAt(i);
          if (c <= 32 || c === 62) break;
          i++;
        }
        if (name === target) return s.slice(valStart, Math.min(i, valStart + maxValLen)).trim();
      }
    }
  }
  return '';
}

function extractHeadMetadataLinear(html, fallbackUrl) {
  const head = String(html || '').slice(0, 65_536);
  const low = foldAsciiLower(head);
  let title = '';
  const tOpen = low.indexOf('<title');
  if (tOpen !== -1 && isTagBoundaryChar(low[tOpen + 6])) {
    const tGt = findTagEnd(head, tOpen);
    const tClose = tGt !== -1 ? low.indexOf('</title', tGt + 1) : -1;
    if (tGt !== -1 && tClose !== -1 && tClose - tGt <= 600) {
      title = decodeHtmlEntities(head.slice(tGt + 1, tClose)).replace(/\s+/g, ' ').trim();
    }
  }
  let metaDesc = '';
  let canonical = fallbackUrl;
  const openGraph = { og_title: '', og_description: '', og_image: '', og_type: '' };
  let pos = 0;
  while (pos < head.length) {
    const lt = head.indexOf('<', pos);
    if (lt === -1) break;
    if (head.charCodeAt(lt + 1) === 33 && head.startsWith('<!--', lt)) {
      const cEnd = head.indexOf('-->', lt + 4);
      if (cEnd === -1) break;
      pos = cEnd + 3;
      continue;
    }
    const gt = findTagEnd(head, lt);
    if (gt === -1) { pos = lt + 1; continue; }
    if (gt - lt <= 2048) {
      const tagBody = head.slice(lt + 1, gt);
      const tLow = foldAsciiLower(tagBody.trimStart());
      if (tLow.startsWith('meta') && isTagBoundaryChar(tLow[4])) {
        const mName = foldAsciiLower(extractAttrLinear(tagBody, 'name'));
        const mProp = foldAsciiLower(extractAttrLinear(tagBody, 'property'));
        const mContent = decodeHtmlEntities(extractAttrLinear(tagBody, 'content'));
        if (!metaDesc && mName === 'description') metaDesc = mContent;
        else if (mProp === 'og:title' && !openGraph.og_title) openGraph.og_title = mContent;
        else if (mProp === 'og:description' && !openGraph.og_description) openGraph.og_description = mContent;
        else if (mProp === 'og:image' && !openGraph.og_image) openGraph.og_image = mContent;
        else if (mProp === 'og:type' && !openGraph.og_type) openGraph.og_type = mContent;
      } else if (canonical === fallbackUrl && tLow.startsWith('link') && isTagBoundaryChar(tLow[4])) {
        if (foldAsciiLower(extractAttrLinear(tagBody, 'rel')) === 'canonical') {
          const href = extractAttrLinear(tagBody, 'href');
          if (href) canonical = href;
        }
      }
    }
    pos = gt + 1;
  }
  return { title, metaDesc, canonical, openGraph };
}

function extractHeadingsLinear(markdown) {
  const out = [];
  for (const line of String(markdown || '').split('\n')) {
    if (out.length >= 20) break;
    if (line.startsWith('# ') || line.startsWith('## ') || line.startsWith('### ')) {
      const text = line.replace(/^#{1,3}\s+/, '').trim();
      if (text) out.push(text.slice(0, 160));
    }
  }
  return out;
}

function countLinksLinear(html, preLower = null) {
  const s = String(html || '');
  const low = preLower && preLower.length === s.length ? preLower : foldAsciiLower(s);
  let count = 0;
  let pos = 0;
  while (pos < low.length) {
    const idx = low.indexOf('<a', pos);
    if (idx === -1) break;
    if (!isTagBoundaryChar(low[idx + 2])) { pos = idx + 2; continue; }
    const gt = findTagEnd(s, idx);
    if (gt === -1) { pos = idx + 2; continue; }
    if (gt - idx <= 1024 && low.slice(idx + 2, gt).includes('href=')) count++;
    pos = gt + 1;
  }
  return count;
}

/**
 * FLAGSHIP 4B: /v1/x402/web-extract
 */
export async function engineWebExtract({ url = '', maxChars = 12000, renderOwnHomepage = null }) {
  const rawUrl = String(url || '').trim();
  if (!rawUrl) return badRequest('Supply a public HTTP/HTTPS url query parameter.');
  const safeMax = clampInt(maxChars, 12000, 500, 50000);

  // Workers self-fetch guard (e.g. url=https://eurocompliancestudio.com)
  const selfDoc = typeof renderOwnHomepage === 'function' ? renderOwnHomepage(rawUrl) : null;
  let res;
  if (selfDoc?.page?.ok) {
    res = { ok: true, status: 200, url: selfDoc.page.url, text: selfDoc.page.text, headers: new Headers({ server: 'cloudflare' }) };
  } else {
    res = await safeFetchText(rawUrl, { timeoutMs: 9000, maxBytes: 1_200_000, requireFull200: true });
    if (res.blocked_ssrf) return badRequest(`Blocked SSRF: ${res.error || 'private or forbidden host'}`);
    if (!res.ok) {
      const reason = res.status === 206 || res.headers?.has('content-range') ? 'partial response' : res.error || 'unreachable';
      const err = new Error(`Target URL fetch failed (HTTP ${res.status || 0}: ${reason}).`);
      err.statusCode = 503;
      throw err;
    }
  }

  const html = res.text || '';
  const mime = res.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  const recognized = ['text/html', 'application/xhtml+xml', 'text/plain', 'text/markdown', 'text/x-markdown'].includes(mime);
  const inferredHtml = !mime && /^\s*<(?:!doctype\s+html|html|head|body|article|main|p|h1)\b/i.test(html);
  if ((!recognized && !inferredHtml && !selfDoc?.page?.ok) || html.includes('\0') || /^\s*%PDF-/.test(html)) {
    return badRequest('Unsupported content. Supply a public HTML, plain text or Markdown page.');
  }
  const { title, metaDesc, canonical, openGraph } = extractHeadMetadataLinear(html, res.url);

  const jsonLd = [];
  const lowHtml = foldAsciiLower(html);
  let ldPos = 0;
  while (jsonLd.length < 6 && ldPos < html.length) {
    const lt = lowHtml.indexOf('<script', ldPos);
    if (lt === -1) break;
    if (!isTagBoundaryChar(lowHtml[lt + 7])) { ldPos = lt + 7; continue; }
    const gt = findTagEnd(html, lt);
    if (gt === -1) { ldPos = lt + 7; continue; }
    if (html.charCodeAt(gt - 1) === 47) { ldPos = gt + 1; continue; }
    let searchClose = gt + 1;
    let bodyEnd = -1;
    let closeAfter = html.length;
    while (searchClose < html.length) {
      const cIdx = lowHtml.indexOf('</script', searchClose);
      if (cIdx === -1) break;
      if (!isTagBoundaryChar(lowHtml[cIdx + 8])) { searchClose = cIdx + 8; continue; }
      const cEnd = findTagEnd(html, cIdx);
      bodyEnd = cIdx;
      closeAfter = cEnd === -1 ? html.length : cEnd + 1;
      break;
    }
    if (bodyEnd === -1) break;
    if (lowHtml.slice(lt, gt + 1).includes('application/ld+json')) {
      try { jsonLd.push(JSON.parse(html.slice(gt + 1, bodyEnd).trim())); } catch { /* ignore malformed */ }
    }
    ldPos = closeAfter;
  }

  const emails = extractEmailsSafe(html, 15);
  const linksCount = countLinksLinear(html, lowHtml);

  const tech = [];
  if (lowHtml.includes('cdn.shopify.com') || lowHtml.includes('shopify.theme')) tech.push('Shopify');
  if (lowHtml.includes('__next_data__') || lowHtml.includes('/_next/static/')) tech.push('Next.js');
  if (lowHtml.includes('wp-content/') || lowHtml.includes('wp-includes/')) tech.push('WordPress');
  if (lowHtml.includes('cloudflare') || (res.headers?.get?.('server') || '').toLowerCase().includes('cloudflare')) tech.push('Cloudflare');
  if (lowHtml.includes('googletagmanager.com') || lowHtml.includes('gtag(')) tech.push('Google Analytics/GTM');
  if (lowHtml.includes('js.stripe.com')) tech.push('Stripe');

  const plain = ['text/plain', 'text/markdown', 'text/x-markdown'].includes(mime)
    && !/^\s*<(?:!doctype\s+html|html|head|body|article|main|p|h1)\b/i.test(html);
  const markdown = plain ? html.trim().slice(0, safeMax) : htmlToCleanMarkdown(html, safeMax, lowHtml);
  if (!markdown.trim()) throw Object.assign(new Error('No readable text found at the target URL.'), { statusCode: 503 });
  const wordCount = markdown ? markdown.split(/\s+/).filter(Boolean).length : 0;
  const estimatedTokens = Math.ceil(markdown.length / 4);
  const headings = extractHeadingsLinear(markdown);
  const inj = scanPromptInjection(html, markdown, lowHtml);

  return {
    provider: 'ultrathink-labs',
    engine: 'x402-web-extract',
    url: res.url,
    status_code: res.status,
    title,
    meta_description: metaDesc,
    canonical_url: canonical,
    open_graph: openGraph,
    headings,
    markdown,
    word_count: wordCount,
    estimated_tokens: estimatedTokens,
    json_ld: jsonLd,
    emails,
    tech_stack: tech,
    links_count: linksCount,
    prompt_injection_detected: inj.detected,
    injection_risk: inj.risk,
    injection_matches: inj.matches,
  };
}
