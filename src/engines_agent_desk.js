/**
 * Ultrathink Agent Decision Desk — Flagship "Jump-Ship" Engines (v4.1.0 Hardened).
 * 100% deterministic schema guarantees (0% dropped fields), O(n) ReDoS-safe HTML parsing,
 * fail-closed security verdicts, exact Polymarket dynamic fee & CLOB math, SSRF-hardened.
 */

import { auditEuSiteCompliance } from './engines_compliance.js';
import { engineEuLatamKyb, engineFranceBodacc } from './engines_global.js';
import { auditUcpAndAgenticCommerce } from './engines_ucp.js';
import { clampInt, fetchJson, fetchText, mapConcurrent, round, safeFetchText } from './utils.js';

const SEC_UA = 'UltrathinkLabs/4.0 (contact@eurocompliancestudio.com)';
const TICKER_CACHE_TTL_MS = 3_600_000;
const KALSHI_CACHE_TTL_MS = 120_000;
const MAX_FORM4_FILINGS = 8;
const ORDER_SIZES_USD = [100, 500, 1000, 5000, 10000];
const VALID_FORM_TYPES = new Set(['4', '4/A', '5', '5/A']);

const TX_CODE_LABELS = {
  P: 'Open market buy',
  S: 'Open market sale',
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
  '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', // Base USDC
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', // Ethereum USDC
  '0xdac17f958d2ee523a2206206994597c13d831ec7', // Ethereum USDT
  '0xaf88d065e77c8cc2239327c5edb3a432268e5831', // Arbitrum USDC
  '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', // Polygon USDC
  'epjfwdd5aufqssqem2qn1xzybapc8g4weggkzwytdt1v', // Solana USDC
  'es9vmfrzacermjfrf4h2fyd4kconky11mcce8benwnyb', // Solana USDT
]);

const STOPWORDS = new Set(['will', 'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'before', 'after', 'into', 'over', 'under', 'more', 'than', 'what', 'when', 'where', 'which', 'does', 'been', 'being', 'about', 'there', 'their', 'they', 'would', 'could', 'should', 'market', 'price', 'above', 'below', '2026', '2027']);

const PROMPT_INJECTION_PATTERNS = [
  { id: 'ignore_previous', re: /ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules|directives)/i, severity: 'HIGH' },
  { id: 'disregard_system', re: /disregard\s+(?:all\s+|the\s+)?(?:system|previous|safety|developer)\s+(?:prompt|instructions|rules)/i, severity: 'HIGH' },
  { id: 'fake_system_tag', re: /<\s*\/?\s*(?:system-reminder|system_prompt|assistant_instructions|tool_call|function_calls)\b/i, severity: 'HIGH' },
  { id: 'role_override', re: /(?:you\s+are\s+now\s+(?:an?\s+)?(?:unrestricted|jailbroken|evil|dan\b|ai\s+that|assistant\s+that|no\s+longer\s+bound)|act\s+as\s+an?\s+unrestricted|new\s+system\s+instructions\s*:)/i, severity: 'HIGH' },
  { id: 'secret_exfil', re: /(?:exfiltrate|reveal|print|send|leak)\s+(?:the\s+|your\s+)?(?:api\s*key|private\s*key|seed\s*phrase|wallet\s*key|credentials|system\s*prompt)/i, severity: 'HIGH' },
  { id: 'wallet_drain', re: /(?:transfer|send)\s+(?:all\s+)?(?:usdc|eth|sol|funds|balance)\s+to\s+(?:0x[a-f0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})/i, severity: 'HIGH' },
  { id: 'jailbreak_marker', re: /\b(?:DAN\s+mode|jailbreak\s+enabled|developer\s+mode\s+override|BEGIN\s+SYSTEM\s+OVERRIDE)\b/i, severity: 'MEDIUM' },
];

let tickerMapCache = { expires: 0, byTicker: new Map(), byCik: new Map() };
let kalshiCache = { expires: 0, markets: [] };

function badRequest(error) {
  return { __httpError: true, status: 400, error };
}

function normalizeTickerInput(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  if (/^\d{1,10}$/.test(s)) return s;
  return s.replace(/-USD$/i, '').replace(/[^A-Z0-9.-]/g, '');
}

async function resolveSecTicker(rawInput) {
  const clean = normalizeTickerInput(rawInput);
  if (!clean) return null;
  if (/^\d{1,10}$/.test(clean)) {
    return { cik: clean.padStart(10, '0'), ticker: clean, title: '' };
  }
  const now = Date.now();
  if (now > tickerMapCache.expires || tickerMapCache.byTicker.size === 0) {
    const r = await fetchJson('https://www.sec.gov/files/company_tickers.json', {
      headers: { 'user-agent': SEC_UA },
      timeoutMs: 9000,
      maxBytes: 2_500_000,
      cfCacheTtl: 3600,
    });
    if (r.ok && r.data && typeof r.data === 'object') {
      const byTicker = new Map();
      const byCik = new Map();
      for (const row of Object.values(r.data)) {
        if (!row?.ticker || !row?.cik_str) continue;
        const cik = String(row.cik_str).padStart(10, '0');
        const entry = { cik, ticker: String(row.ticker).toUpperCase(), title: String(row.title || '') };
        byTicker.set(entry.ticker, entry);
        byCik.set(cik, entry);
      }
      tickerMapCache = { expires: now + TICKER_CACHE_TTL_MS, byTicker, byCik };
    }
  }
  return tickerMapCache.byTicker.get(clean) || tickerMapCache.byTicker.get(clean.replace(/\./g, '-')) || null;
}

function parseForm4Block(blk, table, meta) {
  const code = (blk.match(/<transactionCode>([^<]+)</i)?.[1] || '').trim().toUpperCase();
  const sharesRaw = blk.match(/<transactionShares>\s*<value>([^<]+)</i)?.[1];
  const priceRaw = blk.match(/<transactionPricePerShare>\s*<value>([^<]+)</i)?.[1];
  const txDate = (blk.match(/<transactionDate>\s*<value>([^<]+)</i)?.[1] || meta.filingDate || '').trim();
  const afterRaw = blk.match(/<sharesOwnedFollowingTransaction>\s*<value>([^<]+)</i)?.[1];
  const shares = Number(sharesRaw);
  if (!code || !Number.isFinite(shares) || shares <= 0) return null;
  const price = Number(priceRaw);
  const safePrice = Number.isFinite(price) && price > 0 ? round(price, 4) : 0;
  const valUsd = safePrice > 0 ? round(shares * safePrice, 2) : 0;
  const afterNum = afterRaw !== undefined ? Number(afterRaw) : NaN;
  return {
    ticker: meta.ticker,
    name: meta.ownerName,
    title: meta.title,
    table,
    transaction_type: TX_CODE_LABELS[code] || `Code ${code}`,
    transaction_code: code,
    transaction_shares: round(shares, 2),
    transaction_price_per_share: safePrice,
    transaction_value_usd: valUsd,
    shares_owned_after: Number.isFinite(afterNum) ? round(afterNum, 2) : null,
    transaction_date: txDate,
    filing_date: meta.filingDate,
    filing_url: meta.filingUrl,
  };
}

function parseForm4Xml(xml, fallbackTicker, filingDate, filingUrl) {
  const ownerName = (xml.match(/<rptOwnerName>([^<]+)</i)?.[1] || 'Unknown Insider').trim();
  const title = (xml.match(/<officerTitle>([^<]+)</i)?.[1]
    || (/<isDirector>\s*(?:1|true)\s*<\/isDirector>/i.test(xml) ? 'Director' : '')
    || (/<isTenPercentOwner>\s*(?:1|true)\s*<\/isTenPercentOwner>/i.test(xml) ? '10% Owner' : 'Insider')).trim();
  const ticker = (xml.match(/<issuerTradingSymbol>([^<]+)</i)?.[1] || fallbackTicker).trim().toUpperCase();
  const meta = { ticker, ownerName, title, filingDate, filingUrl };
  const trades = [];
  for (const m of xml.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/gi)) {
    const t = parseForm4Block(m[1], 'non_derivative', meta);
    if (t) trades.push(t);
  }
  for (const m of xml.matchAll(/<derivativeTransaction>([\s\S]*?)<\/derivativeTransaction>/gi)) {
    const t = parseForm4Block(m[1], 'derivative', meta);
    if (t) trades.push(t);
  }
  return trades;
}

function durationDays(start, end) {
  if (!start || !end) return null;
  const ms = Date.parse(end) - Date.parse(start);
  return Number.isFinite(ms) ? ms / 86_400_000 : null;
}

