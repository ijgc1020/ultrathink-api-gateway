import test from 'node:test';
import assert from 'node:assert/strict';
import { engineCompanyComplianceDd, enginePredictionEdge, clearKalshiCache } from './src/engines_agent_desk.js';
import { engineEuLatamKyb, engineTariffLookup, KybSourceUnavailable, KybInvalidInput, TariffSourceUnavailable } from './src/engines_global.js';

const siren = '123456789';
const name = 'Example Industries';
const active = { results: [{ nom_complet: name, siren, etat_administratif: 'A' }] };
const notice = { results: [{ familleavis: 'collective', registre: ['123 456 789', siren], commercant: name }] };
const empty = { results: [] };
const gleif = (overrides = {}) => ({ data: [{ id: 'EXAMPLE', attributes: {
  entity: {
    legalName: { name }, status: 'ACTIVE', registeredAt: { id: 'RA000189' },
    registeredAs: siren, jurisdiction: 'FR', legalAddress: { country: 'FR' }, ...overrides,
  },
  registration: { status: 'ISSUED' },
} }] });

function registry(t, { primary = active, fallback = 503, notices = empty, other = {} } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const u = new URL(url.url || url);
    calls.push({ host: u.hostname, where: u.searchParams.get('where'), body: init?.body });
    const x = u.hostname.includes('gouv.fr') ? primary : u.hostname.includes('gleif') ? fallback
      : u.hostname.includes('bodacc') ? notices : other;
    if (x instanceof Response) return x.clone();
    return typeof x === 'number' ? Response.json({}, { status: x }) : Response.json(x);
  });
  return calls;
}

const unavailable = err => err instanceof KybSourceUnavailable && err.statusCode === 503;

for (const [country, query] of [['PL', name], ['CZ', 'Bad12345678'], ['BR', name], ['DE', name], ['US', name], ['ZZ', name]]) {
  test(`${country} invalid or unsupported lookup fails before contacting any registry`, async t => {
    const calls = registry(t);
    await assert.rejects(engineEuLatamKyb({ country, query }), KybInvalidInput);
    const r = await engineCompanyComplianceDd({ q: query, country });
    assert.equal(r.status, 400);
    assert.equal(r.__httpError, true);
    assert.equal(r.verdict, undefined);
    assert.equal(calls.length, 0);
  });
}

for (const [country, query] of [['PL', '1234567890'], ['CZ', '12345678'], ['BR', '12345678901234'], ['NO', name], ['GLOBAL', name]]) {
  test(`${country} rejects a malformed success payload`, async t => {
    registry(t);
    await assert.rejects(engineCompanyComplianceDd({ country, q: query }), unavailable);
  });
}

test('the empty primary response is a real no match and cannot become a clearance', async t => {
  const calls = registry(t, { primary: empty });
  const r = await engineCompanyComplianceDd({ q: name });
  assert.equal(r.verdict, 'REVIEW');
  assert.ok(r.findings.includes('KYB_NO_REGISTRY_MATCH'));
  assert.equal(calls.length, 1);
});

for (const [label, settings] of Object.entries({
  unavailable: { primary: 503 },
  throttled: { primary: 429, fallback: 429 },
  emptyFallback: { primary: 503, fallback: { data: [] } },
  invalidRecord: { primary: { results: [{}] } },
  noAuthority: { primary: 503, fallback: gleif({ registeredAt: null }) },
  wrongCountry: { primary: 503, fallback: gleif({ jurisdiction: 'DE' }) },
  wrongAuthority: { primary: 503, fallback: gleif({ registeredAt: { id: 'OTHER' } }) },
  invalidSiren: { primary: 503, fallback: gleif({ registeredAs: 'tax123456789' }) },
  bodaccUnavailable: { notices: 503 },
  bodaccBadShape: { notices: {} },
  bodaccInconsistent: { notices: { total_count: 1, results: [] } },
  bodaccMissingId: { notices: { results: [{ id: 'x' }] } },
  bodaccWrongId: { notices: { results: [{ registre: ['111111111'] }] } },
})) {
  test(`Incomplete French coverage fails closed: ${label}`, async t => {
    registry(t, settings);
    await assert.rejects(engineCompanyComplianceDd({ q: name }), unavailable);
  });
}

