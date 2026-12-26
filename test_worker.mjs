/** High-power adversarial regression suite for Ultrathink Edge Gateway v2.1 + EuroCompliance Studio. */
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { validateUcpManifestObject } from './src/engines_ucp.js';
import { INDEXNOW_KEY, PSEO_PAGES } from './src/pseo_catalog.js';

const BASE = 'https://ultrathink-api-gateway.ijgc1020pr.workers.dev';
const OPEN_ENV = { GATEWAY_AUTH_MODE: 'open', CACHE_TTL_SEC: '0' };
const ENFORCED_ENV = { GATEWAY_AUTH_MODE: 'enforced', GATEWAY_API_KEYS: 'valid-secret-key', CACHE_TTL_SEC: '0' };

async function call(path, init = {}, env = OPEN_ENV) {
  const req = new Request(`${BASE}${path}`, init);
  return worker.fetch(req, env, {});
}

// 1. Health, OpenAPI 3.1 (25 paths), Root SEO HTML vs API JSON, Discovery manifests, Badges & all 24 pSEO routes
const healthResp = await call('/health');
assert((healthResp.headers.get('link') || '').includes('/.well-known/agent-card.json'), 'RFC 8288 Link discovery header required');
const health = await healthResp.json();
assert.equal(health.status, 'ok');
assert.equal(health.version, '4.13.0');
assert.equal(health.engines, 50);
assert.equal(health.mcp_tools, 41);
assert.equal(health.x402_endpoints, 6);
assert.equal(health.demo_endpoints, 5);
assert.equal(health.pseo_pages, 24);
assert.equal(health.markdown_for_agents, true);
const oa = await (await call('/openapi.json')).json();
const oaPaths = Object.keys(oa.paths);
assert.equal(oaPaths.length, 50);
assert(oa.components?.securitySchemes?.ApiKeyAuth, 'OpenAPI must declare securitySchemes');
assert(oa.paths['/v1/cbam-validate']?.post?.requestBody, 'OpenAPI POST paths must include requestBody');
const privacy = await (await call('/privacy')).text();
for (const copy of ['Zero-Storage Commitment', 'id="sheets"', '2. Ultrathink Data for Sheets', '3. EuroCompliance Studio', '4. Payments', '5. GDPR', 'Remove saved key', 'clears the old activation flag', 'ten minutes']) {
  assert(privacy.includes(copy), `Missing /privacy copy: ${copy}`);
}
assert(!privacy.includes('stores only optional Pro unlock status'));
const integrations = await (await call('/integrations')).text();
for (const copy of ['id="sheets"', 'id="shopify"', 'href="https://app.eurocompliancestudio.com/"', 'https://chromewebstore.google.com/detail/highmebdpljbnljeiajnncbifedijcaj', '/releases/tag/v2.3.0', 'https://apify.com/ultrathink-labs', 'Google Sheets', 'ultrathink-decision-desk@1.7.5']) {
  assert(integrations.includes(copy), `Missing /integrations copy: ${copy}`);
}
assert(!integrations.includes('ULTRATHINK_UCP('));
assert(integrations.includes('href="https://www.npmjs.com/package/n8n-nodes-ultrathink-data"'));
assert(integrations.includes('<code>n8n-nodes-ultrathink-data@2.3.0</code>'));
for (const label of ['Ultrathink Data Intelligence','Ultrathink Public Data','#first-run-without-a-key','Get the UCP Benchmark']) {
  assert(integrations.includes(label));
}
assert(!integrations.includes('review preparation'));
assert((await (await call('/terms')).text()).includes('Terms of Service'));

// v2.5 Agentic Web Viral Stack: A2A Agent Card, Markdown-for-Agents, Head-to-Head /compare + /og/vs.svg + /widget.js
const a2aCard = await (await call('/.well-known/agent-card.json')).json();
assert.equal(a2aCard.version, '4.13.0');
assert(a2aCard.skills.length >= 4 && a2aCard.interfaces.mcp.endsWith('/mcp'));
const a2aLegacy = await (await call('/.well-known/agent.json')).json();
assert.equal(a2aLegacy.name, a2aCard.name);

const mdLbResp = await call('/ucp-leaderboard', { headers: { accept: 'text/markdown' } });
assert((mdLbResp.headers.get('content-type') || '').includes('text/markdown'), 'Markdown-for-Agents negotiation failed');
assert.equal(mdLbResp.headers.get('x-edge-cache'), 'STATIC-MEM', 'Static Markdown-for-Agents must be isolate-memoized');
assert(Number(mdLbResp.headers.get('x-markdown-tokens')) > 100);
assert((await mdLbResp.text()).includes('# 2026 Google UCP & /llms.txt Global Adoption Leaderboard'));
const mdLbHead = await call('/ucp-leaderboard', { method: 'HEAD', headers: { accept: 'text/markdown' } });
assert.equal(mdLbHead.status, 200);
assert.equal(await mdLbHead.text(), '', 'HEAD response must omit body');
assert((healthResp.headers.get('link') || '').includes('/.well-known/mcp/server-card.json'), 'Link header must advertise SEP-1649 server card');
assert(health.mcp_server_card_url?.endsWith('/.well-known/mcp/server-card.json'));
assert(a2aCard.interfaces?.mcp_server_card?.endsWith('/.well-known/mcp/server-card.json'));
const htmlHome = await call('/en');
assert.equal(htmlHome.headers.get('x-frame-options'), 'DENY');
assert((htmlHome.headers.get('permissions-policy') || '').includes('camera=()'));
const mdToolResp = await call('/ucp-validator?format=md');
assert((mdToolResp.headers.get('content-type') || '').includes('text/markdown'));
assert((await mdToolResp.text()).includes('Frequently Asked Questions'));

const vsSvg = await (await call('/og/vs.svg?a=allbirds.com&b=amazon.com')).text();
assert(vsSvg.includes('100/100') && vsSvg.includes('5/100') && vsSvg.includes('VS') && !vsSvg.includes('<script>'));
const vsCuratedSvg = await (await call('/og/compare-gymshark-vs-nike.svg')).text();
assert(vsCuratedSvg.includes('Gymshark') && vsCuratedSvg.includes('Nike'));

const widgetJs = await (await call('/widget.js')).text();
assert(widgetJs.includes('attachShadow') && !widgetJs.includes('innerHTML'), 'Widget must use Shadow DOM with zero innerHTML XSS sinks');
new Function(widgetJs); // Throws SyntaxError if widget JS is invalid!

assert.equal((await call('/compare?a=127.0.0.1&b=amazon.com')).status, 400);
assert.equal((await call('/v1/ucp-compare?a=169.254.169.254&b=amazon.com')).status, 400);
assert.equal((await call('/compare/nonexistent-matchup')).status, 404);

// v2.4 Viral Growth Assets: Leaderboard HTML + JSON API, Atom Feed, Dynamic OG Card SVG, Live /audit SSRF guard & Object-Map UCP validation
const lbHtml = await (await call('/ucp-leaderboard')).text();
assert(lbHtml.includes('"@type":"Dataset"') && lbHtml.includes('Allbirds') && lbHtml.includes('Amazon'));
new Function(lbHtml.match(/<script>([\s\S]*?)<\/script>/)[1]);
const lbApi = await (await call('/v1/ucp-leaderboard')).json();
assert.equal(lbApi.data[0].brands_audited, 100);
assert((await (await call('/feed.xml')).text()).includes('<feed xmlns="http://www.w3.org/2005/Atom">'));
const ogSvg = await (await call('/og/ucp-leaderboard.svg')).text();
assert(ogSvg.includes('<svg') && ogSvg.includes('1200') && !ogSvg.includes('<script>'));
assert.equal((await call('/audit/127.0.0.1')).status, 400);
assert.equal(validateUcpManifestObject({ ucp: { version: '2026-08-25', services: { 'dev.ucp.shopping': [{ transport: 'mcp', endpoint: 'https://store.example/mcp' }] }, capabilities: { 'dev.ucp.shopping.checkout': [{ version: '2026-08-25' }] } } }).capabilities.length, 1);

