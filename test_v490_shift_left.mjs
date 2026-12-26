import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import worker from './src/index.js';
import { clearL1EdgeCache, runEdgeCached } from './src/edge_cache.js';
import { cachedDynamic } from './src/ssr_kit.js';
import { compareTwoDomainsUcp } from './src/viral_agentic.js';

const API = 'https://api.eurocompliancestudio.com';
const SITE = 'https://eurocompliancestudio.com';
const OPEN_ENV = { GATEWAY_AUTH_MODE: 'open', CACHE_TTL_SEC: '120' };

const callApi = (path, init = {}, env = OPEN_ENV) => worker.fetch(new Request(API + path, init), env, {});
const callSite = (path, init = {}, env = OPEN_ENV) => worker.fetch(new Request(SITE + path, init), env, {});
const postMcp = (path, body, headers = {}, env = OPEN_ENV) => callApi(path, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
}, env);

test('1. Edge 12-socket gate: compareTwoDomainsUcp and /audit/<domain> cap concurrent outbound fetches <= 4', async (t) => {
  let inFlight = 0;
  let maxInFlight = 0;
  let totalCalls = 0;

  t.mock.method(globalThis, 'fetch', async (url) => {
    totalCalls++;
    inFlight++;
    if (inFlight > maxInFlight) maxInFlight = inFlight;
    await new Promise((r) => setTimeout(r, 12));
    try {
      const u = new URL(typeof url === 'string' ? url : url.url);
      if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') {
        return Response.json({ Status: 0, Answer: [] });
      }
      if (u.pathname === '/' || u.pathname === '') {
        return new Response('<html lang="en"><body><main><h1>OK</h1></main></body></html>', {
          status: 200, headers: { 'content-type': 'text/html' },
        });
      }
      return new Response('missing', { status: 404 });
    } finally {
      inFlight--;
    }
  });

  const cmp = await compareTwoDomainsUcp('gate-a-v490.example', 'gate-b-v490.example');
  assert.equal(cmp.status, 200);
  assert.equal(totalCalls, 12, 'Dual-domain UCP compare executes 12 probes total');
  assert.ok(maxInFlight <= 4, `compareTwoDomainsUcp exceeded 4-socket cap: maxInFlight=${maxInFlight}`);

  inFlight = 0;
  maxInFlight = 0;
  totalCalls = 0;
  const auditRes = await callSite('/audit/gate-audit-v490.example');
  assert.equal(auditRes.status, 200);
  assert.ok(totalCalls >= 10, `Expected >=10 probes on /audit/<domain>, got ${totalCalls}`);
  assert.ok(maxInFlight <= 4, `/audit/<domain> exceeded 4-socket cap: maxInFlight=${maxInFlight}`);
});

test('2. Bare /compare and Chrome Extension /compare?a=...&b=... fall back to snapshot on partial live probes', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('upstream unavailable', { status: 503 }));

  for (const p of ['/compare', '/compare?a=shopify.com&b=amazon.com', '/compare?a=Allbirds.com&b=Amazon.com']) {
    const res = await callSite(p);
    assert.equal(res.status, 200, `${p} must fall back to 200 snapshot`);
    assert.equal(res.headers.get('cache-control'), 'public, max-age=60');
    const html = await res.text();
    assert.match(html, /Snapshot \d{4}-\d{2}-\d{2} UTC/, `${p} missing snapshot notice`);
  }

  // Non-benchmark domains still return uncached incomplete report
  const unk = await callSite('/compare?a=unknown-v490-a.example&b=unknown-v490-b.example');
  assert.equal(unk.status, 200);
  assert.match(unk.headers.get('cache-control') || '', /no-store/);
  assert.match(await unk.text(), /Incomplete check/);
});

