import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { assertSafePublicHttpUrl } from './src/utils.js';
import { clearTokenBackoff, engineCompanyComplianceDd, engineTokenVerdict } from './src/engines_agent_desk.js';
import { auditUcpAndAgenticCommerce } from './src/engines_ucp.js';
import { clearHtsIndexCache, clearHtsScheduleCache, lookupPublished } from './src/hts.js';
import { buildMppChallengeHeader, verifySignedTempoTransaction } from './src/mpp.js';
import { X402_ROUTE_MAP } from './src/x402.js';
import { screenEudrDeforestationRisk } from './src/wave3_gap_tools.js';

const ORIGIN = 'https://api.eurocompliancestudio.com';

async function mcpPost(payload) {
  return worker.fetch(new Request(`${ORIGIN}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  }), {}, {});
}

// Minimal RLP encoder for Tempo AA 0x76 mutant-kill test
function rlpEncodeBytes(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length === 1 && b[0] < 0x80) return b;
  if (b.length <= 55) return new Uint8Array([0x80 + b.length, ...b]);
  const lenHex = b.length.toString(16);
  const lenBytes = new Uint8Array((lenHex.length + (lenHex.length % 2)) / 2);
  const padded = lenHex.padStart(lenBytes.length * 2, '0');
  for (let i = 0; i < lenBytes.length; i++) lenBytes[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  return new Uint8Array([0xb7 + lenBytes.length, ...lenBytes, ...b]);
}
function rlpEncodeInt(n) {
  let v = BigInt(n);
  if (v === 0n) return new Uint8Array([0x80]);
  const hex = v.toString(16);
  const padded = hex.length % 2 ? '0' + hex : hex;
  const out = new Uint8Array(padded.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  return rlpEncodeBytes(out);
}
function rlpEncodeList(encodedItems) {
  let total = 0;
  for (const it of encodedItems) total += it.length;
  const body = new Uint8Array(total);
  let off = 0;
  for (const it of encodedItems) { body.set(it, off); off += it.length; }
  if (total <= 55) return new Uint8Array([0xc0 + total, ...body]);
  const lenHex = total.toString(16);
  const lenBytes = new Uint8Array((lenHex.length + (lenHex.length % 2)) / 2);
  const padded = lenHex.padStart(lenBytes.length * 2, '0');
  for (let i = 0; i < lenBytes.length; i++) lenBytes[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  return new Uint8Array([0xf7 + lenBytes.length, ...lenBytes, ...body]);
}
function hexToBytes(hex) {
  const h = hex.replace(/^0x/, '');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function bytesToHex(b) {
  return '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

function buildTempoAaTx({ chainId = 4217, recipient = '0xd2ede8238fbc6ace4c64627f9369d971935ad26c', amount = 15000n, token = '0x20c000000000000000000000b9537d11c60e8b50' }) {
  const recPadded = recipient.replace(/^0x/, '').toLowerCase().padStart(64, '0');
  const amtHex = amount.toString(16).padStart(64, '0');
  const calldata = hexToBytes('0xa9059cbb' + recPadded + amtHex);
  const callTuple = rlpEncodeList([rlpEncodeBytes(hexToBytes(token)), rlpEncodeInt(0), rlpEncodeBytes(calldata)]);
  const sig = new Uint8Array(130);
  sig[0] = 0x01; // P256
  sig[1] = 0x42; // non-zero signature bytes
  const items = [
    rlpEncodeInt(chainId),
    rlpEncodeInt(1), // maxPriorityFeePerGas
    rlpEncodeInt(1), // maxFeePerGas
    rlpEncodeInt(100000), // gasLimit
    rlpEncodeList([callTuple]), // calls
    rlpEncodeList([]), // accessList
    rlpEncodeInt(0), // nonceKey
    rlpEncodeInt(1), // nonce
    rlpEncodeBytes(new Uint8Array(0)), // validBefore
    rlpEncodeBytes(new Uint8Array(0)), // validAfter
    rlpEncodeBytes(new Uint8Array(0)), // feeToken
    rlpEncodeBytes(new Uint8Array(0)), // feePayerSignature
    rlpEncodeList([]), // aaAuthorizationList
    rlpEncodeBytes(sig), // signature
  ];
  const payload = rlpEncodeList(items);
  const raw = new Uint8Array(1 + payload.length);
  raw[0] = 0x76;
  raw.set(payload, 1);
  return bytesToHex(raw);
}

test('GW-1: POST /mcp resists prototype-property lookup and {toString:null} non-primitive coercion (zero HTTP 500)', async () => {
  for (const protoKey of ['toString', 'constructor', 'valueOf', '__proto__']) {
    const res = await mcpPost({
      jsonrpc: '2.0',
      id: 1,
      method: 'completion/complete',
      params: { ref: { type: 'ref/prompt', name: 'sec-insider-dd' }, argument: { name: protoKey, value: '' } },
    });
    assert.equal(res.status, 200, `completion/complete ${protoKey} must return 200, not 500`);
    const body = await res.json();
    assert.deepEqual(body.result?.completion?.values, []);
  }

  const poisonObj = { toString: null };
  const cases = [
    { jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: poisonObj } },
    { jsonrpc: '2.0', id: 3, method: 'logging/setLevel', params: { level: poisonObj } },
    { jsonrpc: '2.0', id: 4, method: 'prompts/get', params: { name: 'sec-insider-dd', arguments: { ticker: poisonObj } } },
    { jsonrpc: '2.0', id: 5, method: 'prompts/get', params: { name: 'token-safety-audit', arguments: { address: poisonObj, chain: poisonObj } } },
    { jsonrpc: '2.0', id: 6, method: 'completion/complete', params: { ref: { type: 'ref/prompt', name: 'sec-insider-dd' }, argument: { name: poisonObj, value: poisonObj } } },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: poisonObj } },
  ];
  for (const payload of cases) {
    const res = await mcpPost(payload);
    assert.equal(res.status, 200, `${payload.method} with {toString:null} must not crash with HTTP 500`);
    const body = await res.json();
    assert.equal(body.jsonrpc, '2.0');
  }
});

test('GW-2: assertSafePublicHttpUrl rejects double-trailing-dot IPv4, cross-scheme ports, and backslashes', () => {
  const blocked = [
    'http://0177.0.0.1..',
    'http://0x7f.0.0.1..',
    'http://127.1..',
    'http://0177.1..',
    'https://example..com/',
    'http://example.com:443/',
    'https://example.com:80/',
    'https://example.com\\@127.0.0.1/',
  ];
  for (const bad of blocked) {
    assert.throws(() => assertSafePublicHttpUrl(bad), `Must block ${bad}`);
  }
  assert.equal(assertSafePublicHttpUrl('https://example.com:443/ok').hostname, 'example.com');
  assert.equal(assertSafePublicHttpUrl('http://example.com:80/ok').hostname, 'example.com');
  assert.equal(assertSafePublicHttpUrl('https://example.com./ok').hostname, 'example.com.');
});

test('GW-3: engineCompanyComplianceDd schedules BODACC first in Wave 2 and auditUcpAndAgenticCommerce chains legacyA2a without waiting on slow probes', async (t) => {
  const wave2Order = [];
  t.mock.method(globalThis, 'fetch', async (rawUrl) => {
    const u = String(rawUrl);
    if (u.includes('recherche-entreprises.api.gouv.fr')) {
      return Response.json({
        results: [{
          siren: '952418325',
          nom_complet: 'MISTRAL AI',
          etat_administratif: 'A',
          siege: { code_postal: '75001', libelle_commune: 'PARIS' },
        }],
      });
    }
    wave2Order.push(u);
    if (u.includes('bodacc-datadila.opendatasoft.com')) {
      return Response.json({ results: [] });
    }
    if (u.includes('dns.google')) return Response.json({ Status: 0, Answer: [] });
    return new Response('<html><body><a href="/impressum">Impressum</a><a href="/datenschutz">Privacy</a></body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  });

  await engineCompanyComplianceDd({ q: 'Mistral', country: 'FR', url: 'https://mistral.example.com' });
  assert.ok(wave2Order.length >= 2, 'Expected Wave 2 fetches');
  assert.match(wave2Order[0], /bodacc-datadila\.opendatasoft\.com/, `BODACC must launch first in Wave 2, got: ${wave2Order[0]}`);
});

test('GW-3b: auditUcpAndAgenticCommerce starts /.well-known/agent.json immediately after agent-card.json without waiting on slow UCP probe', async (t) => {
  let releaseUcp;
  const ucpHold = new Promise((resolve) => { releaseUcp = resolve; });
  let legacyStartedWhileUcpPending = false;
  let ucpReleased = false;

  t.mock.method(globalThis, 'fetch', async (rawUrl) => {
    const u = String(rawUrl);
    if (u.endsWith('/.well-known/ucp')) {
      await ucpHold;
      ucpReleased = true;
      return new Response('not found', { status: 404 });
    }
    if (u.endsWith('/.well-known/agent-card.json')) {
      return new Response('not found', { status: 404 });
    }
    if (u.endsWith('/.well-known/agent.json')) {
      legacyStartedWhileUcpPending = !ucpReleased;
      releaseUcp();
      return new Response('not found', { status: 404 });
    }
    return new Response('not found', { status: 404 });
  });

  const timer = setTimeout(() => { releaseUcp?.(); }, 1500);
  try {
    await auditUcpAndAgenticCommerce('https://parallel-a2a.example.com', { noCache: true });
  } finally {
    clearTimeout(timer);
  }
  assert.equal(legacyStartedWhileUcpPending, true, 'legacy /.well-known/agent.json must start as soon as agent-card.json finishes, without waiting on slow /.well-known/ucp');
});

test('GW-4: Jan 1 2027 skips wasted 4.2s catalog.data.gov fetch while preserving 60s negative schedule caching', async (t) => {
  clearHtsIndexCache();
  clearHtsScheduleCache();
  let clock = Date.UTC(2027, 0, 1, 0, 0, 5);
  t.mock.method(Date, 'now', () => clock);
  let dataGovCalls = 0;
  let reststopCalls = 0;
  t.mock.method(globalThis, 'fetch', async (rawUrl) => {
    const u = String(rawUrl);
    if (u.includes('catalog.data.gov')) dataGovCalls++;
    if (u.includes('reststop/releaseList')) reststopCalls++;
    return new Response('unavailable', { status: 503 });
  });

  const r1 = await lookupPublished('copper', 2);
  assert.equal(r1.schedule.status, 'unconfirmed');
  assert.equal(dataGovCalls, 0, 'Must skip Data.gov fetch in 2027 when editionYear is 2026');
  assert.equal(reststopCalls, 1);

  const r2 = await lookupPublished('copper', 2);
  assert.equal(r2.schedule.status, 'unconfirmed');
  assert.equal(reststopCalls, 1, '60s negative cache must prevent repeated USITC fetches');
  clearHtsScheduleCache();
});

test('GW-5: GoPlus 429 backoff is chain-scoped (Solana 429 does not poison Base) and GEO_MEMO expires after TTL', async (t) => {
  clearTokenBackoff();
  const goplusHits = [];
  t.mock.method(globalThis, 'fetch', async (rawUrl) => {
    const u = String(rawUrl);
    if (u.includes('api.gopluslabs.io')) {
      goplusHits.push(u);
      if (u.includes('/solana/')) return new Response(JSON.stringify({ code: 4029 }), { status: 429, headers: { 'content-type': 'application/json' } });
      return Response.json({
        code: 1,
        result: {
          '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': {
            is_honeypot: '0',
            is_open_source: '1',
            is_mintable: '0',
            is_proxy: '0',
            hidden_owner: '0',
            can_take_back_ownership: '0',
            is_blacklisted: '0',
            transfer_pausable: '0',
            buy_tax: '0',
            sell_tax: '0',
            holder_count: '200000',
          },
        },
      });
    }
    if (u.includes('dexscreener')) {
      return Response.json({
        pairs: [{
          chainId: u.includes('So111') ? 'solana' : 'base',
          baseToken: { address: u.includes('So111') ? 'So11111111111111111111111111111111111111112' : '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', symbol: 'USDC' },
          quoteToken: { address: '0x0000000000000000000000000000000000000001', symbol: 'WETH' },
          priceUsd: '1.00',
          liquidity: { usd: 50000000 },
          volume: { h24: 1000000 },
        }],
      });
    }
    if (u.includes('rugcheck')) return Response.json({ score: 5, score_normalised: 5, token: 'So11111111111111111111111111111111111111112' });
    return new Response('not found', { status: 404 });
  });

  await engineTokenVerdict({ chain: 'solana', address: 'So11111111111111111111111111111111111111112', shared: true });
  const baseRes = await engineTokenVerdict({ chain: 'base', address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', shared: true });
  assert.equal(baseRes.source_status?.goplus?.status, 'ok', 'Solana GoPlus 429 backoff must not block Base GoPlus lookup');
  assert.ok(goplusHits.some((u) => u.includes('/8453')), 'Base GoPlus endpoint must actually be called');
  clearTokenBackoff();

  // GEO_MEMO TTL expiration check
  let nowMs = Date.UTC(2026, 11, 25, 12, 0, 0);
  t.mock.method(Date, 'now', () => nowMs);
  let geoFetches = 0;
  t.mock.method(globalThis, 'fetch', async (rawUrl) => {
    const u = String(rawUrl);
    if (u.includes('bigdatacloud.net')) {
      geoFetches++;
      return Response.json({ countryCode: 'DE', countryName: 'Germany', principalSubdivision: 'Berlin' });
    }
    if (u.includes('globalforestwatch') || u.includes('gfw')) {
      return new Response('unavailable', { status: 503 });
    }
    return new Response('unavailable', { status: 503 });
  });
  const plot = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[13.35, 52.5], [13.36, 52.5], [13.36, 52.51], [13.35, 52.51], [13.35, 52.5]]] } };
  await screenEudrDeforestationRisk(plot, 'wood', 'Test GmbH');
  assert.equal(geoFetches, 1);
  await screenEudrDeforestationRisk(plot, 'wood', 'Test GmbH');
  assert.equal(geoFetches, 1, 'Fresh GEO_MEMO hit should not re-fetch');
  nowMs += 7 * 3600_000; // advance past 6h TTL
  await screenEudrDeforestationRisk(plot, 'wood', 'Test GmbH');
  assert.equal(geoFetches, 2, 'Expired GEO_MEMO entry must re-fetch after TTL');
});

test('GW-6 (Mutant M3 Kill): Tempo AA 0x76 rejects wrong chainId and cross-route MPP challenge replay fails closed', async () => {
  const wrongChainTx = buildTempoAaTx({ chainId: 1 });
  const check = await verifySignedTempoTransaction(wrongChainTx, {
    recipient: '0xd2ede8238fbc6ace4c64627f9369d971935ad26c',
    minAmount: '15000',
    currency: '0x20c000000000000000000000b9537d11c60e8b50',
  });
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'invalid_transaction_chain_id');

  // Cross-route MPP challenge replay between SAME-PRICE routes ($0.015 = 15000 atomic):
  // mint challenge for /v1/x402/web-extract, replay on /v1/x402/prediction-edge -> MUST hit challenge_route_mismatch (not amount_mismatch!)
  const env = { MPP_SECRET_KEY: 'test-mpp-secret-key-for-omega-v3-cross-route' };
  const webSpec = X402_ROUTE_MAP.get('/v1/x402/web-extract');
  const predSpec = X402_ROUTE_MAP.get('/v1/x402/prediction-edge');
  assert.equal(webSpec.amountAtomic, predSpec.amountAtomic, 'Same-price route precondition required to exercise challenge_route_mismatch');
  const wwwAuth = await buildMppChallengeHeader(webSpec, ORIGIN, env, '0xd2ede8238fbc6ace4c64627f9369d971935ad26c');
  assert.ok(wwwAuth && wwwAuth.startsWith('Payment '));
  const param = (name) => wwwAuth.match(new RegExp(`${name}="([^"]+)"`))?.[1] || '';
  const credPayload = Buffer.from(JSON.stringify({
    challenge: {
      id: param('id'),
      realm: param('realm'),
      method: param('method'),
      intent: param('intent'),
      request: param('request'),
      expires: param('expires'),
      opaque: param('opaque'),
    },
    payload: { type: 'transaction', signature: buildTempoAaTx({ chainId: 4217 }) },
  })).toString('base64url');
  const res = await worker.fetch(new Request(`${ORIGIN}/v1/x402/prediction-edge?query=bitcoin`, {
    headers: { authorization: `Payment ${credPayload}` },
  }), env, {});
  assert.equal(res.status, 402, 'Cross-route MPP challenge replay must fail with 402');
  const body = await res.json();
  assert.equal(body.invalidReason, 'challenge_route_mismatch', `Expected challenge_route_mismatch, got: ${JSON.stringify(body)}`);
});
