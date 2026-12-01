import assert from 'node:assert/strict';
import worker from './src/index.js';

const h = await worker.fetch(new Request('https://edge.example/health'), {}, {});
assert.equal(h.status, 200);
assert.equal((await h.json()).engines, 10);

const oa = await worker.fetch(new Request('https://edge.example/openapi.json'), {}, {});
const spec = await oa.json();
assert.equal(spec.servers[0].url, 'https://edge.example');
assert.equal(Object.keys(spec.paths).length, 10);

// Adversarial 401 auth test
const unauth = await worker.fetch(
  new Request('https://edge.example/v1/seo-geo-audit?urls=https://apify.com'),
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
assert.equal((await mcpList.json()).result.tools.length, 10);

// Live end-to-end SEO/GEO + ATS + Biotech edge check
const seo = await worker.fetch(new Request('https://edge.example/v1/seo-geo-audit?urls=https://apify.com'), {}, {});
const seoBody = await seo.json();
assert.equal(seo.status, 200);
assert.equal(seoBody.count, 1);
assert.ok(seoBody.data[0].seo_score >= 70 && seoBody.data[0].ai_geo_score >= 70);

const ats = await worker.fetch(new Request('https://edge.example/v1/ats-jobs?companies=ashby:linear&limit=5'), {}, {});
const atsBody = await ats.json();
assert.equal(ats.status, 200);
assert.ok(atsBody.count > 0);

console.log(`PASS Cloudflare Worker Edge Gateway: SEO=${seoBody.data[0].seo_score}/${seoBody.data[0].ai_geo_score} (${seoBody.latency_ms}ms), ATS=${atsBody.count} rows (${atsBody.latency_ms}ms), 401 auth + 10 MCP tools verified!`);