test('3. Cache L2 uses zone-owned hostname and caches.default.put() strips unsupported stale-while-revalidate', async (t) => {
  const store = new Map();
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      default: {
        async match(req) {
          const hit = store.get(typeof req === 'string' ? req : req.url);
          return hit ? hit.clone() : undefined;
        },
        async put(req, res) {
          store.set(typeof req === 'string' ? req : req.url, res.clone());
        },
      },
    },
  });
  t.after(() => {
    if (prev) Object.defineProperty(globalThis, 'caches', prev);
    else delete globalThis.caches;
    clearL1EdgeCache();
  });

  clearL1EdgeCache();
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const r1 = await runEdgeCached('v490:zone-host', 90, async () => ({ ok: true, v: 490 }), ctx);
  await Promise.all(waits.splice(0));
  assert.equal(r1.cacheStatus, 'MISS');
  const keys = [...store.keys()];
  assert.equal(keys.length, 1);
  assert.ok(keys[0].startsWith('https://api.eurocompliancestudio.com/__edge_cache/v490/'), `Unexpected L2 cache key: ${keys[0]}`);
  assert.ok(!keys[0].includes('ultrathink.internal'));

  clearL1EdgeCache();
  const r2 = await runEdgeCached('v490:zone-host', 90, async () => { throw Error('should hit L2'); }, ctx);
  assert.equal(r2.cacheStatus, 'L2_HIT');
  assert.equal(r2.data.v, 490);

  // cachedDynamic: putHeaders must omit stale-while-revalidate while client response retains it
  const dynKey = 'https://api.eurocompliancestudio.com/v490-swr-test';
  const miss = await cachedDynamic(new Request(dynKey), dynKey, 120, 300, async () => ({
    status: 200, body: '{"ok":true}', headers: { 'content-type': 'application/json; charset=utf-8' },
  }), ctx, false, true);
  await Promise.all(waits.splice(0));
  assert.equal(miss.headers.get('cache-control'), 'public, max-age=120, s-maxage=120, stale-while-revalidate=300');
  const stored = store.get(dynKey);
  assert.ok(stored, 'cachedDynamic must call caches.default.put');
  assert.equal(stored.headers.get('cache-control'), 'public, max-age=120, s-maxage=120');
  assert.ok(!stored.headers.get('cache-control').includes('stale-while-revalidate'));

  // EDGE-HIT restores stale-while-revalidate on client HTTP response
  const dynKey2 = 'https://api.eurocompliancestudio.com/v490-swr-edge-hit';
  store.set(dynKey2, stored.clone());
  const edgeHit = await cachedDynamic(new Request(dynKey2), dynKey2, 120, 300, async () => { throw Error('must hit L2'); }, ctx, false, true);
  assert.equal(edgeHit.headers.get('x-edge-cache'), 'EDGE-HIT');
  assert.equal(edgeHit.headers.get('cache-control'), 'public, max-age=120, s-maxage=120, stale-while-revalidate=300');
});

test('4. Scoped vertical MCP endpoints (/mcp/desk, /sec, /markets, /crypto, /eu, /web) + ?toolset + ?tools + X-MCP-Toolsets', async () => {
  const listTools = async (path, headers = {}) => {
    const res = await postMcp(path, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, headers);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('mcp-protocol-version'), '2025-11-25');
    return (await res.json()).result.tools;
  };

  const full = await listTools('/mcp');
  assert.equal(full.length, 41);

  const expected = {
    '/mcp/desk': 5,
    '/mcp/sec': 4,
    '/mcp/markets': 2,
    '/mcp/crypto': 1,
    '/mcp/eu': 21,
    '/mcp/web': 13,
  };
  for (const [route, count] of Object.entries(expected)) {
    const scoped = await listTools(route);
    assert.equal(scoped.length, count, `${route} expected ${count} tools, got ${scoped.length}`);
  }

  const deskTools = await listTools('/mcp/desk');
  assert.deepEqual(
    deskTools.map((t) => t.name),
    ['equity_dd_verdict', 'prediction_market_edge', 'token_safety_verdict', 'company_compliance_dd', 'safe_web_extract'],
  );
  assert.ok(JSON.stringify(deskTools).length < JSON.stringify(full).length * 0.35, '/mcp/desk must cut schema size dramatically');

  const multiToolset = await listTools('/mcp?toolset=sec,markets');
  assert.equal(multiToolset.length, 6);

  const customTools = await listTools('/mcp?tools=equity_dd_verdict,safe_web_extract');
  assert.deepEqual(customTools.map((t) => t.name), ['equity_dd_verdict', 'safe_web_extract']);

  const hdrTools = await listTools('/mcp', { 'X-MCP-Toolsets': 'crypto,markets' });
  assert.equal(hdrTools.length, 3);
});