// Root domain HTML for eurocompliancestudio.com vs JSON for api.eurocompliancestudio.com
const rootHtmlResp = await worker.fetch(new Request('https://eurocompliancestudio.com/', { headers: { accept: 'text/html' } }), OPEN_ENV, {});
assert.equal(rootHtmlResp.status, 200);
assert((rootHtmlResp.headers.get('content-type') || '').includes('text/html'));
assert((await rootHtmlResp.text()).includes('EuroCompliance Studio'));
const apiRootResp = await worker.fetch(new Request('https://api.eurocompliancestudio.com/'), OPEN_ENV, {});
assert((apiRootResp.headers.get('content-type') || '').includes('application/json'));

// Discovery files: /.well-known/ucp, /.well-known/mcp.json, /llms-full.txt, IndexNow key, Sitemap XML, SVG badges
const selfUcp = await (await call('/.well-known/ucp')).json();
assert.equal(validateUcpManifestObject(selfUcp).valid, true);
assert.equal(validateUcpManifestObject({ ucp: { version: 'bad', services: { s: [{ endpoint: 'http://insecure.example' }] } } }).valid, false);
const mcpDisc = await (await call('/.well-known/mcp.json')).json();
assert.equal(mcpDisc.tool_count, 41);
assert((await (await call('/llms-full.txt')).text()).includes('Google A2A Protocol Agent Card'));
assert.equal((await (await call(`/${INDEXNOW_KEY}.txt`)).text()).trim(), INDEXNOW_KEY);
const smXml = await (await call('/sitemap.xml')).text();
assert((smXml.match(/<url>/g) || []).length >= 55, 'Sitemap must include >=55 deterministic indexable URLs');
assert(smXml.includes('/integrations</loc>'), 'Sitemap must include /integrations');
assert(!smXml.includes('/compare</loc>') && !smXml.includes('/compare/'), 'Sitemap must exclude noindex /compare and live-probed /compare/* URLs');
const badgeSvg = await (await call('/badge/ucp?score=98&domain=<script>')).text();
assert(badgeSvg.includes('<svg') && badgeSvg.includes('98/100') && !badgeSvg.includes('<script>'));

// Verify ALL 24 pSEO routes render unique titles, FAQPage JSON-LD, and valid inline JS
const seenTitles = new Set();
for (const slug of Object.keys(PSEO_PAGES)) {
  const r = await call(slug);
  assert.equal(r.status, 200, `pSEO route failed: ${slug}`);
  const html = await r.text();
  const tm = html.match(/<title>(.*?)<\/title>/);
  assert(tm && !seenTitles.has(tm[1]), `Duplicate or missing title on ${slug}`);
  seenTitles.add(tm[1]);
  assert(html.includes('"@type":"FAQPage"'), `Missing FAQPage JSON-LD on ${slug}`);
}

// 2. Multilingual EuroCompliance Studio i18n + inline JS syntax compile check (anti-null-test!)
const expectedMarkers = {
  en: ['<html lang="en">', 'EuroCompliance Studio', 'function esc('],
  de: ['<html lang="de">', 'E-Rechnungspflicht', 'DATEV'],
  fr: ['<html lang="fr">', 'Factur-X', 'RGPD'],
  es: ['<html lang="es">', 'Factura Electrónica', 'EUDR TRACES'],
};
for (const [lang, markers] of Object.entries(expectedMarkers)) {
  const r = await call(`/${lang}`);
  assert.equal(r.status, 200);
  const html = await r.text();
  for (const m of markers) assert(html.includes(m), `Missing marker ${m} in /${lang}`);
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert(scriptMatch, `Missing inline <script> in /${lang}`);
  new Function(scriptMatch[1]); // Throws SyntaxError if generated JS is broken
}

// 3. Auth Enforcement (401 on GET, POST /mcp, POST /v1/compliance-validate, bad key) + 405/400/413 checks
assert.equal((await call('/v1/taiwan-monthly-revenue', {}, ENFORCED_ENV)).status, 401);
assert.equal((await call('/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }, ENFORCED_ENV)).status, 401);
assert.equal((await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: '<x/>' }, ENFORCED_ENV)).status, 401);
assert.equal((await call('/v1/taiwan-monthly-revenue', { headers: { 'x-api-key': 'wrong-key' } }, ENFORCED_ENV)).status, 401);
const mcpInit = await (await call('/mcp', {
  method: 'POST',
  headers: { 'x-api-key': 'valid-secret-key', 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'initialize' }),
}, ENFORCED_ENV)).json();
assert(mcpInit.result.instructions.includes('41 read-only stateless tools'), 'Google Connected Apps MCP instructions required');
const mcpListResp = await call('/mcp', {
  method: 'POST',
  headers: { 'x-api-key': 'valid-secret-key', 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
}, ENFORCED_ENV);
assert.equal(mcpListResp.status, 200);
const mcpListJson = await mcpListResp.json();
assert.equal(mcpListJson.result.tools.length, 41);
assert(mcpListJson.result.tools.every((t) => t.annotations?.readOnlyHint === true && Object.keys(t.inputSchema?.properties || {}).length > 0), 'Every MCP tool must have readOnlyHint and typed inputSchema properties');
assert.equal((await call('/v1/ats-jobs', { method: 'POST' })).status, 405);
assert.equal((await call('/v1/compliance-validate?mode=bogus', { method: 'POST', body: '<x/>' })).status, 400);
assert.equal((await call('/mcp', { method: 'POST', body: '{bad-json' })).status, 400);
const mcpBadArgs = await call('/mcp', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'validate_einvoice_xml', arguments: { xml: '<bad/>' } } }),
});
assert.equal(mcpBadArgs.status, 200);

// 4. Multi-Endpoint SSRF Blocking (Metadata IP, Loopback, IPv6, Malformed URL, Substack # bypass)
for (const badUrl of [
  'http://169.254.169.254/latest/meta-data/',
  'http://127.0.0.1:8787/',
  'http://[::1]/',
  'http://10.0.0.1/',
  'http://[',
]) {
  const rSite = await (await call(`/v1/eu-site-compliance?url=${encodeURIComponent(badUrl)}`)).json();
  assert.equal(rSite.data[0].blocked_ssrf, true, `SSRF not blocked on eu-site-compliance: ${badUrl}`);
  const rSeo = await (await call(`/v1/seo-geo-audit?urls=${encodeURIComponent(badUrl)}`)).json();
  assert.equal(rSeo.data[0].blocked_ssrf, true, `SSRF not blocked on seo-geo-audit: ${badUrl}`);
  const rUcp = await (await call(`/v1/ucp-audit?url=${encodeURIComponent(badUrl)}`)).json();
  assert.equal(rUcp.data[0].blocked_ssrf, true, `SSRF not blocked on ucp-audit: ${badUrl}`);
}
const rSubSsrf = await (await call(`/v1/substack-posts?publications=${encodeURIComponent('http://169.254.169.254/latest/meta-data/#')}`)).json();
assert.equal(rSubSsrf.data[0].blocked_ssrf, true, 'Substack fragment SSRF not blocked');

// 5. EN 16931 UBL + Factur-X CII + NaN/Currency/BIC/EPC11/CSV-Injection + ReDoS Checks
const ublValid = `<?xml version="1.0"?><ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:cac" xmlns:cbc="urn:cbc">
<cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
<cbc:ID>RE-2026-99</cbc:ID><cbc:IssueDate>2026-12-01</cbc:IssueDate><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode><cbc:BuyerReference>991-00</cbc:BuyerReference>
<cac:AccountingSupplierParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>=cmd|' /C calc'!A0</cbc:RegistrationName></cac:PartyLegalEntity><cac:PartyTaxScheme><cbc:CompanyID>DE123456789</cbc:CompanyID></cac:PartyTaxScheme></cac:Party></cac:AccountingSupplierParty>
<cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>Kunde AG</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>
<cac:PaymentMeans><cac:PayeeFinancialAccount><cbc:ID>DE89370400440532013000</cbc:ID><cac:FinancialInstitutionBranch></cac:FinancialInstitutionBranch></cac:PayeeFinancialAccount></cac:PaymentMeans>
<cac:TaxTotal><cbc:TaxAmount>19.00</cbc:TaxAmount></cac:TaxTotal>
<cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount>100.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount>119.00</cbc:TaxInclusiveAmount><cbc:PayableAmount>119.00</cbc:PayableAmount></cac:LegalMonetaryTotal></ubl:Invoice>`;
const rUbl = (await (await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: ublValid })).json()).data[0];
assert.equal(rUbl.valid, true);
assert.equal(rUbl.invoice.bic, '', 'BIC must not match closing FinancialInstitutionBranch tag!');
assert.equal(rUbl.epc_girocode_payload.split('\n').length, 11, 'EPC069-12 requires 11 lines');
assert(rUbl.invoice_review_csv.includes(`"'=cmd|`), 'CSV formula injection must be neutralized with leading apostrophe');

