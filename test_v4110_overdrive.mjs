import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import worker from './src/index.js';
import { clearHtsIndexCache, clearHtsScheduleCache, lookupPublished, verifyOidcAttestation } from './src/hts.js';
import { readInternalAssetJson } from './src/asset_loader.js';
import { isValidGapTools } from './src/tool_catalog.js';
import { clearL1EdgeCache, runEdgeCached } from './src/edge_cache.js';
import { clearTokenBackoff, engineTokenVerdict } from './src/engines_agent_desk.js';
import { auditEuSiteCompliance } from './src/engines_compliance.js';
import { screenEudrDeforestationRisk } from './src/wave3_gap_tools.js';
import {
  buildAccepts,
  DEFAULT_PAY_TO_BASE,
  handleX402Request,
  toBase64Utf8,
  X402_ENDPOINTS,
} from './src/x402.js';
import {
  buildMppChallengeHeader,
  clearMppReplayCache,
  encodeMppAttributionMemo,
  keccak256Hex,
  TEMPO_CHAIN_ID,
  TEMPO_USDC_ASSET,
  toBase64UrlBytes,
  toBase64UrlUtf8,
  TRANSFER_TOPIC0,
  TRANSFER_WITH_MEMO_TOPIC0,
  verifySignedTempoTransaction,
} from './src/mpp.js';
import {
  assertSafePublicHttpUrl,
  clearPolarAuthCache,
  DEFAULT_POLAR_CHECKOUT_URL,
  ISOLATE_CACHE_MAX_BYTES,
  readBoundedText,
  resolveProEntitlement,
  sha256Hex,
} from './src/utils.js';

const ORIGIN = 'https://api.eurocompliancestudio.com';
const SITE = 'https://eurocompliancestudio.com';
const SECRET = 'test-mpp-secret-key-local-only';
const SPEC_WEB = X402_ENDPOINTS.find((s) => s.id === 'x402WebExtract');
const SPEC_EQ = X402_ENDPOINTS.find((s) => s.id === 'x402EquityDd');
const VALID_WEB_RESULT = structuredClone(SPEC_WEB.outputExample);

const callApi = (path, init = {}, env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET }) =>
  worker.fetch(new Request(ORIGIN + path, init), env, { waitUntil() {} });
const callSite = (path, init = {}, env = { GATEWAY_AUTH_MODE: 'open' }) =>
  worker.fetch(new Request(SITE + path, init), env, { waitUntil() {} });

function parseWwwAuth(header) {
  assert.ok(header && header.startsWith('Payment '), 'Expected Payment scheme');
  const params = {};
  for (const [, k, v] of header.slice(8).matchAll(/([a-zA-Z]+)="((?:\\.|[^"\\])*)"/g)) {
    params[k] = v.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return params;
}
function pad32Address(addr) {
  return '0x' + '0'.repeat(24) + addr.replace(/^0x/i, '').toLowerCase();
}
function pad32Uint(n) {
  return '0x' + BigInt(n).toString(16).padStart(64, '0');
}
function encodeRlpLength(len, offset) {
  if (len < 56) return Uint8Array.of(offset + len);
  const hex = len.toString(16);
  const b = Uint8Array.from(Buffer.from(hex.length & 1 ? '0' + hex : hex, 'hex'));
  return Uint8Array.from([offset + 55 + b.length, ...b]);
}
function rlpEncode(item) {
  if (Array.isArray(item)) {
    const parts = item.map(rlpEncode);
    const total = parts.reduce((s, p) => s + p.length, 0);
    const hdr = encodeRlpLength(total, 0xc0);
    const out = new Uint8Array(hdr.length + total);
    out.set(hdr, 0);
    let pos = hdr.length;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    return out;
  }
  const bytes = item instanceof Uint8Array ? item : new Uint8Array(0);
  if (bytes.length === 1 && bytes[0] < 0x80) return bytes;
  const hdr = encodeRlpLength(bytes.length, 0x80);
  const out = new Uint8Array(hdr.length + bytes.length);
  out.set(hdr, 0); out.set(bytes, hdr.length);
  return out;
}
function rlpUint(n) {
  const v = BigInt(n);
  if (v === 0n) return new Uint8Array(0);
  const hex = v.toString(16);
  return Uint8Array.from(Buffer.from(hex.length & 1 ? '0' + hex : hex, 'hex'));
}
function buildEip1559Tx({
  currency = TEMPO_USDC_ASSET,
  recipient = DEFAULT_PAY_TO_BASE,
  amount = SPEC_WEB.amountAtomic,
  chainId = TEMPO_CHAIN_ID,
  selector = 'a9059cbb',
  memoHex = '',
  nonce = 1n,
  rHex = '11'.repeat(32),
  sHex = '22'.repeat(32),
} = {}) {
  const calldataHex = selector +
    recipient.replace(/^0x/i, '').toLowerCase().padStart(64, '0') +
    BigInt(amount).toString(16).padStart(64, '0') +
    (memoHex ? memoHex.replace(/^0x/i, '').toLowerCase() : '');
  const fields = [
    rlpUint(chainId), rlpUint(nonce), rlpUint(1n), rlpUint(1n), rlpUint(100_000n),
    Uint8Array.from(Buffer.from(currency.replace(/^0x/i, ''), 'hex')),
    rlpUint(0n),
    Uint8Array.from(Buffer.from(calldataHex, 'hex')),
    [],
    rlpUint(0n),
    Uint8Array.from(Buffer.from(rHex, 'hex')),
    Uint8Array.from(Buffer.from(sHex, 'hex')),
  ];
  const rlp = rlpEncode(fields);
  const raw = new Uint8Array(1 + rlp.length);
  raw[0] = 0x02;
  raw.set(rlp, 1);
  return { rawHex: '0x' + Buffer.from(raw).toString('hex'), txHash: keccak256Hex(raw) };
}
function buildTempoAaTx({
  currency = TEMPO_USDC_ASSET,
  recipient = DEFAULT_PAY_TO_BASE,
  amount = SPEC_WEB.amountAtomic,
  chainId = TEMPO_CHAIN_ID,
  memoHex = '0x' + 'aa'.repeat(32),
  nonce = 1n,
} = {}) {
  const calldataHex = '95777d59' +
    recipient.replace(/^0x/i, '').toLowerCase().padStart(64, '0') +
    BigInt(amount).toString(16).padStart(64, '0') +
    memoHex.replace(/^0x/i, '').toLowerCase();
  const call = [
    Uint8Array.from(Buffer.from(currency.replace(/^0x/i, ''), 'hex')),
    rlpUint(0n),
    Uint8Array.from(Buffer.from(calldataHex, 'hex')),
  ];
  const sig = new Uint8Array(65);
  sig.set(Buffer.from('11'.repeat(32), 'hex'), 0);
  sig.set(Buffer.from('22'.repeat(32), 'hex'), 32);
  sig[64] = 0;
  const fields = [
    rlpUint(chainId), rlpUint(1n), rlpUint(1n), rlpUint(100_000n),
    [call], [], rlpUint(0n), rlpUint(nonce), new Uint8Array(0), new Uint8Array(0),
    new Uint8Array(0), [], sig,
  ];
  const rlp = rlpEncode(fields);
  const raw = new Uint8Array(1 + rlp.length);
  raw[0] = 0x76;
  raw.set(rlp, 1);
  return { rawHex: '0x' + Buffer.from(raw).toString('hex'), txHash: keccak256Hex(raw) };
}

async function sha256HexNode(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function makeSignedHtsAttestation({
  keyPair,
  kid = 'gh-oidc-test-1',
  edition = '2026 HTS Revision 24',
  published = '2026-12-07',
  url = 'https://www.usitc.gov/sites/default/files/tata/hts/hts_2026_revision_24_json.json',
  checkedAt = '2026-12-24T22:00:00.000Z',
  expiresAt = '2026-12-26T10:00:00.000Z',
  sources = ['usitc_reststop', 'usitc_archive'],
  repository = 'ijgc1020/ultrathink-api-gateway',
  repositoryOwnerId = '154393382',
  ref = 'refs/heads/main',
  jobWorkflowRef = 'ijgc1020/ultrathink-api-gateway/.github/workflows/upstream-canaries.yml@refs/heads/main',
  audOverride = null,
  iatMs = null,
} = {}) {
  const canonical = `hts-attestation-v1\n${edition}\n${published}\n${url}\n${checkedAt}\n${expiresAt}`;
  const digest = await sha256HexNode(canonical);
  const headerB64u = toBase64UrlUtf8(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const iat = Math.floor((iatMs ?? Date.parse(checkedAt)) / 1000);
  const payloadB64u = toBase64UrlUtf8(JSON.stringify({
    iss: 'https://token.actions.githubusercontent.com',
    sub: `repo:${repository}:ref:${ref}`,
    aud: audOverride || `hts-attestation-v1:${digest}`,
    repository,
    repository_owner_id: repositoryOwnerId,
    ref,
    job_workflow_ref: jobWorkflowRef,
    iat,
    exp: iat + 300,
  }));
  const signingInput = new TextEncoder().encode(`${headerB64u}.${payloadB64u}`);
  const sigBuf = await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, keyPair.privateKey, signingInput);
  const sigB64u = toBase64UrlBytes(new Uint8Array(sigBuf));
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
    oidc_sig_b64u: sigB64u,
  });
}

