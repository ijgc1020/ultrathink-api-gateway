/** Studio SSR Design System: Blue-Slate Light + Deep-Navy Dark OKLCH Parity, Deduplicated Global CSS, Cmd+K Palette, Toasts, Zero-Copy Cache. */

import { BASE_HEADERS, checkNotModified, completePublicHit, regionalCache, DEFAULT_PRO_CHECKOUT_URL, encodeUtf8, escHtml, fnv1aEtag, HTML_SEC_HEADERS, memoSet, safeJsonLd } from './utils.js';

export const RAPIDAPI_URL = 'https://rapidapi.com/IanG-0DoZ8MW2-/api/ultrathink-edge-data-seo-geo-api';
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

const CMD_CORE = [
  ['Studio', '/', 'Home'],
  ['Top-100 UCP Leaderboard', '/ucp-leaderboard', 'Data'],
  ['Compare Two Stores', '/compare', 'Compare'],
  ['SEC Preview & Benchmarks', '/benchmarks', 'SEC'],
  ['41 MCP Tools', '/mcp-tools-directory', 'API'],
  ['OpenAPI 3.1 Spec', '/openapi.json', 'API'],
  ['Apify Actors', '/actors', 'Guide'],
  ['Integrations', '/integrations', 'Guide'],
];

/** Minimal global shell CSS (tokens, dark theme, topbar, mobile nav, buttons, pills, cmdModal, toasts, footer, print). */
export const CORE_CSS = `:root{--nav-h:67px;--f-sans:system-ui,-apple-system,Segoe UI,Inter,Arial,sans-serif;--f-serif:Georgia,serif;--f-mono:ui-monospace,SFMono-Regular,Consolas,monospace;--bg:#f5f6fa;--surf-1:#fff;--surf-2:#f3f5fa;--glass:#fafbfeef;--fg:#111c35;--fg-2:#35445e;--mut:#53617b;--line:#dce1eb;--line-hi:#bac4d5;--field-bd:#78849b;--acc:#214fd7;--acc-fg:#fff;--acc-soft:#edf2ff;--ok:#047857;--ok-bg:#04785717;--ok-bd:#04785742;--warn:#9a4406;--warn-bg:#9a440617;--warn-bd:#9a440647;--bad:#b91c1c;--code-fg:#1e3a5f;color-scheme:light}
html[data-theme=dark]{--bg:#101522;--surf-1:#171f30;--surf-2:#11192a;--glass:#101522ef;--fg:#f3f2ee;--fg-2:#c7c9ce;--mut:#a8b6cd;--line:#2c3850;--line-hi:#485775;--field-bd:#667899;--acc:#95b6ff;--acc-fg:#08101c;--acc-soft:#202f4c;--ok:#34d399;--ok-bg:#34d3991c;--ok-bd:#34d3994d;--warn:#fbbf24;--warn-bg:#fbbf241c;--warn-bd:#fbbf244d;--bad:#f87171;--code-fg:#a5c4f8;color-scheme:dark}
*,*::before,*::after{box-sizing:border-box}[hidden]{display:none!important}html{scroll-behavior:smooth;scroll-padding-top:calc(var(--nav-h) + 12px)}
body{margin:0;background:var(--bg);color:var(--fg);font:14.5px/1.6 var(--f-sans);min-height:100vh;overflow-x:clip}
.skip{position:fixed;left:-9999px;top:12px;background:var(--fg);color:var(--bg);padding:8px 16px;border-radius:6px;font-weight:700;z-index:100;text-decoration:none}.skip:focus{left:16px}
.ic{width:15px;height:15px;stroke:currentColor;stroke-width:1.75;fill:none;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}.brand-ic{color:var(--acc);width:25px;height:25px;flex-shrink:0}
.topbar{position:sticky;top:0;z-index:20;background:var(--glass);backdrop-filter:blur(14px);border-bottom:1px solid var(--line);padding:0 16px}
.tb-in{max-width:1180px;margin:0 auto;min-height:66px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0}
.tb-brand{display:inline-flex;align-items:center;gap:9px;text-decoration:none;color:var(--fg);font:700 16px var(--f-sans);letter-spacing:-.55px;white-space:nowrap;flex-shrink:0}.tb-brand em{font-family:var(--f-serif);font-style:italic;color:var(--acc)}
.tb-nav{display:flex;align-items:center;gap:2px;flex-shrink:0}.tb-nav a{padding:6px 8px;border-radius:6px;color:var(--mut);text-decoration:none;font:600 13px var(--f-sans);white-space:nowrap}.tb-nav a:hover{color:var(--fg);background:var(--surf-2)}.tb-nav a[aria-current=page]{color:var(--acc);background:var(--acc-soft);box-shadow:inset 0 0 0 1px var(--line-hi)}
.tb-util{display:flex;align-items:center;gap:8px;flex-shrink:0}
.cmd-trig,.icon-btn{display:inline-flex;align-items:center;justify-content:center;height:34px;border-radius:6px;border:1px solid var(--field-bd);background:var(--surf-1);color:var(--fg-2);cursor:pointer;flex-shrink:0}.cmd-trig{gap:7px;padding:0 8px 0 10px;font:600 12.5px var(--f-sans);color:var(--mut);white-space:nowrap}.cmd-trig kbd{font:600 11px/1 var(--f-mono);padding:3px 5px;border-radius:4px;background:var(--surf-2);border:1px solid var(--line);color:var(--fg-2);white-space:nowrap}.icon-btn{width:34px;padding:0}.cmd-trig:hover,.icon-btn:hover{border-color:var(--fg);color:var(--fg);background:var(--surf-2)}
html[data-theme=dark] .ic-moon,html:not([data-theme=dark]) .ic-sun{display:none}
.wrap{max-width:1180px;margin:0 auto;padding:32px 20px 48px}
.crumb,.kicker{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font:600 12px/1.4 var(--f-mono);color:var(--mut);margin-bottom:12px}.crumb a{color:var(--mut);text-decoration:none}.kicker{text-transform:uppercase;letter-spacing:.08em}.kicker .dot{width:7px;height:7px;border-radius:50%;background:var(--ok)}
h1{margin:0 0 10px;font:800 clamp(1.75rem,3vw,2.45rem)/1.1 var(--f-sans);letter-spacing:-.035em}.sub{color:var(--fg-2);margin:0;font-size:15px;max-width:64ch}
code{font:500 .87em/1.4 var(--f-mono);background:var(--surf-2);border:1px solid var(--line);padding:1px 5px;border-radius:4px;color:var(--code-fg);overflow-wrap:anywhere}
.box{background:var(--surf-2);border:1px solid var(--line);border-radius:8px;padding:16px;margin-top:16px}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
input,button,.btn{max-width:100%}input{background:var(--surf-1);color:var(--fg);border:1px solid var(--field-bd);border-radius:6px;padding:8px 11px;font:13px var(--f-mono);min-height:38px}
:where(a,button,input,summary):focus-visible{outline:3px solid var(--acc);outline-offset:3px}
button,.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 13px;min-height:38px;border-radius:6px;border:1px solid var(--field-bd);background:var(--surf-1);color:var(--fg);font:600 13px var(--f-sans);cursor:pointer;text-decoration:none}
button:hover,.btn:hover{background:var(--surf-2);border-color:var(--fg)}button.pri,.btn.pri{background:var(--acc);color:var(--acc-fg);border-color:var(--acc)}button[aria-pressed=true].sm{background:var(--fg);color:var(--bg);border-color:var(--fg)}.sm{min-height:32px;padding:6px 11px;font-size:12px}
.mut{color:var(--mut);font-size:12.5px}pre{background:var(--surf-2);border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;font:12px/1.5 var(--f-mono);color:var(--code-fg);margin:8px 0 0}
#utToasts{position:fixed;right:16px;bottom:16px;z-index:60;pointer-events:none;max-width:min(360px,calc(100vw - 32px))}.toast{padding:10px 14px;border-radius:8px;background:var(--fg);color:var(--bg);font:600 13px var(--f-sans)}.toast.ok{border-left:3px solid var(--ok)}.toast.bad{border-left:3px solid var(--bad)}
.cmd-bd{position:fixed;inset:0;z-index:80;background:#0d0e1194;backdrop-filter:blur(5px);display:none;align-items:flex-start;justify-content:center;padding:12vh 16px 16px}.cmd-bd.open{display:flex;z-index:150}
.cmd-dlg{width:100%;max-width:540px;background:var(--surf-1);border:1px solid var(--line-hi);border-radius:12px;overflow:hidden}.cmd-hd{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--line)}.cmd-hd input{flex:1;border:0;background:transparent;padding:6px 4px;min-height:36px;font:500 14.5px var(--f-sans);outline:none!important}
.cmd-list{max-height:320px;overflow:auto;padding:8px}.cmd-it{display:flex;justify-content:space-between;padding:10px 12px;border-radius:6px;text-decoration:none;color:var(--fg);font:600 13.5px var(--f-sans)}.cmd-it:hover,.cmd-it.sel{background:var(--surf-2);color:var(--acc)}.cmd-tag{font:600 10.5px var(--f-mono);padding:3px 6px;border-radius:4px;background:var(--surf-2);border:1px solid var(--line);color:var(--mut)}
.cmd-ft{display:flex;justify-content:space-between;padding:8px 14px;border-top:1px solid var(--line);font:500 11px var(--f-mono);color:var(--mut);background:var(--surf-2)}
a{color:var(--acc)}summary{cursor:pointer;font-weight:600}summary:hover{color:var(--acc)}
footer{margin-top:32px;padding-top:20px;border-top:1px solid var(--line);font-size:12.5px;color:var(--mut);display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px}footer strong{color:var(--fg)}html[data-theme=dark] footer{color:var(--fg-2)}footer a{color:var(--mut);text-decoration:none}footer a:hover{color:var(--fg)}
@media(max-width:1070px){:root{--nav-h:118px}.tb-in{flex-wrap:wrap;row-gap:6px;padding:8px 0 6px}.tb-brand{order:1}.tb-util{order:2}.tb-nav{order:3;flex:1 0 100%;max-width:100%;overflow-x:auto;scrollbar-width:none;gap:4px;padding:2px 24px 2px 0;border-top:1px solid var(--line);mask-image:linear-gradient(to right,#000 calc(100% - 24px),transparent);-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 24px),transparent)}.tb-nav::-webkit-scrollbar{display:none}.tb-nav a{min-height:44px;display:inline-flex;align-items:center;padding:8px 11px;flex-shrink:0}}
@media(max-width:800px){.wrap{padding:22px 16px 36px}}
@media(max-width:640px){input{font-size:16px}.sm,button,.btn,input{min-height:44px}.tb-in{min-height:58px}.tb-brand{font-size:15px}.cmd-trig span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}.cmd-trig kbd{display:none}.cmd-trig,.icon-btn{width:44px;height:44px;padding:0}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
@media print{.topbar,.row,.no-print,.crumb,footer,#utToasts,#cmdModal{display:none!important}body{background:#fff;color:#000}.wrap{padding:0;max-width:none}}`;

