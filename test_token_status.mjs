import assert from 'node:assert/strict';
import test from 'node:test';
import { engineTokenVerdict, TokenSourceUnavailable } from './src/engines_agent_desk.js';
import { isCacheablePayload } from './src/edge_cache.js';

const base = '0x' + '1'.repeat(40);
const solana = 'So11111111111111111111111111111111111111112';
const foreign = '0x' + '2'.repeat(40);
const diagnostic = 'UPSTREAM_PRIVATE_MESSAGE';
const evmChecks = { is_honeypot: '0', is_mintable: '0', is_blacklisted: '0', transfer_pausable: '0', buy_tax: '0', sell_tax: '0' };
const solChecks = { mintable: { status: '0' }, closable: { status: 0 }, freezable: { status: '0' }, transfer_fee: {} };
const session = { status: 'ok', reason: null, upstream_status: 200 };
const skipped = { status: 'not_applicable', reason: null, upstream_status: null };
const pool = {
  chainId: 'base', pairAddress: 'pool', dexId: 'primary',
  baseToken: { address: base, name: 'Sample', symbol: 'SMP' }, quoteToken: { address: foreign },
  liquidity: { usd: 750000 }, priceUsd: '1.5', fdv: 5000000, volume: { h24: 450 }, txns: { h24: { buys: 19, sells: 21 } },
};
const gp = (record, address = base) => ({ code: 1, result: { [address]: record } });
const response = (status, body = diagnostic) => () => new Response(body, { status });

async function run(t, { address = base, goplus, dexscreener, rugcheck } = {}) {
  const sol = address === solana;
  const feeds = {
    'api.gopluslabs.io': goplus ?? gp(sol ? solChecks : evmChecks, address),
    'api.dexscreener.com': dexscreener ?? { pairs: [{ ...pool, chainId: sol ? 'solana' : 'base', baseToken: { ...pool.baseToken, address } }] },
    ...(sol ? { 'api.rugcheck.xyz': rugcheck ?? { score: 2, mint: solana } } : {}),
  };
  const hosts = new Set();
  t.mock.method(globalThis, 'fetch', async raw => {
    const host = new URL(raw).hostname;
    hosts.add(host);
    const action = feeds[host];
    if (!action) throw new Error('Unexpected request');
    return typeof action === 'function' ? action() : Response.json(action);
  });
  t.after(() => assert.deepEqual(hosts, new Set(Object.keys(feeds))));
  return engineTokenVerdict({ address });
}

function checkPrivacy(status) {
  assert.deepEqual(Object.keys(status).sort(), ['dexscreener', 'goplus', 'rugcheck']);
  for (const item of Object.values(status)) {
    assert.deepEqual(Object.keys(item).sort(), ['reason', 'status', 'upstream_status']);
    assert(['ok', 'partial', 'empty', 'unavailable', 'not_applicable'].includes(item.status));
    if (item.reason !== null) assert.match(item.reason, /^[A-Z_]+$/);
    if (item.upstream_status !== null) assert(Number.isInteger(item.upstream_status));
  }
  for (const marker of [base, solana, foreign, diagnostic, 'https://']) assert(!JSON.stringify(status).includes(marker));
}

function typedFailure(source, reason, http) {
  return e => {
    assert(e instanceof TokenSourceUnavailable);
    assert.equal(e.statusCode, 503);
    assert.equal(e.code, 'TOKEN_SOURCE_UNAVAILABLE');
    assert.equal(e.source, source);
    assert.deepEqual(e.source_status[source], { status: 'unavailable', reason, upstream_status: http });
    checkPrivacy(e.source_status);
    for (const marker of [base, solana, foreign, diagnostic]) assert(!(e.message + JSON.stringify(e)).includes(marker));
    return true;
  };
}

