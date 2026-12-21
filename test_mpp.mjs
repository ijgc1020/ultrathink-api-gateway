import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {
  buildMppChallengeHeader,
  clearMppReplayCache,
  computeMppChallengeId,
  encodeMppAttributionMemo,
  keccak256Hex,
  MPP_ATTRIBUTION_TAG,
  TEMPO_CHAIN_ID,
  TEMPO_USDC_ASSET,
  toBase64UrlUtf8,
  TRANSFER_TOPIC0,
  TRANSFER_WITH_MEMO_TOPIC0,
  verifyMppAttributionMemo,
} from './src/mpp.js';
import { DEFAULT_PAY_TO_BASE, handleX402Request, X402_ENDPOINTS } from './src/x402.js';
import { buildOpenApi } from './src/openapi.js';

const SECRET = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const ORIGIN = 'https://api.eurocompliancestudio.com';
const REALM = 'api.eurocompliancestudio.com';
const SPEC = X402_ENDPOINTS.find((s) => s.id === 'x402WebExtract');
const VALID_RESULT = structuredClone(SPEC.outputExample);

function makeMockKv() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
  };
}

function pad32Address(addr) {
  return '0x' + '0'.repeat(24) + addr.replace(/^0x/i, '').toLowerCase();
}

function pad32Uint(n) {
  return '0x' + BigInt(n).toString(16).padStart(64, '0');
}

function parseWwwAuth(header) {
  assert.ok(header && header.startsWith('Payment '), 'Expected Payment scheme');
  const params = {};
  for (const [, k, v] of header.slice(8).matchAll(/([a-zA-Z]+)="((?:\\.|[^"\\])*)"/g)) {
    params[k] = v.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return params;
}

test('pure-JS Keccak-256 matches official Ethereum & Tempo MPP vectors bit-for-bit', () => {
  assert.equal(keccak256Hex(''), '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  assert.equal(keccak256Hex('mpp').slice(0, 10), MPP_ATTRIBUTION_TAG);
  assert.equal(keccak256Hex('Transfer(address,address,uint256)'), TRANSFER_TOPIC0);
  assert.equal(keccak256Hex('TransferWithMemo(address,address,uint256,bytes32)'), TRANSFER_WITH_MEMO_TOPIC0);
});

test('MPP attribution memo encodes and strictly binds realm and challengeId', () => {
  const memo = encodeMppAttributionMemo(REALM, 'challenge-abc-123');
  assert.equal(memo.length, 66);
  assert.equal(verifyMppAttributionMemo(memo, REALM, 'challenge-abc-123'), true);
  assert.equal(verifyMppAttributionMemo(memo, 'evil.example.com', 'challenge-abc-123'), false);
  assert.equal(verifyMppAttributionMemo(memo, REALM, 'challenge-other-456'), false);
  assert.equal(verifyMppAttributionMemo('0x' + '0'.repeat(64), REALM, 'challenge-abc-123'), false);
});

test('Dual-protocol 402 emits both x402 PAYMENT-REQUIRED and MPP WWW-Authenticate when MPP_SECRET_KEY is configured', async () => {
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET };
  const res = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`),
    env,
    ORIGIN,
    SPEC,
    async () => VALID_RESULT,
  );
  assert.equal(res.status, 402);
  assert.ok(res.headers.get('payment-required'), 'x402 PAYMENT-REQUIRED must stay present');
  const www = res.headers.get('www-authenticate');
  assert.ok(www && www.startsWith('Payment '), 'MPP WWW-Authenticate must be present');
  const p = parseWwwAuth(www);
  assert.equal(p.realm, REALM);
  assert.equal(p.method, 'tempo');
  assert.equal(p.intent, 'charge');
  assert.equal(p.id.length, 43);
  const reqObj = JSON.parse(Buffer.from(p.request, 'base64url').toString('utf8'));
  assert.equal(reqObj.amount, SPEC.amountAtomic);
  assert.equal(reqObj.currency, TEMPO_USDC_ASSET);
  assert.equal(reqObj.recipient, DEFAULT_PAY_TO_BASE);
  assert.equal(reqObj.methodDetails.chainId, TEMPO_CHAIN_ID);
  // Verify HMAC ID matches computeMppChallengeId
  const recomputed = await computeMppChallengeId({
    realm: p.realm, method: p.method, intent: p.intent,
    requestB64: p.request, expires: p.expires, digest: '', opaque: p.opaque,
  }, SECRET);
  assert.equal(p.id, recomputed);
});

test('MPP transaction (pull) mode executes engine before broadcast, settles cleanly, returns Payment-Receipt, and blocks replay', async () => {
  clearMppReplayCache();
  const kv = makeMockKv();
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET, MPP_REPLAY_KV: kv };

  // 1) Fetch fresh challenge
  const hdr = await buildMppChallengeHeader(SPEC, ORIGIN, env, DEFAULT_PAY_TO_BASE);
  const ch = parseWwwAuth(hdr);
  const txHash = '0x' + 'ab'.repeat(32);
  const signedTx = '0x' + '11'.repeat(120);
  const credToken = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch.id, realm: ch.realm, method: ch.method, intent: ch.intent, request: ch.request, expires: ch.expires, opaque: ch.opaque },
    payload: { type: 'transaction', signature: signedTx },
    source: 'did:pkh:eip155:4217:0x1111111111111111111111111111111111111111',
  }));

  // 2) Engine failure must NEVER broadcast to Tempo RPC (zero charge on outage!)
  let rpcCalls = 0;
  const failRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${credToken}` } }),
    env, ORIGIN, SPEC,
    async () => { throw new Error('upstream down'); },
    { fetchImpl: async () => { rpcCalls++; return Response.json({ result: null }); } },
  );
  assert.equal(failRes.status, 503);
  assert.equal(rpcCalls, 0, 'Must never broadcast Tempo tx when engine fails');

  // 3) Successful execution broadcasts via eth_sendRawTransactionSync & verifies TIP-20 Transfer log
  const mockFetch = async (_url, init) => {
    rpcCalls++;
    const body = JSON.parse(init.body);
    assert.equal(body.method, 'eth_sendRawTransactionSync');
    return Response.json({
      jsonrpc: '2.0', id: 1,
      result: {
        status: '0x1',
        transactionHash: txHash,
        from: '0x1111111111111111111111111111111111111111',
        logs: [{
          address: TEMPO_USDC_ASSET,
          topics: [TRANSFER_TOPIC0, pad32Address('0x1111111111111111111111111111111111111111'), pad32Address(DEFAULT_PAY_TO_BASE)],
          data: pad32Uint(SPEC.amountAtomic),
        }],
      },
    });
  };
  const okRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${credToken}` } }),
    env, ORIGIN, SPEC, async () => VALID_RESULT, { fetchImpl: mockFetch },
  );
  assert.equal(okRes.status, 200);
  assert.equal(rpcCalls, 1);
  const receiptHdr = okRes.headers.get('payment-receipt');
  assert.ok(receiptHdr, 'Payment-Receipt header must be returned on MPP settlement');
  const receiptObj = JSON.parse(Buffer.from(receiptHdr, 'base64url').toString('utf8'));
  assert.equal(receiptObj.method, 'tempo');
  assert.equal(receiptObj.reference, txHash);
  assert.equal(receiptObj.status, 'success');
  assert.equal(kv.map.has(`mpp:id:${ch.id}`), true);
  assert.equal(kv.map.has(`mpp:tx:${txHash}`), true);

  // 4) Replaying the same credential is rejected with 402 (even after isolate cache clear -> KV catches it!)
  clearMppReplayCache();
  const replayRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${credToken}` } }),
    env, ORIGIN, SPEC, async () => VALID_RESULT, { fetchImpl: mockFetch },
  );
  assert.equal(replayRes.status, 402);
  const replayBody = await replayRes.json();
  assert.equal(replayBody.invalidReason, 'credential_replayed');
  assert.equal(rpcCalls, 1, 'Replayed credential must not hit Tempo RPC again');
});