for (const authority of ['INSEE', 'RA000189', 'RA000192']) {
  test(`A known registration-level notice survives ${authority} lookup`, async t => {
    const calls = registry(t, { primary: authority === 'INSEE' ? active : 503, fallback: gleif({ registeredAt: { id: authority } }), notices: notice });
    const r = await engineCompanyComplianceDd({ q: name });
    assert.equal(r.verdict, 'HIGH_RISK');
    assert.equal(r.insolvency_notices[0].siren, siren);
    assert.equal(r.kyb_matches[0].siren, siren);
    const where = calls.at(-1).where;
    assert.match(where, /registre="123456789"/);
    assert.doesNotMatch(where, /commercant/);
  });
}

test('an ambiguous notice requires disambiguation, and active status is only verified against an exact ID', async t => {
  const primary = { results: [...active.results, { nom_complet: 'Other', siren: '987654321' }] };
  registry(t, { primary, notices: notice });
  const r = await engineCompanyComplianceDd({ q: name });
  assert.equal(r.verdict, 'REVIEW');
  assert.equal(r.identity_verified, false);
  assert.deepEqual(r.bodacc_sirens_checked, [siren, '987654321']);
  assert.equal(r.insolvency_notices.length, 1);
});

test('a single match by name is a candidate. Active exact INSEE ID plus full notice check can clear', async t => {
  registry(t);
  const candidate = await engineCompanyComplianceDd({ q: name });
  assert.equal(candidate.verdict, 'REVIEW');
  assert.equal(candidate.identity_verified, false);
  const exact = await engineCompanyComplianceDd({ q: siren });
  assert.equal(exact.verdict, 'CLEAR');
  assert.equal(exact.identity_verified, true);
  assert.equal(exact.bodacc_status, 'ok');
});

for (const key of ['valid', 'isValid']) {
  test(`The German SDK request with VAT routes to VIES and rejects ${key}=false`, async t => {
    const calls = registry(t, { other: { [key]: false } });
    const r = await engineCompanyComplianceDd({ q: name, country: 'DE', vatNumber: 'DE123456789' });
    assert.equal(r.status, 400);
    assert.equal(r.__httpError, true);
    assert.deepEqual(calls.map(c => c.host), ['ec.europa.eu']);
    assert.deepEqual(JSON.parse(calls[0].body), { countryCode: 'DE', vatNumber: siren });
  });
}

test('VIES validation alone never verifies identity', async t => {
  registry(t, { other: { valid: true } });
  const r = await engineCompanyComplianceDd({ country: 'DE', vatNumber: siren });
  assert.equal(r.identity_verified, false);
  assert.equal(r.verdict, 'REVIEW');
  assert.ok(r.findings.includes('VIES_VAT_VALID'));
  assert.equal((await engineCompanyComplianceDd({ q: name, vatCountry: 'DE' })).status, 400);
});

test('VIES upstream error is not a VAT validation result', async t => {
  registry(t, { other: { valid: false, userError: 'MS_UNAVAILABLE' } });
  await assert.rejects(engineCompanyComplianceDd({ country: 'DE', vatNumber: siren }), unavailable);
});

for (const country of ['US', 'UK']) {
  test(`${country} tariff denials preserve actionable 503 metadata`, async t => {
    const calls = registry(t, { other: 403 });
    await assert.rejects(engineTariffLookup({ country, keyword: 'copper' }), err =>
      err instanceof TariffSourceUnavailable && err.statusCode === 503 && err.status === 403
      && err.officialUrl.startsWith('https://') && err.source === (country === 'US' ? 'USITC' : 'HMRC'));
    assert.equal(calls.length, 1);
  });
}


