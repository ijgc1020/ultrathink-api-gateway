import assert from 'node:assert/strict';
import worker from './src/index.js';

// 1. Health & OpenAPI v2.0 (21 paths incl. POST compliance-validate)
const h = await worker.fetch(new Request('https://edge.example/health'), {}, {});
assert.equal(h.status, 200);
const hBody = await h.json();
assert.equal(hBody.version, '2.0.0');
assert.ok(hBody.engines >= 20, `Expected >=20 endpoints, got ${hBody.engines}`);

const oa = await worker.fetch(new Request('https://edge.example/openapi.json'), {}, {});
const spec = await oa.json();
assert.equal(spec.servers[0].url, 'https://edge.example');
assert.ok(Object.keys(spec.paths).length >= 20);

// 2. Multilingual EuroCompliance Studio HTML + /llms.txt + /sitemap.xml
for (const route of ['/studio', '/en', '/de', '/fr', '/es']) {
  const sr = await worker.fetch(new Request(`https://edge.example${route}`), {}, {});
  assert.equal(sr.status, 200);
  const html = await sr.text();
  assert.ok(html.includes('EuroCompliance Studio') && html.includes('application/ld+json'));
}
const llms = await worker.fetch(new Request('https://edge.example/llms.txt'), {}, {});
assert.equal(llms.status, 200);
assert.ok((await llms.text()).includes('EuroCompliance Studio'));

// 3. Adversarial 401 Auth Gate & 22 MCP Tools
const unauth = await worker.fetch(
  new Request('https://edge.example/v1/taiwan-monthly-revenue?symbols=2330'),
  { GATEWAY_AUTH_MODE: 'enforced', GATEWAY_API_KEYS: 'secret-test-key' },
  {},
);
assert.equal(unauth.status, 401);

const mcpList = await worker.fetch(
  new Request('https://edge.example/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': 'secret-test-key' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  }),
  { GATEWAY_AUTH_MODE: 'enforced', GATEWAY_API_KEYS: 'secret-test-key' },
  {},
);
assert.equal(mcpList.status, 200);
const tools = (await mcpList.json()).result.tools;
assert.ok(tools.length >= 20, `Expected >=20 MCP tools, got ${tools.length}`);

// 4. Deterministic XRechnung 3.0.2 EN 16931 Validator (Valid + Invalid BR-DE-15 negative test!)
const validXml = `<ubl:Invoice><cbc:CustomizationID>urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID><cbc:ID>RE-1</cbc:ID><cbc:IssueDate>2026-12-01</cbc:IssueDate><cbc:BuyerReference>991-123</cbc:BuyerReference><cac:AccountingSupplierParty><cbc:RegistrationName>Acme GmbH</cbc:RegistrationName></cac:AccountingSupplierParty><cac:AccountingCustomerParty><cbc:RegistrationName>Client AG</cbc:RegistrationName></cac:AccountingCustomerParty><cac:PaymentMeans><cbc:ID>DE89370400440532013000</cbc:ID></cac:PaymentMeans><cac:TaxTotal><cbc:TaxAmount>19.00</cbc:TaxAmount></cac:TaxTotal><cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount>100.00</cbc:TaxExclusiveAmount><cbc:PayableAmount>119.00</cbc:PayableAmount></cac:LegalMonetaryTotal></ubl:Invoice>`;
const rValid = await (await worker.fetch(new Request('https://edge.example/v1/compliance-validate?mode=einvoice', { method: 'POST', body: validXml }), {}, {})).json();
assert.equal(rValid.data[0].valid, true);
assert.ok(rValid.data[0].datev_extf_csv.startsWith('"EXTF";700;21'));
assert.ok(rValid.data[0].epc_girocode_payload.includes('DE89370400440532013000'));

