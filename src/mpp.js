/**
 * Ultrathink Labs — Machine Payments Protocol (MPP / IETF draft-httpauth-payment)
 * Zero-dependency Cloudflare Workers implementation for Tempo Mainnet (chainId 4217)
 * TIP-20 USDC.e one-time charges, interoperable with `mppx` SDK & CLI.
 *
 * Security invariants (hardened post-adversarial QA):
 * - Challenge `id` is HMAC-SHA256 bound over canonical pipe-delimited slots matching mppx Challenge.computeId
 * - `hash` (push) mode verifies confirmed on-chain receipt + strict attribution memo BEFORE executing engine
 * - `transaction` (pull) mode validates currency+recipient bytes & locks challenge ID before executing engine,
 *   then executes engine BEFORE broadcasting raw tx (zero charge on engine outage!) and burns ID on bad broadcast
 * - Two-pass TIP-20 receipt verification rejects foreign MPP attribution memos even when companion Transfer log exists
 * - Fail-closed replay protection: synchronous in-flight Set + isolate LRU + Cloudflare KV (`MPP_REPLAY_KV`)
 * - Conservative RPC error classification: server/timeout/ambiguous errors -> 502 SETTLEMENT_UNKNOWN (never 402 double-spend)
 */
import { encodeUtf8, decodeUtf8, readBoundedText } from './utils.js';
import { hasRepeatedJsonKeys } from './site_inputs.js';

export const TEMPO_CHAIN_ID = 4217;
export const TEMPO_RPC_URL = 'https://rpc.tempo.xyz';
export const TEMPO_USDC_ASSET = '0x20C000000000000000000000b9537d11c60E8b50';
export const TEMPO_DECIMALS = 6;
export const MPP_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const MPP_REPLAY_TTL_SEC = 7 * 86400;

export const TRANSFER_TOPIC0 = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
export const TRANSFER_WITH_MEMO_TOPIC0 = '0x57bc7354aa85aed339e000bccffabbc529466af35f0772c8f8ee1145927de7f0';
export const MPP_ATTRIBUTION_TAG = '0xef1ed712'; // keccak256("mpp")[0..3]
const MPP_ATTRIBUTION_VERSION = 0x01;
const MAX_MPP_CREDENTIAL_BYTES = 24 * 1024;
const MAX_TEMPO_RPC_BYTES = 128 * 1024;
const TEMPO_RPC_TIMEOUT_MS = 12_000;
const TEMPO_POLL_INTERVAL_MS = 400;
const TEMPO_POLL_MAX_ATTEMPTS = 15;

// Isolate-level replay + synchronous in-flight lock sets (eliminates same-isolate TOCTOU)
const seenReplayKeys = new Set();
const inFlightReplayKeys = new Set();
const MAX_LOCAL_REPLAY = 4096;

function recordLocalReplay(key) {
  if (seenReplayKeys.size >= MAX_LOCAL_REPLAY) {
    const first = seenReplayKeys.values().next().value;
    if (first !== undefined) seenReplayKeys.delete(first);
  }
  seenReplayKeys.add(key);
}

export function clearMppReplayCache() {
  seenReplayKeys.clear();
  inFlightReplayKeys.clear();
}

export function releaseMppInFlight(verified) {
  if (!verified?.inFlightKeys) return;
  for (const k of verified.inFlightKeys) inFlightReplayKeys.delete(k);
}

// ============================================================================
// Pure-JS 32-bit Uint32Array Keccak-256 (zero BigInt allocations, FIPS 202 / EVM)
// ============================================================================
const KECCAK_RC_LO = new Uint32Array([
  0x00000001, 0x00008082, 0x0000808a, 0x80008000, 0x0000808b, 0x80000001,
  0x80008081, 0x00008009, 0x0000008a, 0x00000088, 0x80008009, 0x8000000a,
  0x8000808b, 0x0000008b, 0x00008089, 0x00008003, 0x00008002, 0x00000080,
  0x0000800a, 0x8000000a, 0x80008081, 0x00008080, 0x80000001, 0x80008008,
]);
const KECCAK_RC_HI = new Uint32Array([
  0x00000000, 0x00000000, 0x80000000, 0x80000000, 0x00000000, 0x00000000,
  0x80000000, 0x80000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000,
  0x00000000, 0x80000000, 0x80000000, 0x80000000, 0x80000000, 0x80000000,
  0x00000000, 0x80000000, 0x80000000, 0x80000000, 0x00000000, 0x80000000,
]);
const KECCAK_ROTC = new Uint8Array([
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14,
  27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44,
]);
const KECCAK_PILN = new Uint8Array([
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4,
  15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1,
]);