/** Deduplicated global stylesheet shared by all SSR pages (Studio-only rules live in studio_style.js). */
export const SHARED_CSS = `:root{--nav-h:67px;--s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:24px;--s6:32px;--s8:48px;--r-lg:12px;--r-md:8px;--r-sm:6px;--r-pill:999px;--z-sticky:20;--z-toast:60;--z-modal:80;--ease:cubic-bezier(.22,1,.36,1);--dur:160ms;--f-sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Helvetica,Arial,sans-serif;--f-serif:Georgia,"Times New Roman",serif;--f-mono:ui-monospace,"SF Mono","Cascadia Mono",Consolas,monospace;--bg:#f5f6fa;--surf-1:#ffffff;--surf-2:#f3f5fa;--surf-3:#e5eaf4;--glass:rgba(250,251,254,.94);--fg:#111c35;--fg-2:#35445e;--mut:#53617b;--line:#dce1eb;--line-hi:#bac4d5;--field-bd:#78849b;--acc:#214fd7;--acc-fg:#ffffff;--acc-soft:#edf2ff;--ok:#047857;--ok:oklch(0.508 0.118 165.6);--ok-bg:rgba(4,120,87,.09);--ok-bd:rgba(4,120,87,.26);--warn:#9a4406;--warn-bg:rgba(154,68,6,.09);--warn-bd:rgba(154,68,6,.28);--bad:#b91c1c;--bad-bg:rgba(185,28,28,.09);--bad-bd:rgba(185,28,28,.28);--code-fg:#1e3a5f;--sh-1:0 2px 5px #0b245407,0 16px 42px -26px #0b245430;--sh-2:0 8px 24px rgba(17,19,23,.10),0 24px 56px -18px rgba(17,19,23,.18);color-scheme:light}
html[data-theme="dark"]{--bg:#101522;--surf-1:#171f30;--surf-2:#11192a;--surf-3:#1f2a40;--glass:rgba(16,21,34,.94);--fg:#f3f2ee;--fg:oklch(0.96 0.004 85);--fg-2:#c7c9ce;--mut:#a8b6cd;--line:#2c3850;--line-hi:#485775;--field-bd:#667899;--acc:#95b6ff;--acc-fg:#08101c;--acc-soft:#202f4c;--ok:#34d399;--ok:oklch(0.773 0.153 163.2);--ok-bg:rgba(52,211,153,.11);--ok-bd:rgba(52,211,153,.30);--warn:#fbbf24;--warn-bg:rgba(251,191,36,.11);--warn-bd:rgba(251,191,36,.30);--bad:#f87171;--bad-bg:rgba(248,113,113,.11);--bad-bd:rgba(248,113,113,.32);--code-fg:#a5c4f8;--sh-1:0 1px 2px rgba(0,0,0,.35),0 10px 26px -14px rgba(0,0,0,.55);--sh-2:0 8px 24px rgba(0,0,0,.5),0 28px 64px -18px rgba(0,0,0,.8);color-scheme:dark}
*,*::before,*::after{box-sizing:border-box}[hidden]{display:none!important}
html{scroll-behavior:smooth;scroll-padding-top:calc(var(--nav-h) + 12px);-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:400 14.5px/1.6 var(--f-sans);font-optical-sizing:auto;text-rendering:optimizeLegibility;-webkit-font-smoothing:antialiased;min-height:100vh;overflow-x:clip}
.skip{position:fixed;left:-9999px;top:var(--s3);background:var(--fg);color:var(--bg);padding:var(--s2) var(--s4);border-radius:var(--r-sm);font-weight:700;z-index:100;text-decoration:none}.skip:focus{left:var(--s4)}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.ic{width:15px;height:15px;stroke:currentColor;stroke-width:1.75;fill:none;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
.brand-ic{color:var(--acc);width:25px;height:25px;flex-shrink:0}
.topbar{position:sticky;top:0;z-index:var(--z-sticky);background:var(--glass);backdrop-filter:blur(14px) saturate(150%);-webkit-backdrop-filter:blur(14px) saturate(150%);border-bottom:1px solid var(--line);padding:0 max(var(--s4),env(safe-area-inset-left))}
.tb-in{max-width:1180px;margin:0 auto;min-height:66px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:var(--s2) 0}
.tb-brand{display:inline-flex;align-items:center;gap:9px;text-decoration:none;color:var(--fg);font-weight:700;font-size:16px;letter-spacing:-.55px;white-space:nowrap;flex-shrink:0}
.tb-brand em{font-family:var(--f-serif);font-style:italic;font-weight:600;color:var(--acc);font-size:1.1em}
.tb-nav{display:flex;align-items:center;gap:2px;flex-shrink:0}
.tb-nav a{padding:6px 8px;border-radius:var(--r-sm);color:var(--mut);text-decoration:none;font-size:13px;font-weight:600;transition:color var(--dur) var(--ease),background var(--dur) var(--ease);white-space:nowrap}
.tb-nav a:hover{color:var(--fg);background:var(--surf-2)}
.tb-nav a[aria-current="page"]{color:var(--acc);background:var(--acc-soft);border-color:transparent;box-shadow:inset 0 0 0 1px var(--line-hi)}
.tb-util{display:flex;align-items:center;gap:8px;flex-shrink:0}
.cmd-trig{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 8px 0 10px;border-radius:var(--r-sm);border:1px solid var(--field-bd);background:var(--surf-1);color:var(--mut);font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:border-color var(--dur) var(--ease),color var(--dur) var(--ease)}
.cmd-trig:hover{border-color:var(--fg);color:var(--fg)}
.cmd-trig kbd{font:600 11px/1 var(--f-mono);padding:3px 5px;border-radius:4px;background:var(--surf-2);border:1px solid var(--line);color:var(--fg-2);white-space:nowrap}
.icon-btn{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border-radius:var(--r-sm);border:1px solid var(--field-bd);background:var(--surf-1);color:var(--fg-2);cursor:pointer;transition:border-color var(--dur) var(--ease),background var(--dur) var(--ease)}
.icon-btn:hover{border-color:var(--fg);background:var(--surf-2);color:var(--fg)}
html[data-theme="dark"] .ic-moon,html:not([data-theme="dark"]) .ic-sun{display:none}
.langs{display:inline-flex;padding:2px;border-radius:var(--r-sm);background:var(--surf-2);border:1px solid var(--line);gap:1px}
.langs a{padding:7px 8px;border-radius:4px;color:var(--mut);text-decoration:none;font:700 11px/1 var(--f-mono);letter-spacing:.03em;transition:all var(--dur) var(--ease)}
.langs a.act,.langs a:hover{color:var(--fg);background:var(--surf-1)}
.langs a.act{box-shadow:0 1px 2px rgba(0,0,0,.08)}
.wrap{position:relative;z-index:1;max-width:1180px;margin:0 auto;padding:36px 20px 52px}
:where(.grid,.spec-split,.row,.fgrid,.tb-in,.vs-grid)>*{min-width:0}
.crumb{display:flex;flex-wrap:wrap;align-items:center;gap:var(--s2);font:500 12px/1.4 var(--f-mono);color:var(--mut);margin-bottom:var(--s4)}
.crumb a{color:var(--mut);text-decoration:none}.crumb a:hover{color:var(--fg)}
.kicker{display:inline-flex;align-items:center;gap:8px;font:600 11.5px/1.3 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mut);margin-bottom:var(--s3)}
.kicker .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);display:inline-block;flex-shrink:0}
h1,h2,h3,dd,pre,.box,.card,footer,.k b,.mut,.probar{overflow-wrap:anywhere}
h1{margin:0 0 var(--s3);font-size:clamp(1.75rem,3vw,2.55rem);line-height:1.10;letter-spacing:-.035em;font-weight:800;text-wrap:balance;color:var(--fg)}
h2{margin:var(--s5) 0 var(--s3);font-size:clamp(1.1rem,1.5vw,1.3rem);line-height:1.25;letter-spacing:-.02em;font-weight:700;color:var(--fg);text-wrap:balance}
h3{margin:0 0 var(--s2);font-size:15px;font-weight:700;letter-spacing:-.01em;color:var(--fg)}
.sub{color:var(--fg-2);margin:0;font-size:15.5px;line-height:1.6;max-width:62ch;text-wrap:pretty}
code,.sub{min-width:0;overflow-wrap:anywhere}
code{font:500 .88em/1.4 var(--f-mono);background:var(--surf-2);border:1px solid var(--line);padding:1px 5px;border-radius:4px;color:var(--code-fg)}
.wrap code{overflow-wrap:anywhere;white-space:normal}
h1 code{white-space:normal;font-size:.76em;padding:2px 7px;vertical-align:.05em}
.masthead{padding-bottom:var(--s5);border-bottom:2px solid var(--fg);margin-bottom:var(--s5)}
.metric-strip{display:grid;grid-template-columns:repeat(4,1fr);border-bottom:1px solid var(--line);margin-bottom:var(--s5)}
.metric-item{padding:var(--s4) var(--s4) var(--s4) 0;border-right:1px solid var(--line)}
.metric-item:not(:first-child){padding-left:var(--s4)}.metric-item:last-child{border-right:0}
.metric-item b{display:block;font:800 clamp(1.6rem,2.4vw,2.1rem)/1.05 var(--f-mono);letter-spacing:-.03em;font-variant-numeric:tabular-nums;color:var(--fg)}
.metric-item span{display:block;margin-top:6px;font-size:12px;color:var(--mut);font-weight:500}
.spec-hd{padding-bottom:var(--s4);border-bottom:1px solid var(--line);margin-bottom:var(--s5)}
.spec-hd h1,.masthead h1{font-weight:630;letter-spacing:-.045em}
.spec-split{display:grid;grid-template-columns:1fr 1.05fr;gap:var(--s5);align-items:start}
.spec-split .card:has(#out){min-height:100%;background:var(--surf-2)}
.spec-split pre{background:var(--surf-1);min-height:130px;white-space:pre-wrap;overflow-wrap:anywhere}
.tariff-results{overflow-wrap:anywhere}
.tariff-line{border-bottom:1px solid var(--line);padding:var(--s3) 0}
.tariff-results summary{cursor:pointer;color:var(--acc);padding:8px 0}
#dutySummary dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 12px}
#dutySummary dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
#dutySummary .duty-value{font:600 clamp(22px,3vw,32px)/1.3 var(--f-mono);letter-spacing:-.04em}
.card{background:var(--surf-1);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--s5);margin-bottom:var(--s4);box-shadow:var(--sh-1)}
.box{background:var(--surf-2);border:1px solid var(--line);border-radius:var(--r-md);padding:var(--s4);margin-top:var(--s3)}
.row{display:flex;flex-wrap:wrap;gap:var(--s2);align-items:center}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:var(--s5)}
.fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:var(--s3);margin-bottom:var(--s4)}
.fld{display:flex;flex-direction:column;gap:5px;min-width:0}
.fld label{font-size:12px;font-weight:600;color:var(--fg-2)}
button,.btn,input,select,textarea{max-width:100%}
input,select,textarea{background:var(--surf-1);color:var(--fg);border:1px solid var(--field-bd);border-radius:var(--r-sm);padding:8px 11px;font:13px/1.45 var(--f-mono);min-height:38px;transition:border-color var(--dur) var(--ease),box-shadow var(--dur) var(--ease)}
input:hover,select:hover,textarea:hover{border-color:var(--mut)}
:where(a,button,input,textarea,summary,select):focus-visible,.dropzone:focus-within{outline:3px solid var(--acc);outline-offset:3px}
input[type="number"]{font-variant-numeric:tabular-nums}
input[type="checkbox"]{min-height:auto;width:16px;height:16px;accent-color:var(--acc);cursor:pointer}
textarea{width:100%;min-height:152px;resize:vertical;line-height:1.5;background:var(--surf-2)}
.dropzone,.drop{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--s2);padding:var(--s3) var(--s4);border:1px dashed var(--field-bd);border-radius:var(--r-md);background:var(--surf-2);margin:var(--s3) 0;transition:border-color var(--dur) var(--ease),background var(--dur) var(--ease)}
.dropzone.drag,.drop.drag{border-color:var(--acc);background:var(--acc-soft)}
.dropzone input[type="file"],.drop input[type="file"]{border:0;padding:0;min-height:auto;background:transparent;font-size:12px;max-width:250px}
button,.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:8px 14px;min-height:38px;border-radius:var(--r-sm);border:1px solid var(--field-bd);background:var(--surf-1);color:var(--fg);font:600 13px/1.35 var(--f-sans);cursor:pointer;text-decoration:none;transition:transform 100ms var(--ease),background var(--dur) var(--ease),border-color var(--dur) var(--ease);white-space:normal;overflow-wrap:normal;word-break:normal}
td .btn,td button{white-space:nowrap}
button:hover,.btn:hover{background:var(--surf-2);border-color:var(--fg)}
button:not(:disabled):active,.btn:active{transform:scale(.975)}
button:disabled{opacity:.55;cursor:not-allowed;transform:none}
button[aria-busy=true]{cursor:progress}
button[aria-busy=true]::after{content:'';width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:working .65s linear infinite}
@keyframes working{to{transform:rotate(360deg)}}
button.pri,.btn.pri{background:var(--acc);color:var(--acc-fg);border-color:var(--acc)}
button.pri:hover,.btn.pri:hover{opacity:1;background:color-mix(in srgb,var(--acc) 90%,var(--fg));box-shadow:0 4px 10px #173a9d1a}
button.ok,.btn.ok{background:var(--ok-bg);color:var(--ok);border-color:var(--ok-bd)}
button.act,.btn.act{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.sm{min-height:32px;padding:6px 11px;font-size:12px}
.kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s3);margin:var(--s3) 0}
.k{background:var(--surf-2);border:1px solid var(--line);border-radius:var(--r-md);padding:var(--s4);text-align:left}
.k b{display:block;font:800 clamp(1.2rem,1.9vw,1.5rem)/1.15 var(--f-mono);letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--fg)}
.k span{display:block;margin-top:4px;font-size:11.5px;font-weight:500;color:var(--mut)}
.st{display:inline-flex;align-items:center;gap:6px;font:600 12px/1.2 var(--f-mono);white-space:nowrap}
.st::before{content:"";width:7px;height:7px;border-radius:50%;flex-shrink:0}
.st.g{color:var(--ok)}.st.g::before{background:var(--ok)}.st.w{color:var(--warn)}.st.w::before{background:var(--warn)}.st.r{color:var(--bad)}.st.r::before{background:var(--bad)}
.pill{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:4px;font:600 11.5px/1.2 var(--f-mono);font-variant-numeric:tabular-nums;white-space:nowrap}
.pill.g{background:var(--ok-bg);color:var(--ok);border:1px solid var(--ok-bd)}.pill.r{background:var(--bad-bg);color:var(--bad);border:1px solid var(--bad-bd)}.pill.w{background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn-bd)}
.bar-wrap{display:flex;align-items:center;gap:8px;min-width:98px}.bar-bg{flex:1;height:5px;border-radius:3px;background:var(--line);overflow:hidden}.bar-fg{height:100%;border-radius:3px}
.k .err,.err,.bad{color:var(--bad)}.k .good,.good{color:var(--ok)}.k .warn,.warn{color:var(--warn)}.mut{color:var(--mut);font-size:12.5px}
.tbl-wrap{max-width:100%;overflow:auto;border:1px solid var(--line);border-radius:var(--r-md);background:var(--surf-1)}
table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
thead th{position:sticky;top:0;background:var(--surf-2);z-index:2;color:var(--mut);font:700 11px/1.2 var(--f-mono);text-transform:uppercase;letter-spacing:.06em;padding:11px 12px;border-bottom:1px solid var(--line-hi);text-align:left;white-space:nowrap}
td{padding:11px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
tbody tr:last-child td{border-bottom:0}tbody tr:hover{background:var(--surf-2)}
.vs-grid{display:grid;grid-template-columns:1fr auto 1fr;gap:0;border:1px solid var(--line-hi);border-radius:var(--r-lg);background:var(--surf-1);overflow:hidden;margin:var(--s5) 0;box-shadow:var(--sh-1)}
.side{padding:var(--s6) var(--s5);text-align:center}.side.win{background:linear-gradient(180deg,var(--ok-bg),transparent 70%)}
.vs-sep{display:flex;align-items:center;justify-content:center;padding:0 var(--s4);border-left:1px solid var(--line);border-right:1px solid var(--line);background:var(--surf-2);font:800 13px/1 var(--f-mono);letter-spacing:.08em;color:var(--mut)}
.sc{font:800 clamp(2.8rem,5vw,4rem)/1 var(--f-mono);letter-spacing:-.04em;font-variant-numeric:tabular-nums;margin:var(--s3) 0}
pre{background:var(--surf-2);border:1px solid var(--line);border-radius:var(--r-md);padding:var(--s4);overflow:auto;max-height:420px;font:12px/1.55 var(--f-mono);color:var(--code-fg);margin:var(--s3) 0 0}
.inv-paper{background:#fff;color:#0f172a;border-radius:var(--r-md);padding:var(--s5);margin-top:var(--s4);border:1px solid #cbd5e1;box-shadow:var(--sh-1)}
.inv-paper table{margin-top:var(--s3)}.inv-paper th,.inv-paper td{padding:9px;border-bottom:1px solid #cbd5e1;color:#0f172a;background:transparent}
.probar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--s4);margin-top:var(--s6);padding:var(--s5);background:var(--surf-2);border:1px solid var(--line-hi);border-radius:var(--r-lg)}
.prose{max-width:66ch}
.skel{height:14px;border-radius:4px;background:linear-gradient(90deg,var(--surf-2) 25%,var(--surf-3) 50%,var(--surf-2) 75%);background-size:200% 100%;animation:utSkel 1.2s ease-in-out infinite;margin:8px 0}.skel.lg{height:44px;border-radius:var(--r-md)}
@keyframes utSkel{0%{background-position:200% 0}100%{background-position:-200% 0}}
@keyframes utIn{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
#utToasts{position:fixed;right:var(--s4);bottom:max(var(--s4),env(safe-area-inset-bottom));z-index:var(--z-toast);pointer-events:none;max-width:min(360px,calc(100vw - 2 * var(--s4)))}
.toast{overflow-wrap:anywhere;padding:10px 14px;border-radius:var(--r-md);background:var(--fg);color:var(--bg);box-shadow:var(--sh-2);font-size:13px;font-weight:600;animation:utIn var(--dur) var(--ease)}
.toast.ok{border-left:3px solid var(--ok)}.toast.bad{border-left:3px solid var(--bad)}
.cmd-bd{position:fixed;inset:0;z-index:var(--z-modal);background:rgba(13,14,17,.58);backdrop-filter:blur(5px);display:none;align-items:flex-start;justify-content:center;padding:12vh var(--s4) var(--s4)}
.cmd-bd.open{display:flex;z-index:150}body:has(.cmd-bd.open){overflow:hidden}
.cmd-dlg{width:100%;max-width:560px;background:var(--surf-1);border:1px solid var(--line-hi);border-radius:var(--r-lg);box-shadow:var(--sh-2);overflow:hidden}
.cmd-hd{display:flex;align-items:center;gap:var(--s2);padding:var(--s3) var(--s4);border-bottom:1px solid var(--line)}
.cmd-hd:focus-within{box-shadow:inset 0 0 0 2px var(--acc)}
.cmd-hd input{flex:1;border:0;background:transparent;padding:6px 4px;min-height:36px;font:500 14.5px/1.4 var(--f-sans);outline:none!important}
.cmd-list{max-height:340px;overflow:auto;padding:var(--s2)}
.cmd-it{display:flex;align-items:center;justify-content:space-between;gap:var(--s2);padding:10px 12px;border-radius:var(--r-sm);text-decoration:none;color:var(--fg);font-size:13.5px;font-weight:600}
.cmd-it:hover,.cmd-it.sel{background:var(--surf-2);color:var(--acc)}
.cmd-tag{font:600 10.5px/1 var(--f-mono);padding:3px 6px;border-radius:4px;background:var(--surf-2);border:1px solid var(--line);color:var(--mut)}
.cmd-ft{display:flex;justify-content:space-between;padding:8px 14px;border-top:1px solid var(--line);font:500 11px/1.2 var(--f-mono);color:var(--mut);background:var(--surf-2)}
a,:where(.box,.card) a:not(.btn){color:var(--acc)}summary{cursor:pointer;font-weight:600}summary:hover{color:var(--acc)}ul{margin:var(--s2) 0;padding-left:20px;font-size:13.5px}li{margin-bottom:4px}
footer{margin-top:var(--s6);padding-top:var(--s5);border-top:1px solid var(--line);font-size:12.5px;color:var(--mut);display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--s3)}
footer strong{color:var(--fg)}html[data-theme=dark] footer{color:var(--fg-2)}
footer a{color:var(--mut);text-decoration:none;font-weight:500}footer a:hover{color:var(--fg)}
@media(max-width:1070px){:root{--nav-h:118px}.tb-in{flex-wrap:wrap;row-gap:6px;padding:8px 0 6px}.tb-brand{order:1}.tb-util{order:2}.tb-nav{order:3;flex:1 0 100%;max-width:100%;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;gap:4px;padding:2px 24px 2px 0;border-top:1px solid var(--line);mask-image:linear-gradient(to right,#000 calc(100% - 24px),transparent);-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 24px),transparent)}.tb-nav::-webkit-scrollbar{display:none}.tb-nav a{min-height:44px;display:inline-flex;align-items:center;padding:8px 11px;flex-shrink:0}}
@media(max-width:920px){.grid,.spec-split{grid-template-columns:1fr}.metric-strip{grid-template-columns:repeat(2,1fr)}.metric-item:nth-child(2){border-right:0}.metric-item:nth-child(3){padding-left:0;border-top:1px solid var(--line)}.metric-item:nth-child(4){border-top:1px solid var(--line)}}
@media(max-width:800px){.wrap{padding:22px 16px 36px}}
@media(max-width:640px){.card{padding:var(--s4)}.kpi{grid-template-columns:repeat(2,1fr)}.vs-grid{grid-template-columns:1fr}.vs-sep{border-left:0;border-right:0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:var(--s2)}input,select,textarea{font-size:16px}.sm,button,.btn,.btn.sm,input,select{min-height:44px}.tb-in{min-height:58px}.tb-brand{font-size:15px;gap:6px}.brand-ic{width:21px;height:21px}.tb-util{gap:6px}.cmd-trig span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}.cmd-trig kbd,.tb-in .langs{display:none}.cmd-trig,.icon-btn{width:44px;height:44px;min-height:44px;justify-content:center;padding:0}h1 code{font-size:.70em}}
@media(max-width:380px){.tb-brand{font-size:14px}}
@media(prefers-reduced-motion:no-preference){.dropzone.drag{cursor:copy}.spec-split .card:has(pre[aria-busy=true]){border-color:var(--acc)}@view-transition{navigation:auto}.topbar{view-transition-name:studio-header}::view-transition-old(root){animation:paper-out .18s ease both}::view-transition-new(root){animation:paper-in .3s var(--ease) both}@keyframes paper-out{to{opacity:0;transform:translateX(-7px)}}@keyframes paper-in{from{opacity:.3;transform:translateX(13px)}}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
@media print{:root,html[data-theme=dark]{--bg:#fff;--fg:#000;--mut:#333;--surf-1:#fff;--surf-2:#fff;--acc:#000}.topbar,.row,.probar,.no-print,.crumb,footer,#utToasts,#cmdModal{display:none!important}body{background:#fff;color:#000}.wrap{padding:0;max-width:none}.card,.box{border:1px solid #ccc;background:#fff;color:#000;box-shadow:none}}`;

