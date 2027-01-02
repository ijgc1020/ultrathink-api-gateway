import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { clearL1EdgeCache } from './src/edge_cache.js';
import { clearHtsScheduleCache, lookupPublished } from './src/hts.js';
import { calculateImportDuty } from './src/reddit_gap_tools.js';
import { clearTokenBackoff, engineTokenVerdict } from './src/engines_agent_desk.js';
import { fetchText, hasProEntitlement, safeFetchText } from './src/utils.js';
import { entry, page, submission } from './test_sec_samples.mjs';

const API = 'https://api.eurocompliancestudio.com';
const SITE = 'https://eurocompliancestudio.com';
const OPEN_ENV = { GATEWAY_AUTH_MODE: 'open', CACHE_TTL_SEC: '180', US_TARIFF_SOURCE: 'published' };

const callApi = (path, init = {}, env = OPEN_ENV) => worker.fetch(new Request(API + path, init), env, {});
const callSite = (path, init = {}, env = OPEN_ENV) => worker.fetch(new Request(SITE + path, init), env, {});

test('v4.10.1 P0: HTS 2028-01-02 rollover stays confirmed while USITC is on 2027 Basic Edition, caches 1h, and flips superseded on 2028 Basic Edition', async (t) => {
  const jan2_2028 = Date.UTC(2028, 0, 2, 12, 0, 0);
  t.mock.method(Date, 'now', () => jan2_2028);

  // 1) USITC reststop still lists 2027 Basic Edition on Jan 2, 2028 -> confirmed + estimate_available: true + 1h cached
  clearHtsScheduleCache();
  let fetchCount = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    fetchCount++;
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response('stale-cross-year', { status: 200 });
    if (u.includes('hts.usitc.gov/reststop/releaseList')) {
      return Response.json([
        { name: '2027HTSBasic', description: '2027 Basic Edition', status: 'current', target: '01/01/2027', releaseStartDate: '12/31/2026', releaseEndDate: null },
      ]);
    }
    return new Response('not found', { status: 404 });
  });
  const dutyOk = await calculateImportDuty({ hts: '8471300100', valueUsd: 100 }, 'published');
  assert.equal(dutyOk.schedule.status, 'confirmed');
  assert.equal(dutyOk.schedule.verified_via, 'usitc_reststop');
  assert.equal(dutyOk.estimate_available, true);
  assert.equal(fetchCount, 1, '0 catalog + 1 reststop (Data.gov skipped after editionYear rollover)');

  // 2nd call on Jan 2, 2028 MUST hit 1h in-isolate schedule cache (proving past-rollover cache cliff is dead!)
  const rows2 = await lookupPublished('8471.30.0100', 1);
  assert.equal(rows2.schedule.status, 'confirmed');
  assert.equal(fetchCount, 1, 'Must reuse 1h schedule cache in 2028 without re-fetching USITC');

  // 2) USITC archive HTML fallback also works on Jan 2, 2028 when reststop returns 403
  clearHtsScheduleCache();
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response('stale', { status: 200 });
    if (u.includes('hts.usitc.gov/reststop/releaseList')) return new Response('Forbidden', { status: 403 });
    if (u.includes('usitc.gov/harmonized_tariff_information/hts/archive/list')) {
      return new Response('2027 HTS Basic Edition (January 1, 2027) <a href="https://www.usitc.gov/sites/default/files/tata/hts/hts_2027_basic_edition_json.json">JSON</a>');
    }
    return new Response('not found', { status: 404 });
  });
  const dutyArch = await calculateImportDuty({ hts: '8471300100', valueUsd: 100 }, 'published');
  assert.equal(dutyArch.schedule.status, 'confirmed');
  assert.equal(dutyArch.schedule.verified_via, 'usitc_archive');
  assert.equal(dutyArch.estimate_available, true);

  // 3) Once USITC publishes 2028 HTS Basic Edition on Jan 2, 2028 -> immediately flips to superseded!
  clearHtsScheduleCache();
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response('stale', { status: 200 });
    if (u.includes('hts.usitc.gov/reststop/releaseList')) {
      return Response.json([
        { name: '2028HTSBasic', description: '2028 Basic Edition', status: 'current', target: '01/01/2028', releaseStartDate: '12/31/2027', releaseEndDate: null },
        { name: '2027HTSBasic', description: '2027 Basic Edition', status: 'archived', target: '01/01/2027', releaseStartDate: '12/31/2026', releaseEndDate: '12/30/2027' },
      ]);
    }
    return new Response('not found', { status: 404 });
  });
  const dutySup = await calculateImportDuty({ hts: '8471300100', valueUsd: 100 }, 'published');
  assert.equal(dutySup.schedule.status, 'superseded');
  assert.equal(dutySup.schedule.latest_edition, '2028 HTS Basic Edition');
  assert.equal(dutySup.estimate_available, false);
  clearHtsScheduleCache();
});