function keccakF1600(stLo, stHi) {
  const bcLo = new Uint32Array(5);
  const bcHi = new Uint32Array(5);
  for (let round = 0; round < 24; round++) {
    for (let i = 0; i < 5; i++) {
      bcLo[i] = stLo[i] ^ stLo[i + 5] ^ stLo[i + 10] ^ stLo[i + 15] ^ stLo[i + 20];
      bcHi[i] = stHi[i] ^ stHi[i + 5] ^ stHi[i + 10] ^ stHi[i + 15] ^ stHi[i + 20];
    }
    for (let i = 0; i < 5; i++) {
      const prev = (i + 4) % 5;
      const next = (i + 1) % 5;
      const nLo = bcLo[next], nHi = bcHi[next];
      const tLo = bcLo[prev] ^ ((nLo << 1) | (nHi >>> 31));
      const tHi = bcHi[prev] ^ ((nHi << 1) | (nLo >>> 31));
      for (let j = 0; j < 25; j += 5) {
        stLo[j + i] ^= tLo;
        stHi[j + i] ^= tHi;
      }
    }
    let tLo = stLo[1], tHi = stHi[1];
    for (let i = 0; i < 24; i++) {
      const j = KECCAK_PILN[i];
      const tmpLo = stLo[j], tmpHi = stHi[j];
      const r = KECCAK_ROTC[i];
      if (r < 32) {
        stLo[j] = (tLo << r) | (tHi >>> (32 - r));
        stHi[j] = (tHi << r) | (tLo >>> (32 - r));
      } else {
        const s = r - 32;
        stLo[j] = (tHi << s) | (tLo >>> (32 - s));
        stHi[j] = (tLo << s) | (tHi >>> (32 - s));
      }
      tLo = tmpLo;
      tHi = tmpHi;
    }
    for (let j = 0; j < 25; j += 5) {
      for (let i = 0; i < 5; i++) { bcLo[i] = stLo[j + i]; bcHi[i] = stHi[j + i]; }
      for (let i = 0; i < 5; i++) {
        const i1 = (i + 1) % 5, i2 = (i + 2) % 5;
        stLo[j + i] ^= (~bcLo[i1]) & bcLo[i2];
        stHi[j + i] ^= (~bcHi[i1]) & bcHi[i2];
      }
    }
    stLo[0] ^= KECCAK_RC_LO[round];
    stHi[0] ^= KECCAK_RC_HI[round];
  }
}

export function keccak256Bytes(input) {
  const data = typeof input === 'string' ? encodeUtf8(input) : input;
  const rate = 136; // 1088 bits for Keccak-256
  const stLo = new Uint32Array(25);
  const stHi = new Uint32Array(25);
  const block = new Uint8Array(rate);
  let off = 0;
  while (off + rate <= data.length) {
    for (let i = 0; i < rate; i += 8) {
      const lane = i >> 3;
      const p = off + i;
      stLo[lane] ^= data[p] | (data[p + 1] << 8) | (data[p + 2] << 16) | (data[p + 3] << 24);
      stHi[lane] ^= data[p + 4] | (data[p + 5] << 8) | (data[p + 6] << 16) | (data[p + 7] << 24);
    }
    keccakF1600(stLo, stHi);
    off += rate;
  }
  const rem = data.length - off;
  block.set(data.subarray(off), 0);
  block[rem] = 0x01;
  block[rate - 1] |= 0x80;
  for (let i = 0; i < rate; i += 8) {
    const lane = i >> 3;
    stLo[lane] ^= block[i] | (block[i + 1] << 8) | (block[i + 2] << 16) | (block[i + 3] << 24);
    stHi[lane] ^= block[i + 4] | (block[i + 5] << 8) | (block[i + 6] << 16) | (block[i + 7] << 24);
  }
  keccakF1600(stLo, stHi);
  const out = new Uint8Array(32);
  for (let i = 0; i < 4; i++) {
    const lo = stLo[i], hi = stHi[i];
    const p = i << 3;
    out[p] = lo & 0xff; out[p + 1] = (lo >>> 8) & 0xff; out[p + 2] = (lo >>> 16) & 0xff; out[p + 3] = (lo >>> 24) & 0xff;
    out[p + 4] = hi & 0xff; out[p + 5] = (hi >>> 8) & 0xff; out[p + 6] = (hi >>> 16) & 0xff; out[p + 7] = (hi >>> 24) & 0xff;
  }
  return out;
}

const HEX_LUT = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

export function keccak256Hex(input) {
  const bytes = keccak256Bytes(input);
  let hex = '0x';
  for (let i = 0; i < bytes.length; i++) hex += HEX_LUT[bytes[i]];
  return hex;
}

