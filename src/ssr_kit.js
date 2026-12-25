/** Studio SSR Design System: Blue-Slate Light + Deep-Navy Dark OKLCH Parity, Unified Global CSS/JS, WCAG 2.2 AA Cmd+K, Zero-Copy Cache. */

import { adjustIsolateCacheBytes, BASE_HEADERS, checkNotModified, completePublicHit, DEFAULT_POLAR_CHECKOUT_URL, DEFAULT_PRO_CHECKOUT_URL, encodeUtf8, escHtml, fnv1aEtag, HTML_SEC_HEADERS, ISOLATE_CACHE_MAX_BYTES, isolateCacheBytes, memoSet, regionalCache, safeJsonLd } from './utils.js';

export const POLAR_PRO_CHECKOUT_URL = DEFAULT_POLAR_CHECKOUT_URL;
export const RAPIDAPI_PRICING_URL = DEFAULT_PRO_CHECKOUT_URL;
export const APIFY_URL = 'https://apify.com/ultrathink-labs';

export const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#111317"/><path d="M16 5.5 24.5 9.2v6.4c0 5.3-3.5 9.6-8.5 11-5-1.4-8.5-5.7-8.5-11V9.2L16 5.5z" fill="none" stroke="#f5f4f0" stroke-width="2" stroke-linejoin="round"/><path d="M12.2 16.1 14.8 18.7 20 13.3" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const FAVICON_URI = `data:image/svg+xml,${encodeURIComponent(FAVICON_SVG)}`;

export const IC = {
  logo: '<svg class="brand-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 2.5 20 6v5.8c0 4.9-3.4 9-8 10.2-4.6-1.2-8-5.3-8-10.2V6l8-3.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.8 12.2 11 14.4 15.5 9.8" fill="none" stroke="var(--ok)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  search: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  sun: '<svg class="ic ic-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/></svg>',
  moon: '<svg class="ic ic-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  file: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
  map: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/></svg>',
  shield: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.5 8 11 4.6-1.5 8-6 8-11V5z"/><path d="m9 12 2 2 4-4"/></svg>',
  globe: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/></svg>',
  cpu: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4M18 9h4m-4 6h4"/></svg>',
  upload: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>',
  dl: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  copy: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  trophy: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8m-4-4v4M6 4h12v5a6 6 0 0 1-12 0V4z"/><path d="M6 6H3v2a3 3 0 0 0 3 3m12-5h3v2a3 3 0 0 1-3 3"/></svg>',
  vs: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  key: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-3 3 3 3m-5-1 2 2"/></svg>',
  ext: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>',
};

const CMD_STATIC = [
  ['Invoice preview', 'https://eurocompliancestudio.com/#invoice', 'Studio', 'xrechnung factur-x datev'],
  ['Plot review', 'https://eurocompliancestudio.com/#maps', 'Studio', 'map eudr geojson kml'],
  ['Website checks', 'https://eurocompliancestudio.com/#website', 'Studio', 'bfsg dsgvo audit'],
  ['Storefront audit', 'https://eurocompliancestudio.com/#commerce', 'Studio', 'ucp commerce'],
  ['Recalls and APIs', 'https://eurocompliancestudio.com/#data', 'Studio', 'GTIN recall RappelConso'],
  ['Top-100 Google UCP Leaderboard', '/ucp-leaderboard', 'Data', 'ucp benchmark top 100 brands llms a2a'],
  ['Compare Allbirds and Amazon', '/compare/allbirds-vs-amazon', 'Compare', 'allbirds amazon vs ucp battle'],
  ['Compare Any Two Stores', '/compare', 'Compare', 'vs compare domains ucp'],
  ['Google UCP Validator', '/ucp-validator', 'UCP', 'well-known ucp manifest gemini'],
  ['EUDR CSV / KML Converter', '/eudr-csv-kml-converter', 'EUDR', 'csv kml geojson traces'],
  ['EUDR Sentinel-2 Pre-Screen', '/eudr-deforestation-check', 'EUDR', 'satellite sentinel deforestation dds'],
  ['EU CBAM XML Builder', '/eu-cbam-xml-builder', 'EU', 'cbam carbon border steel aluminum xml'],
  ['EU DPP Passport & GS1 QR', '/eu-dpp-passport-generator', 'EU', 'dpp espr gtin digital product passport'],
  ['XRechnung 3.0.2 Generator (DE)', '/xrechnung-generator', 'Invoice', 'xrechnung ubl kleinunternehmer datev'],
  ['Factur-X Générateur (FR)', '/factur-x-generateur', 'Invoice', 'factur-x cii auto-entrepreneur fr'],
  ['EN 16931 Invoice Generator', '/en16931-invoice-generator', 'Invoice', 'en16931 invoice xml ubl cii'],
  ['ZUGFeRD / Factur-X PDF Extractor', '/zugferd-pdf-extractor', 'Invoice', 'pdf zugferd factur-x viewer print'],
  ['BFSG / EAA Statement Generator', '/bfsg-statement-generator', 'A11y', 'bfsg eaa accessibility barrierefreiheit'],
  ['EU GPSR Safety Block Generator', '/eu-gpsr-safety-generator', 'EU', 'gpsr shopify liquid safety responsible person'],
  ['EU Packaging EPR / LUCID Calc', '/eu-epr-lucid-calculator', 'EU', 'epr lucid verpackg triman citeo'],
  ['GoBD SHA-256 Archive Hasher', '/gobd-archive-hasher', 'Invoice', 'gobd sha-256 archiv verfahrensdokumentation'],
  ['US / UK HTS Import Duty Calc', '/us-import-duty-calculator', 'Trade', 'hts usitc hmrc tariff duty section 301'],
  ['Shopify HTS CSV Sanitizer', '/shopify-hts-csv-sanitizer', 'Trade', 'shopify csv hts zero strip bulk'],
  ['US CPSC CPC Generator', '/cpsc-cpc-generator', 'Trade', 'cpsc cpc children product certificate'],
  ['WooCommerce UCP Pack & Plugin', '/woocommerce-ucp-generator', 'UCP', 'woocommerce wordpress php ucp'],
  ['AI Crawler Attribution Kit', '/ai-crawler-analytics-kit', 'GEO', 'ga4 regex cloudflare worker nginx bots'],
  ['41 Remote MCP Tools', '/mcp-tools-directory', 'API', 'mcp json-rpc claude cursor gemini'],
  ['OpenAPI 3.1 Specification (50 endpoints)', '/openapi.json', 'API', 'openapi swagger rest endpoints'],
  ['EU VIES VAT & KYB Checker', '/eu-vat-vies-checker', 'EU', 'vies vat insee bodacc kyb'],
  ['Global GTIN Recall Checker', '/gpsr-recall-checker', 'EU', 'rappelconso cpsc rasff gtin recall'],
  ['SEC Filing Preview & API Benchmarks', '/benchmarks', 'SEC', 'sec form 4 x402 benchmarks trial csv'],
  ['Apify Actor directory', '/actors', 'Guide', 'apify actors datasets pricing schemas integrations'],
  ['Integrations (Chrome, Shopify, n8n, Apify)', '/integrations', 'Guide', 'chrome shopify n8n apify install support'],
];