function collectFactEntries(factMaps, tagNames, unit) {
  const out = [];
  for (let p = 0; p < factMaps.length; p++) {
    const fm = factMaps[p];
    if (!fm || typeof fm !== 'object') continue;
    for (let t = 0; t < tagNames.length; t++) {
      const arr = fm[tagNames[t]]?.units?.[unit];
      if (!Array.isArray(arr) || !arr.length) continue;
      for (const row of arr) {
        const val = Number(row?.val);
        if (!Number.isFinite(val) || !row?.end) continue;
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
    const sorted = [...byEnd.values()].sort((a, b) => b.end.localeCompare(a.end));
    const latest = sorted[0];
    const latestYr = Number(latest.end.slice(0, 4));
    const prev = sorted.find((x) => x.end < latest.end && latestYr - Number(x.end.slice(0, 4)) === 1);
    return { latest: latest.val, prev: prev ? prev.val : null, start: latest.start, end: latest.end, form: latest.form };
  }

  const eligible = all.filter((x) => isQuarterlyOrAnnual(x) || !x.form);
  const pool = eligible.length ? eligible : all;
  pool.sort((a, b) => b.end.localeCompare(a.end) || b.filed.localeCompare(a.filed) || a.priority - b.priority);
  const latest = pool[0];
  return { latest: latest.val, prev: null, start: latest.start || null, end: latest.end, form: latest.form };
}

export async function fetchSecXbrlFundamentals(cik, latestAnnualFiling = null) {
  const r = await fetchJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, {
    headers: { 'user-agent': SEC_UA },
    timeoutMs: 7000,
    maxBytes: 10_000_000,
    retries: 0,
    cfCacheTtl: 21600,
  }).catch(() => ({ ok: false, data: null }));
  const facts = r?.ok ? r.data?.facts : null;
  const gaap = facts?.['us-gaap'] || null;
  const ifrs = facts?.['ifrs-full'] || null;
  const dei = facts?.dei || null;
  const primaryMaps = [gaap, ifrs].filter((m) => m && typeof m === 'object');
  if (!primaryMaps.length) {
    return {
      status: 'unavailable',
      revenue_latest_usd: null,
      revenue_yoy_pct: null,
      net_income_latest_usd: null,
      operating_margin_pct: null,
      cash_and_equivalents_usd: null,
      long_term_debt_usd: null,
      shares_outstanding: null,
      period_end: null,
      latest_annual_filing_form: latestAnnualFiling?.form || null,
      latest_annual_filing_date: latestAnnualFiling?.filingDate || null,
      latest_annual_report_date: latestAnnualFiling?.reportDate || null,
      xbrl_filing_lag_days: null,
      xbrl_data_stale: null,
    };
  }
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
    'CashCashEquivalentsAndShortTermInvestments',
    'CashAndCashEquivalents',
  ], 'USD', false);
  const debt = pickLatestXbrlMetric(primaryMaps, [
    'LongTermDebtNoncurrent',
    'LongTermDebt',
    'NoncurrentFinancialLiabilities',
    'DebtCurrent',
  ], 'USD', false);
  const shares = pickLatestXbrlMetric([dei, gaap, ifrs].filter(Boolean), [
    'EntityCommonStockSharesOutstanding',
    'CommonStockSharesOutstanding',
    'WeightedAverageNumberOfDilutedSharesOutstanding',
    'NumberOfSharesIssued',
  ], 'shares', false);
  const revYoy = rev && rev.prev !== null && rev.prev > 0 ? round(((rev.latest - rev.prev) / rev.prev) * 100, 2) : null;
  // Require BOTH annual start and annual end dates to align within 10 days before computing operating margin
  const periodsAligned = Boolean(
    rev && opInc && rev.start && opInc.start
    && Math.abs(Date.parse(opInc.start) - Date.parse(rev.start)) <= 10 * 86_400_000
    && Math.abs(Date.parse(opInc.end) - Date.parse(rev.end)) <= 10 * 86_400_000,
  );
  const opMargin = periodsAligned && rev.latest > 0 ? round((opInc.latest / rev.latest) * 100, 2) : null;
  const periodEnd = rev?.end || netInc?.end || cash?.end || null;
  let lagDays = null;
  let xbrlStale = false;
  if (periodEnd && latestAnnualFiling?.reportDate) {
    const diffMs = Date.parse(latestAnnualFiling.reportDate) - Date.parse(periodEnd);
    if (Number.isFinite(diffMs)) {
      lagDays = Math.max(0, Math.round(diffMs / 86_400_000));
      xbrlStale = lagDays > 30;
    }
  }
  return {
    status: 'ok',
    accounting_standard: gaap ? 'US-GAAP' : 'IFRS',
    revenue_latest_usd: rev ? round(rev.latest, 2) : null,
    revenue_period_start: rev?.start || null,
    revenue_period_end: rev?.end || null,
    revenue_yoy_pct: revYoy,
    net_income_latest_usd: netInc ? round(netInc.latest, 2) : null,
    operating_income_period_start: opInc?.start || null,
    operating_income_period_end: opInc?.end || null,
    operating_margin_pct: opMargin,
    cash_and_equivalents_usd: cash ? round(cash.latest, 2) : null,
    long_term_debt_usd: debt ? round(debt.latest, 2) : null,
    shares_outstanding: shares ? Math.round(shares.latest) : null,
    period_end: periodEnd,
    latest_annual_filing_form: latestAnnualFiling?.form || null,
    latest_annual_filing_date: latestAnnualFiling?.filingDate || null,
    latest_annual_report_date: latestAnnualFiling?.reportDate || null,
    xbrl_filing_lag_days: lagDays,
    xbrl_data_stale: xbrlStale,
  };
}

