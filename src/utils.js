import release from '../server.json' with { type: 'json' };
/** Shared HTTP, SSRF-safe streaming fetch, security headers, ETag/304, auth, concurrency & parsing helpers. */

export const USER_AGENT =
  `Ultrathink Labs/${release.version} (+https://eurocompliancestudio.com/integrations#help)`;

export const AI_BOTS = ['gptbot', 'claudebot', 'anthropic-ai', 'perplexitybot', 'oai-searchbot', 'google-extended'];
export const DEFAULT_PRO_CHECKOUT_URL = 'https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api/pricing';
export const DEFAULT_POLAR_CHECKOUT_URL = 'https://buy.polar.sh/polar_cl_ytJMazKsPNhlQhYWz2clvM6f2QXoHEME4RItd1BKRAN';
export function getDirectProCheckoutUrl(env) {
  return String(env?.POLAR_CHECKOUT_URL || env?.STRIPE_CHECKOUT_URL || DEFAULT_POLAR_CHECKOUT_URL).trim();
}

/** Shared 12 MB isolate RAM budget across L1_CACHE and EDGE_MEMO (guards Workers 128 MB ceiling). */
export const ISOLATE_CACHE_MAX_BYTES = 12 * 1024 * 1024;
let isolateCacheUsedBytes = 0;
export function isolateCacheBytes() { return isolateCacheUsedBytes; }
export function adjustIsolateCacheBytes(delta) {
  isolateCacheUsedBytes = Math.max(0, isolateCacheUsedBytes + (Number(delta) || 0));
  return isolateCacheUsedBytes;
}

const DEFAULT_FETCH_TIMEOUT_MS = 8500;
const DEFAULT_MAX_UPSTREAM_BYTES = 1_500_000;
const MAX_SAFE_REDIRECTS = 4;
const ENC = new TextEncoder();
const DEC = new TextDecoder('utf-8', { fatal: false });

export const SEC_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains; preload',
};
export const HTML_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "connect-src 'self' https://api.eurocompliancestudio.com https://cloudflareinsights.com",
  "font-src 'self' data:",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');
export const HTML_SEC_HEADERS = {
  'content-security-policy': HTML_CSP,
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'cross-origin-opener-policy': 'same-origin',
  'x-permitted-cross-domain-policies': 'none',
};
export const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'Authorization, Payment-Authorization, Content-Type, X-API-Key, X-Polar-License-Key, Mcp-Session-Id, MCP-Protocol-Version, X-MCP-Toolsets, PAYMENT-SIGNATURE, X-PAYMENT',
  'access-control-expose-headers': 'Mcp-Session-Id, MCP-Protocol-Version, Link, X-Markdown-Tokens, ETag, Server-Timing, X-Ultrathink-Cache, X-Ultrathink-Version, X-Feedback-Code, PAYMENT-REQUIRED, X-PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, WWW-Authenticate, Payment-Receipt',
};
export const BASE_HEADERS = { ...SEC_HEADERS, ...CORS_HEADERS };

// A regional read or write failure should cost a cache hit, never the request.
export function regionalCache() {
  try { return globalThis.caches?.default ?? null; } catch { return null; }
}
export function completePublicHit(response) {
  if (response?.status !== 200 || response.headers.has('content-range') || response.headers.has('set-cookie')) return false;
  const policy = response.headers.get('cache-control') || '';
  return /\bpublic\b/i.test(policy) && !/\b(private|no-store|no-cache)\b/i.test(policy);
}
export const encodeUtf8 = (s) => ENC.encode(s);
export const decodeUtf8 = (bytes) => DEC.decode(bytes);

let cachedKeySrc = null;
let cachedKeySet = new Set();

export function safeStr(v) {
  if (typeof v === 'string') return v;
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
  try {
    return String(v);
  } catch {
    return '';
  }
}

export const escHtml = (v) =>
  safeStr(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const escXml = (v) =>
  safeStr(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const safeJsonLd = (obj) => {
  let raw;
  try { raw = JSON.stringify(obj); } catch { raw = 'null'; }
  return (raw ?? 'null').replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
};

export const round = (n, dec = 2) => { const f = 10 ** dec; return Math.round((Number(n) || 0) * f) / f; };
export const clampInt = (v, fb, min = 1, max = 100) => { if (v === null || v === undefined || v === '') return fb; const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.trunc(n))) : fb; };
export const parseOptionalNumber = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
export const parseCsv = (v, fb = '') => String(v || fb).split(',').map((s) => s.trim()).filter(Boolean);
export const toStringArray = (v, fb = []) => (Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : typeof v === 'string' && v.trim() ? parseCsv(v, '') : fb);
export const sanitizeOdsql = (v) => safeStr(v).replace(/["\\\r\n\t;]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
export const sanitizeToken = (v, fb = '', maxLen = 16) => safeStr(v).replace(/[^A-Za-z0-9_-]/g, '').slice(0, maxLen) || fb;
export const csvSafeCell = (v, maxLen = 64) => {
  let c = safeStr(v).replace(/\p{Cc}/gu, ' ').trim();
  if (maxLen != null) c = c.slice(0, maxLen);
  if (/^[\s\p{Cf}]*[=+\-@]/u.test(c.normalize('NFKC'))) c = `'${c}`;
  return `"${c.replace(/"/g, '""')}"`;
};
export const isValidLlmsTxt = (r) => {
  if (!r?.ok) return false;
  const t = safeStr(r.text).trim();
  return t.length > 20 && /\s/.test(t) && !/<html/i.test(t.slice(0, 200));
};
export function hasAsciiControl(str) {
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 0x1f || c === 0x7f) return true;
  }
  return false;
}
export function hasXmlControlOrRepl(str) {
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 0x08 || c === 0x0b || c === 0x0c || (c >= 0x0e && c <= 0x1f) || c === 0xfffd) return true;
  }
  return false;
}
export function hasNonPrintableOrSurrogate(str, rejectTabNlCr = false) {
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (rejectTabNlCr ? (c <= 0x1f || c === 0xfffe || c === 0xffff) : (c <= 0x08 || c === 0x0b || c === 0x0c || (c >= 0x0e && c <= 0x1f))) return true;
    if (c >= 0xd800 && c <= 0xdfff) return true;
  }
  return false;
}
export const plainFile = (r) => !/^text\/html\b/i.test(r.headers?.get('content-type') || '')
  && !/^\s*[[{]/.test(r.text) && !/<(?:!doctype|html|head|body)\b|\ufffd/i.test(r.text) && !r.text.includes('\0');
export const completeRecord = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value)
  && !value.error && !value.partial && !value.incomplete && !value.truncated
  && value.success !== false && value.ok !== false && value.complete !== false
  && (value.errors == null || (Array.isArray(value.errors) && value.errors.length === 0)));