test('v4.10.1 P0: fetchText & safeFetchText retry transient GET statuses with body cancel, honor Retry-After <= 2s, and never retry POST', async (t) => {
  let calls = 0;
  let cancelled = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    if (calls === 1) {
      const stream = new ReadableStream({
        pull(c) { c.error(new Error('retryable 503 body should be cancelled')); },
        cancel() { cancelled++; },
      }, { highWaterMark: 0 });
      return new Response(stream, { status: 503 });
    }
    return new Response('recovered', { status: 200 });
  });
  const ok = await fetchText('https://example.org/data', { retries: 1, timeoutMs: 3000 });
  assert.equal(ok.ok, true);
  assert.equal(ok.text, 'recovered');
  assert.equal(calls, 2);
  assert.equal(cancelled, 1, 'Unread retryable response body must be cancelled');

  // Long Retry-After (>2s) must NOT retry
  calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return new Response('busy', { status: 429, headers: { 'retry-after': '30' } });
  });
  const slow429 = await fetchText('https://example.org/rl', { retries: 1, timeoutMs: 3000 });
  assert.equal(slow429.status, 429);
  assert.equal(calls, 1, 'Retry-After > 2s must not retry');

  // POST must NEVER retry even with retries: 2
  calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return new Response('err', { status: 503 });
  });
  const postRes = await fetchText('https://example.org/settle', { method: 'POST', body: '{}', retries: 2, timeoutMs: 3000 });
  assert.equal(postRes.status, 503);
  assert.equal(calls, 1, 'Non-idempotent POST must never retry');

  // safeFetchText with retries: 1 recovers from 502
  calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return calls === 1 ? new Response('gw', { status: 502 }) : new Response('safe-ok', { status: 200 });
  });
  const safeOk = await safeFetchText('https://example.org/safe', { retries: 1, timeoutMs: 3000 });
  assert.equal(safeOk.ok, true);
  assert.equal(safeOk.text, 'safe-ok');
  assert.equal(calls, 2);
});

test('v4.10.1 P0: Substack /feed RSS fallback recovers on archive 429/403 and caches with 24h stale-if-error', async (t) => {
  clearL1EdgeCache();
  let clock = Date.UTC(2026, 11, 24, 12, 0, 0);
  t.mock.method(Date, 'now', () => clock);
  let rssUp = true;
  const rssXml = '<?xml version="1.0"?><rss version="2.0"><channel><title>Lenny</title>'
    + '<item><title>AI Product Growth</title><link>https://www.lennysnewsletter.com/p/ai-growth</link>'
    + '<pubDate>Wed, 23 Dec 2026 14:00:00 GMT</pubDate></item></channel></rss>';
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('/api/v1/archive')) return new Response('rate limited', { status: 429 });
    if (u.endsWith('/feed')) {
      return rssUp
        ? new Response(rssXml, { status: 200, headers: { 'content-type': 'application/rss+xml' } })
        : new Response('down', { status: 503 });
    }
    return new Response('not found', { status: 404 });
  });
  const res = await callApi('/v1/substack-posts?pub=https://www.lennysnewsletter.com&limit=5');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.count, 1);
  assert.equal(body.data[0].title, 'AI Product Growth');
  assert.equal(body.data[0].canonical_url, 'https://www.lennysnewsletter.com/p/ai-growth');

  // After 2 hours (beyond 180s TTL, well inside 86400s stale-if-error), both archive & /feed fail -> 200 STALE-IF-ERROR!
  clock += 2 * 3600 * 1000;
  rssUp = false;
  const stale = await callApi('/v1/substack-posts?pub=https://www.lennysnewsletter.com&limit=5');
  assert.equal(stale.status, 200);
  assert.equal(stale.headers.get('x-ultrathink-cache'), 'STALE-IF-ERROR');
  assert.equal(stale.headers.get('warning'), '110 - "Response is Stale"');
  clearL1EdgeCache();
});

