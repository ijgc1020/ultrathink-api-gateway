/** Static legal pages (/privacy and /terms) for Chrome Web Store, Shopify App Store, and GDPR compliance (v3.1). */

import { renderPage } from './ssr_kit.js';

export function renderPrivacyHtml(origin) {
  return renderPage({
    origin, canonical: `${origin}/privacy`,
    title: 'Privacy Policy — Ultrathink Labs & EuroCompliance Studio',
    desc: 'How EuroCompliance Studio, Ultrathink Data for Sheets, the Chrome auditor, the Edge API and Shopify tools process data.',
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Privacy Policy</span></nav><article class="prose"><h1>Privacy Policy</h1><p class="mut">Updated December 13, 2026 · Ultrathink Labs (Ian G.)</p>
<div class="card"><strong>Zero-Storage Commitment for uploaded documents</strong><br> EuroCompliance Studio, the <em>GEO &amp; llms.txt SEO Auditor</em> Chrome Extension, our Shopify GEO &amp; Recall Shield app, and the Ultrathink Edge Data API are engineered for <strong>stateless processing</strong>. We do <strong>not</strong> store, sell, log, or train AI models on uploaded XML invoices, GeoJSON plot polygons, scanned web pages, or merchant product catalogs.</div>
<h2>1. Chrome Extension (GEO &amp; llms.txt SEO Auditor)</h2>
<p>When you open the extension on a page, Chrome gives it temporary access to that tab. The popup inspects headings, metadata, links and structured data locally. It requests five files from the same site without cookies to check crawler rules, the sitemap, llms.txt and two discovery manifests.</p>
<p>The popup holds your report until you close it. Copying a report or a draft puts it on your clipboard. Opening a Studio scorecard or comparison sends the hostname to EuroCompliance Studio. Visiting those links is optional.</p>
<p>Version 1.3 clears the old activation flag from Chrome storage. Optional verification sends your direct key over HTTPS to <code>api.eurocompliancestudio.com/v1/auth-check</code>. The popup does not save the key or the verification result to disk.</p>
<h2 id="sheets">Ultrathink Data for Sheets</h2>
<p>The add-on uses the current spreadsheet to show a sidebar, check the spreadsheet locale and identify the file connected to a key. It adds a new sheet of plain-text examples only when you choose that action. It does not request access to other Drive files.</p>
<p>Formulas send their arguments, including referenced cell values, to <code>api.eurocompliancestudio.com</code> over HTTPS. The gateway uses these inputs to request the public records or pages you select. The relevant site or data provider may receive the search terms, public identifiers or URLs needed for that lookup. Use public inputs only. The add-on does not send the whole spreadsheet.</p>
<p>Google Apps Script can cache complete results for up to ten minutes. Clearing the cache makes earlier results unavailable to new requests. Re-enter the formula to refresh the displayed values. Anyone with access to the sheet may see its results. Delete the output cells to remove them from the current sheet.</p>
<p>If you connect a direct key, Apps Script stores it in your user properties with a fingerprint of the selected spreadsheet. The add-on sends the key only to the gateway for verification and connected queries. Editors can trigger formulas that use the owner’s quota. Choose <strong>Remove saved key</strong> in the sidebar to remove the connection. To revoke add-on access, use your Google Account’s third-party connections settings.</p>
<p><a href="/integrations#sheets">Sheets instructions and support</a></p>
<h2>2. EuroCompliance Studio &amp; Edge API Gateway</h2>
<ul><li><strong>Stateless Edge Validation:</strong> E-Invoice XML (XRechnung / ZUGFeRD / Factur-X) and EUDR GeoJSON payloads are validated in volatile Cloudflare Worker memory and immediately discarded.</li><li><strong>No Databases or File Retention:</strong> Zero invoice PDFs, XML documents, IBANs, or GeoJSON files are written to disk, KV, R2, or third-party storage.</li><li><strong>Public Registry Queries:</strong> Cross-nation endpoints query official public government APIs (EU TED, TWSE, USITC, UK HMRC, INSEE/BODACC, BOE, EMA CTIS, CPSC, RappelConso).</li></ul>
<h2>3. Payments &amp; Billing Processors</h2><p>Commercial subscriptions and app plans are processed exclusively by <strong>RapidAPI</strong>, <strong>Apify</strong>, <strong>Shopify Billing</strong>, or <strong>Stripe</strong>. Ultrathink Labs never sees or stores payment card details.</p>
<h2>4. GDPR / DSGVO &amp; Contact</h2><p>For a private inquiry, use your billing provider’s support channel or request a private reply through <a href="/integrations#help">Ultrathink support</a>. Keep personal records, privacy requests and billing details out of public issues. Manage subscriptions directly in the billing portal.</p></article>`,
  });
}

export function renderTermsHtml(origin) {
  return renderPage({
    origin, canonical: `${origin}/terms`,
    title: 'Terms of Service — Ultrathink Labs & EuroCompliance Studio',
    desc: 'Terms of Service for EuroCompliance Studio, Ultrathink Edge Data APIs, Chrome Extension, Apify Actors, and Shopify GEO & Recall Shield.',
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Terms of Service</span></nav><article class="prose"><h1>Terms of Service</h1><p class="mut">Effective Date: December 1, 2026 · Provider: Ultrathink Labs</p>
<h2>1. Scope of Automated Diagnostics</h2><p>EuroCompliance Studio, Ultrathink Edge Data APIs, our Chrome Extension, Apify Actors, and Shopify tools provide deterministic automated pre-flight checks, format conversions, and public-registry normalization. Outputs do <strong>not</strong> constitute legal, tax, customs, or regulatory advice; users remain responsible for official filings with tax authorities, customs agencies, or EU TRACES-NT.</p>
<h2>2. Acceptable Use</h2><p>You agree not to abuse rate limits, attempt SSRF against private networks, bypass access controls, or resell personal data in violation of GDPR/DSGVO or official open-data licenses.</p>
<h2>3. Pro Subscriptions &amp; Refunds</h2><p>Pro subscriptions billed via RapidAPI, Apify, Shopify, or Stripe may be canceled anytime from the respective billing portal before the next renewal date.</p>
<h2>4. Disclaimer &amp; Liability</h2><p>Software and APIs are provided "AS IS" without warranty of uninterrupted upstream portal availability. Aggregate liability is limited to fees paid in the prior 30 days.</p></article>`,
  });
}