// ============================================================================
// Base64url, JCS Canonical JSON, HMAC-SHA256 Challenge Binding
// ============================================================================
const B64_CHUNK = 8192;
export function toBase64UrlBytes(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += B64_CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + B64_CHUNK));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function toBase64UrlUtf8(str) {
  return toBase64UrlBytes(encodeUtf8(str));
}

export function fromBase64UrlUtf8(b64u) {
  if (typeof b64u !== 'string' || !b64u || b64u.length > MAX_MPP_CREDENTIAL_BYTES) return null;
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(b64u)) return null;
  const std = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = std.length % 4 ? '='.repeat(4 - (std.length % 4)) : '';
  try {
    const bin = atob(std + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return decodeUtf8(bytes);
  } catch {
    return null;
  }
}

/** RFC 8785 JCS deterministic JSON serialization (sorted object keys recursively). */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Single-slot isolate cache for the active resolved HMAC-SHA256 CryptoKey (drops rotated secrets immediately; IoContext-safe).
let cachedHmac = null;
async function getMppHmacKey(secretKey) {
  if (cachedHmac && cachedHmac.secret === secretKey) return cachedHmac.key;
  const key = await crypto.subtle.importKey('raw', encodeUtf8(secretKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  cachedHmac = { secret: secretKey, key };
  return key;
}

/**
 * Computes mppx-compatible HMAC-SHA256 challenge ID:
 * `realm|method|intent|request|expires|digest|[header|]opaque`
 */
export async function computeMppChallengeId({ realm, method, intent, requestB64, expires = '', digest = '', header, opaque = '' }, secretKey) {
  const slots = [realm, method, intent, requestB64, expires || '', digest || ''];
  if (header !== undefined && header !== '') slots.push(header);
  slots.push(opaque || '');
  const input = encodeUtf8(slots.join('|'));
  const key = await getMppHmacKey(secretKey);
  const mac = await crypto.subtle.sign('HMAC', key, input);
  return toBase64UrlBytes(new Uint8Array(mac));
}

function sanitizeHeaderDesc(str) {
  return String(str || '')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

function randomNonceB64Url() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toBase64UrlBytes(bytes);
}

/**
 * Generates an RFC 9110 `WWW-Authenticate: Payment ...` Challenge header for Tempo Mainnet USDC.e.
 * Returns null if `env?.MPP_SECRET_KEY` is not configured (fail closed).
 */
export async function buildMppChallengeHeader(spec, origin, env, payToBase) {
  const secretKey = String(env?.MPP_SECRET_KEY || '').trim();
  if (!secretKey || !payToBase) return null;
  const realm = new URL(origin).hostname;
  const currency = String(env?.MPP_TEMPO_CURRENCY || TEMPO_USDC_ASSET).trim();
  const chainId = Number(env?.MPP_TEMPO_CHAIN_ID || TEMPO_CHAIN_ID);
  const requestObj = {
    amount: String(spec.amountAtomic),
    currency,
    methodDetails: { chainId },
    recipient: payToBase,
  };
  const requestB64 = toBase64UrlUtf8(canonicalJson(requestObj));
  const expires = new Date(Date.now() + MPP_CHALLENGE_TTL_MS).toISOString();
  const opaque = toBase64UrlUtf8(canonicalJson({ _mpp_nonce: randomNonceB64Url(), route: spec.path }));
  const id = await computeMppChallengeId({
    realm, method: 'tempo', intent: 'charge', requestB64, expires, digest: '', opaque,
  }, secretKey);
  const desc = sanitizeHeaderDesc(spec.description || spec.summary || spec.id);
  return `Payment id="${id}", realm="${realm}", method="tempo", intent="charge", request="${requestB64}", description="${desc}", expires="${expires}", opaque="${opaque}"`;
}

/**
 * Extracts raw base64url Payment credential token from Payment-Authorization or Authorization header.
 * Explicitly flags malformed `Payment ...` headers so callers never silently fall back to unsigned quotes.
 */
export function extractMppCredentialHeader(request) {
  for (const name of ['payment-authorization', 'authorization']) {
    const val = request.headers.get(name);
    if (!val) continue;
    if (!/^\s*Payment(?:\s|$)/i.test(val)) continue;
    const m = /^\s*Payment\s+([A-Za-z0-9_-]+={0,2})\s*$/i.exec(val);
    if (m) return { token: m[1], headerName: name, malformed: false };
    return { token: '', headerName: name, malformed: true };
  }
  return null;
}

/** Verifies MPP attribution memo (32-byte hex) binds serverId (realm) and challengeId. */
export function verifyMppAttributionMemo(memoHex, realm, challengeId) {
  if (typeof memoHex !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(memoHex)) return false;
  const low = memoHex.toLowerCase();
  if (low.slice(0, 10) !== MPP_ATTRIBUTION_TAG) return false;
  if (Number.parseInt(low.slice(10, 12), 16) !== MPP_ATTRIBUTION_VERSION) return false;
  const expectedServer = keccak256Hex(realm).slice(2, 22); // 10 bytes
  if (low.slice(12, 32) !== expectedServer) return false;
  const expectedNonce = keccak256Hex(challengeId).slice(2, 16); // 7 bytes
  return low.slice(52, 66) === expectedNonce;
}

/** Encodes a Tempo MPP attribution memo (used in tests & diagnostics). */
export function encodeMppAttributionMemo(realm, challengeId, clientId = '') {
  const serverHex = keccak256Hex(realm).slice(2, 22);
  const clientHex = clientId ? keccak256Hex(clientId).slice(2, 22) : '0'.repeat(20);
  const nonceHex = keccak256Hex(challengeId).slice(2, 16);
  return `${MPP_ATTRIBUTION_TAG}01${serverHex}${clientHex}${nonceHex}`;
}

export function encodeMppReceiptHeader({ method = 'tempo', reference, status = 'success', timestamp = new Date().toISOString() }) {
  return toBase64UrlUtf8(canonicalJson({ method, reference, status, timestamp }));
}

// ============================================================================
// Tempo JSON-RPC Settlement & Receipt Verification (Bounded + Fail-Closed)
// ============================================================================
const CLIENT_RPC_REJECT_RE = /invalid transaction|nonce too low|insufficient funds|intrinsic gas|execution reverted|invalid sender|underpriced|invalid rlp|oversized data|already known|bad instruction|chain id/i;

function isDefinitiveClientRpcError(rpcError) {
  if (!rpcError || typeof rpcError !== 'object') return false;
  const code = Number(rpcError.code);
  // Server/rate-limit/internal JSON-RPC codes are NEVER definitive client rejections
  if (code === -32603 || code === -32005 || code === -32004 || code === -32002) return false;
  return CLIENT_RPC_REJECT_RE.test(String(rpcError.message || ''));
}

async function tempoRpc(rpcUrl, method, params, fetchImpl = fetch, timeoutMs = TEMPO_RPC_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(250, timeoutMs));
  try {
    const res = await fetchImpl(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      redirect: 'manual',
      signal: controller.signal,
    });
    if (res.status !== 200 || res.redirected || res.headers.has('content-range') ||
        res.headers.get('cf-mitigated') === 'challenge') {
      res.body?.cancel?.().catch(() => {});
      return { ok: false, status: res.status || 502, error: `tempo_rpc_http_${res.status || 502}` };
    }
    const text = await readBoundedText(res, MAX_TEMPO_RPC_BYTES, true);
    if (!text) return { ok: false, status: 502, error: 'tempo_rpc_oversized_or_empty' };
    let data;
    try { data = JSON.parse(text); } catch { return { ok: false, status: 502, error: 'tempo_rpc_invalid_json' }; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, status: 502, error: 'tempo_rpc_invalid_envelope' };
    }
    if (data.error) return { ok: false, status: 200, rpcError: data.error, error: data.error.message || 'tempo_rpc_error' };
    return { ok: true, status: 200, result: data.result };
  } catch (err) {
    return { ok: false, status: 0, error: err?.name === 'AbortError' ? 'tempo_rpc_timeout' : 'tempo_rpc_network_error' };
  } finally {
    clearTimeout(timer);
  }
}

