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
  out.set(hdr, 0);
  out.set(bytes, hdr.length);
  return out;
}
function rlpUint(n) {
  const v = BigInt(n);
  if (v === 0n) return new Uint8Array(0);
  const hex = v.toString(16);
  return Uint8Array.from(Buffer.from(hex.length & 1 ? '0' + hex : hex, 'hex'));
}
function buildSignedTempoTip20Tx({ currency = TEMPO_USDC_ASSET, recipient = DEFAULT_PAY_TO_BASE, amount = SPEC.amountAtomic, chainId = TEMPO_CHAIN_ID, nonce = 1n } = {}) {
  const calldataHex = 'a9059cbb' + recipient.replace(/^0x/i, '').toLowerCase().padStart(64, '0') + BigInt(amount).toString(16).padStart(64, '0');
  const fields = [
    rlpUint(chainId),
    rlpUint(nonce),
    rlpUint(1n),
    rlpUint(1n),
    rlpUint(100_000n),
    Uint8Array.from(Buffer.from(currency.replace(/^0x/i, ''), 'hex')),
    rlpUint(0n),
    Uint8Array.from(Buffer.from(calldataHex, 'hex')),
    [],
    rlpUint(0n),
    Uint8Array.from(Buffer.from('11'.repeat(32), 'hex')),
    Uint8Array.from(Buffer.from('22'.repeat(32), 'hex')),
  ];
  const rlp = rlpEncode(fields);
  const raw = new Uint8Array(1 + rlp.length);
  raw[0] = 0x02;
  raw.set(rlp, 1);
  return { rawHex: '0x' + Buffer.from(raw).toString('hex'), txHash: keccak256Hex(raw) };
}

test('pure-JS Keccak-256 matches official Ethereum & Tempo MPP vectors bit-for-bit', () => {
  assert.equal(keccak256Hex(''), '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  assert.equal(keccak256Hex('abc'), '0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
  assert.equal(keccak256Hex('a'.repeat(200)), '0x96ea54061def936c4be90b518992fdc6f12f535068a256229aca54267b4d084d');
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
  // Canonical EIP-1559 signed TIP-20 transfer tx on Tempo Mainnet (chainId 4217)
  const { rawHex: signedTx, txHash } = buildSignedTempoTip20Tx();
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

test('P1/P2 adversarial hardening: KV fail-closed, pre-flight hash check, foreign memo + companion Transfer rejection, RPC 502, malformed header', async () => {
  clearMppReplayCache();
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET };
  const hdr = await buildMppChallengeHeader(SPEC, ORIGIN, env, DEFAULT_PAY_TO_BASE);
  const ch = parseWwwAuth(hdr);

  // 1) Malformed Authorization: Payment header must return 402 malformed_payment_header (never silent fallback)
  const malRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: 'Payment not!valid!b64' } }),
    env, ORIGIN, SPEC, async () => VALID_RESULT,
  );
  assert.equal(malRes.status, 402);
  assert.equal((await malRes.json()).invalidReason, 'malformed_payment_header');

  // 2) Garbage pull tx without currency/recipient bytes rejected BEFORE running engine
  let engineRan = false;
  const garbageCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch.id, realm: ch.realm, method: ch.method, intent: ch.intent, request: ch.request, expires: ch.expires, opaque: ch.opaque },
    payload: { type: 'transaction', signature: '0x' + '22'.repeat(100) },
  }));
  const gRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${garbageCred}` } }),
    env, ORIGIN, SPEC, async () => { engineRan = true; return VALID_RESULT; },
  );
  assert.equal(gRes.status, 402);
  assert.match((await gRes.json()).invalidReason, /^invalid_transaction_/);
  assert.equal(engineRan, false, 'Garbage pull tx must not execute paid engine');

  // 3) Fake push hash rejected in pre-flight BEFORE running engine
  const fakeHashCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch.id, realm: ch.realm, method: ch.method, intent: ch.intent, request: ch.request, expires: ch.expires, opaque: ch.opaque },
    payload: { type: 'hash', hash: '0x' + '99'.repeat(32) },
  }));
  const fhRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${fakeHashCred}` } }),
    env, ORIGIN, SPEC, async () => { engineRan = true; return VALID_RESULT; },
    { fetchImpl: async () => Response.json({ jsonrpc: '2.0', id: 1, result: null }) },
  );
  assert.equal(fhRes.status, 402);
  assert.equal((await fhRes.json()).invalidReason, 'transaction_not_confirmed');
  assert.equal(engineRan, false, 'Unconfirmed hash must not execute paid engine');

  // 4) Companion Transfer log CANNOT bypass a foreign MPP attribution memo in TransferWithMemo
  const { rawHex: signedTx, txHash: pullTxHash } = buildSignedTempoTip20Tx({ nonce: 2n });
  const pullCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch.id, realm: ch.realm, method: ch.method, intent: ch.intent, request: ch.request, expires: ch.expires, opaque: ch.opaque },
    payload: { type: 'transaction', signature: signedTx },
  }));
  const foreignMemo = encodeMppAttributionMemo(REALM, 'some-other-challenge');
  const fmRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${pullCred}` } }),
    env, ORIGIN, SPEC, async () => VALID_RESULT,
    {
      fetchImpl: async () => Response.json({
        jsonrpc: '2.0', id: 1,
        result: {
          status: '0x1', transactionHash: pullTxHash,
          logs: [
            { address: TEMPO_USDC_ASSET, topics: [TRANSFER_TOPIC0, pad32Address('0x1111111111111111111111111111111111111111'), pad32Address(DEFAULT_PAY_TO_BASE)], data: pad32Uint(SPEC.amountAtomic) },
            { address: TEMPO_USDC_ASSET, topics: [TRANSFER_WITH_MEMO_TOPIC0, pad32Address('0x1111111111111111111111111111111111111111'), pad32Address(DEFAULT_PAY_TO_BASE), foreignMemo], data: pad32Uint(SPEC.amountAtomic) },
          ],
        },
      }),
    },
  );
  assert.equal(fmRes.status, 402);
  assert.equal((await fmRes.json()).invalidReason, 'foreign_challenge_memo');

  // 5) KV read outage MUST fail closed with 503 (never fail open!)
  clearMppReplayCache();
  const brokenKvEnv = { ...env, MPP_REPLAY_KV: { async get() { throw new Error('KV down'); }, async put() {} } };
  const hdr2 = await buildMppChallengeHeader(SPEC, ORIGIN, brokenKvEnv, DEFAULT_PAY_TO_BASE);
  const ch2 = parseWwwAuth(hdr2);
  const kvCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch2.id, realm: ch2.realm, method: ch2.method, intent: ch2.intent, request: ch2.request, expires: ch2.expires, opaque: ch2.opaque },
    payload: { type: 'transaction', signature: signedTx },
  }));
  const kvRes = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${kvCred}` } }),
    brokenKvEnv, ORIGIN, SPEC, async () => VALID_RESULT,
  );
  assert.equal(kvRes.status, 503);

  // 6) Tempo RPC server error (-32603) MUST map to 502 SETTLEMENT_UNKNOWN (never 402 double-spend risk!)
  clearMppReplayCache();
  const hdr3 = await buildMppChallengeHeader(SPEC, ORIGIN, env, DEFAULT_PAY_TO_BASE);
  const ch3 = parseWwwAuth(hdr3);
  const rpcErrCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch3.id, realm: ch3.realm, method: ch3.method, intent: ch3.intent, request: ch3.request, expires: ch3.expires, opaque: ch3.opaque },
    payload: { type: 'transaction', signature: signedTx },
  }));
  const rpc502 = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: { authorization: `Payment ${rpcErrCred}` } }),
    env, ORIGIN, SPEC, async () => VALID_RESULT,
    { fetchImpl: async () => Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32603, message: 'internal error' } }) },
  );
  assert.equal(rpc502.status, 502);
  assert.equal((await rpc502.json()).code, 'SETTLEMENT_UNKNOWN');
});

