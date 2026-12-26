/** Studio SSR Design System: Blue-Slate Light + Deep-Navy Dark OKLCH Parity, Unified Global CSS/JS, WCAG 2.2 AA Cmd+K, Zero-Copy Cache. */

import release from '../server.json' with { type: 'json' };
import { fillTpl, getUiBundle, getUiBundleIfLoaded, onUiBundleHydrate } from './ui_bundle.js';
import { adjustIsolateCacheBytes, BASE_HEADERS, checkNotModified, completePublicHit, DEFAULT_POLAR_CHECKOUT_URL, DEFAULT_PRO_CHECKOUT_URL, encodeUtf8, escHtml, fnv1aEtag, HTML_SEC_HEADERS, memoSet, regionalCache, safeJsonLd } from './utils.js';

const STATIC_L2_PREFIX = `__static_v${encodeURIComponent(String(release?.version || '4'))}`;

export const POLAR_PRO_CHECKOUT_URL = DEFAULT_POLAR_CHECKOUT_URL;
export const RAPIDAPI_PRICING_URL = DEFAULT_PRO_CHECKOUT_URL;
export const APIFY_URL = 'https://apify.com/ultrathink-labs';

export const IC = {};
onUiBundleHydrate((b) => Object.assign(IC, b.icons));

const syncUi = getUiBundleIfLoaded();
export const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#111317"/><path d="M16 5.5 24.5 9.2v6.4c0 5.3-3.5 9.6-8.5 11-5-1.4-8.5-5.7-8.5-11V9.2L16 5.5z" fill="none" stroke="#f5f4f0" stroke-width="2" stroke-linejoin="round"/><path d="M12.2 16.1 14.8 18.7 20 13.3" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const FAVICON_URI = `data:image/svg+xml,${encodeURIComponent(FAVICON_SVG)}`;
export const getFaviconSvg = () => FAVICON_SVG;
export const getFaviconUri = () => FAVICON_URI;
export const SHARED_CSS = syncUi ? (syncUi.css.base + syncUi.css.fullOnly) : '';
export const LITE_UTIL_JS = syncUi?.js?.liteUtil || '';
export const CLIENT_UTIL_JS = syncUi?.js?.clientUtil || '';
export const THEME_INIT_JS = syncUi?.js?.themeInit || '';

const STATIC_MEMO = new Map();
const DYNAMIC_OG_MEMO = new Map();
const BADGE_MEMO = new Map();
const EDGE_MEMO = new Map();
const EDGE_MEMO_MAX_ENTRIES = 256;
export const EDGE_MEMO_MAX_BYTES = 4 * 1024 * 1024;
const EDGE_MEMO_MAX_SINGLE = 2 * 1024 * 1024;
let edgeMemoTrackedBytes = 0;

function edgeMemoDelete(key) {
  const prev = EDGE_MEMO.get(key);
  if (!prev) return;
  EDGE_MEMO.delete(key);
  const b = prev.sizeBytes || 0;
  edgeMemoTrackedBytes = Math.max(0, edgeMemoTrackedBytes - b);
  adjustIsolateCacheBytes(-b);
}

function edgeMemoSet(key, entry) {
  if (EDGE_MEMO.has(key)) edgeMemoDelete(key);
  const sizeBytes = (entry?.bytes?.byteLength || 0) + 512;
  if (sizeBytes > EDGE_MEMO_MAX_SINGLE) return entry;
  const now = Date.now();
  if (EDGE_MEMO.size >= EDGE_MEMO_MAX_ENTRIES || edgeMemoTrackedBytes + sizeBytes > EDGE_MEMO_MAX_BYTES) {
    for (const [k, v] of EDGE_MEMO) {
      if (v.exp <= now) edgeMemoDelete(k);
    }
  }
  while (EDGE_MEMO.size >= EDGE_MEMO_MAX_ENTRIES || (EDGE_MEMO.size > 0 && edgeMemoTrackedBytes + sizeBytes > EDGE_MEMO_MAX_BYTES)) {
    const oldest = EDGE_MEMO.keys().next().value;
    if (oldest === undefined) break;
    edgeMemoDelete(oldest);
  }
  if (edgeMemoTrackedBytes + sizeBytes <= EDGE_MEMO_MAX_BYTES) {
    EDGE_MEMO.set(key, { ...entry, sizeBytes });
    edgeMemoTrackedBytes += sizeBytes;
    adjustIsolateCacheBytes(sizeBytes);
  }
  return entry;
}

