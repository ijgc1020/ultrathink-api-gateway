/** Shared Ultra-Lean SSR Layout, Minified CSS, Safe JSON-LD, Isolate Memo + ETag/304 & Edge Cache Kit (v3.1). */

import { BASE_HEADERS, checkNotModified, DEFAULT_PRO_CHECKOUT_URL, encodeUtf8, escHtml, fnv1aEtag, memoSet, safeJsonLd } from './utils.js';

export const RAPIDAPI_URL = 'https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api';
export const RAPIDAPI_PRICING_URL = DEFAULT_PRO_CHECKOUT_URL;
export const APIFY_URL = 'https://apify.com/ultrathink-labs';

export const SHARED_CSS = `:root{--bg:#070d1a;--card:#0f172a;--line:#1e293b;--fg:#f8fafc;--mut:#94a3b8;--acc:#06b6d4;--ok:#10b981;--warn:#f59e0b;--bad:#ef4444}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at top right,#0f2942 0%,var(--bg) 52%);color:var(--fg);font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;min-height:100vh}
.skip{position:absolute;left:-9999px;top:0;background:var(--acc);color:#04111d;padding:8px 12px;font-weight:800;z-index:9}.skip:focus{left:12px;top:12px;border-radius:8px}
.wrap{max-width:1120px;margin:0 auto;padding:22px 18px 60px}
header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid var(--line);padding-bottom:14px;margin-bottom:20px}
.brand{font-size:11px;font-weight:800;letter-spacing:.14em;color:var(--acc);text-transform:uppercase}
h1{margin:4px 0 6px;font-size:25px;letter-spacing:-.02em}h2{font-size:17px;color:#38bdf8;margin-top:22px}
.sub{color:var(--mut);margin:0 0 16px;font-size:13.5px;max-width:800px}
.langs{display:flex;gap:6px;align-items:center}.langs a{padding:4px 9px;border-radius:6px;border:1px solid var(--line);color:var(--mut);text-decoration:none;font-size:12px;font-weight:700}.langs a.act,.langs a:hover{border-color:var(--acc);color:#fff;background:#0e2a3c}
.card,.box{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin-bottom:16px}
.box{background:#020617;border-radius:10px;padding:12px;margin-top:10px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:820px){.grid{grid-template-columns:1fr}}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}.tab{padding:10px 15px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:#cbd5e1;font-weight:700;cursor:pointer;font-size:13px}.tab.active{background:linear-gradient(135deg,#0891b2,#0284c7);color:#fff;border-color:#38bdf8}
.panel{display:none;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;box-shadow:0 10px 30px rgba(0,0,0,.35)}.panel.active{display:block}
input,select,textarea{background:#020617;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:9px 12px;font:13px ui-monospace,SFMono-Regular,Consolas,monospace}
textarea{width:100%;min-height:150px;resize:vertical}
button,.btn{padding:9px 14px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-weight:700;font-size:12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
button.pri,.btn.pri{background:var(--acc);color:#04111d;border-color:#22d3ee}button.ok,.btn.ok{background:var(--ok);color:#022c22;border-color:#34d399}button.act{background:#0e2a3c;border-color:var(--acc);color:#fff}
.kpi,.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}.kpis{grid-template-columns:repeat(4,1fr)}@media(max-width:740px){.kpis{grid-template-columns:repeat(2,1fr)}}
.k{background:#020617;border:1px solid var(--line);border-radius:10px;padding:12px;text-align:center}.k b{display:block;font-size:22px;color:#38bdf8}.k span{font-size:11px;color:var(--mut)}
.pill{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700}
.g{background:#10b98122;color:#34d399;border:1px solid #10b98155}.r{background:#ef444422;color:#fca5a5;border:1px solid #ef444455}.w{background:#f59e0b22;color:#fcd34d;border:1px solid #f59e0b55}
.err,.bad{color:#fca5a5}.good,.ok{color:#6ee7b7}.warn{color:#fcd34d}.mut{color:var(--mut);font-size:12px}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:9px 8px;border-bottom:1px solid var(--line);text-align:left}th{color:var(--mut);font-size:11px;text-transform:uppercase;letter-spacing:.05em}
.vs-grid{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:center;margin:16px 0}@media(max-width:700px){.vs-grid{grid-template-columns:1fr}}
.side{background:#020617;border:1px solid var(--line);border-radius:14px;padding:18px;text-align:center}.side.win{border-color:var(--ok);box-shadow:0 0 0 1px #10b98144}
.sc{font-size:48px;font-weight:900;line-height:1.1;margin:8px 0}.vs-badge{background:var(--acc);color:#04111d;font-weight:900;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;margin:0 auto}
pre{background:#020617;border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;max-height:380px;font:12px/1.45 ui-monospace,monospace;color:#7dd3fc}
svg.map{width:100%;height:200px;background:#030917;border:1px solid var(--line);border-radius:8px}
.inv-paper{background:#fff;color:#0f172a;border-radius:10px;padding:24px;margin-top:14px}.inv-paper table{margin-top:12px}.inv-paper th,.inv-paper td{padding:8px;border-bottom:1px solid #cbd5e1;color:#0f172a}
.probar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:18px;padding:14px 16px;background:#0a192f;border:1px solid #1d4ed8;border-radius:12px}
.sm{font-size:11px;padding:4px 9px}a{color:#7dd3fc}ul{margin:6px 0;padding-left:18px;font-size:12.5px}
footer{margin-top:24px;padding-top:14px;border-top:1px solid var(--line);font-size:12px;color:var(--mut);display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px}
@media print{.tabs,.row,.probar,.no-print,header .langs,footer,#p2,#p3,#p4,#p5{display:none!important}body{background:#fff;color:#000}.wrap{padding:0}.panel,.card,.box{border:1px solid #ccc;background:#fff;color:#000;box-shadow:none}}`;