test('v4.10.1 P0: Podcast multi-row cache survives 1 slow RSS host & serves STALE-IF-ERROR on iTunes 429', async (t) => {
  clearL1EdgeCache();
  let clock = Date.UTC(2026, 11, 24, 15, 0, 0);
  t.mock.method(Date, 'now', () => clock);
  let itunesCalls = 0;
  let itunesDown = false;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('itunes.apple.com')) {
      itunesCalls++;
      if (itunesDown) return new Response('rate limit', { status: 429, headers: { 'retry-after': '60' } });
      return Response.json({
        resultCount: 2,
        results: [
          { collectionName: 'Good Pod', artistName: 'Alice', feedUrl: 'https://goodpod.example/rss' },
          { collectionName: 'Slow Pod', artistName: 'Bob', feedUrl: 'https://slowpod.example/rss' },
        ],
      });
    }
    if (u.includes('goodpod.example')) {
      return new Response('<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Good Pod</title><itunes:email>alice@goodpod.example</itunes:email></channel></rss>');
    }
    return new Response('timeout', { status: 503 });
  });
  const r1 = await callApi('/v1/podcast-leads?q=SaaS&limit=2');
  assert.equal(r1.status, 200);
  assert.equal(itunesCalls, 1);

  // Second request within 300s reuses decoupled itunes-v1 cache -> 0 new iTunes hits even though Slow Pod was unavailable!
  const r2 = await callApi('/v1/podcast-leads?q=SaaS&limit=2');
  assert.equal(r2.status, 200);
  assert.equal(itunesCalls, 1, '1 slow third-party RSS host must not poison decoupled itunes-v1 cache');

  // After TTL expires and iTunes returns 429 -> serves 200 STALE-IF-ERROR instead of 503!
  clock += 600_000;
  itunesDown = true;
  const r3 = await callApi('/v1/podcast-leads?q=SaaS&limit=2');
  assert.equal(r3.status, 200);
  assert.equal(r3.headers.get('x-ultrathink-cache'), 'STALE-IF-ERROR');
  clearL1EdgeCache();
});

test('v4.10.1 P0: Shopify /products.json caches independently of homepage bot-block & serves STALE-IF-ERROR', async (t) => {
  clearL1EdgeCache();
  let clock = Date.UTC(2026, 11, 24, 16, 0, 0);
  t.mock.method(Date, 'now', () => clock);
  let prodCalls = 0;
  let prodDown = false;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('/products.json')) {
      prodCalls++;
      if (prodDown) return new Response('rate limit', { status: 429, headers: { 'retry-after': '60' } });
      return Response.json({ products: [{ id: 101, title: 'Lip Gloss', handle: 'lip-gloss', variants: [{ price: '12.00', available: true }] }] });
    }
    // Homepage bot-blocked (403)
    return new Response('blocked', { status: 403 });
  });
  const r1 = await callApi('/v1/shopify-catalog?store=shop-botblock.example&limit=5');
  assert.equal(r1.status, 200);
  const d1 = await r1.json();
  assert.equal(d1.count, 1);
  assert.equal(d1.data[0].store_apps, null);
  assert.equal(prodCalls, 1);

  // Within TTL, /products.json comes from shopify-prod-v1 cache even though homepage was 403
  const r2 = await callApi('/v1/shopify-catalog?store=shop-botblock.example&limit=5');
  assert.equal(r2.status, 200);
  assert.equal(prodCalls, 1, 'Homepage bot-block must not bust /products.json cache');

  // After TTL expires and /products.json returns 429 -> serves STALE-IF-ERROR!
  clock += 600_000;
  prodDown = true;
  const r3 = await callApi('/v1/shopify-catalog?store=shop-botblock.example&limit=5');
  assert.equal(r3.status, 200);
  assert.equal(r3.headers.get('x-ultrathink-cache'), 'STALE-IF-ERROR');
  clearL1EdgeCache();
});

