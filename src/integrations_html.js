import { renderPage } from './ssr_kit.js';

const styles = `
.connect{max-width:970px;margin:clamp(24px,6vw,68px) auto 48px}
.connect h1{font:500 clamp(34px,5vw,60px)/1.04 var(--f-serif);letter-spacing:-.035em;margin:16px 0}
.connect h2{font-size:22px;letter-spacing:-.025em;line-height:1.22;margin:0 0 10px}
.connect .lede{max-width:62ch;font-size:18px;color:var(--fg-2);line-height:1.55}
.connect a{color:var(--acc);text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
.connect nav{display:flex;gap:6px 20px;flex-wrap:wrap;margin:25px 0}
.connect nav a{padding:9px 0}
.connect section{scroll-margin-top:95px;display:grid;grid-template-columns:minmax(165px,1fr) minmax(0,2.4fr);gap:18px;padding:30px 0;border-top:1px solid var(--line-hi)}
.connect p{margin:0 0 12px;line-height:1.6}
.connect .label{font:600 12px/1.5 var(--f-mono);color:var(--mut);letter-spacing:.05em;text-transform:uppercase}
.connect .formula{border-left:3px solid var(--acc);background:var(--surf-2);padding:14px 16px;margin:14px 0 18px;overflow-wrap:anywhere}
.connect code{white-space:normal;overflow-wrap:anywhere}
.connect .install{display:inline-block;color:var(--acc-fg);background:var(--acc);text-decoration:none;border-radius:7px;padding:12px 17px;font-weight:600}
.connect .install:hover{filter:brightness(.92)}
@media(max-width:630px){.connect section{grid-template-columns:1fr;gap:6px;padding:24px 0}.connect nav{column-gap:14px}}
`;

export function renderIntegrationsHtml(origin) {
  return renderPage({
    origin, canonical: `${origin}/integrations`,
    title: 'Ultrathink Data for Sheets, Chrome, n8n and Apify',
    desc: 'Check a storefront, copy a report or run a recurring workflow. Find formula examples, installation files, pricing and support for Ultrathink Data.',
    extraCss: styles,
    bodyHtml: `<article class="connect">
      <div class="label">EuroCompliance Studio / Integrations</div>
      <h1>Where do you want to run a check?</h1>
      <p class="lede">Review one page in Chrome, compare stores in Sheets or schedule recurring checks with n8n and Apify.</p>
      <nav aria-label="Integration guides"><a href="#sheets">Google Sheets</a><a href="#chrome">Chrome</a><a href="#n8n">n8n</a><a href="#apify">Apify</a><a href="#help">Support</a></nav>
      <section id="sheets"><div class="label">Google Sheets · Preview</div><div>
        <h2>Ultrathink Data for Sheets</h2>
        <p>Check a public store, list products or look up jobs, headlines and SEC filings. The add-on includes seven formulas. For a first check, enter a public storefront URL in A2 and paste this formula in B2.</p>
        <div class="formula"><code>=ULTRATHINK_UCP(A2)</code></div>
        <p>Keep B2 through H3 empty for the result. A blank score with an unverified signal means a check was incomplete. Retry before comparing stores.</p>
        <p>With the add-on installed, open <strong>Extensions → Ultrathink Data → Formulas and connection</strong>. Select <strong>Add example sheet</strong> from the add-on menu to see all seven formulas as plain text.</p>
        <p>Formulas send their arguments to the gateway. Use public data only. A saved key connects one spreadsheet at a time. Editors can use the owner’s quota. <a href="/privacy#sheets">How Sheets data is handled</a></p>
      </div></section>
      <section id="chrome"><div class="label">Chrome Web Store</div><div>
        <h2>GEO &amp; llms.txt SEO Auditor</h2>
        <p>Open the popup on a public page and expand Page signals to inspect headings, metadata and crawler access. Copy a Markdown summary for an editor or export JSON for a workflow. Review the suggested links before publishing an llms.txt file.</p>
        <p>Install the live extension from the Chrome Web Store, or <a href="/compare">compare two public sites in Studio</a> without installing anything.</p>
        <a class="install" href="https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj">Install Chrome extension</a>
      </div></section>
      <section id="n8n"><div class="label">Self-hosted n8n</div><div>
        <h2>Turn a one-off check into a workflow</h2>
        <p>Use 18 operations for store comparisons, procurement notices, product recalls and other public records. The release includes an installable archive and a SHA-256 checksum. Use a direct gateway credential for the node. Keep it outside your workflow JSON.</p>
        <a class="install" href="https://github.com/ijgc1020/n8n-nodes-ultrathink-data/releases/tag/v2.1.0">Get n8n version 2.1.0</a>
      </div></section>
      <section id="apify"><div class="label">Apify Store</div><div>
        <h2>Schedule a dataset delivery</h2>
        <p>Try the <a href="https://apify.com/ultrathink-labs/tender-feed-normalizer">tender feed audit</a> to separate usable rows from rejected records. For website history, compare distinct snapshots with the <a href="https://apify.com/ultrathink-labs/internet-archive-wayback-intel">Wayback lookup</a>.</p>
        <p>Check the start fee and per-result price on each listing. Set a spending limit and test a small sample before scheduling.</p>
        <a class="install" href="https://apify.com/ultrathink-labs">Browse all Actors and prices</a>
      </div></section>
      <section id="help"><div class="label">Support</div><div>
        <h2>Get help with a result</h2>
        <p>Open a <a href="https://github.com/ijgc1020/ultrathink-labs-hub/issues">public support issue</a> with the product name, version and a public example. Leave out credentials, personal data, private records and account details.</p>
        <p><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of service</a></p>
      </div></section>
    </article>`,
  });
}