export const CLIENT_UTIL_JS = `function esc(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function dlBlob(c,m,n){const u=URL.createObjectURL(new Blob([c],{type:m}));const a=document.createElement('a');a.href=u;a.download=String(n||'download.txt').replace(/[^A-Za-z0-9._-]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function readIn(el,id){const f=el.files&&el.files[0];if(!f)return;f.text().then(t=>{const x=document.getElementById(id);if(x)x.value=t;});}
function copyTxt(t){if(t&&navigator.clipboard)navigator.clipboard.writeText(t).catch(()=>{});}`;

const STATIC_MEMO = new Map();
const EDGE_MEMO = new Map();

export function renderFooterHtml() {
  return `<footer class="no-print"><div>Ultrathink Labs · <a href="/">Studio</a> · <a href="/ucp-leaderboard">Top 100 UCP Leaderboard</a> · <a href="/compare">Brand Battle</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/llms.txt">/llms.txt</a> · <a href="/agents.md">/agents.md</a> · <a href="/.well-known/ucp">UCP</a> · <a href="/.well-known/agent-card.json">A2A</a> · <a href="/.well-known/mcp.json">MCP</a> · <a href="/openapi.json">OpenAPI</a> · <a href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">Pro API (RapidAPI)</a></div><div>Automated zero-storage diagnostics; not formal legal advice.</div></footer>`;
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
  topBarHtml = '',
  bodyHtml = '',
  showProCta = false,
  showFooter = true,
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
  const proBar = showProCta
    ? `<section class="probar no-print"><div><strong>Need Bulk API Access or 36 Remote MCP Tools?</strong><div class="mut">Zero-storage Cloudflare Edge API (38 endpoints) via RapidAPI Hub &amp; Apify Store.</div></div><div class="row"><a class="btn pri" href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">Get Pro API Key (RapidAPI)</a><a class="btn" href="/openapi.json" target="_blank">OpenAPI 3.1</a></div></section>`
    : '';
  return `<!doctype html><html lang="${escHtml(lang)}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${safeTitle}</title><meta name="description" content="${safeDesc}"/>${robots ? `<meta name="robots" content="${escHtml(robots)}"/>` : ''}<link rel="canonical" href="${safeCan}"/>${hl}<link rel="alternate" type="application/atom+xml" title="EuroCompliance Studio Feed" href="${safeOrigin}/feed.xml"/><meta property="og:type" content="website"/><meta property="og:title" content="${safeTitle}"/><meta property="og:description" content="${safeDesc}"/><meta property="og:url" content="${safeCan}"/><meta property="og:image" content="${safeOg}"/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="${safeTitle}"/><meta name="twitter:description" content="${safeDesc}"/><meta name="twitter:image" content="${safeOg}"/>${ldTags}<style>${SHARED_CSS}</style></head><body><a class="skip" href="#main">Skip to main content</a><div class="wrap">${topBarHtml}<main id="main">${bodyHtml}</main>${proBar}${showFooter ? renderFooterHtml() : ''}</div>${script ? `<script>\n${script}\n</script>` : ''}</body></html>`;
}