const CMD_CORE_IDX = [0, 5, 7, 30, 26, 27, 31, 32];
const CMD_CORE = CMD_CORE_IDX.map((i) => CMD_STATIC[i]);

/** Non-overlapping core shell CSS shared by all pages (zero duplication with FULL_ONLY_CSS). */
const BASE_CSS = `:root{--nav-h:67px;--f-sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Arial,sans-serif;--f-serif:Georgia,serif;--f-mono:ui-monospace,"SF Mono",Consolas,monospace;--bg:#f5f6fa;--surf-1:#fff;--surf-2:#f3f5fa;--glass:rgba(250,251,254,.94);--fg:#111c35;--fg-2:#35445e;--mut:#53617b;--line:#dce1eb;--line-hi:#bac4d5;--field-bd:#78849b;--acc:#214fd7;--acc-fg:#fff;--acc-soft:#edf2ff;--ok:#047857;--ok-bg:rgba(4,120,87,.09);--ok-bd:rgba(4,120,87,.26);--warn:#9a4406;--warn-bg:rgba(154,68,6,.09);--warn-bd:rgba(154,68,6,.28);--bad:#b91c1c;--code-fg:#1e3a5f;--sh-2:0 8px 24px rgba(17,19,23,.12);color-scheme:light}
html[data-theme="dark"]{--bg:#101522;--surf-1:#171f30;--surf-2:#11192a;--glass:rgba(16,21,34,.94);--fg:#f3f2ee;--fg-2:#c7c9ce;--mut:#a8b6cd;--line:#2c3850;--line-hi:#485775;--field-bd:#667899;--acc:#95b6ff;--acc-fg:#08101c;--acc-soft:#202f4c;--ok:#34d399;--ok-bg:rgba(52,211,153,.11);--ok-bd:rgba(52,211,153,.3);--warn:#fbbf24;--warn-bg:rgba(251,191,36,.11);--warn-bd:rgba(251,191,36,.3);--bad:#f87171;--code-fg:#a5c4f8;--sh-2:0 8px 24px rgba(0,0,0,.55);color-scheme:dark}
*,*::before,*::after{box-sizing:border-box}[hidden]{display:none!important}
html{scroll-behavior:smooth;scroll-padding-top:calc(var(--nav-h) + 12px);-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:400 14.5px/1.6 var(--f-sans);min-height:100vh;overflow-x:clip}
.skip{position:fixed;left:-9999px;top:12px;background:var(--fg);color:var(--bg);padding:8px 16px;border-radius:6px;font-weight:700;z-index:100;text-decoration:none}.skip:focus{left:16px}
.ic{width:15px;height:15px;stroke:currentColor;stroke-width:1.75;fill:none;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}.brand-ic{color:var(--acc);width:25px;height:25px;flex-shrink:0}
.topbar{position:sticky;top:0;z-index:20;background:var(--glass);border-bottom:1px solid var(--line);padding:0 max(16px,env(safe-area-inset-left))}
.tb-in{max-width:1180px;margin:0 auto;min-height:66px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0}
.tb-brand{display:inline-flex;align-items:center;gap:9px;text-decoration:none;color:var(--fg);font:700 16px var(--f-sans);letter-spacing:-.5px;white-space:nowrap}.tb-brand em{font:italic 600 1.1em var(--f-serif);color:var(--acc)}
.tb-nav,.tb-util{display:flex;align-items:center;gap:4px}.tb-nav a{padding:6px 8px;border-radius:6px;color:var(--mut);text-decoration:none;font:600 13px var(--f-sans);white-space:nowrap}.tb-nav a:hover{color:var(--fg);background:var(--surf-2)}.tb-nav a[aria-current="page"]{color:var(--acc);background:var(--acc-soft);box-shadow:inset 0 0 0 1px var(--line-hi)}
.cmd-trig,.icon-btn{display:inline-flex;align-items:center;justify-content:center;height:34px;border-radius:6px;border:1px solid var(--field-bd);background:var(--surf-1);color:var(--fg-2);cursor:pointer}.cmd-trig{gap:7px;padding:0 8px 0 10px;font:600 12.5px var(--f-sans);color:var(--mut);white-space:nowrap}.cmd-trig kbd{font:600 11px/1 var(--f-mono);padding:3px 5px;border-radius:4px;background:var(--surf-2);border:1px solid var(--line)}.icon-btn{width:34px;padding:0}.cmd-trig:hover,.icon-btn:hover{border-color:var(--fg);background:var(--surf-2);color:var(--fg)}
html[data-theme="dark"] .ic-moon,html:not([data-theme="dark"]) .ic-sun{display:none}
.wrap{max-width:1180px;margin:0 auto;padding:28px 20px 44px}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.crumb{display:flex;flex-wrap:wrap;gap:8px;font:500 12px var(--f-mono);color:var(--mut);margin-bottom:14px}.crumb a{color:var(--mut);text-decoration:none}
.kicker{display:inline-flex;align-items:center;gap:8px;font:600 11.5px var(--f-mono);letter-spacing:.07em;text-transform:uppercase;color:var(--mut);margin-bottom:10px}.kicker .dot{width:7px;height:7px;border-radius:50%;background:var(--ok)}
h1,h2,h3,dd,pre,.box,.card,footer,.mut,code,.sub{overflow-wrap:anywhere}
h1{margin:0 0 10px;font:800 clamp(1.7rem,3vw,2.4rem)/1.1 var(--f-sans);letter-spacing:-.035em}.sub{color:var(--fg-2);margin:0;font-size:15px;max-width:62ch}
code{font:500 .88em/1.4 var(--f-mono);background:var(--surf-2);border:1px solid var(--line);padding:1px 5px;border-radius:4px;color:var(--code-fg)}
.box{background:var(--surf-2);border:1px solid var(--line);border-radius:8px;padding:16px;margin-top:12px}
button,.btn,input,select,textarea{max-width:100%}
input,select,textarea{background:var(--surf-1);color:var(--fg);border:1px solid var(--field-bd);border-radius:6px;padding:8px 11px;font:13px/1.4 var(--f-mono);min-height:38px}
:where(a,button,input,textarea,summary,select,[tabindex="0"]):focus-visible,.dropzone:focus-within{outline:3px solid var(--acc);outline-offset:3px}
button,.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:8px 14px;min-height:38px;border-radius:6px;border:1px solid var(--field-bd);background:var(--surf-1);color:var(--fg);font:600 13px/1.3 var(--f-sans);cursor:pointer;text-decoration:none}
button:hover,.btn:hover{background:var(--surf-2);border-color:var(--fg)}button.pri,.btn.pri{background:var(--acc);color:var(--acc-fg);border-color:var(--acc)}button.act,.btn.act,button[aria-pressed=true].sm{background:var(--fg);color:var(--bg);border-color:var(--fg)}.sm{min-height:32px;padding:6px 11px;font-size:12px}
.mut{color:var(--mut);font-size:12.5px}pre{background:var(--surf-2);border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;max-height:420px;font:12px/1.5 var(--f-mono);color:var(--code-fg);margin:10px 0 0}
#utToasts{position:fixed;right:16px;bottom:max(16px,env(safe-area-inset-bottom));z-index:60;pointer-events:none;max-width:min(360px,calc(100vw - 32px))}.toast{padding:10px 14px;border-radius:8px;background:var(--fg);color:var(--bg);box-shadow:var(--sh-2);font:600 13px var(--f-sans)}.toast.ok{border-left:3px solid var(--ok)}.toast.bad{border-left:3px solid var(--bad)}
.cmd-bd{position:fixed;inset:0;z-index:150;background:rgba(13,14,17,.58);display:none;align-items:flex-start;justify-content:center;padding:12vh 16px 16px}.cmd-bd.open{display:flex}body:has(.cmd-bd.open){overflow:hidden}
.cmd-dlg{width:100%;max-width:560px;background:var(--surf-1);border:1px solid var(--line-hi);border-radius:12px;box-shadow:var(--sh-2);overflow:hidden}.cmd-hd{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line)}.cmd-hd input{flex:1;border:0;background:transparent;padding:6px 4px;font:500 14.5px var(--f-sans);outline:none!important}
.cmd-list{max-height:340px;overflow:auto;padding:8px}.cmd-it{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-radius:6px;text-decoration:none;color:var(--fg);font:600 13.5px var(--f-sans)}.cmd-it:hover,.cmd-it.sel{background:var(--surf-2);color:var(--acc)}.cmd-tag{font:600 10.5px/1 var(--f-mono);padding:3px 6px;border-radius:4px;background:var(--surf-2);border:1px solid var(--line);color:var(--mut)}
.cmd-ft{display:flex;justify-content:space-between;padding:8px 14px;border-top:1px solid var(--line);font:500 11px var(--f-mono);color:var(--mut);background:var(--surf-2)}
a{color:var(--acc)}summary{cursor:pointer;font-weight:600}summary:hover{color:var(--acc)}
footer{margin-top:28px;padding-top:18px;border-top:1px solid var(--line);font-size:12.5px;color:var(--mut);display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px}footer strong{color:var(--fg)}html[data-theme=dark] footer{color:var(--fg-2)}footer a{color:var(--mut);text-decoration:none}footer a:hover{color:var(--fg)}
@media(pointer:coarse){.cmd-trig,.icon-btn,.tb-nav a,.langs a,.sm,button,.btn,input,select{min-height:44px}.icon-btn{min-width:44px}}
@media(max-width:1070px){:root{--nav-h:118px}.tb-in{flex-wrap:wrap;row-gap:6px;padding:8px 0 6px}.tb-nav{order:3;flex:1 0 100%;overflow-x:auto;scrollbar-width:none;padding:2px 24px 2px 0;border-top:1px solid var(--line);mask-image:linear-gradient(to right,#000 calc(100% - 24px),transparent);-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 24px),transparent)}.tb-nav::-webkit-scrollbar{display:none}.tb-nav a,.cmd-trig,.icon-btn,.langs a{min-height:44px;display:inline-flex;align-items:center}.tb-nav a{padding:8px 11px;flex-shrink:0}.icon-btn{width:44px;height:44px}}
@media(max-width:640px){.wrap{padding:18px 16px 32px}input,select,textarea{font-size:16px}.sm,button,.btn,input,select{min-height:44px}.tb-in{min-height:58px}.tb-brand{font-size:15px}.cmd-trig span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}.cmd-trig kbd,.tb-in .langs{display:none}.cmd-trig,.icon-btn{width:44px;height:44px;min-height:44px;padding:0}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
@media print{.topbar,.row,.probar,.no-print,.crumb,footer,#utToasts,#cmdModal{display:none!important}body{background:#fff;color:#000}.wrap{padding:0;max-width:none}}`;

