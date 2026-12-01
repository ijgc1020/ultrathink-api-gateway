/** Static legal pages (/privacy and /terms) required by Chrome Web Store, Polar.sh, and Shopify App Store. */

const BASE_CSS = `
  body{margin:0;background:#070d1a;color:#e2e8f0;font:15px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  main{max-width:820px;margin:0 auto;padding:36px 20px 72px}
  h1{font-size:26px;color:#f8fafc;border-bottom:1px solid #1e293b;padding-bottom:10px}
  h2{font-size:17px;color:#38bdf8;margin-top:26px}
  a{color:#7dd3fc} .mut{color:#94a3b8;font-size:13px}
  .card{background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:18px 20px;margin:16px 0}
`;

export function renderPrivacyHtml(origin) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Privacy Policy — Ultrathink Labs &amp; EuroCompliance Studio</title>
  <link rel="canonical" href="${origin}/privacy" />
  <style>${BASE_CSS}</style>
</head>
<body>
<main>
  <div class="mut"><a href="/studio">&larr; Back to EuroCompliance Studio</a></div>
  <h1>Privacy Policy</h1>
  <p class="mut">Effective Date: December 1, 2026 · Operator: Ultrathink Labs (Ian G.)</p>

  <div class="card">
    <strong>Zero-Storage Commitment:</strong> EuroCompliance Studio, the <em>GEO &amp; llms.txt SEO Auditor</em> Chrome Extension, our Shopify GEO &amp; Recall Shield app, and the Ultrathink Edge Data API are engineered for <strong>stateless processing</strong>. We do <strong>not</strong> store, sell, log, or train AI models on uploaded XML invoices, GeoJSON plot polygons, scanned web pages, or merchant product catalogs.
  </div>

  <h2>1. Chrome Extension (GEO &amp; llms.txt SEO Auditor)</h2>
  <ul>
    <li><strong>Local Execution Only:</strong> Page DOM metadata, heading counts, OpenGraph tags, JSON-LD blocks, <code>robots.txt</code>, and <code>/llms.txt</code> are inspected directly inside your browser using <code>activeTab</code> and <code>scripting</code> only when you click the extension icon.</li>
    <li><strong>No Browsing History Collection:</strong> We never track browsing history, inject ads, or transmit visited URLs to third-party analytics servers.</li>
    <li><strong>Local Storage:</strong> Chrome <code>storage</code> is used solely to remember your optional Polar.sh Pro license status locally.</li>
    <li><strong>License Validation:</strong> If you enter a Polar.sh Pro License Key, only the license key and our public Organization ID are sent via HTTPS to <code>https://api.polar.sh/v1/customer-portal/license-keys/validate</code>.</li>
  </ul>

  <h2>2. EuroCompliance Studio &amp; Edge API Gateway</h2>
  <ul>
    <li><strong>Stateless Edge Validation:</strong> E-Invoice XML (XRechnung / ZUGFeRD / Factur-X) and EUDR GeoJSON payloads submitted to <code>/v1/compliance-validate</code> or <code>/v1/compliance-batch</code> are validated in volatile Cloudflare Worker memory and immediately discarded when the HTTP response completes.</li>
    <li><strong>No Databases or File Retention:</strong> Zero invoice PDFs, XML documents, IBANs, or GeoJSON files are written to disk, KV, R2, or third-party storage.</li>
    <li><strong>Public Registry Queries:</strong> Cross-nation registry endpoints query official public government APIs (EU TED, TWSE, USITC, UK HMRC, INSEE/BODACC, BOE, EMA CTIS, CPSC, RappelConso) and exclude personal director PII by default.</li>
  </ul>

  <h2>3. Payments &amp; Merchant of Record</h2>
  <p>Pro subscriptions and commercial licenses are processed exclusively by <strong>Polar.sh</strong> (Merchant of Record) or <strong>Shopify Billing</strong> / <strong>RapidAPI</strong> / <strong>Apify</strong>. Ultrathink Labs never sees, handles, or stores your payment card details.</p>

  <h2>4. GDPR / DSGVO &amp; Contact</h2>
  <p>Under EU GDPR / German DSGVO (Art. 15–17), you may request access, correction, or deletion of any billing-related contact data via Polar.sh customer portal or by contacting <a href="mailto:contact@ultrathink-labs.dev">contact@ultrathink-labs.dev</a>.</p>
</main>
</body>
</html>`;
}

export function renderTermsHtml(origin) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Terms of Service — Ultrathink Labs &amp; EuroCompliance Studio</title>
  <link rel="canonical" href="${origin}/terms" />
  <style>${BASE_CSS}</style>
</head>
<body>
<main>
  <div class="mut"><a href="/studio">&larr; Back to EuroCompliance Studio</a> · <a href="/privacy">Privacy Policy</a></div>
  <h1>Terms of Service</h1>
  <p class="mut">Effective Date: December 1, 2026 · Provider: Ultrathink Labs</p>

  <h2>1. Scope of Automated Diagnostics</h2>
  <p>EuroCompliance Studio, Ultrathink Edge Data APIs, our Chrome Extension, Apify Actors, and Shopify tools provide deterministic automated pre-flight checks, format conversions, and public-registry normalization. Outputs do <strong>not</strong> constitute legal, tax, customs, or regulatory advice; users remain responsible for official filings with tax authorities, customs agencies, or EU TRACES-NT.</p>

  <h2>2. Acceptable Use</h2>
  <p>You agree not to abuse rate limits, attempt SSRF against private networks, bypass access controls, or resell personal data in violation of GDPR/DSGVO or official open-data licenses (such as French <em>Licence Ouverte 2.0</em>).</p>

  <h2>3. Pro Subscriptions &amp; Refunds</h2>
  <p>Pro subscriptions billed via Polar.sh, RapidAPI, Apify, or Shopify may be canceled anytime from the respective billing portal before the next renewal date.</p>

  <h2>4. Disclaimer &amp; Liability</h2>
  <p>Software and APIs are provided "AS IS" without warranty of uninterrupted upstream government portal availability. Aggregate liability is limited to fees paid in the prior 30 days.</p>
</main>
</body>
</html>`;
}
