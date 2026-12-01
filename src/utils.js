/** Shared HTTP, SSRF-safe fetch, auth, bounds, and parsing helpers for Ultrathink Edge Gateway v2.1. */

export const USER_AGENT =
  'UltrathinkLabs/2.1 (+https://github.com/ijgc1020/ultrathink-api-gateway; contact@ultrathink-labs.dev)';

export const AI_BOTS = [
  'gptbot',
  'claudebot',
  'anthropic-ai',
  'perplexitybot',
  'oai-searchbot',
  'google-extended',
];

const DEFAULT_FETCH_TIMEOUT_MS = 9500;
const MAX_SAFE_REDIRECTS = 4;
const POLAR_CACHE_TTL_MS = 300_000;
const POLAR_CACHE_MAX_ENTRIES = 512;
const polarKeyCache = new Map();

/** Clamp an integer parameter safely into [min, max], falling back on NaN/null/empty. */
export function clampInt(value, fallback, min = 1, max = 100) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

/** Parse an optional finite float parameter, returning null if absent or invalid. */
export function parseOptionalNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Ensure a value is a non-empty string array (protects MCP callers passing non-arrays). */
export function toStringArray(value, fallback = []) {
  if (Array.isArray(value)) return value.map((v) => String(v ?? '').trim()).filter(Boolean);
  if (typeof value === 'string' && value.trim()) return parseCsv(value, '');
  return fallback;
}

/** Sanitize a string for ODSQL double-quoted literals (removes quotes, backslashes, control chars). */
export function sanitizeOdsql(value) {
  return String(value ?? '')
    .replace(/["\\\r\n\t;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/** Sanitize an allowlisted identifier token (e.g. country/language codes). */
export function sanitizeToken(value, fallback = '', maxLen = 16) {
  const clean = String(value ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, maxLen);
  return clean || fallback;
}

/** Check whether an IPv4 dotted quad belongs to a private, loopback, link-local, CGNAT, or reserved range. */
function isPrivateIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) return false;
  const nums = parts.map(Number);
  if (nums.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = nums;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

/** Check whether a hostname is a private/loopback/internal IP or forbidden SSRF target. */
function isForbiddenHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.+$/, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^(?:\d+|0x[0-9a-f]+)$/i.test(h)) return true;
  if (/^[0-9.]+$/.test(h)) return isPrivateIpv4(h);
  if (h.startsWith('[') || h.includes(':')) {
    const v6 = h.replace(/^\[|\]$/g, '');
    if (
      v6 === '::1' ||
      v6 === '::' ||
      v6.startsWith('fc') ||
      v6.startsWith('fd') ||
      v6.startsWith('fe8') ||
      v6.startsWith('fe9') ||
      v6.startsWith('fea') ||
      v6.startsWith('feb') ||
      v6.includes('::ffff:')
    ) {
      return true;
    }
    return true; // Reject raw IPv6 literals for user-supplied outbound fetches
  }
  if (!h.includes('.')) return true;
  return false;
}

/** Validate and normalize a user-supplied public HTTP(S) URL, blocking SSRF targets. */
export function assertSafePublicHttpUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) throw new Error('Empty URL');
  const candidate = /^https?:\/\//i.test(str) ? str : `https://${str}`;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Malformed URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Non-standard HTTP ports are not allowed');
  }
  if (isForbiddenHost(parsed.hostname)) {
    throw new Error('Target host is private, loopback, or forbidden');
  }
  return parsed;
}

/** Build a CORS-enabled JSON HTTP Response. */
export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*',
      ...extraHeaders,
    },
  });
}

/** Build a plain-text or HTML HTTP Response with cache headers. */
export function textResponse(body, contentType, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      'content-type': `${contentType}; charset=utf-8`,
      'access-control-allow-origin': '*',
      ...extraHeaders,
    },
  });
}

/** Parse comma-separated query strings with a fallback default. */
export function parseCsv(value, fallback = '') {
  return String(value || fallback)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Perform a single timeout-bounded HTTP attempt. */
async function fetchTextOnce(url, method, headers, body, timeoutMs, redirect = 'follow') {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method,
      headers: { 'user-agent': USER_AGENT, ...headers },
      body,
      signal: ctrl.signal,
      redirect,
    });
    const text = await resp.text();
    return { ok: resp.ok, status: resp.status, url: resp.url || url, text, headers: resp.headers };
  } catch (err) {
    return { ok: false, status: 0, url, text: '', headers: null, error: String(err) };
  } finally {
    clearTimeout(timer);
  }
}

/** Perform a timeout-bounded HTTP request to trusted fixed upstream APIs with 1 retry on transient status 0. */
export async function fetchText(url, options = {}) {
  const { method = 'GET', headers = {}, body = undefined, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS, retries = 1 } = options;
  let last = await fetchTextOnce(url, method, headers, body, timeoutMs, 'follow');
  if (last.status === 0 && retries > 0) {
    await new Promise((r) => setTimeout(r, 250));
    last = await fetchTextOnce(url, method, headers, body, timeoutMs, 'follow');
  }
  return last;
}