for (const [index, [code, status, dexscreener]] of [
  ['RATE_LIMITED', 429, response(429)],
  ['ACCESS_DENIED', 403, response(403)],
  ['HTTP_ERROR', 503, response(503)],
  ['NETWORK_ERROR', null, () => { throw new Error(diagnostic + base); }],
  ['INCOMPLETE_RESPONSE', 206, response(206)],
  ['INCOMPLETE_RESPONSE', 200, () => Response.json({ pairs: [pool] }, { headers: { 'content-range': 'bytes 0-7/900' } })],
  ['INVALID_JSON', 200, response(200)],
  ['UPSTREAM_ERROR', 200, { error: diagnostic, pairs: [] }],
  ['UPSTREAM_ERROR', 200, { errors: { details: diagnostic }, pairs: null }],
  ['INCOMPLETE_RESPONSE', 200, { partial: true, pairs: [pool] }],
  ['INVALID_RESPONSE', 200, { missing: diagnostic }],
  ['INVALID_PAIR', 200, { pairs: [null] }],
  ['INVALID_LIQUIDITY', 200, { pairs: [{ ...pool, liquidity: {} }] }],
  ['INVALID_POOL_ID', 200, { pairs: [{ ...pool, pairAddress: [diagnostic] }] }],
  ['IDENTITY_MISMATCH', 200, { pairs: [{ ...pool, baseToken: { address: foreign } }] }],
  ['DUPLICATE_POOL', 200, { pairs: [pool, pool] }],
].entries()) {
  test('Typed DEX diagnosis ' + index + ' | ' + code, async t => {
    await assert.rejects(run(t, { dexscreener }), typedFailure('dexscreener', code, status));
  });
}

for (const [source, reason, fixture, status = 'unavailable', http = 200] of [
  ['goplus', 'RATE_LIMITED', response(429), 'unavailable', 429],
  ['goplus', 'UPSTREAM_ERROR', { code: 0, message: diagnostic, result: {} }],
  ['goplus', 'UPSTREAM_ERROR', { ...gp(solChecks, solana), error: diagnostic }],
  ['goplus', 'INVALID_RECORD', gp({ ...solChecks, error: diagnostic }, solana)],
  ['goplus', 'IDENTITY_MISMATCH', gp(solChecks, base)],
  ['goplus', 'INCOMPLETE_CONTRACT', gp({ ...solChecks, mintable: { partial: true, status: '0' } }, solana), 'partial'],
  ['goplus', 'INCOMPLETE_FEES', gp({ ...solChecks, transfer_fee: [] }, solana), 'partial'],
  ['rugcheck', 'HTTP_ERROR', response(502), 'unavailable', 502],
  ['rugcheck', 'NO_RECORD', response(404), 'empty', 404],
  ['rugcheck', 'UPSTREAM_ERROR', { score: 1, error: diagnostic }],
  ['rugcheck', 'INVALID_SCORE', { score: [0] }],
  ['rugcheck', 'IDENTITY_MISMATCH', { score: 1, mint: foreign }],
]) {
  test('Partial Solana report keeps the other providers | ' + source + ' ' + reason, async t => {
    const row = await run(t, { address: solana, [source]: fixture });
    checkPrivacy(row.source_status);
    assert.deepEqual(row.source_status[source], { status, reason, upstream_status: http });
    assert.deepEqual(row.source_status.dexscreener, session);
    assert.deepEqual(row.source_status[source === 'goplus' ? 'rugcheck' : 'goplus'], session);
    assert.equal(row.partial, true);
    assert.equal(row.verdict, 'WARN');
    assert(row.safety_score <= 55);
    assert.equal(row.liquidity.total_liquidity_usd, 750000);
    assert.equal(row.security.rugcheck_score, source === 'rugcheck' ? null : 2);
    assert.equal(isCacheablePayload(row), false);
  });
}

test('Solana GoPlus NO_RECORD with healthy RugCheck is non-partial and cacheable while EVM GoPlus NO_RECORD stays partial', async t => {
  const solRow = await run(t, { address: solana, goplus: { code: 1, result: {} } });
  checkPrivacy(solRow.source_status);
  assert.deepEqual(solRow.source_status.goplus, { status: 'empty', reason: 'NO_RECORD', upstream_status: 200 });
  assert.deepEqual(solRow.source_status.rugcheck, session);
  assert.equal(solRow.partial, false);
  assert.equal(solRow.verdict, 'WARN');
  assert.equal(isCacheablePayload(solRow), true);

  const evmRow = await run(t, { address: base, goplus: { code: 1, result: {} } });
  checkPrivacy(evmRow.source_status);
  assert.deepEqual(evmRow.source_status.goplus, { status: 'empty', reason: 'NO_RECORD', upstream_status: 200 });
  assert.equal(evmRow.partial, true);
  assert.equal(evmRow.verdict, 'WARN');
  assert.equal(isCacheablePayload(evmRow), false);
});

