import assert from 'node:assert/strict';
import test from 'node:test';
import { engineTokenVerdict } from './src/engines_agent_desk.js';
import { clearL1EdgeCache, isCacheablePayload, runEdgeCached } from './src/edge_cache.js';
import { BASE_NETWORK, BASE_USDC_ASSET, DEFAULT_PAY_TO_BASE, handleX402Request, toBase64Utf8, X402_ENDPOINTS } from './src/x402.js';

const mint = 'So11111111111111111111111111111111111111112';
const base = '0x' + 'a'.repeat(40);
const marker = 'PRIVATE_PROVIDER_DETAIL';
const sol = { mintable: { status: '0' }, freezable: { status: '0' }, closable: { status: '0' } };
const evm = { is_honeypot: '0', is_mintable: '0', is_blacklisted: '0', transfer_pausable: '0', buy_tax: '0', sell_tax: '0' };
const ok = { code: 1, message: 'OK', result: { [base]: evm } };

function sources(t, answer, address = base) {
  const requests = [];
  const chainId = address === mint ? 'solana' : 'base';
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    switch (new URL(url).hostname) {
      case 'api.gopluslabs.io':
        requests.push(init);
        return typeof answer === 'function' ? answer(requests.length) : Response.json(answer);
      case 'api.dexscreener.com':
        return Response.json({ pairs: [{ chainId, baseToken: { address }, liquidity: { usd: 700000 } }] });
      case 'api.rugcheck.xyz':
        return Response.json({ mint, score: 1 });
      default:
        throw new Error('Unexpected host');
    }
  });
  t.after(() => {
    assert.equal(fetch.mock.callCount(), requests.length * (address === mint ? 3 : 2));
    for (const init of requests) {
      assert.equal(init.cf?.cacheEverything, undefined);
      assert.equal(init.redirect, 'manual');
    }
  });
  return () => engineTokenVerdict({ address });
}

for (const [code, reason] of [
  [2, 'PARTIAL_RESULT'], [2004, 'INVALID_ADDRESS'], [2018, 'UNSUPPORTED_CHAIN'],
  [2020, 'NOT_CONTRACT'], [2021, 'NO_INFORMATION'], [2022, 'UNSUPPORTED_CHAIN'],
  [4023, 'ACCESS_DENIED'], [4029, 'RATE_LIMITED'], [5000, 'PROVIDER_ERROR'],
  ['4029', 'RATE_LIMITED'], [9090909, 'UPSTREAM_ERROR'], [[4029], 'UPSTREAM_ERROR'], [marker, 'UPSTREAM_ERROR'],
]) {
  test('GoPlus HTTP 200 failures discard even usable-looking records | ' + JSON.stringify(code), async t => {
    const row = await sources(t, { ...ok, code, message: marker, error: marker })();
    assert.deepEqual(row.source_status.goplus, { status: 'unavailable', reason, upstream_status: 200 });
    assert.equal(row.source_status.dexscreener.status, 'ok');
    assert.equal(row.security.is_honeypot, null);
    assert.equal(row.security.buy_tax_pct, null);
    assert.equal(row.partial, true);
    assert.notEqual(row.verdict, 'CLEAR');
    assert.equal(isCacheablePayload(row), false);
    assert.doesNotMatch(JSON.stringify(row), /PRIVATE_PROVIDER_DETAIL|9090909/);
  });
}

for (const [name, body, reason] of [
  ['message', { ...ok, message: 'Request limit reached ' + marker }, 'UPSTREAM_ERROR'],
  ['status', { ...ok, status: 'failed' }, 'UPSTREAM_ERROR'],
  ['nested HTTP status', { ...ok, status: 503 }, 'UPSTREAM_ERROR'],
  ['complete', { ...ok, complete: 'false' }, 'UPSTREAM_ERROR'],
  ['record', { ...ok, result: { [base]: { ...evm, success: 0 } } }, 'INVALID_RECORD'],
  ['record code', { ...ok, result: { [base]: { ...evm, code: 4029 } } }, 'INVALID_RECORD'],
  ['identity', { ...ok, result: { [base]: evm, [mint]: evm } }, 'IDENTITY_MISMATCH'],
]) {
  test('GoPlus success code cannot override a contradictory ' + name, async t => {
    const row = await sources(t, body)();
    assert.deepEqual(row.source_status.goplus, { status: 'unavailable', reason, upstream_status: 200 });
    assert.equal(isCacheablePayload(row), false);
    assert(!JSON.stringify(row).includes(marker));
  });
}