export const completeJson = (r) => Boolean(r?.ok && r.status === 200 && (Array.isArray(r.data) || completeRecord(r.data)));
export const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
export const validPage = (rows, total, allowMissing = false) => Array.isArray(rows) && ((allowMissing && total === undefined) ||
  (Number.isSafeInteger(total) && total >= rows.length && (!total || rows.length > 0)));
const SAFE_EMAIL_RE = /(?:^|[^a-zA-Z0-9._%+-])([a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,253}\.[a-zA-Z]{2,12})\b/g;
export function extractEmailsSafe(html, maxCount = 15, maxScan = 250_000) {
  const out = [];
  for (const [, email] of String(html || '').slice(0, maxScan).matchAll(SAFE_EMAIL_RE)) {
    if (!/\.(?:png|jpg|jpeg|svg|webp|gif|css|js)$/i.test(email) && !out.includes(email)) out.push(email);
    if (out.length >= maxCount) break;
  }
  return out;
}
export function isTagBoundaryChar(ch) {
  return !ch || ch === '>' || ch === '/' || ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';
}
/** Fast lowercasing (with Turkish İ -> i) guaranteed to preserve exact UTF-16 string length. */
export function foldAsciiLower(str) {
  const s = safeStr(str);
  return (s.includes('\u0130') ? s.replaceAll('\u0130', 'i') : s).toLowerCase();
}
/** Quote-aware tag closing '>' scanner (ignores '<' and '>' inside quoted attribute values, capped scan). */
export function findTagEnd(html, startPos = 0, maxScan = 16_384) {
  const s = safeStr(html);
  const len = s.length;
  let i = startPos < 0 ? 0 : startPos;
  if (i < len && s.charCodeAt(i) === 60) i++;
  const limit = Math.min(len, i + maxScan);
  let quote = 0;
  for (; i < limit; i++) {
    const c = s.charCodeAt(i);
    if (quote !== 0) {
      if (c === quote) quote = 0;
    } else if (c === 34 || c === 39) {
      quote = c;
    } else if (c === 62) {
      return i;
    } else if (c === 60) {
      return -1;
    }
  }
  return -1;
}
/** Single-pass O(n) quote-aware HTML/XML attribute value extractor (returns null if absent). */
export function readTagAttr(tag, targetName, quotedOnly = false) {
  const want = foldAsciiLower(targetName);
  const s = safeStr(tag);
  const len = s.length;
  let i = 0;
  if (i < len && s.charCodeAt(i) === 60) {
    i++;
    while (i < len && s.charCodeAt(i) > 32 && s.charCodeAt(i) !== 62 && s.charCodeAt(i) !== 47) i++;
  }
  while (i < len) {
    while (i < len && (s.charCodeAt(i) <= 32 || s.charCodeAt(i) === 47)) i++;
    if (i >= len || s.charCodeAt(i) === 62) break;
    const nameStart = i;
    while (i < len) {
      const c = s.charCodeAt(i);
      if (c <= 32 || c === 61 || c === 62 || c === 47) break;
      i++;
    }
    if (i === nameStart) { i++; continue; }
    const attrName = foldAsciiLower(s.slice(nameStart, i));
    while (i < len && s.charCodeAt(i) <= 32) i++;
    let val = null;
    let wasQuoted = false;
    if (i < len && s.charCodeAt(i) === 61) {
      i++;
      while (i < len && s.charCodeAt(i) <= 32) i++;
      if (i < len) {
        const q = s.charCodeAt(i);
        if (q === 34 || q === 39) {
          const vEnd = s.indexOf(q === 34 ? '"' : "'", i + 1);
          if (vEnd === -1) break;
          val = s.slice(i + 1, vEnd);
          wasQuoted = true;
          i = vEnd + 1;
        } else {
          const vStart = i;
          while (i < len && s.charCodeAt(i) > 32 && s.charCodeAt(i) !== 62) i++;
          val = s.slice(vStart, i);
        }
      }
    }
    if (attrName === want && val !== null && (!quotedOnly || wasQuoted)) return val;
  }
  return null;
}
/** Single-pass O(n) opening tag scanner. Callback returns false to stop early. */
export function forEachOpenTag(html, tagName, cb, preLower = null) {
  const s = safeStr(html);
  const lastGt = s.lastIndexOf('>');
  if (lastGt === -1) return;
  const low = preLower ?? foldAsciiLower(s);
  const needle = '<' + foldAsciiLower(tagName);
  const nLen = needle.length;
  let pos = 0;
  while (pos < lastGt) {
    const lt = low.indexOf(needle, pos);
    if (lt === -1 || lt >= lastGt) break;
    if (!isTagBoundaryChar(low[lt + nLen])) { pos = lt + nLen; continue; }
    const gt = findTagEnd(s, lt);
    if (gt === -1) { pos = lt + nLen; continue; }
    if (cb(s.slice(lt, gt + 1), lt, gt) === false) break;
    pos = gt + 1;
  }
}
/** Linear O(n) extractor for all <tag ...>...</tag> bodies (returns early on unclosed EOF). */
export function extractAllTagBodiesLinear(src, preLower, tagLower, max = Infinity) {
  const s = safeStr(src);
  const lastGt = s.lastIndexOf('>');
  if (lastGt === -1) return [];
  const low = preLower ?? foldAsciiLower(s);
  const openNeedle = '<' + tagLower;
  const closeNeedle = '</' + tagLower;
  const oLen = openNeedle.length;
  const cLen = closeNeedle.length;
  const out = [];
  let pos = 0;
  while (pos < lastGt && out.length < max) {
    const lt = low.indexOf(openNeedle, pos);
    if (lt === -1 || lt >= lastGt) break;
    if (!isTagBoundaryChar(low[lt + oLen])) { pos = lt + oLen; continue; }
    const gt = findTagEnd(s, lt);
    if (gt === -1) { pos = lt + oLen; continue; }
    if (s.charCodeAt(gt - 1) === 47) { pos = gt + 1; continue; }
    let cPos = gt + 1;
    let closeLt = -1;
    let closeGt = -1;
    while (cPos < lastGt) {
      const idx = low.indexOf(closeNeedle, cPos);
      if (idx === -1 || idx >= lastGt) break;
      const after = low[idx + cLen];
      if (after === '>' || after === ' ' || after === '\t' || after === '\n' || after === '\r') {
        const endGt = s.indexOf('>', idx + cLen);
        if (endGt === -1) break;
        closeLt = idx;
        closeGt = endGt;
        break;
      }
      cPos = idx + cLen;
    }
    if (closeLt === -1) break;
    out.push(s.slice(gt + 1, closeLt));
    pos = closeGt + 1;
  }
  return out;
}
/** Linear O(n) extractor for the first <tag ...>...</tag> body (empty string if missing/unclosed). */
export function extractFirstTagBodyLinear(src, preLower, tagLower) {
  return extractAllTagBodiesLinear(src, preLower, tagLower, 1)[0] || '';
}
/** Emit 1-line structured JSON error log without ever logging headers, API keys, VAT IDs, or query params. */
export function logGatewayError({ path = '', status = 500, code = '', source = '', upstream_status = null, error = '' } = {}) {
  try {
    const safePath = String(path || '').split('?', 1)[0].slice(0, 120);
    const safeErr = String(error || '').slice(0, 200);
    console.error(JSON.stringify({
      ts: new Date().toISOString(),
      level: 'error',
      path: safePath,
      status: Number(status) || 500,
      ...(code ? { code: String(code).slice(0, 64) } : {}),
      ...(source ? { source: String(source).slice(0, 64) } : {}),
      ...(upstream_status != null ? { upstream_status } : {}),
      ...(safeErr ? { error: safeErr } : {}),
    }));
  } catch { /* Never fail a response on logging */ }
}
/** Bounded FIFO concurrency gate to stay within Cloudflare Workers' 6-socket outbound cap. */
export function createConcurrencyGate(maxConcurrent = 4) {
  const cap = Math.max(1, Math.trunc(Number(maxConcurrent) || 4));
  let active = 0;
  const queue = [];
  return async function run(fn) {
    if (active >= cap) await new Promise((resolve) => queue.push(resolve));
    active++;
    try { return await fn(); }
    finally {
      active--;
      if (queue.length) queue.shift()();
    }
  };
}
export function stripCommentLinear(html) {
  const s = String(html || '');
  let out = '';
  let pos = 0;
  while (pos < s.length) {
    const start = s.indexOf('<!--', pos);
    if (start === -1) { out += s.slice(pos); break; }
    out += s.slice(pos, start);
    const end = s.indexOf('-->', start + 4);
    if (end === -1) break;
    out += ' ';
    pos = end + 3;
  }
  return out;
}
export function stripTagBlockLinear(html, tagNames = ['script', 'style', 'template']) {
  const s = String(html || '');
  const tags = tagNames instanceof Set ? tagNames : new Set(tagNames);
  const firstChars = new Set();
  for (const t of tags) if (t.length) firstChars.add(t.charCodeAt(0));
  const low = foldAsciiLower(s);
  const len = s.length;
  const parts = [];
  let lastEmit = 0;
  let i = 0;
  while (i < len) {
    const lt = s.indexOf('<', i);
    if (lt === -1) break;
    const gt = findTagEnd(s, lt);
    if (gt === -1) {
      i = lt + 1;
      continue;
    }
    const p = lt + 1;
    if (p < gt && firstChars.has(low.charCodeAt(p))) {
      let endName = p;
      while (endName < gt) {
        const c = low.charCodeAt(endName);
        if (c <= 32 || c === 47) break;
        endName++;
      }
      const tagName = low.slice(p, endName);
      if (tags.has(tagName) && isTagBoundaryChar(low[endName])) {
        if (lt > lastEmit) parts.push(s.slice(lastEmit, lt));
        parts.push(' ');
        // HTML5 raw-text / template elements cannot self-close with `/>`.
        if (s.charCodeAt(gt - 1) === 47 && tagName !== 'script' && tagName !== 'style' && tagName !== 'template' && tagName !== 'noscript' && tagName !== 'iframe') {
          i = gt + 1;
          lastEmit = i;
          continue;
        }
        const closeNeedle = `</${tagName}`;
        let searchClose = gt + 1;
        let closedAt = -1;
        while (searchClose < len) {
          const cIdx = low.indexOf(closeNeedle, searchClose);
          if (cIdx === -1) break;
          if (!isTagBoundaryChar(low[cIdx + closeNeedle.length])) {
            searchClose = cIdx + closeNeedle.length;
            continue;
          }
          const cEnd = findTagEnd(s, cIdx);
          closedAt = cEnd === -1 ? len : cEnd + 1;
          break;
        }
        if (closedAt === -1) {
          lastEmit = len;
          break;
        }
        i = closedAt;
        lastEmit = i;
        continue;
      }
    }
    i = gt + 1;
  }
  if (lastEmit === 0) return s;
  if (lastEmit < len) parts.push(s.slice(lastEmit));
  return parts.join('');
}
/** Single-pass linear <template> stripper that skips <script>/<style> verbatim, tracks nested <template> depth, and optionally strips HTML comments only outside raw-text elements. */
export function stripTemplateKeepingScripts(html, { stripComments = false } = {}) {
  const s = safeStr(html);
  if (!/<template[\s>/]/i.test(s) && !(stripComments && s.includes('<!--'))) return s;
  const low = foldAsciiLower(s);
  const len = s.length;
  const skipRawBlock = (tagName, startIdx) => {
    const closeNeedle = `</${tagName}`;
    let pos = startIdx;
    while (pos < len) {
      const cIdx = low.indexOf(closeNeedle, pos);
      if (cIdx === -1) return len;
      if (!isTagBoundaryChar(low[cIdx + closeNeedle.length])) {
        pos = cIdx + closeNeedle.length;
        continue;
      }
      const cEnd = findTagEnd(s, cIdx);
      return cEnd === -1 ? len : cEnd + 1;
    }
    return len;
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
  const parts = [];
  let lastEmit = 0;
  let i = 0;
  while (i < len) {
    const lt = s.indexOf('<', i);
    if (lt === -1) break;
    if (s.charCodeAt(lt + 1) === 33 && s.startsWith('<!--', lt)) {
      const end = findHtmlCommentEnd(lt);
      if (stripComments) {
        if (lt > lastEmit) parts.push(s.slice(lastEmit, lt));
        parts.push(' ');
        if (end === -1) {
          lastEmit = len;
          break;
        }
        i = end;
        lastEmit = i;
      } else {
        if (end === -1) break;
        i = end;
      }
      continue;
    }
    const gt = findTagEnd(s, lt);
    if (gt === -1) { i = lt + 1; continue; }
    const p = lt + 1;
    let endName = p;
    while (endName < gt) {
      const c = low.charCodeAt(endName);
      if (c <= 32 || c === 47) break;
      endName++;
    }
    const tagName = low.slice(p, endName);
    // HTML5 raw-text elements (<script>, <style>) are never void/self-closing (unquoted attr ending in `/` is not self-closing).
    if ((tagName === 'script' || tagName === 'style') && isTagBoundaryChar(low[endName])) {
      i = skipRawBlock(tagName, gt + 1);
      continue;
    }
    if (tagName === 'template' && isTagBoundaryChar(low[endName])) {
      if (lt > lastEmit) parts.push(s.slice(lastEmit, lt));
      parts.push(' ');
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
        const isClose = tp < tGt && low.charCodeAt(tp) === 47;
        if (isClose) tp++;
        let tEnd = tp;
        while (tEnd < tGt) {
          const c = low.charCodeAt(tEnd);
          if (c <= 32 || c === 47) break;
          tEnd++;
        }
        const tName = low.slice(tp, tEnd);
        if (!isClose && (tName === 'script' || tName === 'style') && isTagBoundaryChar(low[tEnd])) {
          search = skipRawBlock(tName, tGt + 1);
          continue;
        }
        if (tName === 'template' && isTagBoundaryChar(low[tEnd])) {
          if (isClose) depth--;
          else depth++;
        }
        search = tGt + 1;
      }
      if (depth > 0) {
        lastEmit = len;
        break;
      }
      i = search;
      lastEmit = i;
      continue;
    }
    i = gt + 1;
  }
  if (lastEmit === 0) return s;
  if (lastEmit < len) parts.push(s.slice(lastEmit));
  return parts.join('');
}
export const safeDecodeUri = (s) => { try { return decodeURIComponent(s); } catch { return null; } };
export const memoSet = (map, k, v, max = 256) => { if (!map.has(k) && map.size >= max) map.delete(map.keys().next().value); map.set(k, v); return v; };