/** Additional CSS for full Studio / Tool / Benchmark / Legal pages (zero overlap with BASE_CSS). */
const FULL_ONLY_CSS = `:root{--s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:24px;--s6:32px;--s8:48px;--r-lg:12px;--r-md:8px;--r-sm:6px;--r-pill:999px;--z-sticky:20;--z-toast:60;--z-modal:80;--ease:cubic-bezier(.22,1,.36,1);--dur:160ms;--surf-3:#e5eaf4;--bad-bg:rgba(185,28,28,.09);--bad-bd:rgba(185,28,28,.28);--sh-1:0 2px 5px #0b245407,0 16px 42px -26px #0b245430;--ok:oklch(.508 .118 165.6)}html[data-theme="dark"]{--surf-3:#1f2a40;--bad-bg:rgba(248,113,113,.11);--bad-bd:rgba(248,113,113,.32);--sh-1:0 1px 2px rgba(0,0,0,.35);--fg:oklch(.96 .004 85);--ok:oklch(.773 .153 163.2)}:where(.grid,.spec-split,.row,.fgrid,.tb-in,.vs-grid)>*{min-width:0}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}button:disabled{opacity:.55;cursor:not-allowed}
.langs{display:inline-flex;padding:2px;border-radius:6px;background:var(--surf-2);border:1px solid var(--line);gap:1px}.langs a{padding:7px 8px;border-radius:4px;color:var(--mut);text-decoration:none;font:700 11px/1 var(--f-mono);letter-spacing:.03em;transition:all var(--dur) var(--ease)}.langs a.act,.langs a:hover{color:var(--fg);background:var(--surf-1)}.langs a.act{box-shadow:0 1px 2px rgba(0,0,0,.08)}
h2{margin:24px 0 12px;font:700 clamp(1.1rem,1.5vw,1.3rem)/1.25 var(--f-sans);letter-spacing:-.02em;color:var(--fg);text-wrap:balance}h3{margin:0 0 8px;font:700 15px var(--f-sans);letter-spacing:-.01em;color:var(--fg)}h1 code{font-size:.76em;padding:2px 7px;vertical-align:.05em}
.masthead{padding-bottom:24px;border-bottom:2px solid var(--fg);margin-bottom:24px}.metric-strip{display:grid;grid-template-columns:repeat(4,1fr);border-bottom:1px solid var(--line);margin-bottom:24px}.metric-item{padding:16px 16px 16px 0;border-right:1px solid var(--line)}.metric-item:not(:first-child){padding-left:16px}.metric-item:last-child{border-right:0}.metric-item b{display:block;font:800 clamp(1.6rem,2.4vw,2.1rem)/1.05 var(--f-mono);letter-spacing:-.03em;font-variant-numeric:tabular-nums;color:var(--fg)}.metric-item span{display:block;margin-top:6px;font-size:12px;color:var(--mut);font-weight:500}
.spec-hd{padding-bottom:16px;border-bottom:1px solid var(--line);margin-bottom:24px}.spec-hd h1,.masthead h1{font-weight:630;letter-spacing:-.045em}.spec-split{display:grid;grid-template-columns:1fr 1.05fr;gap:24px;align-items:start}.spec-split .card:has(#out){min-height:100%;background:var(--surf-2)}.spec-split pre{background:var(--surf-1);min-height:130px;white-space:pre-wrap;overflow-wrap:anywhere}
.tariff-results{overflow-wrap:anywhere}.tariff-line{border-bottom:1px solid var(--line);padding:12px 0}.tariff-results summary{cursor:pointer;color:var(--acc);padding:8px 0}#dutySummary dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 12px}#dutySummary dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}#dutySummary .duty-value{font:600 clamp(22px,3vw,32px)/1.3 var(--f-mono);letter-spacing:-.04em}
.card{background:var(--surf-1);border:1px solid var(--line);border-radius:12px;padding:24px;margin-bottom:16px;box-shadow:var(--sh-1)}.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px}.fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px}.fld{display:flex;flex-direction:column;gap:5px;min-width:0}.fld label{font-size:12px;font-weight:600;color:var(--fg-2)}
input:hover,select:hover,textarea:hover{border-color:var(--mut)}input[type="number"]{font-variant-numeric:tabular-nums}input[type="checkbox"]{min-height:auto;width:16px;height:16px;accent-color:var(--acc);cursor:pointer}textarea{width:100%;min-height:152px;resize:vertical;line-height:1.5;background:var(--surf-2)}
.dropzone,.drop{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:12px 16px;border:1px dashed var(--field-bd);border-radius:8px;background:var(--surf-2);margin:12px 0;transition:border-color var(--dur) var(--ease),background var(--dur) var(--ease)}.dropzone.drag,.drop.drag{border-color:var(--acc);background:var(--acc-soft)}.dropzone input[type="file"],.drop input[type="file"]{border:0;padding:0;min-height:auto;background:transparent;font-size:12px;max-width:250px}
td .btn,td button{white-space:nowrap}button:not(:disabled):active,.btn:active{transform:scale(.975)}button[aria-busy=true]{cursor:progress}button[aria-busy=true]::after{content:'';width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:working .65s linear infinite}@keyframes working{to{transform:rotate(360deg)}}
button.pri:hover,.btn.pri:hover{background:color-mix(in srgb,var(--acc) 90%,var(--fg));box-shadow:0 4px 10px #173a9d1a}button.ok,.btn.ok{background:var(--ok-bg);color:var(--ok);border-color:var(--ok-bd)}
.kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:12px 0}.k{background:var(--surf-2);border:1px solid var(--line);border-radius:8px;padding:16px;text-align:left}.k b{display:block;font:800 clamp(1.2rem,1.9vw,1.5rem)/1.15 var(--f-mono);letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--fg)}.k span{display:block;margin-top:4px;font-size:11.5px;font-weight:500;color:var(--mut)}
.st{display:inline-flex;align-items:center;gap:6px;font:600 12px/1.2 var(--f-mono);white-space:nowrap}.st::before{content:"";width:7px;height:7px;border-radius:50%;flex-shrink:0}.st.g{color:var(--ok)}.st.g::before{background:var(--ok)}.st.w{color:var(--warn)}.st.w::before{background:var(--warn)}.st.r{color:var(--bad)}.st.r::before{background:var(--bad)}
.pill{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:4px;font:600 11.5px/1.2 var(--f-mono);font-variant-numeric:tabular-nums;white-space:nowrap}.pill.g{background:var(--ok-bg);color:var(--ok);border:1px solid var(--ok-bd)}.pill.r{background:var(--bad-bg);color:var(--bad);border:1px solid var(--bad-bd)}.pill.w{background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn-bd)}
.bar-wrap{display:flex;align-items:center;gap:8px;min-width:98px}.bar-bg{flex:1;height:5px;border-radius:3px;background:var(--line);overflow:hidden}.bar-fg{height:100%;border-radius:3px}.k .err,.err,.bad{color:var(--bad)}.k .good,.good{color:var(--ok)}.k .warn,.warn{color:var(--warn)}
.tbl-wrap{max-width:100%;overflow:auto;border:1px solid var(--line);border-radius:8px;background:var(--surf-1)}table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}thead th{position:sticky;top:0;background:var(--surf-2);z-index:2;color:var(--mut);font:700 11px/1.2 var(--f-mono);text-transform:uppercase;letter-spacing:.06em;padding:11px 12px;border-bottom:1px solid var(--line-hi);text-align:left;white-space:nowrap}td{padding:11px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}tbody tr:last-child td{border-bottom:0}tbody tr:hover{background:var(--surf-2)}
.vs-grid{display:grid;grid-template-columns:1fr auto 1fr;border:1px solid var(--line-hi);border-radius:12px;background:var(--surf-1);overflow:hidden;margin:24px 0;box-shadow:var(--sh-1)}.side{padding:32px 24px;text-align:center}.side.win{background:linear-gradient(180deg,var(--ok-bg),transparent 70%)}.vs-sep{display:flex;align-items:center;justify-content:center;padding:0 16px;border-inline:1px solid var(--line);background:var(--surf-2);font:800 13px/1 var(--f-mono);letter-spacing:.08em;color:var(--mut)}.sc{font:800 clamp(2.8rem,5vw,4rem)/1 var(--f-mono);letter-spacing:-.04em;font-variant-numeric:tabular-nums;margin:12px 0}
.inv-paper{background:#fff;color:#0f172a;border-radius:8px;padding:24px;margin-top:16px;border:1px solid #cbd5e1;box-shadow:var(--sh-1)}.inv-paper table{margin-top:12px}.inv-paper th,.inv-paper td{padding:9px;border-bottom:1px solid #cbd5e1;color:#0f172a;background:transparent}
.probar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;margin-top:32px;padding:24px;background:var(--surf-2);border:1px solid var(--line-hi);border-radius:12px}.prose{max-width:66ch}
.skel{height:14px;border-radius:4px;background:linear-gradient(90deg,var(--surf-2) 25%,var(--surf-3) 50%,var(--surf-2) 75%);background-size:200% 100%;animation:utSkel 1.2s ease-in-out infinite;margin:8px 0}.skel.lg{height:44px;border-radius:8px}@keyframes utSkel{0%{background-position:200% 0}100%{background-position:-200% 0}}@keyframes utIn{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}.toast{animation:utIn var(--dur) var(--ease)}ul{margin:8px 0;padding-left:20px;font-size:13.5px}li{margin-bottom:4px}
@media(max-width:920px){.grid,.spec-split{grid-template-columns:1fr}.metric-strip{grid-template-columns:repeat(2,1fr)}.metric-item:nth-child(2){border-right:0}.metric-item:nth-child(3){padding-left:0;border-top:1px solid var(--line)}.metric-item:nth-child(4){border-top:1px solid var(--line)}}
@media(max-width:640px){.card{padding:16px}.kpi{grid-template-columns:repeat(2,1fr)}.vs-grid{grid-template-columns:1fr}.vs-sep{border-inline:0;border-block:1px solid var(--line);padding:8px}h1 code{font-size:.7em}}
@media(prefers-reduced-motion:no-preference){.dropzone.drag{cursor:copy}.spec-split .card:has(pre[aria-busy=true]){border-color:var(--acc)}@view-transition{navigation:auto}.topbar{view-transition-name:studio-header}::view-transition-old(root){animation:paper-out .18s ease both}::view-transition-new(root){animation:paper-in .3s var(--ease) both}@keyframes paper-out{to{opacity:0;transform:translateX(-7px)}}@keyframes paper-in{from{opacity:.3;transform:translateX(13px)}}}`;

