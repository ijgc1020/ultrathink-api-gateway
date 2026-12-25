/** Build-time static HTML & PHP templates externalized to assets/_internal/{legal.json,integrations.json,woo_plugin.php}. */

import { indexPath, wooProfile } from '../src/commerce_profiles.js';
import { SEC_EXPORT_CMD, SEC_EXPORT_URL } from '../src/x402_pages.js';
import { DEFAULT_POLAR_CHECKOUT_URL, DEFAULT_PRO_CHECKOUT_URL, escHtml } from '../src/utils.js';

export const LEGAL_PAGES_DATA = {
  privacy: {
    path: '/privacy',
    title: 'Privacy Policy — Ultrathink Labs & EuroCompliance Studio',
    desc: 'How EuroCompliance Studio, Ultrathink Data for Sheets, the Chrome auditor, the Edge API and Shopify tools process data.',
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Privacy Policy</span></nav><article class="prose"><h1>Privacy Policy</h1><p class="mut">Updated December 24, 2026 · Ultrathink Labs (Ian G.)</p>
<div class="card"><strong>Zero-Storage Commitment for uploaded documents</strong><br> EuroCompliance Studio, the <em>GEO &amp; llms.txt SEO Auditor</em> Chrome Extension, our Shopify GEO &amp; Recall Shield app, and the Ultrathink Edge Data API are engineered for <strong>stateless processing</strong>. We do <strong>not</strong> store, sell, log, or train AI models on uploaded XML invoices, GeoJSON plot polygons, scanned web pages, or merchant product catalogs.</div>
<h2>1. Chrome Extension (GEO &amp; llms.txt SEO Auditor)</h2>
<p>When you open the extension on a page, Chrome gives it temporary access to that tab. The popup inspects headings, metadata, links and structured data locally. It requests five files from the same site without cookies to check crawler rules, the sitemap, llms.txt and two discovery manifests.</p>
<p>The popup holds your report until you close it. Copying a report or a draft puts it on your clipboard. Opening a Studio scorecard or comparison sends the hostname to EuroCompliance Studio. Visiting those links is optional.</p>
<p>Version 1.3 clears the old activation flag from Chrome storage. Optional verification sends your direct key over HTTPS to <code>api.eurocompliancestudio.com/v1/auth-check</code>. The popup does not save the key or the verification result to disk.</p>
<h2 id="sheets">2. Ultrathink Data for Sheets</h2>
<p>The add-on uses the current spreadsheet to show a sidebar, check the spreadsheet locale and identify the file connected to a key. It adds a new sheet of plain-text examples only when you choose that action. It does not request access to other Drive files.</p>
<p>Formulas send their arguments, including referenced cell values, to <code>api.eurocompliancestudio.com</code> over HTTPS. The gateway uses these inputs to request the public records or pages you select. The relevant site or data provider may receive the search terms, public identifiers or URLs needed for that lookup. Use public inputs only. The add-on does not send the whole spreadsheet.</p>
<p>Google Apps Script can cache complete results for up to ten minutes. Clearing the cache makes earlier results unavailable to new requests. Re-enter the formula to refresh the displayed values. Anyone with access to the sheet may see its results. Delete the output cells to remove them from the current sheet.</p>
<p>If you connect a direct key, Apps Script stores it in your user properties with a fingerprint of the selected spreadsheet. The add-on sends the key only to the gateway for verification and connected queries. Editors can trigger formulas that use the owner’s quota. Choose <strong>Remove saved key</strong> in the sidebar to remove the connection. To revoke add-on access, use your Google Account’s third-party connections settings.</p>
<p><a href="/contact">Contact support</a> · <a href="/impressum">Impressum</a></p>
<h2>3. EuroCompliance Studio &amp; Edge API Gateway</h2>
<ul><li><strong>Stateless Edge Validation:</strong> E-Invoice XML (XRechnung / ZUGFeRD / Factur-X) and EUDR GeoJSON payloads are validated in volatile Cloudflare Worker memory and immediately discarded.</li><li><strong>No Databases or File Retention:</strong> Zero invoice PDFs, XML documents, IBANs, or GeoJSON files are written to disk, KV, R2, or third-party storage.</li><li><strong>Public Registry Queries:</strong> Cross-nation endpoints query official public government APIs (EU TED, TWSE, USITC, UK HMRC, INSEE/BODACC, BOE, EMA CTIS, CPSC, RappelConso).</li></ul>
<h2>4. Payments &amp; Billing Processors</h2><p>Commercial subscriptions and app plans are processed exclusively by <strong>Polar.sh (Merchant of Record)</strong>, <strong>RapidAPI</strong>, <strong>Apify</strong>, <strong>Shopify Billing</strong>, or <strong>Stripe</strong>. Direct Pro Polar license keys are validated over HTTPS against Polar’s public license-validation API using salted SHA-256 digests for short-lived edge caching; Ultrathink Labs never sees or stores payment card details.</p>
<h2>5. GDPR / DSGVO &amp; Contact</h2><p>For a private inquiry, use your billing provider’s support channel or request a private reply through <a href="/contact">Ultrathink support</a>. Keep personal records, privacy requests and billing details out of public issues. Manage subscriptions directly in the billing portal.</p></article>`,
  },
  terms: {
    path: '/terms',
    title: 'Terms of Service — Ultrathink Labs & EuroCompliance Studio',
    desc: 'Terms of Service for EuroCompliance Studio, Ultrathink Edge Data APIs, Chrome Extension, Apify Actors, and Shopify GEO & Recall Shield.',
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Terms of Service</span></nav><article class="prose"><h1>Terms of Service</h1><p class="mut">Effective Date: December 1, 2026 · Provider: Ultrathink Labs</p>
<h2>1. Scope of Automated Diagnostics</h2><p>EuroCompliance Studio, Ultrathink Edge Data APIs, our Chrome Extension, Apify Actors, and Shopify tools provide deterministic automated pre-flight checks, format conversions, and public-registry normalization. Outputs do <strong>not</strong> constitute legal, tax, customs, or regulatory advice; users remain responsible for official filings with tax authorities, customs agencies, or EU TRACES-NT.</p>
<h2>2. Acceptable Use</h2><p>You agree not to abuse rate limits, attempt SSRF against private networks, bypass access controls, or resell personal data in violation of GDPR/DSGVO or official open-data licenses.</p>
<h2>3. Pro Subscriptions &amp; Refunds</h2><p>Pro subscriptions billed via Polar.sh (Merchant of Record), RapidAPI, Apify, Shopify, or Stripe may be canceled anytime from the respective billing portal before the next renewal date.</p>
<h2>4. Disclaimer &amp; Liability</h2><p>Software and APIs are provided "AS IS" without warranty of uninterrupted upstream portal availability. Aggregate liability is limited to fees paid in the prior 30 days.</p>
<p><a href="/contact">Contact &amp; Support</a> · <a href="/impressum">Impressum</a> · <a href="/accessibility">Accessibility</a></p></article>`,
  },
  contact: {
    path: '/contact',
    title: 'Contact & Support — Ultrathink Labs & EuroCompliance Studio',
    desc: 'Support, security disclosure, API integration help, and billing contact channels for EuroCompliance Studio and Ultrathink Labs.',
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Contact</span></nav><article class="prose"><h1>Contact &amp; Support</h1><p class="mut">Ultrathink Labs · EuroCompliance Studio &amp; Edge Data APIs</p>
<div class="card"><strong>Fastest route for technical questions &amp; bug reports</strong><br>Include the product name, version, and a reproducible public example. Never post API keys, credentials, personal data, or private customer records in public issues.</div>
<h2>1. Technical Support &amp; Feature Requests</h2>
<ul>
  <li><strong>Public Issue Tracker:</strong> <a href="https://github.com/ijgc1020/ultrathink-labs-hub/issues" rel="noopener">github.com/ijgc1020/ultrathink-labs-hub/issues</a></li>
  <li><strong>Integration Guides &amp; Self-Help:</strong> <a href="/integrations#help">Integration guides &amp; troubleshooting</a></li>
  <li><strong>API &amp; MCP Discovery:</strong> <a href="/mcp-tools-directory">41 MCP Tools</a> · <a href="/openapi.json">OpenAPI 3.1</a> · <a href="/.well-known/x402">x402 / Tempo MPP Catalog</a></li>
</ul>
<h2>2. Security &amp; Vulnerability Disclosure</h2>
<p>Report security vulnerabilities privately via <a href="mailto:security@eurocompliancestudio.com">security@eurocompliancestudio.com</a> or our <a href="https://github.com/ijgc1020/ultrathink-api-gateway/security/policy" rel="noopener">GitHub Security Policy</a> (see <a href="/.well-known/security.txt">/.well-known/security.txt</a>).</p>
<h2>3. Billing &amp; Subscriptions</h2>
<p>Manage commercial subscriptions directly through the billing portal where you subscribed (Polar.sh Customer Portal, RapidAPI, Apify, Shopify Billing, or Stripe). Pay-per-call x402 and Tempo MPP calls settle on-chain without accounts or recurring subscriptions.</p>
<p><a href="/impressum">Impressum / Legal Notice</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a> · <a href="/accessibility">Accessibility Statement</a></p></article>`,
  },
  impressum: {
    path: '/impressum',
    title: 'Impressum / Legal Notice — Ultrathink Labs & EuroCompliance Studio',
    desc: 'Provider identification, editorial responsibility, and legal disclosures for EuroCompliance Studio and Ultrathink Labs.',
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Impressum</span></nav><article class="prose"><h1>Impressum / Legal Notice</h1><p class="mut">Information &amp; Operator Identification · EuroCompliance Studio</p>
<div class="card"><strong>Service Operator</strong><br>Ultrathink Labs (Ian G.)<br>Web: <a href="__ORIGIN__/">eurocompliancestudio.com</a> · API: <code>api.eurocompliancestudio.com</code><br>Security &amp; Legal Contact: <a href="mailto:security@eurocompliancestudio.com">security@eurocompliancestudio.com</a></div>
<h2>1. Editorial &amp; Technical Responsibility</h2>
<p>EuroCompliance Studio, the Ultrathink Edge Data Gateway, and associated open-source developer tools are published and maintained by Ultrathink Labs. Source repositories and release histories are published at <a href="https://github.com/ijgc1020/ultrathink-api-gateway" rel="noopener">github.com/ijgc1020/ultrathink-api-gateway</a>.</p>
<h2>2. Scope of Information</h2>
<p>All compliance validators, tariff estimates, and registry lookups are automated technical pre-flight utilities intended for developer and analyst review. They do not constitute legal, tax, customs, or regulatory advice. Verify official filings directly with the competent authority.</p>
<h2>3. Liability for External Links &amp; Public Data Sources</h2>
<p>This service queries and links to official third-party public registries (including USITC, SEC EDGAR, EU TED, INSEE/BODACC, CPSC, and RappelConso). Responsibility for the content and availability of external sources rests solely with their respective operators.</p>
<p><a href="/contact">Contact</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a> · <a href="/accessibility">Accessibility Statement</a></p></article>`,
  },
  accessibility: {
    path: '/accessibility',
    title: 'Accessibility Statement (WCAG 2.1 AA / EU EAA / BFSG) — EuroCompliance Studio',
    desc: 'Accessibility statement, keyboard navigation, contrast standards, and feedback channels for EuroCompliance Studio.',
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Accessibility</span></nav><article class="prose"><h1>Accessibility Statement</h1><p class="mut">Updated December 24, 2026 · Aligned with WCAG 2.1 Level AA, EN 301 549 &amp; EU EAA / German BFSG</p>
<div class="card"><strong>Commitment to Accessible Compliance Tools</strong><br>EuroCompliance Studio is designed to be usable with keyboards, screen readers, zoom, light/dark color schemes, and reduced-motion preferences without requiring client-side frameworks or logins.</div>
<h2>1. Built-In Accessibility Measures</h2>
<ul>
  <li><strong>Semantic Landmarks:</strong> Every page includes a skip-to-main-content link, structured <code>&lt;header&gt;</code>, <code>&lt;nav&gt;</code>, <code>&lt;main&gt;</code>, and <code>&lt;footer&gt;</code> landmarks, and hierarchical headings.</li>
  <li><strong>Keyboard Operation:</strong> All interactive tools, dialogs, and the quick switcher (<code>Ctrl+K</code> / <code>⌘K</code>) support full keyboard navigation with visible focus indicators and <code>Escape</code> dismissal.</li>
  <li><strong>Motion &amp; Contrast:</strong> Respects <code>prefers-reduced-motion: reduce</code> and <code>prefers-color-scheme</code>, with accessible touch target sizing on mobile viewports.</li>
  <li><strong>Machine-Readable Alternatives:</strong> Core pages also serve clean Markdown via <code>Accept: text/markdown</code> and structured JSON via <code>/openapi.json</code> and MCP.</li>
</ul>
<h2>2. Known Limitations &amp; Ongoing Review</h2>
<p>Automated checks cannot substitute for manual assistive-technology testing on every browser/screen-reader combination. Third-party external registry documents linked from results are maintained by their respective public authorities.</p>
<h2>3. Accessibility Feedback</h2>
<p>If you encounter an accessibility barrier on EuroCompliance Studio, please report it via <a href="/contact">our contact page</a> or <a href="mailto:security@eurocompliancestudio.com">security@eurocompliancestudio.com</a> with the page URL and a short description of the issue.</p>
<p><a href="/bfsg-statement-generator">Try the free EU BFSG Accessibility Statement Generator</a> · <a href="/impressum">Impressum</a> · <a href="/privacy">Privacy Policy</a></p></article>`,
  },
};

export const INTEGRATIONS_PAGE_DATA = {
  title: 'Ultrathink Data for SEC research, MCP, Google Sheets, Chrome, Shopify, n8n and Apify',
  desc: 'Export SEC transactions, connect 41 remote MCP tools, query from Google Sheets, audit a page in Chrome, screen a Shopify catalog or schedule n8n and Apify workflows.',
  styles: `.connect{max-width:970px;margin:clamp(24px,6vw,68px) auto 48px}.connect h1{font:500 clamp(34px,5vw,60px)/1.04 var(--f-serif);letter-spacing:-.035em;margin:16px 0}.connect h2{font-size:22px;letter-spacing:-.025em;line-height:1.22;margin:0 0 10px}.connect .lede{max-width:62ch;font-size:18px;color:var(--fg-2);line-height:1.55}.connect a{color:var(--acc);text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}.connect nav{display:flex;gap:6px 20px;flex-wrap:wrap;margin:25px 0}.connect nav a{display:inline-flex;align-items:center;min-height:44px;padding:9px 0}.connect section{scroll-margin-top:calc(var(--nav-h) + 12px);display:grid;grid-template-columns:minmax(165px,1fr) minmax(0,2.4fr);gap:18px;padding:30px 0;border-top:1px solid var(--line-hi)}.connect p{margin:0 0 12px;line-height:1.6}.connect code{overflow-wrap:anywhere;white-space:normal;user-select:all}.connect .label{font:600 12px/1.5 var(--f-mono);color:var(--mut);letter-spacing:.05em;text-transform:uppercase}.connect .install{display:inline-block;color:var(--acc-fg);background:var(--acc);text-decoration:none;border-radius:7px;padding:12px 17px;font-weight:600}.connect .install:hover{filter:brightness(.92)}.connect a:focus-visible{outline:3px solid var(--acc);outline-offset:4px}@media(prefers-reduced-motion:no-preference){.connect .install{transition:filter .16s ease,transform .16s ease}.connect .install:active{transform:translateY(1px)}}@media(max-width:630px){.connect section{grid-template-columns:1fr;gap:6px;padding:28px 0;scroll-margin-top:calc(var(--nav-h) + 12px)}.connect nav{column-gap:14px}}`,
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
          <p>Install <a href="https://www.npmjs.com/package/ultrathink-decision-desk">ultrathink-decision-desk@1.7.4</a> (<a href="https://github.com/ijgc1020/ultrathink-decision-desk">GitHub source</a>, 1.5 or later). Save the <a href="https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA&amp;limit=5">NVDA JSON response</a> as <code>nvda.json</code> without reordering its fields.</p>
          <p>In a shell with input redirection, run <code>${escHtml(SEC_EXPORT_CMD)}</code> and check the exit status before importing the file.</p>
        </details>
      </div></section>
      <section id="mcp"><div class="label">Remote MCP &amp; CLI · v1.7.4</div><div>
        <h2>Connect 41 read-only MCP tools (or scoped 1–21 tool verticals)</h2>
        <p>Point Claude Code, Cursor, VS Code, Codex, or any Streamable HTTP MCP client to <code>https://api.eurocompliancestudio.com/mcp/desk</code> (5 flagship Decision Desk tools, ~900 schema tokens) or <code>https://api.eurocompliancestudio.com/mcp</code> (all 41 tools). Scoped verticals: <code>/mcp/desk</code>, <code>/mcp/sec</code>, <code>/mcp/markets</code>, <code>/mcp/crypto</code>, <code>/mcp/eu</code>, <code>/mcp/web</code>.</p>
        <p>For stdio MCP and headless scripts, install <code>ultrathink-decision-desk@1.7.4</code>: <code>npx -y ultrathink-decision-desk equity NVDA --free --json</code>. Access beyond the free 5-asset sandbox works immediately with keyless x402/MPP USDC ($0.015–$0.05/call) or a <a href="${DEFAULT_POLAR_CHECKOUT_URL}" target="_blank" rel="noopener">Direct Pro ($9/mo via Polar)</a> license key in <code>X-API-Key</code> or <code>X-Polar-License-Key</code> (<a href="${DEFAULT_PRO_CHECKOUT_URL}" target="_blank" rel="noopener">RapidAPI</a> keys apply on <code>*.p.rapidapi.com</code> only).</p>
        <p><a class="install" href="/mcp-tools-directory">Browse all 41 MCP tools &amp; 1-click installs</a></p>
        <a href="https://whatagentsbuy.com/s/api.eurocompliancestudio.com?utm_source=badge">What Agents Buy (Grade A) ↗</a> · <a href="https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway">Glama MCP connector ↗</a> · <a href="/.well-known/mcp/server-card.json">SEP-1649 Server Card</a> · <a href="https://www.npmjs.com/package/ultrathink-decision-desk">npm CLI 1.7.4 ↗</a>
      </div></section>
      <section id="sheets"><div class="label">Google Sheets</div><div>
        <h2>Pull live compliance, tariff, and SEC data into Google Sheets</h2>
        <p>Import source-linked SEC CSV files from the <a href="${SEC_EXPORT_URL}">free SEC preview</a> directly via <strong>File → Import</strong>, or fetch live public JSON endpoints from Google Apps Script using <code>UrlFetchApp.fetch("https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=NVDA")</code>.</p>
        <p>For higher limits, use a <a href="${DEFAULT_POLAR_CHECKOUT_URL}" target="_blank" rel="noopener">Direct Pro ($9/mo via Polar)</a> license key in <code>X-API-Key</code>, keyless x402/MPP USDC calls from your backend, or subscribe on <a href="${DEFAULT_PRO_CHECKOUT_URL}" target="_blank" rel="noopener">RapidAPI</a> and call the <code>*.p.rapidapi.com</code> proxy host. See our <a href="/privacy#sheets">Sheets privacy commitment</a>.</p>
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
        <p>Use 23 operations to compare stores, find procurement notices and check product recalls.</p>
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
};

export function generateWooPluginPhp() {
  const profile = JSON.stringify(wooProfile('https://store.example', true));
  return String.raw`<?php
/**
 * Plugin Name: Ultrathink Google UCP Catalog Discovery
 * Plugin URI: https://eurocompliancestudio.com/woocommerce-ucp-generator
 * Description: Publishes up to 50 visible product links, a UCP catalog profile, llms.txt and agents.md. No checkout or payment handler. Requires pretty permalinks and a public HTTPS store.
 * Version: 1.2.0
 * Author: Ultrathink Labs
 * License: MIT
 */
if (!defined('ABSPATH')) { exit; }

add_action('init', function () {
  $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
  $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
  $catalog = $path === '${indexPath}/products';
  if ((!$catalog && !in_array($path, ['/.well-known/ucp', '/llms.txt', '/agents.md'], true))
      || !in_array($method, ['GET','HEAD'], true) || !function_exists('wc_get_products')
      || !is_ssl() || is_user_logged_in() || '1' !== (string) get_option('blog_public', '1')
      || 'yes' === get_option('woocommerce_coming_soon', 'no')) { return; }

  $home = untrailingslashit(home_url());
  $base = $home . '${indexPath}';
  if (!preg_match('~^https://[a-z0-9.-]+$~iD', $home) || !get_option('permalink_structure')) { return; }
  $plain = static function ($text) {
    $single = preg_replace('/[\x00-\x1f\x7f\s]+/u', ' ', wp_strip_all_tags((string) $text));
    return trim(str_replace(['[',']','#','<','>'], '', $single ?? ''));
  };
  $site = $plain(get_bloginfo('name'));
  header('Cache-Control: no-store');
  header('X-Content-Type-Options: nosniff');
  if ($path === '/.well-known/ucp') {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    $doc = json_decode('${profile}');
    $doc->ucp->services->{'com.eurocompliancestudio.woocommerce'}[0]->endpoint = $base;
    if ($method === 'GET') echo wp_json_encode($doc, JSON_UNESCAPED_SLASHES);
    exit;
  }

  if ($path === '/llms.txt' || $catalog) {
    header($catalog ? 'Content-Type: application/json; charset=utf-8' : 'Content-Type: text/plain; charset=utf-8');
    if ($catalog) header('Access-Control-Allow-Origin: *');
    $index = '# ' . $site . "\n\n> Public WooCommerce catalog. Check the storefront for availability.\n\n";
    $index .= "## Discovery\n- [Catalog profile](" . $home . "/.well-known/ucp)\n- [Products](" . $base . "/products)\n- [Agent notes](" . $home . "/agents.md)\n";
    $rows = [];
    try {
      $products = wc_get_products(['status'=>'publish','visibility'=>'visible','limit'=>50]);
      if (!is_array($products)) throw new RuntimeException();
      foreach ($products as $product) {
        if (!is_object($product)) throw new RuntimeException();
        $id = $product->get_id();
        if ('publish' !== get_post_status($id) || '' !== get_post_field('post_password', $id)
            || 'visible' !== $product->get_catalog_visibility() || !$product->is_visible()) continue;
        $url = get_permalink($id);
        if (!is_string($url) || strpos($url, $home . '/') !== 0 || preg_match('/[\s<>()]/', $url)) continue;
        $name = $plain($product->get_name());
        if ($name !== '') $rows[] = ['id'=>$id, 'name'=>$name, 'permalink'=>$url];
        if (count($rows) >= 50) break;
      }
      $json = $catalog ? wp_json_encode($rows, JSON_UNESCAPED_SLASHES) : null;
      if ($json === false) throw new RuntimeException();
    } catch (Throwable $error) {
      http_response_code(503);
      if ($method === 'GET') echo $catalog ? '{"error":"Catalog unavailable"}' : "Product listing temporarily unavailable.\n";
      exit;
    }
    if ($method === 'HEAD') exit;
    if ($catalog) { echo $json; exit; }
    echo $index;
    if ($rows) echo "\n## Public products\n";
    foreach ($rows as $row) echo '- [' . $row['name'] . '](' . $row['permalink'] . ")\n";
    exit;
  }
  header('Content-Type: text/markdown; charset=utf-8');
  if ($method === 'GET') {
    echo '# ' . $site . "\n\n- [Catalog profile](" . $home . "/.well-known/ucp)\n- [Product index](" . $home . "/llms.txt)\n\n";
    echo "Read-only product discovery. Consult the store's terms and robots.txt. This profile provides no checkout or payment service.\n";
  }
  exit;
}, 99);
`;
}