export function parseCsvLine(line, sep = ',') {
  const s = String(line ?? '');
  const len = s.length;
  const sepCode = sep.charCodeAt(0);
  const out = [];
  let i = 0;
  for (;;) {
    if (i < len && s.charCodeAt(i) === 34) {
      i++;
      let start = i;
      let cur = '';
      let escaped = false;
      let closed = false;
      while (i < len) {
        if (s.charCodeAt(i) === 34) {
          if (i + 1 < len && s.charCodeAt(i + 1) === 34) {
            cur += s.slice(start, i) + '"';
            escaped = true;
            i += 2;
            start = i;
            continue;
          }
          cur = escaped ? cur + s.slice(start, i) : s.slice(start, i);
          closed = true;
          i++;
          break;
        }
        i++;
      }
      if (!closed) cur = escaped ? cur + s.slice(start, i) : s.slice(start, i);
      if (i < len && s.charCodeAt(i) !== sepCode) {
        let inQ = false;
        for (; i < len; i++) {
          const c = s.charCodeAt(i);
          if (c === 34) {
            if (inQ && i + 1 < len && s.charCodeAt(i + 1) === 34) { cur += '"'; i++; }
            else inQ = !inQ;
          } else if (c === sepCode && !inQ) break;
          else cur += s[i];
        }
      }
      out.push(cur);
    } else {
      const start = i;
      let hasMidQuote = false;
      while (i < len) {
        const c = s.charCodeAt(i);
        if (c === sepCode) break;
        if (c === 34) { hasMidQuote = true; break; }
        i++;
      }
      if (!hasMidQuote) {
        out.push(s.slice(start, i));
      } else {
        let cur = s.slice(start, i);
        let inQ = false;
        for (; i < len; i++) {
          const c = s.charCodeAt(i);
          if (c === 34) {
            if (inQ && i + 1 < len && s.charCodeAt(i + 1) === 34) { cur += '"'; i++; }
            else inQ = !inQ;
          } else if (c === sepCode && !inQ) break;
          else cur += s[i];
        }
        out.push(cur);
      }
    }
    if (i < len && s.charCodeAt(i) === sepCode) { i++; continue; }
    break;
  }
  return out;
}

