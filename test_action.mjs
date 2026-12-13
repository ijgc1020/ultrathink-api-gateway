import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import worker from './src/index.js';

// Exercise the actual quoted heredoc from the composite action. Nothing reaches
// the network, the user's environment or GitHub's real output files.
const yaml = readFileSync(new URL('./action.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const heredoc = yaml.match(/node --input-type=commonjs <<'AUDIT'\n([\s\S]+?)\n        AUDIT\n/);
assert.ok(heredoc, 'Expected a single quoted Node heredoc in action.yml');
const action = new Script(heredoc[1].replace(/^        /gm, ''), { filename: 'action.yml' });
const ORIGIN = 'https://shop.example.com';
const STUDIO = 'https://eurocompliancestudio.com';
const SAMPLE = {
  domain: 'shop.example.com', url: ORIGIN, http_status: 200, agentic_commerce_score: 75,
  has_ucp_manifest: true, ucp_valid: true, ucp_version: '2026-08-25',
  has_llms_txt: true, has_a2a_agent_card: false, blocked_ai_bots: ['GPTBot'],
};

async function run({ url = ORIGIN, peer = '', min = '0', fields = {}, body, response } = {}) {
  const env = { TARGET_URL: url, COMPARE_WITH: peer, MIN_SCORE: min, GITHUB_OUTPUT: 'result', GITHUB_STEP_SUMMARY: 'summary' };
  const process = { env, exitCode: 0 };
  const files = { result: '', summary: '' };
  const messages = [];
  const requests = [];
  const appendFileSync = (file, text) => {
    if (!Object.hasOwn(files, file)) throw new Error('Unexpected destination');
    files[file] += text;
  };
  const fixture = {
    process, URL, URLSearchParams, AbortSignal, Buffer,
    console: { error: (...args) => messages.push(args.join(' ')) },
    require: id => {
      assert.equal(id, 'node:fs');
      return { appendFileSync };
    },
    fetch: async (endpoint, options) => {
      requests.push({ url: String(endpoint), options });
      if (response) return response();
      return Response.json(body === undefined ? { data: [{ ...SAMPLE, ...fields }] } : body);
    },
  };
  await action.runInNewContext(fixture, { timeout: 2000 });
  return { ...files, messages: messages.join('\n'), requests, code: process.exitCode };
}

function assertRejected(result) {
  assert.equal(result.code, 1);
  assert.match(result.messages, /^::error::[^\r\n]+$/);
  assert.equal(result.result, '');
  assert.equal(result.summary, '');
}

test('composite action keeps its public inputs, outputs and shell boundary', () => {
  for (const name of ['url', 'min_score', 'compare_with']) assert.ok(yaml.includes('inputs.' + name + ' }}'));
  for (const name of ['score', 'has_ucp', 'has_llms_txt', 'has_a2a', 'report_url']) {
    assert.ok(yaml.includes('steps.audit.outputs.' + name + ' }}'));
  }
  assert.ok(yaml.includes("default: '0'"));
  assert.doesNotMatch(yaml.split('      run: |')[1], /\$\{\{/);
  assert.match(yaml, /shell: bash/);
});

test('the default publishes five typed outputs and a correct scorecard, badge and comparison', async () => {
  const result = await run({ peer: 'WWW.Retail.Example.COM' });
  assert.equal(result.code, 0);
  assert.equal(result.messages, '');
  assert.equal(result.result, 'score=75\nhas_ucp=true\nhas_llms_txt=true\nhas_a2a=false\nreport_url=' + STUDIO + '/audit/shop.example.com\n');
  assert.ok(result.summary.includes('Advisory'));
  assert.ok(result.summary.includes(STUDIO + '/badge/ucp?domain=shop.example.com&score=75'));
  assert.ok(result.summary.includes(STUDIO + '/compare?a=shop.example.com&b=retail.example.com'));
  assert.ok(result.summary.includes('gptbot'));
  assert.ok(result.summary.includes('2026-08-25'));
  assert.equal(result.requests.length, 1);
  const [{ url, options }] = result.requests;
  assert.equal(url, 'https://api.eurocompliancestudio.com/v1/ucp-audit?url=https%3A%2F%2Fshop.example.com');
  assert.equal(options.redirect, 'error');
  assert.equal(options.credentials, 'omit');
  assert.ok(options.signal instanceof AbortSignal);
});

test('valid thresholds include both endpoints and produce measurements on a failed gate', async () => {
  for (const min of ['0', '1', '75', '076', '100']) {
    const result = await run({ min });
    assert.equal(result.code, Number(min) > 75 ? 1 : 0);
    assert.match(result.result, /^score=75\n/);
    assert.match(result.summary, /75\/100/);
    assert.ok(!result.summary.includes('/compare?'));
    if (result.code) assert.match(result.messages, /below min_score/);
  }
  const perfect = await run({ min: '100', fields: { agentic_commerce_score: 100 } });
  assert.equal(perfect.code, 0);
});

test('min_score rejects signs, fractional, malformed and out-of-range input before fetching', async () => {
  for (const min of ['', ' ', ' 5', '-1', '+70', '7.5', '10%', 'abc', '6x0', '1e2', '101', '1000', '١', '80\n', 'a'.repeat(100)]) {
    const result = await run({ min });
    assertRejected(result);
    assert.equal(result.requests.length, 0);
    assert.match(result.messages, /min_score/);
  }
});

test('public HTTPS inputs omit path, fragment, port and query from requests, links and diagnostics', async () => {
  const result = await run({
    url: 'HTTPS://Shop.Example.Com:443/PRIVATE?token=PRIVATE#PRIVATE',
    peer: 'https://peer.example.com/a/PRIVATE?sample=PRIVATE',
  });
  assert.equal(result.code, 0);
  assert.ok(result.summary.includes('/compare?a=shop.example.com&b=peer.example.com'));
  assert.ok(!JSON.stringify(result).includes('PRIVATE'));
  assert.equal(new URL(result.requests[0].url).searchParams.get('url'), ORIGIN);
});

test('the exact www origin is checked, and its live validator link preserves that origin', async () => {
  const url = 'https://www.shop.example.com';
  const result = await run({ url, fields: { url } });
  assert.equal(result.code, 0);
  assert.equal(new URL(result.requests[0].url).searchParams.get('url'), url);
  assert.ok(result.result.includes('report_url=' + STUDIO + '/ucp-validator?url=' + encodeURIComponent(url)));
  assert.ok(result.summary.includes(STUDIO + '/ucp-validator?url=' + encodeURIComponent(url)));
});

test('internationalized website names become canonical HTTPS hosts', async () => {
  const url = 'https://bücher.example';
  const host = 'xn--bcher-kva.example';
  const result = await run({ url, fields: { domain: host, url: 'https://' + host } });
  assert.equal(result.code, 0);
  assert.ok(result.result.endsWith('/audit/' + host + '\n'));
});

test('reject credentials, local addresses, ambiguous URLs and non-HTTPS schemes before network access', async () => {
  const rejected = [
    'http://shop.example.com', 'https://user:PRIVATE@shop.example.com', 'https://@shop.example.com',
    'https://shop.example.com:8080', 'https:///shop.example.com', 'https://localhost',
    'https://127.0.0.1', 'https://[::1]', 'https://store.internal', 'https://shop.example.net\nPRIVATE',
    'https://a..example.com', 'https://shop.example.com\\PRIVATE', 'https://-bad.example.org',
    'ftp://example.org', 'https://bad%40.example.com',
  ];
  for (const value of rejected) {
    for (const input of [{ url: value }, { peer: value }]) {
      const result = await run(input);
      assertRejected(result);
      assert.equal(result.requests.length, 0);
      assert.ok(!JSON.stringify(result).includes('PRIVATE'));
    }
  }
  for (const url of ['', 'shop.example.com', '//shop.example.com']) assertRejected(await run({ url }));
});

test('missing manifests and a measured zero remain valid observations', async () => {
  for (const http_status of [404, 410]) {
    const result = await run({ fields: {
      http_status, has_ucp_manifest: false, ucp_valid: false, ucp_version: '', agentic_commerce_score: 0,
      has_llms_txt: false, partial: false, unavailable: [],
    } });
    assert.equal(result.code, 0);
    assert.match(result.result, /^score=0\nhas_ucp=false\nhas_llms_txt=false\n/);
  }
});

test('even advisory mode fails without scores on an unreachable or partial audit', async () => {
  for (const fields of [
    { partial: true }, { unavailable: ['ucp'] }, { partial: true, unavailable: ['robots.txt','llms.txt','a2a'] },
    ...[0, 301, 400, 403, 429, 500, 503].map(http_status => ({ http_status })),
  ]) {
    const result = await run({ fields });
    assertRejected(result);
    assert.match(result.messages, /Could not verify/);
  }
  assertRejected(await run({ body: { data: [SAMPLE], partial: true } }));
});

test('reject malformed data, inconsistent flags, wrong origins and stale or invalid score types', async () => {
  const badRows = [
    { domain: 'other.example' }, { url: 'https://different.example' }, { http_status: '200' },
    { error: 'PRIVATE' }, { blocked_ssrf: true }, { has_llms_txt: 'false' }, { has_a2a_agent_card: 1 },
    { ucp_valid: undefined }, { has_ucp_manifest: false }, { http_status: 404 }, { blocked_ai_bots: 'bot' },
    { blocked_ai_bots: [null] }, { ucp_version: {} }, { unavailable: 1 }, { partial: 'false' },
    ...[null, false, undefined, -1, 101, 45.5, '98', '10\nx=1'].map(agentic_commerce_score => ({ agentic_commerce_score })),
  ];
  for (const fields of badRows) assertRejected(await run({ fields }));
  for (const body of [null, {}, {data:[]}, {data:[null]}, {data:[{}]}, {data:[SAMPLE,SAMPLE]}, {error:'PRIVATE',data:[SAMPLE]}]) {
    const result = await run({ body });
    assertRejected(result);
    assert.ok(!result.messages.includes('PRIVATE'));
  }
});

test('arbitrary upstream strings never become Markdown, workflow commands or new outputs', async () => {
  const annotation = 'PRIVATE\n::warning::text\nscore=999\n| [go](https://invalid.example) |';
  const result = await run({ fields: { ucp_version: annotation, blocked_ai_bots: [annotation], issues:[annotation] } });
  assert.equal(result.code, 0);
  assert.doesNotMatch(result.summary + result.result + result.messages, /PRIVATE|::warning::|score=999|invalid.example/);
  assert.equal(result.result.trim().split('\n').length, 5);
  assert.ok(result.summary.includes('1 reported'));
});

test('oversized bodies, HTTP failures, invalid JSON, network errors and redirects do not produce outputs', async () => {
  const fixtures = [
    () => new Response('<html>PRIVATE</html>'),
    () => new Response('PRIVATE', { headers: { 'content-type':'application/json' } }),
    () => Response.json({data:[SAMPLE], detail:'x'.repeat(262144)}),
    () => new Response('PRIVATE', {status:429}),
    () => new Response('PRIVATE', {status:503}),
    () => new Response('', {status:302}),
    () => { throw new Error('PRIVATE'); },
  ];
  for (const response of fixtures) {
    const result = await run({ response });
    assertRejected(result);
    assert.ok(!result.messages.includes('PRIVATE'));
  }
});

test('the local Worker self-audit is accepted without using a network service', async t => {
  const blocked = t.mock.method(globalThis, 'fetch', async () => { throw new Error('External fetch forbidden'); });
  const result = await run({
    url: STUDIO,
    response: () => worker.fetch(
      new Request('https://api.eurocompliancestudio.com/v1/ucp-audit?url=' + encodeURIComponent(STUDIO)),
      { GATEWAY_AUTH_MODE: 'open', CACHE_TTL_SEC: '0' }, {}),
  });
  assert.equal(blocked.mock.callCount(), 0);
  assert.equal(result.code, 0);
  assert.ok(result.result.includes('report_url=' + STUDIO + '/audit/eurocompliancestudio.com'));
});