function topicAddress(topic) {
  if (typeof topic !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(topic)) return '';
  return '0x' + topic.slice(26).toLowerCase();
}

function parseLogAmount(dataHex) {
  if (typeof dataHex !== 'string' || !/^0x[0-9a-fA-F]{64,}$/.test(dataHex)) return null;
  try { return BigInt('0x' + dataHex.slice(2, 66)); } catch { return null; }
}

/**
 * Two-pass TIP-20 receipt verification:
 * Pass 1: Inspect all non-removed `TransferWithMemo` logs matching currency/recipient/minAmount.
 *         Reject immediately if ANY carries a foreign MPP attribution memo (prevents companion Transfer bypass).
 * Pass 2: If `requireBoundMemo` is false (pull mode), accept matching non-removed `Transfer` log.
 */
export function verifyTempoReceipt(receipt, { currency, recipient, minAmount, realm, challengeId, requireBoundMemo, expectedTxHash = null }) {
  if (!receipt || typeof receipt !== 'object') return { ok: false, reason: 'missing_receipt' };
  if (receipt.status !== '0x1') return { ok: false, reason: 'transaction_reverted' };
  if (expectedTxHash && String(receipt.transactionHash || '').toLowerCase() !== expectedTxHash.toLowerCase()) {
    return { ok: false, reason: 'receipt_hash_mismatch' };
  }
  const logs = Array.isArray(receipt.logs) ? receipt.logs : [];
  const wantCurrency = currency.toLowerCase();
  const wantRecipient = recipient.toLowerCase();
  const wantAmount = BigInt(minAmount);

  let matchedBoundMemo = null;
  let matchedPlainMemo = null;
  let matchedPlainTransfer = null;

  for (const log of logs) {
    if (!log || log.removed === true) continue;
    if (String(log.address || '').toLowerCase() !== wantCurrency) continue;
    const topics = Array.isArray(log.topics) ? log.topics : [];
    const t0 = String(topics[0] || '').toLowerCase();
    if (t0 !== TRANSFER_TOPIC0 && t0 !== TRANSFER_WITH_MEMO_TOPIC0) continue;
    const to = topicAddress(topics[2]);
    if (to !== wantRecipient) continue;
    const amount = parseLogAmount(log.data);
    if (amount === null || amount < wantAmount) continue;

    const match = {
      ok: true,
      txHash: receipt.transactionHash,
      from: topicAddress(topics[1]) || receipt.from || null,
      amount: amount.toString(),
    };

    if (t0 === TRANSFER_WITH_MEMO_TOPIC0) {
      const memo = topics[3];
      if (verifyMppAttributionMemo(memo, realm, challengeId)) {
        matchedBoundMemo = match;
      } else if (typeof memo === 'string' && memo.toLowerCase().startsWith(MPP_ATTRIBUTION_TAG)) {
        // Explicit MPP attribution memo bound to a DIFFERENT realm or challengeId — reject whole receipt!
        return { ok: false, reason: 'foreign_challenge_memo' };
      } else if (!matchedPlainMemo) {
        matchedPlainMemo = match;
      }
    } else if (!matchedPlainTransfer) {
      matchedPlainTransfer = match;
    }
  }

  if (matchedBoundMemo) return matchedBoundMemo;
  if (requireBoundMemo) return { ok: false, reason: 'missing_bound_transfer_with_memo' };
  if (matchedPlainMemo) return matchedPlainMemo;
  if (matchedPlainTransfer) return matchedPlainTransfer;
  return { ok: false, reason: 'missing_matching_transfer' };
}