const RSS_XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decodeRssXmlEntities(str) {
  return String(str || '').replace(/&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([0-9a-fA-F]+));/g, (m, name, dec, hex) => {
    if (name) return RSS_XML_ENTITIES[name];
    const cp = dec ? Number(dec) : parseInt(hex, 16);
    if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return m;
    return String.fromCodePoint(cp);
  });
}
function cleanRssField(raw) {
  if (!raw) return '';
  const stripped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => inner);
  return (raw.includes('<![CDATA[') ? stripped : decodeRssXmlEntities(stripped)).trim();
}

export function parseRssItems(xml, max = 50) {
  const s = safeStr(xml);
  if (!s) return [];
  const low = foldAsciiLower(s);
  const blocks = extractAllTagBodiesLinear(s, low, 'item', max);
  const out = [];
  for (const blk of blocks) {
    const blkLow = foldAsciiLower(blk);
    let sourceUrl = '';
    forEachOpenTag(blk, 'source', (tag) => {
      const u = readTagAttr(tag, 'url', true);
      if (u) { sourceUrl = decodeRssXmlEntities(u.trim()); return false; }
    }, blkLow);
    const pubDate = extractFirstTagBodyLinear(blk, blkLow, 'pubdate') || extractFirstTagBodyLinear(blk, blkLow, 'dc:date');
    out.push({
      title: cleanRssField(extractFirstTagBodyLinear(blk, blkLow, 'title')),
      link: cleanRssField(extractFirstTagBodyLinear(blk, blkLow, 'link')),
      pubDate: cleanRssField(pubDate),
      source: cleanRssField(extractFirstTagBodyLinear(blk, blkLow, 'source')),
      sourceUrl,
    });
  }
  return out;
}

export async function mapConcurrent(items, concurrency, fn) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return [];
  const out = Array.from({ length: list.length });
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, list.length) }, async () => {
    while (next < list.length) {
      const idx = next++;
      out[idx] = await fn(list[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Fast deterministic FNV-1a 64-bit-ish weak ETag (sub-5us). */
export function fnv1aEtag(str) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x01000193);
  }
  return `W/"${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}-${s.length.toString(36)}"`;
}

export function checkNotModified(request, etag, extraHeaders = {}) {
  const inm = request?.headers?.get?.('if-none-match');
  if (!inm || !etag) return null;
  const clean = (s) => s.trim().replace(/^W\//, '');
  return (inm === '*' || inm.split(',').some((t) => clean(t) === clean(etag)))
    ? new Response(null, { status: 304, headers: { ...BASE_HEADERS, etag, ...extraHeaders } })
    : null;
}

function timingSafeEqualStr(a, b) {
  const ba = ENC.encode(String(a || ''));
  const bb = ENC.encode(String(b || ''));
  if (ba.length === 0 || bb.length === 0) return false;
  const maxLen = Math.max(ba.length, bb.length);
  let diff = ba.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

function isPrivateIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) return false;
  const [a, b, c] = parts.map(Number);
  if (parts.some((p) => Number(p) > 255)) return true;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if ((a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 192 && b === 88 && c === 99)) return true;
  if ((a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) return true;
  return false;
}

function isForbiddenHost(hostname) {
  const raw = String(hostname || '').toLowerCase();
  if (!raw || raw.includes('..')) return true;
  const h = raw.replace(/\.$/, '');
  if (!h || !h.includes('.') || h.startsWith('[') || h.includes(':')) return true;
  if (
    h === 'localhost' || h === 'metadata.goog' || h === 'metadata.google.internal' || h === 'metadata.azure.com' || h === 'localtest.me' || h === 'lvh.me' || h === 'vcap.me' || h === 'traefik.me' || h === 'localho.st' || h === 'rbndr.us' ||
    /\.(localhost|local|internal|intranet|corp|lan|arpa|metadata\.goog|nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me|vcap\.me|traefik\.me|localho\.st|rbndr\.us)$/.test(h)
  ) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)) return isPrivateIpv4(h);
  const lastLabel = h.slice(h.lastIndexOf('.') + 1);
  if (/^(?:\d+|0x[0-9a-f]+)$/i.test(lastLabel)) return true;
  return false;
}