export const hasStaticMemoKey = (key) => STATIC_MEMO.has(key);
export function clearStaticMemo() {
  STATIC_MEMO.clear();
}

export function clearEdgeMemo() {
  if (edgeMemoTrackedBytes > 0) adjustIsolateCacheBytes(-edgeMemoTrackedBytes);
  edgeMemoTrackedBytes = 0;
  EDGE_MEMO.clear();
}

export function renderFooterHtml() {
  return fillTpl(getUiBundle().tpl.ssrFooter, {
    __POLAR__: POLAR_PRO_CHECKOUT_URL,
    __RAPID__: RAPIDAPI_PRICING_URL,
  });
}

function renderGlobalTopbar(activeNav = '', lang = 'en', showLangs = false) {
  const navItems = [
    ['studio', 'https://eurocompliancestudio.com/', 'Studio'],
    ['leaderboard', '/ucp-leaderboard', 'Leaderboard'],
    ['compare', '/compare', 'Compare'],
    ['benchmarks', '/benchmarks', 'Benchmarks'],
    ['api', '/mcp-tools-directory', 'API & MCP'],
    ['actors', '/actors', 'Actors'],
    ['integrations', '/integrations', 'Integrations'],
  ];
  const navLinks = navItems.map(([k, h, l]) => `<a href="${h}"${activeNav === k ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  const langHtml = showLangs
    ? `<div class="langs" role="navigation" aria-label="Language">${['en', 'de', 'fr', 'es'].map((l) => `<a href="/${l}" hreflang="${l}" class="${lang === l ? 'act' : ''}"${lang === l ? ' aria-current="page"' : ''}>${l.toUpperCase()}</a>`).join('')}</div>`
    : '';
  return `<header class="topbar no-print"><div class="tb-in"><a class="tb-brand" href="https://eurocompliancestudio.com/">${IC.logo}<span>EuroCompliance <em>Studio</em></span></a><nav class="tb-nav" aria-label="Primary navigation">${navLinks}</nav><div class="tb-util"><button type="button" id="cmdBtn" class="cmd-trig" aria-haspopup="dialog" aria-expanded="false" title="Search tools and endpoints">${IC.search}<span>Search tools…</span><kbd aria-hidden="true">⌘K</kbd></button>${langHtml}<button type="button" id="themeBtn" class="icon-btn" aria-label="Toggle color theme" aria-pressed="false" title="Toggle light/dark theme">${IC.sun}${IC.moon}</button></div></div></header>`;
}

export function renderPage({
  lang = 'en',
  origin = 'https://eurocompliancestudio.com',
  canonical,
  title,
  desc,
  robots = '',
  ogImg,
  hreflang = false,
  jsonLd = [],
  activeNav = '',
  showLangs = false,
  topBarHtml = '',
  bodyHtml = '',
  showProCta = false,
  showFooter = true,
  liteShell = false,
  extraCss = '',
  script = '',
}) {
  const safeOrigin = escHtml(origin);
  const safeCan = escHtml(canonical || `${origin}/`);
  const safeTitle = escHtml(title);
  const safeDesc = escHtml(desc);
  const safeOg = escHtml(ogImg || `${origin}/og/home.svg`);
  const hl = hreflang
    ? `<link rel="alternate" hreflang="en" href="${safeOrigin}/en"/><link rel="alternate" hreflang="de" href="${safeOrigin}/de"/><link rel="alternate" hreflang="fr" href="${safeOrigin}/fr"/><link rel="alternate" hreflang="es" href="${safeOrigin}/es"/><link rel="alternate" hreflang="x-default" href="${safeOrigin}/"/>`
    : '';
  const ldTags = (Array.isArray(jsonLd) ? jsonLd : [jsonLd])
    .filter(Boolean)
    .map((o) => `<script type="application/ld+json">${safeJsonLd(o)}</script>`)
    .join('');
  const b = getUiBundle();
  const proBar = showProCta
    ? fillTpl(b.tpl.ssrProBar, { __RAPID__: RAPIDAPI_PRICING_URL, __POLAR__: POLAR_PRO_CHECKOUT_URL, __KEY__: IC.key, __EXT__: IC.ext })
    : '';
  const cmdCount = liteShell ? b.cmdCoreCount : b.cmdStaticCount;
  const cmdModal = `<div id="cmdModal" class="cmd-bd no-print" role="dialog" aria-modal="true" aria-label="Quick tool switcher"><div class="cmd-dlg"><div class="cmd-hd">${IC.search}<input id="cmdIn" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="cmdList" type="search" placeholder="Find a tool, report or API…" autocomplete="off" aria-label="Filter tools"/><kbd style="font:600 11px var(--f-mono);padding:3px 6px;border-radius:4px;border:1px solid var(--line);color:var(--mut)">ESC</kbd></div><div id="cmdList" class="cmd-list" role="listbox" aria-label="Results"></div><div class="cmd-ft"><span>↑↓ navigate · ↵ open</span><span>${cmdCount} shortcuts</span></div></div></div><div id="utToasts" role="status" aria-live="polite" aria-atomic="true"></div>`;
  const finalScript = script || (liteShell ? b.js.liteUtil : b.js.clientUtil);
  const baseCss = liteShell ? b.css.base : (b.css.base + b.css.fullOnly);
  const favHref = liteShell ? '/favicon.svg' : getFaviconUri();
  const twTags = liteShell ? '<meta name="twitter:card" content="summary_large_image"/>' : `<meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="${safeTitle}"/><meta name="twitter:description" content="${safeDesc}"/><meta name="twitter:image" content="${safeOg}"/>`;
  return `<!doctype html><html lang="${escHtml(lang)}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/><meta name="theme-color" content="#f5f6fa" media="(prefers-color-scheme: light)"/><meta name="theme-color" content="#101522" media="(prefers-color-scheme: dark)"/><title>${safeTitle}</title><meta name="description" content="${safeDesc}"/>${robots ? `<meta name="robots" content="${escHtml(robots)}"/>` : ''}<link rel="canonical" href="${safeCan}"/>${hl}<link rel="icon" type="image/svg+xml" href="${favHref}"/><link rel="alternate" type="application/atom+xml" title="EuroCompliance Studio Feed" href="${safeOrigin}/feed.xml"/><meta property="og:type" content="website"/><meta property="og:title" content="${safeTitle}"/><meta property="og:description" content="${safeDesc}"/><meta property="og:url" content="${safeCan}"/><meta property="og:image" content="${safeOg}"/>${twTags}${ldTags}<script>${b.js.themeInit}</script><style>${baseCss}${extraCss}</style></head><body><a class="skip" href="#main">Skip to main content</a>${renderGlobalTopbar(activeNav, lang, showLangs)}<div class="wrap">${topBarHtml}<main id="main">${bodyHtml}</main>${proBar}${showFooter ? renderFooterHtml() : ''}</div>${cmdModal}<script>\n${finalScript}\n</script></body></html>`;
}

function respondFromMemoEntry(request, entry, headers = entry.headers) {
  if (request?.headers?.get?.('if-none-match')) {
    const notMod = checkNotModified(request, entry.etag, headers);
    if (notMod) return notMod;
  } else if (headers['last-modified'] &&
      request?.headers?.get('if-modified-since') === headers['last-modified'] &&
      (request.method === 'GET' || request.method === 'HEAD')) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(request?.method === 'HEAD' ? null : entry.bytes, { status: 200, headers });
}

function serveMemoStatic(memo, maxEntries, request, key, builder, contentType, cacheControl, extraHeaders = {}) {
  let entry = memo.get(key);
  if (entry) {
    memo.delete(key);
    memo.set(key, entry);
  } else {
    const body = String(builder() ?? '');
    const bytes = encodeUtf8(body);
    const etag = fnv1aEtag(body);
    const svgCsp = contentType === 'image/svg+xml' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } : {};
    const htmlSec = contentType === 'text/html' ? HTML_SEC_HEADERS : {};
    const mdHeaders = contentType === 'text/markdown' ? {
      'x-markdown-tokens': String(Math.max(1, Math.ceil(body.length / 4))),
      'content-signal': 'ai-train=yes, search=yes, ai-input=yes',
    } : {};
    const headers = { 'content-type': `${contentType}; charset=utf-8`, ...BASE_HEADERS, ...svgCsp, ...htmlSec, ...mdHeaders, 'cache-control': cacheControl, etag, 'x-edge-cache': 'STATIC-MEM', ...extraHeaders };
    // Some intermediaries omit a weak HTML ETag. Give this rendered copy a
    // second validator without changing compression or zone-wide settings.
    if (contentType === 'text/html') headers['last-modified'] = new Date().toUTCString();
    entry = memoSet(memo, key, { bytes, etag, headers }, maxEntries);
  }
  return respondFromMemoEntry(request, entry);
}