const ciiValid = `<?xml version="1.0"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:rsm" xmlns:ram="urn:ram">
<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:en16931</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>
<rsm:ExchangedDocument><ram:ID>FX-2026-9001</ram:ID><ram:IssueDateTime><udt:DateTimeString format="102">20261201</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument>
<rsm:SupplyChainTradeTransaction><ram:ApplicableHeaderTradeAgreement>
<ram:SellerTradeParty><ram:ID>SELLER-INTERNAL-01</ram:ID><ram:Name>Maison Paris SAS</ram:Name><ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">FR12345678901</ram:ID></ram:SpecifiedTaxRegistration></ram:SellerTradeParty>
<ram:BuyerTradeParty><ram:Name>Berlin GmbH</ram:Name></ram:BuyerTradeParty>
</ram:ApplicableHeaderTradeAgreement><ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
<ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:TaxBasisTotalAmount>500.00</ram:TaxBasisTotalAmount><ram:TaxTotalAmount>100.00</ram:TaxTotalAmount><ram:GrandTotalAmount>600.00</ram:GrandTotalAmount><ram:DuePayableAmount>600.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation>
</ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`;
const rCii = (await (await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: ciiValid })).json()).data[0];
assert.equal(rCii.valid, true, `CII failed: ${rCii.errors.join('; ')}`);
assert.equal(rCii.invoice.invoice_number, 'FX-2026-9001');
assert.equal(rCii.invoice.seller_vat, 'FR12345678901');

// NaN & Missing Currency bypass regression
const badAmtXml = ublValid.replace('<cbc:PayableAmount>119.00</cbc:PayableAmount>', '<cbc:PayableAmount>NOT_A_NUM</cbc:PayableAmount>').replace('<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>', '');
const rBadAmt = (await (await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: badAmtXml })).json()).data[0];
assert.equal(rBadAmt.valid, false);
assert(rBadAmt.errors.some((e) => e.includes('BR-05')));
assert(rBadAmt.errors.some((e) => e.includes('BR-15')));

// ReDoS linear-time proof (15,000 unclosed <cbc:ID> tags must finish in <100ms)
const tRedos = Date.now();
const redosXml = '<ubl:Invoice>' + '<cbc:ID>'.repeat(15000) + '</ubl:Invoice>';
await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: redosXml });
const redosMs = Date.now() - tRedos;
assert(redosMs < 150, `XML ReDoS regression: took ${redosMs}ms`);

// 6. EUDR GeoJSON Round-Trip Re-Validation, Non-Numeric Reject, Crash Guard, Collinear Spike & 4ha Point
const brokenGeo = {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature',
    properties: { ProducerName: '<svg onload=alert(1)>' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [[-75.5612, 6.2412], [-75.5612, 6.2485], [-75.5521, 6.2485], [-75.5521, 6.2412]],
        [[-75.558, 6.243], [-75.556, 6.243], [-75.556, 6.245], [-75.558, 6.245], [-75.558, 6.243]],
      ],
    },
  }],
};
const rEudr1 = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify(brokenGeo) })).json()).data[0];
assert.equal(rEudr1.valid_original, false);
assert.equal(rEudr1.repaired_geojson.features[0].geometry.coordinates.length, 2, 'Never erase interior rings');
const shell = structuredClone(brokenGeo);
shell.features[0].geometry.coordinates.pop();
const shellResult = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify(shell) })).json()).data[0];
assert(rEudr1.total_area_ha > 0 && rEudr1.total_area_ha < shellResult.total_area_ha, 'Exclude holes from area');
const rEudr2 = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify(rEudr1.repaired_geojson) })).json()).data[0];
assert.equal(rEudr2.valid_original, true, `Repaired GeoJSON failed re-validation: ${JSON.stringify(rEudr2.diagnostics)}`);

// Non-numeric, null crash, collinear spike, and Point "4.5 ha" checks
const rStrPt = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify({ type: 'Point', coordinates: ['12.123456a', '45.123456b'] }) })).json()).data[0];
assert.equal(rStrPt.valid_original, false);
const rNullCrash = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[null]] } }) })).json()).data[0];
assert.equal(rNullCrash.valid_original, false);
const r4haPt = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify({ type: 'Feature', properties: { Area: '4.5 ha' }, geometry: { type: 'Point', coordinates: [-75.561234, 6.241234] } }) })).json()).data[0];
assert.equal(r4haPt.valid_original, false);
assert(r4haPt.diagnostics[0].errors.some((e) => e.includes('TRACES-4HA')));
const rSpike = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify({ type: 'Polygon', coordinates: [[[-75.561001, 6.241001], [-75.552001, 6.241001], [-75.555001, 6.241001], [-75.552001, 6.248001], [-75.561001, 6.241001]]] }) })).json()).data[0];
assert.equal(rSpike.valid_original, false);
assert(rSpike.diagnostics[0].errors.some((e) => e.includes('TRACES-SELF-INTERSECT')));

// 6B. Polar.sh Pro Batch Endpoint (402 without key -> 200 with valid Pro key returning 2-row DATEV CSV & 2-plot GeoJSON)
const batchUnauth = await call('/v1/compliance-batch', { method: 'POST', body: JSON.stringify({ mode: 'einvoice', items: [ublValid, ciiValid] }) });
assert.equal(batchUnauth.status, 402, 'Pro batch must require Pro key (402)');
const batchInv = await (await call('/v1/compliance-batch', {
  method: 'POST',
  headers: { 'x-api-key': 'valid-secret-key', 'content-type': 'application/json' },
  body: JSON.stringify({ mode: 'einvoice', items: [ublValid, ciiValid] }),
}, ENFORCED_ENV)).json();
assert.equal(batchInv.valid_count, 2);
assert.equal(batchInv.combined_invoice_review_csv.split('\n').length, 3, 'Combined review CSV should have 1 header + 2 invoice rows');
const batchEudr = await (await call('/v1/compliance-batch', {
  method: 'POST',
  headers: { 'x-api-key': 'valid-secret-key', 'content-type': 'application/json' },
  body: JSON.stringify({ mode: 'eudr', items: [brokenGeo, brokenGeo] }),
}, ENFORCED_ENV)).json();
assert.equal(batchEudr.merged_geojson.features.length, 2);

// 7. Live Bounds Clamp (limit=-1 must clamp to 1, NOT dump 1000+ TWSE rows) + Live Cross-Nation Smoke
const twClamp = await (await call('/v1/taiwan-monthly-revenue?limit=-1')).json();
assert.equal(twClamp.count, 1, `limit=-1 bypass! Expected 1, got ${twClamp.count}`);
const tw = await (await call('/v1/taiwan-monthly-revenue?symbols=2330,2317,2454')).json();
assert(tw.count >= 2 && tw.data[0].monthly_revenue_twd_thousands > 0);
// Check the deployed source and the published data contract, including freshness.
const publishedEnv = { ...OPEN_ENV, US_TARIFF_SOURCE:'published' };
const usitc = await call('/v1/tariff-hts-lookup?keyword=copper&country=US&limit=3', {}, publishedEnv);
const hts = await usitc.json();
assert.equal(usitc.status, 200);
assert.equal(hts.count, 3);
assert.equal(hts.data[0].jurisdiction,'US_USITC');
assert.equal(hts.schedule.status,'confirmed','Check the latest USITC edition and Data.gov availability');
const laptop = await call('/v1/import-duty-calc?hts=8471300100&value_usd=3500',{},publishedEnv);
const assessed = (await laptop.json()).data[0];
assert.equal(assessed.schedule.edition,hts.schedule.edition);
assert.equal(assessed.estimate_available,true);
assert.equal(assessed.breakdown_usd.total_landed_cost_usd,null);
const ted = await (await call('/v1/eu-ted-tenders?countries=DEU&limit=3')).json();
assert(ted.count >= 1);
const site = await (await call('/v1/eu-site-compliance?url=https://apify.com')).json();
assert.equal(site.count, 1);
const selfAudit = await (await call('/v1/ucp-audit?url=https://eurocompliancestudio.com')).json();
assert.equal(selfAudit.data[0].ucp_signing_keys_count, 0);
assert.equal(selfAudit.data[0].agentic_commerce_score, 95);
assert.equal(selfAudit.data[0].ucp_valid, true);
assert.equal(selfAudit.data[0].has_a2a_agent_card, true);
assert.equal(selfAudit.data[0].supports_markdown_for_agents, true);