export function assertSafePublicHttpUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) throw new Error('Empty URL');
  if (str.includes('\\')) throw new Error('Malformed URL');
  let parsed;
  try { parsed = new URL(/^https?:\/\//i.test(str) ? str : `https://${str}`); }
  catch { throw new Error('Malformed URL'); }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Only http and https URLs are allowed');
  if (parsed.username || parsed.password) throw new Error('Credentials in URL are not allowed');
  if (parsed.port) throw new Error('Non-standard HTTP ports are not allowed');
  if (isForbiddenHost(parsed.hostname)) throw new Error('Target host is private, loopback, or forbidden');
  return parsed;
}

export const corsPreflightResponse = () => new Response(null, { status: 204, headers: { ...BASE_HEADERS, 'access-control-max-age': '86400' } });
export const jsonResponse = (data, status = 200, extraHeaders = {}) =>
  new Response(typeof data === 'string' ? data : JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...BASE_HEADERS, ...extraHeaders } });
export const textResponse = (body, contentType, status = 200, extraHeaders = {}) =>
  new Response(body, { status, headers: { 'content-type': `${contentType}; charset=utf-8`, ...BASE_HEADERS, ...(contentType === 'image/svg+xml' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } : {}), ...(contentType === 'text/html' ? HTML_SEC_HEADERS : {}), ...extraHeaders } });

async function readStream(body, maxBytes, rejectOnOverflow, expectedBytes = null, prefix = null, decode = null, allowDecompressedGrow = false) {
  if (!body || typeof body.getReader !== 'function') return '';
  const reader = body.getReader(), chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (rejectOnOverflow) {
        total += value.byteLength;
        if (total > maxBytes) { await reader.cancel().catch(() => {}); return null; }
        chunks.push(value);
      } else {
        const rem = maxBytes - total;
        if (value.byteLength >= rem) {
          if (prefix) prefix.capped = true;
          chunks.push(value.subarray(0, rem));
          total += rem;
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value); total += value.byteLength;
      }
    }
  } finally { reader.releaseLock?.(); }
  if (expectedBytes !== null && (allowDecompressedGrow ? !(total >= expectedBytes) : expectedBytes !== total)) return null;
  const merged = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { merged.set(c, off); off += c.byteLength; }
  return decode ? decode(merged) : DEC.decode(merged);
}

/** Stream-read an incoming HTTP request body with exact UTF-8 byte ceiling (blocks chunked OOM). */
export async function readBoundedText(request, maxBytes = 1_048_576, checkLength = false, decode = null) {
  const hasCl = request.headers.has('content-length');
  const rawCl = hasCl ? String(request.headers.get('content-length') || '').trim() : '';
  if (hasCl && rawCl.includes(',')) {
    request.body?.cancel?.().catch?.(() => {});
    return null;
  }
  const validCl = /^\d+$/.test(rawCl);
  const cl = validCl ? Number(rawCl) : NaN;
  if (validCl && (!Number.isSafeInteger(cl) || cl > maxBytes)) {
    request.body?.cancel?.().catch?.(() => {});
    return null;
  }
  // Encoded wire lengths are not comparable with a decompressed stream.
  const hasContentEncoding = Boolean(request.headers.get('content-encoding'));
  const allowDecompressedGrow = checkLength === 'min';
  let expected = null;
  if (checkLength && hasCl && !hasContentEncoding) {
    if (!validCl || !Number.isSafeInteger(cl)) {
      request.body?.cancel?.().catch?.(() => {});
      return null;
    }
    expected = cl;
  }
  if (!request.body || typeof request.body.getReader !== 'function') {
    const txt = await request.text();
    const size = ENC.encode(txt).byteLength;
    return size > maxBytes || (expected !== null && (allowDecompressedGrow ? !(size >= expected) : size !== expected)) ? null : txt;
  }
  return readStream(request.body, maxBytes, true, expected, null, decode, allowDecompressedGrow);
}

const TRANSIENT_HTTP_STATUSES = new Set([0, 429, 502, 503, 504]);
const MAX_RETRY_AFTER_MS = 2000;

const HTTP_MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const IMF_FIXDATE_RE = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/;
const RFC850_DATE_RE = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d{2})-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d{2}) (\d{2}):(\d{2}):(\d{2}) GMT$/;
const ASCTIME_DATE_RE = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (?: (\d)|(\d{2})) (\d{2}):(\d{2}):(\d{2}) (\d{4})$/;

function parseStrictUtcCalendar(year, monthIdx, day, hh, mm, ss) {
  if (hh > 23 || mm > 59 || ss > 59 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, monthIdx, day, hh, mm, ss);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== monthIdx || d.getUTCDate() !== day) return null;
  return ms;
}

