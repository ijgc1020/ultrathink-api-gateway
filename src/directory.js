import { POLAR_PRO_CHECKOUT_URL, RAPIDAPI_PRICING_URL, renderPage } from './ssr_kit.js';
import { fillTpl, getUiBundle, getUiBundleIfLoaded } from './ui_bundle.js';
import { escHtml } from './utils.js';

const CURSOR_MCP_CFG = '{"mcpServers":{"ultrathink-decision-desk":{"url":"https://api.eurocompliancestudio.com/mcp/desk"}}}';
const CLAUDE_MCP_CFG = '{"mcpServers":{"ultrathink-decision-desk":{"command":"npx","args":["-y","ultrathink-decision-desk","mcp","--free"]}}}';

const syncUi = getUiBundleIfLoaded();
export const DESK_PLAYGROUND_CSS = syncUi?.css?.deskPlayground || '';
export const DESK_PLAYGROUND_JS = syncUi?.js?.deskPlayground || '';
export const TARIFF_CLIENT = syncUi?.js?.tariffClient || '';
export const LOOKUP_CLIENT = syncUi ? `${syncUi.js.tariffClient}\n${syncUi.js.lookupTail}` : '';

export function renderIdeInstallBar(compact = false) {
  return getUiBundle().tpl.ideInstallBar.replace('__ALL__', compact ? '' : '<a class="btn sm" href="/mcp-tools-directory">All 41 MCP Tools</a>');
}

export function renderDeskPlaygroundHtml(compact = false) {
  const title = compact ? 'Live 5-Tool Decision Desk Playground ($0)' : 'Ultrathink Agent Decision Desk · Live 5-Tool Playground ($0 Sandbox)';
  return fillTpl(getUiBundle().tpl.deskPlayground, {
    __TITLE__: title,
    __INSTALL__: renderIdeInstallBar(compact),
  });
}

const VERT_CODE = { desk: 'd', sec: 's', markets: 'm', crypto: 'c', eu: 'e', web: 'w' };