export const SHARED_CSS = BASE_CSS + FULL_ONLY_CSS;

const CORE_HELPERS_JS = `function esc(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function utToast(m,k=''){const h=document.getElementById('utToasts');if(!h)return;const d=document.createElement('div');d.className='toast '+k;d.textContent=m;h.replaceChildren(d);setTimeout(()=>{d.style.opacity='0';setTimeout(()=>d.remove(),200);},3000);}
function copyTxt(t,l='Copied'){if(!t)return;if(!navigator.clipboard)return utToast('Clipboard unavailable','bad');navigator.clipboard.writeText(t).then(()=>utToast(l,'ok')).catch(()=>utToast('Copy failed','bad'));}`;

const EXTRA_HELPERS_JS = `function utSkel(n=3){return '<div class="skel lg"></div>'+Array.from({length:n},()=>'<div class="skel"></div>').join('');}
function dlBlob(c,m,n){const safe=String(n||'download.txt').replace(/[^A-Za-z0-9._-]/g,'_');const u=URL.createObjectURL(new Blob([c],{type:m}));const a=document.createElement('a');a.href=u;a.download=safe;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);utToast('Downloaded '+safe,'ok');}
function readIn(el,id){const f=el.files&&el.files[0];if(!f)return;f.text().then(t=>{const x=document.getElementById(id);if(x){x.value=t;x.dispatchEvent(new Event('input',{bubbles:true}));}utToast('Loaded '+f.name,'ok');});}
function wireDrop(zId,iId,tId){const z=document.getElementById(zId),inp=document.getElementById(iId);if(!z||!inp)return;['dragenter','dragover'].forEach(e=>z.addEventListener(e,ev=>{ev.preventDefault();z.classList.add('drag');}));['dragleave','drop'].forEach(e=>z.addEventListener(e,ev=>{ev.preventDefault();z.classList.remove('drag');}));z.addEventListener('drop',ev=>{const f=ev.dataTransfer?.files?.[0];if(!f)return;f.text().then(t=>{const x=document.getElementById(tId);if(x){x.value=t;x.dispatchEvent(new Event('input',{bubbles:true}));}utToast('Loaded '+f.name,'ok');});});}`;

