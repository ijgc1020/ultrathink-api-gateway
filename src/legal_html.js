/** Static legal pages (/privacy and /terms) for Chrome Web Store, Shopify App Store, and GDPR compliance (v3.1). */

import { renderPage } from './ssr_kit.js';

export function renderPrivacyHtml(origin) {
  return renderPage({
    origin, canonical: `${origin}/privacy`,
    title: 'Privacy Policy — Ultrathink Labs & EuroCompliance Studio',
    desc: 'Zero-storage privacy policy for EuroCompliance Studio, Ultrathink Edge Data API, Chrome GEO Auditor extension, and Shopify GEO & Recall Shield.',
    bodyHtml: `<nav class="crumb" aria-label="Breadcrumb"><a href="/">Studio</a><span>/</span><span>Privacy Policy</span></nav><article class="prose"><h1>Privacy Policy</h1><p class="mut">Effective Date: December 1, 2026 · Operator: Ultrathink Labs (Ian G.)</p>
<div class="card"><strong>Zero-Storage Commitment:</strong> EuroCompliance Studio, the <em>GEO &amp; llms.txt SEO Auditor</em> Chrome Extension, our Shopify GEO &amp; Recall Shield app, and the Ultrathink Edge Data API are engineered for <strong>stateless processing</strong>. We do <strong>not</strong> store, sell, log, or train AI models on uploaded XML invoices, GeoJSON plot polygons, scanned web pages, or merchant product catalogs.</div>
<h2>1. Chrome Extension (GEO &amp; llms.txt SEO Auditor)</h2>
<ul><li><strong>Local Execution Only:</strong> DOM metadata, headings, OpenGraph, JSON-LD, <code>robots.txt</code>, and <code>/llms.txt</code> are inspected locally using <code>activeTab</code> and <code>scripting</code> only when you click the icon.</li><li><strong>No Browsing History Collection:</strong> We never track browsing history, inject ads, or transmit visited URLs to third-party analytics servers.</li><li><strong>Local Storage &amp; API Key Verification:</strong> Chrome <code>storage</code> stores only optional Pro unlock status locally; optional Gateway API keys are checked over HTTPS against <code>https://api.eurocompliancestudio.com/v1/auth-check</code>.</li></ul>
<h2>2. EuroCompliance Studio &amp; Edge API Gateway</h2>
<ul><li><strong>Stateless Edge Validation:</strong> E-Invoice XML (XRechnung / ZUGFeRD / Factur-X) and EUDR GeoJSON payloads are validated in volatile Cloudflare Worker memory and immediately discarded.</li><li><strong>No Databases or File Retention:</strong> Zero invoice PDFs, XML documents, IBANs, or GeoJSON files are written to disk, KV, R2, or third-party storage.</li><li><strong>Public Registry Queries:</strong> Cross-nation endpoints query official public government APIs (EU TED, TWSE, USITC, UK HMRC, INSEE/BODACC, BOE, EMA CTIS, CPSC, RappelConso).</li></ul>
<h2>3. Payments &amp; Billing Processors</h2><p>Commercial subscriptions and app plans are processed exclusively by <strong>RapidAPI</strong>, <strong>Apify</strong>, <strong>Shopify Billing</strong>, or <strong>Stripe</strong>. Ultrathink Labs never sees or stores payment card details.</p>
<h2>4. GDPR / DSGVO &amp; Contact</h2><p>Under EU GDPR / German DSGVO (Art. 15–17), contact <a href="mailto:contact@ultrathink-labs.dev">contact@ultrathink-labs.dev</a> or manage billing directly via your billing portal.</p></article>`,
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