export const CLIENT_UTIL_JS = `function esc(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function utToast(msg,kind=''){const host=document.getElementById('utToasts');if(!host)return;const d=document.createElement('div');d.className='toast '+kind;d.textContent=msg;host.replaceChildren(d);setTimeout(()=>{d.style.opacity='0';setTimeout(()=>d.remove(),200);},3000);}
function utSkel(n=3){return '<div class="skel lg"></div>'+Array.from({length:n},()=>'<div class="skel"></div>').join('');}
function dlBlob(c,m,n){const safe=String(n||'download.txt').replace(/[^A-Za-z0-9._-]/g,'_');const u=URL.createObjectURL(new Blob([c],{type:m}));const a=document.createElement('a');a.href=u;a.download=safe;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);utToast('Downloaded '+safe,'ok');}
function readIn(el,id){const f=el.files&&el.files[0];if(!f)return;f.text().then(t=>{const x=document.getElementById(id);if(x){x.value=t;x.dispatchEvent(new Event('input',{bubbles:true}));}utToast('Loaded '+f.name,'ok');});}
function copyTxt(t,label='Copied to clipboard'){if(!t)return;if(!navigator.clipboard)return utToast('Clipboard unavailable','bad');navigator.clipboard.writeText(t).then(()=>utToast(label,'ok')).catch(()=>utToast('Copy failed','bad'));}
function wireDrop(zId,iId,tId){const z=document.getElementById(zId),inp=document.getElementById(iId);if(!z||!inp)return;['dragenter','dragover'].forEach(e=>z.addEventListener(e,ev=>{ev.preventDefault();z.classList.add('drag');}));['dragleave','drop'].forEach(e=>z.addEventListener(e,ev=>{ev.preventDefault();z.classList.remove('drag');}));z.addEventListener('drop',ev=>{const f=ev.dataTransfer?.files?.[0];if(!f)return;f.text().then(t=>{const x=document.getElementById(tId);if(x){x.value=t;x.dispatchEvent(new Event('input',{bubbles:true}));}utToast('Loaded '+f.name,'ok');});});}
(function(){const tb=document.getElementById('themeBtn');if(tb){tb.setAttribute('aria-pressed',String(document.documentElement.dataset.theme==='dark'));tb.addEventListener('click',()=>{const cur=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=cur;tb.setAttribute('aria-pressed',String(cur==='dark'));try{localStorage.setItem('ec-theme',cur);localStorage.setItem('ut_theme',cur);}catch{}});}
const ITEMS=${safeJsonLd(CMD_STATIC)};const bd=document.getElementById('cmdModal'),inp=document.getElementById('cmdIn'),list=document.getElementById('cmdList'),trig=document.getElementById('cmdBtn');if(!bd||!inp||!list)return;let sel=0,cur=[];let prevFocus=null;
function render(q){const t=(q||'').trim().toLowerCase();cur=ITEMS.filter(x=>!t||(x[0]+' '+x[1]+' '+x[2]+' '+x[3]).toLowerCase().includes(t)).slice(0,12);sel=0;list.innerHTML=cur.length?cur.map((x,i)=>'<a id="match-'+i+'" tabindex="-1" role="option" aria-selected="'+(i===0)+'" class="cmd-it'+(i===0?' sel':'')+'" href="'+esc(x[1])+'"><span>'+esc(x[0])+'</span><span class="cmd-tag">'+esc(x[2])+'</span></a>').join(''):'<div class="mut" style="padding:14px;text-align:center">No matching tools found</div>';if(cur.length)inp.setAttribute('aria-activedescendant','match-0');else inp.removeAttribute('aria-activedescendant');}
function openCmd(){prevFocus=document.activeElement;bd.classList.add('open');trig?.setAttribute('aria-expanded','true');inp.value='';render('');inp.focus();}
function closeCmd(){bd.classList.remove('open');trig?.setAttribute('aria-expanded','false');if(prevFocus&&prevFocus.focus)prevFocus.focus();}
list.addEventListener('click',e=>{if(e.target.closest('a'))closeCmd();});
if(!navigator.platform?.includes('Mac'))trig?.querySelector('kbd')?.replaceChildren('Ctrl K');
if(trig)trig.addEventListener('click',openCmd);
bd.addEventListener('click',e=>{if(e.target===bd)closeCmd();});
inp.addEventListener('input',()=>render(inp.value));
inp.addEventListener('keydown',e=>{const els=list.querySelectorAll('.cmd-it');if(e.key==='Tab'){e.preventDefault();inp.focus();}else if(e.key==='Escape'){e.preventDefault();closeCmd();}else if(e.key==='ArrowDown'&&els.length){e.preventDefault();sel=(sel+1)%els.length;els.forEach((el,i)=>{el.classList.toggle('sel',i===sel);el.setAttribute('aria-selected',i===sel);});inp.setAttribute('aria-activedescendant','match-'+sel);els[sel].scrollIntoView({block:'nearest'});}else if(e.key==='ArrowUp'&&els.length){e.preventDefault();sel=(sel-1+els.length)%els.length;els.forEach((el,i)=>{el.classList.toggle('sel',i===sel);el.setAttribute('aria-selected',i===sel);});inp.setAttribute('aria-activedescendant','match-'+sel);els[sel].scrollIntoView({block:'nearest'});}else if(e.key==='Enter'&&els[sel]){e.preventDefault();closeCmd();location.href=els[sel].getAttribute('href');}});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();bd.classList.contains('open')?closeCmd():openCmd();}else if(e.key==='Escape'&&bd.classList.contains('open'))closeCmd();});})();`;