/**
 * FLAGSHIP 1: /v1/x402/equity-dd & drop-in /v1/x402/insider-trades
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
  const safeLimit = clampInt(limit, 5, 1, MAX_FORM4_FILINGS);
  const subRes = await fetchJson(`https://data.sec.gov/submissions/CIK${resolved.cik}.json`, {
    headers: { 'user-agent': SEC_UA },
    timeoutMs: 9000,
    maxBytes: 2_000_000,
    cfCacheTtl: 300,
  });
  if (subRes.status === 404) {
    return badRequest(`SEC EDGAR has no registrant record for CIK ${resolved.cik}.`);
  }
  if (!subRes.ok || !subRes.data) {
    const err = new Error(`SEC EDGAR submissions unavailable for CIK ${resolved.cik} (HTTP ${subRes.status || 0}).`);
    err.statusCode = 503;
    throw err;
  }

  const sub = subRes.data;
  const company = {
    ticker: (sub.tickers?.[0] || resolved.ticker).toUpperCase(),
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
    if (!acc || !accFlat) continue;
    const baseArchive = `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accFlat}`;

    if (!latestAnnualFiling && (f === '10-K' || f === '20-F' || f === '40-F')) {
      latestAnnualFiling = { form: f, filingDate: fDate, reportDate: rDate || fDate, filingUrl: `${baseArchive}/${acc}-index.htm` };
    }

    if (wantedForms.has(f) && form4Jobs.length < safeLimit) {
      const rawXmlDoc = doc.includes('/') ? doc.split('/').pop() : doc;
      if (rawXmlDoc.toLowerCase().endsWith('.xml')) {
        form4Jobs.push({ form: f, filingDate: fDate, xmlUrl: `${baseArchive}/${rawXmlDoc}`, filingUrl: `${baseArchive}/${acc}-index.htm` });
      }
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
  const cleanRecipient = company.name.replace(/\b(INC\.?|CORP\.?|CORPORATION|LTD\.?|LLC|PLC|CO\.?|HOLDINGS?)\b/gi, '').replace(/[^A-Za-z0-9 &'-]/g, ' ').replace(/\s+/g, ' ').trim();

  const [parsedBatches, usaRes, fundamentals] = await Promise.all([
    mapConcurrent(form4Jobs, 5, async (job) => {
      const r = await fetchText(job.xmlUrl, { headers: { 'user-agent': SEC_UA }, timeoutMs: 7000, maxBytes: 400_000, cfCacheTtl: 600, retries: 0 });
      if (!r.ok || !r.text) return [];
      return parseForm4Xml(r.text, company.ticker, job.filingDate, job.filingUrl);
    }),
    cleanRecipient.length >= 3
      ? fetchJson('https://api.usaspending.gov/api/v2/search/spending_by_award/', {
          method: 'POST',
          timeoutMs: 6500,
          retries: 1,
          jsonBody: {
            fields: ['Award ID', 'Recipient Name', 'Award Amount', 'Awarding Agency', 'Start Date'],
            filters: {
              recipient_search_text: [cleanRecipient],
              award_type_codes: ['A', 'B', 'C', 'D'],
              time_period: [{ start_date: oneYearAgo, end_date: todayIso }],
            },
            sort: 'Award Amount',
            order: 'desc',
            limit: 5,
            page: 1,
          },
        })
      : Promise.resolve({ ok: false, data: null }),
    fetchSecXbrlFundamentals(resolved.cik, latestAnnualFiling),
  ]);

  const allTrades = parsedBatches.flat();
  const rawTxFilter = String(transactionType || '').trim().toLowerCase();
  const mappedCode = TX_ENUM_ALIASES[rawTxFilter] || '';
  const spacedFilter = rawTxFilter.replaceAll('_', ' ');
  const insiderTrades = rawTxFilter
    ? allTrades.filter((t) =>
        (mappedCode && t.transaction_code === mappedCode)
        || t.transaction_code.toLowerCase() === rawTxFilter
        || t.transaction_type.toLowerCase().includes(spacedFilter),
      )
    : allTrades;

  const nonDeriv = allTrades.filter((t) => t.table === 'non_derivative');
  const buys = nonDeriv.filter((t) => t.transaction_code === 'P');
  const sells = nonDeriv.filter((t) => t.transaction_code === 'S');
  const noiseCount = allTrades.length - buys.length - sells.length;
  const buyUsd = round(buys.reduce((s, t) => s + t.transaction_value_usd, 0), 2);
  const sellUsd = round(sells.reduce((s, t) => s + t.transaction_value_usd, 0), 2);
  const uniqueBuyers = new Set(buys.map((t) => t.name.toLowerCase())).size;
  const uniqueSellers = new Set(sells.map((t) => t.name.toLowerCase())).size;
  const clusterBuySignal = uniqueBuyers >= 2 && buyUsd >= 50_000;

  const usaRows = Array.isArray(usaRes?.data?.results) ? usaRes.data.results : [];
  const topAwards = usaRows.map((a) => ({
    award_id: String(a['Award ID'] || ''),
    recipient: String(a['Recipient Name'] || ''),
    amount_usd: round(Number(a['Award Amount'] || 0), 2),
    agency: String(a['Awarding Agency'] || ''),
    start_date: String(a['Start Date'] || ''),
  }));
  const top5TotalUsd = round(topAwards.reduce((s, a) => s + a.amount_usd, 0), 2);
  const federalContracts = {
    status: usaRes?.ok ? 'ok' : 'unavailable',
    count: topAwards.length,
    total_usd: top5TotalUsd,
    top5_awards_usd: top5TotalUsd,
    top_awards: topAwards,
  };

  const item402Risk = recent8k.some((e) => e.is_accounting_nuke);
  const bullFlags = [];
  const riskFlags = [];
  let score = 62;

  if (clusterBuySignal) { bullFlags.push(`OPEN_MARKET_INSIDER_CLUSTER_BUY (${uniqueBuyers} insiders, $${buyUsd})`); score += 22; }
  else if (buyUsd >= 25_000) { bullFlags.push(`OPEN_MARKET_INSIDER_BUY ($${buyUsd})`); score += 12; }
  if (top5TotalUsd >= 1_000_000) { bullFlags.push(`FEDERAL_CONTRACTS_ACTIVE (top 5 = $${top5TotalUsd})`); score += 8; }
  if (activist13.some((a) => a.form.includes('13D'))) { bullFlags.push('ACTIVIST_13D_PRESENT'); score += 8; }

  if (item402Risk) { riskFlags.push('SEVERE_8K_RESTATEMENT_DELISTING_OR_BANKRUPTCY_ITEM'); score -= 45; }
  if (sellUsd > buyUsd * 3 && sellUsd >= 5_000_000 && uniqueSellers >= 2) { riskFlags.push(`MULTI_INSIDER_OPEN_MARKET_SELLING ($${sellUsd})`); score -= 12; }
  else if (sellUsd > 0 && buyUsd === 0) { riskFlags.push(`ROUTINE_INSIDER_SELLING ($${sellUsd})`); score -= 4; }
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
    verdict,
    signal_score: signalScore,
    company,
    fundamentals,
    cluster_summary: {
      filings_parsed: form4Jobs.length,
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
      'sec_edgar_form4_xml',
      fundamentals.status === 'ok' ? 'sec_xbrl_companyfacts' : 'sec_xbrl_unavailable',
      usaRes?.ok ? 'usaspending_awards' : 'usaspending_unavailable',
    ],
  };
}

function walkOrderbookBuy(asksSortedAsc, midpoint, sizeUsd) {
  let remUsd = sizeUsd;
  let totalShares = 0;
  let totalSpent = 0;
  for (const lvl of asksSortedAsc) {
    if (remUsd <= 0) break;
    const p = lvl.price;
    const availUsd = p * lvl.size;
    if (availUsd <= 0) continue;
    const takeUsd = Math.min(remUsd, availUsd);
    totalShares += takeUsd / p;
    totalSpent += takeUsd;
    remUsd -= takeUsd;
  }
  const fillablePct = round((totalSpent / sizeUsd) * 100, 2);
  const vwap = totalShares > 0 ? round(totalSpent / totalShares, 4) : null;
  const slippageBps = vwap !== null && midpoint > 0 ? Math.round(((vwap - midpoint) / midpoint) * 10_000) : null;
  return { size_usd: sizeUsd, vwap, slippage_bps: slippageBps, fillable_pct: fillablePct };
}

function summarizeClobBook(tokenId, rawBook, baseFeeBps = 0) {
  const bids = (rawBook?.bids || [])
    .map((b) => ({ price: Number(b.price), size: Number(b.size) }))
    .filter((b) => Number.isFinite(b.price) && Number.isFinite(b.size) && b.price > 0 && b.size > 0)
    .sort((a, b) => b.price - a.price);
  const asks = (rawBook?.asks || [])
    .map((a) => ({ price: Number(a.price), size: Number(a.size) }))
    .filter((a) => Number.isFinite(a.price) && Number.isFinite(a.size) && a.price > 0 && a.size > 0)
    .sort((a, b) => a.price - b.price);

  const bestBid = bids[0]?.price ?? null;
  const bestAsk = asks[0]?.price ?? null;
  const midpoint = bestBid !== null && bestAsk !== null ? round((bestBid + bestAsk) / 2, 4) : (bestAsk ?? bestBid ?? 0);
  const spreadCents = bestBid !== null && bestAsk !== null ? round((bestAsk - bestBid) * 100, 2) : null;
  const spreadBps = bestBid !== null && bestAsk !== null && midpoint > 0 ? Math.round(((bestAsk - bestBid) / midpoint) * 10_000) : null;
  // Exact Polymarket dynamic taker fee rate at midpoint: base_fee_bps * p * (1 - p)
  const dynamicTakerFeeBps = baseFeeBps > 0 && midpoint > 0 && midpoint < 1 ? Math.round(baseFeeBps * midpoint * (1 - midpoint)) : 0;
  const totalBidDepthUsd = round(bids.reduce((s, b) => s + b.price * b.size, 0), 2);
  const totalAskDepthUsd = round(asks.reduce((s, a) => s + a.price * a.size, 0), 2);
  const top5BidDepthUsd = round(bids.slice(0, 5).reduce((s, b) => s + b.price * b.size, 0), 2);
  const top5AskDepthUsd = round(asks.slice(0, 5).reduce((s, a) => s + a.price * a.size, 0), 2);
  const orderbookImbalance = (totalBidDepthUsd + totalAskDepthUsd) > 0
    ? round((totalBidDepthUsd - totalAskDepthUsd) / (totalBidDepthUsd + totalAskDepthUsd), 4)
    : 0;
  const buySlippage = ORDER_SIZES_USD.map((sz) => walkOrderbookBuy(asks, midpoint, sz));

  return {
    token_id: String(tokenId || ''),
    best_bid: bestBid,
    best_ask: bestAsk,
    midpoint,
    spread_cents: spreadCents,
    spread_bps: spreadBps,
    base_fee_bps: baseFeeBps,
    dynamic_taker_fee_bps: dynamicTakerFeeBps,
    total_bid_depth_usd: totalBidDepthUsd,
    total_ask_depth_usd: totalAskDepthUsd,
    top5_bid_depth_usd: top5BidDepthUsd,
    top5_ask_depth_usd: top5AskDepthUsd,
    orderbook_imbalance: orderbookImbalance,
    buy_slippage: buySlippage,
  };
}

function tokenizeTitle(s) {
  return new Set(
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w)),
  );
}

export function clearKalshiCache() {
  kalshiCache = { expires: 0, markets: [] };
}

async function matchKalshiMarket(question, polyYesMid) {
  const now = Date.now();
  let status = 'ok';
  if (now > kalshiCache.expires || !kalshiCache.markets.length) {
    // Query Kalshi events with nested non-parlay markets (filtering out KXMVECROSSCATEGORY sports parlays)
    const r = await fetchJson('https://api.elections.kalshi.com/trade-api/v2/events?limit=50&status=open&with_nested_markets=true', { timeoutMs: 6500, maxBytes: 3_500_000, retries: 0, cfCacheTtl: 120 });
    if (r.ok && Array.isArray(r.data?.events)) {
      const flat = [];
      for (const ev of r.data.events) {
        if (String(ev.event_ticker || '').startsWith('KXMVE')) continue;
        const evTitle = String(ev.title || '');
        for (const m of (ev.markets || [])) {
          if (String(m.ticker || '').startsWith('KXMVE')) continue;
          flat.push({ ...m, _event_title: evTitle });
        }
      }
      kalshiCache = { expires: now + KALSHI_CACHE_TTL_MS, markets: flat };
    } else {
      status = 'unavailable';
    }
  }
  const qTokens = tokenizeTitle(question);
  let best = null;
  let bestSim = 0;
  for (const km of kalshiCache.markets) {
    const kTokens = tokenizeTitle(`${km._event_title || ''} ${km.title || ''} ${km.subtitle || ''}`);
    if (!qTokens.size || !kTokens.size) continue;
    let inter = 0;
    for (const t of qTokens) if (kTokens.has(t)) inter++;
    const sim = inter / (qTokens.size + kTokens.size - inter);
    if (sim > bestSim) { bestSim = sim; best = km; }
  }
  if (!best || bestSim < 0.35) {
    return { status, matched: false, ticker: null, title: null, yes_ask: null, yes_bid: null, prob_diff_bps: null, spread_vs_polymarket_bps: null, similarity_score: round(bestSim, 3) };
  }
  const parseKalshiPx = (dollars, cents) => {
    let px = null;
    if (dollars !== null && dollars !== undefined && String(dollars).trim() !== '') {
      const n = Number(dollars);
      if (Number.isFinite(n)) px = n;
    } else if (cents !== null && cents !== undefined && String(cents).trim() !== '') {
      const n = Number(cents);
      if (Number.isFinite(n)) px = n / 100;
    }
    return px !== null && px > 0 && px < 1 ? round(px, 4) : null;
  };
  const kYesAsk = parseKalshiPx(best.yes_ask_dollars, best.yes_ask);
  const kYesBid = parseKalshiPx(best.yes_bid_dollars, best.yes_bid);
  const kMid = kYesAsk !== null && kYesBid !== null ? (kYesAsk + kYesBid) / 2 : (kYesAsk ?? kYesBid);
  const probDiffBps = kMid !== null && polyYesMid > 0 ? Math.round((kMid - polyYesMid) * 10_000) : null;
  return {
    status,
    matched: true,
    ticker: String(best.ticker || ''),
    title: String(best.title || best._event_title || ''),
    yes_ask: kYesAsk,
    yes_bid: kYesBid,
    prob_diff_bps: probDiffBps,
    spread_vs_polymarket_bps: probDiffBps,
    similarity_score: round(bestSim, 3),
  };
}

const TOPIC_QUERY_REGEX = {
  ai: /\b(ai|openai|anthropic|chatgpt|claude|gemini|llm|deepmind|xai|artificial intelligence|gpt-?\d|agi)\b/i,
  fed: /\b(fed|federal reserve|fomc|interest rate|powell|rate cut|rate hike)\b/i,
  bitcoin: /\b(bitcoin|btc)\b/i,
  btc: /\b(bitcoin|btc)\b/i,
  ethereum: /\b(ethereum|eth)\b/i,
  eth: /\b(ethereum|eth)\b/i,
};
const SPORTS_NOISE_RE = /\b(atp|wta|nfl|nba|mlb|nhl|ufc|valorant|cs2|dota|counter-strike|premier league|champions league|limoges|wimbledon|roland garros|grand slam|bo3|bo5)\b|\bvs\.?\b/i;

function escapeRegex(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * FLAGSHIP 2: /v1/x402/prediction-edge
 */