/** Zero-copy isolate-memoized response (pre-encoded Uint8Array + pre-built headers + ETag/304). */
export function cachedStatic(request, key, builder, contentType, cacheControl, extraHeaders = {}) {
  return serveMemoStatic(STATIC_MEMO, 360, request, key, builder, contentType, cacheControl, extraHeaders);
}

/** L1 STATIC_MEMO + L2 caches.default check BEFORE hydrating assets (warm POP hits do 0 env.ASSETS fetches). */
export async function cachedStaticHydrated(request, key, hydrate, builder, contentType, cacheControl, extraHeaders = {}, ctx = null) {
  let entry = STATIC_MEMO.get(key);
  if (entry) {
    STATIC_MEMO.delete(key);
    STATIC_MEMO.set(key, entry);
    return respondFromMemoEntry(request, entry);
  }
  const cache = regionalCache();
  const l2Url = cache ? `https://api.eurocompliancestudio.com/${STATIC_L2_PREFIX}/${encodeURIComponent(key)}` : '';
  if (cache) {
    try {
      const hit = await cache.match(new Request(l2Url));
      if (completePublicHit(hit)) {
        const headers = Object.fromEntries(hit.headers);
        delete headers['content-encoding'];
        delete headers['content-length'];
        delete headers['cf-cache-status'];
        delete headers.age;
        delete headers.date;
        if (headers['x-ut-vary']) {
          headers.vary = headers['x-ut-vary'];
          delete headers['x-ut-vary'];
        }
        headers['cache-control'] = cacheControl;
        const bytes = new Uint8Array(await hit.arrayBuffer());
        const validLen = !hit.headers.has('content-length') || hit.headers.has('content-encoding') ||
            Number(hit.headers.get('content-length')) === bytes.byteLength;
        if (validLen && typeof headers.etag === 'string' && headers.etag.length > 0) {
          const etag = headers.etag;
          const memHeaders = { ...headers, 'x-edge-cache': 'STATIC-MEM' };
          entry = memoSet(STATIC_MEMO, key, { bytes, etag, headers: memHeaders }, 360);
          return respondFromMemoEntry(request, entry, { ...headers, 'x-edge-cache': 'STATIC-EDGE' });
        }
      } else {
        hit?.body?.cancel?.().catch?.(() => {});
      }
    } catch { /* Fall through to asset hydration and fresh render. */ }
  }
  if (hydrate) await hydrate();
  const res = serveMemoStatic(STATIC_MEMO, 360, request, key, builder, contentType, cacheControl, extraHeaders);
  if (cache && ctx?.waitUntil) {
    const built = STATIC_MEMO.get(key);
    if (built) {
      const putHeaders = { ...built.headers, 'cache-control': 'public, max-age=3600, s-maxage=3600' };
      let storedVary = '';
      for (const k of Object.keys(putHeaders)) {
        if (k.toLowerCase() === 'vary') {
          storedVary = putHeaders[k];
          delete putHeaders[k];
        }
      }
      if (storedVary) putHeaders['x-ut-vary'] = storedVary;
      const fill = async () => cache.put(new Request(l2Url), new Response(built.bytes, { status: 200, headers: putHeaders }));
      try { ctx.waitUntil(fill().catch(() => {})); } catch { /* Request context already closed. */ }
    }
  }
  return res;
}