export const SHELL_UTIL_JS = `const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function utToast(m,k=''){const h=document.getElementById('utToasts');if(!h)return;const d=document.createElement('div');d.className='toast '+k;d.textContent=m;h.replaceChildren(d);setTimeout(()=>d.remove(),3000);}
function copyTxt(t,l='Copied'){if(!t||!navigator.clipboard)return utToast('Clipboard unavailable','bad');navigator.clipboard.writeText(t).then(()=>utToast(l,'ok')).catch(()=>utToast('Copy failed','bad'));}
(()=>{const tb=document.getElementById('themeBtn'),r=document.documentElement;if(tb){tb.setAttribute('aria-pressed',String(r.dataset.theme==='dark'));tb.onclick=()=>{const c=r.dataset.theme==='dark'?'light':'dark';r.dataset.theme=c;tb.setAttribute('aria-pressed',String(c==='dark'));try{localStorage.setItem('ec-theme',c);localStorage.setItem('ut_theme',c);}catch{}};}
const I=${safeJsonLd(CMD_CORE)},bd=document.getElementById('cmdModal'),inp=document.getElementById('cmdIn'),ls=document.getElementById('cmdList'),tr=document.getElementById('cmdBtn');if(!bd||!inp||!ls)return;let s=0;
const ren=q=>{const t=(q||'').trim().toLowerCase(),c=I.filter(x=>!t||(x[0]+x[1]+x[2]).toLowerCase().includes(t));s=0;ls.innerHTML=c.length?c.map((x,i)=>'<a class="cmd-it'+(i?'':' sel')+'" href="'+esc(x[1])+'"><span>'+esc(x[0])+'</span><span class="cmd-tag">'+esc(x[2])+'</span></a>').join(''):'<div class="mut" style="padding:14px;text-align:center">No matches</div>';};
const op=()=>{bd.classList.add('open');inp.value='';ren('');inp.focus();},cl=()=>bd.classList.remove('open');
if(tr)tr.onclick=op;bd.onclick=e=>{if(e.target===bd)cl();};inp.oninput=()=>ren(inp.value);
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();bd.classList.contains('open')?cl():op();}else if(e.key==='Escape')cl();});})();`;