const badXml = validXml.replace('<cbc:BuyerReference>991-123</cbc:BuyerReference>', '').replace('119.00', '999.00');
const rBad = await (await worker.fetch(new Request('https://edge.example/v1/compliance-validate?mode=einvoice', { method: 'POST', body: badXml }), {}, {})).json();
assert.equal(rBad.data[0].valid, false);
assert.ok(rBad.data[0].errors.some((e) => e.includes('BR-DE-15')));
assert.ok(rBad.data[0].errors.some((e) => e.includes('BR-CO-15')));

// 5. Deterministic EUDR TRACES GeoJSON Validator & Auto-Repairer (Broken -> Fixed!)
const brokenGeo = {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature',
    properties: { ProducerName: 'Test Coffee' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [[-75.561, 6.241], [-75.561, 6.248], [-75.552, 6.248], [-75.552, 6.241]],
        [[-75.558, 6.243], [-75.556, 6.243], [-75.556, 6.245], [-75.558, 6.245], [-75.558, 6.243]],
      ],
    },
  }],
};
const rGeo = await (await worker.fetch(new Request('https://edge.example/v1/compliance-validate?mode=eudr', { method: 'POST', body: JSON.stringify(brokenGeo) }), {}, {})).json();
assert.equal(rGeo.data[0].valid_original, false);
assert.ok(rGeo.data[0].diagnostics[0].errors.some((e) => e.includes('TRACES-HOLES')));
assert.ok(rGeo.data[0].diagnostics[0].errors.some((e) => e.includes('TRACES-UNCLOSED')));
assert.equal(rGeo.data[0].repaired_geojson.features[0].geometry.coordinates.length, 1, 'Hole must be stripped');
assert.ok(rGeo.data[0].total_area_ha > 50, `Expected ~77 ha, got ${rGeo.data[0].total_area_ha}`);

// 6. Live Upstream Cross-Nation Spot Checks (TWSE TSMC, USITC HTS, EU TED, FR INSEE, EU VIES, EU CTIS, Global Recalls, EU Site Compliance)
const tw = await (await worker.fetch(new Request('https://edge.example/v1/taiwan-monthly-revenue?symbols=2330,2317'), {}, {})).json();
assert.ok(tw.count >= 2 && tw.data.some((x) => x.company_code === '2330' && x.monthly_revenue_twd_thousands > 0));

const hts = await (await worker.fetch(new Request('https://edge.example/v1/tariff-hts-lookup?keyword=laptop&country=US'), {}, {})).json();
assert.ok(hts.count > 0 && hts.data[0].hts_code);

const ted = await (await worker.fetch(new Request('https://edge.example/v1/eu-ted-tenders?countries=DEU&limit=3'), {}, {})).json();
assert.ok(ted.count > 0 && ted.data[0].publication_number);

const fr = await (await worker.fetch(new Request('https://edge.example/v1/eu-kyb-registry?country=FR&q=mistral&limit=2'), {}, {})).json();
assert.ok(fr.count > 0 && fr.data[0].siren);

const ctis = await (await worker.fetch(new Request('https://edge.example/v1/eu-ctis-trials?keyword=oncology&limit=2'), {}, {})).json();
assert.ok(ctis.count > 0 && ctis.data[0].ct_number);

const rec = await (await worker.fetch(new Request('https://edge.example/v1/global-recalls?source=FR&limit=3'), {}, {})).json();
assert.ok(rec.count > 0 && rec.data[0].source === 'FR_RAPPELCONSO');

const site = await (await worker.fetch(new Request('https://edge.example/v1/eu-site-compliance?url=https://apify.com'), {}, {})).json();
assert.equal(site.count, 1);
assert.equal(site.data[0].email_auth.has_dmarc, true);

console.log(
  `PASS Edge Gateway v2.0 + EuroCompliance Studio (${hBody.engines} endpoints, ${tools.length} MCP tools): ` +
  `TSMC_Rev=${tw.data[0].monthly_revenue_twd_thousands}, HTS=${hts.count}, TED=${ted.count}, FR_KYB=${fr.count}, ` +
  `CTIS=${ctis.count}, Recalls=${rec.count}, EUDR_Ha=${rGeo.data[0].total_area_ha}, EU_Site=${site.data[0].compliance_score}/100`,
);
