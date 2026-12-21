import { renderPage } from './ssr_kit.js';
import { SEC_EXPORT_CMD, SEC_EXPORT_URL } from './x402_pages.js';
import { escHtml } from './utils.js';

const styles = `
.connect{max-width:970px;margin:clamp(24px,6vw,68px) auto 48px}
.connect h1{font:500 clamp(34px,5vw,60px)/1.04 var(--f-serif);letter-spacing:-.035em;margin:16px 0}
.connect h2{font-size:22px;letter-spacing:-.025em;line-height:1.22;margin:0 0 10px}
.connect .lede{max-width:62ch;font-size:18px;color:var(--fg-2);line-height:1.55}
.connect a{color:var(--acc);text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
.connect nav{display:flex;gap:6px 20px;flex-wrap:wrap;margin:25px 0}
.connect nav a{display:inline-flex;align-items:center;min-height:44px;padding:9px 0}
.connect section{scroll-margin-top:calc(var(--nav-h) + 12px);display:grid;grid-template-columns:minmax(165px,1fr) minmax(0,2.4fr);gap:18px;padding:30px 0;border-top:1px solid var(--line-hi)}
.connect p{margin:0 0 12px;line-height:1.6}
.connect code{overflow-wrap:anywhere;white-space:normal;user-select:all}
.connect .label{font:600 12px/1.5 var(--f-mono);color:var(--mut);letter-spacing:.05em;text-transform:uppercase}
.connect .install{display:inline-block;color:var(--acc-fg);background:var(--acc);text-decoration:none;border-radius:7px;padding:12px 17px;font-weight:600}
.connect .install:hover{filter:brightness(.92)}
.connect a:focus-visible{outline:3px solid var(--acc);outline-offset:4px}
@media(prefers-reduced-motion:no-preference){.connect .install{transition:filter .16s ease,transform .16s ease}.connect .install:active{transform:translateY(1px)}}
@media(max-width:630px){.connect section{grid-template-columns:1fr;gap:6px;padding:28px 0;scroll-margin-top:calc(var(--nav-h) + 12px)}.connect nav{column-gap:14px}}
`;

