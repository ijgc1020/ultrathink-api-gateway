import { completePublicHit, regionalCache } from './utils.js';

/**
 * Two-Tier Cloudflare Edge Data Cache (L1 isolate TTL LRU + L2 caches.default)
 * and 5-Asset Free Sandbox Demo Wedge allowlists (v4.0.0).
 *
 * Security invariants:
 * - NEVER caches HTTP 402 challenges, auth decisions, or error payloads.
 * - NEVER bypasses x402 verify -> execute -> settle flow.
 * - Clones L1 objects so concurrent callers cannot mutate cached entries.
 */

const L1_CACHE = new Map();
const IN_FLIGHT = new Map();
const L1_MAX_ENTRIES = 128;

export const DEMO_EQUITY_TICKERS = new Set([
  'NVDA', 'AAPL', 'MSFT', 'GOOGL', 'TSLA',
  '0001045810', '0000320193', '0000789019', '0001652044', '0001318605',
]);

export const DEMO_PREDICTION_QUERIES = new Set([
  '', 'bitcoin', 'btc', 'ethereum', 'eth', 'fed', 'ai',
]);

export const DEMO_TOKEN_ADDRESSES = new Set([
  'So11111111111111111111111111111111111111112', // Wrapped SOL
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // Solana USDC
  '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', // Base USDC
  '0x4200000000000000000000000000000000000006', // Base WETH
]);

export const DEMO_COMPLIANCE_QUERIES = new Set([
  'mistral', 'sap', 'spotify', 'eurocompliancestudio',
]);

export const DEMO_WEB_HOSTS = new Set([
  'eurocompliancestudio.com', 'www.eurocompliancestudio.com', 'example.com', 'www.example.com',
]);

function safeClone(val) {
  try {
    return structuredClone(val);
  } catch {
    return JSON.parse(JSON.stringify(val));
  }
}

function l1Set(hashedKey, rawKey, data, ttlMs) {
  const now = Date.now();
  if (L1_CACHE.size >= L1_MAX_ENTRIES) {
    for (const [k, v] of L1_CACHE) {
      if (v.expires <= now) L1_CACHE.delete(k);
    }
  }
  while (L1_CACHE.size >= L1_MAX_ENTRIES) {
    const oldest = L1_CACHE.keys().next().value;
    if (oldest === undefined) break;
    L1_CACHE.delete(oldest);
  }
  L1_CACHE.set(hashedKey, { key: rawKey, expires: now + ttlMs, data: safeClone(data) });
}