test('v4.10.1 P0: Token verdict skips unfunded dust pools, demo absorbs GoPlus 4029 via stale cache, paid x402 stays strictly fresh', async (t) => {
  clearL1EdgeCache();
  clearTokenBackoff();
  let clock = Date.UTC(2026, 11, 24, 17, 0, 0);
  t.mock.method(Date, 'now', () => clock);
  const sol = 'So11111111111111111111111111111111111111112';
  const validPool = {
    chainId: 'solana', pairAddress: 'validPool1', dexId: 'raydium',
    baseToken: { address: sol, name: 'Wrapped SOL', symbol: 'SOL' },
    quoteToken: { address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
    liquidity: { usd: 5_000_000 }, priceUsd: '190', fdv: 90_000_000_000,
    volume: { h24: 100_000_000 }, txns: { h24: { buys: 500, sells: 450 } },
  };
  const dustPool = {
    chainId: 'solana', pairAddress: 'dustPool2', dexId: 'pump',
    baseToken: { address: sol, name: 'Wrapped SOL', symbol: 'SOL' },
    quoteToken: { address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
    liquidity: {}, // missing usd on dust pool
  };
  let gpRateLimited = false;
  let sawGpCfCache = false;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const u = String(url);
    if (u.includes('api.gopluslabs.io')) {
      if (init?.cf?.cacheTtlByStatus) sawGpCfCache = true;
      if (gpRateLimited) return Response.json({ code: 4029, message: 'Too many requests' });
      return Response.json({ code: 1, result: { [sol]: { mintable: { status: '0' }, closable: { status: 0 }, freezable: { status: '0' }, transfer_fee: {} } } });
    }
    if (u.includes('api.dexscreener.com')) return Response.json({ pairs: [dustPool, validPool] });
    if (u.includes('api.rugcheck.xyz')) return Response.json({ score: 1, mint: sol });
    return new Response('not found', { status: 404 });
  });

  // 1) Free demo succeeds with dust pool skipped AND GoPlus never sets cf.cacheTtlByStatus (prevents HTTP 200 code:4029 PoP poisoning)
  const d1 = await callApi(`/v1/demo/token-verdict?chain=solana&address=${sol}`);
  assert.equal(d1.status, 200);
  const j1 = await d1.json();
  assert.equal(j1.partial, false);
  assert.equal(j1.liquidity.total_liquidity_usd, 5_000_000);
  assert.equal(sawGpCfCache, false, 'fetchGoPlus must NEVER set init.cf.cacheTtlByStatus (HTTP 200 code:4029 poisons PoP cache)');

  // 2) After 5 min, GoPlus hits 4029 -> free demo stays complete via gp-v1 staleIfErrorSec!
  clock += 300_000;
  gpRateLimited = true;
  const d2 = await callApi(`/v1/demo/token-verdict?chain=solana&address=${sol}`);
  assert.equal(d2.status, 200);
  const j2 = await d2.json();
  assert.equal(j2.partial, false, 'Free demo absorbs GoPlus 4029 via cached GoPlus evidence');

  // 3) Paid/direct engineTokenVerdict with allowProviderStale=false MUST NOT serve stale GoPlus!
  const paidRes = await engineTokenVerdict({ chain: 'solana', address: sol, shared: true, allowProviderStale: false });
  assert.equal(paidRes.partial, true, 'Paid route must never silently serve stale GoPlus on 4029');
  clearL1EdgeCache();
  clearTokenBackoff();
});

