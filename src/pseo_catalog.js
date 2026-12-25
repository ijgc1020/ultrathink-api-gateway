import { SEC_EXPORT_GUIDE } from './x402_pages.js';
import { actorGuide } from './actor_directory.js';
import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';
/** 24-page Multilingual Capsule-Content pSEO Catalog, Sitemap XML & /llms-full.txt Builder (asset-backed). */

import { GAP_TOOLS } from './tool_catalog.js';
import { fillTpl, getUiBundle } from './ui_bundle.js';
import { escHtml, escXml } from './utils.js';

export const INDEXNOW_KEY = 'ut2026indexnow8f4c9a1e7b3d5a2c';

export const PSEO_ROUTES = [
  ['/ucp-validator', 'en', 4], ['/ucp-checker', 'en', 4], ['/llms-txt-generator', 'en', 4], ['/ai-bot-robots-checker', 'en', 4],
  ['/xrechnung-viewer', 'de', 1], ['/zugferd-validator', 'de', 1], ['/datev-extf-converter', 'de', 1], ['/epc-girocode-generator', 'de', 1],
  ['/bfsg-accessibility-check', 'de', 3], ['/dsgvo-google-fonts-check', 'de', 3], ['/dmarc-spf-check', 'de', 3],
  ['/factur-x-validateur', 'fr', 1], ['/rdue-geojson-validateur', 'fr', 2], ['/rappelconso-gtin-check', 'fr', 5], ['/audit-rgpd-eaa', 'fr', 3],
  ['/eudr-geojson-validator', 'en', 2], ['/eudr-geojson-validador', 'es', 2], ['/peppol-bis-validator', 'en', 1], ['/en16931-xml-validator', 'en', 1],
  ['/gpsr-recall-checker', 'en', 5], ['/factura-electronica-en16931', 'es', 1], ['/eu-vat-vies-checker', 'en', 5],
  ['/us-hts-tariff-checker', 'en', 5], ['/mcp-tools-directory', 'en', 5],
];

export const PSEO_PAGES = {};
let hydrated = false;
let pseoMeshHtml = '';

function hydratePseo(raw) {
  if (!Array.isArray(raw)) return;
  for (const [slug, lang, tab, badge, title, desc, h1, capsule, faqs] of raw) {
    PSEO_PAGES[slug] = { lang, tab, badge, title, desc, h1, capsule, faqs };
  }
  pseoMeshHtml = `<details class="guides no-print"><summary>Guides · EN / DE / FR / ES</summary>
<nav aria-label="Guides">${Object.entries(PSEO_PAGES).map(([slug, page]) =>
    `<a lang="${page.lang}" href="${slug}">${escHtml(page.h1)}</a>`).join('')}</nav></details>`;
  hydrated = true;
}

const isValidPseo = (d) => Array.isArray(d) && d.length > 0 && Array.isArray(d[0]);
const localRaw = readInternalAssetSync('pseo.json');
if (localRaw) hydratePseo(JSON.parse(localRaw));

export async function ensurePseoCatalog(assets) {
  if (hydrated) return PSEO_PAGES;
  hydratePseo(await readInternalAssetJson('pseo.json', assets, isValidPseo));
  return PSEO_PAGES;
}

export function renderPseoFooterContent(pageCfg, _origin, _reqPath) {
  const capsuleHtml = pageCfg?.capsule ? `<section class="box no-print" style="margin-top:18px;border-left:3px solid var(--acc)"><strong style="color:var(--fg);font-size:13px">Overview</strong><p style="margin:6px 0 0;color:var(--fg-2);font-size:13.5px;line-height:1.65">${escHtml(pageCfg.capsule)}</p></section>` : '';
  const faqs = pageCfg?.faqs || [];
  const faqHtml = faqs.length ? `<section class="box no-print" style="margin-top:14px"><strong style="font-size:13px;color:var(--fg)">Frequently Asked Questions</strong>${faqs.map(([q, a]) => `<details style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><summary style="cursor:pointer;font-weight:700;color:var(--fg);font-size:13.5px">${escHtml(q)}</summary><p style="margin:6px 0 0;color:var(--fg-2);font-size:13px;line-height:1.6">${escHtml(a)}</p></details>`).join('')}</section>` : '';
  return `${capsuleHtml}${faqHtml}${pseoMeshHtml}`;
}

export function buildFaqJsonLdObj(faqs) {
  return faqs?.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) } : null;
}

export function buildSitemapXml(origin, extraPaths = []) {
  const o = escXml(origin);
  const corePaths = [
    ['/', '1.0', 'daily'], ['/ucp-leaderboard', '0.95', 'daily'], ...extraPaths,
    ['/en', '0.9', 'weekly'], ['/de', '0.9', 'weekly'], ['/fr', '0.9', 'weekly'], ['/es', '0.9', 'weekly'],
    ...PSEO_ROUTES.map(([p]) => [p, '0.85', 'weekly']),
    ['/integrations', '0.8', 'weekly'], ['/actors', '0.9', 'weekly'], ['/benchmarks', '0.9', 'daily'], ['/skill.md', '0.85', 'weekly'], ['/contact', '0.5', 'monthly'], ['/impressum', '0.4', 'monthly'], ['/accessibility', '0.5', 'monthly'], ['/privacy', '0.4', 'monthly'], ['/terms', '0.4', 'monthly'], ['/llms.txt', '0.8', 'weekly'],
    ['/llms-full.txt', '0.8', 'weekly'], ['/feed.xml', '0.7', 'daily'], ['/openapi.json', '0.7', 'weekly'],
    ['/.well-known/agent-card.json', '0.7', 'weekly'], ['/.well-known/x402', '0.85', 'daily'],
  ];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${corePaths.map(([p, prio, freq]) => `<url><loc>${o}${escXml(p)}</loc><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`).join('')}</urlset>`;
}

export function secDiscoveryGuide(origin) {
  return fillTpl(getUiBundle().prose.secDiscoveryGuide, {
    __SEC_GUIDE__: SEC_EXPORT_GUIDE,
    __ORIGIN__: origin,
  });
}

export function buildLlmsFullTxt(origin) {
  const pseoLines = Object.entries(PSEO_PAGES).map(([slug, p]) => `### ${p.h1}\n- URL: ${origin}${slug} (${p.lang.toUpperCase()})\n- Summary: ${p.capsule}\n`).join('\n');
  const gapLines = [...GAP_TOOLS.values()].map((t) => `- [${t.hub.replace(/^[^A-Za-z0-9]+/, '')}](${origin}${t.path}) — ${t.desc}`).join('\n');
  return fillTpl(getUiBundle().prose.llmsFullTxt, {
    __SEC_DISCOVERY__: secDiscoveryGuide(origin),
    __ACTOR_GUIDE__: actorGuide,
    __ORIGIN__: origin,
    __GAP_COUNT__: GAP_TOOLS.size,
    __GAP_LINES__: gapLines,
    __PSEO_COUNT__: Object.keys(PSEO_PAGES).length,
    __PSEO_LINES__: pseoLines,
  });
}