// ============================================================================
// 1. POST + HEAD on all 6 /v1/x402/* routes
// ============================================================================
test('v4.11.0 W1: POST & bare HEAD work across all 6 /v1/x402/* routes with strict JSON body validation & Allow: GET, HEAD, POST', async () => {
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET, GATEWAY_API_KEYS: 'pro-post-key' };

  // Bare HEAD /v1/x402/equity-dd (no params) -> 402 dual headers, empty body
  const headEq = await callApi('/v1/x402/equity-dd', { method: 'HEAD' }, env);
  assert.equal(headEq.status, 402);
  assert.equal(await headEq.text(), '');
  assert.ok(headEq.headers.get('payment-required'), 'Bare HEAD must include PAYMENT-REQUIRED');
  assert.ok(headEq.headers.get('www-authenticate')?.startsWith('Payment '), 'Bare HEAD must include MPP WWW-Authenticate');

  // All 6 routes accept bare POST {} or empty body -> 402 dual quote (never 405!)
  for (const ep of X402_ENDPOINTS) {
    const rEmpty = await callApi(ep.path, { method: 'POST' }, env);
    assert.equal(rEmpty.status, 402, `POST ${ep.path} empty body expected 402, got ${rEmpty.status}`);
    assert.ok(rEmpty.headers.get('payment-required'));
    assert.ok(rEmpty.headers.get('www-authenticate')?.startsWith('Payment '));

    const rObj = await callApi(ep.path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }, env);
    assert.equal(rObj.status, 402, `POST ${ep.path} {} expected 402, got ${rObj.status}`);

    const rPut = await callApi(ep.path, { method: 'PUT' }, env);
    assert.equal(rPut.status, 405);
    assert.equal(rPut.headers.get('allow'), 'GET, HEAD, POST');
  }

  // POST with valid JSON body merges cleanly & executes engine for Pro caller
  let receivedArgs = null;
  const okPost = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': 'pro-post-key' },
      body: JSON.stringify({ url: 'https://example.com', max_chars: 2500 }),
    }),
    env, ORIGIN, SPEC_WEB,
    async (args) => { receivedArgs = args; return VALID_WEB_RESULT; },
  );
  assert.equal(okPost.status, 200);
  assert.equal(receivedArgs.url, 'https://example.com');
  assert.equal(receivedArgs.max_chars, 2500);

  // Fail-closed JSON validation negative controls
  const badJson = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' }),
    env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
  );
  assert.equal(badJson.status, 400);

  const nonObj = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '[1,2]' }),
    env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
  );
  assert.equal(nonObj.status, 400);

  const dupKeys = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: '{"url":"https://a.example","url":"https://b.example"}',
    }),
    env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
  );
  assert.equal(dupKeys.status, 400);

  const dupQueryBody = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://a.example`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://b.example' }),
    }),
    env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
  );
  assert.equal(dupQueryBody.status, 400);

  const dupAliasQueryBody = await handleX402Request(
    new Request(`${ORIGIN}/v1/x402/prediction-edge?q=bitcoin`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'eth' }),
    }),
    env, ORIGIN, X402_ENDPOINTS.find((s) => s.id === 'x402PredictionEdge'), async () => ({}),
  );
  assert.equal(dupAliasQueryBody.status, 400);

  const tooBig = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/' + 'a'.repeat(17_000) }),
    }),
    env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
  );
  assert.equal(tooBig.status, 413);
});

// ============================================================================
// 2. /v1/podcast-leads fyyd.de fallback on iTunes 429/503 ONLY
// ============================================================================
test('v4.11.0 W1: /v1/podcast-leads falls back to fyyd.de on iTunes 429/503 only, preserves strict 403/206 failure', async (t) => {
  clearL1EdgeCache();
  let fyydCalls = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('itunes.apple.com')) return new Response('rate limited', { status: 429 });
    if (u.includes('api.fyyd.de/0.2/search/podcast')) {
      fyydCalls++;
      return Response.json({
        status: 1,
        data: [{ title: 'Edge Builders', author: 'Ada', xmlURL: 'https://feeds.edgebuilders.org/edge.xml' }],
      });
    }
    if (u.includes('feeds.edgebuilders.org/edge.xml')) {
      const r = new Response('<rss version="2.0"><channel><title>Edge Builders</title><itunes:owner><itunes:email>host@edgebuilders.org</itunes:email></itunes:owner></channel></rss>', {
        status: 200,
        headers: { 'content-type': 'application/rss+xml' },
      });
      Object.defineProperty(r, 'url', { value: u });
      return r;
    }
    return new Response('missing', { status: 404 });
  });

  const ok = await callApi('/v1/podcast-leads?keywords=edge-fyyd-429&limit=2');
  assert.equal(ok.status, 200);
  assert.equal(fyydCalls, 1);
  const body = await ok.json();
  assert.equal(body.data.length, 1);
  assert.equal(body.data[0].podcast_name, 'Edge Builders');
  assert.equal(body.data[0].host_email, 'host@edgebuilders.org');

  // Negative control 1: iTunes 403 MUST NOT fall back to fyyd.de (preserves strict failure)
  clearL1EdgeCache();
  fyydCalls = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('itunes.apple.com')) return new Response('forbidden', { status: 403 });
    if (u.includes('api.fyyd.de')) { fyydCalls++; return Response.json({ status: 1, data: [{ title: 'Should Not Use' }] }); }
    return new Response('missing', { status: 404 });
  });
  const strict403 = await callApi('/v1/podcast-leads?keywords=edge-strict-403&limit=2');
  assert.equal(strict403.status, 503);
  assert.equal(fyydCalls, 0, 'iTunes 403 must never trigger fyyd.de fallback');

  // Negative control 2: iTunes 429 + fyyd.de 404 -> 503 PODCASTS_UNAVAILABLE
  clearL1EdgeCache();
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('itunes.apple.com')) return new Response('rate limited', { status: 429 });
    if (u.includes('api.fyyd.de')) return new Response('not found', { status: 404 });
    return new Response('missing', { status: 404 });
  });
  const bothDown = await callApi('/v1/podcast-leads?keywords=edge-both-down&limit=2');
  assert.equal(bothDown.status, 503);
  assert.equal((await bothDown.json()).code, 'PODCASTS_UNAVAILABLE');
  clearL1EdgeCache();
});

// ============================================================================
// 3. /v1/google-news stale-if-error on warm snapshot ONLY (cold stays 503)
// ============================================================================
test('v4.11.0 W1: /v1/google-news serves STALE-IF-ERROR after warm cache expiry while cold outage stays 503', async (t) => {
  clearL1EdgeCache();
  let now = Date.UTC(2026, 11, 24, 12, 0, 0);
  t.mock.method(Date, 'now', () => now);
  let mode = 'down';
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('news.google.com/rss/search')) {
      if (mode === 'down') return new Response('unavailable', { status: 503 });
      return new Response(
        '<?xml version="1.0"?><rss><channel><item><title>AI Edge News</title><link>https://news.google.com/articles/1</link><source>Reuters</source><pubDate>Thu, 24 Dec 2026 11:00:00 GMT</pubDate></item></channel></rss>',
        { status: 200, headers: { 'content-type': 'application/rss+xml' } },
      );
    }
    return new Response('missing', { status: 404 });
  });

  // Cold outage MUST return 503 GOOGLE_NEWS_UNAVAILABLE with zero cache writes
  const cold = await callApi('/v1/google-news?q=NVIDIA&when=7d&limit=5');
  assert.equal(cold.status, 503);
  assert.equal((await cold.json()).code, 'GOOGLE_NEWS_UNAVAILABLE');

  // Warm valid snapshot on allowlisted shared public query (NVIDIA)
  mode = 'ok';
  const warm = await callApi('/v1/google-news?q=NVIDIA&when=7d&limit=5');
  assert.equal(warm.status, 200);
  assert.equal((await warm.json()).data[0].title, 'AI Edge News');

  // Advance past fresh TTL (180s -> +10 minutes) and fail upstream -> STALE-IF-ERROR 200!
  now += 10 * 60_000;
  mode = 'down';
  const stale = await callApi('/v1/google-news?q=NVIDIA&when=7d&limit=5');
  assert.equal(stale.status, 200);
  assert.equal(stale.headers.get('x-ultrathink-cache'), 'STALE-IF-ERROR');
  assert.match(stale.headers.get('warning') || '', /110/);
  const staleJson = await stale.json();
  assert.equal(staleJson.stale, true);
  assert.equal(staleJson.data[0].title, 'AI Edge News');
  clearL1EdgeCache();
});

// ============================================================================
// 4. GoPlus 86400s stale-if-error (demo ONLY) + 10s backoff
// ============================================================================
test('v4.11.0 W1: GoPlus 86400s stale-if-error covers free demo across 12h outage (never paid) and 10s backoff expires cleanly', async (t) => {
  clearL1EdgeCache();
  clearTokenBackoff();
  const solMint = 'So11111111111111111111111111111111111111112';
  let now = Date.UTC(2026, 11, 24, 0, 0, 0);
  t.mock.method(Date, 'now', () => now);
  let gpMode = 'ok';
  let gpHits = 0;

  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('api.gopluslabs.io')) {
      gpHits++;
      if (gpMode === '4029') return Response.json({ code: 4029, message: 'Too many requests' }, { status: 200 });
      return Response.json({ code: 1, result: { [solMint]: { mintable: { status: '0' }, closable: { status: 0 }, freezable: { status: '0' }, transfer_fee: {} } } });
    }
    if (u.includes('api.dexscreener.com')) {
      return Response.json({
        pairs: [{
          chainId: 'solana', dexId: 'raydium', pairAddress: 'p1',
          baseToken: { address: solMint, symbol: 'SOL', name: 'Wrapped SOL' },
          quoteToken: { address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC' },
          priceUsd: '150.00', fdv: 1e9, liquidity: { usd: 5e7 }, volume: { h24: 1e7 },
          txns: { h24: { buys: 500, sells: 450 } }, pairCreatedAt: now - 86_400_000 * 30,
        }],
      });
    }
    if (u.includes('api.rugcheck.xyz')) return Response.json({ mint: solMint, score: 1, risks: [] });
    return new Response('missing', { status: 404 });
  });

  // Warm snapshot at t = 0
  const warm = await engineTokenVerdict({ chain: 'solana', address: solMint, shared: true, allowProviderStale: true });
  assert.equal(warm.source_status.goplus.status, 'ok');
  assert.equal(gpHits, 1);

  // Advance +12 hours (> old 3600s cap, < new 86400s cap) and trigger GoPlus 4029
  now += 12 * 3600_000;
  gpMode = '4029';
  const demoStale = await engineTokenVerdict({ chain: 'solana', address: solMint, shared: true, allowProviderStale: true });
  assert.equal(demoStale.source_status.goplus.status, 'ok', 'Free demo must absorb 12h-old GoPlus snapshot on 4029');
  assert.equal(demoStale.partial, false);
  assert.equal(gpHits, 2);

  // Paid x402 (allowProviderStale: false) MUST NEVER use stale GoPlus snapshot
  const paidFresh = await engineTokenVerdict({ chain: 'solana', address: solMint, shared: false, allowProviderStale: false });
  assert.equal(paidFresh.source_status.goplus.status, 'unavailable');
  assert.equal(paidFresh.partial, true);

  // Backoff window is 10s (not 20s): advancing 10.5s allows a fresh GoPlus retry
  now += 10_500;
  gpMode = 'ok';
  const recovered = await engineTokenVerdict({ chain: 'solana', address: solMint, shared: true, allowProviderStale: true });
  assert.equal(recovered.source_status.goplus.status, 'ok');
  assert.ok(gpHits >= 3, 'GoPlus backoff must expire after 10s');
  clearL1EdgeCache();
  clearTokenBackoff();
});

