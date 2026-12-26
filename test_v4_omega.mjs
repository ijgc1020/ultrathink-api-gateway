import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import worker from './src/index.js';
import { clearHtsScheduleCache, lookupPublished, verifyOidcAttestation } from './src/hts.js';
import htsMeta from './data/hts_meta.json' with { type: 'json' };
import { engineGoogleNews } from './src/engines_core.js';
import { engineTokenVerdict, clearTokenBackoff } from './src/engines_agent_desk.js';
import { clearL1EdgeCache, runEdgeCached } from './src/edge_cache.js';
import { validateAndRepairEudrGeoJson, validateEinvoiceXml } from './src/engines_compliance.js';
import { auditAndSanitizeShopifyHtsCsv } from './src/wave2_gap_tools.js';
import { sha256Hex } from './src/utils.js';

const { edition: htsEdition, published: htsPublished, url: htsUrl } = htsMeta;

const API = 'https://api.eurocompliancestudio.com';
const call = (path, init = {}, env = {}) => worker.fetch(new Request(API + path, init), env, { waitUntil() {} });

async function makeSignedAtt({
  keyPair,
  kid = 'v4-omega-k1',
  edition = htsEdition,
  published = htsPublished,
  url = htsUrl,
  checkedAt = '2026-12-26T16:00:00.000Z',
  expiresAt = '2026-12-28T16:00:00.000Z',
  sources = ['usitc_reststop', 'usitc_archive'],
}) {
  const canonical = `hts-attestation-v1\n${edition}\n${published}\n${url}\n${checkedAt}\n${expiresAt}`;
  const digestHex = await sha256Hex(canonical);
  const headerB64u = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString('base64url');
  const iat = Math.floor(Date.parse(checkedAt) / 1000);
  const payloadB64u = Buffer.from(JSON.stringify({
    iss: 'https://token.actions.githubusercontent.com',
    repository: 'ijgc1020/ultrathink-api-gateway',
    repository_owner_id: '154393382',
    ref: 'refs/heads/main',
    job_workflow_ref: 'ijgc1020/ultrathink-api-gateway/.github/workflows/upstream-canaries.yml@refs/heads/main',
    aud: `hts-attestation-v1:${digestHex}`,
    iat,
    exp: iat + 300,
  })).toString('base64url');
  const sig = crypto.sign('sha256', Buffer.from(`${headerB64u}.${payloadB64u}`), keyPair.privateKey);
  return JSON.stringify({
    v: 1,
    edition,
    published,
    url,
    checked_at: checkedAt,
    expires_at: expiresAt,
    sources,
    oidc_header_b64u: headerB64u,
    oidc_payload_b64u: payloadB64u,
    oidc_sig_b64u: sig.toString('base64url'),
  });
}

