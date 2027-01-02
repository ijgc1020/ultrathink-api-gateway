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
import { encodeUtf8, readBoundedText } from './utils.js';
import { hasRepeatedJsonKeys } from './site_inputs.js';

export const TEMPO_CHAIN_ID = 4217;
export const TEMPO_RPC_URL = 'https://rpc.tempo.xyz';
export const TEMPO_USDC_ASSET = '0x20C000000000000000000000b9537d11c60E8b50';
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

const KECCAK_BC_LO = new Uint32Array(5);
const KECCAK_BC_HI = new Uint32Array(5);
const KECCAK_ST_LO = new Uint32Array(25);
const KECCAK_ST_HI = new Uint32Array(25);
const KECCAK_BLOCK = new Uint8Array(136);

function keccakF1600(stLo, stHi) {
  const bcLo = KECCAK_BC_LO;
  const bcHi = KECCAK_BC_HI;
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
  const stLo = KECCAK_ST_LO;
  const stHi = KECCAK_ST_HI;
  const block = KECCAK_BLOCK;
  stLo.fill(0);
  stHi.fill(0);
  block.fill(0);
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

const FATAL_UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });

export function fromBase64UrlUtf8(b64u) {
  if (typeof b64u !== 'string' || !b64u || b64u.length > MAX_MPP_CREDENTIAL_BYTES) return null;
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(b64u)) return null;
  const std = b64u.replace(/-/g, '+').replace(/_/g, '/');
  if (std.replace(/=+$/, '').length % 4 === 1) return null;
  const pad = std.length % 4 ? '='.repeat(4 - (std.length % 4)) : '';
  try {
    const bin = atob(std + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return FATAL_UTF8_DECODER.decode(bytes);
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

const MPP_CHALLENGE_STATIC_CACHE = new Map();
function getMppChallengeStatic(spec, origin, payToBase, currency, chainId) {
  const rawDesc = spec.description || spec.summary || spec.id || '';
  const key = `${spec.path}|${spec.amountAtomic}|${rawDesc}|${origin}|${payToBase}|${currency}|${chainId}`;
  let hit = MPP_CHALLENGE_STATIC_CACHE.get(key);
  if (hit) return hit;
  const realm = new URL(origin).hostname;
  const requestB64 = toBase64UrlUtf8(canonicalJson({
    amount: String(spec.amountAtomic),
    currency,
    methodDetails: { chainId },
    recipient: payToBase,
  }));
  const desc = sanitizeHeaderDesc(rawDesc);
  const middle = `", realm="${realm}", method="tempo", intent="charge", request="${requestB64}", description="${desc}", expires="`;
  const hmacPrefix = `${realm}|tempo|charge|${requestB64}|`;
  const routeJson = JSON.stringify(spec.path);
  hit = { realm, requestB64, middle, hmacPrefix, routeJson };
  if (MPP_CHALLENGE_STATIC_CACHE.size >= 64) {
    MPP_CHALLENGE_STATIC_CACHE.delete(MPP_CHALLENGE_STATIC_CACHE.keys().next().value);
  }
  MPP_CHALLENGE_STATIC_CACHE.set(key, hit);
  return hit;
}

/**
 * Generates an RFC 9110 `WWW-Authenticate: Payment ...` Challenge header for Tempo Mainnet USDC.e.
 * Returns null if `env?.MPP_SECRET_KEY` is not configured (fail closed).
 */
export async function buildMppChallengeHeader(spec, origin, env, payToBase) {
  const secretKey = String(env?.MPP_SECRET_KEY || '').trim();
  if (!secretKey || !payToBase) return null;
  const currency = String(env?.MPP_TEMPO_CURRENCY || TEMPO_USDC_ASSET).trim();
  const chainId = Number(env?.MPP_TEMPO_CHAIN_ID || TEMPO_CHAIN_ID);
  const st = getMppChallengeStatic(spec, origin, payToBase, currency, chainId);
  const expires = new Date(Date.now() + MPP_CHALLENGE_TTL_MS).toISOString();
  const opaque = toBase64UrlUtf8(`{"_mpp_nonce":"${randomNonceB64Url()}","route":${st.routeJson}}`);
  const key = await getMppHmacKey(secretKey);
  const mac = await crypto.subtle.sign('HMAC', key, encodeUtf8(`${st.hmacPrefix}${expires}||${opaque}`));
  const id = toBase64UrlBytes(new Uint8Array(mac));
  return `Payment id="${id}${st.middle}${expires}", opaque="${opaque}"`;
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
// Bounded Canonical RLP Decoder & EIP-2718 / Tempo TIP-20 Pre-Flight Verifier
// ============================================================================
const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const SECP256K1_HALF_N = SECP256K1_N >> 1n;
const MAX_RLP_DEPTH = 6;

const HEX_NIBBLE = new Int8Array(128).fill(-1);
for (let i = 0; i < 10; i++) HEX_NIBBLE[48 + i] = i;
for (let i = 0; i < 6; i++) { HEX_NIBBLE[65 + i] = 10 + i; HEX_NIBBLE[97 + i] = 10 + i; }

function hexToBytes(hex) {
  const start = hex.charCodeAt(0) === 48 && (hex.charCodeAt(1) === 120 || hex.charCodeAt(1) === 88) ? 2 : 0;
  const len = hex.length - start;
  if (!len || (len & 1) !== 0) return null;
  const out = new Uint8Array(len >> 1);
  for (let i = 0, p = start; i < out.length; i++, p += 2) {
    const c1 = hex.charCodeAt(p);
    const c2 = hex.charCodeAt(p + 1);
    if (c1 >= 128 || c2 >= 128) return null;
    const hi = HEX_NIBBLE[c1];
    const lo = HEX_NIBBLE[c2];
    if ((hi | lo) < 0) return null;
    out[i] = (hi << 4) | lo;
  }
  return out;
}

function bytesToHexLower(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += HEX_LUT[bytes[i]];
  return out;
}

function bytesToBigInt(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  let n = 0n;
  for (let i = 0; i < bytes.length; i++) n = (n << 8n) | BigInt(bytes[i]);
  return n;
}

function rlpCanonicalUint(node) {
  if (!(node instanceof Uint8Array)) return null;
  if (node.length > 1 && node[0] === 0) return null; // non-canonical leading zero
  if (node.length === 1 && node[0] === 0) return null; // integer 0 must be empty bytes in RLP
  if (node.length > 32) return null;
  return bytesToBigInt(node);
}

function decodeRlpNode(bytes, offset, depth) {
  if (depth > MAX_RLP_DEPTH || offset >= bytes.length) return null;
  const b = bytes[offset];
  if (b <= 0x7f) {
    return { val: bytes.subarray(offset, offset + 1), next: offset + 1 };
  }
  if (b <= 0xb7) {
    const len = b - 0x80;
    const start = offset + 1;
    const end = start + len;
    if (end > bytes.length) return null;
    if (len === 1 && bytes[start] < 0x80) return null;
    return { val: bytes.subarray(start, end), next: end };
  }
  if (b <= 0xbf) {
    const lenOfLen = b - 0xb7;
    if (lenOfLen > 4 || offset + 1 + lenOfLen > bytes.length || bytes[offset + 1] === 0) return null;
    let len = 0;
    for (let i = 0; i < lenOfLen; i++) len = len * 256 + bytes[offset + 1 + i];
    if (len < 56 || offset + 1 + lenOfLen + len > bytes.length) return null;
    const start = offset + 1 + lenOfLen;
    return { val: bytes.subarray(start, start + len), next: start + len };
  }
  let start;
  let end;
  if (b <= 0xf7) {
    const len = b - 0xc0;
    start = offset + 1;
    end = start + len;
    if (end > bytes.length) return null;
  } else {
    const lenOfLen = b - 0xf7;
    if (lenOfLen > 4 || offset + 1 + lenOfLen > bytes.length || bytes[offset + 1] === 0) return null;
    let len = 0;
    for (let i = 0; i < lenOfLen; i++) len = len * 256 + bytes[offset + 1 + i];
    if (len < 56 || offset + 1 + lenOfLen + len > bytes.length) return null;
    start = offset + 1 + lenOfLen;
    end = start + len;
  }
  const list = [];
  let pos = start;
  while (pos < end) {
    const item = decodeRlpNode(bytes, pos, depth + 1);
    if (!item || item.next > end) return null;
    list.push(item.val);
    pos = item.next;
  }
  return pos === end ? { val: list, next: end } : null;
}

function isCanonicalSecp256k1Pair(r, s) {
  return r !== null && s !== null && r >= 1n && r < SECP256K1_N && s >= 1n && s <= SECP256K1_HALF_N;
}

function matchesTip20TransferCalldata(data, recipientHexLower, minAmountBig, realm = '', challengeId = '') {
  if (!(data instanceof Uint8Array)) return { ok: false, reason: 'invalid_transaction_target' };
  if (data.length < 68) return { ok: false, reason: 'invalid_transaction_target' };
  const sel = bytesToHexLower(data.subarray(0, 4));
  const isTransfer = sel === 'a9059cbb' && data.length === 68;
  const isTransferWithMemo = sel === '95777d59' && data.length === 100;
  if (!isTransfer && !isTransferWithMemo) return { ok: false, reason: 'invalid_transaction_target' };
  // ABI address occupies bytes [4..36): first 12 bytes must be zero
  for (let i = 4; i < 16; i++) if (data[i] !== 0) return { ok: false, reason: 'invalid_transaction_target' };
  if (bytesToHexLower(data.subarray(16, 36)) !== recipientHexLower) return { ok: false, reason: 'invalid_transaction_target' };
  const amt = bytesToBigInt(data.subarray(36, 68));
  if (amt === null || amt < minAmountBig) return { ok: false, reason: 'invalid_transaction_target' };
  if (isTransferWithMemo && realm && challengeId) {
    const memoHex = '0x' + bytesToHexLower(data.subarray(68, 100));
    if (memoHex.startsWith(MPP_ATTRIBUTION_TAG) && !verifyMppAttributionMemo(memoHex, realm, challengeId)) {
      return { ok: false, reason: 'foreign_challenge_memo' };
    }
  }
  return { ok: true };
}

/**
 * Strictly parses an EIP-2718 (0x01/0x02/0x04), Tempo AA (0x76), or Legacy EIP-155 signed tx.
 * Validates chainId, non-zero canonical signature (r, s), target `to === currency`, and
 * TIP-20 `transfer` (0xa9059cbb) or `transferWithMemo` (0x95777d59) encoding exact recipient & amount >= atomic.
 */
export function verifySignedTempoTransaction(sigHex, { currency, recipient, minAmount, chainId = TEMPO_CHAIN_ID, realm = '', challengeId = '' }) {
  if (typeof sigHex !== 'string' || !/^0x[0-9a-fA-F]{128,32768}$/.test(sigHex) || (sigHex.length & 1) !== 0) {
    return { ok: false, reason: 'invalid_signed_transaction' };
  }
  const rawBytes = hexToBytes(sigHex);
  if (!rawBytes || rawBytes.length < 64) return { ok: false, reason: 'invalid_signed_transaction' };
  const wantCurrency = currency.replace(/^0x/i, '').toLowerCase();
  const wantRecipient = recipient.replace(/^0x/i, '').toLowerCase();
  const wantMinAmount = BigInt(minAmount);
  const wantChain = BigInt(chainId);
  const txType = rawBytes[0];

  const matchCall = (toNode, dataNode) => {
    if (!(toNode instanceof Uint8Array) || toNode.length !== 20) return { ok: false, reason: 'invalid_transaction_target' };
    if (bytesToHexLower(toNode) !== wantCurrency) return { ok: false, reason: 'invalid_transaction_target' };
    return matchesTip20TransferCalldata(dataNode, wantRecipient, wantMinAmount, realm, challengeId);
  };

  if (txType === 0x02 || txType === 0x01 || txType === 0x04) {
    const decoded = decodeRlpNode(rawBytes, 1, 0);
    if (!decoded || decoded.next !== rawBytes.length || !Array.isArray(decoded.val)) {
      return { ok: false, reason: 'invalid_transaction_rlp' };
    }
    const items = decoded.val;
    const expectedLen = txType === 0x01 ? 11 : txType === 0x02 ? 12 : 13;
    if (items.length !== expectedLen) return { ok: false, reason: 'invalid_transaction_rlp' };
    if (rlpCanonicalUint(items[0]) !== wantChain) return { ok: false, reason: 'invalid_transaction_chain_id' };
    const nonce = rlpCanonicalUint(items[1]);
    if (nonce === null) return { ok: false, reason: 'invalid_transaction_rlp' };
    if (txType === 0x01) {
      const gasPrice = rlpCanonicalUint(items[2]);
      const gasLimit = rlpCanonicalUint(items[3]);
      const val = rlpCanonicalUint(items[5]);
      if (gasPrice === null || gasPrice === 0n || gasLimit === null || gasLimit < 21_000n || val === null || !Array.isArray(items[7])) {
        return { ok: false, reason: 'invalid_transaction_gas_or_fee' };
      }
    } else {
      const maxPrio = rlpCanonicalUint(items[2]);
      const maxFee = rlpCanonicalUint(items[3]);
      const gasLimit = rlpCanonicalUint(items[4]);
      const val = rlpCanonicalUint(items[6]);
      if (maxPrio === null || maxFee === null || maxFee === 0n || maxFee < maxPrio || gasLimit === null || gasLimit < 21_000n || val === null || !Array.isArray(items[8])) {
        return { ok: false, reason: 'invalid_transaction_gas_or_fee' };
      }
    }
    const toIdx = txType === 0x01 ? 4 : 5;
    const dataIdx = txType === 0x01 ? 6 : 7;
    const yp = rlpCanonicalUint(items[expectedLen - 3]);
    const r = rlpCanonicalUint(items[expectedLen - 2]);
    const s = rlpCanonicalUint(items[expectedLen - 1]);
    if (yp === null || yp > 1n || !isCanonicalSecp256k1Pair(r, s)) return { ok: false, reason: 'invalid_transaction_signature' };
    const callRes = matchCall(items[toIdx], items[dataIdx]);
    if (!callRes.ok) return callRes;
    return { ok: true, rawBytes, expectedTxHash: keccak256Hex(rawBytes) };
  }

  if (txType === 0x76) {
    const decoded = decodeRlpNode(rawBytes, 1, 0);
    if (!decoded || decoded.next !== rawBytes.length || !Array.isArray(decoded.val) || decoded.val.length < 13 || decoded.val.length > 20) {
      return { ok: false, reason: 'invalid_transaction_rlp' };
    }
    const items = decoded.val;
    if (rlpCanonicalUint(items[0]) !== wantChain) return { ok: false, reason: 'invalid_transaction_chain_id' };
    const maxPrio = rlpCanonicalUint(items[1]);
    const maxFee = rlpCanonicalUint(items[2]);
    const gasLimit = rlpCanonicalUint(items[3]);
    if (maxPrio === null || maxFee === null || maxFee === 0n || maxFee < maxPrio || gasLimit === null || gasLimit < 21_000n) {
      return { ok: false, reason: 'invalid_transaction_gas_or_fee' };
    }
    const calls = items[4];
    if (!Array.isArray(calls) || !calls.length || calls.length > 16) return { ok: false, reason: 'invalid_transaction_target' };
    const sigNode = items[items.length - 1];
    if (!(sigNode instanceof Uint8Array) || sigNode.length < 65) return { ok: false, reason: 'invalid_transaction_signature' };
    if (sigNode.length === 65) {
      const v = sigNode[64];
      const r = bytesToBigInt(sigNode.subarray(0, 32));
      const s = bytesToBigInt(sigNode.subarray(32, 64));
      if ((v !== 0 && v !== 1 && v !== 27 && v !== 28) || !isCanonicalSecp256k1Pair(r, s)) return { ok: false, reason: 'invalid_transaction_signature' };
    } else if (sigNode[0] === 0x00) {
      if (sigNode.length !== 66) return { ok: false, reason: 'invalid_transaction_signature' };
      const v = sigNode[65];
      const r = bytesToBigInt(sigNode.subarray(1, 33));
      const s = bytesToBigInt(sigNode.subarray(33, 65));
      if ((v !== 0 && v !== 1 && v !== 27 && v !== 28) || !isCanonicalSecp256k1Pair(r, s)) return { ok: false, reason: 'invalid_transaction_signature' };
    } else {
      const sigType = sigNode[0];
      const minLen = sigType === 0x01 || sigType === 0x02 ? 129 : sigType === 0x03 ? 66 : 0;
      if (!minLen || sigNode.length < minLen || !sigNode.subarray(1).some((x) => x !== 0)) {
        return { ok: false, reason: 'invalid_transaction_signature' };
      }
    }
    let hasValidCall = false;
    for (const c of calls) {
      if (!Array.isArray(c) || c.length < 3) continue;
      const callRes = matchCall(c[0], c[2]);
      if (callRes.reason === 'foreign_challenge_memo') return callRes;
      if (callRes.ok) hasValidCall = true;
    }
    if (!hasValidCall) return { ok: false, reason: 'invalid_transaction_target' };
    return { ok: true, rawBytes, expectedTxHash: keccak256Hex(rawBytes) };
  }

  if (txType >= 0xc0) {
    const decoded = decodeRlpNode(rawBytes, 0, 0);
    if (!decoded || decoded.next !== rawBytes.length || !Array.isArray(decoded.val) || decoded.val.length !== 9) {
      return { ok: false, reason: 'invalid_transaction_rlp' };
    }
    const items = decoded.val;
    const v = rlpCanonicalUint(items[6]);
    if (v === null || v < 35n || ((v - 35n) >> 1n) !== wantChain) {
      return { ok: false, reason: 'invalid_transaction_chain_id' };
    }
    const nonce = rlpCanonicalUint(items[0]);
    const gasPrice = rlpCanonicalUint(items[1]);
    const gasLimit = rlpCanonicalUint(items[2]);
    const val = rlpCanonicalUint(items[4]);
    if (nonce === null || gasPrice === null || gasPrice === 0n || gasLimit === null || gasLimit < 21_000n || val === null) {
      return { ok: false, reason: 'invalid_transaction_gas_or_fee' };
    }
    const r = rlpCanonicalUint(items[7]);
    const s = rlpCanonicalUint(items[8]);
    if (!isCanonicalSecp256k1Pair(r, s)) return { ok: false, reason: 'invalid_transaction_signature' };
    const callRes = matchCall(items[3], items[5]);
    if (!callRes.ok) return callRes;
    return { ok: true, rawBytes, expectedTxHash: keccak256Hex(rawBytes) };
  }

  return { ok: false, reason: 'invalid_transaction_rlp' };
}

// ============================================================================
// Tempo JSON-RPC Settlement & Receipt Verification (Bounded + Fail-Closed)
// ============================================================================
const CLIENT_RPC_REJECT_RE = /invalid transaction|nonce too low|insufficient funds|intrinsic gas|execution reverted|invalid sender|underpriced|invalid rlp|oversized data|bad instruction|chain id|(?:tx|transaction)\s+expired|expired\s+(?:tx|transaction)|not yet valid|invalid signature|fee payer|gas limit|max fee per gas|valid_?before|valid_?after/i;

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
      headers: { 'content-type': 'application/json', accept: 'application/json', 'accept-encoding': 'identity' },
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
  if (env?.MPP_REPLAY_KV) {
    const results = await Promise.allSettled(
      keys.map((k) => env.MPP_REPLAY_KV.put(k, meta, { expirationTtl: MPP_REPLAY_TTL_SEC })),
    );
    const failed = results.some((r) => r.status === 'rejected');
    if (failed) {
      // Best-effort rollback of any partially persisted keys so client retry after 503 is never self-blocked.
      if (typeof env.MPP_REPLAY_KV.delete === 'function') {
        await Promise.allSettled(
          keys.filter((_, i) => results[i].status === 'fulfilled').map((k) => env.MPP_REPLAY_KV.delete(k)),
        );
      }
      return false;
    }
  }
  for (const k of keys) recordLocalReplay(k);
  return true;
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

  if ((ch.digest !== undefined && ch.digest !== null && ch.digest !== '') ||
      (ch.header !== undefined && ch.header !== null && ch.header !== '')) {
    return { ok: false, status: 402, reason: 'unexpected_challenge_fields' };
  }

  const expectedId = await computeMppChallengeId({
    realm: ch.realm,
    method: ch.method,
    intent: ch.intent,
    requestB64,
    expires: ch.expires || '',
    digest: '',
    header: undefined,
    opaque: opaqueB64,
  }, secretKey);
  if (!constantTimeEqual(ch.id, expectedId)) return { ok: false, status: 402, reason: 'challenge_hmac_mismatch' };

  const wantCurrency = String(env?.MPP_TEMPO_CURRENCY || TEMPO_USDC_ASSET).trim();
  const wantChainId = Number(env?.MPP_TEMPO_CHAIN_ID || TEMPO_CHAIN_ID);
  if (String(reqObj.amount || '') !== String(spec.amountAtomic)) return { ok: false, status: 402, reason: 'amount_mismatch' };
  if (String(reqObj.currency || '').toLowerCase() !== wantCurrency.toLowerCase()) return { ok: false, status: 402, reason: 'currency_mismatch' };
  if (String(reqObj.recipient || '').toLowerCase() !== payToBase.toLowerCase()) return { ok: false, status: 402, reason: 'recipient_mismatch' };
  const reqChainId = reqObj.methodDetails?.chainId ?? reqObj.chainId;
  if (reqChainId === undefined || Number(reqChainId) !== wantChainId) return { ok: false, status: 402, reason: 'chain_id_mismatch' };

  if (!opaqueObj || opaqueObj.route !== spec.path) {
    return { ok: false, status: 402, reason: 'challenge_route_mismatch' };
  }

  let expectedTxHash = null;
  if (payload.type === 'transaction') {
    const txCheck = verifySignedTempoTransaction(payload.signature, {
      currency: wantCurrency,
      recipient: payToBase,
      minAmount: String(spec.amountAtomic),
      chainId: wantChainId,
      realm: expectedRealm,
      challengeId: ch.id,
    });
    if (!txCheck.ok) {
      return { ok: false, status: 402, reason: txCheck.reason };
    }
    expectedTxHash = txCheck.expectedTxHash.toLowerCase();
  } else if (payload.type === 'hash') {
    if (typeof payload.hash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(payload.hash)) {
      return { ok: false, status: 402, reason: 'invalid_transaction_hash' };
    }
  } else {
    return { ok: false, status: 402, reason: 'unsupported_credential_payload_type' };
  }

  const replayKeys = [`mpp:id:${ch.id}`];
  if (payload.type === 'hash') replayKeys.push(`mpp:tx:${payload.hash.toLowerCase()}`);
  else if (expectedTxHash) replayKeys.push(`mpp:tx:${expectedTxHash}`);

  // Synchronous in-flight check BEFORE any async await (closes same-isolate TOCTOU race)
  for (const k of replayKeys) {
    if (inFlightReplayKeys.has(k) || seenReplayKeys.has(k)) {
      return { ok: false, status: 402, reason: 'credential_replayed' };
    }
  }
  for (const k of replayKeys) inFlightReplayKeys.add(k);

  const locks = { inFlightKeys: replayKeys };
  let handedOff = false;
  try {
    // Query durable KV store (fail closed on KV outage!)
    if (env?.MPP_REPLAY_KV) {
      for (const k of replayKeys) {
        try {
          const hit = await env.MPP_REPLAY_KV.get(k);
          if (hit !== null) {
            recordLocalReplay(k);
            return { ok: false, status: 402, reason: 'credential_replayed' };
          }
        } catch {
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
        return { ok: false, status: 503, reason: recRes.error || 'receipt_lookup_failed' };
      }
      if (!recRes.result) {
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
        return { ok: false, status: 402, reason: check.reason };
      }
      preVerifiedPush = {
        txHash: String(check.txHash || txHash).toLowerCase(),
        payer: check.from || (typeof cred.source === 'string' ? cred.source : null),
        amount: check.amount,
      };
    }

    handedOff = true;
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
      expectedTxHash,
      preVerifiedPush,
    };
  } finally {
    if (!handedOff) releaseMppInFlight(locks);
  }
}

async function burnRejectedChallenge(env, keys, reason) {
  for (const k of keys) recordLocalReplay(k);
  if (typeof env?.MPP_REPLAY_KV?.put === 'function') {
    const meta = JSON.stringify({ rejected: String(reason || 'rejected').slice(0, 64), at: new Date().toISOString() });
    await Promise.allSettled(
      keys.map((k) => Promise.resolve().then(() => env.MPP_REPLAY_KV.put(k, meta, { expirationTtl: MPP_REPLAY_TTL_SEC }))),
    );
  }
}

/**
 * Settles a pre-verified MPP Tempo Credential AFTER the decision engine has produced a complete result.
 * - `transaction` (pull): broadcasts via `eth_sendRawTransactionSync` (fallback `eth_sendRawTransaction` + poll)
 * - `hash` (push): commits replay lock for already-verified on-chain receipt (fail-closed on KV write failure)
 */
export async function settleMppCredential(verified, env, fetchImpl = fetch) {
  const { challenge, payload, currency, recipient, amount, realm, rpcUrl, preVerifiedPush } = verified;
  const idKey = `mpp:id:${challenge.id}`;
  const burnKeys = verified.expectedTxHash ? [idKey, `mpp:tx:${verified.expectedTxHash}`] : [idKey];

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
        if (isClientErr) await burnRejectedChallenge(env, burnKeys, sendRes.error || 'broadcast_failed');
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
      if (isClientErr) await burnRejectedChallenge(env, burnKeys, syncRes.error || 'broadcast_failed');
      return { ok: false, status: isClientErr ? 402 : 502, reason: syncRes.error || 'broadcast_failed' };
    }

    const check = verifyTempoReceipt(receipt, {
      currency,
      recipient,
      minAmount: amount,
      realm,
      challengeId: challenge.id,
      requireBoundMemo: false,
      expectedTxHash: verified.expectedTxHash || null,
    });
    if (!check.ok) {
      await burnRejectedChallenge(env, burnKeys, check.reason);
      return { ok: false, status: 402, reason: check.reason, txHash };
    }

    const finalTx = String(check.txHash || txHash).toLowerCase();
    const txKey = `mpp:tx:${finalTx}`;
    // Skip inFlight check for the txKey we ourselves reserved in pre-flight; still check seenReplayKeys + KV!
    const alreadyReserved = Array.isArray(verified.inFlightKeys) && verified.inFlightKeys.includes(txKey);
    if (seenReplayKeys.has(txKey) || (!alreadyReserved && inFlightReplayKeys.has(txKey))) {
      return { ok: false, status: 402, reason: 'transaction_already_used' };
    }
    if (!alreadyReserved) {
      const replayCheck = await checkReplayState(env, [txKey]);
      if (!replayCheck.ok) return { ok: false, status: 502, reason: replayCheck.reason };
      if (replayCheck.replayed) return { ok: false, status: 402, reason: 'transaction_already_used' };
    } else if (env?.MPP_REPLAY_KV) {
      try {
        const kvHit = await env.MPP_REPLAY_KV.get(txKey);
        if (kvHit !== null) {
          recordLocalReplay(txKey);
          return { ok: false, status: 402, reason: 'transaction_already_used' };
        }
      } catch {
        return { ok: false, status: 502, reason: 'replay_store_unavailable' };
      }
    }

    const persisted = await persistReplayKeys(env, [idKey, txKey], JSON.stringify({ tx: finalTx, at: new Date().toISOString() }));
    if (!persisted) {
      return { ok: false, status: 502, reason: 'replay_store_write_failed', txHash: finalTx };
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