/** Fail-closed replay check: throws/returns error on KV failure instead of allowing replay. */
async function checkReplayState(env, keys) {
  for (const k of keys) {
    if (inFlightReplayKeys.has(k) || seenReplayKeys.has(k)) {
      return { ok: true, replayed: true };
    }
  }
  if (env?.MPP_REPLAY_KV) {
    for (const k of keys) {
      try {
        const hit = await env.MPP_REPLAY_KV.get(k);
        if (hit !== null) {
          recordLocalReplay(k);
          return { ok: true, replayed: true };
        }
      } catch {
        return { ok: false, reason: 'replay_store_unavailable' };
      }
    }
  }
  return { ok: true, replayed: false };
}

async function persistReplayKeys(env, keys, meta = '1') {
  for (const k of keys) recordLocalReplay(k);
  if (!env?.MPP_REPLAY_KV) return true;
  let allOk = true;
  for (const k of keys) {
    try {
      await env.MPP_REPLAY_KV.put(k, meta, { expirationTtl: MPP_REPLAY_TTL_SEC });
    } catch {
      allOk = false;
    }
  }
  return allOk;
}

/**
 * Validates an incoming `Authorization: Payment <token>` Credential BEFORE engine execution.
 * - Verifies HMAC challenge ID, expiry, realm, amount, currency, recipient, chainId, and opaque route binding
 * - Synchronously reserves in-flight lock + fail-closed KV replay check
 * - For `hash` (push) mode: verifies confirmed on-chain receipt + attribution memo BEFORE running engine
 * - For `transaction` (pull) mode: verifies raw tx bytes reference exact currency + recipient before running engine
 */
