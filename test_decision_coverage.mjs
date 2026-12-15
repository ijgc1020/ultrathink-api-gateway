import assert from 'node:assert/strict';
import test from 'node:test';
import { isCacheablePayload } from './src/edge_cache.js';
import { engineEquityDd, clearKalshiCache, enginePredictionEdge, engineTokenVerdict, engineWebExtract } from './src/engines_agent_desk.js';

const unavailable = { statusCode: 503 };
const contract = '0x' + '1'.repeat(40);
const other = '0x' + '2'.repeat(40);
const details = { is_honeypot: '0', is_mintable: '0', is_blacklisted: '0', transfer_pausable: '0', buy_tax: '0', sell_tax: '0' };
const pool = {
  chainId: 'base', pairAddress: 'pool1', baseToken: { address: contract }, quoteToken: { address: other },
  liquidity: { usd: 900_000 }, priceUsd: '1', volume: { h24: 1500 }, txns: { h24: { buys: 6, sells: 4 } },
};

function token(t, { dex = { pairs: [pool] }, dexInit, gp = details, gpInit, address = contract, rc } = {}) {
  t.mock.method(globalThis, 'fetch', async raw => {
    const u = new URL(raw);
    if (u.hostname === 'api.dexscreener.com') return Response.json(dex, dexInit);
    if (u.hostname === 'api.gopluslabs.io') return Response.json({ code: 1, result: gp ? { [address]: gp } : {} }, gpInit);
    if (u.hostname === 'api.rugcheck.xyz') return Response.json(rc ?? {}, { status: rc ? 200 : 503 });
    throw new Error('Unexpected source');
  });
  return engineTokenVerdict({ address });
}

for (const [reason, fixture] of Object.entries({
  outage: { dexInit: { status: 503 } },
  range: { dexInit: { status: 206 } },
  short: { dexInit: { headers: { 'content-length': '100000' } } },
  missing: { dex: {} },
  partial: { dex: { partial: true, pairs: [pool] } },
  corrupted: { dex: { pairs: [null, pool] } },
  unrelated: { dex: { pairs: [{ ...pool, baseToken: { address: other } }] } },
  duplicate: { dex: { pairs: [pool, { ...pool, pairAddress: 'POOL1' }] } },
  partialLiquidity: { dex: { pairs: [{ ...pool, liquidity: { partial: true, usd: 10 } }] } },
  negative: { dex: { pairs: [{ ...pool, liquidity: { usd: -1 } }] } },
  missingLiquidity: { dex: { pairs: [{ ...pool, liquidity: {} }] } },
  nonScalar: { dex: { pairs: [{ ...pool, liquidity: { usd: [2000] } }] } },
  mixed: { dex: { pairs: [pool, { ...pool, pairAddress: 'pool2', liquidity: { usd: '?' } }] } },
})) {
  test('DEX failure cannot masquerade as liquidity evidence | ' + reason, async t => {
    await assert.rejects(token(t, fixture), unavailable);
  });
}

for (const [reason, pairs] of [['null', null], ['empty', []], ['other chain', [{ ...pool, chainId: 'ethereum' }]]]) {
  test('Confirmed zero matching DEX pairs | ' + reason, async t => {
    const result = await token(t, { dex: { pairs } });
    assert.equal(result.liquidity.pair_count, 0);
    assert.equal(result.liquidity.total_liquidity_usd, 0);
    assert(result.sources_checked.includes('dexscreener_no_pairs_on_chain'));
    assert.equal(result.verdict, 'AVOID');
    assert.equal(isCacheablePayload(result), true);
  });
}

test('No pool and no issuer record is a user-correctable lookup failure', async t => {
  const result = await token(t, { dex: { pairs: [] }, gp: null });
  assert.equal(result.status, 400);
  assert.equal(isCacheablePayload(result), false);
});