// ============================================================================
// 5. USITC HTS Secretless GitHub Actions OIDC RS256 Dual-Source Attestation
// ============================================================================
test('v4.11.0 W1: USITC HTS OIDC RS256 attestation confirms valid dual-source, flips superseded, and rejects tampered/expired/wrong-repo/reststop-authoritative', async (t) => {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pubJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const jwksText = JSON.stringify({ keys: [{ ...pubJwk, kid: 'gh-oidc-test-1', alg: 'RS256', use: 'sig', kty: 'RSA' }] });
  const now = Date.UTC(2026, 11, 24, 23, 0, 0);
  t.mock.method(Date, 'now', () => now);

  // Direct unit tests on verifyOidcAttestation
  const validAtt = await makeSignedHtsAttestation({ keyPair });
  const okV = await verifyOidcAttestation(validAtt, jwksText, now);
  assert.ok(okV, 'Valid dual-source RS256 attestation must verify');
  assert.equal(okV.edition, '2026 HTS Revision 24');

  // Negative 1: tampered edition breaks SHA-256 aud binding
  const tamperedObj = JSON.parse(validAtt);
  tamperedObj.edition = '2026 HTS Revision 25';
  assert.equal(await verifyOidcAttestation(JSON.stringify(tamperedObj), jwksText, now), null);

  // Negative 2: expired attestation
  const expiredAtt = await makeSignedHtsAttestation({
    keyPair, checkedAt: '2026-12-22T00:00:00.000Z', expiresAt: '2026-12-23T12:00:00.000Z',
  });
  assert.equal(await verifyOidcAttestation(expiredAtt, jwksText, now), null);

  // Negative 3: TTL > 48h rejected
  const overTtlAtt = await makeSignedHtsAttestation({
    keyPair, checkedAt: '2026-12-24T22:00:00.000Z', expiresAt: '2026-12-27T12:00:00.000Z',
  });
  assert.equal(await verifyOidcAttestation(overTtlAtt, jwksText, now), null);

  // Negative 4: wrong repository rejected
  const wrongRepoAtt = await makeSignedHtsAttestation({ keyPair, repository: 'attacker/ultrathink-api-gateway' });
  assert.equal(await verifyOidcAttestation(wrongRepoAtt, jwksText, now), null);

  // Negative 5: missing usitc_archive in sources rejected
  const singleSrcAtt = await makeSignedHtsAttestation({ keyPair, sources: ['usitc_reststop'] });
  assert.equal(await verifyOidcAttestation(singleSrcAtt, jwksText, now), null);

  // End-to-end Step 4 in schedule(): Data.gov stale + USITC reststop 403 + archive 403 -> OIDC confirms!
  clearHtsScheduleCache();
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response('stale', { status: 200 });
    if (u.includes('hts.usitc.gov/reststop/releaseList')) return new Response('blocked', { status: 403 });
    if (u.includes('usitc.gov/harmonized_tariff_information')) return new Response('blocked', { status: 403 });
    if (u.includes('raw.githubusercontent.com/ijgc1020/ultrathink-api-gateway/hts-attestation/hts_attestation.json')) {
      return new Response(validAtt, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.includes('token.actions.githubusercontent.com/.well-known/jwks')) {
      return new Response(jwksText, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('missing', { status: 404 });
  });
  const confirmedRows = await lookupPublished('8471.30.0100', 1);
  assert.equal(confirmedRows.schedule.status, 'confirmed');
  assert.equal(confirmedRows.schedule.verified_via, 'usitc_oidc_attestation');

  const dutyOk = await (await callApi('/v1/import-duty-calc?hts=8471300100&value_usd=100', {}, { GATEWAY_AUTH_MODE: 'open', US_TARIFF_SOURCE: 'published' })).json();
  assert.equal(dutyOk.data[0].estimate_available, true);

  // Newer edition in signed OIDC attestation flips schedule to superseded & blocks estimate!
  clearHtsScheduleCache();
  const newerAtt = await makeSignedHtsAttestation({
    keyPair,
    edition: '2027 HTS Basic Edition',
    published: '2027-01-02',
    url: 'https://www.usitc.gov/sites/default/files/tata/hts/hts_2027_basic_edition_json.json',
  });
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response('stale', { status: 200 });
    if (u.includes('hts.usitc.gov') || u.includes('usitc.gov')) return new Response('blocked', { status: 403 });
    if (u.includes('hts_attestation.json')) return new Response(newerAtt, { status: 200 });
    if (u.includes('.well-known/jwks')) return new Response(jwksText, { status: 200 });
    return new Response('missing', { status: 404 });
  });
  const supersededRows = await lookupPublished('8471.30.0100', 1);
  assert.equal(supersededRows.schedule.status, 'superseded');
  assert.equal(supersededRows.schedule.latest_edition, '2027 HTS Basic Edition');

  // Chesterton's Fence: authoritative reststop HTTP 200 JSON rejection MUST NEVER fall through to OIDC attestation!
  clearHtsScheduleCache();
  let oidcFetched = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response('stale', { status: 200 });
    if (u.includes('hts.usitc.gov/reststop/releaseList')) {
      return new Response(JSON.stringify([{ name: 'unknown', description: 'empty', status: 'current' }]), { status: 200 });
    }
    if (u.includes('hts_attestation.json')) { oidcFetched++; return new Response(validAtt, { status: 200 }); }
    if (u.includes('.well-known/jwks')) return new Response(jwksText, { status: 200 });
    return new Response('missing', { status: 404 });
  });
  const unv = await lookupPublished('8471.30.0100', 1);
  assert.equal(unv.schedule.status, 'unconfirmed');
  assert.equal(oidcFetched, 0, 'Authoritative reststop JSON failure must never fall through to OIDC attestation');
  clearHtsScheduleCache();
});

