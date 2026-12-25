import { adjustIsolateCacheBytes, completePublicHit, ISOLATE_CACHE_MAX_BYTES, isolateCacheBytes, regionalCache, sha256Hex } from './utils.js';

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
const L1_MAX_ENTRIES = 128;
const L1_MAX_SINGLE_BYTES = 2 * 1024 * 1024;
let l1TrackedBytes = 0;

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

function estimateBytes(val) {
  try { return JSON.stringify(val).length * 2; } catch { return 4096; }
}

function l1Delete(k) {
  const existing = L1_CACHE.get(k);
  if (!existing) return;
  L1_CACHE.delete(k);
  l1TrackedBytes = Math.max(0, l1TrackedBytes - (existing.bytes || 0));
  adjustIsolateCacheBytes(-(existing.bytes || 0));
}

function l1Set(hashedKey, rawKey, data, ttlMs, staleUntilMs = 0, fetchedAt = '') {
  const entryBytes = estimateBytes(data);
  if (entryBytes > L1_MAX_SINGLE_BYTES) return;
  if (L1_CACHE.has(hashedKey)) l1Delete(hashedKey);
  const now = Date.now();
  if (L1_CACHE.size >= L1_MAX_ENTRIES || isolateCacheBytes() + entryBytes > ISOLATE_CACHE_MAX_BYTES) {
    for (const [k, v] of L1_CACHE) {
      if (Math.max(v.expires, v.staleUntil || 0) <= now) l1Delete(k);
    }
  }
  while (L1_CACHE.size >= L1_MAX_ENTRIES || (L1_CACHE.size > 0 && isolateCacheBytes() + entryBytes > ISOLATE_CACHE_MAX_BYTES)) {
    const oldest = L1_CACHE.keys().next().value;
    if (oldest === undefined) break;
    l1Delete(oldest);
  }
  if (isolateCacheBytes() + entryBytes > ISOLATE_CACHE_MAX_BYTES) return;
  L1_CACHE.set(hashedKey, {
    key: rawKey,
    bytes: entryBytes,
    expires: now + ttlMs,
    staleUntil: staleUntilMs,
    fetchedAt: fetchedAt || new Date(now).toISOString(),
    data: safeClone(data),
  });
  l1TrackedBytes += entryBytes;
  adjustIsolateCacheBytes(entryBytes);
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
  return new Request(`https://api.eurocompliancestudio.com/__edge_cache/v490/${hashedKey}`, { method: 'GET' });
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
 * Optional opt-in `options.staleIfErrorSec` (>0, free public feeds only — NEVER x402/demo/paid MCP)
 * retains validated complete snapshots up to `ttlSec + staleIfErrorSec` to serve on upstream 503.
 */
export async function runEdgeCached(cacheKey, ttlSec, computeFn, ctx = null, acceptRegional = null, options = null) {
  const t0 = Date.now();
  const safeTtl = Math.max(0, Math.min(3600, Math.trunc(Number(ttlSec) || 0)));
  const staleSec = Math.max(0, Math.min(86400, Math.trunc(Number(options?.staleIfErrorSec) || 0)));
  if (!cacheKey || safeTtl <= 0) {
    const data = await computeFn();
    return { data, cacheStatus: 'BYPASS', computeMs: Date.now() - t0 };
  }

  const hashedKey = hashCacheKey(cacheKey);
  const now = Date.now();
  const l1 = L1_CACHE.get(hashedKey);
  let l1Stale = null;
  if (l1 && l1.key === cacheKey && l1.expires > now) {
    // True LRU: promote recently read entry to most-recent insertion position
    L1_CACHE.delete(hashedKey);
    L1_CACHE.set(hashedKey, l1);
    return { data: safeClone(l1.data), cacheStatus: 'L1_HIT', computeMs: Date.now() - t0 };
  }
  if (l1 && l1.expires <= now) {
    if (staleSec > 0 && l1.key === cacheKey && l1.staleUntil > now) {
      l1Stale = { data: safeClone(l1.data), fetchedAt: l1.fetchedAt };
    } else {
      l1Delete(hashedKey);
    }
  }

  // Each request runs its own I/O context (never share live fetch Promises across
  // Cloudflare Workers requests, which violates handle_cross_request_promise_resolution).
  // Warm value sharing happens safely through L1_CACHE (plain cloned values) + L2 caches.default.
  return loadFresh(hashedKey, cacheKey, safeTtl, staleSec, computeFn, ctx, t0, acceptRegional, l1Stale);
}

async function loadFresh(hashedKey, rawKey, safeTtl, staleSec, computeFn, ctx, t0, acceptRegional, l1Stale = null) {
  const edgeCache = regionalCache();
  let cacheReq = null;
  let keyDigest = null;
  let staleCandidate = l1Stale;
  if (edgeCache) {
    try {
      keyDigest = await sha256Hex(rawKey);
      cacheReq = buildCacheRequest(keyDigest);
      const hit = await edgeCache.match(cacheReq);
      if (completePublicHit(hit) && hit.headers.get('x-ut-cache-key') === keyDigest) {
        const expires = Number(hit.headers.get('x-ut-expires'));
        const staleUntil = Number(hit.headers.get('x-ut-stale-until') || 0);
        const parsed = await hit.json();
        const now = Date.now();
        const remaining = expires - now;
        const fetchedAt = hit.headers.get('x-ut-fetched-at') || parsed?.fetched || parsed?.scan?.checked_at || new Date(now).toISOString();
        if (Number.isFinite(remaining) && remaining > 0 && isCacheablePayload(parsed) && (!acceptRegional || acceptRegional(parsed, false))) {
          const l1StaleUntil = staleSec > 0 ? Math.max(staleUntil, now + (safeTtl + staleSec) * 1000) : 0;
          l1Set(hashedKey, rawKey, parsed, Math.min(remaining, Math.min(safeTtl, 60) * 1000), l1StaleUntil, fetchedAt);
          return { data: parsed, cacheStatus: 'L2_HIT', computeMs: Date.now() - t0 };
        }
        if (staleSec > 0 && !staleCandidate && Number.isFinite(staleUntil) && staleUntil > now
            && isCacheablePayload(parsed) && (!acceptRegional || acceptRegional(parsed, true))) {
          staleCandidate = { data: parsed, fetchedAt };
        }
      } else {
        hit?.body?.cancel?.().catch?.(() => {});
      }
    } catch {
      // A failed regional read can still be repaired by a successful write.
    }
  }

  let data;
  try {
    data = await computeFn();
  } catch (err) {
    if (staleSec > 0 && staleCandidate && err?.statusCode !== 400) {
      return {
        data: { ...safeClone(staleCandidate.data), stale: true, fetched_at: staleCandidate.fetchedAt },
        cacheStatus: 'STALE-IF-ERROR',
        stale: true,
        fetchedAt: staleCandidate.fetchedAt,
        computeMs: Date.now() - t0,
      };
    }
    throw err;
  }
  const computeMs = Date.now() - t0;

  if (isCacheablePayload(data)) {
    const now = Date.now();
    const fetchedAt = data?.fetched || data?.scan?.checked_at || new Date(now).toISOString();
    const l1StaleUntil = staleSec > 0 ? now + (safeTtl + staleSec) * 1000 : 0;
    l1Set(hashedKey, rawKey, data, Math.min(safeTtl, 60) * 1000, l1StaleUntil, fetchedAt);
    if (edgeCache && cacheReq) {
      try {
        const digest = keyDigest || await sha256Hex(rawKey);
        const l2MaxAge = safeTtl + staleSec;
        const resp = new Response(JSON.stringify(data), {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'x-ut-cache-key': digest,
            'x-ut-expires': String(now + safeTtl * 1000),
            ...(staleSec > 0 ? { 'x-ut-stale-until': String(now + l2MaxAge * 1000), 'x-ut-fetched-at': fetchedAt } : {}),
            'cache-control': `public, max-age=${l2MaxAge}, s-maxage=${l2MaxAge}`,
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
  if (l1TrackedBytes > 0) adjustIsolateCacheBytes(-l1TrackedBytes);
  l1TrackedBytes = 0;
  L1_CACHE.clear();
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