test('Confirmed empty DEX coverage is distinct from a service error', async t => {
  const row = await run(t, { dexscreener: { pairs: null } });
  assert.deepEqual(row.source_status.dexscreener, { status: 'empty', reason: 'NO_PAIRS_ON_CHAIN', upstream_status: 200 });
  assert.deepEqual(row.source_status.rugcheck, skipped);
  assert.deepEqual(row.source_status.goplus, session);
  assert.equal(row.partial, false);
  assert.equal(row.liquidity.pair_count, 0);
  assert.equal(isCacheablePayload(row), true);
});

test('No matching record plus an unavailable provider is a 503, not an unknown token', async t => {
  await assert.rejects(run(t, { goplus: response(503), dexscreener: { pairs: [] } }),
    typedFailure('goplus', 'HTTP_ERROR', 503));
});

test('On Solana an unavailable RugCheck is not a 404', async t => {
  await assert.rejects(run(t, { address: solana, goplus: { code: 1, result: {} }, dexscreener: { pairs: [] }, rugcheck: response(429) }),
    typedFailure('rugcheck', 'RATE_LIMITED', 429));
});

test('All sources reporting no record is a 400', async t => {
  const row = await run(t, { address: solana, goplus: { code: 1, result: {} }, dexscreener: { pairs: [] }, rugcheck: response(404) });
  assert.equal(row.status, 400);
  checkPrivacy(row.source_status);
  assert(Object.values(row.source_status).every(s => s.status === 'empty'));
});

test('A missing buy tax does not erase a verified high sell tax or other risk checks', async t => {
  const row = await run(t, { goplus: gp({ ...evmChecks, buy_tax: 'missing', sell_tax: '0.3', is_mintable: null }) });
  assert.deepEqual(row.source_status.goplus, { status: 'partial', reason: 'INCOMPLETE_CONTRACT_AND_FEES', upstream_status: 200 });
  assert.equal(row.security.sell_tax_pct, 30);
  assert.equal(row.security.buy_tax_pct, null);
  assert.equal(row.security.freeze_authority_active, false);
  assert.equal(row.security.mint_authority_active, null);
  assert.equal(row.risk_breakdown.tax_score, null);
  assert.equal(row.verdict, 'AVOID');
  assert(row.hard_vetoes.some(s => s.startsWith('EXTREME_TAX')));
  assert.equal(isCacheablePayload(row), false);
});

test('Optional malformed data leaves intact pool and contract evidence usable', async t => {
  const goplus = gp({ ...evmChecks, token_name: [diagnostic], token_symbol: {}, holders: [{ percent: 0.9 }, { percent: 0.5 }] });
  const dexscreener = { pairs: [
    { ...pool, priceUsd: [], fdv: {}, volume: {}, txns: { h24: { buys: -2, sells: 4 } } },
    { ...pool, pairAddress: 'pool2', liquidity: { usd: 80000 } },
  ] };
  const row = await run(t, { goplus, dexscreener });
  assert.deepEqual(row.source_status, { goplus: session, rugcheck: skipped, dexscreener: session });
  assert.equal(row.partial, false);
  assert.equal(row.token.name, 'Sample');
  assert.equal(row.token.symbol, 'SMP');
  assert.equal(row.token.price_usd, 1.5);
  assert.equal(row.token.fdv_usd, 5000000);
  assert.equal(row.security.top10_holder_pct, null);
  assert.equal(row.liquidity.volume_24h_usd, null);
  assert.equal(row.liquidity.total_liquidity_usd, 830000);
  assert.equal(row.liquidity.txns_24h_buys, null);
  assert.equal(row.liquidity.txns_24h_sells, 25);
  assert.equal(isCacheablePayload(row), true);
});

test('An unusable optional LP field leaves the verified RugCheck score intact', async t => {
  const row = await run(t, { address: solana, rugcheck: { mint: solana, score: 2, lpLockedPct: -1 } });
  assert.equal(row.security.lp_locked_pct, null);
  assert.equal(row.security.rugcheck_score, 2);
  assert.equal(row.verdict, 'CLEAR');
  assert.equal(isCacheablePayload(row), true);
});