// ============================================================================
// 6. MPP RLP Verification + already known 502 + Pull expectedTxHash + Concurrent L1 Reservation
// ============================================================================
test('v4.11.0 W2: MPP enforces RLP decoding, rejects forged/wrong-chain/high-s/short-amount, maps already-known to 502, checks expectedTxHash & locks concurrent replay', async () => {
  clearMppReplayCache();
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET };
  const hdr = await buildMppChallengeHeader(SPEC_WEB, ORIGIN, env, DEFAULT_PAY_TO_BASE);
  const ch = parseWwwAuth(hdr);
  const makeCred = (sigHex) => toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch.id, realm: ch.realm, method: ch.method, intent: ch.intent, request: ch.request, expires: ch.expires, opaque: ch.opaque },
    payload: { type: 'transaction', signature: sigHex },
  }));

  // 1) Old substring bypass (raw bytes containing currency + selector + recipient) MUST fail closed!
  const forgedRaw = '0x76' + TEMPO_USDC_ASSET.slice(2).toLowerCase() + 'a9059cbb000000000000000000000000' + DEFAULT_PAY_TO_BASE.slice(2).toLowerCase() + '11'.repeat(80);
  let engineHits = 0;
  const rForged = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { authorization: `Payment ${makeCred(forgedRaw)}` } }),
    env, ORIGIN, SPEC_WEB, async () => { engineHits++; return VALID_WEB_RESULT; },
  );
  assert.equal(rForged.status, 402);
  assert.equal(engineHits, 0);

  // 2) Wrong chainId (1 instead of 4217), non-canonical high-s, wrong selector, short amount
  const wrongChain = buildEip1559Tx({ chainId: 1 });
  assert.equal(verifySignedTempoTransaction(wrongChain.rawHex, { currency: TEMPO_USDC_ASSET, recipient: DEFAULT_PAY_TO_BASE, minAmount: SPEC_WEB.amountAtomic }).reason, 'invalid_transaction_chain_id');

  const highS = buildEip1559Tx({ sHex: 'fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364140' });
  assert.equal(verifySignedTempoTransaction(highS.rawHex, { currency: TEMPO_USDC_ASSET, recipient: DEFAULT_PAY_TO_BASE, minAmount: SPEC_WEB.amountAtomic }).reason, 'invalid_transaction_signature');

  const shortAmt = buildEip1559Tx({ amount: '1' });
  assert.equal(verifySignedTempoTransaction(shortAmt.rawHex, { currency: TEMPO_USDC_ASSET, recipient: DEFAULT_PAY_TO_BASE, minAmount: SPEC_WEB.amountAtomic }).reason, 'invalid_transaction_target');

  const wrongSel = buildEip1559Tx({ selector: 'deadbeef' });
  assert.equal(verifySignedTempoTransaction(wrongSel.rawHex, { currency: TEMPO_USDC_ASSET, recipient: DEFAULT_PAY_TO_BASE, minAmount: SPEC_WEB.amountAtomic }).reason, 'invalid_transaction_target');

  // 3) RPC "already known" MUST return 502 SETTLEMENT_UNKNOWN (never 402 double-spend risk!)
  const { rawHex: txKnown } = buildEip1559Tx({ nonce: 10n });
  const rKnown = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { authorization: `Payment ${makeCred(txKnown)}` } }),
    env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
    { fetchImpl: async () => Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'already known' } }) },
  );
  assert.equal(rKnown.status, 502);
  assert.equal((await rKnown.json()).code, 'SETTLEMENT_UNKNOWN');

  // 4) Pull mode expectedTxHash mismatch MUST reject with 402 receipt_hash_mismatch
  clearMppReplayCache();
  const hdr2 = await buildMppChallengeHeader(SPEC_WEB, ORIGIN, env, DEFAULT_PAY_TO_BASE);
  const ch2 = parseWwwAuth(hdr2);
  const { rawHex: txMismatch } = buildEip1559Tx({ nonce: 11n });
  const mismatchCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch2.id, realm: ch2.realm, method: ch2.method, intent: ch2.intent, request: ch2.request, expires: ch2.expires, opaque: ch2.opaque },
    payload: { type: 'transaction', signature: txMismatch },
  }));
  const rMismatch = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { authorization: `Payment ${mismatchCred}` } }),
    env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
    {
      fetchImpl: async () => Response.json({
        jsonrpc: '2.0', id: 1,
        result: {
          status: '0x1',
          transactionHash: '0x' + 'ff'.repeat(32), // Wrong hash!
          logs: [{
            address: TEMPO_USDC_ASSET,
            topics: [TRANSFER_TOPIC0, pad32Address('0x1111111111111111111111111111111111111111'), pad32Address(DEFAULT_PAY_TO_BASE)],
            data: pad32Uint(SPEC_WEB.amountAtomic),
          }],
        },
      }),
    },
  );
  assert.equal(rMismatch.status, 402);
  assert.equal((await rMismatch.json()).invalidReason, 'receipt_hash_mismatch');

  // 5) Tempo AA (0x76) valid transferWithMemo tx settles 200 AND concurrent duplicate in-flight request is blocked by L1 reservation!
  clearMppReplayCache();
  const hdr3 = await buildMppChallengeHeader(SPEC_WEB, ORIGIN, env, DEFAULT_PAY_TO_BASE);
  const ch3 = parseWwwAuth(hdr3);
  const memo = encodeMppAttributionMemo('api.eurocompliancestudio.com', ch3.id);
  const { rawHex: aaTx, txHash: aaHash } = buildTempoAaTx({ memoHex: memo, nonce: 12n });
  const aaCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch3.id, realm: ch3.realm, method: ch3.method, intent: ch3.intent, request: ch3.request, expires: ch3.expires, opaque: ch3.opaque },
    payload: { type: 'transaction', signature: aaTx },
  }));
  let releaseEngine;
  const engineStarted = new Promise((res) => { releaseEngine = res; });
  let slowRuns = 0;
  let sawIdentityHdr = false;
  const mockTempoOk = async (_u, init) => {
    if (init?.headers?.['accept-encoding'] === 'identity') sawIdentityHdr = true;
    return Response.json({
      jsonrpc: '2.0', id: 1,
      result: {
        status: '0x1', transactionHash: aaHash,
        logs: [{
          address: TEMPO_USDC_ASSET,
          topics: [TRANSFER_WITH_MEMO_TOPIC0, pad32Address('0x1111111111111111111111111111111111111111'), pad32Address(DEFAULT_PAY_TO_BASE), memo],
          data: pad32Uint(SPEC_WEB.amountAtomic),
        }],
      },
    });
  };
  let unblockEngine;
  const gate = new Promise((res) => { unblockEngine = res; });
  const p1 = handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { authorization: `Payment ${aaCred}` } }),
    env, ORIGIN, SPEC_WEB,
    async () => { slowRuns++; releaseEngine(); await gate; return VALID_WEB_RESULT; },
    { fetchImpl: mockTempoOk },
  );
  await engineStarted;
  const r2 = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { authorization: `Payment ${aaCred}` } }),
    env, ORIGIN, SPEC_WEB,
    async () => { slowRuns++; return VALID_WEB_RESULT; },
    { fetchImpl: mockTempoOk },
  );
  assert.equal(r2.status, 402, 'Concurrent in-flight duplicate credential must be blocked immediately');
  assert.equal((await r2.json()).invalidReason, 'credential_replayed');
  unblockEngine();
  const r1 = await p1;
  assert.equal(r1.status, 200);
  assert.equal(slowRuns, 1, 'Engine must run only once across concurrent duplicate MPP calls');
  assert.equal(sawIdentityHdr, true, 'Tempo RPC must send accept-encoding: identity');
});

// ============================================================================
// 7. L2 x-ut-cache-key hash-collision isolation & gzip Content-Length tolerance
// ============================================================================
test('v4.11.0 W2: L2 edge cache rejects x-ut-cache-key hash collisions & readBoundedText tolerates workerd gzip Content-Length', async () => {
  clearL1EdgeCache();
  const origCaches = globalThis.caches;
  try {
    const store = new Map();
    const pending = [];
    const rawKey = 'collision-sample-entry';
    const ctx = { waitUntil(p) { if (p) pending.push(p); } };
    globalThis.caches = {
      default: {
        async match(req) {
          const url = typeof req === 'string' ? req : req.url;
          const hit = store.get(url);
          return hit ? hit.clone() : undefined;
        },
        async put(req, res) {
          const url = typeof req === 'string' ? req : req.url;
          store.set(url, res.clone());
        },
      },
    };

    // 1) Cold MISS populates real L2 Map entry with x-ut-cache-key header
    const missRes = await runEdgeCached(rawKey, 60, async () => ({ secret: 'cached-l2-data', seq: 1 }), ctx);
    await Promise.all(pending.splice(0));
    assert.equal(missRes.cacheStatus, 'MISS');
    assert.equal(store.size, 1, 'L2 cache.put must store the response');
    const [storedUrl, storedRes] = [...store.entries()][0];
    assert.equal(storedRes.headers.get('x-ut-cache-key'), await sha256Hex(rawKey));

    // 2) Positive control: clearing L1 and querying again MUST hit real L2_HIT
    clearL1EdgeCache();
    const hitRes = await runEdgeCached(rawKey, 60, async () => ({ secret: 'should-not-run', seq: 2 }), ctx);
    assert.equal(hitRes.cacheStatus, 'L2_HIT', 'Matching x-ut-cache-key must hit L2 cache');
    assert.equal(hitRes.data.secret, 'cached-l2-data');
    assert.equal(hitRes.data.seq, 1);

    // 3) Negative control: mutate ONLY x-ut-cache-key on the stored Response (preserving cache-control & x-ut-expires)
    const bodyText = await storedRes.clone().text();
    const tamperedHeaders = new Headers(storedRes.headers);
    tamperedHeaders.set('x-ut-cache-key', '0000000000000000000000000000000000000000000000000000000000000000');
    assert.ok(tamperedHeaders.get('cache-control')?.includes('public'));
    assert.ok(Number(tamperedHeaders.get('x-ut-expires')) > Date.now());
    store.set(storedUrl, new Response(bodyText, { status: 200, headers: tamperedHeaders }));

    clearL1EdgeCache();
    const collRes = await runEdgeCached(rawKey, 60, async () => ({ fresh: true, seq: 3 }), ctx);
    await Promise.all(pending.splice(0));
    assert.equal(collRes.cacheStatus, 'MISS', 'Mutated x-ut-cache-key with valid cache-control & x-ut-expires must be treated as MISS');
    assert.equal(collRes.data.fresh, true);
    assert.equal(collRes.data.seq, 3);
    assert.equal(ISOLATE_CACHE_MAX_BYTES, 12 * 1024 * 1024);
  } finally {
    globalThis.caches = origCaches;
    clearL1EdgeCache();
  }

  // Gzip Content-Length tolerance vs strict uncompressed mismatch
  const gzRes = new Response('{"hello":"world-expanded-payload"}', {
    status: 200,
    headers: { 'content-encoding': 'gzip', 'content-length': '12' },
  });
  const gzText = await readBoundedText(gzRes, 1024, true);
  assert.equal(gzText, '{"hello":"world-expanded-payload"}', 'Compressed response with smaller wire Content-Length must not be dropped');

  const plainMismatch = new Response('{"hello":"world-expanded-payload"}', {
    status: 200,
    headers: { 'content-length': '12' },
  });
  const plainText = await readBoundedText(plainMismatch, 1024, true);
  assert.equal(plainText, null, 'Uncompressed response with mismatched Content-Length must still fail closed');
});