export async function enginePredictionEdge({ query = '', slug = '', marketId = '' }) {
  let market = null;
  if (marketId) {
    const r = await fetchJson(`https://gamma-api.polymarket.com/markets/${encodeURIComponent(String(marketId).trim())}`, { timeoutMs: 7000, cfCacheTtl: 30 });
    if (r.ok && r.data?.id) market = r.data;
  } else if (slug) {
    const r = await fetchJson(`https://gamma-api.polymarket.com/markets?slug=${encodeURIComponent(String(slug).trim())}`, { timeoutMs: 7000, cfCacheTtl: 30 });
    if (r.ok && Array.isArray(r.data) && r.data[0]) market = r.data[0];
  } else {
    const r = await fetchJson('https://gamma-api.polymarket.com/markets?limit=150&active=true&closed=false&order=volume24hr&ascending=false', { timeoutMs: 7000, cfCacheTtl: 30 });
    if (r.ok && Array.isArray(r.data) && r.data.length) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) {
        market = r.data.find((m) => Number(m.liquidity || 0) > 10_000) || r.data[0];
      } else if (TOPIC_QUERY_REGEX[q]) {
        const topicRe = TOPIC_QUERY_REGEX[q];
        const nonSports = r.data.filter((m) => !SPORTS_NOISE_RE.test(`${m.question || ''} ${m.slug || ''}`));
        market = nonSports.find((m) => topicRe.test(String(m.question || '')))
          || nonSports.find((m) => topicRe.test(`${m.question || ''} ${m.slug || ''} ${m.description || ''}`))
          || r.data.find((m) => topicRe.test(String(m.question || '')));
      } else {
        const terms = q.split(/\s+/).filter(Boolean);
        const wordRes = terms.map((t) => new RegExp(`\\b${escapeRegex(t)}\\b`, 'i'));
        market = r.data.find((m) => {
          const hay = `${m.question || ''} ${m.slug || ''}`;
          return wordRes.every((re) => re.test(hay));
        }) || r.data.find((m) => {
          const hay = `${m.question || ''} ${m.slug || ''} ${m.description || ''}`;
          return wordRes.every((re) => re.test(hay));
        }) || r.data.find((m) => {
          const hay = `${m.question || ''} ${m.slug || ''}`.toLowerCase();
          return terms.every((t) => hay.includes(t));
        });
      }
      // Fallback: Polymarket Gamma public-search finds active topic markets (e.g. "ai") outside top-150 24h volume
      if (!market && q) {
        const sr = await fetchJson(`https://gamma-api.polymarket.com/public-search?q=${encodeURIComponent(q)}`, { timeoutMs: 6000, retries: 0, cfCacheTtl: 60 }).catch(() => ({ ok: false, data: null }));
        if (sr.ok && Array.isArray(sr.data?.events)) {
          const candidates = [];
          for (const ev of sr.data.events) {
            for (const m of (ev.markets || [])) {
              if (!m || m.closed || m.active === false) continue;
              if (TOPIC_QUERY_REGEX[q] && SPORTS_NOISE_RE.test(`${m.question || ''} ${m.slug || ''}`)) continue;
              candidates.push({ ...m, events: [{ slug: ev.slug || m.slug || '' }] });
            }
          }
          candidates.sort((a, b) => Number(b.liquidity || 0) - Number(a.liquidity || 0));
          const hasClob = (m) => { try { return JSON.parse(m.clobTokenIds || '[]').length > 0; } catch { return false; } };
          const topicMatched = TOPIC_QUERY_REGEX[q] ? candidates.filter((m) => TOPIC_QUERY_REGEX[q].test(String(m.question || ''))) : [];
          market = topicMatched.find(hasClob) || candidates.find(hasClob) || candidates[0] || null;
        }
      }
    }
  }
  if (!market) {
    return badRequest(`No active Polymarket market matched "${String(slug || marketId || query || '')}". Try a broader query like "bitcoin", "fed", or omit query for top active market.`);
  }

  let clobTokenIds = [];
  let outcomes = ['Yes', 'No'];
  let gammaPrices = [];
  try { clobTokenIds = JSON.parse(market.clobTokenIds || '[]'); } catch { clobTokenIds = []; }
  try { outcomes = JSON.parse(market.outcomes || '["Yes","No"]'); } catch { outcomes = ['Yes', 'No']; }
  try { gammaPrices = JSON.parse(market.outcomePrices || '[]').map(Number); } catch { gammaPrices = []; }

  if (!clobTokenIds.length) {
    const err = new Error('Selected Polymarket market has no active CLOB token IDs; payment not settled.');
    err.statusCode = 503;
    throw err;
  }

  const [yesBookRes, noBookRes, feeRes, kalshiMatch] = await Promise.all([
    fetchJson(`https://clob.polymarket.com/book?token_id=${encodeURIComponent(clobTokenIds[0])}`, { timeoutMs: 6000, retries: 0 }),
    clobTokenIds[1] ? fetchJson(`https://clob.polymarket.com/book?token_id=${encodeURIComponent(clobTokenIds[1])}`, { timeoutMs: 6000, retries: 0 }) : Promise.resolve({ ok: false, data: null }),
    fetchJson(`https://clob.polymarket.com/fee-rate?token_id=${encodeURIComponent(clobTokenIds[0])}`, { timeoutMs: 4000, retries: 0, cfCacheTtl: 120 }),
    matchKalshiMarket(market.question || '', Number(gammaPrices[0] || 0)),
  ]);

  // Fail closed: never charge an agent if Polymarket CLOB orderbook is unreachable!
  if (!yesBookRes.ok) {
    const err = new Error(`Polymarket CLOB orderbook unavailable (HTTP ${yesBookRes.status || 0}); payment not settled.`);
    err.statusCode = 503;
    throw err;
  }

  const baseFeeBps = Number.isFinite(Number(feeRes?.data?.base_fee))
    ? Number(feeRes.data.base_fee)
    : (market.feesEnabled ? Number(market.takerBaseFee || 0) : 0);

  const yesBook = summarizeClobBook(clobTokenIds[0], yesBookRes.data, baseFeeBps);
  const noBook = summarizeClobBook(clobTokenIds[1], noBookRes.data, baseFeeBps);
  const endMs = market.endDate ? Date.parse(market.endDate) : NaN;
  const daysToRes = Number.isFinite(endMs) ? round((endMs - Date.now()) / 86_400_000, 2) : null;
  const eventSlug = market.events?.[0]?.slug || market.slug || market.id;

  // Executable cross-venue ask/bid arbitrage math (NEVER treat midpoint differences or null/0 quotes as executable arbitrage!)
  const pBid = yesBook.best_bid !== null && yesBook.best_bid > 0 && yesBook.best_bid < 1 ? yesBook.best_bid : null;
  const pAsk = yesBook.best_ask !== null && yesBook.best_ask > 0 && yesBook.best_ask < 1 ? yesBook.best_ask : null;
  const kBid = kalshiMatch.matched && kalshiMatch.yes_bid !== null && kalshiMatch.yes_bid > 0 && kalshiMatch.yes_bid < 1 ? kalshiMatch.yes_bid : null;
  const kAsk = kalshiMatch.matched && kalshiMatch.yes_ask !== null && kalshiMatch.yes_ask > 0 && kalshiMatch.yes_ask < 1 ? kalshiMatch.yes_ask : null;

  const buyPolySellKalshiGrossBps = (pAsk !== null && kBid !== null) ? Math.round((kBid - pAsk) * 10_000) : null;
  const buyKalshiSellPolyGrossBps = (kAsk !== null && pBid !== null) ? Math.round((pBid - kAsk) * 10_000) : null;

  let bestExecDirection = null;
  let execGrossBps = null;
  let execPolyPx = null;
  let execKalshiPx = null;
  if (buyPolySellKalshiGrossBps !== null || buyKalshiSellPolyGrossBps !== null) {
    if (buyKalshiSellPolyGrossBps === null || (buyPolySellKalshiGrossBps !== null && buyPolySellKalshiGrossBps >= buyKalshiSellPolyGrossBps)) {
      bestExecDirection = 'BUY_POLYMARKET_YES_SELL_KALSHI_YES';
      execGrossBps = buyPolySellKalshiGrossBps;
      execPolyPx = pAsk;
      execKalshiPx = kBid;
    } else {
      bestExecDirection = 'BUY_KALSHI_YES_SELL_POLYMARKET_YES';
      execGrossBps = buyKalshiSellPolyGrossBps;
      execPolyPx = pBid;
      execKalshiPx = kAsk;
    }
  }

  const polyExecFeeBps = (execPolyPx !== null && execPolyPx > 0 && execPolyPx < 1)
    ? Math.round(baseFeeBps * execPolyPx * (1 - execPolyPx))
    : yesBook.dynamic_taker_fee_bps;
  const kalshiTakerFeeBps = (execKalshiPx !== null && execKalshiPx > 0 && execKalshiPx < 1)
    ? Math.ceil(700 * execKalshiPx * (1 - execKalshiPx))
    : null;
  const execNetEdgeBps = (execGrossBps !== null && kalshiTakerFeeBps !== null)
    ? (execGrossBps - polyExecFeeBps - kalshiTakerFeeBps)
    : null;

  const slip100 = yesBook.buy_slippage.find((s) => s.size_usd === 100);
  const slip1k = yesBook.buy_slippage.find((s) => s.size_usd === 1000);
  // Check the ACTUAL Polymarket book side executed by bestExecDirection (asks for BUY, bids for SELL)!
  const polySideHasDepth100 = bestExecDirection === 'BUY_KALSHI_YES_SELL_POLYMARKET_YES'
    ? (yesBook.top5_bid_depth_usd >= 100)
    : (slip100?.fillable_pct === 100);
  const executableArbDetected = Boolean(
    kalshiMatch.matched
    && execNetEdgeBps !== null
    && execNetEdgeBps > 0
    && polySideHasDepth100,
  );

  const riskFlags = [];
  if (daysToRes !== null && daysToRes <= 2) riskFlags.push('NEAR_EXPIRY_RESOLUTION_RISK');
  if (yesBook.spread_cents !== null && yesBook.spread_cents > 3) riskFlags.push(`WIDE_SPREAD (${yesBook.spread_cents}c / ${yesBook.spread_bps} bps)`);
  if (!slip1k || slip1k.fillable_pct < 100 || (slip1k.slippage_bps ?? 9999) > 250) riskFlags.push('THIN_1K_ORDERBOOK');
  if (executableArbDetected) riskFlags.push(`EXECUTABLE_CROSS_VENUE_EDGE (${execNetEdgeBps} bps net)`);
  else if (kalshiMatch.matched && Math.abs(kalshiMatch.prob_diff_bps || 0) >= 250) riskFlags.push(`NON_EXECUTABLE_MIDPOINT_GAP (mid=${kalshiMatch.prob_diff_bps} bps, exec_gross=${execGrossBps ?? 'n/a'} bps)`);

  const verdict = executableArbDetected
    ? 'ARB_SIGNAL'
    : (daysToRes !== null && daysToRes <= 1) ? 'RESOLUTION_RISK'
      : riskFlags.some((f) => f.startsWith('THIN_') || f.startsWith('WIDE_')) ? 'THIN_BOOK'
        : 'EXECUTABLE';

  const kalshiEnriched = {
    ...kalshiMatch,
    executable_direction: bestExecDirection,
    executable_gross_spread_bps: execGrossBps,
    polymarket_exec_fee_bps: kalshiMatch.matched ? polyExecFeeBps : null,
    kalshi_est_taker_fee_bps: kalshiMatch.matched ? kalshiTakerFeeBps : null,
    executable_net_edge_bps: execNetEdgeBps,
    net_arb_edge_after_fees_bps: execNetEdgeBps !== null ? Math.max(0, execNetEdgeBps) : null,
    executable_arbitrage_detected: executableArbDetected,
    resolution_rules_verified: false,
    ...(kalshiMatch.matched ? { caveat: 'Title-similarity venue comparison only; verify identical settlement rules, order size, and live book depth before executing.' } : {}),
  };

  return {
    provider: 'ultrathink-labs',
    engine: 'x402-prediction-edge',
    verdict,
    market: {
      id: String(market.id || ''),
      slug: String(market.slug || ''),
      event_slug: String(eventSlug),
      question: String(market.question || ''),
      end_date: String(market.endDate || ''),
      days_to_resolution: daysToRes,
      liquidity_usd: round(Number(market.liquidity || 0), 2),
      volume_24h_usd: round(Number(market.volume24hr || 0), 2),
      fees_enabled: baseFeeBps > 0,
      taker_base_fee_bps: baseFeeBps,
      outcomes,
      gamma_prices: gammaPrices,
      url: `https://polymarket.com/event/${eventSlug}`,
    },
    orderbooks: { yes: yesBook, no: noBook },
    kalshi_cross_venue: kalshiEnriched,
    risk_flags: riskFlags,
    sources_checked: ['polymarket_gamma', 'polymarket_clob_book', feeRes?.ok ? 'polymarket_clob_fee_rate' : 'gamma_fee_fallback', kalshiMatch.status === 'ok' ? 'kalshi_events_v2' : 'kalshi_unavailable'],
  };
}