export function renderMcpDirectoryHtml(origin, tools = [], cfg = null, faqJsonLd = null) {
  const page = cfg || { lang: 'en', h1: '41 remote MCP tools', title: '41 remote MCP tools for compliance, commerce and public data', desc: 'Connect an MCP client to https://api.eurocompliancestudio.com/mcp for 41 tools with typed input schemas and read-only annotations.', faqs: [] };
  const canonical = `${origin}/mcp-tools-directory`;
  const paidCount = tools.filter((t) => t.tier === 'x402').length;
  const freeCount = tools.length - paidCount;
  const itemsHtml = tools.map((t) => {
    const isPaid = t.tier === 'x402';
    const badge = isPaid ? `<b>x402 · $${t.priceUsd}</b>` : '<b>Free</b>';
    const ps = t.params || [];
    const shown = ps.slice(0, 3).map((p) => `<i>${escHtml(p)}</i>`).join('');
    const rest = ps.slice(3);
    const more = rest.length ? `<details><summary>+${rest.length}</summary>${escHtml(rest.join(', '))}</details>` : '';
    const vc = Array.isArray(t.verticals) ? t.verticals.map((v) => VERT_CODE[v] || '').filter(Boolean).join('') : '';
    const verts = vc ? ` data-v="${vc}"` : '';
    const cardDesc = t.shortDesc || t.description;
    return `<li data-tier="${isPaid ? 'x402' : 'free'}"${verts}><div class="mcp-hd"><code>${escHtml(t.name)}</code>${badge}</div><p>${escHtml(cardDesc)}</p>${shown ? `<div class="mcp-p">${shown}${more}</div>` : ''}</li>`;
  }).join('');
  const faqHtml = (page.faqs || []).map(([q, a]) => `<details><summary>${escHtml(q)}</summary><p class="mut">${escHtml(a)}</p></details>`).join('');
  const b = getUiBundle();
  const extraCss = b.css.mcpDir;
  const script = `${b.js.liteUtil}\n${b.js.deskPlayground}\n${b.js.mcpDirFilter}`;
  const vertChips = [['', 'All scopes'], ['d', '/desk'], ['s', '/sec'], ['m', '/markets'], ['c', '/crypto'], ['e', '/eu'], ['w', '/web']]
    .map(([c, lbl]) => `<button type="button" class="sm" data-mv="${c}" aria-pressed="${!c}" onclick="setMcpVert(this)">${lbl}</button>`)
    .join('');
  const bodyHtml = `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>MCP Directory</span></nav>
<section class="mcp-hero"><div class="kicker"><span class="dot"></span><span>50 REST endpoints · ${tools.length} MCP tools · 6 Verticals</span></div><h1>${escHtml(page.h1)}</h1><p class="sub">${escHtml(page.desc)}</p>
<div class="row"><code id="mcpEndpoint">https://api.eurocompliancestudio.com/mcp</code><button type="button" class="sm" onclick="cp('mcpEndpoint','Copied MCP URL')">Copy</button><a class="btn pri sm" href="/benchmarks">Free SEC trial and unsigned quotes</a><a class="btn sm" href="https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge" target="_blank" rel="noopener">WhatAgentsBuy ↗</a><a class="btn sm" href="https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway" target="_blank" rel="noopener">Glama ↗</a><a class="btn sm" href="/.well-known/mcp/server-card.json">Card</a></div></section>
<div class="mcp-tier"><span><strong>Access:</strong> Free 5-asset sandbox · Keyless x402/MPP USDC ($0.015–$0.05) · <strong>Direct Pro $9/mo</strong> (Polar) · <a href="${RAPIDAPI_PRICING_URL}" target="_blank" rel="noopener">RapidAPI</a></span><a class="btn pri sm" href="${POLAR_PRO_CHECKOUT_URL}" target="_blank" rel="noopener">Direct Pro · $9/mo</a></div>
${renderDeskPlaygroundHtml(true)}
<details class="mcp-cfg"><summary>Claude Desktop &amp; Cursor JSON config</summary><div class="mcp-cfg-grid"><div><strong>Cursor / HTTP</strong><pre id="cCfg">${escHtml(CURSOR_MCP_CFG)}</pre><button type="button" class="sm" onclick="cp('cCfg','Copied Cursor JSON')">Copy</button></div><div><strong>Claude / Stdio</strong><pre id="dCfg">${escHtml(CLAUDE_MCP_CFG)}</pre><button type="button" class="sm" onclick="cp('dCfg','Copied Claude JSON')">Copy</button></div></div></details>
<div class="mcp-bar"><input id="mcpFilter" type="search" placeholder="Filter ${tools.length} MCP tools…" oninput="filterMcpTools(this.value)" aria-label="Filter MCP tools" aria-controls="mcpList"/><button type="button" class="sm" data-mt="all" aria-pressed="true" onclick="setMcpTier(this)">All (${tools.length})</button><button type="button" class="sm" data-mt="free" aria-pressed="false" onclick="setMcpTier(this)">Free (${freeCount})</button><button type="button" class="sm" data-mt="x402" aria-pressed="false" onclick="setMcpTier(this)">x402 (${paidCount})</button><span id="mcpCount" class="mut" role="status">Showing ${tools.length} of ${tools.length} tools</span></div>
<div class="mcp-bar" role="group" aria-label="Filter by MCP vertical">${vertChips}</div>
<ul id="mcpList" class="mcp-list">${itemsHtml}</ul>
<section class="box mcp-faq no-print"><strong>FAQ</strong>${faqHtml}</section>`;
  return renderPage({
    lang: page.lang, origin, canonical, title: page.title, desc: page.desc,
    ogImg: `${origin}/og/mcp-tools-directory.svg`, activeNav: 'api', liteShell: true,
    extraCss, bodyHtml, script,
    jsonLd: [
      { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: page.h1, applicationCategory: 'DeveloperApplication', operatingSystem: 'Web', url: canonical, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: page.desc },
      faqJsonLd,
    ],
  });
}