function makeCmdJs(items) {
  return `(function(){const $=id=>document.getElementById(id),tb=$('themeBtn');if(tb){tb.setAttribute('aria-pressed',String(document.documentElement.dataset.theme==='dark'));tb.onclick=()=>{const c=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=c;tb.setAttribute('aria-pressed',String(c==='dark'));try{localStorage.setItem('ec-theme',c);localStorage.setItem('ut_theme',c);}catch{}};}
const IT=${safeJsonLd(items)},bd=$('cmdModal'),inp=$('cmdIn'),ls=$('cmdList'),tr=$('cmdBtn');if(!bd||!inp||!ls)return;let sel=0,cur=[],pf=null;
function ren(q){const t=(q||'').trim().toLowerCase();cur=IT.filter(x=>!t||(x[0]+' '+x[1]+' '+x[2]+' '+(x[3]||'')).toLowerCase().includes(t)).slice(0,12);sel=0;ls.innerHTML=cur.length?cur.map((x,i)=>'<a id="match-'+i+'" tabindex="-1" role="option" aria-selected="'+(i===0)+'" class="cmd-it'+(i===0?' sel':'')+'" href="'+esc(x[1])+'"><span>'+esc(x[0])+'</span><span class="cmd-tag">'+esc(x[2])+'</span></a>').join(''):'<div class="mut" style="padding:14px;text-align:center">No matches</div>';if(cur.length)inp.setAttribute('aria-activedescendant','match-0');else inp.removeAttribute('aria-activedescendant');}
function op(){pf=document.activeElement;bd.classList.add('open');tr?.setAttribute('aria-expanded','true');inp.value='';ren('');inp.focus();}
function cl(){bd.classList.remove('open');tr?.setAttribute('aria-expanded','false');pf?.focus?.();}
ls.onclick=e=>{if(e.target.closest('a'))cl();};if(!navigator.platform?.includes('Mac'))tr?.querySelector('kbd')?.replaceChildren('Ctrl K');
if(tr)tr.onclick=op;bd.onclick=e=>{if(e.target===bd)cl();};inp.oninput=()=>ren(inp.value);
inp.onkeydown=e=>{const el=ls.querySelectorAll('.cmd-it');if(e.key==='Tab'){e.preventDefault();inp.focus();}else if(e.key==='Escape'){e.preventDefault();cl();}else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&el.length){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+el.length)%el.length;el.forEach((n,i)=>{n.classList.toggle('sel',i===sel);n.setAttribute('aria-selected',i===sel);});inp.setAttribute('aria-activedescendant','match-'+sel);el[sel].scrollIntoView({block:'nearest'});}else if(e.key==='Enter'&&el[sel]){e.preventDefault();cl();location.href=el[sel].getAttribute('href');}};
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();bd.classList.contains('open')?cl():op();}else if(e.key==='Escape'&&bd.classList.contains('open'))cl();});})();`;
}

