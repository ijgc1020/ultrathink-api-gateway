import { adjustIsolateCacheBytes, completePublicHit, regionalCache, sha256Hex } from './utils.js';

/**
 * Two-Tier Cloudflare Edge Data Cache (L1 isolate TTL LRU + L2 caches.default)
 * and 5-Asset Free Sandbox Demo Wedge allowlists (v4.0.0).
 *
 * Security invariants:
 * - NEVER caches HTTP 402 challenges, auth decisions, or error payloads.
 * - NEVER bypasses x402 verify -> execute -> settle flow.
 * - Clones L1 objects by default so concurrent callers cannot mutate cached entries.
 */

const L1_CACHE = new Map();
const L1_MAX_ENTRIES = 128;
export const CACHE_ENVELOPE_SCHEMA = 'v415';
export const L1_MAX_BYTES = 8 * 1024 * 1024;
const L1_MAX_SINGLE_BYTES = 2 * 1024 * 1024;
let l1TrackedBytes = 0;
let lastEdgeCacheWarnAt = 0;

function warnEdgeCache(op, err) {
  const now = Date.now();
  if (now - lastEdgeCacheWarnAt < 60_000) return;
  lastEdgeCacheWarnAt = now;
  console.warn(JSON.stringify({
    ts: new Date(now).toISOString(),
    level: 'warn',
    source: 'edge_l2_cache',
    op,
    error: String(err?.message || err || 'cache_error').slice(0, 120),
  }));
}

function warnSelfHeal(reason, keyDigest) {
  console.warn(JSON.stringify({
    ts: new Date().toISOString(),
    level: 'warn',
    source: 'edge_l2_cache',
    op: 'self_healed_corrupt_envelope',
    reason,
    key_prefix: String(keyDigest || '').slice(0, 12),
  }));
}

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

const DEMO_COMPLIANCE_HOSTS = new Set([
  ...DEMO_WEB_HOSTS, 'mistral.ai', 'www.mistral.ai',
]);

function safeClone(val) {
  try {
    return structuredClone(val);
  } catch {
    try {
      const json = JSON.stringify(val);
      return typeof json === 'string' ? JSON.parse(json) : val;
    } catch {
      return val;
    }
  }
}

function estimateBytes(val) {
  try {
    const json = JSON.stringify(val);
    return typeof json === 'string' ? json.length * 2 : 4096;
  } catch { return 4096; }
}

function l1Delete(k) {
  const existing = L1_CACHE.get(k);
  if (!existing) return;
  L1_CACHE.delete(k);
  l1TrackedBytes = Math.max(0, l1TrackedBytes - (existing.bytes || 0));
  adjustIsolateCacheBytes(-(existing.bytes || 0));
}