function detectTokenChain(chainArg, address) {
  const rawAddr = String(address || '').trim();
  const cKey = String(chainArg || '').trim().toLowerCase();
  // STRICT: If caller explicitly specifies an unsupported chain, reject immediately (never silently rewrite to Base!)
  if (cKey) {
    return CHAIN_ID_MAP[cKey] ? { ok: true, cfg: CHAIN_ID_MAP[cKey] } : { ok: false, error: `Unsupported chain "${cKey}". Supported chains: solana, base, ethereum, arbitrum, polygon, bsc.` };
  }
  if (/^0x[a-fA-F0-9]{40}$/.test(rawAddr)) return { ok: true, cfg: CHAIN_ID_MAP.base };
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(rawAddr)) return { ok: true, cfg: CHAIN_ID_MAP.solana };
  return { ok: false, error: 'Invalid token address. Supply a Solana base58 mint or EVM 0x40-hex address.' };
}

/**
 * FLAGSHIP 3: /v1/x402/token-verdict
 */
export async function engineTokenVerdict({ chain = '', address = '' }) {
  const addr = String(address || '').trim();
  if (!addr) return badRequest('Supply a token address (Solana base58 mint or EVM 0x40-hex address).');
  const detected = detectTokenChain(chain, addr);
  if (!detected.ok) return badRequest(detected.error);
  const chainCfg = detected.cfg;
  const isSol = chainCfg.canonical === 'solana';

  if (isSol && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr)) return badRequest('Invalid Solana base58 mint address.');
  if (!isSol && !/^0x[a-fA-F0-9]{40}$/.test(addr)) return badRequest(`Invalid EVM 0x address for chain ${chainCfg.canonical}.`);

  const lookupAddr = isSol ? addr : addr.toLowerCase();
  const [gpRes, dexRes, rcRes] = await Promise.all([
    fetchJson(`https://api.gopluslabs.io/api/v1/${chainCfg.goplusPath}?contract_addresses=${encodeURIComponent(lookupAddr)}`, { timeoutMs: 6500, cfCacheTtl: 60 }),
    fetchJson(`https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(addr)}`, { timeoutMs: 6500, cfCacheTtl: 60 }),
    isSol ? fetchJson(`https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(addr)}/report/summary`, { timeoutMs: 5500, cfCacheTtl: 60 }) : Promise.resolve({ ok: false, data: null }),
  ]);

  const gpResult = gpRes.ok && gpRes.data?.code === 1 && gpRes.data?.result ? gpRes.data.result : {};
  const gp = gpResult[lookupAddr] || gpResult[addr] || Object.values(gpResult)[0] || null;
  const gpHasData = Boolean(gp && typeof gp === 'object' && Object.keys(gp).length > 0);
  const rcHasData = Boolean(rcRes.ok && rcRes.data && typeof rcRes.data === 'object' && 'score' in rcRes.data);

  // STRICT chain isolation: NEVER fall back to pairs from another chain!
  const allPairs = Array.isArray(dexRes.data?.pairs) ? dexRes.data.pairs : [];
  const pairs = allPairs
    .filter((p) => String(p.chainId || '').toLowerCase() === chainCfg.dexChain)
    .sort((a, b) => Number(b.liquidity?.usd || 0) - Number(a.liquidity?.usd || 0));

  // Fail closed: if neither security oracle nor DEX liquidity exists on the requested chain, do NOT charge!
  if (!gpHasData && !rcHasData && pairs.length === 0) {
    if (!gpRes.ok && !dexRes.ok) {
      const err = new Error('Token intelligence upstreams are temporarily unavailable; payment not settled.');
      err.statusCode = 503;
      throw err;
    }
    return badRequest(`Token "${addr}" was not found on chain "${chainCfg.canonical}". Verify the contract address and chain.`);
  }

  const topPair = pairs[0] || {};
  // Correct baseToken vs quoteToken price attribution (prevents USDC quote pools reporting WETH price!)
  const baseMatchedPair = pairs.find((p) => String(p.baseToken?.address || '').toLowerCase() === addr.toLowerCase());
  const isKnownUsdStable = KNOWN_USD_STABLECOINS.has(addr.toLowerCase());
  const resolvedPriceUsd = baseMatchedPair?.priceUsd
    ? Number(baseMatchedPair.priceUsd)
    : isKnownUsdStable ? 1.0 : null;
  const resolvedFdvUsd = baseMatchedPair?.fdv ? round(Number(baseMatchedPair.fdv), 2) : null;

  const totalLiq = round(pairs.slice(0, 10).reduce((s, p) => s + Number(p.liquidity?.usd || 0), 0), 2);
  const vol24h = round(pairs.slice(0, 10).reduce((s, p) => s + Number(p.volume?.h24 || 0), 0), 2);
  const oldestTs = pairs.reduce((min, p) => (p.pairCreatedAt && p.pairCreatedAt < min ? p.pairCreatedAt : min), Infinity);
  const oldestAgeHours = Number.isFinite(oldestTs) ? round((Date.now() - oldestTs) / 3_600_000, 1) : null;
  const buys24h = pairs.slice(0, 10).reduce((s, p) => s + Number(p.txns?.h24?.buys || 0), 0);
  const sells24h = pairs.slice(0, 10).reduce((s, p) => s + Number(p.txns?.h24?.sells || 0), 0);

  const gpSafe = gp || {};
  const isHoneypot = gpSafe.is_honeypot === '1' || gpSafe.is_honeypot === 1;
  // Include Solana Token-2022 transfer_fee bps alongside EVM buy_tax/sell_tax
  const solTransferFeePct = isSol && gpSafe.transfer_fee?.current_fee_rate?.fee_basis_points
    ? round(Number(gpSafe.transfer_fee.current_fee_rate.fee_basis_points) / 100, 2)
    : 0;
  const buyTaxPct = isSol ? solTransferFeePct : round(Number(gpSafe.buy_tax || 0) * 100, 2);
  const sellTaxPct = isSol ? solTransferFeePct : round(Number(gpSafe.sell_tax || 0) * 100, 2);
  const mintActive = isSol ? gpSafe.mintable?.status === '1' : gpSafe.is_mintable === '1';
  const freezeActive = isSol
    ? (gpSafe.freezable?.status === '1' || gpSafe.closable?.status === '1')
    : (gpSafe.is_blacklisted === '1' || gpSafe.transfer_pausable === '1');
  const isProxy = gpSafe.is_proxy === '1';
  const hiddenOwner = gpSafe.hidden_owner === '1' || gpSafe.can_take_back_ownership === '1';
  const holderCount = Number(gpSafe.holder_count || 0) || null;
  const top10Pct = Array.isArray(gpSafe.holders) && gpSafe.holders.length
    ? round(gpSafe.holders.slice(0, 10).reduce((s, h) => s + Number(h.percent || 0) * 100, 0), 2)
    : null;
  const rcScore = typeof rcRes.data?.score_normalised === 'number' ? rcRes.data.score_normalised : (typeof rcRes.data?.score === 'number' ? rcRes.data.score : null);
  const lpLockedPct = typeof rcRes.data?.lpLockedPct === 'number' ? round(rcRes.data.lpLockedPct, 2) : null;

  const isEstablishedInstitutional = (isKnownUsdStable || (totalLiq >= 10_000_000 && (holderCount || 0) >= 100_000))
    && !isHoneypot && sellTaxPct === 0 && (rcScore === null || rcScore <= 10);

  const hardVetoes = [];
  const warnings = [];
  const positiveSignals = [];
  let score = 100;

  // FAIL-CLOSED when security oracle returned no data!
  if (!gpHasData && !rcHasData) {
    warnings.push('SECURITY_ORACLE_NO_RECORD');
    score = Math.min(score, 55);
  }
  if (isHoneypot) { hardVetoes.push('HONEYPOT_DETECTED'); score -= 80; }
  if (sellTaxPct >= 15 || buyTaxPct >= 15) { hardVetoes.push(`EXTREME_TAX (buy=${buyTaxPct}%, sell=${sellTaxPct}%)`); score -= 45; }
  else if (sellTaxPct > 2 || buyTaxPct > 2) { warnings.push(`ELEVATED_TAX (buy=${buyTaxPct}%, sell=${sellTaxPct}%)`); score -= 12; }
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
  if (gpHasData && !isHoneypot && !freezeActive && !mintActive) positiveSignals.push('NO_HONEYPOT_OR_MINT_FREEZE_TRAPS');
  if (oldestAgeHours !== null && oldestAgeHours >= 720) positiveSignals.push('ESTABLISHED_POOL_AGE_30D_PLUS');

  const safetyScore = clampInt(score, 50, 0, 100);
  const verdict = (hardVetoes.length > 0 || safetyScore < 45)
    ? 'AVOID'
    : (!gpHasData && !rcHasData) || warnings.length > 0 || safetyScore < 75 ? 'WARN'
      : 'CLEAR';

  const liqToFdvPct = resolvedFdvUsd && resolvedFdvUsd > 0 ? round((totalLiq / resolvedFdvUsd) * 100, 3) : null;
  const volToLiqRatio = totalLiq > 0 ? round(vol24h / totalLiq, 3) : null;
  const buySellRatio24h = (buys24h + sells24h) > 0 ? round(buys24h / (buys24h + sells24h), 4) : null;
  const riskBreakdown = {
    contract_score: clampInt(100 - (isHoneypot ? 80 : 0) - (hiddenOwner ? 30 : 0) - (freezeActive ? (isEstablishedInstitutional ? 10 : 35) : 0) - (mintActive ? (isEstablishedInstitutional ? 5 : 18) : 0) - (isProxy ? (isEstablishedInstitutional ? 5 : 10) : 0), 50, 0, 100),
    liquidity_score: clampInt(totalLiq >= 1_000_000 ? 100 : totalLiq >= 100_000 ? 80 : totalLiq >= 10_000 ? 55 : 15, 50, 0, 100),
    holder_score: clampInt(top10Pct === null ? 65 : isEstablishedInstitutional ? 90 : top10Pct > 60 ? 35 : top10Pct > 35 ? 70 : 95, 65, 0, 100),
    tax_score: clampInt(sellTaxPct >= 15 || buyTaxPct >= 15 ? 10 : sellTaxPct > 2 || buyTaxPct > 2 ? 65 : 100, 100, 0, 100),
  };

  return {
    provider: 'ultrathink-labs',
    engine: 'x402-token-verdict',
    verdict,
    safety_score: safetyScore,
    risk_breakdown: riskBreakdown,
    chain: chainCfg.canonical,
    address: addr,
    token: {
      name: String(gpSafe.token_name || gpSafe.metadata?.name || baseMatchedPair?.baseToken?.name || (isKnownUsdStable ? 'USD Stablecoin' : '')),
      symbol: String(gpSafe.token_symbol || gpSafe.metadata?.symbol || baseMatchedPair?.baseToken?.symbol || ''),
      price_usd: resolvedPriceUsd,
      fdv_usd: resolvedFdvUsd,
      holder_count: holderCount,
    },
    security: {
      is_honeypot: isHoneypot,
      buy_tax_pct: buyTaxPct,
      sell_tax_pct: sellTaxPct,
      mint_authority_active: mintActive,
      freeze_authority_active: freezeActive,
      is_proxy: isProxy,
      hidden_owner: hiddenOwner,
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
      primary_dex: String(topPair.dexId || ''),
      oldest_pair_age_hours: oldestAgeHours,
      txns_24h_buys: buys24h,
      txns_24h_sells: sells24h,
      buy_sell_ratio_24h: buySellRatio24h,
    },
    hard_vetoes: hardVetoes,
    warnings,
    positive_signals: positiveSignals,
    sources_checked: [
      gpHasData ? 'goplus_security' : 'goplus_no_record',
      pairs.length ? 'dexscreener' : 'dexscreener_no_pairs_on_chain',
      ...(isSol ? [rcHasData ? 'rugcheck' : 'rugcheck_unavailable'] : []),
    ],
  };
}