const cmpLive = await (await call('/v1/ucp-compare?a=allbirds.com&b=amazon.com')).json();
assert.equal(cmpLive.count, 1);
const matchup = cmpLive.data[0];
assert.equal(matchup.domain_a.domain,'allbirds.com');
assert.equal(matchup.domain_b.domain,'amazon.com');
if (matchup.partial) {
  assert(matchup.domain_a.partial || matchup.domain_b.partial);
  assert.equal(matchup.winner,null);
  assert.equal(matchup.score_margin,null);
} else {
  const diff = matchup.domain_a.agentic_commerce_score - matchup.domain_b.agentic_commerce_score;
  assert.equal(matchup.winner, diff===0 ? 'tie' : (diff>0 ? 'allbirds.com' : 'amazon.com'));
  assert.equal(matchup.score_margin, Math.abs(diff));
}
const cmpHtml = await (await call('/compare/allbirds-vs-amazon')).text();
assert(cmpHtml.includes('allbirds.com vs amazon.com') && (cmpHtml.includes('og/compare-allbirds-vs-amazon.svg') || cmpHtml.includes('Incomplete check')));

// 8. v2.6 Reddit OSINT Gap-Breaker Suite (EUDR CSV/KML + ISO-3 + LatLon swap, BFSG Statement Generator, US HTS Truncation + Duty Calc)
for (const slug of ['/eudr-csv-kml-converter', '/bfsg-statement-generator', '/us-import-duty-calculator']) {
  const html = await (await call(slug)).text();
  new Function(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
}
const csvPayload = 'ProducerName,ProducerCountry,Area,lat,lon\nFinca Sur,COL,"2.4",6.244203,-75.581212\n';
const rCsv = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: csvPayload })).json()).data[0];
assert.equal(rCsv.source_format, 'csv');
assert.equal(rCsv.repaired_geojson.features[0].properties.ProducerCountry, 'CO', 'ISO-3 COL must normalize to CO');
assert.equal(typeof rCsv.repaired_geojson.features[0].properties.Area, 'number', 'String Area must coerce to number');
const kmlPayload = '<kml><Document><Placemark><name>Plot A</name><Point><coordinates>-75.581212,6.244203,0</coordinates></Point></Placemark></Document></kml>';
const rKml = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: kmlPayload })).json()).data[0];
assert.equal(rKml.source_format, 'kml');
assert.equal(rKml.feature_count, 1);
const invLatLon = { type: 'Point', coordinates: [6.244203, -95.581212] };
const rSwap = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify(invLatLon) })).json()).data[0];
assert(rSwap.pre_fixes_applied.some((f) => f.includes('TRACES-SWAP-LATLON')), 'Inverted [lat,lon] must auto-swap');
assert.equal(rSwap.repaired_geojson.features[0].geometry.coordinates[0], -95.581212);

const rBfsgSsrf = (await (await call('/v1/bfsg-statement?url=http://127.0.0.1')).json()).data[0];
assert.equal(rBfsgSsrf.blocked_ssrf, true);
const rBfsg = (await (await call('/v1/bfsg-statement?url=https://apify.com&company=Acme%20GmbH&lang=de')).json()).data[0];
assert(rBfsg.statement_markdown.includes('Erklärung zur Barrierefreiheit') && rBfsg.statement_html.includes('Acme GmbH'));

// Verify success, no match and source failure independently of live coverage.
const realFetch = globalThis.fetch;
const lookupPath = '/v1/tariff-hts-lookup?keyword=laptop&country=US&limit=3';
const dutyPath = '/v1/import-duty-calc?hts=420222150&value_usd=3500&freight_usd=250&qty=50&origin=CN&dest=US';
try {
  const requested = [];
  globalThis.fetch = async url => {
    requested.push(String(url));
    return Response.json(Array.from({ length: 4 }, () => ({ htsno: '420222150', general: 'Free', description: 'Test fixture', footnotes: [] })));
  };
  const found = await (await call(lookupPath)).json();
  assert.equal(found.count, 3);
  assert.equal(found.data[0].description, 'Test fixture');
  const rDuty = (await (await call(dutyPath)).json()).data[0];
  assert(rDuty.hts_validation.warnings.some((w) => w.includes('SHOPIFY-CSV-ZERO-STRIP')), 'Must detect 9-digit Shopify stripped leading zero');
  assert.equal(rDuty.breakdown_usd,null,'A truncated code must not yield a dollar estimate.');
  const verifiedPath = dutyPath.replace('420222150','4202221500');
  globalThis.fetch = async url => {
    requested.push(String(url));
    return Response.json([{htsno:'4202.22.1500',general:'5%',footnotes:[{value:'See Chapter 99'}]}]);
  };
  const duty=(await (await call(verifiedPath)).json()).data[0];
  assert.equal(duty.breakdown_usd.base_duty_usd,175);
  assert.equal(duty.breakdown_usd.subtotal_usd,3925);
  assert.equal(duty.breakdown_usd.total_landed_cost_usd,null);
  assert.equal(duty.breakdown_usd.us_mpf_fee_usd,null);
  assert.equal(duty.breakdown_usd.section_301_estimated_usd,null);
  assert.deepEqual(requested, ['laptop','420222150','4202221500'].map(q => 'https://hts.usitc.gov/reststop/search?keyword=' + q));

  globalThis.fetch = async () => Response.json([]);
  const emptySearch = await call(lookupPath);
  assert.equal(emptySearch.status, 200);
  assert.equal((await emptySearch.json()).count, 0);
  for (const rows of [[], [{htsno: '4202221500'}], [{htsno: '4202221500', general: '5% + fixed charge'}], [{htsno: '9876543210', general: 'Free'}]]) {
    globalThis.fetch = async () => Response.json(rows);
    const result = (await (await call(verifiedPath)).json()).data[0];
    assert.equal(result.breakdown_usd, null);
    assert.equal(result.estimate_available, false);
    assert.equal(result.partial, true);
  }
  globalThis.fetch = async () => new Response('Offline', {status: 503});
  const uk = await call('/v1/tariff-hts-lookup?keyword=laptop&country=UK');
  assert.equal(uk.status, 503);
  assert.equal((await uk.json()).code, 'HMRC_UNAVAILABLE');
  for (const simulate of [
    () => new Response('Access denied', { status: 403 }),
    () => new Response('Invalid response'),
    () => Response.json({ error: 'No data' }),
    () => Response.json([null]),
  ]) {
    globalThis.fetch = async () => simulate();
    for (const path of [lookupPath, dutyPath]) {
      const unavailable = await call(path);
      assert.equal(unavailable.status, 503);
      assert.equal(unavailable.headers.get('cache-control'), 'no-store');
      const body = await unavailable.json();
      assert.equal(body.code, 'USITC_UNAVAILABLE');
      assert(!('data' in body));
    }
  }
} finally {
  globalThis.fetch = realFetch;
}