test('v4.10.1 P0: SEC Form 4 scanPurchases survives 1 failing filing in a 2-filing batch without 503', async (t) => {
  clearL1EdgeCache();
  const second = '0000112233-26-000124';
  const atomXml = page(entry(100, 'Issuer', second, '4/A') + entry());
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('browse-edgar')) return new Response(atomXml);
    if (u.includes(second)) return new Response('transient error', { status: 503 });
    return new Response(submission());
  });
  const res = await callApi('/v1/sec-form4-buys?filings=2&min_usd=0');
  assert.equal(res.status, 200);
  const doc = await res.json();
  assert.equal(doc.count, 1);
  assert.equal(doc.partial, true);
  assert.equal(doc.scan.filings_checked, 1);
  assert.equal(doc.scan.filings_unavailable, 1);
  assert.equal(doc.scan.complete, false);
  clearL1EdgeCache();
});

test('v4.10.1 P1: 405 noise crushed (unknown POST -> 404, known POST -> 405+Allow+no-store) & HEAD works across /v1/*', async (t) => {
  for (const p of ['/xmlrpc.php', '/wp-login.php', '/nonexistent-audit-probe', '/v1/nonexistent', '/v1/demo/nonexistent', '/compare/nonexistent-slug', '/audit/not_a_domain']) {
    const r = await callApi(p, { method: 'POST' });
    assert.equal(r.status, 404, `POST ${p} must return 404, not 405`);
  }
  for (const [p, m, wantAllow] of [
    ['/health', 'POST', 'GET, HEAD'],
    ['/compare/allbirds-vs-amazon', 'POST', 'GET, HEAD'],
    ['/audit/example.com', 'POST', 'GET, HEAD'],
    ['/v1/google-news', 'POST', 'GET, HEAD'],
    ['/v1/x402/catalog', 'POST', 'GET, HEAD'],
    ['/v1/auth-check', 'POST', 'GET, HEAD'],
    ['/mcp', 'GET', 'POST, DELETE'],
  ]) {
    const r = await callApi(p, { method: m });
    assert.equal(r.status, 405, `${m} ${p} must return 405`);
    assert.equal(r.headers.get('allow'), wantAllow);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  }
  for (const p of ['/v1/x402/catalog', '/v1/auth-check', '/v1/ucp-leaderboard']) {
    const h = await callApi(p, { method: 'HEAD' });
    assert.equal(h.status, 200, `HEAD ${p} must return 200`);
    assert.equal(await h.text(), '', `HEAD ${p} must have empty body`);
  }
  t.mock.method(globalThis, 'fetch', async () => new Response('<html><head><title>Example</title></head><body><h1>Example</h1><p>Hello world</p></body></html>', { headers: { 'content-type': 'text/html' } }));
  const demoHead = await callApi('/v1/demo/web-extract?url=https://example.com', { method: 'HEAD' });
  assert.equal(demoHead.status, 200);
  assert.equal(await demoHead.text(), '');
});