// ============================================================================
// 8. x402 Facilitator Failover on 429/403/408 (/verify ONLY, NEVER /settle)
// ============================================================================
test('v4.11.0 W2: x402 facilitator fails over on 429/403/408 during /verify (with accept-encoding: identity) and NEVER during /settle', async () => {
  const env = {
    GATEWAY_AUTH_MODE: 'open',
    X402_FACILITATOR_URL: 'https://fac1.example',
  };
  const accept = buildAccepts(SPEC_WEB, env)[0];
  const payHdr = toBase64Utf8(JSON.stringify({
    x402Version: 2,
    accepted: accept,
    payload: {
      signature: '0x' + 'aa'.repeat(65),
      authorization: {
        from: '0x' + '11'.repeat(20),
        to: accept.payTo,
        value: accept.amount,
        validAfter: '0',
        validBefore: String(Math.floor(Date.now() / 1000) + 300),
        nonce: '0x' + '22'.repeat(32),
      },
    },
  }));

  for (const status of [429, 403, 408]) {
    const calls = [];
    const res = await handleX402Request(
      new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { 'payment-signature': payHdr } }),
      env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
      {
        fetchImpl: async (url, init) => {
          const u = String(url);
          assert.equal(init?.headers?.['accept-encoding'], 'identity', 'Facilitator call must send accept-encoding: identity');
          calls.push(u);
          if (u.startsWith('https://fac1.example/verify')) return new Response('err', { status });
          if (!u.startsWith('https://fac1.example') && u.endsWith('/verify')) return Response.json({ isValid: true, payer: '0xpayer' });
          if (!u.startsWith('https://fac1.example') && u.endsWith('/settle')) return Response.json({ success: true, transaction: '0xtx', network: accept.network });
          return new Response('unexpected', { status: 500 });
        },
      },
    );
    assert.equal(res.status, 200, `Expected failover recovery on /verify ${status}`);
    assert.equal(calls.length, 3);
    assert.ok(!calls[2].startsWith('https://fac1.example') && calls[2].endsWith('/settle'));
  }

  // /settle 429 MUST NEVER fail over to secondary facilitator (prevents double-charge!)
  const settleCalls = [];
  const resSettle = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { 'payment-signature': payHdr } }),
    env, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
    {
      fetchImpl: async (url) => {
        const u = String(url);
        settleCalls.push(u);
        if (u.endsWith('/verify')) return Response.json({ isValid: true, payer: '0xpayer' });
        if (u.endsWith('/settle')) return new Response('rate limited', { status: 429 });
        return new Response('unexpected', { status: 500 });
      },
    },
  );
  assert.equal(resSettle.status, 502);
  assert.ok(settleCalls.every((u) => u.startsWith('https://fac1.example')), '/settle must stay strictly single-facilitator');
});

// ============================================================================
// 9. 4-Socket Concurrency Cap & EUDR Fail-Closed
// ============================================================================
test('v4.11.0 W2: auditEuSiteCompliance & screenEudrDeforestationRisk enforce 4-socket cap and EUDR fails closed on upstream outage', async (t) => {
  let active = 0;
  let maxActive = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    active++;
    if (active > maxActive) maxActive = active;
    await new Promise((r) => setTimeout(r, 15));
    active--;
    return new Response('<html><head><title>T</title></head><body>Hi</body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
  });
  await auditEuSiteCompliance('https://concurrency-test.example');
  assert.ok(maxActive <= 4, `auditEuSiteCompliance exceeded 4 concurrent sockets: ${maxActive}`);

  // EUDR fail-closed when geocoder + STAC both fail
  t.mock.method(globalThis, 'fetch', async () => new Response('down', { status: 503 }));
  const eudrDown = await screenEudrDeforestationRisk(JSON.stringify({
    type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [-47.5, -2.5] },
  }));
  assert.equal(eudrDown.partial, true);
  assert.ok(eudrDown.unavailable.includes('reverse_geocode'));
  assert.ok(eudrDown.unavailable.includes('sentinel2_2020'));
  assert.ok(eudrDown.unavailable.includes('sentinel2_recent'));
  assert.equal(eudrDown.sovereign_location.country_name, null, 'Country must be null (never fallback string) when geocoder fails');
  assert.equal(eudrDown.eu_commission_2025_1093_tier, null, 'Risk tier must be null (never STANDARD_RISK_FULL_DD) when geocoder fails');

  // P2-2: Ocean/unmapped coordinates with self-declared ProducerCountry="DE" MUST withhold risk tier (null, never LOW_RISK_SIMPLIFIED_DD)
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('photon.komoot.io')) return Response.json({ type: 'FeatureCollection', features: [] });
    if (u.includes('open-meteo.com')) return Response.json({ elevation: [0] });
    if (u.includes('earth-search.aws.element84.com')) return Response.json({ type: 'FeatureCollection', features: [] });
    return new Response('unavailable', { status: 503 });
  });
  const eudrOcean = await screenEudrDeforestationRisk(JSON.stringify({
    type: 'Feature', properties: { ProducerCountry: 'DE' }, geometry: { type: 'Point', coordinates: [0, 0] },
  }));
  assert.equal(eudrOcean.sovereign_location.country_code, null);
  assert.equal(eudrOcean.sovereign_location.declared_country, 'DE');
  assert.equal(eudrOcean.eu_commission_2025_1093_tier, null, 'Ocean/unmapped plot must withhold eu_commission_2025_1093_tier despite declared DE');
  assert.ok(eudrOcean.risk_flags.some((f) => f.includes('OCEAN-OR-UNMAPPED')));
});

// ============================================================================
// 10. SSRF Denylist Parity & GATEWAY_AUTH_MODE=enforced before /v1/demo/*
// ============================================================================
test('v4.11.0 W2: SSRF denylist parity (.arpa/.lan/metadata.google.internal/lvh.me/vcap.me) & enforced auth gates /v1/demo/*', async () => {
  for (const bad of [
    'http://1.1.1.1.in-addr.arpa/',
    'http://home.arpa/',
    'http://printer.lan/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://app.lvh.me/',
    'http://app.vcap.me/',
  ]) {
    assert.throws(() => assertSafePublicHttpUrl(bad), /Blocked|internal|Private|forbidden/i, `SSRF must block ${bad}`);
  }
  const actionYml = readFileSync(new URL('./action.yml', import.meta.url), 'utf8');
  for (const hostToken of ['arpa', 'lan', 'metadata\\.google\\.internal', 'lvh\\.me', 'vcap\\.me']) {
    assert.ok(actionYml.includes(hostToken), `action.yml SSRF regex missing ${hostToken}`);
  }

  const enforcedEnv = { GATEWAY_AUTH_MODE: 'enforced', GATEWAY_API_KEYS: 'valid-enforced-key' };
  const blockedDemo = await callApi('/v1/demo/equity-dd?ticker=NVDA', {}, enforcedEnv);
  assert.equal(blockedDemo.status, 401, 'GATEWAY_AUTH_MODE=enforced must block unauthenticated /v1/demo/*');
  const blockedHead = await callApi('/v1/demo/equity-dd?ticker=NVDA', { method: 'HEAD' }, enforcedEnv);
  assert.equal(blockedHead.status, 401);
  assert.equal(await blockedHead.text(), '');
});

// ============================================================================
// 11. Polar Self-Serve License Validation + /v1/auth-check?strict=1 + Checkout Wiring
// ============================================================================
test('v4.11.0 W4: Polar license validation handles granted/revoked/transient-503/strict-401, ignores Payment header & wires checkout URL', async (t) => {
  clearPolarAuthCache();
  const env = { GATEWAY_AUTH_MODE: 'open', POLAR_ORG_ID: 'org_test_123' };
  let polarCalls = 0;
  let lastKeySent = '';
  let mode = 'granted';

  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (String(url).includes('api.polar.sh/v1/customer-portal/license-keys/validate')) {
      polarCalls++;
      const body = JSON.parse(init.body);
      lastKeySent = body.key;
      assert.equal(body.organization_id, 'org_test_123');
      if (mode === 'granted') {
        return Response.json({ status: 'granted', organization_id: 'org_test_123', expires_at: new Date(Date.now() + 3600_000).toISOString() });
      }
      if (mode === 'notfound') return new Response('not found', { status: 404 });
      return new Response('upstream error', { status: 503 });
    }
    return new Response('unexpected', { status: 404 });
  });

  // 1) Valid Polar key via X-Polar-License-Key -> 200 valid:true and cached on 2nd call
  const ok1 = await callApi('/v1/auth-check?strict=1', { headers: { 'x-polar-license-key': 'dummy-polar-valid' } }, env);
  assert.equal(ok1.status, 200);
  const ok1j = await ok1.json();
  assert.equal(ok1j.valid, true);
  assert.equal(ok1j.source, 'polar');
  assert.equal(ok1j.pricing_url, DEFAULT_POLAR_CHECKOUT_URL);
  assert.equal(lastKeySent, 'dummy-polar-valid');

  const ok2 = await callApi('/v1/auth-check', { headers: { authorization: 'Bearer dummy-polar-valid' } }, env);
  assert.equal(ok2.status, 200);
  assert.equal(polarCalls, 1, 'Valid Polar license must be cached in L1 without re-calling Polar');

  // 2) Deterministic invalid (404): /v1/auth-check -> 200 valid:false, ?strict=1 -> 401 valid:false, cached
  mode = 'notfound';
  const bad1 = await callApi('/v1/auth-check', { headers: { 'x-api-key': 'dummy-polar-invalid' } }, env);
  assert.equal(bad1.status, 200);
  assert.equal((await bad1.json()).valid, false);
  const badStrict = await callApi('/v1/auth-check?strict=1', { headers: { 'x-api-key': 'dummy-polar-invalid' } }, env);
  assert.equal(badStrict.status, 401);
  assert.equal((await badStrict.json()).valid, false);
  assert.equal(polarCalls, 2, 'Deterministic invalid Polar key must be negatively cached');

  // 3) Transient 503 -> uncached 503 on /v1/auth-check and on /v1/demo/*
  mode = '503';
  const t1 = await callApi('/v1/auth-check?strict=1', { headers: { 'x-polar-license-key': 'dummy-polar-offline' } }, env);
  assert.equal(t1.status, 503);
  assert.equal((await t1.json()).error, 'Verification unavailable');
  const t2 = await callApi('/v1/auth-check', { headers: { 'x-polar-license-key': 'dummy-polar-offline' } }, env);
  assert.equal(t2.status, 503);
  assert.equal(polarCalls, 4, 'Transient Polar 503 must NEVER be cached');

  // 4) Authorization: Payment ... MUST NEVER be sent to Polar
  const payEnt = await resolveProEntitlement(new Request(ORIGIN + '/v1/x402/web-extract', { headers: { authorization: 'Payment eyJ0ZXN0IjoxfQ' } }), env);
  assert.equal(payEnt.entitled, false);
  assert.equal(polarCalls, 4, 'Authorization: Payment header must never trigger Polar validation');

  // 5) Checkout URL & Polar Merchant of Record presence on key pages
  for (const path of ['/privacy', '/terms', '/contact']) {
    const html = await (await callSite(path)).text();
    assert.ok(/Polar\.sh/i.test(html), `${path} must mention Polar.sh Merchant of Record`);
  }
  for (const path of ['/', '/mcp-tools-directory', '/integrations', '/skill.md']) {
    const body = await (await callSite(path)).text();
    assert.ok(body.includes(DEFAULT_POLAR_CHECKOUT_URL), `${path} missing Polar Direct Pro checkout URL`);
  }
  const x402Cat = await (await callApi('/.well-known/x402')).json();
  assert.equal(x402Cat.links.pro_checkout, DEFAULT_POLAR_CHECKOUT_URL);
  clearPolarAuthCache();
});