export const THEME_INIT_JS = '(function(){try{var t=localStorage.getItem("ec-theme")||localStorage.getItem("ut_theme");if(!t&&matchMedia("(prefers-color-scheme:dark)").matches)t="dark";if(t==="dark")document.documentElement.dataset.theme="dark";}catch{}})();';

const STATIC_MEMO = new Map();
const DYNAMIC_OG_MEMO = new Map();
const EDGE_MEMO = new Map();

export const hasStaticMemoKey = (key) => STATIC_MEMO.has(key);

export function renderFooterHtml() {
  return `<footer class="no-print"><div><strong>Ultrathink Labs</strong> · <a href="https://eurocompliancestudio.com/">Studio</a> · <a href="/ucp-leaderboard">Top-100 UCP</a> · <a href="/compare">Compare</a> · <a href="/benchmarks">Benchmarks</a> · <a href="/integrations">Integrations</a> · <a href="/actors">Apify Actors</a> · <a href="/contact">Contact</a> · <a href="/impressum">Impressum</a> · <a href="/accessibility">Accessibility</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/llms.txt">/llms.txt</a> · <a href="/.well-known/ucp">UCP</a> · <a href="/.well-known/agent-card.json">A2A</a> · <a href="/openapi.json">OpenAPI</a> · <a href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">Pro API</a></div><div>Automated checks for review · No legal advice</div></footer>`;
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
    ? `<div class="langs" role="navigation" aria-label="Language">${['en', 'de', 'fr', 'es'].map((l) => `<a href="/${l}" class="${lang === l ? 'act' : ''}">${l.toUpperCase()}</a>`).join('')}</div>`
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
    ? `<section class="probar no-print"><div><strong>Need bulk API access?</strong><div class="mut">Explore 50 REST endpoints and <a href="/mcp-tools-directory">41 MCP tools</a>.</div></div><div class="row"><a class="btn pri" href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">${IC.key}Get Pro API Key</a><a class="btn" href="/openapi.json" target="_blank">${IC.ext}OpenAPI 3.1</a></div></section>`
    : '';
  const cmdModal = `<div id="cmdModal" class="cmd-bd no-print" role="dialog" aria-modal="true" aria-label="Quick tool switcher"><div class="cmd-dlg"><div class="cmd-hd">${IC.search}<input id="cmdIn" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="cmdList" type="search" placeholder="Find a tool, report or API…" autocomplete="off" aria-label="Filter tools"/><kbd style="font:600 11px var(--f-mono);padding:3px 6px;border-radius:4px;border:1px solid var(--line);color:var(--mut)">ESC</kbd></div><div id="cmdList" class="cmd-list" role="listbox" aria-label="Results"></div><div class="cmd-ft"><span>↑↓ navigate · ↵ open</span><span>${CMD_STATIC.length} shortcuts</span></div></div></div><div id="utToasts" role="status" aria-live="polite" aria-atomic="true"></div>`;
  const finalScript = script || (liteShell ? SHELL_UTIL_JS : CLIENT_UTIL_JS);
  const baseCss = liteShell ? CORE_CSS : SHARED_CSS;
  const favHref = liteShell ? '/favicon.svg' : FAVICON_URI;
  const twTags = liteShell ? '<meta name="twitter:card" content="summary_large_image"/>' : `<meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="${safeTitle}"/><meta name="twitter:description" content="${safeDesc}"/><meta name="twitter:image" content="${safeOg}"/>`;
  return `<!doctype html><html lang="${escHtml(lang)}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/><meta name="theme-color" content="#f5f6fa" media="(prefers-color-scheme: light)"/><meta name="theme-color" content="#101522" media="(prefers-color-scheme: dark)"/><title>${safeTitle}</title><meta name="description" content="${safeDesc}"/>${robots ? `<meta name="robots" content="${escHtml(robots)}"/>` : ''}<link rel="canonical" href="${safeCan}"/>${hl}<link rel="icon" type="image/svg+xml" href="${favHref}"/><link rel="alternate" type="application/atom+xml" title="EuroCompliance Studio Feed" href="${safeOrigin}/feed.xml"/><meta property="og:type" content="website"/><meta property="og:title" content="${safeTitle}"/><meta property="og:description" content="${safeDesc}"/><meta property="og:url" content="${safeCan}"/><meta property="og:image" content="${safeOg}"/>${twTags}${ldTags}<script>${THEME_INIT_JS}</script><style>${baseCss}${extraCss}</style></head><body><a class="skip" href="#main">Skip to main content</a>${renderGlobalTopbar(activeNav, lang, showLangs)}<div class="wrap">${topBarHtml}<main id="main">${bodyHtml}</main>${proBar}${showFooter ? renderFooterHtml() : ''}</div>${cmdModal}<script>\n${finalScript}\n</script></body></html>`;
}