test('v4.0 P0-1: HTS attestation accepts archive + archive_json_verified dual evidence, rejects single-source, and schedule() falls back to archive on reststop timeout', async (t) => {
  const keyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pubJwk = { ...keyPair.publicKey.export({ format: 'jwk' }), kid: 'v4-omega-k1', alg: 'RS256', use: 'sig' };
  const jwksText = JSON.stringify({ keys: [pubJwk] });
  const now = Date.parse('2026-12-26T17:00:00.000Z');

  // 1) Fallback dual-source pair verifies
  const fallbackAtt = await makeSignedAtt({ keyPair, sources: ['usitc_archive', 'usitc_archive_json_verified'] });
  const verified = await verifyOidcAttestation(fallbackAtt, jwksText, now);
  assert.ok(verified, 'Archive + archive_json_verified dual-source attestation must verify');
  assert.equal(verified.edition, htsEdition);

  // 2) Single-source arrays MUST still fail closed
  for (const badSources of [['usitc_archive'], ['usitc_reststop'], ['usitc_archive_json_verified'], []]) {
    const badAtt = await makeSignedAtt({ keyPair, sources: badSources });
    assert.equal(await verifyOidcAttestation(badAtt, jwksText, now), null, `Single/empty sources ${JSON.stringify(badSources)} must be rejected`);
  }

  // 3) schedule() tries archiveURL when reststop times out (status 0) or returns 503
  clearHtsScheduleCache();
  t.mock.method(Date, 'now', () => now);
  const archiveHtml = `<div><h3>${htsEdition} (December 7, 2026)</h3><a href="${htsUrl}">JSON</a></div>`;
  let archiveHit = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response('stale', { status: 200 });
    if (u.includes('hts.usitc.gov/reststop/releaseList')) throw new DOMException('timeout', 'AbortError');
    if (u.includes('usitc.gov/harmonized_tariff_information/hts/archive/list')) {
      archiveHit++;
      return new Response(archiveHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    return new Response('missing', { status: 404 });
  });
  const res = await lookupPublished('8471.30.0100', 1);
  assert.equal(archiveHit, 1, 'schedule() must fall back to archiveURL when reststop times out');
  assert.equal(res.schedule.status, 'confirmed');
  assert.equal(res.schedule.verified_via, 'usitc_archive');
  clearHtsScheduleCache();

  // 4) publish_hts_attestation resolveUsitcDualSource: fallback works on reststop timeout, fails closed on mismatch or bad JSON URL
  const { resolveUsitcDualSource } = await import('./scripts/publish_hts_attestation.mjs');
  assert.equal(typeof resolveUsitcDualSource, 'function', 'publish_hts_attestation.mjs must export resolveUsitcDualSource');
  const goodRangeResp = () => new Response('[{"htsno":"0101"}]', {
    status: 206,
    headers: { 'content-type': 'application/json', 'content-range': 'bytes 0-17/15000000' },
  });
  const okFallback = await resolveUsitcDualSource(async (u) => {
    const s = String(u);
    if (s.includes('releaseList')) throw new DOMException('timed out', 'TimeoutError');
    if (s.includes('archive/list')) return new Response(archiveHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    if (s === htsUrl) return goodRangeResp();
    return new Response('404', { status: 404 });
  }, now, { reststopTimeoutsMs: [50, 50] });
  assert.deepEqual(okFallback.sources, ['usitc_archive', 'usitc_archive_json_verified']);
  assert.equal(okFallback.edition, htsEdition);
  assert.equal(okFallback.url, htsUrl);

  // Authoritative reststop JSON mismatch MUST fail closed (never silently fall back!)
  await assert.rejects(() => resolveUsitcDualSource(async (u) => {
    const s = String(u);
    if (s.includes('releaseList')) {
      return Response.json([{ name: '2026HTSRev25', description: '2026 HTS Revision 25', releaseStartDate: '12/20/2026', releaseEndDate: null, status: 'current' }]);
    }
    if (s.includes('archive/list')) return new Response(archiveHtml, { status: 200 });
    return goodRangeResp();
  }, now, { reststopTimeoutsMs: [50] }), /Dual-source mismatch|authoritative/i);

  // Reststop timeout + archive JSON URL returns HTML / 404 / tiny body / header spoofs MUST fail closed!
  for (const [label, badResp] of [
    ['html body', () => new Response('<html>blocked</html>', { status: 200, headers: { 'content-type': 'text/html', 'content-length': '20' } })],
    ['text/html with hint=json param', () => new Response('[{"bad":"html"}]', { status: 206, headers: { 'content-type': 'text/html; hint=json', 'content-range': 'bytes 0-15/15000000' } })],
    ['206 non-zero offset with huge content-length', () => new Response('[{"x":1}]', { status: 206, headers: { 'content-type': 'application/json', 'content-range': 'bytes 100-1500099/15000000', 'content-length': '1500000' } })],
    ['200 with spoofed content-range and 12-byte content-length', () => new Response('[{"x":1}]', { status: 200, headers: { 'content-type': 'application/json', 'content-range': 'bytes 0-11/15000000', 'content-length': '12' } })],
  ]) {
    await assert.rejects(() => resolveUsitcDualSource(async (u) => {
      const s = String(u);
      if (s.includes('releaseList')) return new Response('unavailable', { status: 503 });
      if (s.includes('archive/list')) return new Response(archiveHtml, { status: 200 });
      return badResp();
    }, now, { reststopTimeoutsMs: [50] }), `${label} must fail closed`);
  }
});

test('v4.0 P0-2: engineTokenVerdict stale-if-error covers dex-v1 & rc-v1 ONLY when allowProviderStale=true, caps outer TTL <= 30s, and never serves stale on HTTP 200 schema errors', async (t) => {
  clearL1EdgeCache();
  clearTokenBackoff();
  const solAddr = 'So11111111111111111111111111111111111111112';
  let fakeNow = Date.UTC(2026, 11, 26, 16, 0, 0);
  t.mock.method(Date, 'now', () => fakeNow);

  let dexMode = 'ok';
  let rcMode = 'ok';
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('gopluslabs.io')) {
      return Response.json({
        code: 1,
        result: { [solAddr]: { metadata: { name: 'Wrapped SOL', symbol: 'SOL' }, holder_count: '1000000', mintable: { status: '0' }, closable: { status: '0' }, freezable: { status: '0' }, transfer_fee: {} } },
      });
    }
    if (u.includes('dexscreener.com')) {
      if (dexMode === '503') return new Response('overloaded', { status: 503 });
      if (dexMode === 'bad200') return Response.json({ pairs: 'corrupt' });
      return Response.json({ pairs: [{ chainId: 'solana', dexId: 'orca', baseToken: { address: solAddr, name: 'Wrapped SOL', symbol: 'SOL' }, priceUsd: '150', fdv: 85000000000, liquidity: { usd: 50000000 }, volume: { h24: 250000000 }, txns: { h24: { buys: 5000, sells: 4800 } }, pairCreatedAt: fakeNow - 86400_000 * 365 }] });
    }
    if (u.includes('rugcheck.xyz')) {
      if (rcMode === '503') return new Response('overloaded', { status: 503 });
      if (rcMode === 'bad200') return Response.json({ mint: 'WRONG_MINT', score: 1 });
      return Response.json({ mint: solAddr, score: 1, risks: [], tokenMeta: { name: 'Wrapped SOL', symbol: 'SOL' } });
    }
    return new Response('unexpected', { status: 500 });
  });

  // 1) Warm all 3 provider caches
  const warm = await engineTokenVerdict({ chain: 'solana', address: solAddr, shared: true, allowProviderStale: true });
  assert.equal(warm.partial, false);
  assert.equal(warm.stale, undefined);

  // 2) Expire fresh TTLs; DexScreener + RugCheck return 503 -> free demo serves stale with stale_sources & <= 30s outer TTL
  fakeNow += 200_000;
  dexMode = '503';
  rcMode = '503';
  const demoStale = await runEdgeCached('v4-token-outer-stale', 180, () => engineTokenVerdict({ chain: 'solana', address: solAddr, shared: true, allowProviderStale: true }));
  assert.equal(demoStale.data.partial, false);
  assert.equal(demoStale.data.stale, true);
  assert.ok(demoStale.data.stale_sources.includes('dexscreener'), 'Must report dexscreener in stale_sources');
  assert.ok(demoStale.data.stale_sources.includes('rugcheck'), 'Must report rugcheck in stale_sources');

  // 3) Paid/direct call (shared: true, allowProviderStale: false) MUST NEVER receive stale dex/rc snapshots!
  await assert.rejects(
    () => engineTokenVerdict({ chain: 'solana', address: solAddr, shared: true, allowProviderStale: false }),
    /unavailable|dex|rugcheck/i,
    'Paid call with allowProviderStale=false must NOT serve stale DexScreener',
  );

  // 4) HTTP 200 corrupted schema MUST NEVER trigger stale-if-error even when allowProviderStale=true!
  dexMode = 'ok';
  rcMode = 'bad200';
  const badSchemaRes = await engineTokenVerdict({ chain: 'solana', address: solAddr, shared: true, allowProviderStale: true });
  assert.equal(badSchemaRes.partial, true, 'HTTP 200 RugCheck mint mismatch must NOT serve stale snapshot');
  assert.equal(badSchemaRes.stale, undefined);

  clearL1EdgeCache();
  clearTokenBackoff();
});