// ============================================================================
// 12. Glama TDQS Grade-A (41/41 outputSchema, openWorldHint, schema upgrades) + 4 New Discovery Endpoints + /_internal 404
// ============================================================================
test('v4.11.0 W5/W6: 41/41 MCP outputSchema, openWorldHint, Grade-A schemas, 4 new discovery endpoints & /_internal 404', async () => {
  const rpc = await (await callApi('/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  })).json();
  const tools = rpc.result.tools;
  assert.equal(tools.length, 41);
  for (const tool of tools) {
    assert.equal(tool.outputSchema?.type, 'object', `${tool.name} missing outputSchema`);
    assert.deepEqual(tool.outputSchema.required, ['count', 'latency_ms', 'data'], `${tool.name} outputSchema required mismatch`);
  }

  const byName = new Map(tools.map((t) => [t.name, t]));
  assert.deepEqual(byName.get('generate_woocommerce_ucp_pack').inputSchema.required, ['url']);
  assert.ok(Array.isArray(byName.get('repair_eudr_geojson').inputSchema.oneOf));
  assert.deepEqual(byName.get('shopify_catalog_apps').inputSchema.required, ['stores']);
  assert.deepEqual(byName.get('prediction_market_edge').inputSchema.not, { required: ['slug', 'market_id'] });
  assert.equal(byName.get('company_compliance_dd').inputSchema.properties.country.default, undefined);
  assert.deepEqual(byName.get('company_compliance_dd').inputSchema.dependentRequired, { vat_country: ['vat_number'] });
  assert.deepEqual(byName.get('safe_web_extract').inputSchema.required, ['url']);
  assert.equal(byName.get('safe_web_extract').inputSchema.properties.url.format, 'uri');
  assert.ok(Array.isArray(byName.get('safe_web_extract').inputSchema.properties.url.examples));

  // readSelectors unwrap check on calculate_import_duty (rejects unknown param)
  const badDuty = await callApi('/v1/import-duty-calc?value_usd=100&bogus=1');
  assert.equal(badDuty.status, 400);

  // /.well-known/mcp.json carries boolean openWorldHint on all 41 tools
  const wkMcp = await (await callApi('/.well-known/mcp.json')).json();
  assert.equal(wkMcp.tools.length, 41);
  assert.ok(wkMcp.tools.every((t) => typeof t.annotations?.openWorldHint === 'boolean'), 'Every tool in /.well-known/mcp.json must have boolean openWorldHint');

  // Directory HTML <= 42,000 B with full WCAG 2.2 AA Cmd+K & vertical scope chips
  const dirHtml = await (await callSite('/mcp-tools-directory')).text();
  assert.ok(Buffer.byteLength(dirHtml, 'utf8') <= 42_000, `Directory HTML exceeded 42KB: ${Buffer.byteLength(dirHtml, 'utf8')}`);
  assert.ok(dirHtml.includes('aria-activedescendant') && dirHtml.includes('8 shortcuts'), 'Directory must have full WCAG 2.2 AA Cmd+K');
  assert.ok(dirHtml.includes('data-mv="d"') && dirHtml.includes('AbortController'), 'Directory must have vertical chips & AbortController playground');

  // 4 new agent discovery endpoints (GET & HEAD 200) + OAuth PR stays 200
  for (const ep of ['/.well-known/agents.json', '/ai.txt', '/.well-known/tdmrep.json', '/.well-known/ai-plugin.json', '/.well-known/oauth-protected-resource']) {
    const g = await callApi(ep);
    assert.equal(g.status, 200, `GET ${ep} expected 200`);
    const h = await callApi(ep, { method: 'HEAD' });
    assert.equal(h.status, 200, `HEAD ${ep} expected 200`);
    assert.equal(await h.text(), '');
  }
  const agentsJson = await (await callApi('/.well-known/agents.json')).json();
  assert.ok(agentsJson.sources.find((s) => s.id === 'mcp')?.path?.endsWith('/mcp'));
  const aiPlugin = await (await callApi('/.well-known/ai-plugin.json')).json();
  assert.equal(aiPlugin.schema_version, 'v1');
  assert.ok(aiPlugin.api?.url?.endsWith('/openapi.json'));

  // Direct /_internal/* paths MUST NOT be exposed (404 across ALL 11 assets, both hosts, GET/HEAD/POST + HTML Accept)
  const allInternalAssets = [
    '/_internal/hts.json', '/_internal/mcp_meta.json', '/_internal/openapi.json', '/_internal/actors.json',
    '/_internal/gap_tools.json', '/_internal/pseo.json', '/_internal/ucp.json', '/_internal/legal.json',
    '/_internal/integrations.json', '/_internal/woo_plugin.php', '/_internal/ui_bundle.json', '/_internal/x402.json',
  ];
  for (const priv of allInternalAssets) {
    assert.equal((await callApi(priv)).status, 404, `API GET ${priv} must stay 404`);
    assert.equal((await callSite(priv, { headers: { accept: 'text/html' } })).status, 404, `SITE HTML ${priv} must stay 404`);
    assert.equal((await callApi(priv, { method: 'HEAD' })).status, 404, `API HEAD ${priv} must stay 404`);
    assert.equal((await callApi(priv, { method: 'POST' })).status, 404, `API POST ${priv} must stay 404`);
  }

  // /pricing and /api cleanly 301 redirect (closing live browser 404s)
  const pricingRes = await callSite('/pricing');
  assert.equal(pricingRes.status, 301);
  assert.equal(pricingRes.headers.get('location'), '/#access');
  const apiRes = await callSite('/api');
  assert.equal(apiRes.status, 301);
  assert.equal(apiRes.headers.get('location'), '/mcp-tools-directory');

  // Corrupt/missing internal asset fails closed with statusCode 503 (never 500 SyntaxError or poisoned cache)
  const corruptAssets = { async fetch() { return new Response('{not-json', { status: 200 }); } };
  const wrongShapeAssets = { async fetch() { return new Response('{}', { status: 200 }); } };
  await assert.rejects(
    () => readInternalAssetJson('actors.json', corruptAssets, (d) => Array.isArray(d?.actors)),
    (err) => err.statusCode === 503,
  );
  await assert.rejects(
    () => readInternalAssetJson('actors.json', wrongShapeAssets, (d) => Array.isArray(d?.actors)),
    (err) => err.statusCode === 503,
  );
  // Positive control: real assets/_internal/gap_tools.json loaded via mocked Cloudflare env.ASSETS passes isValidGapTools
  const realGapBytes = readFileSync(new URL('./assets/_internal/gap_tools.json', import.meta.url), 'utf8');
  const realGapAssets = { async fetch(req) {
    assert.equal(new URL(req.url).pathname, '/_internal/gap_tools.json');
    return new Response(realGapBytes, { status: 200, headers: { 'content-type': 'application/json' } });
  } };
  const loadedGap = await readInternalAssetJson('gap_tools.json', realGapAssets, isValidGapTools);
  assert.ok(Array.isArray(loadedGap) && loadedGap.length >= 17, 'Real gap_tools.json must pass isValidGapTools via env.ASSETS');

  // Missing/corrupt HTS asset returns HTTP 503 ASSET_UNAVAILABLE (not 500) and leaves cache clean
  clearHtsIndexCache();
  try {
    const hts503 = await callApi('/v1/tariff-hts-lookup?keyword=laptop&limit=1', {}, {
      GATEWAY_AUTH_MODE: 'open',
      ASSETS: { async fetch() { return new Response('corrupt', { status: 503 }); } },
    });
    assert.equal(hts503.status, 503);
    assert.equal((await hts503.json()).code, 'USITC_UNAVAILABLE');
  } finally {
    clearHtsIndexCache();
  }

  // OIDC HTS attestation fails closed across 2027-01-01 year rollover and on header.crit / alg:none / control chars in url
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pubJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const jwksText = JSON.stringify({ keys: [{ ...pubJwk, kid: 'k-roll', alg: 'RS256', use: 'sig' }] });
  const signAtt = async ({ checkedAt, expiresAt, url = 'https://www.usitc.gov/sites/default/files/tata/hts/hts_2026_revision_24_json.json', hdrExtra = {}, payExtra = {} }) => {
    const edition = '2026 HTS Revision 24';
    const published = '2026-12-07';
    const canonical = `hts-attestation-v1\n${edition}\n${published}\n${url}\n${checkedAt}\n${expiresAt}`;
    const digest = await sha256Hex(canonical);
    const iat = Math.floor(Date.parse(checkedAt) / 1000);
    const hB64 = toBase64UrlUtf8(JSON.stringify({ alg: 'RS256', kid: 'k-roll', typ: 'JWT', ...hdrExtra }));
    const pB64 = toBase64UrlUtf8(JSON.stringify({
      iss: 'https://token.actions.githubusercontent.com',
      repository: 'ijgc1020/ultrathink-api-gateway',
      repository_owner_id: '154393382',
      ref: 'refs/heads/main',
      job_workflow_ref: 'ijgc1020/ultrathink-api-gateway/.github/workflows/upstream-canaries.yml@refs/heads/main',
      aud: `hts-attestation-v1:${digest}`,
      iat,
      exp: iat + 300,
      ...payExtra,
    }));
    const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${hB64}.${pB64}`)));
    return JSON.stringify({
      v: 1, edition, published, url, checked_at: checkedAt, expires_at: expiresAt,
      sources: ['usitc_reststop', 'usitc_archive'],
      oidc_header_b64u: hB64, oidc_payload_b64u: pB64, oidc_sig_b64u: toBase64UrlBytes(sig),
    });
  };
  const crossYearAtt = await signAtt({ checkedAt: '2026-12-31T18:00:00.000Z', expiresAt: '2027-01-02T18:00:00.000Z' });
  assert.equal(await verifyOidcAttestation(crossYearAtt, jwksText, Date.parse('2027-01-01T00:05:00.000Z')), null, 'Cross-year attestation must fail closed in 2027');
  assert.equal(await verifyOidcAttestation(crossYearAtt, jwksText, Date.parse('2026-12-31T20:00:00.000Z')), null, 'Attestation with expires_at past Jan 1 rollover must be rejected');
  const clamped2026Att = await signAtt({ checkedAt: '2026-12-31T18:00:00.000Z', expiresAt: '2027-01-01T00:00:00.000Z' });
  assert.ok(await verifyOidcAttestation(clamped2026Att, jwksText, Date.parse('2026-12-31T23:59:00.000Z')), 'Clamped 2026 attestation valid before midnight UTC');
  assert.equal(await verifyOidcAttestation(clamped2026Att, jwksText, Date.parse('2027-01-01T00:00:00.000Z')), null, 'Clamped 2026 attestation expires at exact 2027-01-01T00:00:00Z');
  const critAtt = await signAtt({ checkedAt: '2026-12-25T00:00:00.000Z', expiresAt: '2026-12-26T00:00:00.000Z', hdrExtra: { crit: ['exp'] } });
  assert.equal(await verifyOidcAttestation(critAtt, jwksText, Date.parse('2026-12-25T01:00:00.000Z')), null, 'header.crit must fail closed');
  const badNbfAtt = await signAtt({ checkedAt: '2026-12-25T00:00:00.000Z', expiresAt: '2026-12-26T00:00:00.000Z', payExtra: { nbf: '9999999999' } });
  assert.equal(await verifyOidcAttestation(badNbfAtt, jwksText, Date.parse('2026-12-25T01:00:00.000Z')), null, 'non-number nbf must fail closed');
  const badUrlAtt = await signAtt({ checkedAt: '2026-12-25T00:00:00.000Z', expiresAt: '2026-12-26T00:00:00.000Z', url: 'https://www.usitc.gov/sites/default/files/tata/hts/a\nb.json' });
  assert.equal(await verifyOidcAttestation(badUrlAtt, jwksText, Date.parse('2026-12-25T01:00:00.000Z')), null, 'newline in url must fail closed');

  // P2-3: anchored USITC URL, strict UTC ISO-8601 timestamps, and 60s clock skew bound
  const queryUrlAtt = await signAtt({ checkedAt: '2026-12-25T00:00:00.000Z', expiresAt: '2026-12-26T00:00:00.000Z', url: 'https://www.usitc.gov/sites/default/files/tata/hts/hts_2026_revision_24_json.json?foo=1' });
  assert.equal(await verifyOidcAttestation(queryUrlAtt, jwksText, Date.parse('2026-12-25T01:00:00.000Z')), null, 'query params on USITC url must fail closed');
  const nonUtcAtt = await signAtt({ checkedAt: '2026-12-25T00:00:00+00:00', expiresAt: '2026-12-26T00:00:00Z' });
  assert.equal(await verifyOidcAttestation(nonUtcAtt, jwksText, Date.parse('2026-12-25T01:00:00.000Z')), null, 'non-Z ISO timestamp must fail closed');
  const skewAtt = await signAtt({ checkedAt: '2026-12-25T00:01:00.000Z', expiresAt: '2026-12-26T00:00:00.000Z' });
  assert.ok(await verifyOidcAttestation(skewAtt, jwksText, Date.parse('2026-12-25T00:00:15.000Z')), '+45s checked_at clock skew must be tolerated');
  assert.equal(await verifyOidcAttestation(skewAtt, jwksText, Date.parse('2026-12-24T23:59:30.000Z')), null, '+90s checked_at clock skew must fail closed');
});

// ============================================================================
// 13. P1-1 Runtime structuredContent <-> outputSchema validation + P2-4 MPP KV-put 502 & lock release
// ============================================================================
function assertMatchesOutputSchema(val, schema, path = '$') {
  if (!schema || typeof schema !== 'object') return;
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    const ok = types.some((tp) => {
      if (tp === 'null') return val === null;
      if (tp === 'array') return Array.isArray(val);
      if (tp === 'object') return val !== null && typeof val === 'object' && !Array.isArray(val);
      if (tp === 'integer') return Number.isInteger(val);
      if (tp === 'number') return typeof val === 'number' && Number.isFinite(val);
      if (tp === 'string') return typeof val === 'string';
      if (tp === 'boolean') return typeof val === 'boolean';
      return false;
    });
    assert.ok(ok, `${path}: expected type ${JSON.stringify(schema.type)}, got ${val === null ? 'null' : typeof val} (${JSON.stringify(val)?.slice(0, 80)})`);
  }
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        assert.ok(reqKey in val, `${path}: missing required key "${reqKey}"`);
      }
    }
    if (schema.properties) {
      for (const [k, propSchema] of Object.entries(schema.properties)) {
        if (k in val) assertMatchesOutputSchema(val[k], propSchema, `${path}.${k}`);
      }
    }
  } else if (Array.isArray(val) && schema.items) {
    for (let i = 0; i < val.length; i++) {
      assertMatchesOutputSchema(val[i], schema.items, `${path}[${i}]`);
    }
  }
}

test('v4.11.0 P1-1/P2-4: real tools/call structuredContent matches outputSchema (incl. nullables & 18 fixed schemas) + MPP KV-put 502 & pre-settlement lock release', async (t) => {
  const listRpc = await (await callApi('/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  })).json();
  const schemas = new Map(listRpc.result.tools.map((tool) => [tool.name, tool.outputSchema]));

  const callTool = async (name, args) => {
    const res = await callApi('/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    });
    assert.equal(res.status, 200, `tools/call ${name} expected HTTP 200`);
    const body = await res.json();
    assert.ok(!body.result?.isError, `tools/call ${name} returned error: ${JSON.stringify(body.result)}`);
    const sc = body.result.structuredContent;
    const schema = schemas.get(name);
    assert.ok(sc && schema, `Missing structuredContent or outputSchema for ${name}`);
    assertMatchesOutputSchema(sc, schema, name);
    return sc;
  };

  // 1) CBAM null cbam_quarterly_xml (out-of-scope CN code) AND non-null string (in-scope CN code)
  const cbamNull = await callTool('validate_cbam_xml', { cnCode: '99990000', originCountry: 'CN', massTonnes: 10 });
  assert.equal(cbamNull.data[0].cbam_quarterly_xml, null, 'Out-of-scope CBAM must emit null cbam_quarterly_xml matching ["string","null"]');
  const cbamStr = await callTool('validate_cbam_xml', {
    cnCode: '72081000', originCountry: 'TR', massTonnes: 10, euEtsPriceEurPerT: 70,
    importerName: 'Acme GmbH', importerEori: 'DE123456789012345', reportingQuarter: '2026-Q4',
  });
  assert.equal(typeof cbamStr.data[0].cbam_quarterly_xml, 'string');

  // 2) EUDR repair self-intersecting bowtie -> null total_area_ha + diagnostics + total_errors_found
  const bowtie = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [[[0, 0], [2, 2], [2, 0], [0, 2], [0, 0]]] },
  };
  const eudrNull = await callTool('repair_eudr_geojson', { geojson: bowtie });
  assert.equal(eudrNull.data[0].total_area_ha, null, 'Bowtie polygon must emit null total_area_ha matching ["number","null"]');
  assert.ok(Array.isArray(eudrNull.data[0].diagnostics) && Number.isInteger(eudrNull.data[0].total_errors_found));

  // 3) Deterministic tools validating renamed runtime keys (no phantom keys)
  const epr = await callTool('calculate_eu_epr_lucid', { annualOrders: 1000, paperCardboardGrams: 120, plasticGrams: 20 });
  for (const k of ['annual_packaging_mass_kg', 'total_packaging_mass_kg', 'estimated_de_dual_system_fee_eur_yr', 'obligations_checklist']) {
    assert.ok(k in epr.data[0], `calculate_eu_epr_lucid missing key ${k}`);
  }
  const dpp = await callTool('generate_eu_dpp', { productName: 'Widget', brand: 'Acme', gtin: '4006381333931' });
  assert.ok('gtin_validation' in dpp.data[0]);
  await callTool('generate_eu_gpsr_safety_block', {
    productName: 'Lamp', modelSku: 'L-1', manufacturerName: 'Mfg', manufacturerAddress: '1 Main St',
    manufacturerEmail: 'm@example.com', euResponsibleName: 'EU Rep', euResponsibleAddress: '2 Rue, Paris', euResponsibleEmail: 'eu@example.com',
  });
  await callTool('generate_woocommerce_ucp_pack', { url: 'https://shop.example', name: 'Shop', platform: 'woocommerce' });
  await callTool('get_ai_attribution_kit', { domain: 'shop.example' });
  await callTool('sanitize_shopify_hts_csv', { csv: 'Handle,Variant HS Code\nshirt,6109100010\n' });

  // 4) Mocked-upstream check for china_modelscope_radar (downloads: null) & key runtime fields
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('modelscope.cn')) {
      return Response.json({
        Success: true,
        Code: 200,
        Data: {
          Model: {
            TotalCount: 1,
            Models: [{
              Path: 'Qwen', Name: 'Qwen3-Test', Downloads: null, Likes: 5,
              LastUpdatedTime: Math.floor(Date.now() / 1000), Tasks: [{ Name: 'text-generation' }],
            }],
          },
        },
      });
    }
    return new Response('unexpected', { status: 404 });
  });
  const ms = await callTool('china_modelscope_radar', { query: 'Qwen', limit: 1 });
  assert.equal(ms.data[0].downloads, null, 'china_modelscope_radar null downloads must match ["integer","null"]');
  for (const k of ['repo_id', 'org', 'model_url']) assert.ok(k in ms.data[0], `china_modelscope_radar missing ${k}`);

  // 5) P2-4a: Pull-mode post-confirmation MPP_REPLAY_KV.put failure returns 502 SETTLEMENT_UNKNOWN (never 503)
  clearMppReplayCache();
  const failingPutKv = {
    async get() { return null; },
    async put() { throw new Error('KV write quota exhausted'); },
  };
  const kvEnv = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET, MPP_REPLAY_KV: failingPutKv };
  const hdrKv = await buildMppChallengeHeader(SPEC_WEB, ORIGIN, kvEnv, DEFAULT_PAY_TO_BASE);
  const chKv = parseWwwAuth(hdrKv);
  const { rawHex: kvTx, txHash: kvHash } = buildEip1559Tx({ nonce: 41n });
  const kvCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: chKv.id, realm: chKv.realm, method: chKv.method, intent: chKv.intent, request: chKv.request, expires: chKv.expires, opaque: chKv.opaque },
    payload: { type: 'transaction', signature: kvTx },
  }));
  const kvRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { authorization: `Payment ${kvCred}` } }),
    kvEnv, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
    {
      fetchImpl: async () => Response.json({
        jsonrpc: '2.0', id: 1,
        result: {
          status: '0x1',
          transactionHash: kvHash,
          logs: [{
            address: TEMPO_USDC_ASSET,
            topics: [TRANSFER_TOPIC0, pad32Address('0x1111111111111111111111111111111111111111'), pad32Address(DEFAULT_PAY_TO_BASE)],
            data: pad32Uint(SPEC_WEB.amountAtomic),
          }],
        },
      }),
    },
  );
  assert.equal(kvRes.status, 502, 'Post-confirmation KV put failure must return 502 SETTLEMENT_UNKNOWN');
  assert.equal((await kvRes.json()).code, 'SETTLEMENT_UNKNOWN');

  // 6) P2-4b: Pre-settlement executor error releases in-flight MPP lock via try/finally so retry is not locked out
  clearMppReplayCache();
  const envPlain = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET };
  const hdrRel = await buildMppChallengeHeader(SPEC_WEB, ORIGIN, envPlain, DEFAULT_PAY_TO_BASE);
  const chRel = parseWwwAuth(hdrRel);
  const { rawHex: relTx, txHash: relHash } = buildEip1559Tx({ nonce: 42n });
  const relCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: chRel.id, realm: chRel.realm, method: chRel.method, intent: chRel.intent, request: chRel.request, expires: chRel.expires, opaque: chRel.opaque },
    payload: { type: 'transaction', signature: relTx },
  }));
  const failFirst = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { authorization: `Payment ${relCred}` } }),
    envPlain, ORIGIN, SPEC_WEB, async () => { throw new Error('upstream boom before settlement'); },
    { fetchImpl: async () => { throw new Error('RPC must not be called when executor fails'); } },
  );
  assert.equal(failFirst.status, 503);
  assert.equal((await failFirst.json()).settled, false);

  const retryAfterFail = await handleX402Request(
    new Request(`${ORIGIN}${SPEC_WEB.path}?url=https://example.com`, { headers: { authorization: `Payment ${relCred}` } }),
    envPlain, ORIGIN, SPEC_WEB, async () => VALID_WEB_RESULT,
    {
      fetchImpl: async () => Response.json({
        jsonrpc: '2.0', id: 1,
        result: {
          status: '0x1',
          transactionHash: relHash,
          logs: [{
            address: TEMPO_USDC_ASSET,
            topics: [TRANSFER_TOPIC0, pad32Address('0x1111111111111111111111111111111111111111'), pad32Address(DEFAULT_PAY_TO_BASE)],
            data: pad32Uint(SPEC_WEB.amountAtomic),
          }],
        },
      }),
    },
  );
  assert.equal(retryAfterFail.status, 200, 'Releasing in-flight MPP lock on pre-settlement failure must allow retry to settle 200');
  clearMppReplayCache();
});

// ============================================================================
// 14. P1-2 Cold-Start Worker Thread Test Covering All 11 assets/_internal/* via env.ASSETS
// ============================================================================
test('v4.11.0 P1-2: cold-start isolate with process.getBuiltinModule disabled loads all 11 assets/_internal/* via env.ASSETS and fails 503 without env.ASSETS', async () => {
  const indexUrl = new URL('./src/index.js', import.meta.url).href;
  const assetDirUrl = new URL('./assets/_internal/', import.meta.url).href;

  const runWorker = (code, workerData) => new Promise((resolve, reject) => {
    const w = new Worker(code, { eval: true, workerData });
    w.once('message', resolve);
    w.once('error', reject);
    w.once('exit', (codeExit) => {
      if (codeExit !== 0) reject(new Error(`Worker exited with code ${codeExit}`));
    });
  });

  // Positive control: disable process.getBuiltinModule BEFORE importing worker, serve all 10 files via env.ASSETS
  const posResult = await runWorker(`
    import { readFileSync } from 'node:fs';
    import { parentPort, workerData } from 'node:worker_threads';
    const diskMap = new Map();
    for (const f of workerData.files) {
      diskMap.set(f, readFileSync(new URL(f, workerData.assetDirUrl), 'utf8'));
    }
    // Simulate Cloudflare Workers runtime: no process.getBuiltinModule!
    process.getBuiltinModule = undefined;
    // Block all outbound network calls so test is 100% deterministic & fast
    globalThis.fetch = async () => new Response('', { status: 503 });

    const { default: worker } = await import(workerData.indexUrl);
    const fetched = [];
    const env = {
      GATEWAY_AUTH_MODE: 'open',
      US_TARIFF_SOURCE: 'published',
      ASSETS: {
        async fetch(req) {
          const u = new URL(typeof req === 'string' ? req : req.url);
          const name = u.pathname.replace(/^\\/_internal\\//, '');
          fetched.push(name);
          const text = diskMap.get(name);
          return text !== undefined ? new Response(text, { status: 200 }) : new Response('not found', { status: 404 });
        },
      },
    };
    const ctx = { waitUntil() {} };
    const checks = [
      ['site:/', new Request('https://eurocompliancestudio.com/')],
      ['site:/actors', new Request('https://eurocompliancestudio.com/actors')],
      ['site:/integrations', new Request('https://eurocompliancestudio.com/integrations')],
      ['site:/privacy', new Request('https://eurocompliancestudio.com/privacy')],
      ['site:/ucp-leaderboard', new Request('https://eurocompliancestudio.com/ucp-leaderboard')],
      ['site:/downloads/woo.php', new Request('https://eurocompliancestudio.com/downloads/ultrathink-google-ucp-geo.php')],
      ['api:/openapi.json', new Request('https://api.eurocompliancestudio.com/openapi.json')],
      ['api:/mcp', new Request('https://api.eurocompliancestudio.com/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      })],
      ['api:/.well-known/x402', new Request('https://api.eurocompliancestudio.com/.well-known/x402')],
      ['api:/v1/tariff-hts-lookup', new Request('https://api.eurocompliancestudio.com/v1/tariff-hts-lookup?keyword=8471.30.0100&limit=1')],
      ['api:/v1/tariff-hts-lookup:text', new Request('https://api.eurocompliancestudio.com/v1/tariff-hts-lookup?keyword=copper&limit=1')],
    ];
    const statuses = {};
    for (const [label, req] of checks) {
      const res = await worker.fetch(req, env, ctx);
      statuses[label] = res.status;
      await res.text();
    }
    parentPort.postMessage({ statuses, fetched: [...new Set(fetched)].sort() });
  `, {
    indexUrl,
    assetDirUrl,
    files: [
      'actors.json', 'gap_tools.json', 'hts.json', 'hts_ch/84.tsv', 'hts_meta.json', 'integrations.json', 'legal.json',
      'mcp_meta.json', 'openapi.json', 'pseo.json', 'ucp.json', 'ui_bundle.json', 'woo_plugin.php', 'x402.json',
    ],
  });

  for (const [label, status] of Object.entries(posResult.statuses)) {
    assert.equal(status, 200, `Cold-start route ${label} expected 200, got ${status}`);
  }
  assert.deepEqual(posResult.fetched, [
    'actors.json', 'gap_tools.json', 'hts.json', 'hts_ch/84.tsv', 'hts_meta.json', 'integrations.json', 'legal.json',
    'mcp_meta.json', 'openapi.json', 'pseo.json', 'ucp.json', 'ui_bundle.json', 'woo_plugin.php', 'x402.json',
  ], 'All assets/_internal/* files (including sharded HTS) must be fetched through env.ASSETS on cold start');

  // Negative control: without env.ASSETS and with process.getBuiltinModule disabled, asset-backed routes fail closed 503
  const negResult = await runWorker(`
    import { parentPort, workerData } from 'node:worker_threads';
    process.getBuiltinModule = undefined;
    globalThis.fetch = async () => new Response('', { status: 503 });
    const { default: worker } = await import(workerData.indexUrl);
    const env = { GATEWAY_AUTH_MODE: 'open' };
    const ctx = { waitUntil() {} };
    const actorsRes = await worker.fetch(new Request('https://eurocompliancestudio.com/actors'), env, ctx);
    const oaRes = await worker.fetch(new Request('https://api.eurocompliancestudio.com/openapi.json'), env, ctx);
    const mcpRes = await worker.fetch(new Request('https://api.eurocompliancestudio.com/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    }), env, ctx);
    parentPort.postMessage({ actors: actorsRes.status, openapi: oaRes.status, mcp: mcpRes.status });
  `, { indexUrl });

  assert.equal(negResult.actors, 503, 'Missing env.ASSETS must fail closed 503 on /actors');
  assert.equal(negResult.openapi, 503, 'Missing env.ASSETS must fail closed 503 on /openapi.json');
  assert.equal(negResult.mcp, 503, 'Missing env.ASSETS must fail closed 503 on /mcp');
});
