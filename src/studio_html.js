import { actorGuide } from './actor_directory.js';
import { SEC_EXPORT_URL } from './x402_pages.js';
import { directoryPanels, renderDeskPlaygroundHtml } from './directory.js';
import { ATLAS } from './atlas.js';
import { labels, documentPanel } from './workbench.js';
import { buildFaqJsonLdObj, PSEO_PAGES, renderPseoFooterContent, secDiscoveryGuide } from './pseo_catalog.js';
import { APIFY_URL, IC, POLAR_PRO_CHECKOUT_URL, RAPIDAPI_PRICING_URL, renderPage } from './ssr_kit.js';
import { GAP_TOOLS, HUB_GRID_HTML } from './tool_catalog.js';
import { fillTpl, getUiBundle } from './ui_bundle.js';
import { escHtml } from './utils.js';

export function renderStudioHtml(langKey, origin, initialTab = 1, reqPath = '', mcpTools = []) {
  const b = getUiBundle();
  const c = b.i18n.studio[langKey] || b.i18n.studio.en;
  const pseo = PSEO_PAGES[reqPath] || null;
  const pageTitle = pseo?.title || c.title;
  const pageDesc = pseo?.desc || c.desc;
  const pageH1 = pseo?.h1 || 'EuroCompliance Studio';
  const ui = labels(c.lang);
  const canonical = reqPath === '/' ? `${origin}/` : reqPath && reqPath !== '/studio' ? `${origin}${reqPath}` : `${origin}/${c.lang}`;
  const isHomeLang = !pseo;
  const trialLabel = {
    en:'Preview SEC filings and download CSV',
    de:'SEC-Meldungen ansehen und CSV herunterladen',
    fr:'Consulter les dépôts SEC et télécharger le CSV',
    es:'Consultar informes de la SEC y descargar CSV',
  }[c.lang];
  const ogSlug = (reqPath || 'home').replace(/^\/+/, '') || 'home';
  const brief = { en: ['Invoices','Maps','Website','Commerce','APIs'], de: ['Rechnung','Karten','Webseite','Handel','APIs'], fr: ['Factur-X','Cartes','Site','Commerce','API'], es: ['Facturas','Mapas','Sitio','Comercio','API'] }[c.lang];
  const tabsMeta = [
    [1, ui.tabs[0], IC.file],
    [2, ui.tabs[1], IC.map],
    [3, ui.tabs[2], IC.shield],
    [4, ui.tabs[3], IC.globe],
    [5, ui.tabs[4], IC.cpu],
  ];

  const heroLangs = `<div class="langs hero-langs no-print" role="navigation" aria-label="Language mobile">${['en', 'de', 'fr', 'es'].map((l) => `<a href="/${l}" hreflang="${l}" class="${c.lang === l ? 'act' : ''}"${c.lang === l ? ' aria-current="page"' : ''}>${l.toUpperCase()}</a>`).join('')}</div>`;
  const heroSub = pseo
    ? pageDesc
    : (c.lang === 'en'
      ? '41-tool Remote MCP Agent Decision Desk (SEC EDGAR insider clusters, Polymarket CLOB edge, Solana/Base token safety, safe web extraction) + zero-storage EuroCompliance Studio (XRechnung, EUDR, CBAM, GPSR, UCP). No signup for free checks.'
      : ui.sub);
  const heroHtml = `<section class="hero-split"><div>${heroLangs}${isHomeLang ? '<div class="kicker"><span class="dot"></span><span>Ultrathink Agent Decision Desk · 41 MCP Tools · EuroCompliance Studio</span></div>' : ''}<h1${pseo ? ' class="topic"' : ''}>${pseo ? escHtml(pageH1) : 'EuroCompliance <em>Studio</em>'}</h1><p class="sub">${escHtml(heroSub)}</p>${isHomeLang ? `<a class="sec-preview" href="${SEC_EXPORT_URL}">${trialLabel} <span aria-hidden="true">→</span></a>` : ''}</div>${ATLAS}</section>`;
  const deskPlayground = isHomeLang ? renderDeskPlaygroundHtml(false) : '';

  const bodyHtml = `${heroHtml}${deskPlayground}<div class="workbench"><div class="tabs no-print" role="tablist" aria-label="Compliance workspaces">${tabsMeta.map(([n, t, ic]) => `<button type="button" id="tab-${n}" class="tab ${initialTab === n ? 'active' : ''}" role="tab" aria-label="${escHtml(t)}" aria-selected="${initialTab === n ? 'true' : 'false'}" aria-controls="p${n}" tabindex="${initialTab === n ? 0 : -1}" onclick="showTab(${n},this)">${ic}<span data-short="${brief[n-1]}">${escHtml(t)}</span></button>`).join('')}</div>
${documentPanel(ui,false,initialTab === 1)}
${documentPanel(ui,true,initialTab === 2)}
${fillTpl(b.tpl.studioPanelsTail, {
  __P3CLS__: initialTab === 3 ? 'active' : '', __P3HID__: initialTab === 3 ? '' : ' hidden',
  __P4CLS__: initialTab === 4 ? 'active' : '', __P4HID__: initialTab === 4 ? '' : ' hidden',
  __P5CLS__: initialTab === 5 ? 'active' : '', __P5HID__: initialTab === 5 ? '' : ' hidden',
  __RUN__: ui.run, __COPY__: IC.copy, __DL__: IC.dl, __TROPHY__: IC.trophy, __VS__: IC.vs,
  __LLMSOPEN__: reqPath === '/llms-txt-generator' ? ' open' : '',
  __DIR__: directoryPanels(reqPath, ui, b.i18n.apiLinksHtml, mcpTools),
  __TOOLS__: ui.tools, __HUBCNT__: GAP_TOOLS.size + 2, __SEARCH__: ui.search, __HUBGRID__: HUB_GRID_HTML,
  __PSEOFOOT__: renderPseoFooterContent(pseo, origin, reqPath),
  __PRO__: ui.pro, __POLAR__: POLAR_PRO_CHECKOUT_URL, __KEY__: IC.key, __RAPID__: RAPIDAPI_PRICING_URL, __APIFY__: APIFY_URL,
})}`;

  const mcpCss = `${isHomeLang ? b.css.deskPlayground : ''}.mcp-cfg,.mcp-cat{margin:12px 0;padding:12px 14px;border:1px solid var(--line);border-radius:var(--r-md);background:var(--surf-2)}.mcp-cfg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px;margin-top:10px}.mcp-cfg-grid pre{margin:6px 0 8px;max-height:130px}${mcpTools.length ? '.mcp-list{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:8px;max-height:460px;overflow:auto}.mcp-list li{padding:10px 12px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--surf-1)}.mcp-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}' : ''}`;
  const homeJsonLd = isHomeLang ? [
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'Ultrathink Labs', url: origin, sameAs: ['https://github.com/ijgc1020/ultrathink-api-gateway', 'https://apify.com/ultrathink-labs', 'https://www.npmjs.com/package/ultrathink-decision-desk', 'https://www.npmjs.com/package/n8n-nodes-ultrathink-data', 'https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway', 'https://whatagentsbuy.com/s/api.eurocompliancestudio.com'] },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'EuroCompliance Studio', url: origin, publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: origin } },
  ] : [];
  const studioClientJs = `${b.js.clientUtil}\n${b.js.studioCore}\n${b.js.deskClient}\n${b.js.studioAudit}\n${b.js.studioControls}\n${b.js.tariffClient}\n${b.js.lookupTail}`;

  return renderPage({
    lang: c.lang, origin, canonical, title: pageTitle, desc: pageDesc, ogImg: `${origin}/og/${ogSlug}.svg`,
    hreflang: isHomeLang, activeNav: reqPath === '/mcp-tools-directory' ? 'api' : 'studio', showLangs: true,
    extraCss: b.css.studio+`#siteOut .kpi,#ucpOut .kpi{grid-template-columns:repeat(auto-fit,minmax(min(100%,175px),1fr))}#siteOut .k b,#ucpOut .k b{font-size:17px}.hero-split .sec-preview{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:4px;color:var(--acc);font-size:15px;font-weight:600;text-decoration:underline;text-underline-offset:4px}.sec-preview:hover{color:var(--fg)}`+mcpCss,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: pseo ? pageH1 : 'EuroCompliance Studio by Ultrathink Labs', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url: canonical, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: pageDesc },
      ...homeJsonLd,
      buildFaqJsonLdObj(pseo?.faqs),
    ],
    bodyHtml, script: `const text=${JSON.stringify(ui)};\n${studioClientJs}${isHomeLang ? `\n${b.js.deskPlayground}` : ''}`,
  });
}

export function renderLlmsTxt(origin) {
  const gapLinks = [...GAP_TOOLS.values()].map((t) => `- [${t.hub}](${origin}${t.path})`).join('\n');
  return getUiBundle().prose.llmsTxt
    .replaceAll('__SEC_GUIDE__', secDiscoveryGuide(origin))
    .replaceAll('__ACTOR_GUIDE__', actorGuide)
    .replaceAll('__ORIGIN__', origin)
    .replaceAll('__GAP_LINKS__', gapLinks)
    .replaceAll('__POLAR__', POLAR_PRO_CHECKOUT_URL)
    .replaceAll('__RAPID__', RAPIDAPI_PRICING_URL)
    .replaceAll('__APIFY__', APIFY_URL);
}