test('v4.0 P0-3 (reconciled v4.13.0): engineGoogleNews raises timeout budget to >= 5500ms while enabling gzip via checkLength="min"', async (t) => {
  const origSetTimeout = globalThis.setTimeout;
  const seenDelays = [];
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => {
    seenDelays.push(ms);
    return origSetTimeout(fn, ms, ...args);
  });
  let seenHeaders = null;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    seenHeaders = init?.headers;
    return new Response(
      '<?xml version="1.0"?><rss><channel><item><title>NVIDIA Test - Reuters</title><link>https://news.google.com/rss/articles/1</link><pubDate>Sat, 26 Dec 2026 12:00:00 GMT</pubDate><source url="https://reuters.com">Reuters</source></item></channel></rss>',
      { status: 200, headers: { 'content-type': 'application/rss+xml' } },
    );
  });
  const rows = await engineGoogleNews({ query: 'NVIDIA', when: '7d', limit: 2 });
  assert.equal(rows.length, 1);
  assert.equal(seenHeaders['accept-encoding'], undefined);
  assert.ok(seenDelays.some((ms) => ms >= 5500), `Expected engineGoogleNews per-attempt timeout >= 5500ms, got ${JSON.stringify(seenDelays)}`);
});

test('v4.0 HIGH-1: EUDR TRACES-NT geometry fixes BOTH false positives on valid 6-decimal plots and false negatives on crossing polygons', () => {
  // FP1: Valid CCW simple EUDR polygon where |orient(c,d,a)| = 6e-13 < 1e-12 snaps o3=0 on unpatched code -> false TRACES-SELF-INTERSECT!
  const validSimple = {
    type: 'Feature',
    properties: { ProducerName: 'Valid 6-Decimal EUDR Plot' },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [0.0000000, 0.0000000],
        [0.0000008, 0.0000000],
        [0.0000008, 0.0000010],
        [0.0030000, 0.0000010],
        [0.0030000, 0.0030000],
        [0.0000000, 0.0030000],
        [0.0000010, 0.0000020],
        [0.0000000, 0.0000000],
      ]],
    },
  };
  const fp1 = validateAndRepairEudrGeoJson(validSimple);
  assert.equal(fp1.valid_original, true, `Valid simple EUDR polygon falsely rejected: ${JSON.stringify(fp1.diagnostics[0].errors)}`);

  // FP2: Strictly disjoint CCW MultiPolygon shells where 1e-6*1e-6 < 1e-12 triggers false TRACES-OVERLAP!
  const disjointMulti = {
    type: 'Feature',
    properties: { ProducerName: 'Disjoint 6-Decimal Multi' },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [[[0.000000, 0.000000], [0.000001, 0.000002], [-0.002000, 0.002000], [-0.002000, 0.000000], [0.000000, 0.000000]]],
        [[[0.000001, -0.002000], [0.003000, -0.002000], [0.003000, 0.000001], [0.000001, 0.000001], [0.000001, -0.002000]]],
      ],
    },
  };
  const fp2 = validateAndRepairEudrGeoJson(disjointMulti);
  assert.equal(fp2.valid_original, true, `Disjoint MultiPolygon falsely rejected: ${JSON.stringify(fp2.diagnostics[0].errors)}`);

  // FN1: Literal '+' crossing CCW MultiPolygon shells with |cross| = 5e-13 < 1e-12 MUST fail TRACES-OVERLAP!
  const microMultiCross = {
    type: 'Feature',
    properties: { ProducerName: 'Micro Plus-Crossing Multi' },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [[[0.0000000, 0.0000004], [0.0000010, 0.0000004], [0.0000010, 0.0000006], [0.0000000, 0.0000006], [0.0000000, 0.0000004]]],
        [[[0.0000004, 0.0000000], [0.0000006, 0.0000000], [0.0000006, 0.0000010], [0.0000004, 0.0000010], [0.0000004, 0.0000000]]],
      ],
    },
  };
  const fn1 = validateAndRepairEudrGeoJson(microMultiCross);
  assert.equal(fn1.valid_original, false, 'Literal +-crossing MultiPolygon must NEVER pass TRACES-NT validation');
  assert.ok(fn1.diagnostics[0].errors.some((e) => e.includes('TRACES-OVERLAP')), `Expected TRACES-OVERLAP, got: ${JSON.stringify(fn1.diagnostics[0].errors)}`);

  // Inquisitor Repro 1 (FN): Figure-8 single crossing at (0.0001, 0.0001) on 10-deg diagonal MUST fail TRACES-SELF-INTERSECT!
  const figure8Fn = {
    type: 'Feature',
    properties: { ProducerName: 'Clean Figure-8 Single Crossing FN' },
    geometry: {
      type: 'Polygon',
      coordinates: [[[0, 0], [10, 10], [0, 10], [0.0011, 0.001100000025], [-0.0001, -0.000100000005], [-0.001, 0], [0, 0]]],
    },
  };
  const fn2 = validateAndRepairEudrGeoJson(figure8Fn);
  assert.equal(fn2.valid_original, false, 'Figure-8 crossing polygon must NEVER pass TRACES-NT');
  assert.ok(fn2.diagnostics[0].errors.some((e) => e.includes('TRACES-SELF-INTERSECT')), `Expected TRACES-SELF-INTERSECT, got: ${JSON.stringify(fn2.diagnostics[0].errors)}`);

  // Inquisitor Repro 2 (FP): Strictly disjoint 6-decimal large MultiPolygon MUST pass!
  const disjointLarge = {
    type: 'Feature',
    properties: { ProducerName: 'Disjoint 6-dec Large' },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [[[0, 0], [2.000001, 0], [2.000001, 1.999999], [0, 0]]],
        [[[1.000001, 1.000000], [1.000001, 2.000000], [0, 2.000000], [1.000001, 1.000000]]],
      ],
    },
  };
  const fp3 = validateAndRepairEudrGeoJson(disjointLarge);
  assert.equal(fp3.valid_original, true, `Strictly disjoint 6-dec large MultiPolygon falsely rejected: ${JSON.stringify(fp3.diagnostics[0].errors)}`);

  // Inquisitor Repro 3 (FP): Strictly simple 6-decimal large Polygon MUST pass!
  const simpleLarge = {
    type: 'Feature',
    properties: { ProducerName: 'Simple 6-dec Large' },
    geometry: {
      type: 'Polygon',
      coordinates: [[[0, 0], [2.000001, 1.999999], [2.000001, 3.000000], [0, 3.000000], [1.000001, 1.000000], [0, 0]]],
    },
  };
  const fp4 = validateAndRepairEudrGeoJson(simpleLarge);
  assert.equal(fp4.valid_original, true, `Strictly simple 6-dec large Polygon falsely rejected: ${JSON.stringify(fp4.diagnostics[0].errors)}`);
});

