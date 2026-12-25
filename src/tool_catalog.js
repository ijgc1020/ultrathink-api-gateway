import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';
/** Asset-backed loader for all 17 Specialized Standalone Gap-Breaker Tool Pages, OG Cards & Hub Grid. */

import { IC, renderPage } from './ssr_kit.js';
import { getUiBundle, getUiBundleIfLoaded, onUiBundleHydrate } from './ui_bundle.js';
import { escHtml } from './utils.js';

export const GAP_TOOL_PATHS = new Set([
  '/eudr-csv-kml-converter', '/bfsg-statement-generator', '/us-import-duty-calculator',
  '/zugferd-pdf-extractor', '/woocommerce-ucp-generator', '/eu-gpsr-safety-generator',
  '/shopify-hts-csv-sanitizer', '/eudr-deforestation-check', '/eu-cbam-xml-builder',
  '/eu-dpp-passport-generator', '/xrechnung-generator', '/factur-x-generateur',
  '/en16931-invoice-generator', '/ai-crawler-analytics-kit', '/cpsc-cpc-generator',
  '/gobd-archive-hasher', '/eu-epr-lucid-calculator',
]);

export const GAP_TOOLS = new Map();
export let HUB_GRID_HTML = '';
let hydrated = false;

const crumb = (name, links) => `<nav class="crumb no-print" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>${escHtml(name)}</span>${links.length ? `<span style="margin-left:auto" class="row">${links.map(([h, t]) => `<a class="btn sm" href="${h}">${t}</a>`).join('')}</span>` : ''}</nav>`;

function hydrateGapTools(entries) {
  if (!Array.isArray(entries)) return;
  const tariffJs = getUiBundleIfLoaded()?.js?.tariffClient || '';
  GAP_TOOLS.clear();
  for (const [path, spec] of entries) {
    const entry = spec.prependTariffClient && tariffJs && !spec.script.includes('function tariffSource')
      ? { ...spec, script: `${tariffJs}\n${spec.script}` }
      : spec;
    GAP_TOOLS.set(path, entry);
  }
  HUB_GRID_HTML = [
    `<a class="feat" href="/ucp-leaderboard" data-k="ucp leaderboard benchmark top 100 brands"><span>Top-100 UCP Leaderboard</span><span class="cmd-tag">DATA</span></a>`,
    `<a class="feat" href="/compare/allbirds-vs-amazon" data-k="compare battle allbirds amazon ucp"><span>Brand vs Brand Battle</span><span class="cmd-tag">VS</span></a>`,
    ...[...GAP_TOOLS.values()].map((t) => `<a href="${t.path}" data-k="${escHtml(t.kw)}"><span>${escHtml(t.hub)}</span><span class="cmd-tag">${escHtml(t.cat)}</span></a>`),
  ].join('');
  hydrated = true;
}

onUiBundleHydrate((b) => {
  const tariffJs = b?.js?.tariffClient;
  if (!tariffJs) return;
  for (const [p, s] of GAP_TOOLS) {
    if (s.prependTariffClient && !s.script.includes('function tariffSource')) {
      GAP_TOOLS.set(p, { ...s, script: `${tariffJs}\n${s.script}` });
    }
  }
});

export const isValidGapTools = (d) => Array.isArray(d) && d.length > 0 && d.every((e) => Array.isArray(e) && typeof e[0] === 'string' && e[1] && typeof e[1] === 'object' && typeof e[1].path === 'string');
const localRaw = readInternalAssetSync('gap_tools.json');
if (localRaw) {
  const parsed = JSON.parse(localRaw);
  if (!isValidGapTools(parsed)) throw Object.assign(new Error('Internal asset gap_tools.json unexpected schema.'), { statusCode: 503 });
  hydrateGapTools(parsed);
}

export async function ensureGapTools(assets) {
  if (hydrated) return GAP_TOOLS;
  hydrateGapTools(await readInternalAssetJson('gap_tools.json', assets, isValidGapTools));
  return GAP_TOOLS;
}

export function renderGapToolPage(origin, path) {
  const t = GAP_TOOLS.get(path);
  if (!t) return null;
  const slug = path.slice(1);
  const canonical = `${origin}${path}`;
  const splitMatch = t.body.match(/^<div class="card">([\s\S]*?)(<div id="cpcView"><\/div>)?<pre id="out">([\s\S]*?)<\/pre><\/div>$/);
  const toolBodyHtml = splitMatch
    ? `<div class="spec-split"><div class="card" style="margin-bottom:0">${splitMatch[1]}</div><div class="card" style="margin-bottom:0"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0;font-size:15px">Result</h2><button type="button" class="sm" data-output onclick="copyTxt(document.getElementById('out').textContent,'Copied output')">${IC.copy}Copy</button></div>${splitMatch[2] || ''}<pre id="out" style="margin-top:0;min-height:260px;max-height:540px">${splitMatch[3]}</pre></div></div>`
    : t.body;
  const b = getUiBundle();
  const toolJs = t.prependTariffClient && !t.script.includes('function tariffSource')
    ? `${b.js.tariffClient}\n${t.script}`
    : t.script;
  return renderPage({
    lang: t.lang, origin, canonical, title: t.title, desc: t.desc,
    ogImg: `${origin}/og/${slug}.svg`, activeNav: 'studio',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'SoftwareApplication',
      name: t.h1.replace(/<[^>]+>/g, ''), applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
      url: canonical, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: t.desc,
    },
    bodyHtml: `${crumb(t.hub, t.nav)}<section class="spec-hd no-print"><div class="kicker"><span class="dot"></span><span>${escHtml(t.cat || 'Compliance')} · EuroCompliance Studio</span></div><h1>${t.h1}</h1><p class="sub">${t.sub}</p></section>${toolBodyHtml}`,
    showProCta: true,
    script: `${b.js.clientUtil}\n${b.js.toolState}\n${toolJs}`,
  });
}