const close = '2099-12-31T00:00:00Z';
const title = 'Will the experimental weather station record snow in December 2026?';
const deep = p => [{ price: String(p), size: '10000' }];
const thin = p => [{ price: String(p), size: '1' }];
function market(t, { bids = deep(.40), asks = deep(.44), bid = '.56', ask = '.60',
  bidSize = '10000', askSize = '10000', fee = 0, override = {}, extra = [], gamma = {}, book = {}, bookStatus = 200 } = {}) {
  clearKalshiCache();
  t.after(clearKalshiCache);
  const line = { ticker: 'SYNTHETIC', title, close_time: close, yes_bid_dollars: bid, yes_ask_dollars: ask, yes_bid_size_fp: bidSize, yes_ask_size_fp: askSize, ...override };
  t.mock.method(globalThis, 'fetch', async raw => {
    const u = new URL(raw.url || raw);
    if (u.hostname.includes('gamma-api')) return Response.json([{ id: '1', question: title, endDate: close, liquidity: 50000, clobTokenIds: '["yes","no"]', outcomes: '["Yes","No"]', outcomePrices: '[0.5,0.5]', ...gamma }]);
    if (u.hostname.includes('kalshi')) return Response.json({ events: [{ title, markets: [line, ...extra] }] });
    if (u.pathname === '/fee-rate') return Response.json({ base_fee: fee });
    if (u.pathname === '/book') return Response.json({ asks, bids, ...book }, { status: bookStatus });
    throw new Error('Unexpected fixture request');
  });
  return enginePredictionEdge({});
}
function indicativeOnly(r) {
  const k = r.kalshi_cross_venue;
  assert.equal(k.executable_arbitrage_detected, false);
  assert.equal(k.resolution_rules_verified, false);
  assert.equal(k.executable_direction, null);
  assert.equal(k.executable_net_edge_bps, null);
  assert.ok(!['ARB_SIGNAL', 'EXECUTABLE'].includes(r.verdict));
  assert.ok(!k.net_arb_edge_after_fees_bps);
  return k;
}

const sell = { bids: deep(.66), asks: deep(.7), bid: '.5', ask: '.55' };
for (const [name, settings, gross] of [
  ['original wide spread', { bids: deep(.42), asks: deep(.58), bid: '.52' }, -600],
  ['deep asks', {}, 1200],
  ['deep bids', sell, 1100],
  ['only first ask is cheap', { asks: [...thin(.44), ...deep(.8)] }, -2371],
  ['only first bid is high', { ...sell, bids: [...thin(.66), ...deep(.3)] }, -2489],
]) {
  test(`Full notional and same displayed contract quantity: ${name}`, async t => {
    const r = await market(t, settings);
    const k = indicativeOnly(r);
    assert.equal(k.indicative_gross_spread_bps, gross);
    assert.equal(k.indicative_net_edge_bps, gross - k.kalshi_est_taker_fee_bps);
    assert.ok(k.comparisons.every(c => c.depth_confirmed));
    assert.equal(r.orderbooks.yes.sell_slippage.length, 5);
    assert.equal(r.orderbooks.yes.buy_slippage.length, 5);
  });
}

for (const [name, settings] of Object.entries({
  thinAsk: { asks: thin(.44) }, thinBid: { ...sell, bids: thin(.66) },
  tooSmall: { bidSize: '1' }, zeroSize: { bidSize: 0 }, missingSize: { bidSize: null },
  kalshiAskThin: { ...sell, askSize: '1' }, singleAsk: { bids: [] }, singleBid: { asks: [] },
  roundedPartial: { asks: [{ price: '0.44', size: '227.27' }] }, crossedBook: { bids: deep(.65) },
  missingPrice: { bid: null }, zero: { bid: 0 }, one: { ask: 1 }, crossed: { bid: '.7' },
  noFee: { fee: null }, missingExpiry: { gamma: { endDate: undefined } },
})) {
  test(`No net comparison without valid prices, fees and both depths: ${name}`, async t => {
    const k = indicativeOnly(await market(t, settings));
    assert.equal(k.indicative_net_edge_bps, null);
    assert.notEqual(k.comparison_status, 'INDICATIVE');
  });
}

test('each Polymarket price level receives its own fee and Kalshi uses the actual quote', async t => {
  const k = indicativeOnly(await market(t, { asks: [{ price: .25, size: 100 }, { price: .5, size: 150 }], bids: deep(.2), fee: 1000 }));
  const buy = k.comparisons[0];
  assert.equal(buy.contracts, 250);
  assert.equal(buy.polymarket_est_taker_fee_bps, 225);
  assert.equal(buy.kalshi_est_taker_fee_bps, 173);
  assert.equal(buy.indicative_net_edge_bps, 1202);
});