export async function verifyMppCredentialPreFlight(rawToken, spec, origin, env, payToBase, fetchImpl = fetch) {
  const secretKey = String(env?.MPP_SECRET_KEY || '').trim();
  if (!secretKey) return { ok: false, status: 503, reason: 'mpp_not_configured' };

  const decoded = fromBase64UrlUtf8(rawToken);
  if (!decoded) return { ok: false, status: 402, reason: 'invalid_base64url_credential' };

  let cred;
  try { cred = JSON.parse(decoded); } catch { return { ok: false, status: 402, reason: 'invalid_json_credential' }; }
  if (hasRepeatedJsonKeys(decoded)) return { ok: false, status: 402, reason: 'duplicate_json_keys' };
  if (!cred || typeof cred !== 'object' || Array.isArray(cred)) return { ok: false, status: 402, reason: 'invalid_credential_shape' };

  const ch = cred.challenge;
  const payload = cred.payload;
  if (!ch || typeof ch !== 'object' || Array.isArray(ch)) return { ok: false, status: 402, reason: 'missing_challenge' };
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { ok: false, status: 402, reason: 'missing_payload' };

  const expectedRealm = new URL(origin).hostname;
  if (ch.method !== 'tempo' || ch.intent !== 'charge') return { ok: false, status: 402, reason: 'unsupported_mpp_method_or_intent' };
  if (ch.realm !== expectedRealm) return { ok: false, status: 402, reason: 'challenge_realm_mismatch' };
  if (typeof ch.id !== 'string' || !ch.id || ch.id.length > 128) return { ok: false, status: 402, reason: 'invalid_challenge_id' };

  const expMs = Date.parse(ch.expires || '');
  if (!Number.isFinite(expMs) || expMs <= Date.now()) return { ok: false, status: 402, reason: 'challenge_expired' };

  let requestB64;
  let reqObj;
  if (typeof ch.request === 'string') {
    requestB64 = ch.request;
    const reqJson = fromBase64UrlUtf8(ch.request);
    if (!reqJson) return { ok: false, status: 402, reason: 'invalid_challenge_request_encoding' };
    try { reqObj = JSON.parse(reqJson); } catch { return { ok: false, status: 402, reason: 'invalid_challenge_request_json' }; }
    if (hasRepeatedJsonKeys(reqJson)) return { ok: false, status: 402, reason: 'duplicate_json_keys' };
  } else if (ch.request && typeof ch.request === 'object' && !Array.isArray(ch.request)) {
    reqObj = ch.request;
    requestB64 = toBase64UrlUtf8(canonicalJson(reqObj));
  } else {
    return { ok: false, status: 402, reason: 'missing_challenge_request' };
  }

  // Support both wire base64url string and decoded object form for ch.opaque
  let opaqueB64 = '';
  let opaqueObj = null;
  if (typeof ch.opaque === 'string' && ch.opaque.trim()) {
    opaqueB64 = ch.opaque;
    const opStr = fromBase64UrlUtf8(ch.opaque);
    if (!opStr) return { ok: false, status: 402, reason: 'invalid_challenge_opaque' };
    try { opaqueObj = JSON.parse(opStr); } catch { return { ok: false, status: 402, reason: 'invalid_challenge_opaque' }; }
    if (hasRepeatedJsonKeys(opStr)) return { ok: false, status: 402, reason: 'invalid_challenge_opaque' };
    if (!opaqueObj || typeof opaqueObj !== 'object' || Array.isArray(opaqueObj)) return { ok: false, status: 402, reason: 'invalid_challenge_opaque' };
  } else if (ch.opaque && typeof ch.opaque === 'object' && !Array.isArray(ch.opaque)) {
    opaqueObj = ch.opaque;
    opaqueB64 = toBase64UrlUtf8(canonicalJson(ch.opaque));
  } else if (ch.opaque !== undefined && ch.opaque !== null && !(typeof ch.opaque === 'string' && !ch.opaque.trim())) {
    return { ok: false, status: 402, reason: 'invalid_challenge_opaque' };
  }

  const expectedId = await computeMppChallengeId({
    realm: ch.realm,
    method: ch.method,
    intent: ch.intent,
    requestB64,
    expires: ch.expires || '',
    digest: ch.digest || '',
    header: ch.header,
    opaque: opaqueB64,
  }, secretKey);
  if (!constantTimeEqual(ch.id, expectedId)) return { ok: false, status: 402, reason: 'challenge_hmac_mismatch' };

  const wantCurrency = String(env?.MPP_TEMPO_CURRENCY || TEMPO_USDC_ASSET).trim();
  const wantChainId = Number(env?.MPP_TEMPO_CHAIN_ID || TEMPO_CHAIN_ID);
  if (String(reqObj.amount || '') !== String(spec.amountAtomic)) return { ok: false, status: 402, reason: 'amount_mismatch' };
  if (String(reqObj.currency || '').toLowerCase() !== wantCurrency.toLowerCase()) return { ok: false, status: 402, reason: 'currency_mismatch' };
  if (String(reqObj.recipient || '').toLowerCase() !== payToBase.toLowerCase()) return { ok: false, status: 402, reason: 'recipient_mismatch' };
  const reqChainId = reqObj.methodDetails?.chainId ?? reqObj.chainId;
  if (reqChainId !== undefined && Number(reqChainId) !== wantChainId) return { ok: false, status: 402, reason: 'chain_id_mismatch' };

  if (opaqueObj?.route && opaqueObj.route !== spec.path) {
    return { ok: false, status: 402, reason: 'challenge_route_mismatch' };
  }

  if (payload.type === 'transaction') {
    if (typeof payload.signature !== 'string' || !/^0x[0-9a-fA-F]{128,32768}$/.test(payload.signature)) {
      return { ok: false, status: 402, reason: 'invalid_signed_transaction' };
    }
    // Pre-flight target sanity check: signed TIP-20 transfer tx must contain both currency & recipient 20-byte addresses
    const sigLow = payload.signature.toLowerCase();
    const curBytes = wantCurrency.toLowerCase().slice(2);
    const recBytes = payToBase.toLowerCase().slice(2);
    if (!sigLow.includes(curBytes) || !sigLow.includes(recBytes)) {
      return { ok: false, status: 402, reason: 'invalid_transaction_target' };
    }
  } else if (payload.type === 'hash') {
    if (typeof payload.hash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(payload.hash)) {
      return { ok: false, status: 402, reason: 'invalid_transaction_hash' };
    }
  } else {
    return { ok: false, status: 402, reason: 'unsupported_credential_payload_type' };
  }

  const replayKeys = [`mpp:id:${ch.id}`];
  if (payload.type === 'hash') replayKeys.push(`mpp:tx:${payload.hash.toLowerCase()}`);

  // Synchronous in-flight check BEFORE any async await (closes same-isolate TOCTOU race)
  for (const k of replayKeys) {
    if (inFlightReplayKeys.has(k) || seenReplayKeys.has(k)) {
      return { ok: false, status: 402, reason: 'credential_replayed' };
    }
  }
  for (const k of replayKeys) inFlightReplayKeys.add(k);

  // Query durable KV store (fail closed on KV outage!)
  if (env?.MPP_REPLAY_KV) {
    for (const k of replayKeys) {
      try {
        const hit = await env.MPP_REPLAY_KV.get(k);
        if (hit !== null) {
          recordLocalReplay(k);
          for (const rk of replayKeys) inFlightReplayKeys.delete(rk);
          return { ok: false, status: 402, reason: 'credential_replayed' };
        }
      } catch {
        for (const rk of replayKeys) inFlightReplayKeys.delete(rk);
        return { ok: false, status: 503, reason: 'replay_store_unavailable' };
      }
    }
  }

  const rpcUrl = String(env?.MPP_TEMPO_RPC_URL || TEMPO_RPC_URL).trim();

  // For push (`hash`) mode, verify confirmed on-chain receipt + attribution memo BEFORE running paid engine!
  let preVerifiedPush = null;
  if (payload.type === 'hash') {
    const txHash = payload.hash.toLowerCase();
    const recRes = await tempoRpc(rpcUrl, 'eth_getTransactionReceipt', [txHash], fetchImpl);
    if (!recRes.ok) {
      for (const rk of replayKeys) inFlightReplayKeys.delete(rk);
      return { ok: false, status: 503, reason: recRes.error || 'receipt_lookup_failed' };
    }
    if (!recRes.result) {
      for (const rk of replayKeys) inFlightReplayKeys.delete(rk);
      return { ok: false, status: 402, reason: 'transaction_not_confirmed' };
    }
    const check = verifyTempoReceipt(recRes.result, {
      currency: wantCurrency,
      recipient: payToBase,
      minAmount: String(spec.amountAtomic),
      realm: expectedRealm,
      challengeId: ch.id,
      requireBoundMemo: true,
      expectedTxHash: txHash,
    });
    if (!check.ok) {
      for (const rk of replayKeys) inFlightReplayKeys.delete(rk);
      return { ok: false, status: 402, reason: check.reason };
    }
    preVerifiedPush = {
      txHash: String(check.txHash || txHash).toLowerCase(),
      payer: check.from || (typeof cred.source === 'string' ? cred.source : null),
      amount: check.amount,
    };
  }

  return {
    ok: true,
    challenge: ch,
    payload,
    source: typeof cred.source === 'string' ? cred.source : null,
    currency: wantCurrency,
    recipient: payToBase,
    amount: String(spec.amountAtomic),
    realm: expectedRealm,
    rpcUrl,
    inFlightKeys: replayKeys,
    preVerifiedPush,
  };
}