test('v4.10.1 P1: Full HTML CSP/COOP/XFO/Permissions-Policy, www/http HSTS, RFC 9728 OAuth PR, trust pages & auth hygiene', async (t) => {
  // 1) www & http canonical redirects emit HSTS with preload
  for (const rawUrl of ['https://www.eurocompliancestudio.com/privacy', 'http://eurocompliancestudio.com/terms']) {
    const r = await worker.fetch(new Request(rawUrl), OPEN_ENV, {});
    assert.equal(r.status, 301);
    assert.match(r.headers.get('strict-transport-security') || '', /max-age=31536000; includeSubDomains; preload/);
  }

  // 2) Every HTML route (including /contact, /impressum, /accessibility, /benchmarks, HTML 404) emits full HTML_SEC_HEADERS
  for (const [p, expectedStatus] of [
    ['/', 200],
    ['/benchmarks', 200],
    ['/privacy', 200],
    ['/terms', 200],
    ['/contact', 200],
    ['/impressum', 200],
    ['/accessibility', 200],
    ['/nonexistent-page-404', 404],
  ]) {
    const r = await callSite(p, { headers: { accept: 'text/html' } });
    assert.equal(r.status, expectedStatus, `${p} expected ${expectedStatus}`);
    assert.match(r.headers.get('content-security-policy') || '', /default-src 'self'.*frame-ancestors 'none'.*object-src 'none'/);
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.equal(r.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(r.headers.get('x-permitted-cross-domain-policies'), 'none');
    assert.match(r.headers.get('permissions-policy') || '', /camera=\(\)/);
  }

  // 3) /barrierefreiheit -> 301 /accessibility with HSTS
  const bf = await callSite('/barrierefreiheit');
  assert.equal(bf.status, 301);
  assert.equal(bf.headers.get('location'), '/accessibility');
  assert.match(bf.headers.get('strict-transport-security') || '', /max-age=31536000/);

  // 4) RFC 9728 /.well-known/oauth-protected-resource
  const pr = await callApi('/.well-known/oauth-protected-resource');
  assert.equal(pr.status, 200);
  const prJson = await pr.json();
  assert.equal(prJson.resource, API);
  assert.deepEqual(prJson.bearer_methods_supported, ['header']);
  assert.ok(prJson.payment_protocols_supported.some((x) => x.protocol === 'x402'));
  assert.ok(prJson.payment_protocols_supported.some((x) => x.protocol === 'mpp'));

  // 5) Authorization: Payment ... is never tested as a Bearer Pro API key
  const secretEnv = { GATEWAY_API_KEYS: 'Payment fake-mpp-token,real-pro-key' };
  assert.equal(hasProEntitlement(new Request(API, { headers: { authorization: 'Payment fake-mpp-token' } }), secretEnv), false);
  assert.equal(hasProEntitlement(new Request(API, { headers: { authorization: 'Bearer real-pro-key' } }), secretEnv), true);
  assert.equal(hasProEntitlement(new Request(API, { headers: { authorization: 'Bearer wrong' } }), secretEnv), false);

  // 6) Payment-Authorization header bypasses shared anonymous cache
  clearL1EdgeCache();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return new Response('<rss><channel><item><title>Story ' + calls + '</title><link>https://news.google.com/rss/articles/' + calls + '</link></item></channel></rss>');
  });
  const pub = await (await callApi('/v1/google-news?q=NVIDIA&when=7d&limit=1')).json();
  const priv = await (await callApi('/v1/google-news?q=NVIDIA&when=7d&limit=1', { headers: { 'payment-authorization': 'Payment synthetic' } })).json();
  assert.equal(pub.feed?.cache_status, 'MISS');
  assert.equal(priv.feed, undefined, 'Payment-Authorization must bypass anonymous shared cache');
  assert.equal(calls, 2);
});