export function directoryPanels(route, ui, links, mcpTools = []) {
  const recall = `<section class="lookup"><h2>RappelConso · France</h2><div class="row"><label for="recallCode">GTIN / EAN</label><input id="recallCode" type="text" inputmode="numeric" pattern="[0-9]{8}|[0-9]{12,14}" placeholder="8, 12, 13 or 14 digits" maxlength="14" required/><button type="button" class="pri" id="recallRun">${ui.run}</button></div><div id="recallOut" class="mut" aria-live="polite">Exact barcode matches in France’s RappelConso feed. Other countries and unlisted lots are outside this search.</div></section>`;
  const tariff = `<section class="lookup"><h2>Tariff lookup</h2><div class="row"><select aria-label="Tariff schedule" id="schedule"><option value="US">US · HTS</option><option value="UK">UK · HMRC</option></select><input id="tariff" aria-label="Product or tariff code" type="text" placeholder="Product or tariff code" maxlength="100" required/><button type="button" class="pri" id="tariffRun">Search</button></div><div id="tariffOut" class="tariff-results" aria-live="polite">Search by product or code. Verify the final classification with the source authority.</div><p><a href="/us-import-duty-calculator">Estimate base duty with a 10-digit code</a></p></section>`;
  const vat = `<section class="lookup"><h2>EU VAT number · VIES</h2><div class="row"><input id="vat" type="text" aria-label="VAT number including country prefix" pattern="[A-Za-z]{2}[0-9A-Za-z ]{2,20}" maxlength="22" placeholder="VAT number with country prefix" required/><button type="button" class="pri" id="vatRun">Look up number</button></div><div id="vatOut" class="mut" aria-live="polite">Include the two-letter country prefix. The number is sent to the public VIES service.</div></section>`;
  const toolsList = mcpTools.length
    ? `<details class="mcp-cat" open><summary>Browse all ${mcpTools.length} read-only MCP tools</summary><div class="row" style="margin:10px 0"><input id="mcpFilter" type="search" placeholder="Filter MCP tools by name or task…" oninput="filterMcpTools(this.value)" aria-label="Filter MCP tools" aria-controls="mcpList" style="flex:1;min-width:200px"/><span id="mcpCount" class="mut" role="status">Showing ${mcpTools.length} of ${mcpTools.length} tools</span></div><ul id="mcpList" class="mcp-list">${mcpTools.map((t) => `<li><div class="mcp-hd"><code>${escHtml(t.name)}</code><span class="cmd-tag">read-only</span></div><span class="mut">${escHtml(t.description)}</span></li>`).join('')}</ul></details>`
    : `<p style="margin:10px 0 0"><a href="/mcp-tools-directory">Browse all 41 MCP tools &amp; client configs →</a></p>`;
  const clientCfgs = `<details class="mcp-cfg"><summary>Claude Desktop &amp; Cursor JSON config</summary><div class="mcp-cfg-grid"><div><strong>Cursor / Streamable HTTP</strong><pre>${escHtml(CURSOR_MCP_CFG)}</pre><button type="button" class="sm" onclick="copyTxt(this.previousElementSibling.textContent,'Copied Cursor MCP config')">Copy Cursor JSON</button></div><div><strong>Claude Desktop / Stdio Bridge</strong><pre>${escHtml(CLAUDE_MCP_CFG)}</pre><button type="button" class="sm" onclick="copyTxt(this.previousElementSibling.textContent,'Copied Claude Desktop config')">Copy Claude JSON</button></div></div></details>`;
  const api = `<section class="lookup"><h2>50 REST endpoints · 41 MCP tools</h2><p>Remote MCP endpoint</p><div class="row"><code id="mcpEndpoint">https://api.eurocompliancestudio.com/mcp</code><button type="button" onclick="copyTxt(document.getElementById('mcpEndpoint').textContent)">Copy URL</button><a class="btn" href="https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge" target="_blank" rel="noopener">What Agents Buy (Grade A) ↗</a><a class="btn" href="https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway" target="_blank" rel="noopener">Glama MCP connector ↗</a><a class="btn" href="https://github.com/ijgc1020/ultrathink-labs-hub" target="_blank" rel="noopener">Examples &amp; workflows ↗</a></div>${clientCfgs}${toolsList}<div class="row">${links}</div></section>`;
  const panels = new Map([['/gpsr-recall-checker', recall], ['/eu-vat-vies-checker', vat], ['/us-hts-tariff-checker', tariff], ['/mcp-tools-directory', api]]);
  const selected = panels.get(route) || recall;
  return [selected, ...[...panels.values()].filter((panel) => panel !== selected)].join('');
}