function hashCacheKey(raw) {
  const s = String(raw || '');
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xffff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function buildCacheRequest(hashedKey) {
  return new Request(`https://cache.ultrathink.internal/v427/${hashedKey}`, { method: 'GET' });
}

export function isCacheablePayload(data) {
  if (!data || typeof data !== 'object' || data.__httpError || data.error || data.partial || data.site_compliance?.partial) return false;
  if (data.source_status && Object.values(data.source_status).some(s =>
      !['ok','empty','not_applicable'].includes(s?.status))) return false;
  if (data.fundamentals?.status === 'unavailable') return false;
  if (data.federal_contracts_12m?.status === 'unavailable') return false;
  if (data.kalshi_cross_venue?.status === 'unavailable') return false;
  if (Array.isArray(data.sources_checked)) {
    for (const s of data.sources_checked) {
      const str = String(s || '');
      if (str.endsWith('_unavailable')) return false;
    }
    if (data.sources_checked.includes('goplus_no_record') && !data.sources_checked.includes('rugcheck')) {
      return false;
    }
  }
  return true;
}

/**
 * Execute computeFn with L1 isolate TTL LRU + L2 Cloudflare Edge Cache.
 * Only caches clean, non-degraded JSON objects (never __httpError, errors, or unavailable sub-sources).
 */
export async function runEdgeCached(cacheKey, ttlSec, computeFn, ctx = null, acceptRegional = null) {
  const t0 = Date.now();
  const safeTtl = Math.max(0, Math.min(3600, Math.trunc(Number(ttlSec) || 0)));
  if (!cacheKey || safeTtl <= 0) {
    const data = await computeFn();
    return { data, cacheStatus: 'BYPASS', computeMs: Date.now() - t0 };
  }

  const hashedKey = hashCacheKey(cacheKey);
  const now = Date.now();
  const l1 = L1_CACHE.get(hashedKey);
  if (l1 && l1.key === cacheKey && l1.expires > now) {
    // True LRU: promote recently read entry to most-recent insertion position
    L1_CACHE.delete(hashedKey);
    L1_CACHE.set(hashedKey, l1);
    return { data: safeClone(l1.data), cacheStatus: 'L1_HIT', computeMs: Date.now() - t0 };
  }
  if (l1 && l1.expires <= now) L1_CACHE.delete(hashedKey);

  // Only identical, cacheable computations are eligible. Verification and
  // settlement still run independently in the caller for every paid request.
  const pending = IN_FLIGHT.get(hashedKey);
  if (pending && pending.key === cacheKey && pending.ttl === safeTtl) {
    const shared = await pending.promise;
    return { data: safeClone(shared.data), cacheStatus: 'COALESCED', computeMs: Date.now() - t0 };
  }
  if (pending || IN_FLIGHT.size >= L1_MAX_ENTRIES) return loadFresh(hashedKey, cacheKey, safeTtl, computeFn, ctx, t0, acceptRegional);
  const task = { key: cacheKey, ttl: safeTtl, promise: loadFresh(hashedKey, cacheKey, safeTtl, computeFn, ctx, t0, acceptRegional) };
  IN_FLIGHT.set(hashedKey, task);
  try {
    return await task.promise;
  } finally {
    if (IN_FLIGHT.get(hashedKey) === task) IN_FLIGHT.delete(hashedKey);
  }
}

async function loadFresh(hashedKey, rawKey, safeTtl, computeFn, ctx, t0, acceptRegional) {
  const edgeCache = regionalCache();
  let cacheReq = null;
  if (edgeCache) {
    try {
      cacheReq = buildCacheRequest(hashedKey);
      const hit = await edgeCache.match(cacheReq);
      if (completePublicHit(hit)) {
        const expires = Number(hit.headers.get('x-ut-expires'));
        const parsed = await hit.json();
        const remaining = expires - Date.now();
        if (Number.isFinite(remaining) && remaining > 0 && isCacheablePayload(parsed) && (!acceptRegional || acceptRegional(parsed))) {
          l1Set(hashedKey, rawKey, parsed, Math.min(remaining, Math.min(safeTtl, 60) * 1000));
          return { data: parsed, cacheStatus: 'L2_HIT', computeMs: Date.now() - t0 };
        }
      }
    } catch {
      // A failed regional read can still be repaired by a successful write.
    }
  }

  const data = await computeFn();
  const computeMs = Date.now() - t0;

  if (isCacheablePayload(data)) {
    l1Set(hashedKey, rawKey, data, Math.min(safeTtl, 60) * 1000);
    if (edgeCache && cacheReq) {
      try {
        const resp = new Response(JSON.stringify(data), {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'x-ut-expires': String(Date.now() + safeTtl * 1000),
            'cache-control': `public, max-age=${safeTtl}, s-maxage=${safeTtl}`,
          },
        });
        const putPromise = edgeCache.put(cacheReq, resp).catch(() => {});
        if (typeof ctx?.waitUntil === 'function') ctx.waitUntil(putPromise);
        else await putPromise;
      } catch {
        // Ignore L2 cache write error
      }
    }
  }

  return { data, cacheStatus: 'MISS', computeMs };
}

export function clearL1EdgeCache() {
  L1_CACHE.clear();
  IN_FLIGHT.clear();
}

function isSafeDemoUrl(rawUrl, allowedHosts) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') return false;
    return allowedHosts.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isFreeDemoAllowed(kind, params = {}) {
  if (kind === 'equity') {
    const raw = String(params.ticker || 'NVDA').trim().toUpperCase().replace(/-USD$/i, '');
    return DEMO_EQUITY_TICKERS.has(raw);
  }
  if (kind === 'prediction') {
    if (String(params.slug || '').trim() || String(params.marketId || params.market_id || '').trim()) return false;
    const q = String(params.query || params.q || '').trim().toLowerCase();
    return DEMO_PREDICTION_QUERIES.has(q);
  }
  if (kind === 'token') {
    const addr = String(params.address || params.mint || '').trim();
    const evm = addr.startsWith('0x');
    const chain = String(params.chain || '').trim().toLowerCase();
    return (evm ? ['', 'base', '8453'] : ['', 'sol', 'solana']).includes(chain)
      && DEMO_TOKEN_ADDRESSES.has(evm ? addr.toLowerCase() : addr);
  }
  if (kind === 'compliance') {
    const q = String(params.q || params.query || params.company || '').trim().toLowerCase();
    const vat = String(params.vatNumber || params.vat_number || params.vat || '').trim();
    if (vat) return false;
    const rawUrl = String(params.url || params.domain || '').trim();
    if (rawUrl) {
      const complianceHosts = new Set([...DEMO_WEB_HOSTS, 'mistral.ai', 'www.mistral.ai']);
      if (!isSafeDemoUrl(rawUrl, complianceHosts)) return false;
    }
    return DEMO_COMPLIANCE_QUERIES.has(q);
  }
  if (kind === 'web') {
    if (params.max_chars > 12000) return false;
    const rawUrl = String(params.url || '').trim();
    if (!rawUrl) return false;
    return isSafeDemoUrl(rawUrl, DEMO_WEB_HOSTS);
  }
  return false;
}
