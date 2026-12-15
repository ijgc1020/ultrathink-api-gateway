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
.connect code{overflow-wrap:anywhere;white-space:normal;user-select:all}
.connect .label{font:600 12px/1.5 var(--f-mono);color:var(--mut);letter-spacing:.05em;text-transform:uppercase}
.connect .install{display:inline-block;color:var(--acc-fg);background:var(--acc);text-decoration:none;border-radius:7px;padding:12px 17px;font-weight:600}
.connect .install:hover{filter:brightness(.92)}
.connect a:focus-visible{outline:3px solid var(--acc);outline-offset:4px}
@media(prefers-reduced-motion:no-preference){.connect .install{transition:filter .16s ease,transform .16s ease}.connect .install:active{transform:translateY(1px)}}
@media(max-width:630px){.connect section{grid-template-columns:1fr;gap:6px;padding:24px 0}.connect nav{column-gap:14px}}
`;

export function renderIntegrationsHtml(origin) {
  return renderPage({
    origin, canonical: `${origin}/integrations`,
    title: 'Ultrathink Data for Chrome, Shopify, n8n and Apify',
    desc: 'Audit a page in Chrome, screen a Shopify catalog or schedule recurring checks. Find downloads, setup instructions, pricing and support for Ultrathink Data.',
    extraCss: styles,
    bodyHtml: `<article class="connect">
      <div class="label">EuroCompliance Studio / Integrations</div>
      <h1>Where do you want to run a check?</h1>
      <p class="lede">Review one page in Chrome, screen a Shopify catalog or schedule recurring checks with n8n and Apify.</p>
      <nav aria-label="Integration guides"><a href="#chrome">Chrome</a><a href="#shopify">Shopify</a><a href="#n8n">n8n</a><a href="#apify">Apify</a><a href="#help">Support</a></nav>
      <section id="chrome"><div class="label">Chrome Web Store</div><div>
        <h2>GEO &amp; llms.txt SEO Auditor</h2>
        <p>Open a public page and click the extension to check headings, metadata and crawler access. Copy a report to share with an editor, export JSON for a workflow or draft an llms.txt file from the page’s links.</p>
        <p>Run the page audit without an account or API key. You can also <a href="/compare">compare two sites in Studio</a> from your browser.</p>
        <a class="install" href="https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj">View in Chrome Web Store</a>
      </div></section>
      <section id="shopify"><div class="label">Shopify</div><div>
        <h2>GEO &amp; Recall Shield</h2>
        <p>Enter a public storefront URL to check up to 25 products against recent US and French recall notices. Review potential matches against the original notices before taking action.</p>
        <p>Try the sample report or scan your own store. The scan leaves your catalog unchanged.</p>
        <a class="install" href="https://app.eurocompliancestudio.com/">Check a Shopify catalog</a>
      </div></section>
      <section id="n8n"><div class="label">Self-hosted n8n</div><div>
        <h2>Turn a one-off check into a workflow</h2>
        <p>Use 18 operations to compare stores, find procurement notices and check product recalls.</p>
        <p>Open <strong>Instance settings → Community nodes → Install</strong> and enter <code>n8n-nodes-ultrathink-data@2.1.1</code>. In the node picker, search for <strong>Ultrathink Data Intelligence</strong>. Save your direct gateway key in an n8n credential.</p>
        <p><a class="install" href="https://www.npmjs.com/package/n8n-nodes-ultrathink-data">View the node on npm</a></p>
        <a href="https://github.com/ijgc1020/n8n-nodes-ultrathink-data#try-a-store-comparison">Try a store comparison</a> · <a href="https://github.com/ijgc1020/n8n-nodes-ultrathink-data/releases/tag/v2.1.1">Download archive and checksum</a>
      </div></section>
      <section id="apify"><div class="label">Apify Store</div><div>
        <h2>Schedule a dataset delivery</h2>
        <p>Try the <a href="https://apify.com/ultrathink-labs/tender-feed-normalizer">tender feed audit</a> to separate usable rows from rejected records. For website history, compare distinct snapshots with the <a href="https://apify.com/ultrathink-labs/internet-archive-wayback-intel">Wayback lookup</a>.</p>
        <p>Check the start fee and per-result price on each listing. Set a spending limit and test a small sample before scheduling.</p>
        <p><a class="install" href="/actors">Find an Actor by task</a></p>
        <a href="/actors.json">Download the JSON catalog</a> · <a href="https://apify.com/ultrathink-labs">Current Store prices</a>
      </div></section>
      <section id="help"><div class="label">Support</div><div>
        <h2 id="sheets">Get help with a result</h2>
        <p>Open a <a href="https://github.com/ijgc1020/ultrathink-labs-hub/issues">public support issue</a> with the product name, version and a public example. Leave out credentials, personal data, private records and account details.</p>
        <p><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of service</a></p>
      </div></section>
    </article>`,
  });
}