test('Unreported transaction and volume totals remain unknown', async t => {
  const second = { ...pool, pairAddress: 'pool2', volume: undefined, txns: { h24: { buys: 2.5, sells: 7 } } };
  const r = await token(t, { dex: { pairs: [pool, second] } });
  assert.equal(r.liquidity.total_liquidity_usd, 1_800_000);
  assert.equal(r.liquidity.volume_24h_usd, null);
  assert.equal(r.liquidity.volume_to_liquidity_ratio, null);
  assert.equal(r.liquidity.txns_24h_buys, null);
  assert.equal(r.liquidity.txns_24h_sells, 11);
  assert.equal(r.liquidity.buy_sell_ratio_24h, null);
  assert.equal(isCacheablePayload(r), true);
});

for (const [reason, fixture] of Object.entries({
  incomplete: { gp: { token_name: 'Sample' } },
  outage: { gpInit: { status: 503 } },
  partial: { gpInit: { headers: { 'content-range': 'bytes 0-49/50' } } },
  negativeTax: { gp: { ...details, buy_tax: '-0.05' } },
  invalidTax: { gp: { ...details, sell_tax: '1.05' } },
  missingTax: { gp: { ...details, buy_tax: null } },
  badFlag: { gp: { ...details, is_honeypot: ['0'] } },
})) {
  test('Incomplete checks prevent a clean or cacheable token verdict | ' + reason, async t => {
    const result = await token(t, fixture);
    assert.equal(result.partial, true);
    assert.notEqual(result.verdict, 'CLEAR');
    assert(result.warnings.includes('INCOMPLETE_CONTRACT_CHECKS'));
    assert.equal(isCacheablePayload(result), false);
  });
}

const gamma = {
  id: '123', slug: 'weather', question: 'Will the weather station record snowfall in December?',
  endDate: '2099-12-31T00:00:00Z', conditionId: '0x102', outcomes: '["Yes","No"]',
  clobTokenIds: '["yes","no"]', outcomePrices: '[0.5,0.5]', liquidity: '100000',
};
const counterparty = {
  ticker: 'SAMPLE', title: gamma.question, close_time: gamma.endDate,
  yes_bid_dollars: '.55', yes_ask_dollars: '.57', yes_bid_size_fp: '1000', yes_ask_size_fp: '1000',
};
const bid = { price: '0.49', size: '5000' };
const ask = { price: '0.51', size: '5000' };
const atMarket = { marketId: gamma.id };
function market(t, { yes, no, data = gamma, params = atMarket, bookInit, metadataInit,
  events = [{ markets: [counterparty] }], feeInit } = {}) {
  clearKalshiCache();
  t.after(clearKalshiCache);
  t.mock.method(globalThis, 'fetch', async raw => {
    const u = new URL(raw);
    if (u.hostname === 'gamma-api.polymarket.com') return Response.json(data, metadataInit);
    if (u.hostname === 'api.elections.kalshi.com') return Response.json({ events });
    if (u.pathname === '/fee-rate') return Response.json({ base_fee: 0 }, feeInit);
    if (u.pathname === '/book') {
      const id = u.searchParams.get('token_id');
      const rows = id === 'no' ? no : yes;
      return Response.json({ asset_id: id, market: gamma.conditionId, bids: [bid], asks: [ask], ...rows }, bookInit);
    }
    throw new Error('Unexpected source');
  });
  return enginePredictionEdge(params);
}

for (const [reason, fixture] of Object.entries({
  wrongId: { data: { ...gamma, id: '321' } },
  nonScalarId: { data: { ...gamma, id: ['123'] } },
  duplicateSlug: { params: { slug: 'weather' }, data: [gamma, { ...gamma, id: '321' }] },
  wrongSlug: { params: { slug: 'weather' }, data: [{ ...gamma, slug: 'other' }] },
  metadataRange: { metadataInit: { headers: { 'content-range': 'bytes 0-98/100' } } },
  partialBook: { bookInit: { status: 206 } },
  shortBook: { bookInit: { headers: { 'content-length': '45000' } } },
  wrongOutcome: { no: { asset_id: 'yes' } },
  wrongMarket: { no: { market: '0x202' } },
  badYesAsk: { yes: { asks: [ask, { ...ask, size: 0 }] } },
  badNoBid: { no: { bids: [bid, { ...bid, price: '1' }] } },
  partialLevel: { no: { asks: [{ ...ask, partial: true }] } },
  corruptLevel: { no: { asks: [null] } },
})) {
  test('Incorrect market or malformed book fails before a verdict | ' + reason, async t => {
    await assert.rejects(market(t, fixture), unavailable);
  });
}