test('5. MCP 2025-11-25 full parity: ASR 200 -32600, client response 202, DELETE 204, batch 1..20, prompts, logging, completions & telemetry', async (t) => {
  // ASR probes: valid JSON objects missing jsonrpc/method -> HTTP 200 -32600; bad syntax -> 400 -32700
  for (const body of ['{}', '{"probe":true}']) {
    const r = await postMcp('/mcp', body);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).error.code, -32600);
  }
  const badJson = await postMcp('/mcp', '{invalid-json');
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, -32700);

  // Client JSON-RPC response -> HTTP 202 with full BASE_HEADERS & MCP-Protocol-Version
  const clientRes = await postMcp('/mcp', { jsonrpc: '2.0', id: 99, result: { ok: true } }, { 'MCP-Protocol-Version': '2025-11-25' });
  assert.equal(clientRes.status, 202);
  assert.equal(clientRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(clientRes.headers.get('access-control-allow-origin'), '*');
  assert.equal(clientRes.headers.get('mcp-protocol-version'), '2025-11-25');

  // Notifications -> HTTP 202 with full BASE_HEADERS
  const notif = await postMcp('/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notif.status, 202);
  assert.equal(notif.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(notif.headers.get('mcp-protocol-version'), '2025-11-25');

  // DELETE /mcp and /mcp/desk -> 204 + CORS allows DELETE
  for (const p of ['/mcp', '/mcp/desk']) {
    const del = await callApi(p, { method: 'DELETE' });
    assert.equal(del.status, 204);
    assert.equal(del.headers.get('access-control-allow-origin'), '*');
    assert.equal(del.headers.get('mcp-protocol-version'), '2025-11-25');
  }
  const opt = await callApi('/mcp', { method: 'OPTIONS' });
  assert.ok((opt.headers.get('access-control-allow-methods') || '').includes('DELETE'));
  assert.ok((opt.headers.get('access-control-allow-headers') || '').includes('X-MCP-Toolsets'));

  // Batch up to 20 allowed; 0 or 21 rejected with -32600
  const batch20 = await postMcp('/mcp', Array.from({ length: 20 }, (_, i) => ({ jsonrpc: '2.0', id: i + 1, method: 'ping' })));
  assert.equal(batch20.status, 200);
  assert.equal((await batch20.json()).length, 20);
  const batch21 = await postMcp('/mcp', Array.from({ length: 21 }, (_, i) => ({ jsonrpc: '2.0', id: i + 1, method: 'ping' })));
  assert.equal(batch21.status, 400);
  assert.equal((await batch21.json()).error.code, -32600);

  // initialize advertises prompts & logging capabilities and echoes negotiated protocol version
  const initRes = await postMcp('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.equal(initRes.headers.get('mcp-protocol-version'), '2025-03-26');
  const init = (await initRes.json()).result;
  assert.deepEqual(init.capabilities.prompts, { listChanged: false });
  assert.deepEqual(init.capabilities.logging, {});

  // prompts/list & prompts/get (all 6 workflows)
  const pList = (await (await postMcp('/mcp', { jsonrpc: '2.0', id: 2, method: 'prompts/list' })).json()).result.prompts;
  assert.deepEqual(
    pList.map((p) => p.name),
    ['sec-insider-dd', 'polymarket-edge', 'token-safety-audit', 'eu-company-kyb', 'einvoice-preflight', 'storefront-geo-audit'],
  );
  const pGet = (await (await postMcp('/mcp', {
    jsonrpc: '2.0', id: 3, method: 'prompts/get', params: { name: 'sec-insider-dd', arguments: { ticker: 'AAPL' } },
  })).json()).result;
  assert.equal(pGet.messages[0].role, 'user');
  assert.ok(pGet.messages[0].content.text.includes('AAPL'));
  const pUnk = await (await postMcp('/mcp', { jsonrpc: '2.0', id: 4, method: 'prompts/get', params: { name: 'nope' } })).json();
  assert.equal(pUnk.error.code, -32602);

  // logging/setLevel & completion/complete
  const logOk = await (await postMcp('/mcp', { jsonrpc: '2.0', id: 5, method: 'logging/setLevel', params: { level: 'info' } })).json();
  assert.deepEqual(logOk.result, {});
  const logBad = await (await postMcp('/mcp', { jsonrpc: '2.0', id: 6, method: 'logging/setLevel', params: { level: 'verbose' } })).json();
  assert.equal(logBad.error.code, -32602);

  const comp = (await (await postMcp('/mcp', {
    jsonrpc: '2.0', id: 7, method: 'completion/complete',
    params: { ref: { type: 'ref/prompt', name: 'sec-insider-dd' }, argument: { name: 'ticker', value: 'N' } },
  })).json()).result.completion;
  assert.deepEqual(comp.values, ['NVDA']);

  // Structured redacted telemetry on tools/call (zero secret/arg leakage)
  const logs = [];
  t.mock.method(console, 'log', (line) => logs.push(String(line)));
  await postMcp('/mcp/web', {
    jsonrpc: '2.0', id: 8, method: 'tools/call',
    params: { name: 'get_ai_attribution_kit', arguments: { domain: 'secret-domain-arg.example' } },
  }, { 'user-agent': 'Cursor-MCP/1.0', 'x-api-key': 'super-secret-api-key' });
  const tel = logs.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((x) => x?.event === 'mcp_tool_call');
  assert.ok(tel, 'Expected structured mcp_tool_call telemetry log');
  assert.equal(tel.tool, 'get_ai_attribution_kit');
  assert.equal(tel.vertical, 'web');
  assert.equal(tel.status, 'ok');
  assert.equal(tel.client, 'Cursor-MCP/1.0');
  assert.ok(!JSON.stringify(tel).includes('super-secret-api-key'));
  assert.ok(!JSON.stringify(tel).includes('secret-domain-arg.example'));
});

test('6. Tool Schema Hygiene: all 41 tools have title, vatRatePct maximum nested inside anyOf, overlapping descriptions disambiguated', async () => {
  const tools = (await (await postMcp('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' })).json()).result.tools;
  assert.equal(tools.length, 41);
  for (const tool of tools) {
    assert.ok(typeof tool.title === 'string' && tool.title.trim().length > 2, `${tool.name} missing human-readable title`);
  }
  const einv = tools.find((t) => t.name === 'generate_einvoice_xml');
  const vatSchema = einv.inputSchema.properties.vatRatePct;
  assert.equal(Object.hasOwn(vatSchema, 'maximum'), false, 'vatRatePct must not put maximum alongside anyOf');
  const numBranch = vatSchema.anyOf.find((b) => b.type === 'number');
  assert.equal(numBranch.maximum, 30);

  const byName = Object.fromEntries(tools.map((t) => [t.name, t.description]));
  assert.ok(byName.seo_geo_audit.includes('eu_site_compliance') && byName.seo_geo_audit.includes('ucp_commerce_audit'));
  assert.ok(byName.equity_dd_verdict.includes('sec_form4_cash_buys'));
  assert.ok(byName.sec_form4_cash_buys.includes('equity_dd_verdict'));
});

test('7. Discovery, ASR verify, security.txt, glama.json, /.well-known/mcp, /sec-insider-export, server-card, api. HTML, robots.txt & unified UCP', async () => {
  const asr = await callApi('/.well-known/asr-verify.txt');
  assert.equal(asr.status, 200);
  assert.match(asr.headers.get('content-type') || '', /^text\/plain/);
  assert.equal(await asr.text(), 'asr-verify=dfdbe9ba04933a594fd8fddacf429e4c wallet=0xd2ede8238fbc6ace4c64627f9369d971935ad26c\n');

  const sec = await callSite('/.well-known/security.txt');
  assert.equal(sec.status, 200);
  const secTxt = await sec.text();
  assert.ok(secTxt.includes('Contact: mailto:security@eurocompliancestudio.com'));
  assert.ok(secTxt.includes('Expires: 2027-12-21T00:00:00.000Z'));
  assert.ok(secTxt.includes('Canonical: https://eurocompliancestudio.com/.well-known/security.txt'));

  const glama = await callApi('/.well-known/glama.json');
  assert.equal(glama.status, 200);
  assert.deepEqual(await glama.json(), {
    $schema: 'https://glama.ai/mcp/schemas/connector.json',
    maintainers: ['ijgc1020'],
  });

  const wkMcp = await callSite('/.well-known/mcp');
  assert.equal(wkMcp.status, 200);
  const card = await wkMcp.json();
  assert.equal(card.remotes[0].url, 'https://api.eurocompliancestudio.com/mcp');
  assert.equal(card.endpoint, 'https://api.eurocompliancestudio.com/mcp');
  assert.equal(card.scoped_endpoints.desk, 'https://api.eurocompliancestudio.com/mcp/desk');
  assert.equal(Object.keys(card.scoped_endpoints).length, 6);
  assert.ok(!card.$schema.includes('server-card.schema.json'));
  assert.equal(card.tools[0].annotations.readOnlyHint, true);
  assert.equal(Object.hasOwn(card.tools[0], 'readOnlyHint'), false);

  const redir = await callSite('/sec-insider-export');
  assert.equal(redir.status, 301);
  assert.equal(redir.headers.get('location'), '/benchmarks?format=html');

  // api.eurocompliancestudio.com/ HTML vs JSON content negotiation
  const apiHtmlRes = await callApi('/', { headers: { accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' } });
  assert.equal(apiHtmlRes.status, 200);
  assert.match(apiHtmlRes.headers.get('content-type') || '', /^text\/html/);
  const apiHtml = await apiHtmlRes.text();
  assert.ok(apiHtml.includes('<title>Ultrathink Agent Decision Desk — 41-Tool Remote MCP & x402 API</title>'));
  assert.ok(apiHtml.includes('Open-source 41-tool remote Streamable HTTP MCP server'));

  const apiJsonRes = await callApi('/?format=json', { headers: { accept: 'text/html' } });
  assert.match(apiJsonRes.headers.get('content-type') || '', /^application\/json/);
  assert.equal((await apiJsonRes.json()).status, 'ok');

  const apiRobots = await (await callApi('/robots.txt')).text();
  assert.ok(apiRobots.includes('Sitemap: https://eurocompliancestudio.com/sitemap.xml'));

  // Unified host inside /.well-known/ucp
  const ucpDoc = await (await callApi('/.well-known/ucp')).json();
  for (const svc of ucpDoc.ucp.services['com.eurocompliancestudio.compliance']) {
    for (const k of ['spec', 'schema', 'endpoint']) {
      assert.equal(new URL(svc[k]).hostname, 'eurocompliancestudio.com', `Host mismatch in /.well-known/ucp ${k}: ${svc[k]}`);
    }
  }
});

test('8. Shift-Left UX, configs & plugin manifests: playground, 1-click install bar, /benchmarks 6 routes, /integrations, wrangler.toml, server.json & .claude-plugin', async () => {
  for (const [label, res] of [
    ['/', await callSite('/', { headers: { accept: 'text/html' } })],
    ['/mcp-tools-directory', await callSite('/mcp-tools-directory', { headers: { accept: 'text/html' } })],
  ]) {
    const html = await res.text();
    for (const token of [
      'cursor.com/en/install-mcp?name=ultrathink-desk',
      'vscode.dev/redirect/mcp/install?name=ultrathink-desk',
      'claude mcp add --transport http ultrathink https://api.eurocompliancestudio.com/mcp/desk',
      'codex mcp add ultrathink --url https://api.eurocompliancestudio.com/mcp/desk',
      'npx skills add ijgc1020/ultrathink-api-gateway',
      '/v1/demo/equity-dd?ticker=NVDA',
      '/v1/demo/prediction-edge?query=bitcoin',
      '/v1/demo/token-verdict?chain=solana&address=So11111111111111111111111111111111111111112',
      '/v1/demo/company-compliance-dd?q=mistral&country=FR',
      '/v1/demo/web-extract?url=https://eurocompliancestudio.com&max_chars=4000',
    ]) {
      assert.ok(html.includes(token), `${label} missing ${token}`);
    }
  }

  // /benchmarks global topbar + all 6 x402 routes + updated_utc
  const benchHtml = await (await callSite('/benchmarks?format=html')).text();
  for (const tok of ['href="/ucp-leaderboard"', 'href="/mcp-tools-directory"', 'href="/integrations"', '/v1/x402/insider-trades', '/v1/x402/equity-dd']) {
    assert.ok(benchHtml.includes(tok), `/benchmarks missing ${tok}`);
  }
  const benchJson = await (await callApi('/benchmarks?format=json')).json();
  assert.equal(benchJson.x402_routes.length, 6);
  assert.ok(benchJson.x402_routes.some((r) => r.path === '/v1/x402/insider-trades'));
  const x402Cat = await (await callApi('/.well-known/x402')).json();
  assert.equal(x402Cat.updated_utc, '2026-12-21');

  // /integrations dedicated #sheets card without duplicate IDs
  const intHtml = await (await callSite('/integrations')).text();
  assert.equal((intHtml.match(/id="sheets"/g) || []).length, 1);
  assert.ok(intHtml.includes('n8n-nodes-ultrathink-data@2.3.0'));
  assert.ok(intHtml.includes('ultrathink-decision-desk@1.7.5'));

  // Config & plugin files
  const wrangler = readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8');
  assert.ok(wrangler.includes('[observability]') && wrangler.includes('enabled = true') && wrangler.includes('head_sampling_rate = 1'));

  const serverJson = JSON.parse(readFileSync(new URL('./server.json', import.meta.url), 'utf8'));
  assert.equal(serverJson.version, '4.13.0');
  assert.ok(serverJson.description.length <= 100, `server.json description exceeds 100-char Official MCP Registry schema limit (${serverJson.description.length})`);
  assert.equal(serverJson.remotes[0].type, 'streamable-http');
  assert.equal(serverJson.remotes[0].url, 'https://api.eurocompliancestudio.com/mcp');

  const plugin = JSON.parse(readFileSync(new URL('./.claude-plugin/plugin.json', import.meta.url), 'utf8'));
  const market = JSON.parse(readFileSync(new URL('./.claude-plugin/marketplace.json', import.meta.url), 'utf8'));
  assert.equal(plugin.skills.length, 5);
  assert.equal(plugin.mcpServers['ultrathink-desk'].url, 'https://api.eurocompliancestudio.com/mcp/desk');
  assert.equal(market.plugins[0].skills.length, 5);

  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  assert.ok(readme.startsWith('# Ultrathink API Gateway · 4.13.0'));
  assert.ok(!readme.includes('Stop there unless you have arranged separate access'));
  assert.ok(readme.includes('cursor.com/en/install-mcp?name=ultrathink-desk'));
  assert.ok(readme.includes('/mcp/desk'));
});