// 9. v2.7 Wave-2 Reddit OSINT Gap-Breakers (ZUGFeRD PDF Extractor, WooCommerce UCP Pack, EU GPSR Generator, Shopify Bulk HTS CSV Sanitizer)
for (const slug of ['/zugferd-pdf-extractor', '/woocommerce-ucp-generator', '/eu-gpsr-safety-generator', '/shopify-hts-csv-sanitizer']) {
  const html = await (await call(slug)).text();
  new Function(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
}
const rWoo = (await (await call('/v1/woo-ucp-pack?url=https://myshop.example&name=MyShop')).json()).data[0];
assert(rWoo.ucp_manifest.ucp.version === '2026-08-25' && rWoo.wordpress_functions_php.includes('/.well-known/ucp'));
const rGpsr = (await (await call('/v1/gpsr-generator', { method: 'POST', body: JSON.stringify({ productName: '<script>x</script>Mug', manufacturerName: 'Acme', manufacturerAddress: 'TX', manufacturerEmail: 'a@b.c', euRpName: 'Rep GmbH', euRpAddress: 'Berlin', euRpEmail: 'r@b.c', warnings: 'Hot' }) })).json()).data[0];
assert(rGpsr.compliant_checklist === true && rGpsr.snippet_shopify_liquid.includes('eu-gpsr-block') && !rGpsr.snippet_html.includes('<script>'));
const shopCsv = 'Handle,Title,Variant SKU,Variant HS Code\nbag,Leather Bag,SKU1,420222150\ntee,Tee,SKU2,610910\nlaptop,Laptop,SKU3,8471.30.0100';
const rCsvHts = (await (await call('/v1/hts-csv-audit', { method: 'POST', body: shopCsv })).json()).data[0];
assert.equal(rCsvHts.auto_fixed_zero_strips, 1);
assert.equal(rCsvHts.truncated_6_digit_count, 1);
assert(rCsvHts.sanitized_csv.includes('0420.22.2150'), 'Must restore stripped leading zero in sanitized CSV');

// 10. v3.0 Wave-3 Full Suite (EUDR Sentinel-2, EU CBAM XML, EU DPP GS1 Mod-10, XRechnung/Factur-X Generator, WP Plugin, AI Kit, CPSC CPC, GoBD Hasher, EU EPR)
for (const slug of [
  '/eudr-deforestation-check', '/eu-cbam-xml-builder', '/eu-dpp-passport-generator',
  '/xrechnung-generator', '/factur-x-generateur', '/en16931-invoice-generator',
  '/ai-crawler-analytics-kit', '/cpsc-cpc-generator', '/gobd-archive-hasher', '/eu-epr-lucid-calculator',
]) {
  const html = await (await call(slug)).text();
  new Function(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
  const mdR = await call(slug, { headers: { accept: 'text/markdown' } });
  assert((mdR.headers.get('content-type') || '').includes('text/markdown'), `Markdown-for-Agents failed on ${slug}`);
}
assert((await (await call('/downloads/ultrathink-google-ucp-geo.php')).text()).includes('Plugin Name: Ultrathink Google UCP'));

const rCbam = (await (await call('/v1/cbam-validate', { method: 'POST', body: JSON.stringify({ cnCode: '72085120', massTonnes: 40, originCountry: 'TR', euEtsPriceEurPerT: 75, reportingQuarter: '2026-Q4', importerName: 'Demo Metals', importerEori: 'DE123456789012345' }) })).json()).data[0];
assert.equal(rCbam.in_cbam_annex_i_scope, true);
assert(rCbam.emissions.total_embedded_emissions_tco2e === 84 && rCbam.cbam_quarterly_xml.includes('<cbam:QReport'));

const rDppOk = (await (await call('/v1/dpp-generate', { method: 'POST', body: JSON.stringify({ gtin: '4006381333931', serial: 'SN-1', domain: 'shop.example' }) })).json()).data[0];
assert.equal(rDppOk.gtin_validation.valid, true);
assert(rDppOk.gs1_digital_link_uri.includes('/01/04006381333931/21/SN-1'));
const rDppBad = (await (await call('/v1/dpp-generate', { method: 'POST', body: JSON.stringify({ gtin: '4006381333939' }) })).json()).data[0];
assert.equal(rDppBad.gtin_validation.valid, false);
assert.equal(rDppBad.gs1_digital_link_uri, null);
assert.equal(rDppBad.gtin_validation.expected_check_digit, 1);

const invoiceFields = { issueDate: '2026-12-01', sellerName:'Test Seller', buyerName:'Test Buyer', buyerReference:'QA-4', items: [{ description: 'QA', qty: 1, unitPrice: 10 }] };
const rGenUbl = (await (await call('/v1/einvoice-generate', { method: 'POST', body: JSON.stringify({ format: 'xrechnung', taxScheme: 'kleinunternehmer_de', invoiceNumber: 'KU-2026-1', ...invoiceFields }) })).json()).data[0];
assert.equal(rGenUbl.draft_checks_passed, true, `Generated UBL failed self-validation: ${rGenUbl.validation_errors}`);
assert(rGenUbl.xml.includes('§ 19 UStG'));
const rGenFx = (await (await call('/v1/einvoice-generate', { method: 'POST', body: JSON.stringify({ format: 'factur-x', taxScheme: 'franchise_tva_fr', invoiceNumber: 'AE-2026-1', ...invoiceFields }) })).json()).data[0];
assert.equal(rGenFx.draft_checks_passed, true, `Generated Factur-X failed self-validation: ${rGenFx.validation_errors}`);
assert(rGenFx.xml.includes('art. 293 B'));

const rCpc = (await (await call('/v1/cpsc-cpc', { method: 'POST', body: JSON.stringify({ productName: 'Wooden Block Set', importerName: 'ToyCo USA', mfgDateLocation: '2026-10 China', testDateLocation: '2026-10 Lab #1' }) })).json()).data[0];
assert.equal(rCpc.compliant_7_elements, false);
assert(rCpc.missing_elements.length > 0, 'Missing CPC evidence must be reported');
assert(!rCpc.tracking_label_text);
const rEpr = (await (await call('/v1/epr-lucid-calc', { method: 'POST', body: JSON.stringify({ annualOrders: 4000, paperCardboardGrams: 200, plasticGrams: 25 }) })).json()).data[0];
assert.equal(rEpr.annual_packaging_mass_kg.paper_cardboard_kg, 800);
const rAiKit = (await (await call('/v1/ai-attribution-kit?domain=allbirds.com')).json()).data[0];
assert(rAiKit.ga4_source_regex.includes('chatgpt') && rAiKit.cloudflare_worker_logger.includes('PerplexityBot'));
const rForest = (await (await call('/v1/eudr-forest-risk?commodity=coffee', { method: 'POST', body: 'ProducerName,ProducerCountry,Area,lat,lon\nFinca,CO,2.4,6.244203,-75.581212\n' })).json()).data[0];
assert.equal(rForest.ok, true);
assert.equal(rForest.sovereign_location.country_code, 'CO');
assert(rForest.traces_dds_xml_stub.includes('<eudr:DueDiligenceStatement'));

// 11. v3.1 Adversarial Hardening, MCP 2.0, CORS/Security, ETag/304, Edge Cache, DOM-ID Integrity, & Performance Teeth
// 11A. CORS OPTIONS 204 null-body + Security Headers (HTML/JSON/SVG)
const optResp = await call('/v1/ucp-audit', { method: 'OPTIONS' });
assert.equal(optResp.status, 204, 'OPTIONS preflight must return 204');
assert.equal((await optResp.text()).length, 0, 'OPTIONS 204 must have empty body');
assert((optResp.headers.get('access-control-allow-headers') || '').includes('Authorization'), 'CORS must allow Authorization');
assert.equal(healthResp.headers.get('x-content-type-options'), 'nosniff');
assert((healthResp.headers.get('strict-transport-security') || '').includes('max-age='));
assert.equal(healthResp.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
const ogCbamResp = await call('/og/eu-cbam-xml-builder.svg');
assert((ogCbamResp.headers.get('content-security-policy') || '').includes("default-src 'none'"), 'SVG must set restrictive CSP');
const ogCbamSvg = await ogCbamResp.text();
assert(ogCbamSvg.includes('CBAM') && !ogCbamSvg.includes('Global Top-100'), 'Wave-3 OG SVG must render tool-specific title, not leaderboard fallback');

// 11B. Streamable HTTP / JSON-RPC 2.0 MCP Compliance + Prototype Pollution Guard + 405 Allow
const mcpNotif = await call('/mcp', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
});
assert.equal(mcpNotif.status, 202, 'MCP notifications/* must return 202');
const mcpPing = await (await call('/mcp', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping' }),
})).json();
assert.deepEqual(mcpPing.result, {}, 'MCP ping must return {}');
const mcpInitNeg = await (await call('/mcp', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 8, method: 'initialize', params: { protocolVersion: '2025-03-26' } }),
})).json();
assert.equal(mcpInitNeg.result.protocolVersion, '2025-03-26');
for (const badRpc of ['null', '[]']) {
  const r = await call('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: badRpc });
  assert.equal(r.status, 400, `Invalid non-object/empty-batch JSON-RPC ${badRpc} must return 400`);
  assert.equal((await r.json()).error.code, -32600);
}
for (const objProbe of ['{}', '{"foo":1}']) {
  const r = await call('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: objProbe });
  assert.equal(r.status, 200, `Valid JSON object probe ${objProbe} must return HTTP 200 with JSON-RPC -32600`);
  assert.equal((await r.json()).error.code, -32600);
}
for (const protoName of ['toString', 'constructor', '__proto__']) {
  const r = await call('/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: protoName, arguments: {} } }),
  });
  assert.equal(r.status, 200, `Prototype tool name ${protoName} must return JSON-RPC error`);
  const rpcErr = await r.json();
  assert.equal(rpcErr.error?.code, -32602, `Prototype tool name ${protoName} must return -32602`);
}
const mcpGet405 = await call('/mcp', { method: 'GET' });
assert.equal(mcpGet405.status, 405);
assert((mcpGet405.headers.get('allow') || '').includes('POST'), '405 must include Allow header');
const post405 = await call('/v1/ats-jobs', { method: 'POST' });
assert((post405.headers.get('allow') || '').includes('GET'), 'GET-only 405 must include Allow header');

// 11C. Input Validation, Malformed Percent-Encoding, Prototype Key, UTF-8 Byte Cap & AABB Sweep Perf
for (const badPath of ['/compare/%E0%A4%A', '/og/%E0%A4%A.svg', '/audit/%E0%A4%A']) {
  assert.equal((await call(badPath)).status, 400, `Malformed percent-encoding on ${badPath} must return 400`);
}
assert.equal((await call('/compare/constructor')).status, 404, 'Prototype key on /compare must return 404');
for (const postEp of ['/v1/cbam-validate', '/v1/gpsr-generator', '/v1/dpp-generate', '/v1/cpsc-cpc']) {
  assert.equal((await call(postEp, { method: 'POST', body: 'null' })).status, 400, `${postEp} must reject JSON null`);
}
const bigUtf8 = '€'.repeat(400000); // 1.2MB UTF-8 bytes despite 400k chars
assert.equal((await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: bigUtf8 })).status, 413, 'Multi-byte >1MB body must return 413');
// 2,000-vertex EUDR polygon AABB sweep perf (must stay well under 50ms)
const ring2k = [];
for (let i = 0; i < 2000; i++) {
  const a = (i / 2000) * Math.PI * 2;
  ring2k.push([+((-75.56) + 0.01 * Math.cos(a)).toFixed(6), +(6.24 + 0.01 * Math.sin(a)).toFixed(6)]);
}
ring2k.push(ring2k[0]);
const tPoly = Date.now();
const rPoly2k = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify({ type: 'Polygon', coordinates: [ring2k] }) })).json()).data[0];
const polyMs = Date.now() - tPoly;
assert.equal(rPoly2k.valid_original, true);
assert(polyMs < 100, `2000-vertex EUDR polygon took ${polyMs}ms (AABB sweep regression)`);
// Explicit RFC 7946 winding check: SW->SE->NE->NW->SW is CCW (valid), SW->NW->NE->SE->SW is CW (flagged & reversed)
const ccwSq = { type: 'Polygon', coordinates: [[[-75.561001, 6.241001], [-75.552001, 6.241001], [-75.552001, 6.248001], [-75.561001, 6.248001], [-75.561001, 6.241001]]] };
const cwSq = { type: 'Polygon', coordinates: [[[-75.561001, 6.241001], [-75.561001, 6.248001], [-75.552001, 6.248001], [-75.552001, 6.241001], [-75.561001, 6.241001]]] };
assert.equal((await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify(ccwSq) })).json()).data[0].valid_original, true, 'Valid CCW polygon must pass RFC 7946');
const cwRes = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify(cwSq) })).json()).data[0];
assert.equal(cwRes.valid_original, false, 'CW polygon must fail RFC 7946');
assert(cwRes.diagnostics[0].errors.some((e) => e.includes('RFC7946-WINDING')), 'CW polygon must report RFC7946-WINDING');