export function renderIntegrationsHtml(origin) {
  const title = 'Ultrathink Data for SEC research, MCP, Google Sheets, Chrome, Shopify, n8n and Apify';
  const desc = 'Export SEC transactions, connect 41 remote MCP tools, query from Google Sheets, audit a page in Chrome, screen a Shopify catalog or schedule n8n and Apify workflows.';
  return renderPage({
    origin, canonical: `${origin}/integrations`, activeNav: 'integrations',
    title, desc,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'CollectionPage',
      name: title, description: desc, url: `${origin}/integrations`,
      publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: origin },
    },
    extraCss: styles,
    bodyHtml: `<article class="connect">
      <div class="label">EuroCompliance Studio / Integrations</div>
      <h1>Where do you want to run a check?</h1>
      <p class="lede">Review SEC transactions in a spreadsheet, check a storefront or schedule a recurring workflow.</p>
      <nav aria-label="Integration guides"><a href="#sec">SEC filings</a><a href="#mcp">MCP &amp; CLI</a><a href="#sheets">Google Sheets</a><a href="#chrome">Chrome</a><a href="#shopify">Shopify</a><a href="#n8n">n8n</a><a href="#apify">Apify</a><a href="#help">Support</a></nav>
      <section id="sec"><div class="label">Decision Desk</div><div>
        <h2>Export SEC transactions with filing links</h2>
        <p>Choose a ticker and select Preview to inspect up to five recent filings for free. When the sample contains transactions, select Download CSV. Each row links to its source. Review partial coverage and amendments before adding up trades.</p>
        <p><a class="install" href="${SEC_EXPORT_URL}">Open the free SEC preview</a></p>
        <details><summary>Convert a saved result offline</summary>
          <p>Install <a href="https://www.npmjs.com/package/ultrathink-decision-desk">ultrathink-decision-desk@1.7.2</a> (<a href="https://github.com/ijgc1020/ultrathink-decision-desk">GitHub source</a>, 1.5 or later). Save the <a href="https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA&amp;limit=5">NVDA JSON response</a> as <code>nvda.json</code> without reordering its fields.</p>
          <p>In a shell with input redirection, run <code>${escHtml(SEC_EXPORT_CMD)}</code> and check the exit status before importing the file.</p>
        </details>
      </div></section>
      <section id="mcp"><div class="label">Remote MCP &amp; CLI · v1.7.2</div><div>
        <h2>Connect 41 read-only MCP tools (or scoped 1–21 tool verticals)</h2>
        <p>Point Claude Code, Cursor, VS Code, Codex, or any Streamable HTTP MCP client to <code>https://api.eurocompliancestudio.com/mcp/desk</code> (5 flagship Decision Desk tools, ~900 schema tokens) or <code>https://api.eurocompliancestudio.com/mcp</code> (all 41 tools). Scoped verticals: <code>/mcp/desk</code>, <code>/mcp/sec</code>, <code>/mcp/markets</code>, <code>/mcp/crypto</code>, <code>/mcp/eu</code>, <code>/mcp/web</code>.</p>
        <p>For stdio MCP and headless scripts, install <code>ultrathink-decision-desk@1.7.2</code>: <code>npx -y ultrathink-decision-desk equity NVDA --free --json</code>. Access beyond the free 5-asset sandbox works immediately with keyless x402/MPP USDC ($0.015–$0.05/call) or a Direct Pro key (RapidAPI keys apply on <code>*.p.rapidapi.com</code> only, not in direct <code>X-API-Key</code>).</p>
        <p><a class="install" href="/mcp-tools-directory">Browse all 41 MCP tools &amp; 1-click installs</a></p>
        <a href="https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge">What Agents Buy (Grade A) ↗</a> · <a href="https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway">Glama MCP connector ↗</a> · <a href="/.well-known/mcp/server-card.json">SEP-1649 Server Card</a> · <a href="https://www.npmjs.com/package/ultrathink-decision-desk">npm CLI 1.7.2 ↗</a>
      </div></section>
      <section id="sheets"><div class="label">Google Sheets</div><div>
        <h2>Pull live compliance, tariff, and SEC data into Google Sheets</h2>
        <p>Import source-linked SEC CSV files from the <a href="${SEC_EXPORT_URL}">free SEC preview</a> directly via <strong>File → Import</strong>, or fetch live public JSON endpoints from Google Apps Script using <code>UrlFetchApp.fetch("https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA")</code>.</p>
        <p>For higher limits, use keyless x402 USDC calls from your backend or subscribe on RapidAPI and call the <code>*.p.rapidapi.com</code> proxy host with your RapidAPI key (do not paste a RapidAPI key into the direct gateway <code>X-API-Key</code> header). See our <a href="/privacy#sheets">Sheets privacy commitment</a>.</p>
        <p><a class="install" href="/openapi.json">Inspect all 50 REST endpoints</a></p>
      </div></section>
      <section id="chrome"><div class="label">Chrome Web Store · v1.3.0</div><div>
        <h2>GEO &amp; llms.txt SEO Auditor</h2>
        <p>Open a public page and click the v1.3.0 extension to check headings, metadata and crawler access. Copy a report to share with an editor, export JSON for a workflow or draft an llms.txt file from the page’s links.</p>
        <p>Run the page audit without an account or API key. You can also <a href="/compare">compare two sites in Studio</a> from your browser.</p>
        <a class="install" href="https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj">View in Chrome Web Store</a>
      </div></section>
      <section id="shopify"><div class="label">Shopify App Store</div><div>
        <h2>GEO &amp; Recall Shield</h2>
        <p>Enter a public storefront URL to check up to 25 products against recent US and French recall notices. Review potential matches against the original notices before taking action.</p>
        <p>Try the sample report or scan your own store. The scan leaves your catalog unchanged.</p>
        <a class="install" href="https://app.eurocompliancestudio.com/">Check a Shopify catalog</a>
      </div></section>
      <section id="n8n"><div class="label">Self-hosted n8n · v2.3.0</div><div>
        <h2>Turn a one-off check into a workflow</h2>
        <p>Use 18 operations to compare stores, find procurement notices and check product recalls.</p>
        <p>Open <strong>Instance settings → Community nodes → Install</strong> and enter <code>n8n-nodes-ultrathink-data@2.3.0</code>. Choose <strong>Ultrathink Public Data</strong> and run <strong>Get the UCP Benchmark</strong> without a key. Check the observation date and skip rows marked <code>partial</code> when ranking brands. Use public inputs only.</p>
        <p>For your own gateway or key, keep using <strong>Ultrathink Data Intelligence</strong> with an n8n credential.</p>
        <p><a class="install" href="https://www.npmjs.com/package/n8n-nodes-ultrathink-data">View the node on npm</a></p>
        <a href="https://github.com/ijgc1020/n8n-nodes-ultrathink-data#first-run-without-a-key">Run the public benchmark</a> · <a href="https://github.com/ijgc1020/n8n-nodes-ultrathink-data/releases/tag/v2.3.0">Download archive and checksum</a>
      </div></section>
      <section id="apify"><div class="label">Apify Store</div><div>
        <h2>Schedule a dataset delivery</h2>
        <p>Try the <a href="https://apify.com/ultrathink-labs/tender-feed-normalizer">tender feed audit</a> to separate usable rows from rejected records. For website history, compare distinct snapshots with the <a href="https://apify.com/ultrathink-labs/internet-archive-wayback-intel">Wayback lookup</a>.</p>
        <p>Check the start fee and per-result price on each listing. Set a spending limit and test a small sample before scheduling.</p>
        <p><a class="install" href="/actors">Find an Actor by task</a></p>
        <a href="/actors.json">Download the JSON catalog</a> · <a href="https://apify.com/ultrathink-labs">Current Store prices</a>
      </div></section>
      <section id="help"><div class="label">Support</div><div>
        <h2>Get help with a result</h2>
        <p>Open a <a href="https://github.com/ijgc1020/ultrathink-labs-hub/issues">public support issue</a> with the product name, version and a public example. Leave out credentials, personal data, private records and account details.</p>
        <p><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of service</a></p>
      </div></section>
    </article>`,
  });
}