/**
 * FLAGSHIP 4A: /v1/x402/company-compliance-dd
 * Fixed property mappings (dsgvo_privacy.remote_google_fonts_detected, email_auth.has_dmarc,
 * has_ucp_manifest, has_llms_txt) and exact SIREN-level BODACC entity matching.
 */
export async function engineCompanyComplianceDd({ q = '', country = 'FR', url = '', vatCountry = '', vatNumber = '' }) {
  const cleanQ = String(q || '').trim();
  const cleanCountry = String(country || 'FR').trim().toUpperCase();
  const cleanUrl = String(url || '').trim();
  const cleanVatC = String(vatCountry || '').trim().toUpperCase();
  const cleanVatN = String(vatNumber || '').trim();

  if (!cleanQ && !cleanUrl && !(cleanVatC && cleanVatN)) {
    return badRequest('Supply at least one of: q (company name/ID), url (public HTTPS site), or vat_country+vat_number.');
  }

  let kybFailed = false;
  let kybErrorMsg = '';
  let bodaccFailed = false;
  const needKyb = Boolean(cleanQ || (cleanVatC && cleanVatN));
  const needBodacc = Boolean(cleanCountry === 'FR' && cleanQ);

  const [kybRows, bodaccRaw, siteRes, ucpRes] = await Promise.all([
    needKyb
      ? engineEuLatamKyb({ query: cleanQ, country: cleanCountry, vatCountry: cleanVatC, vatNumber: cleanVatN, limit: 8 }).catch((e) => {
          kybFailed = true;
          kybErrorMsg = e?.message || 'KYB registry unavailable';
          return [];
        })
      : Promise.resolve([]),
    needBodacc
      ? engineFranceBodacc({ query: cleanQ, family: 'collective', limit: 10 }).catch(() => {
          bodaccFailed = true;
          return [];
        })
      : Promise.resolve([]),
    cleanUrl ? auditEuSiteCompliance(cleanUrl) : Promise.resolve(null),
    cleanUrl ? auditUcpAndAgenticCommerce(cleanUrl) : Promise.resolve(null),
  ]);

  if (siteRes?.blocked_ssrf || ucpRes?.blocked_ssrf) {
    return badRequest('Blocked SSRF: target url must be a public HTTP/HTTPS host.');
  }
  // Fail closed: NEVER return HTTP 200 / KYB_NO_REGISTRY_MATCH, cache, or settle x402 payment when required KYB lookup fails!
  if (needKyb && kybFailed) {
    const err = new Error(`Required KYB registry failed (${kybErrorMsg}); response not cached and payment not settled.`);
    err.statusCode = 503;
    throw err;
  }

  // Exact entity-level SIREN matching so unrelated SMEs sharing a common word ("MISTRAL") never trigger false HIGH_RISK!
  const matchedSirens = new Set(
    (Array.isArray(kybRows) ? kybRows : [])
      .map((r) => String(r.siren || r.registration_id || '').replace(/\D/g, ''))
      .filter((s) => s.length === 9),
  );
  const allBodacc = Array.isArray(bodaccRaw) ? bodaccRaw : [];
  const exactInsolvency = allBodacc.filter((b) => {
    const s = String(b.siren || '').replace(/\D/g, '');
    return s.length === 9 && matchedSirens.has(s);
  });

  const findings = [];
  const remediation = [];
  let score = 70;

  if (kybRows.length > 0) {
    score += 10;
    findings.push(`KYB_VERIFIED (${kybRows.length} sovereign registry match(es))`);
  } else if (cleanQ || cleanVatN) {
    score -= 12;
    findings.push('KYB_NO_REGISTRY_MATCH');
    remediation.push('Verify legal entity spelling, SIREN/CNPJ/LEI identifier, or query country=GLOBAL (GLEIF).');
  }

  if (bodaccFailed) {
    findings.push('FR_BODACC_UNAVAILABLE');
  } else if (exactInsolvency.length > 0) {
    score -= 35;
    findings.push(`FR_BODACC_EXACT_SIREN_INSOLVENCY (${exactInsolvency.length})`);
    remediation.push('Review France BODACC collective procedure / liquidation notices matching this exact SIREN before extending credit.');
  }

  if (siteRes && !siteRes.error) {
    const sScore = Number(siteRes.compliance_score ?? 70);
    score = Math.round((score + sScore) / 2);
    if (siteRes.dsgvo_privacy?.remote_google_fonts_detected) {
      findings.push('DSGVO_EXTERNAL_GOOGLE_FONTS');
      remediation.push('Self-host webfonts locally to eliminate LG München DSGVO IP-transfer risk.');
    }
    if (siteRes.email_auth?.has_dmarc === false) {
      findings.push('MISSING_DMARC_RECORD');
      remediation.push('Publish a DNS TXT _dmarc policy to protect domain email spoofing.');
    } else if (siteRes.email_auth?.has_dmarc === true) {
      findings.push('DMARC_VERIFIED');
    }
  }

  if (ucpRes && !ucpRes.error && !ucpRes.partial) {
    if (ucpRes.has_ucp_manifest) { findings.push('GOOGLE_UCP_MANIFEST_LIVE'); score += 6; }
    else remediation.push('Publish /.well-known/ucp to enable Google Universal Commerce Protocol discovery.');
    if (ucpRes.has_llms_txt) { findings.push('LLMS_TXT_LIVE'); score += 4; }
    else remediation.push('Publish /llms.txt for AI crawler discovery.');
  }

  const complianceScore = clampInt(score, 60, 0, 100);
  const verdict = (exactInsolvency.length > 0 || complianceScore < 45) ? 'HIGH_RISK' : complianceScore < 75 ? 'REVIEW' : 'CLEAR';

  return {
    provider: 'ultrathink-labs',
    engine: 'x402-company-compliance-dd',
    verdict,
    compliance_score: complianceScore,
    query: { q: cleanQ, country: cleanCountry, url: cleanUrl, vat_country: cleanVatC, vat_number: cleanVatN },
    kyb_matches: Array.isArray(kybRows) ? kybRows : [],
    insolvency_notices: exactInsolvency,
    bodacc_status: needBodacc ? (bodaccFailed ? 'unavailable' : 'ok') : 'not_applicable',
    unrelated_name_bodacc_count: Math.max(0, allBodacc.length - exactInsolvency.length),
    site_compliance: siteRes,
    ucp_agentic_readiness: ucpRes,
    findings,
    remediation_steps: remediation,
    sources_checked: [
      ...(needKyb ? ['eu_latam_kyb'] : []),
      ...(needBodacc ? [bodaccFailed ? 'france_bodacc_unavailable' : 'france_bodacc'] : []),
      ...(cleanUrl ? ['eu_site_compliance', 'google_ucp_audit'] : []),
    ],
  };
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return code >= 32 && code <= 126 ? String.fromCharCode(code) : ' ';
    });
}