function l1Set(hashedKey, rawKey, data, ttlMs, staleUntilMs = 0, fetchedAt = '', nextRetryAt = 0, opts = null) {
  if (L1_CACHE.has(hashedKey)) l1Delete(hashedKey);
  const entryBytes = opts?.precomputedBytes ?? estimateBytes(data);
  if (entryBytes > L1_MAX_SINGLE_BYTES) return;
  const now = Date.now();
  if (L1_CACHE.size >= L1_MAX_ENTRIES || l1TrackedBytes + entryBytes > L1_MAX_BYTES) {
    for (const [k, v] of L1_CACHE) {
      if (Math.max(v.expires, v.staleUntil || 0) <= now) l1Delete(k);
    }
  }
  while (L1_CACHE.size >= L1_MAX_ENTRIES || (L1_CACHE.size > 0 && l1TrackedBytes + entryBytes > L1_MAX_BYTES)) {
    const oldest = L1_CACHE.keys().next().value;
    if (oldest === undefined) break;
    l1Delete(oldest);
  }
  if (l1TrackedBytes + entryBytes > L1_MAX_BYTES) return;
  const shouldClone = opts?.clone !== false;
  L1_CACHE.set(hashedKey, {
    key: rawKey,
    bytes: entryBytes,
    expires: now + ttlMs,
    staleUntil: staleUntilMs,
    nextRetryAt,
    fetchedAt: fetchedAt || new Date(now).toISOString(),
    data: shouldClone ? safeClone(data) : data,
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
  if (options?.runOnly === true) {
    const data = await computeFn();
    return { data, cacheStatus: 'RUN_ONLY', computeMs: Date.now() - t0 };
  }
  const safeTtl = Math.max(0, Math.min(3600, Math.trunc(Number(ttlSec) || 0)));
  const staleSec = Math.max(0, Math.min(86400, Math.trunc(Number(options?.staleIfErrorSec) || 0)));
  const wantClone = options?.clone !== false;
  const retryCooldownBase = options?.staleRetryCooldownMs !== undefined
    ? Math.max(0, Math.trunc(Number(options.staleRetryCooldownMs) || 0))
    : 30_000;
  if (!cacheKey || safeTtl <= 0) {
    const data = await computeFn();
    return { data, cacheStatus: 'BYPASS', computeMs: Date.now() - t0 };
  }

  const hashedKey = hashCacheKey(cacheKey);
  const now = Date.now();
  const l1 = L1_CACHE.get(hashedKey);
  let l1Stale = null;
  if (l1 && l1.key === cacheKey && l1.expires > now) {
    if (!acceptRegional || acceptRegional(l1.data, false)) {
      // True LRU: promote recently read entry to most-recent insertion position
      L1_CACHE.delete(hashedKey);
      L1_CACHE.set(hashedKey, l1);
      return { data: wantClone ? safeClone(l1.data) : l1.data, cacheStatus: 'L1_HIT', computeMs: Date.now() - t0 };
    }
  }
  if (l1 && l1.expires <= now) {
    if (staleSec > 0 && l1.key === cacheKey && l1.staleUntil > now) {
      if (!acceptRegional || acceptRegional(l1.data, true)) {
        if (retryCooldownBase > 0 && l1.nextRetryAt > now) {
          const base = wantClone ? safeClone(l1.data) : l1.data;
          return {
            data: { ...base, stale: true, fetched_at: l1.fetchedAt },
            cacheStatus: 'STALE-IF-ERROR',
            stale: true,
            fetchedAt: l1.fetchedAt,
            computeMs: Date.now() - t0,
          };
        }
        l1Stale = { data: wantClone ? safeClone(l1.data) : l1.data, fetchedAt: l1.fetchedAt, staleUntil: l1.staleUntil, fromL1: true };
      }
    } else {
      l1Delete(hashedKey);
    }
  }

  // Each request runs its own I/O context (never share live fetch Promises across
  // Cloudflare Workers requests, which violates handle_cross_request_promise_resolution).
  // Warm value sharing happens safely through L1_CACHE (plain cloned values) + L2 caches.default.
  return loadFresh(hashedKey, cacheKey, safeTtl, staleSec, computeFn, ctx, t0, acceptRegional, l1Stale, retryCooldownBase, wantClone);
}

async function loadFresh(hashedKey, rawKey, safeTtl, staleSec, computeFn, ctx, t0, acceptRegional, l1Stale = null, retryCooldownBase = 30_000, wantClone = true) {
  const edgeCache = regionalCache();
  let cacheReq = null;
  let keyDigest = null;
  let staleCandidate = l1Stale;
  let selfHealed = false;
  let healDeletePromise = null;

  const triggerSelfHeal = (reason, hitRef) => {
    selfHealed = true;
    hitRef?.body?.cancel?.().catch?.(() => {});
    l1Delete(hashedKey);
    if (staleCandidate?.fromL1) staleCandidate = null;
    warnSelfHeal(reason, keyDigest);
    if (edgeCache && cacheReq && typeof edgeCache.delete === 'function') {
      healDeletePromise = Promise.resolve(edgeCache.delete(cacheReq)).catch((err) => warnEdgeCache('delete', err));
    }
  };
  const flushHealDelete = async () => {
    if (!healDeletePromise) return;
    const p = healDeletePromise;
    healDeletePromise = null;
    if (typeof ctx?.waitUntil === 'function') ctx.waitUntil(p);
    else await p;
  };

  if (edgeCache) {
    try {
      keyDigest = await sha256Hex(rawKey);
      cacheReq = buildCacheRequest(keyDigest);
      const hit = await edgeCache.match(cacheReq);
      if (hit) {
        if (!completePublicHit(hit)) {
          triggerSelfHeal('incomplete_hit', hit);
        } else if (hit.headers.get('x-ut-cache-key') !== keyDigest) {
          triggerSelfHeal('key_mismatch', hit);
        } else if (hit.headers.get('x-ut-schema-v') !== CACHE_ENVELOPE_SCHEMA) {
          triggerSelfHeal('schema_mismatch', hit);
        } else {
          const expectedSha = hit.headers.get('x-ut-payload-sha256') || '';
          const rawText = await hit.text();
          const actualSha = expectedSha ? await sha256Hex(rawText) : '';
          if (!expectedSha || actualSha !== expectedSha) {
            triggerSelfHeal('payload_sha256_mismatch', null);
          } else {
            let parsed;
            let parseOk = false;
            try {
              parsed = JSON.parse(rawText);
              parseOk = true;
            } catch {
              triggerSelfHeal('corrupt_json', null);
            }
            if (parseOk) {
              if (!isCacheablePayload(parsed)) {
                triggerSelfHeal('uncacheable_payload', null);
              } else {
                const expires = Number(hit.headers.get('x-ut-expires'));
                const staleUntil = Number(hit.headers.get('x-ut-stale-until') || 0);
                const now = Date.now();
                const remaining = expires - now;
                const fetchedAt = hit.headers.get('x-ut-fetched-at') || parsed?.fetched || parsed?.fetched_at || parsed?.fetchedAt || parsed?.scan?.checked_at || new Date(now).toISOString();
                if (Number.isFinite(remaining) && remaining > 0 && (!acceptRegional || acceptRegional(parsed, false))) {
                  const l1StaleUntil = staleSec > 0 && !parsed?.stale
                    ? (Number.isFinite(staleUntil) && staleUntil > 0 ? staleUntil : expires + staleSec * 1000)
                    : 0;
                  l1Set(hashedKey, rawKey, parsed, Math.min(remaining, Math.min(safeTtl, 60) * 1000), l1StaleUntil, fetchedAt, 0, {
                    precomputedBytes: rawText.length * 2,
                    clone: wantClone,
                  });
                  return { data: parsed, cacheStatus: 'L2_HIT', computeMs: Date.now() - t0 };
                }
                if (staleSec > 0 && !staleCandidate && Number.isFinite(staleUntil) && staleUntil > now
                    && !parsed?.stale && (!acceptRegional || acceptRegional(parsed, true))) {
                  staleCandidate = { data: parsed, fetchedAt, staleUntil, fromL1: false };
                }
              }
            }
          }
        }
      }
    } catch (err) {
      warnEdgeCache('read', err);
    }
  }

  let data;
  try {
    data = await computeFn();
  } catch (err) {
    await flushHealDelete();
    if (staleSec > 0 && staleCandidate && err?.statusCode !== 400) {
      const nowFail = Date.now();
      const cooldownMs = retryCooldownBase > 0 ? retryCooldownBase + Math.floor(Math.random() * 10_000) : 0;
      if (cooldownMs > 0) {
        const cur = L1_CACHE.get(hashedKey);
        if (cur && cur.key === rawKey) {
          if (cur.expires <= nowFail) {
            cur.nextRetryAt = nowFail + cooldownMs;
          }
        } else {
          const staleUntilMs = staleCandidate.staleUntil || (nowFail + staleSec * 1000);
          l1Set(hashedKey, rawKey, staleCandidate.data, 0, staleUntilMs, staleCandidate.fetchedAt, nowFail + cooldownMs, { clone: wantClone });
        }
      }
      return {
        data: { ...(wantClone ? safeClone(staleCandidate.data) : staleCandidate.data), stale: true, fetched_at: staleCandidate.fetchedAt },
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
    const effectiveTtl = data?.stale ? Math.min(safeTtl, 30) : safeTtl;
    const fetchedAt = data?.fetched || data?.fetched_at || data?.fetchedAt || data?.scan?.checked_at || new Date(now).toISOString();
    const l1StaleUntil = staleSec > 0 && !data?.stale ? now + (effectiveTtl + staleSec) * 1000 : 0;
    let serialized;
    let precomputedBytes = 4096;
    try {
      serialized = JSON.stringify(data);
      if (typeof serialized === 'string') precomputedBytes = serialized.length * 2;
    } catch { /* non-JSON payload */ }
    if (typeof serialized === 'string') {
      l1Set(hashedKey, rawKey, data, Math.min(effectiveTtl, 60) * 1000, l1StaleUntil, fetchedAt, 0, {
        precomputedBytes,
        clone: wantClone,
      });
      if (edgeCache && cacheReq) {
        try {
          const digest = keyDigest || await sha256Hex(rawKey);
          const payloadSha256 = await sha256Hex(serialized);
          const l2MaxAge = data?.stale ? effectiveTtl : effectiveTtl + staleSec;
          const resp = new Response(serialized, {
            status: 200,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'x-ut-cache-key': digest,
              'x-ut-schema-v': CACHE_ENVELOPE_SCHEMA,
              'x-ut-payload-sha256': payloadSha256,
              'x-ut-expires': String(now + effectiveTtl * 1000),
              ...(staleSec > 0 && !data?.stale ? { 'x-ut-stale-until': String(now + l2MaxAge * 1000), 'x-ut-fetched-at': fetchedAt } : {}),
              'cache-control': `public, max-age=${l2MaxAge}, s-maxage=${l2MaxAge}`,
            },
          });
          const prevDel = healDeletePromise;
          healDeletePromise = null;
          const putPromise = (prevDel ? prevDel.then(() => edgeCache.put(cacheReq, resp)) : edgeCache.put(cacheReq, resp))
            .catch((err) => warnEdgeCache('write', err));
          if (typeof ctx?.waitUntil === 'function') ctx.waitUntil(putPromise);
          else await putPromise;
        } catch (err) {
          warnEdgeCache('write', err);
        }
      }
    }
  }
  await flushHealDelete();

  return selfHealed ? { data, cacheStatus: 'MISS', computeMs, selfHealed: true } : { data, cacheStatus: 'MISS', computeMs };
}

export function deleteL1EdgeKey(rawKey) {
  if (!rawKey) return;
  const hashedKey = hashCacheKey(rawKey);
  const existing = L1_CACHE.get(hashedKey);
  if (existing && existing.key === rawKey) l1Delete(hashedKey);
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
    const evm = /^0x/i.test(addr);
    const chain = String(params.chain || '').trim().toLowerCase();
    return (evm ? ['', 'base', '8453'] : ['', 'sol', 'solana']).includes(chain)
      && DEMO_TOKEN_ADDRESSES.has(evm ? addr.toLowerCase() : addr);
  }
  if (kind === 'compliance') {
    const q = String(params.q || params.query || params.company || '').trim().toLowerCase();
    const vat = String(params.vatNumber || params.vat_number || params.vat || '').trim();
    if (vat) return false;
    const rawUrl = String(params.url || params.domain || '').trim();
    if (rawUrl && !isSafeDemoUrl(rawUrl, DEMO_COMPLIANCE_HOSTS)) return false;
    if (q) return DEMO_COMPLIANCE_QUERIES.has(q);
    return Boolean(rawUrl);
  }
  if (kind === 'web') {
    if (params.max_chars > 12000) return false;
    const rawUrl = String(params.url || '').trim();
    if (!rawUrl) return false;
    return isSafeDemoUrl(rawUrl, DEMO_WEB_HOSTS);
  }
  return false;
}