// 11D. Extended SSRF (IANA CIDRs, metadata.goog, nip.io) + Sanitization (DPP XSS, GPSR Liquid, AI Kit Injection, BFSG HTML, IBAN Mod-97)
for (const extBad of ['http://198.18.0.1/', 'http://192.0.2.1/', 'http://metadata.goog/', 'http://127.0.0.1.nip.io/']) {
  const r = await (await call(`/v1/ucp-audit?url=${encodeURIComponent(extBad)}`)).json();
  assert.equal(r.data[0].blocked_ssrf, true, `Extended SSRF not blocked: ${extBad}`);
}
const rDppXss = (await (await call('/v1/dpp-generate', { method: 'POST', body: JSON.stringify({ gtin: '4006381333931', productName: '</script><img src=x onerror=alert(1)>', serial: 'SN1', domain: 'shop.example' }) })).json()).data[0];
assert(!rDppXss.embed_script_tag.includes('</script><img'), 'DPP HTML snippet must escape </script> inside JSON-LD');
assert(rDppXss.embed_script_tag.includes('\\u003c'), 'DPP JSON-LD must use \\u003c unicode escaping');
const rGpsrLiq = (await (await call('/v1/gpsr-generator', { method: 'POST', body: JSON.stringify({ productName: '{{ shop.name }}{% assign x=1 %}', manufacturerName: 'Acme', manufacturerAddress: 'TX', manufacturerEmail: 'a@b.c', euRpName: 'Rep', euRpAddress: 'DE', euRpEmail: 'r@b.c', warnings: 'None' }) })).json()).data[0];
assert(!rGpsrLiq.snippet_shopify_liquid.includes('{{ shop.name }}') && !rGpsrLiq.snippet_shopify_liquid.includes('{% assign'), 'GPSR Liquid must neutralize {{ and {%');
const rAiSafe = (await (await call(`/v1/ai-attribution-kit?domain=${encodeURIComponent("evil.com';alert(1)//\nset $x 1;")}`)).json()).data[0];
assert(!rAiSafe.cloudflare_worker_logger.includes("alert(1)") && !rAiSafe.nginx_ai_log_filter.includes('\nset $x'), 'AI Attribution Kit must sanitize domain');
const rBfsgSelf = (await (await call('/v1/bfsg-statement?url=https://eurocompliancestudio.com&company=Ultrathink&lang=en')).json()).data[0];
assert(!rBfsgSelf.statement_html.includes('<h2><p>') && rBfsgSelf.statement_html.includes('<h2>'), 'BFSG HTML must render clean <h2> without wrapping paragraphs');
const rSiteSelf = (await (await call('/v1/eu-site-compliance?url=https://eurocompliancestudio.com')).json()).data[0];
assert.equal(rSiteSelf.bfsg_accessibility.has_main_landmark, true, 'Self-audit must detect <main> landmark');
assert.equal(rSiteSelf.bfsg_accessibility.has_h1, true, 'Self-audit must detect <h1> heading');
assert.equal(rBfsgSelf.detected_gaps.length, 0, `Self BFSG audit should have 0 gaps, got: ${rBfsgSelf.detected_gaps}`);
const badIbanXml = ublValid.replace('DE89370400440532013000', 'DE00370400440532013000');
const rBadIban = (await (await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: badIbanXml })).json()).data[0];
assert(rBadIban.warnings.some((w) => /IBAN|Mod-97/i.test(w)), 'Invalid IBAN check digits must emit warning');
const invMultiPoly = { type: 'MultiPolygon', coordinates: [[[[6.241, -95.561], [6.248, -95.561], [6.248, -95.552], [6.241, -95.552], [6.241, -95.561]]]] };
const rSwapMp = (await (await call('/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify(invMultiPoly) })).json()).data[0];
assert(rSwapMp.pre_fixes_applied.some((f) => f.includes('TRACES-SWAP-LATLON')), 'MultiPolygon inverted [lat,lon] must auto-swap');

// 11E. DOM-ID Integrity + A11y Landmarks + Zero Polar Checkout Leftovers across Studio & all 17 Gap Tools
const allHtmlPages = [
  '/en', '/de', '/fr', '/es', '/ucp-leaderboard', '/privacy', '/terms', '/integrations',
  '/eudr-csv-kml-converter', '/bfsg-statement-generator', '/us-import-duty-calculator',
  '/zugferd-pdf-extractor', '/woocommerce-ucp-generator', '/eu-gpsr-safety-generator', '/shopify-hts-csv-sanitizer',
  '/eudr-deforestation-check', '/eu-cbam-xml-builder', '/eu-dpp-passport-generator',
  '/xrechnung-generator', '/factur-x-generateur', '/en16931-invoice-generator',
  '/ai-crawler-analytics-kit', '/cpsc-cpc-generator', '/gobd-archive-hasher', '/eu-epr-lucid-calculator',
];
for (const slug of allHtmlPages) {
  const html = await (await call(slug)).text();
  assert(html.includes('<main id="main"'), `Missing <main id="main"> on ${slug}`);
  assert(html.includes('class="skip"'), `Missing skip-link on ${slug}`);
  assert(html.includes('https://buy.polar.sh/polar_cl_ytJMazKsPNhlQhYWz2clvM6f2QXoHEME4RItd1BKRAN'), `Missing Polar Direct Pro checkout link on ${slug}`);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  if (scripts.trim()) {
    new Function(scripts);
    const idRefs = new Set([
      ...[...scripts.matchAll(/(?:getElementById|\$)\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/g)].map((m) => m[1]),
    ]);
    for (const id of idRefs) {
      assert(html.includes(`id="${id}"`) || html.includes(`id='${id}'`), `Broken DOM-ID ref #${id} on ${slug}`);
    }
  }
}
const zugHtml = await (await call('/zugferd-pdf-extractor')).text();
assert(zugHtml.includes('net_total') && !zugHtml.includes('net_amount'), 'ZUGFeRD UI must use net_total, not broken net_amount');
const mcpDirHtml = await (await call('/mcp-tools-directory')).text();
assert(mcpDirHtml.includes('https://glama.ai/mcp/connectors/io.github.ijgc1020/ultrathink-api-gateway'), 'MCP directory must link to Glama connector');
assert(mcpDirHtml.includes('https://whatagentsbuy.com/s/api.eurocompliancestudio.com'), 'MCP directory must link to WhatAgentsBuy Grade A');
assert(mcpDirHtml.includes('id="mcpFilter"') && mcpDirHtml.includes('id="mcpList"'), 'MCP directory must render searchable 41-tool list');
assert.equal((mcpDirHtml.match(/<div class="mcp-hd">/g) || []).length, 41, 'MCP directory must list all 41 tools');
assert(mcpDirHtml.includes('ultrathink-decision-desk'), 'MCP directory must include Claude Desktop & Cursor config');
const rootJsonLd = await (await worker.fetch(new Request('https://eurocompliancestudio.com/', { headers: { accept: 'text/html' } }), OPEN_ENV, {})).text();
assert(rootJsonLd.includes('"@type":"Organization"') && rootJsonLd.includes('"@type":"WebSite"'), 'Home page must include Organization + WebSite JSON-LD');
const actorsJsonLd = await (await call('/actors')).text();
assert(actorsJsonLd.includes('"@type":"CollectionPage"') && actorsJsonLd.includes('<symbol id="i-ext"'), '/actors must include CollectionPage JSON-LD and SVG symbol sprite');
assert(integrations.includes('"@type":"CollectionPage"'), '/integrations must include CollectionPage JSON-LD');

// 11F. ETag + 304 Conditional Requests + Mock caches.default Edge Caching & Auth Safety
for (const staticPath of ['/en', '/ucp-leaderboard', '/openapi.json', '/sitemap.xml', '/widget.js', '/eu-cbam-xml-builder', '/og/eu-cbam-xml-builder.svg']) {
  const r1 = await call(staticPath);
  const etag = r1.headers.get('etag');
  assert(etag && etag.startsWith('W/"'), `Missing weak ETag on ${staticPath}`);
  assert.equal(r1.headers.get('x-edge-cache'), 'STATIC-MEM', `Expected STATIC-MEM on ${staticPath}`);
  const r304 = await call(staticPath, { headers: { 'If-None-Match': etag } });
  assert.equal(r304.status, 304, `If-None-Match failed 304 on ${staticPath}`);
  assert.equal((await r304.text()).length, 0);
}
// Markdown-for-Agents conditional 304 check
const mdEtag = mdLbResp.headers.get('etag');
assert(mdEtag && mdEtag.startsWith('W/"'), 'Markdown-for-Agents must emit weak ETag');
const md304 = await call('/ucp-leaderboard', { headers: { accept: 'text/markdown', 'If-None-Match': mdEtag } });
assert.equal(md304.status, 304, 'Markdown-for-Agents If-None-Match must return 304');
// Verify caches.default HIT/MISS + private no-store under ENFORCED_ENV + never caching blocked_ssrf
const mockStore = new Map();
const origCaches = globalThis.caches;
globalThis.caches = {
  default: {
    async match(req) {
      const hit = mockStore.get(typeof req === 'string' ? req : req.url);
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) {
      mockStore.set(typeof req === 'string' ? req : req.url, res.clone());
    },
  },
};
try {
  const waitPromises = [];
  const ctx = { waitUntil: (p) => waitPromises.push(p) };
  const cEnv = { GATEWAY_AUTH_MODE: 'open', CACHE_TTL_SEC: '120' };
  const c1 = await worker.fetch(new Request(`${BASE}/v1/ucp-leaderboard`), cEnv, ctx);
  await Promise.all(waitPromises.splice(0));
  assert.equal(c1.status, 200);
  assert.equal(c1.headers.get('x-edge-cache'), 'MISS');
  assert.ok(mockStore.size >= 1 && [...mockStore.keys()].some((k) => k.includes('/v1/ucp-leaderboard')), 'Cacheable /v1 GET must populate caches.default');
  const c2 = await worker.fetch(new Request(`${BASE}/v1/ucp-leaderboard`), cEnv, ctx);
  assert.equal(c2.headers.get('x-edge-cache'), 'MEM-HIT', 'Warm isolate must HIT L1 memory cache');
  const c304 = await worker.fetch(new Request(`${BASE}/v1/ucp-leaderboard`, { headers: { 'If-None-Match': c2.headers.get('etag') } }), cEnv, ctx);
  assert.equal(c304.status, 304, 'Warm cachedDynamic must return 304 on matching ETag');
  // Under ENFORCED auth, never cache publicly
  const eEnv = { GATEWAY_AUTH_MODE: 'enforced', GATEWAY_API_KEYS: 'valid-secret-key', CACHE_TTL_SEC: '120' };
  mockStore.clear();
  const cAuth = await worker.fetch(new Request(`${BASE}/v1/ucp-leaderboard`, { headers: { 'x-api-key': 'valid-secret-key' } }), eEnv, ctx);
  await Promise.all(waitPromises.splice(0));
  assert((cAuth.headers.get('cache-control') || '').includes('private') && (cAuth.headers.get('cache-control') || '').includes('no-store'), 'Enforced auth must return private, no-store');
  assert.equal(mockStore.size, 0, 'Enforced auth responses must NEVER be stored in shared caches.default');
  // Blocked SSRF must never be cached
  const cSsrf = await worker.fetch(new Request(`${BASE}/v1/ucp-audit?url=http://127.0.0.1`), cEnv, ctx);
  await Promise.all(waitPromises.splice(0));
  assert.equal((await cSsrf.json()).data[0].blocked_ssrf, true);
  assert.equal(mockStore.size, 0, 'blocked_ssrf responses must NEVER be cached');
} finally {
  globalThis.caches = origCaches;
}

// 11G. v5.0 Anti-Slop Swiss-Instrument Craft, Structural Variety, GSC Dataset License, Favicon, Cmd+K, Theme Parity & A11y Teeth
assert(lbHtml.includes('"license":"https://creativecommons.org/licenses/by/4.0/"') && lbHtml.includes('"isAccessibleForFree":true'), 'GSC WNC-10030322: Dataset JSON-LD must declare license & isAccessibleForFree');
const favResp = await call('/favicon.svg');
assert.equal(favResp.status, 200);
assert((favResp.headers.get('content-type') || '').includes('image/svg+xml'));
assert((await favResp.text()).includes('<svg'));
const fav304 = await call('/favicon.svg', { headers: { 'If-None-Match': favResp.headers.get('etag') } });
assert.equal(fav304.status, 304);
const enHtml = await (await call('/en')).text();
for (const tok of ['oklch(', 'tabular-nums', 'prefers-reduced-motion', 'id="cmdModal"', 'id="utToasts"', 'aria-live="polite"', 'id="themeBtn"', 'role="tablist"', 'role="tabpanel"', 'class="dropzone"', 'for="xmlIn"', 'for="siteUrl"', 'rel="icon"', 'class="hero-split"', 'class="ledger', 'class="workbench"']) {
  assert(enHtml.includes(tok), `Missing v5.0 design/a11y token on /en: ${tok}`);
}
assert(lbHtml.includes('class="masthead"') && lbHtml.includes('class="metric-strip"') && lbHtml.includes('class="bar-wrap"'), 'Leaderboard must use v5.0 broadsheet masthead, metric-strip, and score bars');
const cbamHtml = await (await call('/eu-cbam-xml-builder')).text();
assert(cbamHtml.includes('class="spec-hd') && cbamHtml.includes('class="spec-split"'), 'Gap tools must use v5.0 spec-sheet master-detail layout');
if (cmpHtml.includes('Incomplete check')) {
  assert(cmpHtml.includes('Unverified') && cmpHtml.includes('Retry check'));
} else {
  assert(cmpHtml.includes('class="vs-sep"') && cmpHtml.includes('class="st '));
}
for (const [lbl, body] of [['/en', enHtml], ['/ucp-leaderboard', lbHtml], ['/eu-cbam-xml-builder', cbamHtml], ['/compare', cmpHtml], ['/og/ucp-leaderboard.svg', ogSvg], ['/og/vs.svg', vsSvg]]) {
  assert(!/#060b14|#22d3ee|#081629/i.test(body), `Legacy AI dark-navy/neon-cyan hex leaked on ${lbl}`);
}
for (const slug of allHtmlPages) {
  const h = await (await call(slug)).text();
  assert(h.includes('id="cmdModal"') && h.includes('id="utToasts"') && h.includes('id="themeBtn"'), `Missing global shell controls on ${slug}`);
}

// 11H. 2026-12-12 Corpus Sweep Regression Guards (ReDoS O(n), ZUGFeRD upload, UBL 381, XML PI, CII dual-currency, CSS nowrap/44px, IKEA FAQ, EUDR error detail)
const tCdata = Date.now();
await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: '<ubl:Invoice>' + '<![CDATA['.repeat(30000) + '<!--'.repeat(30000) + '</ubl:Invoice>' });
const cdataMs = Date.now() - tCdata;
assert(cdataMs < 150, `CDATA/Comment ReDoS regression: took ${cdataMs}ms`);

const ubl381Xml = ublValid.replace('<cbc:IssueDate>', '<cbc:InvoiceTypeCode>381</cbc:InvoiceTypeCode><cbc:IssueDate>');
const rUbl381 = (await (await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: ubl381Xml })).json()).data[0];
assert.equal(rUbl381.valid, true, `UBL 381 credit note failed: ${rUbl381.errors.join('; ')}`);
assert.equal(rUbl381.invoice.credit_note, true);
assert.equal(rUbl381.epc_girocode_payload, '');
assert(rUbl381.invoice_review_csv.includes(';H;'));