/** Bounded dynamic OG SVG cache isolated from STATIC_MEMO to prevent eviction DoS. */
export function cachedOgStatic(request, key, builder, contentType, cacheControl, extraHeaders = {}) {
  return serveMemoStatic(DYNAMIC_OG_MEMO, 64, request, key, builder, contentType, cacheControl, extraHeaders);
}

/** Dedicated 64-slot badge SVG cache isolated from both STATIC_MEMO and DYNAMIC_OG_MEMO. */
export function cachedBadgeStatic(request, key, builder, contentType, cacheControl, extraHeaders = {}) {
  return serveMemoStatic(BADGE_MEMO, 64, request, key, builder, contentType, cacheControl, extraHeaders);
}

/** 2-layer zero-copy isolate + Cloudflare Edge Cache wrapper for dynamic SSR/API responses. */
export async function cachedDynamic(request, cacheKey, ttlSec, swrSec, builder, ctx, isPrivate = false, publicApi = false) {
  const now = Date.now();
  if (!isPrivate && ttlSec > 0) {
    const m = EDGE_MEMO.get(cacheKey);
    if (m && m.exp > now) {
      EDGE_MEMO.delete(cacheKey);
      EDGE_MEMO.set(cacheKey, m);
      if (request?.headers?.get?.('if-none-match')) {
        const notMod = checkNotModified(request, m.etag, m.hitHeaders);
        if (notMod) return notMod;
      }
      return new Response(request?.method === 'HEAD' ? null : m.bytes, { status: m.status, headers: m.hitHeaders });
    }
    if (m) edgeMemoDelete(cacheKey);
  }
  // Each request owns its own I/O context (never share live Promises across Workers
  // requests). Warm hits are served zero-copy from EDGE_MEMO or L2 caches.default.
  const share = publicApi && !isPrivate && ttlSec > 0 && request.method === 'GET';
  const item = await buildDynamic(builder, cacheKey, ttlSec, swrSec, ctx, isPrivate, share);
  if (item.response) {
    if (request?.method === 'HEAD') {
      item.response.body?.cancel?.().catch(() => {});
      return new Response(null, { status: item.response.status, headers: item.response.headers });
    }
    return item.response;
  }
  const headers = { ...item.headers, 'x-edge-cache': item.state };
  if (item.etag && request.headers.has('if-none-match')) {
    const notMod = checkNotModified(request, item.etag, headers);
    if (notMod) return notMod;
  }
  return new Response(request?.method === 'HEAD' ? null : item.bytes, { status: item.status, headers });
}