/** Zero-copy isolate-memoized response (pre-encoded Uint8Array + pre-built headers + ETag/304). */
export function cachedStatic(request, key, builder, contentType, cacheControl, extraHeaders = {}) {
  let entry = STATIC_MEMO.get(key);
  if (!entry) {
    const body = String(builder() ?? '');
    const bytes = encodeUtf8(body);
    const etag = fnv1aEtag(body);
    const svgCsp = contentType === 'image/svg+xml' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } : {};
    const headers = { 'content-type': `${contentType}; charset=utf-8`, ...BASE_HEADERS, ...svgCsp, 'cache-control': cacheControl, etag, 'x-edge-cache': 'STATIC-MEM', ...extraHeaders };
    entry = memoSet(STATIC_MEMO, key, { bytes, etag, headers }, 360);
  }
  if (request?.headers?.get?.('if-none-match')) {
    const notMod = checkNotModified(request, entry.etag, entry.headers);
    if (notMod) return notMod;
  }
  return new Response(entry.bytes, { status: 200, headers: entry.headers });
}

/** 2-layer zero-copy isolate + Cloudflare Edge Cache wrapper for dynamic SSR/API responses. */
export async function cachedDynamic(request, cacheKey, ttlSec, swrSec, builder, ctx, isPrivate = false) {
  const now = Date.now();
  if (!isPrivate && ttlSec > 0) {
    const m = EDGE_MEMO.get(cacheKey);
    if (m && m.exp > now) {
      if (request?.headers?.get?.('if-none-match')) {
        const notMod = checkNotModified(request, m.etag, m.hitHeaders);
        if (notMod) return notMod;
      }
      return new Response(m.bytes, { status: m.status, headers: m.hitHeaders });
    }
    const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
    if (cache) {
      const hit = await cache.match(new Request(cacheKey));
      if (hit) {
        const hitEtag = hit.headers.get('etag');
        const hdrs = new Headers(hit.headers);
        hdrs.set('x-edge-cache', 'EDGE-HIT');
        if (hitEtag && request?.headers?.get?.('if-none-match')) {
          const notMod = checkNotModified(request, hitEtag, Object.fromEntries(hdrs.entries()));
          if (notMod) return notMod;
        }
        return new Response(hit.body, { status: hit.status, headers: hdrs });
      }
    }
  }
  const result = await builder();
  if (!result || result.noCache) return result.response;
  const bodyStr = String(result.body ?? '');
  const bytes = encodeUtf8(bodyStr);
  const etag = fnv1aEtag(bodyStr);
  const cc = isPrivate ? 'private, no-store' : `public, max-age=${ttlSec}, s-maxage=${ttlSec}, stale-while-revalidate=${swrSec}`;
  const baseHeaders = { ...BASE_HEADERS, ...result.headers, 'cache-control': cc, etag };
  const status = result.status || 200;
  if (!isPrivate && ttlSec > 0) {
    const hitHeaders = { ...baseHeaders, 'x-edge-cache': 'MEM-HIT' };
    memoSet(EDGE_MEMO, cacheKey, { bytes, status, hitHeaders, etag, exp: now + ttlSec * 1000 }, 256);
    const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
    if (cache && ctx?.waitUntil) ctx.waitUntil(cache.put(new Request(cacheKey), new Response(bytes, { status, headers: baseHeaders })));
  }
  return new Response(bytes, { status, headers: { ...baseHeaders, 'x-edge-cache': isPrivate ? 'BYPASS' : 'MISS' } });
}