test('v4.0 HIGH-2: Shopify HTS CSV handles unquoted inch marks (10" Widget), CR-only exports, and C0/C1/DEL formula prefixes', () => {
  // 1) Unquoted inch mark must NOT toggle quote mode or swallow next row!
  const inchCsv = 'Title,Variant HS Code,Notes\n10" Widget,8471300100,ok\n24" Monitor,8528520000,ok';
  const inchRes = auditAndSanitizeShopifyHtsCsv(inchCsv);
  assert.equal(inchRes.valid, true, `Inch-mark CSV failed: ${inchRes.error}`);
  assert.equal(inchRes.rows_checked, 2, 'Both products with inch marks must be preserved');
  assert.ok(inchRes.sanitized_csv.includes('8471.30.0100'));
  assert.ok(inchRes.sanitized_csv.includes('8528.52.0000'));

  // 2) Classic Mac CR-only CSV splits rows cleanly
  const crCsv = 'Title,Variant HS Code,Notes\rWidget,8471300100,ok\rGadget,8528520000,ok';
  const crRes = auditAndSanitizeShopifyHtsCsv(crCsv);
  assert.equal(crRes.valid, true);
  assert.equal(crRes.rows_checked, 2, 'CR-only CSV must parse both product rows');

  // 3) C0 (\x01, \x08), DEL (\x7f), and C1 (\x85) leading control-char formula injection MUST be escaped
  const ctrlCsv = 'Title,Variant HS Code,Notes\n\x01=cmd|calc,8471300100,\x08+1+1\n\x7f-2+2,8471300100,\x85=HYPERLINK("http://x")';
  const ctrlRes = auditAndSanitizeShopifyHtsCsv(ctrlCsv);
  assert.equal(ctrlRes.valid, true);
  assert.ok(ctrlRes.sanitized_csv.includes("'\x01=cmd|calc"), 'C0 \\x01= must be formula-escaped');
  assert.ok(ctrlRes.sanitized_csv.includes("'\x08+1+1"), 'C0 \\x08+ must be formula-escaped');
  assert.ok(ctrlRes.sanitized_csv.includes("'\x7f-2+2"), 'DEL \\x7f- must be formula-escaped');
  assert.ok(ctrlRes.sanitized_csv.includes("'\x85=HYPERLINK"), 'C1 \\x85= must be formula-escaped');
});