test('HEAD and POST /v1/x402/* return 402 pricing headers (x402 + MPP) without invoking engine, while PUT stays 405', async () => {
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: SECRET };
  let called = 0;
  const res = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { method: 'HEAD' }),
    env, ORIGIN, SPEC, async () => { called++; return VALID_RESULT; },
  );
  assert.equal(res.status, 402);
  assert.equal(await res.text(), '');
  assert.equal(called, 0, 'HEAD pricing probe must never execute engine');
  assert.ok(res.headers.get('payment-required'));
  assert.ok(res.headers.get('www-authenticate')?.startsWith('Payment '));

  const bad = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?unknown=1`, { method: 'HEAD' }),
    env, ORIGIN, SPEC, async () => { called++; return VALID_RESULT; },
  );
  assert.equal(bad.status, 400);
  assert.equal(await bad.text(), '');
  assert.equal(bad.headers.get('access-control-allow-origin'), '*');
  assert.ok(bad.headers.get('strict-transport-security'));

  const post = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }),
    env, ORIGIN, SPEC, async () => { called++; return VALID_RESULT; },
  );
  assert.equal(post.status, 402);
  assert.ok(post.headers.get('payment-required'));
  assert.ok(post.headers.get('www-authenticate')?.startsWith('Payment '));
  assert.equal(called, 0);

  const put = await handleX402Request(
    new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { method: 'PUT' }),
    env, ORIGIN, SPEC, async () => { called++; return VALID_RESULT; },
  );
  assert.equal(put.status, 405);
  assert.equal(put.headers.get('allow'), 'GET, HEAD, POST');
  assert.equal(called, 0);

  // Red-Team P1-3 regression: malformed JSON escapes ({"\x":1} -> eyJceCI6MX0) MUST return 402, never 500 SyntaxError!
  const badEsc = Buffer.from('{"\\x":1}').toString('base64url');
  for (const hdr of [{ authorization: `Payment ${badEsc}` }, { 'payment-signature': badEsc }]) {
    const r = await handleX402Request(
      new Request(`${ORIGIN}${SPEC.path}?url=https://example.com`, { headers: hdr }),
      env, ORIGIN, SPEC, async () => { called++; return VALID_RESULT; },
    );
    assert.equal(r.status, 402, `Expected 402 on malformed JSON escape, got ${r.status}`);
  }
  assert.equal(called, 0);
});