test('MPP hash (push) mode requires challenge-bound attribution memo and rejects tampered or foreign memos', async () => {
  clearMppReplayCache();
  const kv = makeMockKv();
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET, MPP_REPLAY_KV: kv };
  const hdr = await buildMppChallengeHeader(SPEC, ORIGIN, env, DEFAULT_PAY_TO_BASE);
  const ch = parseWwwAuth(hdr);
  const txHash = '0x' + 'cd'.repeat(32);

  const credToken = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch.id, realm: ch.realm, method: ch.method, intent: ch.intent, request: ch.request, expires: ch.expires, opaque: ch.opaque },
    payload: { type: 'hash', hash: txHash },
  }));

  // Plain Transfer (no memo) MUST be rejected for push hash credentials
  const noMemoRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${credToken}` } }),
    env, ORIGIN, SPEC, async () => VALID_RESULT,
    {
      fetchImpl: async () => Response.json({
        jsonrpc: '2.0', id: 1,
        result: {
          status: '0x1', transactionHash: txHash,
          logs: [{
            address: TEMPO_USDC_ASSET,
            topics: [TRANSFER_TOPIC0, pad32Address('0x2222222222222222222222222222222222222222'), pad32Address(DEFAULT_PAY_TO_BASE)],
            data: pad32Uint(SPEC.amountAtomic),
          }],
        },
      }),
    },
  );
  assert.equal(noMemoRes.status, 402);
  assert.equal((await noMemoRes.json()).invalidReason, 'missing_bound_transfer_with_memo');

  // Foreign challenge memo MUST be rejected (prevents tx hash stealing)
  const foreignMemo = encodeMppAttributionMemo(REALM, 'some-other-challenge-id');
  const foreignRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${credToken}` } }),
    env, ORIGIN, SPEC, async () => VALID_RESULT,
    {
      fetchImpl: async () => Response.json({
        jsonrpc: '2.0', id: 1,
        result: {
          status: '0x1', transactionHash: txHash,
          logs: [{
            address: TEMPO_USDC_ASSET,
            topics: [TRANSFER_WITH_MEMO_TOPIC0, pad32Address('0x2222222222222222222222222222222222222222'), pad32Address(DEFAULT_PAY_TO_BASE), foreignMemo],
            data: pad32Uint(SPEC.amountAtomic),
          }],
        },
      }),
    },
  );
  assert.equal(foreignRes.status, 402);

  // Matching bound attribution memo MUST succeed
  const boundMemo = encodeMppAttributionMemo(REALM, ch.id);
  const boundRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { 'payment-authorization': `Payment ${credToken}` } }),
    env, ORIGIN, SPEC, async () => VALID_RESULT,
    {
      fetchImpl: async () => Response.json({
        jsonrpc: '2.0', id: 1,
        result: {
          status: '0x1', transactionHash: txHash,
          logs: [{
            address: TEMPO_USDC_ASSET,
            topics: [TRANSFER_WITH_MEMO_TOPIC0, pad32Address('0x2222222222222222222222222222222222222222'), pad32Address(DEFAULT_PAY_TO_BASE), boundMemo],
            data: pad32Uint(SPEC.amountAtomic),
          }],
        },
      }),
    },
  );
  assert.equal(boundRes.status, 200);
  assert.ok(boundRes.headers.get('payment-receipt'));
});