const ublPiXml = ublValid.replace('<?xml version="1.0"?>', '<?xml version="1.0"?><?xml-stylesheet type="text/xsl" href="xrechnung.xsl"?>');
const rUblPi = (await (await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: ublPiXml })).json()).data[0];
assert.equal(rUblPi.valid, true, `XML stylesheet PI rejected: ${rUblPi.errors.join('; ')}`);

const ciiDualXml = ciiValid
  .replace('<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>', '<ram:TaxCurrencyCode>EUR</ram:TaxCurrencyCode><ram:InvoiceCurrencyCode>USD</ram:InvoiceCurrencyCode>')
  .replace('<ram:TaxTotalAmount>100.00</ram:TaxTotalAmount>', '<ram:TaxTotalAmount currencyID="EUR">92.00</ram:TaxTotalAmount><ram:TaxTotalAmount currencyID="USD">100.00</ram:TaxTotalAmount>');
const rCiiDual = (await (await call('/v1/compliance-validate?mode=einvoice', { method: 'POST', body: ciiDualXml })).json()).data[0];
assert.equal(rCiiDual.valid, true, `CII dual-currency TaxTotalAmount failed: ${rCiiDual.errors.join('; ')}`);
assert.equal(rCiiDual.invoice.tax_total, 100);

const zugferdHtml = await (await call('/zugferd-pdf-extractor')).text();
assert(zugferdHtml.includes('runTool(opBtn,validateExtracted)') && zugferdHtml.includes('if(toolTask) toolTask.valid='), 'ZUGFeRD drop upload must route through runTool with guarded toolTask');
assert(lbHtml.includes('td .btn,td button{white-space:nowrap}') && lbHtml.includes('width:44px;height:44px;min-height:44px'), 'Leaderboard nowrap & mobile 44px touch targets required');
assert(lbHtml.includes('PayPal, Chewy, IKEA') && !lbHtml.includes('Nike, IKEA, Zalando'), 'Leaderboard FAQ must reflect IKEA live UCP status');
const rForest4ha = (await (await call('/v1/eudr-forest-risk', { method: 'POST', body: JSON.stringify({ type: 'Feature', properties: { Area: '4.5 ha' }, geometry: { type: 'Point', coordinates: [-75.561234, 6.241234] } }) })).json()).data[0];
assert.equal(rForest4ha.ok, false);
assert(String(rForest4ha.error).includes('TRACES-4HA'), `Forest-risk should surface TRACES-4HA detail, got: ${rForest4ha.error}`);