function cmpUtcTuple(a, b) {
  for (let i = 0; i < 6; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

export function parseRetryAfterMs(headers, nowMs = Date.now()) {
  const raw = headers?.get?.('retry-after');
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const ms = Number(trimmed) * 1000;
    return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
  }
  if (!Number.isFinite(nowMs)) return null;
  let at = null;
  let m;
  if ((m = IMF_FIXDATE_RE.exec(trimmed))) {
    at = parseStrictUtcCalendar(Number(m[3]), HTTP_MONTHS[m[2]], Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6]));
  } else if ((m = RFC850_DATE_RE.exec(trimmed))) {
    // RFC 9110 §5.6.7: 2-digit year within exact 6-tuple UTC 50-year sliding window.
    const nowD = new Date(nowMs);
    const nowY = nowD.getUTCFullYear();
    const mo = HTTP_MONTHS[m[2]], dy = Number(m[1]), hh = Number(m[4]), mm = Number(m[5]), ss = Number(m[6]);
    const century = Math.floor(nowY / 100) * 100;
    let year = century + Number(m[3]);
    const plus50 = [nowY + 50, nowD.getUTCMonth(), nowD.getUTCDate(), nowD.getUTCHours(), nowD.getUTCMinutes(), nowD.getUTCSeconds()];
    const minus50 = [nowY - 50, nowD.getUTCMonth(), nowD.getUTCDate(), nowD.getUTCHours(), nowD.getUTCMinutes(), nowD.getUTCSeconds()];
    if (cmpUtcTuple([year, mo, dy, hh, mm, ss], plus50) > 0) year -= 100;
    else if (cmpUtcTuple([year, mo, dy, hh, mm, ss], minus50) <= 0) year += 100;
    at = parseStrictUtcCalendar(year, mo, dy, hh, mm, ss);
  } else if ((m = ASCTIME_DATE_RE.exec(trimmed))) {
    at = parseStrictUtcCalendar(Number(m[7]), HTTP_MONTHS[m[1]], Number(m[2] ?? m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  }
  return at === null ? null : Math.max(0, at - nowMs);
}

function computeRetryDelayMs(headers, attempt, remainingBudgetMs) {
  if (remainingBudgetMs <= 300) return -1;
  const raMs = parseRetryAfterMs(headers);
  if (raMs !== null) {
    if (raMs > MAX_RETRY_AFTER_MS || raMs + 250 >= remainingBudgetMs) return -1;
    return Math.max(50, raMs);
  }
  const cap = Math.min(600, 220 * (attempt + 1));
  const jitter = 60 + Math.floor(Math.random() * Math.max(1, cap - 60));
  return jitter + 250 < remainingBudgetMs ? jitter : -1;
}

function sleepAbortable(ms, signal) {
  if (ms <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const onAbort = () => { clearTimeout(t); resolve(); };
    const t = setTimeout(() => { signal?.removeEventListener?.('abort', onAbort); resolve(); }, ms);
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

async function fetchTextOnce(url, { method = 'GET', headers = {}, body, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS, redirect = 'follow', maxBytes = DEFAULT_MAX_UPSTREAM_BYTES, cfCacheTtl = 0, requireComplete = false, requireFull200 = false, allowDecompressedLength = false, decode = null, signal = null, skipBodyOnStatuses = null } = {}) {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  if (signal?.aborted) ctrl.abort();
  else signal?.addEventListener?.('abort', onAbort, { once: true });
  const timer = setTimeout(() => ctrl.abort(), Math.max(250, timeoutMs));
  try {
    const init = { method, headers: { 'user-agent': USER_AGENT, ...headers }, body, signal: ctrl.signal, redirect };
    if (cfCacheTtl > 0 && method === 'GET') {
      // Avoid prolonging a transient outage, redirect or rate limit at the edge.
      init.cf = { cacheEverything: true, cacheTtlByStatus: { '200': cfCacheTtl, '201-599': -1 } };
    }
    const resp = await fetch(url, init);
    // Cancel unread error bodies immediately on retryable transient statuses or denied feeds.
    if ((skipBodyOnStatuses && skipBodyOnStatuses.has(resp.status)) ||
        (requireFull200 && (resp.status !== 200 || resp.headers.has('content-range') || resp.headers.get('cf-mitigated')==='challenge')) ||
        (redirect === 'manual' && resp.status >= 300 && resp.status < 400)) {
      resp.body?.cancel?.().catch?.(() => {});
      return { ok: false, status: resp.status, url: resp.url || url, text: '', headers: resp.headers };
    }
    const prefix = {};
    // When cfCacheTtl > 0 or allowDecompressedLength is set, Cloudflare Workers may strip Content-Encoding
    // while leaving the compressed wire Content-Length on a decompressed stream (total >= cl). Still reject truncated bodies (total < cl).
    const checkLength = requireFull200 ? (cfCacheTtl > 0 || allowDecompressedLength ? 'min' : true) : false;
    const text = requireComplete || requireFull200 ? await readBoundedText(resp, maxBytes, checkLength, decode)
      : resp.body ? await readStream(resp.body, maxBytes, false, null, prefix) : await resp.text();
    if (text === null) {
      resp.body?.cancel?.().catch?.(() => {});
      return { ok:false, status:resp.status, text:'', headers:resp.headers, error:requireFull200 ? 'Incomplete or oversized response' : 'Response exceeded byte limit' };
    }
    return { ok: resp.ok, status: resp.status, url: resp.url || url, text, headers: resp.headers, ...prefix };
  } catch (err) {
    return { ok: false, status: 0, url, text: '', headers: null, error: String(err), ...(ctrl.signal.aborted ? {timedOut:true} : {}) };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onAbort);
  }
}

const NETWORK_ONLY_STATUSES = new Set([0]);

export async function fetchText(url, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const idempotent = method === 'GET' || method === 'HEAD';
  const rawRetries = Number(options.retries);
  const explicitRetries = options.retries !== undefined && Number.isFinite(rawRetries);
  const maxRetries = idempotent ? Math.max(0, Math.min(3, Math.trunc(explicitRetries ? rawRetries : 1))) : 0;
  const retryStatuses = options.retryStatuses
    ? new Set(options.retryStatuses)
    : (explicitRetries || options.retryTransient ? TRANSIENT_HTTP_STATUSES : NETWORK_ONLY_STATUSES);
  const redirect = options.redirect === 'manual' ? 'manual' : 'follow';
  const perAttemptTimeout = Math.max(250, options.timeoutMs || DEFAULT_FETCH_TIMEOUT_MS);
  const totalBudgetMs = Math.max(perAttemptTimeout, Number(options.totalTimeoutMs) || (perAttemptTimeout * (maxRetries + 1) + maxRetries * 650));
  const deadline = Date.now() + totalBudgetMs;
  let last;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const rem = deadline - Date.now();
    if (rem <= 0 || options.signal?.aborted) break;
    const canRetryAfter = attempt < maxRetries;
    last = await fetchTextOnce(url, {
      ...options,
      redirect,
      timeoutMs: Math.min(perAttemptTimeout, rem),
      skipBodyOnStatuses: canRetryAfter ? retryStatuses : null,
    });
    if (!canRetryAfter || !retryStatuses.has(last.status) || options.signal?.aborted) break;
    const delayMs = computeRetryDelayMs(last.headers, attempt, deadline - Date.now());
    if (delayMs < 0) break;
    await sleepAbortable(delayMs, options.signal);
  }
  return last || { ok: false, status: 0, url, text: '', headers: null, error: 'Request aborted' };
}

export async function safeFetchText(rawUrl, options = {}) {
  let parsed;
  try { parsed = assertSafePublicHttpUrl(rawUrl); }
  catch (err) { return { ok: false, status: 400, url: String(rawUrl || ''), text: '', error: err.message, blocked_ssrf: true }; }
  const method = String(options.method || 'GET').toUpperCase();
  const idempotent = method === 'GET' || method === 'HEAD';
  const rawRetries = Number(options.retries);
  const maxRetries = idempotent ? Math.max(0, Math.min(2, Math.trunc(Number.isFinite(rawRetries) ? rawRetries : 0))) : 0;
  const retryStatuses = options.retryStatuses ? new Set(options.retryStatuses) : TRANSIENT_HTTP_STATUSES;
  const deadline = Date.now() + Math.max(250, options.timeoutMs || DEFAULT_FETCH_TIMEOUT_MS);
  let lastRes = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let current = parsed.toString();
    let curOrigin = parsed.origin;
    const hdrs = { ...options.headers };
    const canRetryAfter = attempt < maxRetries;
    let hopResult = null;
    for (let hop = 0; hop <= MAX_SAFE_REDIRECTS; hop++) {
      const rem = deadline - Date.now();
      if (rem <= 0) { hopResult = { ok: false, status: 0, url: current, text: '', error: 'Request timeout' }; break; }
      const res = await fetchTextOnce(current, {
        ...options,
        headers: hdrs,
        timeoutMs: rem,
        redirect: 'manual',
        skipBodyOnStatuses: canRetryAfter ? retryStatuses : null,
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers?.get('location');
        if (!loc) { hopResult = res; break; }
        try {
          const nextParsed = assertSafePublicHttpUrl(new URL(loc, current).toString());
          if (nextParsed.origin !== curOrigin) {
            for (const k of Object.keys(hdrs)) {
              const lk = k.toLowerCase();
              if (lk === 'authorization' || lk === 'cookie') delete hdrs[k];
            }
            curOrigin = nextParsed.origin;
          }
          current = nextParsed.toString();
        } catch (err) {
          return { ok: false, status: 400, url: current, text: '', error: `Blocked redirect: ${err.message}`, blocked_ssrf: true };
        }
        continue;
      }
      hopResult = { ...res, url: current };
      break;
    }
    lastRes = hopResult || { ok: false, status: 0, url: current, text: '', error: 'Too many redirects' };
    if (!canRetryAfter || !retryStatuses.has(lastRes.status) || options.signal?.aborted) return lastRes;
    const delayMs = computeRetryDelayMs(lastRes.headers, attempt, deadline - Date.now());
    if (delayMs < 0) return lastRes;
    await sleepAbortable(delayMs, options.signal);
  }
  return lastRes;
}

async function parseJsonResp(r) {
  const headers = r?.headers || null;
  if (!r.ok) return { ok: false, status: r.status, data: null, headers, error: r.error || r.text.slice(0, 180), blocked_ssrf: Boolean(r.blocked_ssrf) };
  try { return { ok: true, status: r.status, data: JSON.parse(r.text), headers }; }
  catch { return { ok: false, status: r.status, data: null, headers, error: 'Invalid JSON upstream' }; }
}

export async function safeFetchJson(rawUrl, options = {}) {
  return parseJsonResp(await safeFetchText(rawUrl, { ...options, headers: { accept: 'application/json', ...options.headers } }));
}

export async function fetchJson(url, options = {}) {
  const headers = { accept: 'application/json', ...options.headers };
  if (options.jsonBody !== undefined) headers['content-type'] = 'application/json';
  const body = options.jsonBody !== undefined ? JSON.stringify(options.jsonBody) : options.body;
  return parseJsonResp(await fetchText(url, { ...options, headers, body }));
}

function getApiKeySet(env) {
  const raw = String(env?.GATEWAY_API_KEYS || '');
  if (raw !== cachedKeySrc) { cachedKeySrc = raw; cachedKeySet = new Set(parseCsv(raw, '')); }
  return cachedKeySet;
}

export async function sha256Hex(str) {
  const digest = await crypto.subtle.digest('SHA-256', ENC.encode(String(str ?? '')));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const POLAR_L1_VALID = new Map();
const POLAR_L1_INVALID = new Map();
const POLAR_L1_VALID_MAX = 256;
const POLAR_L1_INVALID_MAX = 256;
const POLAR_KEY_RE = /^[\x21-\x7e]{8,256}$/;
let polarRateLimitedUntil = 0;
let lastPolarCacheWarnAt = 0;

function warnPolarCache(op, err) {
  const now = Date.now();
  if (now - lastPolarCacheWarnAt < 60_000) return;
  lastPolarCacheWarnAt = now;
  console.warn(JSON.stringify({
    ts: new Date(now).toISOString(),
    level: 'warn',
    source: 'polar_l2_cache',
    op,
    error: String(err?.message || err || 'cache_error').slice(0, 120),
  }));
}

export function clearPolarAuthCache() {
  POLAR_L1_VALID.clear();
  POLAR_L1_INVALID.clear();
  polarRateLimitedUntil = 0;
}

function polarL1Set(keyHash, entitled, ttlSec) {
  const now = Date.now();
  const isPos = Boolean(entitled);
  const target = isPos ? POLAR_L1_VALID : POLAR_L1_INVALID;
  const other = isPos ? POLAR_L1_INVALID : POLAR_L1_VALID;
  const maxEntries = isPos ? POLAR_L1_VALID_MAX : POLAR_L1_INVALID_MAX;
  other.delete(keyHash);
  if (target.size >= maxEntries) {
    for (const [k, v] of target) if (v.expiresAt <= now) target.delete(k);
  }
  while (target.size >= maxEntries) {
    const oldest = target.keys().next().value;
    if (oldest === undefined) break;
    target.delete(oldest);
  }
  target.delete(keyHash);
  target.set(keyHash, { entitled: isPos, expiresAt: now + ttlSec * 1000 });
}

function polarL1Get(keyHash, now) {
  for (const map of [POLAR_L1_VALID, POLAR_L1_INVALID]) {
    const hit = map.get(keyHash);
    if (!hit) continue;
    if (hit.expiresAt > now) {
      map.delete(keyHash);
      map.set(keyHash, hit);
      return hit;
    }
    map.delete(keyHash);
  }
  return null;
}

export function hasProEntitlement(request, env) {
  const h = request.headers;
  if (env?.RAPIDAPI_PROXY_SECRET && timingSafeEqualStr(h.get('x-rapidapi-proxy-secret'), env.RAPIDAPI_PROXY_SECRET)) return true;
  if (env?.ZYLA_PROXY_SECRET && timingSafeEqualStr(h.get('x-zyla-secret'), env.ZYLA_PROXY_SECRET)) return true;
  const authHdr = h.get('authorization') || '';
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHdr);
  const bearer = bearerMatch ? bearerMatch[1].trim() : '';
  const key = (h.get('x-api-key') || bearer || '').trim();
  if (!key) return false;
  for (const valid of getApiKeySet(env)) if (timingSafeEqualStr(key, valid)) return true;
  return false;
}

/**
 * Async Pro entitlement resolver:
 * 1) Fast-path static GATEWAY_API_KEYS / RapidAPI / Zyla secrets
 * 2) Polar.sh self-serve license key validation (when env.POLAR_ORG_ID is configured)
 *    with SHA-256 keyed L1 LRU + L2 caches.default (never logs or caches plaintext keys).
 */
export async function resolveProEntitlement(request, env, ctx = null) {
  const h = request.headers;
  if (env?.RAPIDAPI_PROXY_SECRET && timingSafeEqualStr(h.get('x-rapidapi-proxy-secret'), env.RAPIDAPI_PROXY_SECRET)) {
    return { entitled: true, source: 'rapidapi' };
  }
  if (env?.ZYLA_PROXY_SECRET && timingSafeEqualStr(h.get('x-zyla-secret'), env.ZYLA_PROXY_SECRET)) {
    return { entitled: true, source: 'zyla' };
  }
  const authHdr = h.get('authorization') || '';
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHdr);
  const bearer = bearerMatch ? bearerMatch[1].trim() : '';
  const staticKey = (h.get('x-api-key') || bearer || '').trim();
  if (staticKey) {
    for (const valid of getApiKeySet(env)) {
      if (timingSafeEqualStr(staticKey, valid)) return { entitled: true, source: 'static' };
    }
  }
  const orgId = String(env?.POLAR_ORG_ID || '').trim();
  const keyPrefix = String(env?.POLAR_KEY_PREFIX || '').trim();
  const candidate = (h.get('x-polar-license-key') || h.get('x-api-key') || bearer || '').trim();
  if (!orgId || !candidate || !POLAR_KEY_RE.test(candidate) || (keyPrefix && !candidate.startsWith(keyPrefix))) {
    return { entitled: false, source: 'none' };
  }

  const benefitId = String(env?.POLAR_BENEFIT_ID || '').trim();
  const keyHash = await sha256Hex(`polar-v1:${orgId}:${benefitId}:${candidate}`);
  const now = Date.now();
  const l1 = polarL1Get(keyHash, now);
  if (l1) {
    return { entitled: l1.entitled, source: l1.entitled ? 'polar' : 'none', cached: 'L1' };
  }

  const edgeCache = regionalCache();
  const cacheReq = edgeCache ? new Request(`https://api.eurocompliancestudio.com/__polar_auth/v1/${keyHash}`, { method: 'GET' }) : null;
  if (edgeCache && cacheReq) {
    try {
      const hit = await edgeCache.match(cacheReq);
      if (completePublicHit(hit) && hit.headers.get('x-ut-polar-key') === keyHash) {
        const expMs = Number(hit.headers.get('x-ut-polar-exp') || 0);
        const parsed = await hit.json();
        if (Number.isFinite(expMs) && expMs > now && typeof parsed?.entitled === 'boolean') {
          const remSec = Math.max(1, Math.min(300, Math.floor((expMs - now) / 1000)));
          polarL1Set(keyHash, parsed.entitled, remSec);
          return { entitled: parsed.entitled, source: parsed.entitled ? 'polar' : 'none', cached: 'L2' };
        }
      } else {
        hit?.body?.cancel?.().catch?.(() => {});
      }
    } catch (err) {
      warnPolarCache('read', err);
    }
  }

  if (Date.now() < polarRateLimitedUntil) {
    return { entitled: false, source: 'none', unavailable: true, rateLimited: true };
  }

  const res = await fetchJson('https://api.polar.sh/v1/customer-portal/license-keys/validate', {
    method: 'POST',
    timeoutMs: 4500,
    retries: 0,
    redirect: 'manual',
    requireComplete: true,
    headers: { 'accept-encoding': 'identity' },
    jsonBody: { key: candidate, organization_id: orgId },
  });

  const writeCache = async (entitled, ttlSec) => {
    polarL1Set(keyHash, entitled, ttlSec);
    if (edgeCache && cacheReq) {
      try {
        const resp = new Response(JSON.stringify({ entitled }), {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'x-ut-polar-key': keyHash,
            'x-ut-polar-exp': String(Date.now() + ttlSec * 1000),
            'cache-control': `public, max-age=${ttlSec}, s-maxage=${ttlSec}`,
          },
        });
        const putP = edgeCache.put(cacheReq, resp).catch((err) => warnPolarCache('write', err));
        if (typeof ctx?.waitUntil === 'function') ctx.waitUntil(putP);
        else await putP;
      } catch (err) {
        warnPolarCache('write', err);
      }
    }
  };

  if (res.status === 429) {
    const now429 = Date.now();
    const raMs = parseRetryAfterMs(res.headers, now429);
    const delayMs = raMs !== null
      ? Math.max(1000, Math.min(30_000, raMs))
      : 15_000;
    polarRateLimitedUntil = now429 + delayMs;
  }

  if (res.status === 200 && res.ok && res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
    const expMs = res.data.expires_at != null ? Date.parse(String(res.data.expires_at)) : null;
    const orgMatch = typeof res.data.organization_id === 'string' && res.data.organization_id === orgId;
    const benefitMatch = !benefitId || String(res.data.benefit_id || '') === benefitId;
    const valid = res.data.status === 'granted' && orgMatch && benefitMatch && (expMs === null || (Number.isFinite(expMs) && expMs > Date.now()));
    if (valid) {
      const ttlSec = expMs === null ? 300 : Math.max(1, Math.min(300, Math.floor((expMs - Date.now()) / 1000)));
      await writeCache(true, ttlSec);
      return { entitled: true, source: 'polar' };
    }
    await writeCache(false, 45);
    return { entitled: false, source: 'none' };
  }
  if (res.status === 400 || res.status === 404 || res.status === 422) {
    await writeCache(false, 45);
    return { entitled: false, source: 'none' };
  }
  // Transient errors (0 / 429 / >=500 / malformed): NEVER cache!
  return { entitled: false, source: 'none', unavailable: true };
}