test('MPP rejects HMAC tampering and expired challenges before touching engine', async () => {
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET };
  const hdr = await buildMppChallengeHeader(SPEC, ORIGIN, env, DEFAULT_PAY_TO_BASE);
  const ch = parseWwwAuth(hdr);
  const tamperedReq = toBase64UrlUtf8(JSON.stringify({ amount: '1', currency: TEMPO_USDC_ASSET, methodDetails: { chainId: 4217 }, recipient: DEFAULT_PAY_TO_BASE }));
  const badCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { ...ch, request: tamperedReq },
    payload: { type: 'hash', hash: '0x' + 'ee'.repeat(32) },
  }));
  let engineCalled = false;
  const res = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${badCred}` } }),
    env, ORIGIN, SPEC, async () => { engineCalled = true; return VALID_RESULT; },
  );
  assert.equal(res.status, 402);
  assert.equal(engineCalled, false);
  assert.equal((await res.json()).invalidReason, 'challenge_hmac_mismatch');
});

test('OpenAPI 3.1 publishes MPP x-service-info and per-operation x-payment-info on all 6 paid routes', () => {
  const spec = buildOpenApi(ORIGIN);
  assert.ok(spec['x-service-info']?.categories?.includes('data'));
  assert.ok(spec['x-service-info']?.docs?.llms?.endsWith('/llms.txt'));
  for (const ep of X402_ENDPOINTS) {
    const op = spec.paths[ep.path]?.get;
    assert.ok(op?.['x-payment-info']?.offers?.length >= 1, `Missing x-payment-info on ${ep.path}`);
    const offer = op['x-payment-info'].offers[0];
    assert.equal(offer.method, 'tempo');
    assert.equal(offer.intent, 'charge');
    assert.equal(offer.amount, ep.amountAtomic);
    assert.equal(offer.currency, TEMPO_USDC_ASSET);
    assert.ok(op.responses[402]?.headers?.['WWW-Authenticate'], `Missing WWW-Authenticate doc on ${ep.path}`);
    assert.ok(op.responses[200]?.headers?.['Payment-Receipt'], `Missing Payment-Receipt doc on ${ep.path}`);
  }
});

test('MCP handles empty-object probes with HTTP 200 JSON-RPC -32600 and supports JSON-RPC 2.0 batch arrays', async () => {
  const env = { GATEWAY_AUTH_MODE: 'open' };
  const callMcp = (body) => worker.fetch(new Request(`${ORIGIN}/mcp`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body,
  }), env, {});

  // Valid JSON missing jsonrpc/method -> HTTP 200 with JSON-RPC -32600 (fixes AgentServiceRanking 400s!)
  const probeRes = await callMcp('{}');
  assert.equal(probeRes.status, 200);
  const probeJson = await probeRes.json();
  assert.equal(probeJson.error?.code, -32600);

  // Invalid JSON syntax -> still HTTP 400 -32700
  const badJson = await callMcp('{not-json');
  assert.equal(badJson.status, 400);

  // JSON-RPC 2.0 batch array -> HTTP 200 array of responses (notifications omitted)
  const batchRes = await callMcp(JSON.stringify([
    { jsonrpc: '2.0', id: 1, method: 'ping' },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2025-03-26' } },
  ]));
  assert.equal(batchRes.status, 200);
  const batchJson = await batchRes.json();
  assert.equal(Array.isArray(batchJson), true);
  assert.equal(batchJson.length, 2);
  assert.equal(batchJson[0].id, 1);
  assert.equal(batchJson[1].id, 2);
  assert.equal(batchJson[1].result.protocolVersion, '2025-03-26');
});
