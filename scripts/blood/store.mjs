// Blood Content-Addressed Reads/CacheKey and Self-Healing Envelope Store
// Zero-dependency Node 22 ESM port matching anomalyco/blood pkg/core/{query,cache}.blood & compiler/store_v2/wal.blood.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ENVELOPE_HEADER = 8;
export const ENVELOPE_DIGEST = 32;
export const ENVELOPE_OVERHEAD = ENVELOPE_HEADER + ENVELOPE_DIGEST; // 40 bytes
export const MAX_ENVELOPE_PAYLOAD = 16 * 1024 * 1024;

export class CacheFault extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'CacheFault';
    this.kind = kind; // 'EmptyReads' | 'Inconsistent' | 'Corrupt' | 'InvalidPresence'
  }
}

export const Presence = Object.freeze({
  absent() {
    return Object.freeze({ kind: 'Absent' });
  },
  present(sha256) {
    if (typeof sha256 !== 'string' || sha256.length === 0) {
      throw new CacheFault('InvalidPresence', 'Presence.present requires a non-empty sha256 string');
    }
    return Object.freeze({ kind: 'Present', sha256 });
  },
});

function normalizePresence(p) {
  if (!p || typeof p !== 'object') {
    throw new CacheFault('InvalidPresence', 'presence must be Absent or Present(sha256)');
  }
  if (p.kind === 'Absent') return Presence.absent();
  if (p.kind === 'Present' && typeof p.sha256 === 'string' && p.sha256.length > 0) {
    return Presence.present(p.sha256);
  }
  throw new CacheFault('InvalidPresence', `invalid presence: ${JSON.stringify(p)}`);
}

function presenceEqual(a, b) {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'Absent') return true;
  return a.sha256 === b.sha256;
}

export class Reads {
  constructor() {
    this._entries = [];
    this._runOnlyGap = null;
  }

  observe(selector, presence) {
    if (typeof selector !== 'string' || selector.length === 0) {
      throw new TypeError('Reads.observe requires a non-empty string selector');
    }
    const norm = normalizePresence(presence);
    this._entries.push(Object.freeze({ selector, presence: norm }));
    return this;
  }

  untracked(gap = 'Unsealed') {
    // Sticky: first gap locks the run into RunOnly forever.
    if (this._runOnlyGap === null) {
      this._runOnlyGap = String(gap);
    }
    return this;
  }

  isRunOnly() {
    return this._runOnlyGap !== null;
  }

  gap() {
    return this._runOnlyGap;
  }

  entries() {
    return this._entries.slice();
  }
}

function lengthFramedUtf8(str) {
  const bytes = Buffer.from(str, 'utf8');
  const out = Buffer.allocUnsafe(4 + bytes.length);
  out.writeUInt32BE(bytes.length, 0);
  bytes.copy(out, 4);
  return out;
}

export function computeCacheKey(probeTag, reads) {
  if (typeof probeTag !== 'string' || probeTag.length === 0) {
    throw new TypeError('computeCacheKey requires a non-empty string probeTag');
  }
  const list = reads instanceof Reads ? reads.entries() : (Array.isArray(reads) ? reads : []);
  if (list.length === 0) {
    throw new CacheFault('EmptyReads', 'cannot compute CacheKey from empty reads');
  }

  // Frame selectors as canonical UTF-8 length-prefixed bytes and sort lexicographically.
  const framed = list.map((item) => {
    if (!item || typeof item.selector !== 'string' || item.selector.length === 0) {
      throw new TypeError('each read entry requires a non-empty string selector');
    }
    return {
      selector: item.selector,
      selectorFramed: lengthFramedUtf8(item.selector),
      presence: normalizePresence(item.presence),
    };
  });

  framed.sort((a, b) => Buffer.compare(a.selectorFramed, b.selectorFramed));

  // Collapse identical (selector, presence) repeats; fail Inconsistent on conflicting observations.
  const canonical = [framed[0]];
  for (let i = 1; i < framed.length; i += 1) {
    const prev = canonical[canonical.length - 1];
    const cur = framed[i];
    if (Buffer.compare(prev.selectorFramed, cur.selectorFramed) === 0) {
      if (!presenceEqual(prev.presence, cur.presence)) {
        throw new CacheFault(
          'Inconsistent',
          `conflicting observations for selector '${cur.selector}'`,
        );
      }
      // Identical repeat collapses.
    } else {
      canonical.push(cur);
    }
  }

  // Full 256-bit domain-separated SHA-256 over probeTag and canonical reads (no mtime/stat).
  const h = crypto.createHash('sha256');
  h.update('blood.core.cache_key.v1\0');
  h.update(lengthFramedUtf8(probeTag));
  const countBuf = Buffer.allocUnsafe(4);
  countBuf.writeUInt32BE(canonical.length, 0);
  h.update(countBuf);
  for (const item of canonical) {
    h.update(item.selectorFramed);
    if (item.presence.kind === 'Absent') {
      h.update(Buffer.from([0x00]));
    } else {
      h.update(Buffer.from([0x01]));
      h.update(lengthFramedUtf8(item.presence.sha256));
    }
  }
  return h.digest('hex');
}

// ---------------------------------------------------------------------------
// Checksummed envelope: [u64_le payload_len (8 B) || payload || 32 B SHA-256(tag, payload)]
// ---------------------------------------------------------------------------

function domainDigest(tag, payloadBuf) {
  const h = crypto.createHash('sha256');
  h.update(lengthFramedUtf8(String(tag)));
  h.update(payloadBuf);
  return h.digest();
}