for (const [name, settings] of Object.entries({
  negated: { override: { title: title.replace('record snow', 'not record snow') } },
  wrongYear: { override: { title: title.replace('2026', '2027') } },
  ambiguous: { extra: [{ ticker: 'OTHER', close_time: close, title }] },
  eventOnly: { override: { title: 'Different question' } },
  closed: { override: { status: 'closed' } },
  differentThreshold: { override: { yes_sub_title: '1 inch or more' } },
  missingClose: { override: { close_time: undefined } },
  invalidClose: { override: { close_time: 'not-a-timestamp' } },
  otherClose: { override: { close_time: '2099-12-30T00:00:00Z' } },
  partial: { override: { partial: true } },
  expired: { override: { close_time: '2000-01-01T00:00:00Z' } },
})) {
  test(`No title-only false match for ${name}`, async t => {
    const k = indicativeOnly(await market(t, settings));
    assert.equal(k.matched, false);
    assert.equal(k.comparisons.length, 0);
  });
}


for (const [label, settings] of Object.entries({
  primaryNonScalar: { primary: { results: [{ ...active.results[0], siren: [siren] }] } },
  fallbackNonScalar: { primary: 503, fallback: gleif({ registeredAs: [siren] }) },
  primaryPartial: { primary: { ...active, partial: true } },
  primary206: { primary: Response.json(active, { status: 206 }) },
  primaryErrors: { primary: { ...active, errors: { reason: 'failed' } } },
  primaryRowPartial: { primary: { results: [{ ...active.results[0], partial: true }] } },
  notice206: { notices: Response.json(empty, { status: 206 }) },
  noticePartial: { notices: { ...empty, partial: true } },
  noticeTruncated: { notices: { ...notice, total_count: 31 } },
  noticeErrors: { notices: { ...empty, errors: { reason: 'failed' } } },
  countMismatch: { primary: { results: [], total_results: 2 } },
  partialRegistry: { primary: { ...active, error: 'offline' } },
  contradictoryNotice: { notices: { ...notice, total_count: 0 } },
  serviceError: { notices: { results: [], error: 'unavailable' } },
})) {
  test(`An inconsistent lookup never produces a verdict: ${label}`, async t => {
    registry(t, settings);
    await assert.rejects(engineCompanyComplianceDd({ q: siren }), unavailable);
  });
}

test('contradictory VIES flags cannot verify a number', async t => {
  registry(t, { other: { valid: true, userError: 'INVALID' } });
  await assert.rejects(engineCompanyComplianceDd({ country: 'DE', vatNumber: siren }), unavailable);
});

test('a contradictory fee schedule does not imply a zero fee', async t => {
  const k = indicativeOnly(await market(t, { gamma: { feesEnabled: true }, fee: 0 }));
  assert.equal(k.indicative_net_edge_bps, null);
  assert.equal(k.comparison_status, 'UNKNOWN_POLYMARKET_FEE');
});

test('a mismatched CLOB asset cannot supply a quote', async t => {
  t.mock.method(globalThis, 'fetch', async raw => {
    const url = new URL(raw);
    if (url.hostname.includes('gamma-api')) return Response.json([{ question: title, liquidity: 50000, outcomes: '["Yes","No"]', clobTokenIds: '["yes","no"]' }]);
    if (url.pathname === '/book') return Response.json({ asset_id: 'wrong', bids: deep(.4), asks: deep(.5) });
    return Response.json({ base_fee: 0, events: [] });
  });
  await assert.rejects(enginePredictionEdge({}), e => e.statusCode === 503);
});

test('irrelevant fallback search results never replace an unmatched AI topic', async t => {
  const unrelated = { question: 'Will it rain next week?', liquidity: 50000, clobTokenIds: '["yes","no"]' };
  t.mock.method(globalThis, 'fetch', async raw => new URL(raw).pathname === '/public-search'
    ? Response.json({ events: [{ markets: [unrelated] }] }) : Response.json([unrelated]));
  const r = await enginePredictionEdge({ query: 'ai' });
  assert.equal(r.status, 400);
  assert.equal(r.market, undefined);
});