/** Perform an SSRF-safe HTTP request for user-supplied URLs with manual redirect hop validation. */
export async function safeFetchText(rawUrl, options = {}) {
  let current;
  try {
    current = assertSafePublicHttpUrl(rawUrl).toString();
  } catch (err) {
    return { ok: false, status: 400, url: String(rawUrl || ''), text: '', error: err.message, blocked_ssrf: true };
  }
  const { method = 'GET', headers = {}, body = undefined, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS } = options;
  for (let hop = 0; hop <= MAX_SAFE_REDIRECTS; hop++) {
    const res = await fetchTextOnce(current, method, headers, body, timeoutMs, 'manual');
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers?.get('location');
      if (!loc) return res;
      try {
        current = assertSafePublicHttpUrl(new URL(loc, current).toString()).toString();
      } catch (err) {
        return { ok: false, status: 400, url: current, text: '', error: `Blocked redirect: ${err.message}`, blocked_ssrf: true };
      }
      continue;
    }
    return { ...res, url: current };
  }
  return { ok: false, status: 0, url: current, text: '', error: 'Too many redirects' };
}

/** Perform an SSRF-safe HTTP JSON request for user-supplied URLs. */
export async function safeFetchJson(rawUrl, options = {}) {
  const extraHeaders = { accept: 'application/json', ...(options.headers || {}) };
  const r = await safeFetchText(rawUrl, { ...options, headers: extraHeaders });
  if (!r.ok) return { ok: false, status: r.status, data: null, error: r.error || r.text.slice(0, 180), blocked_ssrf: Boolean(r.blocked_ssrf) };
  try {
    return { ok: true, status: r.status, data: JSON.parse(r.text) };
  } catch {
    return { ok: false, status: r.status, data: null, error: 'Invalid JSON upstream' };
  }
}

/** Perform a timeout-bounded HTTP JSON request to trusted fixed upstreams. */
export async function fetchJson(url, options = {}) {
  const extraHeaders = { accept: 'application/json', ...(options.headers || {}) };
  if (options.jsonBody !== undefined) {
    extraHeaders['content-type'] = 'application/json';
  }
  const r = await fetchText(url, {
    ...options,
    headers: extraHeaders,
    body: options.jsonBody !== undefined ? JSON.stringify(options.jsonBody) : options.body,
  });
  if (!r.ok) return { ok: false, status: r.status, data: null, error: r.error || r.text.slice(0, 180) };
  try {
    return { ok: true, status: r.status, data: JSON.parse(r.text) };
  } catch {
    return { ok: false, status: r.status, data: null, error: 'Invalid JSON upstream' };
  }
}

/** Validate a Polar.sh License Key (fail-closed, org-scoped cache, skips caching transient network errors). */
export async function validatePolarKey(key, env) {
  const orgId = String(env?.POLAR_ORG_ID || '').trim();
  if (!orgId || !key || key.length < 8) return false;
  const cacheKey = `${orgId}:${key}`;
  const now = Date.now();
  const hit = polarKeyCache.get(cacheKey);
  if (hit && now - hit.ts < POLAR_CACHE_TTL_MS) return hit.ok;
  const resp = await fetchJson('https://api.polar.sh/v1/customer-portal/license-keys/validate', {
    method: 'POST',
    jsonBody: { key, organization_id: orgId },
    timeoutMs: 6000,
    retries: 0,
  });
  const ok = Boolean(resp.ok && resp.data && String(resp.data.status || '').toLowerCase() === 'granted');
  if (resp.status > 0) {
    polarKeyCache.set(cacheKey, { ts: now, ok });
    if (polarKeyCache.size > POLAR_CACHE_MAX_ENTRIES) {
      const oldestKey = polarKeyCache.keys().next().value;
      polarKeyCache.delete(oldestKey);
    }
  }
  return ok;
}

/** Enforce RapidAPI/Zyla proxy secret, static API key, or live Polar.sh License Key when enabled. */
export async function checkAuth(request, env) {
  if (String(env?.GATEWAY_AUTH_MODE || 'open').toLowerCase() !== 'enforced') return null;
  const h = request.headers;
  if (env?.RAPIDAPI_PROXY_SECRET && h.get('x-rapidapi-proxy-secret') === env.RAPIDAPI_PROXY_SECRET) return null;
  if (env?.ZYLA_PROXY_SECRET && h.get('x-zyla-secret') === env.ZYLA_PROXY_SECRET) return null;
  const validKeys = new Set(parseCsv(env?.GATEWAY_API_KEYS, ''));
  const bearer = (h.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const key = h.get('x-api-key') || h.get('x-polar-license-key') || bearer;
  if (key && (validKeys.has(key) || (await validatePolarKey(key, env)))) return null;
  return jsonResponse(
    { error: 'Unauthorized. Supply X-API-Key, X-Polar-License-Key, or RapidAPI subscription headers.' },
    401,
  );
}

/** Parse RFC 9309 multi-block robots.txt rules to list blocked AI crawlers. */
export function parseBlockedAiBots(robotsTxt) {
  const blocked = new Set();
  let agents = [];
  let sawRule = false;
  for (const raw of (robotsTxt || '').split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    if (!line) {
      agents = [];
      sawRule = false;
      continue;
    }
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const k = line.slice(0, idx).trim().toLowerCase();
    const v = line.slice(idx + 1).trim();
    if (k === 'user-agent') {
      if (sawRule) {
        agents = [];
        sawRule = false;
      }
      agents.push(v.toLowerCase());
    } else if (k === 'disallow') {
      sawRule = true;
      if (v === '/' || v === '/*') {
        for (const a of agents) {
          if (AI_BOTS.includes(a)) blocked.add(a);
        }
      }
    }
  }
  return [...blocked];
}