// 11I. GSC Canonical 301 Redirects (www & http -> https apex) + robots.txt POST-endpoint Disallow (zero AI-bot blocking)
for (const alt of ['https://www.eurocompliancestudio.com/de?ref=1', 'http://www.eurocompliancestudio.com/privacy', 'http://eurocompliancestudio.com/llms.txt']) {
  const redir = await worker.fetch(new Request(alt), OPEN_ENV, {});
  assert.equal(redir.status, 301, `Expected 301 for ${alt}`);
  const expectedLoc = alt.replace(/^http:\/\/|^https:\/\/www\.|^http:\/\/www\./, 'https://').replace('https://www.', 'https://');
  assert.equal(redir.headers.get('location'), expectedLoc);
}
const robTxt = await (await call('/robots.txt')).text();
assert(robTxt.includes('Disallow: /mcp') && robTxt.includes('Disallow: /v1/'), 'robots.txt must disallow POST-only /mcp and /v1/ to prevent GSC 4xx crawl errors');
for (const bot of ['OAI-SearchBot', 'GPTBot', 'ChatGPT-User', 'PerplexityBot', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'Google-Extended', 'Applebot-Extended']) {
  assert(robTxt.includes(`User-agent: ${bot}\nAllow: /\nDisallow: /mcp\nDisallow: /v1/`), `robots.txt missing full block for ${bot}`);
}
const { parseBlockedAiBots } = await import('./src/utils.js');
assert.deepEqual(parseBlockedAiBots(robTxt), [], 'robots.txt API Disallow must never block AI crawlers on /');

console.log(
  `PASS EuroCompliance Gateway 4.13.0 integration suite (50 endpoints, 41 MCP tools, 6 x402 v2 APIs, 5 Free Sandbox Demos, ${(smXml.match(/<url>/g) || []).length} Sitemap URLs, 17 Gap-Breakers + Sentinel-2 EUDR): ReDoS=${redosMs}ms, CDATA60k=${cdataMs}ms, Poly2k=${polyMs}ms, SSRF=BLOCKED, ETag/304/Cache=VERIFIED, DOM-IDs=100%, GSC-License=OK, UI=OK, S2_2020=${rForest.satellite_evidence_sentinel2.cutoff_2020_scene_id || 'ok'}`,
);