function serveMemoStatic(memo, maxEntries, request, key, builder, contentType, cacheControl, extraHeaders = {}) {
  let entry = memo.get(key);
  if (!entry) {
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
    return new Response(null, { status:304, headers:entry.headers });
  }
  return new Response(request?.method==='HEAD' ? null : entry.bytes, { status: 200, headers: entry.headers });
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

async function buildDynamic(builder,cacheKey,ttlSec,swrSec,ctx,isPrivate,share) {
  const cache = !isPrivate && ttlSec>0 && regionalCache();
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
            memoSet(EDGE_MEMO, cacheKey, { bytes, status: 200, hitHeaders, etag, exp: Date.now() + remSec * 1000 }, 256);
          }
          return {bytes,status:200,headers,etag,state:'EDGE-HIT'};
        }
      } else {
        hit?.body?.cancel?.().catch?.(() => {});
      }
    } catch { /* Fall through to a fresh computation. */ }
  }
  const result = await builder();
  if (result.noCache) {
    if (!share) {
      if (!result.preserveCacheControl && isPrivate && !/\bno-store\b/i.test(result.response.headers.get('cache-control')||'')) {
        result.response.headers.set('cache-control','private, no-store');
      }
      return result;
    }
    // The API error or partial response is shared only while being built.
    const res = result.response;
    const headers = { ...Object.fromEntries(res.headers), ...(result.preserveCacheControl ? {} : { 'cache-control': 'no-store' }) };
    return {bytes:await res.arrayBuffer(),status:res.status,headers,state:'BYPASS'};
  }
  const bodyStr = String(result.body ?? '');
  const bytes = encodeUtf8(bodyStr);
  const etag = fnv1aEtag(bodyStr);
  const cc = isPrivate || ttlSec<=0 ? 'private, no-store' : `public, max-age=${ttlSec}, s-maxage=${ttlSec}, stale-while-revalidate=${swrSec}`;
  const isHtml = String(result.headers?.['content-type'] || '').toLowerCase().startsWith('text/html');
  const baseHeaders = { ...BASE_HEADERS, ...(isHtml ? HTML_SEC_HEADERS : {}), ...result.headers, 'cache-control': cc, etag };
  const status = result.status || 200;
  if (!isPrivate && ttlSec > 0) {
    const hitHeaders = { ...baseHeaders, 'x-edge-cache': 'MEM-HIT' };
    memoSet(EDGE_MEMO, cacheKey, { bytes, status, hitHeaders, etag, exp: Date.now() + ttlSec * 1000 }, 256);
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
  return {bytes,status,headers:baseHeaders,etag:isPrivate ? null : etag,state:isPrivate || ttlSec<=0 ? 'BYPASS' : 'MISS'};
}