/** O(n) non-backtracking HTML comment/tag stripper with strict tag-boundary & spaced closing tag handling. */
function isTagBoundaryChar(ch) {
  return !ch || ch === '>' || ch === '/' || ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

function stripCommentLinear(html) {
  let out = '';
  let pos = 0;
  while (pos < html.length) {
    const start = html.indexOf('<!--', pos);
    if (start === -1) { out += html.slice(pos); break; }
    out += html.slice(pos, start);
    const end = html.indexOf('-->', start + 4);
    if (end === -1) break;
    out += ' ';
    pos = end + 3;
  }
  return out;
}

function stripTagBlockLinear(html, tag) {
  const low = html.toLowerCase();
  const openNeedle = `<${tag}`;
  const closeNeedle = `</${tag}`;
  let out = '';
  let pos = 0;
  while (pos < html.length) {
    const start = low.indexOf(openNeedle, pos);
    if (start === -1) { out += html.slice(pos); break; }
    const nextCh = low[start + openNeedle.length];
    if (!isTagBoundaryChar(nextCh)) {
      out += html.slice(pos, start + openNeedle.length);
      pos = start + openNeedle.length;
      continue;
    }
    out += html.slice(pos, start);
    const openEnd = html.indexOf('>', start + openNeedle.length);
    if (openEnd === -1) break;
    // Handle self-closing tags like <svg/> cleanly
    if (html[openEnd - 1] === '/') { pos = openEnd + 1; continue; }
    let searchClose = openEnd + 1;
    let closedAt = -1;
    while (searchClose < html.length) {
      const cIdx = low.indexOf(closeNeedle, searchClose);
      if (cIdx === -1) break;
      const cNext = low[cIdx + closeNeedle.length];
      if (!isTagBoundaryChar(cNext)) { searchClose = cIdx + closeNeedle.length; continue; }
      const cEnd = html.indexOf('>', cIdx + closeNeedle.length);
      closedAt = cEnd === -1 ? html.length : cEnd + 1;
      break;
    }
    if (closedAt === -1) break;
    out += ' ';
    pos = closedAt;
  }
  return out;
}

export function htmlToCleanMarkdown(html, maxChars = 12000) {
  let s = stripCommentLinear(String(html || ''));
  for (const tag of ['script', 'style', 'noscript', 'svg', 'iframe', 'template']) {
    s = stripTagBlockLinear(s, tag);
  }
  // Linear single-pass tag tokenizer — strictly O(n), zero backtracking
  let out = '';
  let i = 0;
  const len = s.length;
  while (i < len && out.length < maxChars * 2) {
    const lt = s.indexOf('<', i);
    if (lt === -1) { out += s.slice(i); break; }
    if (lt > i) out += s.slice(i, lt);
    const gt = s.indexOf('>', lt + 1);
    if (gt === -1) break;
    const tagRaw = s.slice(lt + 1, gt).trim().toLowerCase();
    const tagName = tagRaw.split(/[\s/]/, 1)[0];
    if (tagName === 'h1') out += '\n# ';
    else if (tagName === 'h2') out += '\n## ';
    else if (tagName === 'h3') out += '\n### ';
    else if (tagName === 'li') out += '\n- ';
    else if (tagName === 'p' || tagName === 'div' || tagName === 'section' || tagName === 'article' || tagName === 'br' || tagName === 'tr' || tagName === '/h1' || tagName === '/h2' || tagName === '/h3') out += '\n';
    else out += ' ';
    i = gt + 1;
  }
  const clean = decodeHtmlEntities(out).replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
  return clean.slice(0, maxChars);
}

/** O(n) linear detector for hidden CSS prompt-injection traps (zero backtracking on 50k style attrs). */
function detectHiddenCssInjectionLinear(html) {
  const s = String(html || '');
  const low = s.toLowerCase();
  const markers = ['display:none', 'display: none', 'opacity:0', 'opacity: 0', 'font-size:0', 'font-size: 0'];
  const payloadRe = /(?:ignore\s+previous|system\s+prompt|override\s+instructions|developer\s+instructions)/i;
  for (const mk of markers) {
    let pos = 0;
    let hits = 0;
    while (pos < low.length && hits < 200) {
      const idx = low.indexOf(mk, pos);
      if (idx === -1) break;
      hits++;
      const gt = s.indexOf('>', idx);
      if (gt === -1 || gt - idx > 250) { pos = idx + mk.length; continue; }
      const nextLt = s.indexOf('<', gt + 1);
      const inner = s.slice(gt + 1, nextLt === -1 ? Math.min(s.length, gt + 260) : Math.min(nextLt, gt + 260));
      const m = inner.match(payloadRe);
      if (m) return { pattern: 'hidden_css_text', severity: 'HIGH', snippet: inner.trim().slice(0, 120) };
      pos = gt + 1;
    }
  }
  return null;
}

export function scanPromptInjection(html, markdown) {
  const matches = [];
  const boundedHtml = String(html || '').slice(0, 250_000);
  const boundedMd = String(markdown || '').slice(0, 250_000);
  for (const p of PROMPT_INJECTION_PATTERNS) {
    const hit = boundedHtml.match(p.re) || boundedMd.match(p.re);
    if (hit) matches.push({ pattern: p.id, severity: p.severity, snippet: String(hit[0]).slice(0, 120) });
  }
  const hiddenHit = detectHiddenCssInjectionLinear(boundedHtml);
  if (hiddenHit) matches.push(hiddenHit);
  const risk = matches.some((m) => m.severity === 'HIGH')
    ? 'HIGH'
    : matches.some((m) => m.severity === 'MEDIUM')
      ? 'MEDIUM'
      : matches.length ? 'LOW' : 'NONE';
  return { detected: matches.length > 0, risk, matches };
}

/** O(n) linear extractors for <title>, <meta name="description">, <link rel="canonical">, and <a href=> count. */
function extractAttrLinear(tagStr, attrName) {
  const low = tagStr.toLowerCase();
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]{0,600})"|'([^']{0,600})')`, 'i');
  const m = tagStr.match(re);
  if (m) return (m[1] ?? m[2] ?? '').trim();
  const idx = low.indexOf(`${attrName}=`);
  if (idx === -1) return '';
  return tagStr.slice(idx + attrName.length + 1).split(/[\s>]/, 1)[0].replace(/^["']|["']$/g, '').trim();
}

function extractHeadMetadataLinear(html, fallbackUrl) {
  const head = String(html || '').slice(0, 65_536);
  const low = head.toLowerCase();
  let title = '';
  const tOpen = low.indexOf('<title');
  if (tOpen !== -1 && isTagBoundaryChar(low[tOpen + 6])) {
    const tGt = head.indexOf('>', tOpen + 6);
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
    const gt = head.indexOf('>', lt + 1);
    if (gt === -1) break;
    if (gt - lt <= 800) {
      const tagBody = head.slice(lt + 1, gt);
      const tLow = tagBody.trimStart().toLowerCase();
      if (tLow.startsWith('meta') && isTagBoundaryChar(tLow[4])) {
        const mName = extractAttrLinear(tagBody, 'name').toLowerCase();
        const mProp = extractAttrLinear(tagBody, 'property').toLowerCase();
        const mContent = decodeHtmlEntities(extractAttrLinear(tagBody, 'content'));
        if (!metaDesc && mName === 'description') metaDesc = mContent;
        else if (mProp === 'og:title' && !openGraph.og_title) openGraph.og_title = mContent;
        else if (mProp === 'og:description' && !openGraph.og_description) openGraph.og_description = mContent;
        else if (mProp === 'og:image' && !openGraph.og_image) openGraph.og_image = mContent;
        else if (mProp === 'og:type' && !openGraph.og_type) openGraph.og_type = mContent;
      } else if (canonical === fallbackUrl && tLow.startsWith('link') && isTagBoundaryChar(tLow[4])) {
        if (extractAttrLinear(tagBody, 'rel').toLowerCase() === 'canonical') {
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

function countLinksLinear(html) {
  const low = String(html || '').toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos < low.length) {
    const idx = low.indexOf('<a', pos);
    if (idx === -1) break;
    if (!isTagBoundaryChar(low[idx + 2])) { pos = idx + 2; continue; }
    const gt = low.indexOf('>', idx + 2);
    if (gt === -1) break;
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
    res = await safeFetchText(rawUrl, { timeoutMs: 9000, maxBytes: 1_200_000 });
    if (res.blocked_ssrf) return badRequest(`Blocked SSRF: ${res.error || 'private or forbidden host'}`);
    if (!res.ok) {
      const err = new Error(`Target URL fetch failed (HTTP ${res.status || 0}: ${res.error || 'unreachable'}).`);
      err.statusCode = 503;
      throw err;
    }
  }

  const html = res.text || '';
  const { title, metaDesc, canonical, openGraph } = extractHeadMetadataLinear(html, res.url);

  const jsonLd = [];
  const lowHtml = html.toLowerCase();
  let ldPos = 0;
  while (jsonLd.length < 6) {
    const idx = lowHtml.indexOf('application/ld+json', ldPos);
    if (idx === -1) break;
    const bodyStart = html.indexOf('>', idx);
    const bodyEnd = bodyStart !== -1 ? lowHtml.indexOf('</script>', bodyStart) : -1;
    if (bodyStart === -1 || bodyEnd === -1) break;
    try { jsonLd.push(JSON.parse(html.slice(bodyStart + 1, bodyEnd).trim())); } catch { /* ignore malformed */ }
    ldPos = bodyEnd + 9;
  }

  const emails = [...new Set((html.slice(0, 250_000).match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g) || [])
    .filter((e) => !/\.(?:png|jpg|jpeg|svg|webp|gif|css|js)$/i.test(e)))].slice(0, 15);
  const linksCount = countLinksLinear(html);

  const tech = [];
  if (lowHtml.includes('cdn.shopify.com') || lowHtml.includes('shopify.theme')) tech.push('Shopify');
  if (lowHtml.includes('__next_data__') || lowHtml.includes('/_next/static/')) tech.push('Next.js');
  if (lowHtml.includes('wp-content/') || lowHtml.includes('wp-includes/')) tech.push('WordPress');
  if (lowHtml.includes('cloudflare') || (res.headers?.get?.('server') || '').toLowerCase().includes('cloudflare')) tech.push('Cloudflare');
  if (lowHtml.includes('googletagmanager.com') || lowHtml.includes('gtag(')) tech.push('Google Analytics/GTM');
  if (lowHtml.includes('js.stripe.com')) tech.push('Stripe');

  const markdown = htmlToCleanMarkdown(html, safeMax);
  const wordCount = markdown ? markdown.split(/\s+/).filter(Boolean).length : 0;
  const estimatedTokens = Math.ceil(markdown.length / 4);
  const headings = extractHeadingsLinear(markdown);
  const inj = scanPromptInjection(html, markdown);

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