test('market data outage differs from an empty search', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 503 }));
  await assert.rejects(enginePredictionEdge({ query: 'ai' }), e => e.statusCode === 503);
});


for (const [name, settings] of Object.entries({
  missing: { gamma: { outcomes: null } },
  nulls: { gamma: { outcomes: '[null,null]' } },
  duplicate: { gamma: { outcomes: '["Yes","yes"]' } },
  expiry: { gamma: { endDate: 'malformed' } },
  rollover: { gamma: { endDate: '2099-02-29T01:01:01Z' } },
  partial: { gamma: { partial: true } },
  http206: { bookStatus: 206 },
  incompleteBook: { book: { partial: true } },
  brokenBook: { book: { errors: { message: 'unavailable' } } },
})) {
  test(`Incomplete market metadata or book rejects ${name}`, async t => {
    await assert.rejects(market(t, settings), err => err.statusCode === 503);
  });
}

test('non-binary outcome labels cannot be reported in yes/no books', async t => {
  const r = await market(t, { gamma: { outcomes: '["Up","Down"]' } });
  assert.equal(r.status, 400);
  assert.equal(r.orderbooks, undefined);
});

test('a reverse-listed market reorders its labels, prices and token IDs together', async t => {
  const r = await market(t, { gamma: {
    outcomes: '["No","Yes"]', clobTokenIds: '["no","yes"]', outcomePrices: '[0.58,0.42]',
  } });
  assert.deepEqual(r.market.outcomes, ['Yes', 'No']);
  assert.deepEqual(r.market.gamma_prices, [.42, .58]);
  assert.equal(r.orderbooks.yes.token_id, 'yes');
  assert.equal(r.orderbooks.no.token_id, 'no');
});

const validListing = { id: 'main', question: 'Will Bitcoin advance?', clobTokenIds: '["yes","no"]',
  outcomes: '["Yes","No"]', endDate: close, liquidity: 12_000, slug: 'main' };
const mixedListings = [
  { ...validListing, id: 'tennis', slug: 'tennis', outcomes: '["Player A","Player B"]' },
  { ...validListing, id: 'closed', active: false },
  { ...validListing, id: 'stale', endDate: '2010-01-01T00:00:00Z' },
  { ...validListing, id: 'blank', endDate: undefined },
  { ...validListing, id: 'partial', partial: true },
  { ...validListing, id: 'duplicate', clobTokenIds: '["yes","yes"]' },
  { ...validListing, id: 'disabled', enableOrderBook: false },
  validListing,
];
for (const query of ['', 'bitcoin', 'advance', 'search-fallback']) {
  test(`Mixed market listings prefer open dated Yes/No books for ${query || 'default query'}`, async t => {
    clearKalshiCache();
    t.mock.method(globalThis, 'fetch', async raw => {
      const u = new URL(raw.url || raw);
      if (u.pathname === '/public-search') return Response.json({ events: [{ markets: mixedListings }] });
      if (u.hostname.includes('gamma-api')) return Response.json(query === 'search-fallback' ? mixedListings.slice(0, 1) : mixedListings);
      if (u.pathname === '/book') return Response.json({ bids: deep(.4), asks: deep(.5) });
      return Response.json({ base_fee: 0, events: [] });
    });
    const result = await enginePredictionEdge({ query: query === 'search-fallback' ? 'bitcoin' : query });
    assert.equal(result.market.id, validListing.id);
  });
}
for (const params of [{ marketId: 'tennis' }, { slug: 'tennis' }]) {
  test(`Exact ${Object.keys(params)[0]} cannot switch to a binary listing`, async t => {
    const hits = [];
    t.mock.method(globalThis, 'fetch', async raw => {
      hits.push(new URL(raw.url || raw).hostname);
      return Response.json(params.marketId ? mixedListings[0] : mixedListings);
    });
    const r = await enginePredictionEdge(params);
    assert.equal(r.status, 400);
    assert.deepEqual(hits, ['gamma-api.polymarket.com']);
  });
}