export async function checkAuthAsync(request, env, ctx = null) {
  if (String(env?.GATEWAY_AUTH_MODE || 'open').toLowerCase() !== 'enforced') return null;
  const ent = await resolveProEntitlement(request, env, ctx);
  if (ent.entitled) return null;
  if (ent.unavailable) {
    return jsonResponse({ error: 'License key verification temporarily unavailable. Retry shortly.' }, 503, { 'cache-control': 'no-store' });
  }
  return jsonResponse({ error: 'Unauthorized. Supply X-API-Key, X-Polar-License-Key, Authorization: Bearer, or RapidAPI subscription headers.' }, 401, { 'cache-control': 'no-store' });
}

export function parseBlockedAiBots(robotsTxt) {
  const blocked = new Set();
  let agents = [];
  let sawRule = false;
  for (const raw of (robotsTxt || '').split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    if (!line) { agents = []; sawRule = false; continue; }
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const k = line.slice(0, idx).trim().toLowerCase();
    const v = line.slice(idx + 1).trim();
    if (k === 'user-agent') { if (sawRule) { agents = []; sawRule = false; } agents.push(v.toLowerCase()); }
    else if (k === 'disallow') {
      sawRule = true;
      if (v === '/' || v === '/*') for (const a of agents) if (AI_BOTS.includes(a)) blocked.add(a);
    }
  }
  return [...blocked];
}