export function encodeEnvelope(tag, payload) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const out = Buffer.allocUnsafe(ENVELOPE_HEADER + body.length + ENVELOPE_DIGEST);
  out.writeBigUInt64LE(BigInt(body.length), 0);
  body.copy(out, ENVELOPE_HEADER);
  const digest = domainDigest(tag, body);
  digest.copy(out, ENVELOPE_HEADER + body.length);
  return out;
}

export function decodeEnvelope(tag, raw, maxPayload = MAX_ENVELOPE_PAYLOAD) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  if (buf.length < ENVELOPE_OVERHEAD) {
    throw new CacheFault('Corrupt', `envelope shorter than overhead (${buf.length} < ${ENVELOPE_OVERHEAD})`);
  }
  const declaredLen = buf.readBigUInt64LE(0);
  if (declaredLen > BigInt(maxPayload)) {
    throw new CacheFault('Corrupt', `envelope payload exceeds maxPayload (${declaredLen})`);
  }
  const expectedTotal = declaredLen + BigInt(ENVELOPE_OVERHEAD);
  if (BigInt(buf.length) !== expectedTotal) {
    throw new CacheFault('Corrupt', `envelope length mismatch: declared ${declaredLen}, actual file ${buf.length}`);
  }
  const bodyEnd = ENVELOPE_HEADER + Number(declaredLen);
  const body = buf.subarray(ENVELOPE_HEADER, bodyEnd);
  const storedDigest = buf.subarray(bodyEnd, bodyEnd + ENVELOPE_DIGEST);
  const wantDigest = domainDigest(tag, body);
  if (!crypto.timingSafeEqual(storedDigest, wantDigest)) {
    throw new CacheFault('Corrupt', 'envelope trailer SHA-256 mismatch');
  }
  return Buffer.from(body);
}

// ---------------------------------------------------------------------------
// SelfHealingStore
// ---------------------------------------------------------------------------

function atomicWriteEnvelope(targetPath, bytes) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const rand = crypto.randomBytes(6).toString('hex');
  const tmpPath = path.join(dir, `.env-tmp-${process.pid}-${rand}.tmp`);
  let fd = null;
  try {
    fd = fs.openSync(tmpPath, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY, 0o600);
    fs.writeFileSync(fd, bytes);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
    try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
    throw err;
  }
}

export class SelfHealingStore {
  constructor({ dir, envelopeTag = 'blood.store.envelope.v1' }) {
    if (typeof dir !== 'string' || dir.length === 0) {
      throw new TypeError('SelfHealingStore requires a non-empty dir');
    }
    this.dir = path.resolve(dir);
    this.envelopeTag = String(envelopeTag);
  }

  pathForKey(keyHex) {
    if (!/^[0-9a-f]{64}$/.test(keyHex)) {
      throw new CacheFault('Corrupt', `invalid cache key hex: ${keyHex}`);
    }
    return path.join(this.dir, `${keyHex}.env`);
  }

  _tryReadVerified(filePath, expectedKey, expectedProbeTag) {
    let raw;
    try {
      raw = fs.readFileSync(filePath);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return { state: 'missing' };
      }
      return { state: 'corrupt', reason: err?.message ?? 'read error' };
    }

    let body;
    try {
      body = decodeEnvelope(this.envelopeTag, raw);
    } catch (err) {
      return { state: 'corrupt', reason: err?.message ?? 'envelope decode failed' };
    }

    let parsed;
    try {
      parsed = JSON.parse(body.toString('utf8'));
    } catch {
      return { state: 'corrupt', reason: 'invalid JSON payload' };
    }

    if (
      !parsed
      || typeof parsed !== 'object'
      || parsed.key !== expectedKey
      || parsed.probeTag !== expectedProbeTag
      || !Object.prototype.hasOwnProperty.call(parsed, 'value')
    ) {
      return { state: 'corrupt', reason: 'foreign or mismatched envelope key/probeTag' };
    }

    return { state: 'hit', value: parsed.value };
  }

  async getOrCompute(probeTag, reads, computeFn) {
    if (reads instanceof Reads && reads.isRunOnly()) {
      const value = await computeFn();
      return {
        value,
        status: 'run_only',
        gap: reads.gap(),
        key: null,
        healed: false,
      };
    }

    const key = computeCacheKey(probeTag, reads);
    const filePath = this.pathForKey(key);

    const opened = this._tryReadVerified(filePath, key, probeTag);
    if (opened.state === 'hit') {
      return {
        value: opened.value,
        status: 'hit',
        gap: null,
        key,
        healed: false,
      };
    }

    const wasCorrupt = opened.state === 'corrupt';
    const value = await computeFn();
    const payload = Buffer.from(JSON.stringify({ key, probeTag, value }), 'utf8');
    const envBytes = encodeEnvelope(this.envelopeTag, payload);
    atomicWriteEnvelope(filePath, envBytes);

    // Verified re-open to guarantee the persisted envelope is readable and intact!
    const reopened = this._tryReadVerified(filePath, key, probeTag);
    if (reopened.state !== 'hit') {
      throw new CacheFault('Corrupt', `self-healing store failed verified re-open: ${reopened.reason ?? 'unknown'}`);
    }

    return {
      value: reopened.value,
      status: wasCorrupt ? 'healed' : 'miss',
      gap: null,
      key,
      healed: wasCorrupt,
    };
  }
}
