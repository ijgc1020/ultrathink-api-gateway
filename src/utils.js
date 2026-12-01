/** Shared HTTP, auth, caching, and parsing helpers for Ultrathink Edge Gateway v2.0. */

export const USER_AGENT =
  'UltrathinkLabs/2.0 (+https://github.com/ijgc1020/ultrathink-api-gateway; contact@ultrathink-labs.dev)';

export const AI_BOTS = [
  'gptbot',
  'claudebot',
  'anthropic-ai',
  'perplexitybot',
  'oai-searchbot',
  'google-extended',
];

const DEFAULT_FETCH_TIMEOUT_MS = 9500;
const POLAR_CACHE_TTL_MS = 300_000;
const POLAR_CACHE_MAX_ENTRIES = 512;
const polarKeyCache = new Map();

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

/** Perform a timeout-bounded HTTP request returning status, final URL, and body text. */
export async function fetchText(url, options = {}) {
  const { method = 'GET', headers = {}, body = undefined, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS } = options;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method,
      headers: { 'user-agent': USER_AGENT, ...headers },
      body,
      signal: ctrl.signal,
      redirect: 'follow',
    });
    const text = await resp.text();
    return { ok: resp.ok, status: resp.status, url: resp.url || url, text, headers: resp.headers };
  } catch (err) {
    return { ok: false, status: 0, url, text: '', error: String(err) };
  } finally {
    clearTimeout(timer);
  }
}

/** Perform a timeout-bounded HTTP JSON request with safe parse fallback. */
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

/** Validate a Polar.sh License Key against Polar's public customer-portal endpoint with 5m cache. */
export async function validatePolarKey(key, env) {
  const orgId = String(env?.POLAR_ORG_ID || '').trim();
  if (!orgId || !key || key.length < 8) return false;
  const now = Date.now();
  const hit = polarKeyCache.get(key);
  if (hit && now - hit.ts < POLAR_CACHE_TTL_MS) return hit.ok;
  let ok = false;
  const resp = await fetchJson('https://api.polar.sh/v1/customer-portal/license-keys/validate', {
    method: 'POST',
    jsonBody: { key, organization_id: orgId },
    timeoutMs: 6000,
  });
  if (resp.ok && resp.data) {
    ok = String(resp.data.status || 'granted').toLowerCase() === 'granted';
  }
  polarKeyCache.set(key, { ts: now, ok });
  if (polarKeyCache.size > POLAR_CACHE_MAX_ENTRIES) {
    const oldestKey = polarKeyCache.keys().next().value;
    polarKeyCache.delete(oldestKey);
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
          else if (a === '*') blocked.add('*(all-bots)');
        }
      }
    } else if (k === 'allow' || k === 'crawl-delay') {
      sawRule = true;
    } else {
      agents = [];
      sawRule = false;
    }
  }
  return [...blocked];
}