test('Two complete books support an indicative comparison only', async t => {
  const row = await market(t);
  assert.equal(row.verdict, 'INDICATIVE');
  assert.equal(row.kalshi_cross_venue.comparison_status, 'INDICATIVE');
  assert.equal(row.kalshi_cross_venue.executable_arbitrage_detected, false);
  assert.equal(isCacheablePayload(row), true);
});

for (const [reason, no] of Object.entries({ empty: { asks: [], bids: [] }, oneSided: { bids: [] }, crossed: { bids: [{ ...bid, price: '.52' }] } })) {
  test('No net comparison when the NO book is ' + reason, async t => {
    const row = await market(t, { no });
    assert.equal(row.verdict, 'THIN_BOOK');
    assert.equal(row.kalshi_cross_venue.indicative_net_edge_bps, null);
    assert.equal(isCacheablePayload(row), reason !== 'crossed');
  });
}

test('NO book depth is included in the 1k liquidity warning', async t => {
  const row = await market(t, { no: { asks: [{ ...ask, size: '1' }] } });
  assert.equal(row.verdict, 'THIN_BOOK');
  assert(row.risk_flags.includes('THIN_1K_ORDERBOOK'));
});

for (const [reason, fixture] of Object.entries({
  kalshiEvent: { events: [null] }, kalshiPartial: { events: [{ markets: [counterparty, { partial: true }] }] },
  feeResponse: { feeInit: { status: 206 } },
})) {
  test('Missing comparison coverage cannot be cached | ' + reason, async t => {
    const result = await market(t, fixture);
    assert.equal(result.partial, true);
    assert.equal(result.kalshi_cross_venue.indicative_net_edge_bps, null);
    assert.equal(isCacheablePayload(result), false);
  });
}

const url = 'https://page.example.com/';
const html = '<html><title>Sample</title><p>Sample contact info@example.com and info@example.com</p></html>';
const web = (t, body = html, headers = {}, status = 200) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } }));
  return engineWebExtract({ url });
};

for (const [reason, args] of Object.entries({
  status: [html, {}, 206],
  range: [html, { 'content-range': 'bytes 0-80/999' }],
  short: [html, { 'content-length': '900' }],
  oversized: ['An example page. '.repeat(71_000)],
  empty: [''],
  scripts: ['<html><script>const tag=1</script></html>'],
})) {
  test('Web extraction requires a complete readable body | ' + reason, async t => {
    await assert.rejects(web(t, ...args), unavailable);
  });
}

for (const [type, body] of [['application/pdf', 'A binary document'], ['application/octet-stream', 'Unsupported'],
  ['text/html', '%PDF-1.4'], ['text/plain', 'File\0Contents']]) {
  test('Reject unsupported web content | ' + type, async t => {
    const row = await web(t, body, { 'content-type': type });
    assert.equal(row.status, 400);
    assert.equal(isCacheablePayload(row), false);
  });
}

test('Bound email scanning, deduplicate addresses and respect visible text length limits', async t => {
  const row = await web(t, html + '<script>' + 'A'.repeat(180_000) + '</script>' + 'word '.repeat(4000),
    { 'content-type': 'APPLICATION/XHTML+XML; charset=utf-8' });
  assert.equal(row.title, 'Sample');
  assert.deepEqual(row.emails, ['info@example.com']);
  assert.equal(row.markdown.length, 12000);
  assert.equal(isCacheablePayload(row), true);
});