for (const [status, headers, reason] of [
  [200, { 'content-range': 'bytes 0-10/24' }, 'INCOMPLETE_RESPONSE'],
  [200, { 'cf-mitigated': 'challenge' }, 'INCOMPLETE_RESPONSE'],
  [403, {}, 'ACCESS_DENIED'], [429, {}, 'RATE_LIMITED'], [503, {}, 'HTTP_ERROR'],
]) {
  test('HTTP status and stream guards precede GoPlus JSON | ' + status + ' ' + Object.keys(headers), async t => {
    const row = await sources(t, () => Response.json({ code: 2 }, { status, headers }))();
    assert.deepEqual(row.source_status.goplus, { status: 'unavailable', reason, upstream_status: status });
    assert.equal(isCacheablePayload(row), false);
  });
}

for (const [name, fee] of [
  ['absent', undefined], ['null', null], ['incomplete', { current_fee_rate: { fee_basis_points: 0, complete: 'false' } }],
]) {
  test('Solana transfer fee remains unknown when ' + name, async t => {
    const row = await sources(t, { code: 1, result: { [mint]: { ...sol, transfer_fee: fee } } }, mint)();
    assert.equal(row.source_status.goplus.reason, 'INCOMPLETE_FEES');
    assert.equal(row.security.buy_tax_pct, null);
    assert.equal(row.security.sell_tax_pct, null);
    assert.equal(row.security.mint_authority_active, false);
    assert.equal(row.risk_breakdown.tax_score, null);
    assert.equal(isCacheablePayload(row), false);
  });
}

test('One quota response cannot mask a clean next response or disable caching of verified results', async t => {
  clearL1EdgeCache();
  t.after(clearL1EdgeCache);
  const read = sources(t, n => Response.json(n === 1 ? { code: 4029 } : ok));
  const cached = () => runEdgeCached('gp-test', 60, read);
  assert.equal((await cached()).data.source_status.goplus.reason, 'RATE_LIMITED');
  const clean = await cached();
  assert.equal(clean.cacheStatus, 'MISS');
  assert.equal(clean.data.partial, false);
  assert.equal(clean.data.source_status.goplus.status, 'ok');
  assert.equal((await cached()).cacheStatus, 'L1_HIT');
});

test('A provider partial response never reaches x402 settlement', async t => {
  const read = sources(t, { ...ok, code: 2, message: marker });
  const spec = X402_ENDPOINTS.find(s => s.id === 'x402TokenVerdict');
  const origin = 'https://gateway.invalid';
  const payTo = DEFAULT_PAY_TO_BASE;
  const amount = spec.amountAtomic;
  const header = toBase64Utf8(JSON.stringify({
    x402Version: 2,
    accepted: { scheme: 'exact', network: BASE_NETWORK, asset: BASE_USDC_ASSET, amount, payTo },
    payload: { signature: '0x' + 'aa'.repeat(65), authorization: { from: base, to: payTo, value: amount } },
  }));
  const request = new Request(origin + spec.path + '?chain=base&address=' + base, { headers: { 'payment-signature': header } });
  const calls = [];
  const response = await handleX402Request(request, {}, origin, spec, read, {
    fetchImpl: async url => {
      calls.push(new URL(url).pathname.split('/').pop());
      return Response.json({ isValid: true });
    },
  });
  assert.deepEqual(calls, ['verify']);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  assert.equal(body.code, 'TOKEN_COVERAGE_INCOMPLETE');
  assert.equal(body.charged, false);
  assert.equal(body.settled, false);
  assert.equal(body.source_status.goplus.reason, 'PARTIAL_RESULT');
  assert(!JSON.stringify(body).includes(marker));
});