export const LITE_UTIL_JS = `${CORE_HELPERS_JS}\n${makeCmdJs(CMD_CORE)}`;
export const CLIENT_UTIL_JS = `${CORE_HELPERS_JS}\n${EXTRA_HELPERS_JS}\n${makeCmdJs(CMD_STATIC)}`;

export const THEME_INIT_JS = '(function(){try{var t=localStorage.getItem("ec-theme")||localStorage.getItem("ut_theme");if(!t&&matchMedia("(prefers-color-scheme:dark)").matches)t="dark";if(t==="dark")document.documentElement.dataset.theme="dark";}catch{}})();';

const STATIC_MEMO = new Map();
const DYNAMIC_OG_MEMO = new Map();
const EDGE_MEMO = new Map();
const EDGE_MEMO_MAX_ENTRIES = 256;
const EDGE_MEMO_MAX_SINGLE = 2 * 1024 * 1024;

function edgeMemoDelete(key) {
  const prev = EDGE_MEMO.get(key);
  if (!prev) return;
  EDGE_MEMO.delete(key);
  adjustIsolateCacheBytes(-(prev.sizeBytes || 0));
}

function edgeMemoSet(key, entry) {
  const sizeBytes = (entry?.bytes?.byteLength || 0) + 512;
  if (sizeBytes > EDGE_MEMO_MAX_SINGLE) return entry;
  if (EDGE_MEMO.has(key)) edgeMemoDelete(key);
  while (EDGE_MEMO.size >= EDGE_MEMO_MAX_ENTRIES || (EDGE_MEMO.size > 0 && isolateCacheBytes() + sizeBytes > ISOLATE_CACHE_MAX_BYTES)) {
    const oldest = EDGE_MEMO.keys().next().value;
    if (oldest === undefined) break;
    edgeMemoDelete(oldest);
  }
  if (isolateCacheBytes() + sizeBytes <= ISOLATE_CACHE_MAX_BYTES) {
    EDGE_MEMO.set(key, { ...entry, sizeBytes });
    adjustIsolateCacheBytes(sizeBytes);
  }
  return entry;
}