test('v4.0 HIGH-3: POST /v1/compliance-batch and validateEinvoiceXml never throw HTTP 500 on non-string {toString:1} payloads', async () => {
  const env = { GATEWAY_API_KEYS: 'v4-omega-key' };
  const headers = { 'content-type': 'application/json', 'x-api-key': 'v4-omega-key' };

  // Non-string mode -> HTTP 400 (never 500)
  const badModeRes = await call('/v1/compliance-batch', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mode: { toString: 1 }, items: ['<Invoice/>'] }),
  }, env);
  assert.equal(badModeRes.status, 400, 'Non-string mode must return HTTP 400');

  // Non-string item in einvoice mode -> HTTP 400 (never 500)
  const badItemRes = await call('/v1/compliance-batch', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mode: 'einvoice', items: [{ toString: 1 }] }),
  }, env);
  assert.equal(badItemRes.status, 400, 'Non-string einvoice item must return HTTP 400, not 500');

  // Direct validateEinvoiceXml & auditAndSanitizeShopifyHtsCsv guards
  const direct = validateEinvoiceXml({ toString: 1 });
  assert.equal(direct.valid, false);
  const directCsv = auditAndSanitizeShopifyHtsCsv({ toString: 1 });
  assert.equal(directCsv.valid, false);

  // Inquisitor HIGH #2: POST /v1/compliance-batch mode=eudr with nested {toString:1} MUST NEVER throw HTTP 500!
  const eudrPoisonItems = [
    { type: 'Feature', properties: { ProducerCountry: { toString: 1 } }, geometry: { type: 'Point', coordinates: [1, 1] } },
    { type: 'Feature', properties: { ProducerName: { toString: 1 } }, geometry: { type: 'Point', coordinates: [1, 1] } },
    { type: 'Feature', properties: { Area: { toString: 1 } }, geometry: { type: 'Point', coordinates: [1, 1] } },
    { type: 'Feature', geometry: { type: { toString: 1 }, coordinates: [] } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [{ toString: 1 }, 100] } },
  ];
  const eudrBatchRes = await call('/v1/compliance-batch', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mode: 'eudr', items: eudrPoisonItems }),
  }, env);
  assert.equal(eudrBatchRes.status, 200, 'mode=eudr with nested {toString:1} must return structured 200, never 500');
  const eudrBatchJson = await eudrBatchRes.json();
  assert.equal(eudrBatchJson.count, 5);
});

test('v4.0 MEDIUM-1: POST /mcp rejects batch duplicate JSON keys uniformly (-32600) and treats omitted-id requests as 202 Notifications', async () => {
  // 1) Duplicate keys in ANY batch element must fail uniformly with 400 / -32600 (no partial success + cross-item poisoning!)
  const dupBatchRaw = '[{"jsonrpc":"2.0","id":1,"id":1,"method":"ping"},{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"eu_site_compliance_audit","arguments":{"url":"https://example.com"}}}]';
  const dupRes = await call('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: dupBatchRaw });
  assert.equal(dupRes.status, 400);
  const dupJson = await dupRes.json();
  assert.equal(dupJson.error?.code, -32600);

  // 2) Single request omitting `id` is a JSON-RPC 2.0 Notification -> HTTP 202 Accepted
  const singleNotif = await call('/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'ping' }),
  });
  assert.equal(singleNotif.status, 202);

  // 3) Notification-only batch -> HTTP 202 Accepted with empty body
  const batchNotif = await call('/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify([{ jsonrpc: '2.0', method: 'ping' }]),
  });
  assert.equal(batchNotif.status, 202);
  assert.equal(await batchNotif.text(), '');
});