test('Redirects preserve the original source checks and Markdown text', async t => {
  t.mock.method(globalThis, 'fetch', async raw => raw === url
    ? new Response(null, { status: 302, headers: { location: '/paper' } })
    : new Response('# A < B > C', { headers: { 'content-type': 'text/markdown' } }));
  const row = await engineWebExtract({ url });
  assert.equal(row.url, url + 'paper');
  assert.equal(row.markdown, '# A < B > C');
});


// Reproduce the public GoPlus, DexScreener and RugCheck shapes for the Solana demo.
const solMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const solPools = Array.from({ length: 30 }, (_, i) => ({
  ...pool, chainId: 'solana', pairAddress: 'pool' + i, baseToken: { address: solMint },
}));
function solana(t, transfer_fee) {
  return token(t, {
    address: solMint, dex: { pairs: solPools }, rc: { score: 1, score_normalised: 1 },
    gp: { mintable: { status: '1' }, freezable: { status: '1' }, closable: { status: '0' },
      transfer_fee, holders: [{ percent: '0.4251' }] },
  });
}

test('A legacy Solana mint with an empty fee object retains the issuer authority warnings', async t => {
  const result = await solana(t, {});
  assert.equal(result.verdict, 'WARN');
  assert.equal(result.security.buy_tax_pct, 0);
  assert.equal(result.security.sell_tax_pct, 0);
  assert.equal(result.security.freeze_authority_active, true);
  assert.equal(result.security.mint_authority_active, true);
  assert(result.warnings.includes('CENTRALIZED_ISSUER_FREEZE_AUTHORITY'));
  assert(result.warnings.includes('CENTRALIZED_ISSUER_MINT_AUTHORITY'));
  assert.deepEqual(result.hard_vetoes, []);
  assert.equal(isCacheablePayload(result), true);
});

test('A measured high Solana transfer fee still triggers a veto', async t => {
  const result = await solana(t, { current_fee_rate: { fee_basis_points: '2000' } });
  assert.equal(result.verdict, 'AVOID');
  assert.equal(result.security.sell_tax_pct, 20);
  assert.equal(isCacheablePayload(result), true);
});

for (const [reason, fee] of Object.entries({
  invalid: [], unknown: { current_fee_rate: {} }, unsupported: { transfer_fee: null },
  partial: { partial: true, current_fee_rate: { fee_basis_points: 0 } },
  fractional: { current_fee_rate: { fee_basis_points: 0.5 } },
  overflow: { current_fee_rate: { fee_basis_points: 10001 } },
})) {
  test('Missing Solana fee information alone cannot produce a veto or charge | ' + reason, async t => {
    const result = await solana(t, fee);
    assert.equal(result.verdict, 'WARN');
    assert.equal(result.security.sell_tax_pct, null);
    assert(result.warnings.includes('INCOMPLETE_CONTRACT_CHECKS'));
    assert.equal(isCacheablePayload(result), false);
  });
}

test('a share class lookup preserves the requested ticker even when the primary symbol differs', async t=>{
  const unexpected=[];
  t.mock.method(globalThis,'fetch',async raw=>{
    const u=new URL(raw);
    if (u.pathname.endsWith('/company_tickers.json')) return Response.json({
      0:{ticker:'ACME',cik_str:12345,title:'ACME'},
      1:{ticker:'ACME-B',cik_str:12345,title:'ACME'},
    });
    if (u.pathname.includes('/submissions/')) return Response.json({
      name:'ACME',cik:'0000012345',tickers:['ACME','ACME-B'],filings:{recent:{form:[]}},
    });
    if (u.pathname.includes('/companyfacts/')) return Response.json({}, {status:404});
    if (u.hostname==='api.usaspending.gov') return Response.json({results:[]});
    unexpected.push(u.hostname);
    throw Error('Unexpected provider');
  });
  const result=await engineEquityDd({ticker:'ACME.B'});
  assert.equal(result.company.cik,'0000012345');
  assert.equal(result.company.ticker,'ACME-B');
  assert.equal((await engineEquityDd({ticker:'12345'})).company.ticker,'ACME');
  assert.deepEqual(unexpected,[]);
});
