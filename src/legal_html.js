/** Static legal, contact, impressum & accessibility pages for GDPR, BFSG/EAA, Chrome Web Store & Shopify App Store compliance. */

import { renderPage } from './ssr_kit.js';

function webPageJsonLd(origin, path, name, description) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name,
    description,
    url: `${origin}${path}`,
    publisher: { '@type': 'Organization', name: 'Ultrathink Labs', url: origin },
  };
}

export function renderPrivacyHtml(origin) {
  const title = 'Privacy Policy — Ultrathink Labs & EuroCompliance Studio';
  const desc = 'How EuroCompliance Studio, Ultrathink Data for Sheets, the Chrome auditor, the Edge API and Shopify tools process data.';
  return renderPage({
    origin, canonical: `${origin}/privacy`,
    title, desc,
    jsonLd: webPageJsonLd(origin, '/privacy', title, desc),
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
<h2>4. Payments &amp; Billing Processors</h2><p>Commercial subscriptions and app plans are processed exclusively by <strong>RapidAPI</strong>, <strong>Apify</strong>, <strong>Shopify Billing</strong>, or <strong>Stripe</strong>. Ultrathink Labs never sees or stores payment card details.</p>
<h2>5. GDPR / DSGVO &amp; Contact</h2><p>For a private inquiry, use your billing provider’s support channel or request a private reply through <a href="/contact">Ultrathink support</a>. Keep personal records, privacy requests and billing details out of public issues. Manage subscriptions directly in the billing portal.</p></article>`,
  });
}

export function renderTermsHtml(origin) {
  const title = 'Terms of Service — Ultrathink Labs & EuroCompliance Studio';
  const desc = 'Terms of Service for EuroCompliance Studio, Ultrathink Edge Data APIs, Chrome Extension, Apify Actors, and Shopify GEO & Recall Shield.';
  return renderPage({
    origin, canonical: `${origin}/terms`,
    title, desc,
    jsonLd: webPageJsonLd(origin, '/terms', title, desc),
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Terms of Service</span></nav><article class="prose"><h1>Terms of Service</h1><p class="mut">Effective Date: December 1, 2026 · Provider: Ultrathink Labs</p>
<h2>1. Scope of Automated Diagnostics</h2><p>EuroCompliance Studio, Ultrathink Edge Data APIs, our Chrome Extension, Apify Actors, and Shopify tools provide deterministic automated pre-flight checks, format conversions, and public-registry normalization. Outputs do <strong>not</strong> constitute legal, tax, customs, or regulatory advice; users remain responsible for official filings with tax authorities, customs agencies, or EU TRACES-NT.</p>
<h2>2. Acceptable Use</h2><p>You agree not to abuse rate limits, attempt SSRF against private networks, bypass access controls, or resell personal data in violation of GDPR/DSGVO or official open-data licenses.</p>
<h2>3. Pro Subscriptions &amp; Refunds</h2><p>Pro subscriptions billed via RapidAPI, Apify, Shopify, or Stripe may be canceled anytime from the respective billing portal before the next renewal date.</p>
<h2>4. Disclaimer &amp; Liability</h2><p>Software and APIs are provided "AS IS" without warranty of uninterrupted upstream portal availability. Aggregate liability is limited to fees paid in the prior 30 days.</p>
<p><a href="/contact">Contact &amp; Support</a> · <a href="/impressum">Impressum</a> · <a href="/accessibility">Accessibility</a></p></article>`,
  });
}

export function renderContactHtml(origin) {
  const title = 'Contact & Support — Ultrathink Labs & EuroCompliance Studio';
  const desc = 'Support, security disclosure, API integration help, and billing contact channels for EuroCompliance Studio and Ultrathink Labs.';
  return renderPage({
    origin, canonical: `${origin}/contact`,
    title, desc,
    jsonLd: webPageJsonLd(origin, '/contact', title, desc),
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
<p>Manage commercial subscriptions directly through the billing portal where you subscribed (RapidAPI, Apify, Shopify Billing, or Stripe). Pay-per-call x402 and Tempo MPP calls settle on-chain without accounts or recurring subscriptions.</p>
<p><a href="/impressum">Impressum / Legal Notice</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a> · <a href="/accessibility">Accessibility Statement</a></p></article>`,
  });
}

export function renderImpressumHtml(origin) {
  const title = 'Impressum / Legal Notice — Ultrathink Labs & EuroCompliance Studio';
  const desc = 'Provider identification, editorial responsibility, and legal disclosures for EuroCompliance Studio and Ultrathink Labs.';
  return renderPage({
    origin, canonical: `${origin}/impressum`,
    title, desc,
    jsonLd: webPageJsonLd(origin, '/impressum', title, desc),
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Impressum</span></nav><article class="prose"><h1>Impressum / Legal Notice</h1><p class="mut">Information &amp; Operator Identification · EuroCompliance Studio</p>
<div class="card"><strong>Service Operator</strong><br>Ultrathink Labs (Ian G.)<br>Web: <a href="${origin}/">eurocompliancestudio.com</a> · API: <code>api.eurocompliancestudio.com</code><br>Security &amp; Legal Contact: <a href="mailto:security@eurocompliancestudio.com">security@eurocompliancestudio.com</a></div>
<h2>1. Editorial &amp; Technical Responsibility</h2>
<p>EuroCompliance Studio, the Ultrathink Edge Data Gateway, and associated open-source developer tools are published and maintained by Ultrathink Labs. Source repositories and release histories are published at <a href="https://github.com/ijgc1020/ultrathink-api-gateway" rel="noopener">github.com/ijgc1020/ultrathink-api-gateway</a>.</p>
<h2>2. Scope of Information</h2>
<p>All compliance validators, tariff estimates, and registry lookups are automated technical pre-flight utilities intended for developer and analyst review. They do not constitute legal, tax, customs, or regulatory advice. Verify official filings directly with the competent authority.</p>
<h2>3. Liability for External Links &amp; Public Data Sources</h2>
<p>This service queries and links to official third-party public registries (including USITC, SEC EDGAR, EU TED, INSEE/BODACC, CPSC, and RappelConso). Responsibility for the content and availability of external sources rests solely with their respective operators.</p>
<p><a href="/contact">Contact</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a> · <a href="/accessibility">Accessibility Statement</a></p></article>`,
  });
}

export function renderAccessibilityHtml(origin) {
  const title = 'Accessibility Statement (WCAG 2.1 AA / EU EAA / BFSG) — EuroCompliance Studio';
  const desc = 'Accessibility statement, keyboard navigation, contrast standards, and feedback channels for EuroCompliance Studio.';
  return renderPage({
    origin, canonical: `${origin}/accessibility`,
    title, desc,
    jsonLd: webPageJsonLd(origin, '/accessibility', title, desc),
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
<p><a href="/bfsg-accessibility-statement-generator">Try the free EU BFSG Accessibility Statement Generator</a> · <a href="/impressum">Impressum</a> · <a href="/privacy">Privacy Policy</a></p></article>`,
  });
}