export const hasStaticMemoKey = (key) => STATIC_MEMO.has(key);

export function renderFooterHtml() {
  return `<footer class="no-print"><div><strong>Ultrathink Labs</strong> · <a href="https://eurocompliancestudio.com/">Studio</a> · <a href="/ucp-leaderboard">Top-100 UCP</a> · <a href="/compare">Compare</a> · <a href="/benchmarks">Benchmarks</a> · <a href="/integrations">Integrations</a> · <a href="/actors">Apify Actors</a> · <a href="/contact">Contact</a> · <a href="/impressum">Impressum</a> · <a href="/accessibility">Accessibility</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/llms.txt">/llms.txt</a> · <a href="/.well-known/ucp">UCP</a> · <a href="/.well-known/agent-card.json">A2A</a> · <a href="/openapi.json">OpenAPI</a> · <a href="${POLAR_PRO_CHECKOUT_URL}" target="_blank" rel="noopener">Direct Pro ($9/mo)</a> · <a href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">RapidAPI</a></div><div>Automated checks for review · No legal advice</div></footer>`;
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
  const proBar = showProCta
    ? `<section class="probar no-print"><div><strong>Need Direct Pro or bulk API access?</strong><div class="mut">Direct Pro ($9/mo via Polar) unlocks all 50 REST endpoints, <a href="/mcp-tools-directory">41 MCP tools</a> &amp; 1–25 batch XML/GeoJSON. Keyless x402/MPP USDC &amp; <a href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">RapidAPI</a> also available.</div></div><div class="row"><a class="btn pri" href="${POLAR_PRO_CHECKOUT_URL}" target="_blank" rel="noopener">${IC.key}Direct Pro · $9/mo</a><a class="btn" href="/openapi.json" target="_blank">${IC.ext}OpenAPI 3.1</a></div></section>`
    : '';
  const cmdCount = liteShell ? CMD_CORE.length : CMD_STATIC.length;
  const cmdModal = `<div id="cmdModal" class="cmd-bd no-print" role="dialog" aria-modal="true" aria-label="Quick tool switcher"><div class="cmd-dlg"><div class="cmd-hd">${IC.search}<input id="cmdIn" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="cmdList" type="search" placeholder="Find a tool, report or API…" autocomplete="off" aria-label="Filter tools"/><kbd style="font:600 11px var(--f-mono);padding:3px 6px;border-radius:4px;border:1px solid var(--line);color:var(--mut)">ESC</kbd></div><div id="cmdList" class="cmd-list" role="listbox" aria-label="Results"></div><div class="cmd-ft"><span>↑↓ navigate · ↵ open</span><span>${cmdCount} shortcuts</span></div></div></div><div id="utToasts" role="status" aria-live="polite" aria-atomic="true"></div>`;
  const finalScript = script || (liteShell ? LITE_UTIL_JS : CLIENT_UTIL_JS);
  const baseCss = liteShell ? BASE_CSS : SHARED_CSS;
  const favHref = liteShell ? '/favicon.svg' : FAVICON_URI;
  const twTags = liteShell ? '<meta name="twitter:card" content="summary_large_image"/>' : `<meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="${safeTitle}"/><meta name="twitter:description" content="${safeDesc}"/><meta name="twitter:image" content="${safeOg}"/>`;
  return `<!doctype html><html lang="${escHtml(lang)}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/><meta name="theme-color" content="#f5f6fa" media="(prefers-color-scheme: light)"/><meta name="theme-color" content="#101522" media="(prefers-color-scheme: dark)"/><title>${safeTitle}</title><meta name="description" content="${safeDesc}"/>${robots ? `<meta name="robots" content="${escHtml(robots)}"/>` : ''}<link rel="canonical" href="${safeCan}"/>${hl}<link rel="icon" type="image/svg+xml" href="${favHref}"/><link rel="alternate" type="application/atom+xml" title="EuroCompliance Studio Feed" href="${safeOrigin}/feed.xml"/><meta property="og:type" content="website"/><meta property="og:title" content="${safeTitle}"/><meta property="og:description" content="${safeDesc}"/><meta property="og:url" content="${safeCan}"/><meta property="og:image" content="${safeOg}"/>${twTags}${ldTags}<script>${THEME_INIT_JS}</script><style>${baseCss}${extraCss}</style></head><body><a class="skip" href="#main">Skip to main content</a>${renderGlobalTopbar(activeNav, lang, showLangs)}<div class="wrap">${topBarHtml}<main id="main">${bodyHtml}</main>${proBar}${showFooter ? renderFooterHtml() : ''}</div>${cmdModal}<script>\n${finalScript}\n</script></body></html>`;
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
  if (request?.headers?.get?.('if-none-match')) {
    const notMod = checkNotModified(request, entry.etag, entry.headers);
    if (notMod) return notMod;
  } else if (entry.headers['last-modified'] &&
      request?.headers?.get('if-modified-since') === entry.headers['last-modified'] &&
      (request.method === 'GET' || request.method === 'HEAD')) {
    return new Response(null, { status: 304, headers: entry.headers });
  }
  return new Response(request?.method === 'HEAD' ? null : entry.bytes, { status: 200, headers: entry.headers });
}

/** Zero-copy isolate-memoized response (pre-encoded Uint8Array + pre-built headers + ETag/304). */
export function cachedStatic(request, key, builder, contentType, cacheControl, extraHeaders = {}) {
  return serveMemoStatic(STATIC_MEMO, 360, request, key, builder, contentType, cacheControl, extraHeaders);
}

/** Bounded dynamic OG SVG cache isolated from STATIC_MEMO to prevent eviction DoS. */
export function cachedOgStatic(request, key, builder, contentType, cacheControl, extraHeaders = {}) {
  return serveMemoStatic(DYNAMIC_OG_MEMO, 64, request, key, builder, contentType, cacheControl, extraHeaders);
}

/** 2-layer zero-copy isolate + Cloudflare Edge Cache wrapper for dynamic SSR/API responses. */
export async function cachedDynamic(request, cacheKey, ttlSec, swrSec, builder, ctx, isPrivate = false, publicApi = false) {
  const now = Date.now();
  if (!isPrivate && ttlSec > 0) {
    const m = EDGE_MEMO.get(cacheKey);
    if (m && m.exp > now) {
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