/**
 * Settles a pre-verified MPP Tempo Credential AFTER the decision engine has produced a complete result.
 * - `transaction` (pull): broadcasts via `eth_sendRawTransactionSync` (fallback `eth_sendRawTransaction` + poll)
 * - `hash` (push): commits replay lock for already-verified on-chain receipt (fail-closed on KV write failure)
 */
export async function settleMppCredential(verified, env, fetchImpl = fetch) {
  const { challenge, payload, currency, recipient, amount, realm, rpcUrl, preVerifiedPush } = verified;
  const idKey = `mpp:id:${challenge.id}`;

  try {
    if (payload.type === 'hash' && preVerifiedPush) {
      const finalTx = preVerifiedPush.txHash;
      const txKey = `mpp:tx:${finalTx}`;
      const persisted = await persistReplayKeys(env, [idKey, txKey], JSON.stringify({ tx: finalTx, at: new Date().toISOString() }));
      if (!persisted) {
        return { ok: false, status: 503, reason: 'replay_store_write_failed' };
      }
      const timestamp = new Date().toISOString();
      return {
        ok: true,
        txHash: finalTx,
        payer: preVerifiedPush.payer,
        amount: preVerifiedPush.amount,
        timestamp,
        receiptHeader: encodeMppReceiptHeader({ method: 'tempo', reference: finalTx, status: 'success', timestamp }),
      };
    }

    // Pull (`transaction`) mode: broadcast now that engine succeeded
    let receipt = null;
    let txHash = null;

    const syncRes = await tempoRpc(rpcUrl, 'eth_sendRawTransactionSync', [payload.signature], fetchImpl);
    if (syncRes.ok && syncRes.result && typeof syncRes.result === 'object' && syncRes.result.transactionHash) {
      receipt = syncRes.result;
      txHash = receipt.transactionHash;
    } else if (!syncRes.ok && syncRes.rpcError && (Number(syncRes.rpcError.code) === -32601 || /method not found|unsupported/i.test(String(syncRes.rpcError.message || '')))) {
      const sendRes = await tempoRpc(rpcUrl, 'eth_sendRawTransaction', [payload.signature], fetchImpl);
      if (!sendRes.ok || typeof sendRes.result !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(sendRes.result)) {
        const isClientErr = isDefinitiveClientRpcError(sendRes.rpcError);
        if (isClientErr) recordLocalReplay(idKey); // Burn challenge ID on definitive client error to prevent spam
        return { ok: false, status: isClientErr ? 402 : 502, reason: sendRes.error || 'broadcast_failed' };
      }
      txHash = sendRes.result;
      const pollDeadline = Date.now() + 18_000;
      for (let i = 0; i < TEMPO_POLL_MAX_ATTEMPTS; i++) {
        const remMs = pollDeadline - Date.now();
        if (remMs <= 250) break;
        const recRes = await tempoRpc(rpcUrl, 'eth_getTransactionReceipt', [txHash], fetchImpl, Math.min(TEMPO_RPC_TIMEOUT_MS, remMs));
        if (recRes.ok && recRes.result && typeof recRes.result === 'object') {
          receipt = recRes.result;
          break;
        }
        if (pollDeadline - Date.now() <= TEMPO_POLL_INTERVAL_MS) break;
        await new Promise((r) => setTimeout(r, TEMPO_POLL_INTERVAL_MS));
      }
      if (!receipt) return { ok: false, status: 502, reason: 'settlement_confirmation_timeout', txHash };
    } else {
      const isClientErr = isDefinitiveClientRpcError(syncRes.rpcError);
      if (isClientErr) recordLocalReplay(idKey); // Burn challenge ID on definitive client error to prevent spam
      return { ok: false, status: isClientErr ? 402 : 502, reason: syncRes.error || 'broadcast_failed' };
    }

    const check = verifyTempoReceipt(receipt, {
      currency,
      recipient,
      minAmount: amount,
      realm,
      challengeId: challenge.id,
      requireBoundMemo: false,
    });
    if (!check.ok) {
      recordLocalReplay(idKey);
      return { ok: false, status: 402, reason: check.reason, txHash };
    }

    const finalTx = String(check.txHash || txHash).toLowerCase();
    const txKey = `mpp:tx:${finalTx}`;
    const replayCheck = await checkReplayState(env, [txKey]);
    if (!replayCheck.ok) return { ok: false, status: 502, reason: replayCheck.reason };
    if (replayCheck.replayed) return { ok: false, status: 402, reason: 'transaction_already_used' };

    const persisted = await persistReplayKeys(env, [idKey, txKey], JSON.stringify({ tx: finalTx, at: new Date().toISOString() }));
    if (!persisted) {
      return { ok: false, status: 503, reason: 'replay_store_write_failed', txHash: finalTx };
    }

    const timestamp = new Date().toISOString();
    return {
      ok: true,
      txHash: finalTx,
      payer: check.from || verified.source || null,
      amount: check.amount,
      timestamp,
      receiptHeader: encodeMppReceiptHeader({ method: 'tempo', reference: finalTx, status: 'success', timestamp }),
    };
  } finally {
    releaseMppInFlight(verified);
  }
}