test('v4.10.1 Red-Team P1 regressions: trust-page internal links all 200, /v1/global-recalls stale propagation, podcast L2 double-cache stale integrity & retries:NaN safety', async (t) => {
  // P1-2: Every internal href="/..." link on /accessibility, /contact, and /impressum must resolve HTTP 200 (zero 404s!)
  for (const pagePath of ['/accessibility', '/contact', '/impressum']) {
    const res = await callSite(pagePath, { headers: { accept: 'text/html' } });
    assert.equal(res.status, 200);
    const html = await res.text();
    const hrefs = [...html.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1]);
    assert.ok(hrefs.length >= 4, `${pagePath} expected internal links`);
    for (const target of new Set(hrefs)) {
      if (target === '/compare') continue; // /compare fetches external stores unless mocked
      const linkRes = await callSite(target, { method: 'HEAD', headers: { accept: 'text/html' } });
      assert.equal(linkRes.status, 200, `Broken internal link on ${pagePath}: ${target} returned ${linkRes.status}`);
    }
  }

  // P1-3: /v1/global-recalls propagates stale=true, fetched_at, Warning 110, X-Ultrathink-Cache: STALE-IF-ERROR and never caches stale in outer cachedDynamic
  clearL1EdgeCache();
  let clock = Date.UTC(2026, 11, 24, 18, 0, 0);
  t.mock.method(Date, 'now', () => clock);
  let usUp = true;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('saferproducts.gov')) {
      return usUp
        ? Response.json([{ RecallID: 991, Title: 'Recall Item', RecallDate: '2026-12-20', URL: 'https://www.cpsc.gov/Recalls/991' }])
        : new Response('cpsc down', { status: 503 });
    }
    return new Response('not found', { status: 404 });
  });
  const recFresh = await callApi('/v1/global-recalls?source=US&limit=5');
  assert.equal(recFresh.status, 200);
  assert.equal((await recFresh.json()).data[0].reference, '991');

  clock += 700_000; // past 600s TTL, inside 86400s stale-if-error
  usUp = false;
  const recStale = await callApi('/v1/global-recalls?source=US&limit=5');
  assert.equal(recStale.status, 200);
  assert.equal(recStale.headers.get('warning'), '110 - "Response is Stale"');
  assert.equal(recStale.headers.get('x-ultrathink-cache'), 'STALE-IF-ERROR');
  assert.equal(recStale.headers.get('cache-control'), 'public, max-age=30');
  const recStaleJson = await recStale.json();
  assert.equal(recStaleJson.stale, true);
  assert.ok(recStaleJson.fetched_at);
  assert.equal(recStaleJson.data[0].reference, '991');

  // P1-4: JSON-serializing L2 caches.default mock proves publicRead + enginePodcasts never promote stale inner itunes-v1 into fresh outer feed-v1
  clearL1EdgeCache();
  const l2Store = new Map();
  const prevCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      default: {
        async match(req) {
          const hit = l2Store.get(typeof req === 'string' ? req : req.url);
          return hit ? hit.clone() : undefined;
        },
        async put(req, res) {
          l2Store.set(typeof req === 'string' ? req : req.url, res.clone());
        },
      },
    },
  });
  t.after(() => {
    if (prevCaches) Object.defineProperty(globalThis, 'caches', prevCaches);
    else delete globalThis.caches;
    clearL1EdgeCache();
  });

  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  let itunesDown = false;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('itunes.apple.com')) {
      if (itunesDown) return new Response('rate limit', { status: 429, headers: { 'retry-after': '60' } });
      return Response.json({
        resultCount: 2,
        results: [
          { collectionName: 'Good Pod L2', artistName: 'Alice', feedUrl: 'https://goodl2.example/rss' },
          { collectionName: 'Slow Pod L2', artistName: 'Bob', feedUrl: 'https://slowl2.example/rss' },
        ],
      });
    }
    if (u.includes('goodl2.example')) {
      return new Response('<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Good Pod L2</title><itunes:email>alice@goodl2.example</itunes:email></channel></rss>');
    }
    return new Response('down', { status: 503 });
  });
  const p1 = await worker.fetch(new Request(`${API}/v1/podcast-leads?q=SaaS&limit=2`), OPEN_ENV, ctx);
  await Promise.all(waits.splice(0));
  assert.equal(p1.status, 200);
  const seededKeys = new Set(l2Store.keys());
  assert.equal(seededKeys.size, 1, 'Only inner itunes-v1 should be stored in L2 when 1 RSS host failed');

  // Clear L1, advance past 300s TTL, iTunes 429 -> must read stale inner itunes-v1 from JSON-serialized L2, emit Warning 110 + stale=true, and NEVER write outer feed-v1 as fresh!
  clearL1EdgeCache();
  clock += 600_000;
  itunesDown = true;
  const p2 = await worker.fetch(new Request(`${API}/v1/podcast-leads?q=SaaS&limit=2`), OPEN_ENV, ctx);
  await Promise.all(waits.splice(0));
  assert.equal(p2.status, 200);
  assert.equal(p2.headers.get('warning'), '110 - "Response is Stale"');
  assert.equal(p2.headers.get('x-ultrathink-cache'), 'STALE-IF-ERROR');
  const p2Json = await p2.json();
  assert.equal(p2Json.stale, true);
  assert.ok(p2Json.fetched_at);
  assert.equal(l2Store.size, 1, 'Outer feed-v1 must NEVER cache a stale inner snapshot as fresh');

  // P2-6: retries: NaN must never produce 0 fetch attempts
  let nanCalls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    nanCalls++;
    return new Response('ok-nan', { status: 200 });
  });
  const rNan1 = await fetchText('https://example.org/nan1', { retries: Number.NaN, timeoutMs: 2000 });
  const rNan2 = await safeFetchText('https://example.org/nan2', { retries: Number.NaN, timeoutMs: 2000 });
  assert.equal(rNan1.ok, true);
  assert.equal(rNan2.ok, true);
  assert.equal(nanCalls, 2);
});