async function buildDynamic(builder, cacheKey, ttlSec, swrSec, ctx, isPrivate, share) {
  const cache = !isPrivate && ttlSec > 0 && regionalCache();
  if (cache) {
    try {
      const hit = await cache.match(new Request(cacheKey));
      if (completePublicHit(hit)) {
        const headers = Object.fromEntries(hit.headers);
        if (headers['x-ut-vary']) {
          headers.vary = headers['x-ut-vary'];
          delete headers['x-ut-vary'];
        }
        if (swrSec > 0 && headers['cache-control'] && !/stale-while-revalidate/i.test(headers['cache-control'])) {
          headers['cache-control'] = `${headers['cache-control']}, stale-while-revalidate=${swrSec}`;
        }
        const bytes = await hit.arrayBuffer();
        if (!hit.headers.has('content-length') || hit.headers.has('content-encoding') ||
            Number(hit.headers.get('content-length')) === bytes.byteLength) {
          const etag = hit.headers.get('etag');
          const ageSec = Math.max(0, Math.trunc(Number(hit.headers.get('age')) || 0));
          const remSec = Math.min(ttlSec - ageSec, 60);
          if (remSec > 0) {
            const hitHeaders = { ...headers, 'x-edge-cache': 'MEM-HIT' };
            edgeMemoSet(cacheKey, { bytes, status: 200, hitHeaders, etag, exp: Date.now() + remSec * 1000 });
          }
          return { bytes, status: 200, headers, etag, state: 'EDGE-HIT' };
        }
      } else {
        hit?.body?.cancel?.().catch?.(() => {});
      }
    } catch { /* Fall through to a fresh computation. */ }
  }
  const result = await builder();
  if (result.noCache) {
    const res = result.response;
    const cc = res.headers.get('cache-control') || '';
    const needPrivateCc = !result.preserveCacheControl && isPrivate && !/\bno-store\b/i.test(cc);
    const needPublicBypassCc = !result.preserveCacheControl && !isPrivate && share && !/\bno-store\b/i.test(cc);
    if (needPrivateCc || needPublicBypassCc || share) {
      try {
        if (needPrivateCc) res.headers.set('cache-control', 'private, no-store');
        else if (needPublicBypassCc) res.headers.set('cache-control', 'no-store');
        if (share && !res.headers.has('x-edge-cache')) res.headers.set('x-edge-cache', 'BYPASS');
      } catch {
        const headers = new Headers(res.headers);
        if (needPrivateCc) headers.set('cache-control', 'private, no-store');
        else if (needPublicBypassCc) headers.set('cache-control', 'no-store');
        if (share && !headers.has('x-edge-cache')) headers.set('x-edge-cache', 'BYPASS');
        return { noCache: true, response: new Response(res.body, { status: res.status, headers }) };
      }
    }
    return result;
  }
  const bodyStr = String(result.body ?? '');
  const bytes = encodeUtf8(bodyStr);
  const etag = fnv1aEtag(bodyStr);
  const cc = isPrivate || ttlSec <= 0 ? 'private, no-store' : `public, max-age=${ttlSec}, s-maxage=${ttlSec}, stale-while-revalidate=${swrSec}`;
  const isHtml = String(result.headers?.['content-type'] || '').toLowerCase().startsWith('text/html');
  const baseHeaders = { ...BASE_HEADERS, ...(isHtml ? HTML_SEC_HEADERS : {}), ...result.headers, 'cache-control': cc, etag };
  const status = result.status || 200;
  if (!isPrivate && ttlSec > 0) {
    const hitHeaders = { ...baseHeaders, 'x-edge-cache': 'MEM-HIT' };
    edgeMemoSet(cacheKey, { bytes, status, hitHeaders, etag, exp: Date.now() + ttlSec * 1000 });
    if (cache && ctx?.waitUntil) {
      // Strip Vary and unsupported stale-while-revalidate before caches.default.put(); preserve Vary in x-ut-vary for EDGE-HIT.
      const putHeaders = { ...baseHeaders, 'cache-control': `public, max-age=${ttlSec}, s-maxage=${ttlSec}` };
      let storedVary = '';
      for (const k of Object.keys(putHeaders)) {
        if (k.toLowerCase() === 'vary') {
          storedVary = putHeaders[k];
          delete putHeaders[k];
        }
      }
      if (storedVary) putHeaders['x-ut-vary'] = storedVary;
      const fill = async () => cache.put(new Request(cacheKey), new Response(bytes, { status, headers: putHeaders }));
      try { ctx.waitUntil(fill().catch(() => {})); } catch { /* Request context already closed. */ }
    }
  }
  return { bytes, status, headers: baseHeaders, etag: isPrivate ? null : etag, state: isPrivate || ttlSec <= 0 ? 'BYPASS' : 'MISS' };
}
