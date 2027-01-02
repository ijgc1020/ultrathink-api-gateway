// Blood Deterministic Tape, SplitMix64 PRNG, FNV-1a, and Canonical bt1_ Codec
// Zero-dependency Node 22 ESM port matching anomalyco/blood std/rand.blood & std/tape.blood.

export const U64_MASK = 0xffffffffffffffffn;
export const U64_MAX = 0xffffffffffffffffn;
export const U64_MOD = 1n << 64n;
export const I64_MIN = -(1n << 63n);
export const I64_MAX = (1n << 63n) - 1n;

// SplitMix64 Weyl increment (2^64 / phi, rounded odd): 11400714819323198485
export const GAMMA = 0x9e3779b97f4a7c15n;
export const SPLITMIX_GAMMA = GAMMA;

// Stafford Mix13 constants
export const MIX13_C1 = 13787848793156543929n; // 0xbf58476d1ce4e5b9n
export const MIX13_C2 = 10723151780598845931n; // 0x94d049bb133111ebn

// 64-bit FNV-1a constants
export const FNV_BASIS = 14695981039346656037n; // 0xcbf29ce484222325n
export const FNV_PRIME = 1099511628211n; // 0x100000001b3n

export const REPLAY_TOKEN_MAX_DRAWS = 1_048_576;

export const EXPLORE_EDGES_U64 = Object.freeze([
  0n,
  1n,
  2n,
  127n,
  128n,
  255n,
  256n,
  32767n,
  32768n,
  65535n,
  65536n,
  0x7fffffffn,
  0x80000000n,
  0xffffffffn,
  0x7ffffffffffffffen,
  0x7fffffffffffffffn,
  0x8000000000000000n,
  0xfffffffffffffffdn,
  0xfffffffffffffffen,
  0xffffffffffffffffn,
]);

export const TapeMode = Object.freeze({
  Explore: 'Explore',
  ShrinkCandidate: 'ShrinkCandidate',
  StrictReplay: 'StrictReplay',
});

export function toU64(value) {
  if (typeof value === 'bigint') {
    return value & U64_MASK;
  }
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new RangeError(`Expected integer for u64, got ${value}`);
    }
    return BigInt(value) & U64_MASK;
  }
  throw new TypeError(`Expected bigint or integer for u64, got ${typeof value}`);
}

export function splitmixMix(z) {
  const z0 = toU64(z);
  const z1 = ((z0 ^ (z0 >> 30n)) * MIX13_C1) & U64_MASK;
  const z2 = ((z1 ^ (z1 >> 27n)) * MIX13_C2) & U64_MASK;
  return (z2 ^ (z2 >> 31n)) & U64_MASK;
}

export function splitmixWord(seed, idx) {
  const s = toU64(seed);
  const k = toU64(idx);
  const state = (s + (((k + 1n) & U64_MASK) * GAMMA)) & U64_MASK;
  return splitmixMix(state);
}

export function deriveTrialSeed(seed, attempt) {
  return splitmixWord(splitmixMix(toU64(seed)), toU64(attempt));
}

export function fnv1a64(input) {
  const bytes = typeof input === 'string'
    ? Buffer.from(input, 'utf8')
    : (input instanceof Uint8Array ? input : Buffer.from(String(input), 'utf8'));
  let h = FNV_BASIS;
  for (let i = 0; i < bytes.length; i += 1) {
    h = ((h ^ BigInt(bytes[i])) * FNV_PRIME) & U64_MASK;
  }
  return h;
}

export function resolveTrialSeed(seed, suite) {
  const s = toU64(seed ?? 0n);
  if (s !== 0n) return s;
  const h = fnv1a64(suite);
  return h === 0n ? 1n : h;
}

export class Rng {
  constructor(seed = 0n) {
    this.state = toU64(seed);
  }

  static seeded(seed) {
    return new Rng(seed);
  }

  next() {
    this.state = (this.state + GAMMA) & U64_MASK;
    return splitmixMix(this.state);
  }

  below(n) {
    const bound = typeof n === 'bigint' ? n : BigInt(n);
    if (bound <= 0n || bound > U64_MOD) {
      throw new RangeError(`Rng.below requires 0 < n <= 2^64, got ${bound}`);
    }
    const skip = (U64_MOD - bound) % bound;
    while (true) {
      const x = this.next();
      if (x >= skip) {
        return x % bound;
      }
    }
  }
}

function exploreBoundaryU64(rng) {
  const idx = Number(rng.below(BigInt(EXPLORE_EDGES_U64.length)));
  return EXPLORE_EDGES_U64[idx];
}

function exploreBoundaryBelow(rng, n, extraEdge) {
  const cands = [];
  for (let i = 0; i < EXPLORE_EDGES_U64.length; i += 1) {
    const e = EXPLORE_EDGES_U64[i];
    if (e >= n) break;
    cands.push(e);
  }
  const extras = [n / 2n, n - 3n, n - 2n, n - 1n];
  for (let i = 0; i < extras.length; i += 1) {
    const e = extras[i];
    if (!cands.includes(e)) {
      cands.push(e);
    }
  }
  if (extraEdge !== null && extraEdge !== undefined && extraEdge < n) {
    if (!cands.includes(extraEdge)) {
      cands.push(extraEdge);
    }
  }
  const idx = Number(rng.below(BigInt(cands.length)));
  return cands[idx];
}

function pickSpanOff(tape, span, extraEdge) {
  if (
    tape.at >= tape.draws.length
    && tape.mode === TapeMode.Explore
    && !tape.zerosOnly
    && tape.biasEdges
    && span >= 2n
    && (tape.rng.next() & 7n) === 0n
  ) {
    const x = span === U64_MAX
      ? exploreBoundaryU64(tape.rng)
      : exploreBoundaryBelow(tape.rng, span + 1n, extraEdge);
    tape.draws.push(x);
    tape.at += 1;
    return x;
  }
  if (span === U64_MAX) {
    return tape.pickAny();
  }
  return tape.pick(span + 1n);
}

function formatShowValue(val) {
  if (typeof val === 'string') return val;
  if (typeof val === 'bigint') return val.toString();
  if (val === null || val === undefined || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  if (val instanceof Uint8Array) {
    return `Uint8Array(${val.length})[${Array.from(val).join(',')}]`;
  }
  try {
    return JSON.stringify(val, (_, v) => (typeof v === 'bigint' ? `${v}n` : v));
  } catch {
    return String(val);
  }
}

export class Tape {
  constructor({
    draws = [],
    spans = [],
    at = 0,
    depth = 0,
    rejected = false,
    rng = Rng.seeded(0n),
    mode = TapeMode.Explore,
    bad = null,
    maxDraws = 0,
    drawLimitTriggered = false,
    tracing = false,
    notes = [],
    zerosOnly = false,
    biasEdges = false,
  } = {}) {
    this.draws = draws.map((d) => toU64(d));
    this.spans = spans.map((s) => ({
      lenSlot: Number(s.lenSlot),
      start: Number(s.start),
      end: Number(s.end),
    }));
    this.at = Number(at);
    this.depth = Number(depth);
    this.rejected = Boolean(rejected);
    this.rng = rng;
    this.mode = mode;
    this.bad = bad ? { at: Number(bad.at), width: toU64(bad.width) } : null;
    this.maxDraws = Number(maxDraws);
    this.drawLimitTriggered = Boolean(drawLimitTriggered);
    this.tracing = Boolean(tracing);
    this.notes = notes.slice();
    this.zerosOnly = Boolean(zerosOnly);
    this.biasEdges = Boolean(biasEdges);
  }

  static fresh(seed = 0n) {
    return new Tape({
      rng: Rng.seeded(seed),
      mode: TapeMode.Explore,
      biasEdges: false,
      zerosOnly: false,
    });
  }

  static freshBiased(seed = 0n) {
    return new Tape({
      rng: Rng.seeded(seed),
      mode: TapeMode.Explore,
      biasEdges: true,
      zerosOnly: false,
    });
  }

  static zeros() {
    return new Tape({
      rng: Rng.seeded(0n),
      mode: TapeMode.Explore,
      biasEdges: false,
      zerosOnly: true,
    });
  }

  static replaying(draws) {
    return new Tape({
      draws,
      rng: Rng.seeded(0n),
      mode: TapeMode.ShrinkCandidate,
    });
  }

  static replayingStrict(draws) {
    return new Tape({
      draws,
      rng: Rng.seeded(0n),
      mode: TapeMode.StrictReplay,
    });
  }

  setDrawLimit(limit) {
    const lim = Number(limit);
    if (!Number.isInteger(lim) || lim < 0) {
      throw new RangeError(`setDrawLimit requires non-negative integer, got ${limit}`);
    }
    this.maxDraws = lim;
    this.drawLimitTriggered = false;
  }

  drawLimitHit() {
    if (this.maxDraws > 0 && this.at >= this.maxDraws) {
      this.drawLimitTriggered = true;
      return true;
    }
    return false;
  }

  drift(width) {
    if (this.mode === TapeMode.StrictReplay && this.bad === null) {
      this.bad = { at: this.at, width: toU64(width) };
    }
  }

  pick(n) {
    const bound = typeof n === 'bigint' ? n : BigInt(n);
    if (bound < 1n || bound > U64_MOD) {
      throw new RangeError(`Tape.pick requires 1 <= n <= 2^64, got ${bound}`);
    }
    let v;
    if (this.at < this.draws.length) {
      const old = this.draws[this.at];
      if (old < bound) {
        v = old;
      } else {
        this.drift(bound);
        v = 0n;
      }
    } else if (this.mode === TapeMode.StrictReplay) {
      this.drift(0n);
      if (this.maxDraws === 0 || this.draws.length < this.maxDraws) {
        this.draws.push(0n);
      }
      v = 0n;
    } else {
      const x = (this.mode === TapeMode.Explore && this.zerosOnly)
        ? 0n
        : this.rng.below(bound);
      this.draws.push(x);
      v = x;
    }
    this.at += 1;
    return v;
  }

  pickAny() {
    let v;
    if (this.at < this.draws.length) {
      v = this.draws[this.at];
    } else if (this.mode === TapeMode.StrictReplay) {
      this.drift(0n);
      if (this.maxDraws === 0 || this.draws.length < this.maxDraws) {
        this.draws.push(0n);
      }
      v = 0n;
    } else {
      const x = (this.mode === TapeMode.Explore && this.zerosOnly)
        ? 0n
        : this.rng.next();
      this.draws.push(x);
      v = x;
    }
    this.at += 1;
    return v;
  }

  bool() {
    return this.pick(2n) !== 0n;
  }

  // Supports both uintSpan(maxInclusive) and uintSpan(lo, hi)
  uintSpan(loOrMax, hiOpt) {
    let lo;
    let hi;
    if (hiOpt === undefined) {
      lo = 0n;
      hi = toU64(loOrMax);
    } else {
      lo = toU64(loOrMax);
      hi = toU64(hiOpt);
    }
    if (lo > hi) {
      throw new RangeError(`Tape.uintSpan requires lo <= hi, got ${lo}..=${hi}`);
    }
    const span = hi - lo;
    const off = pickSpanOff(this, span, null);
    return lo + off;
  }

  // Signed 0-centered zigzag choice in [lo, hi] (both inclusive)
  intSpan(loIn, hiIn) {
    const lo = typeof loIn === 'bigint' ? loIn : BigInt(loIn);
    const hi = typeof hiIn === 'bigint' ? hiIn : BigInt(hiIn);
    if (lo > hi) {
      throw new RangeError(`Tape.intSpan requires lo <= hi, got ${lo}..=${hi}`);
    }
    const span = hi - lo;
    if (span > U64_MAX) {
      throw new RangeError(`Tape.intSpan span exceeds u64 range: ${span}`);
    }
    if (lo >= 0n) {
      const off = pickSpanOff(this, span, null);
      return lo + off;
    }
    if (hi <= 0n) {
      const off = pickSpanOff(this, span, null);
      return hi - off;
    }
    const pos = hi;
    const neg = -lo;
    const m = pos < neg ? pos : neg;
    const both = m << 1n;
    const nearer = pos > neg ? both : both - 1n;
    const off = pickSpanOff(this, span, nearer);
    if (off === 0n) {
      return 0n;
    }
    if (off <= both) {
      if ((off & 1n) !== 0n) {
        return (off >> 1n) + 1n;
      }
      return -(off >> 1n);
    }
    const mag = m + (off - both);
    return pos > neg ? mag : -mag;
  }

  bytes(maxLen) {
    const cap = Number(maxLen);
    if (!Number.isInteger(cap) || cap < 0) {
      throw new RangeError(`Tape.bytes requires non-negative integer maxLen, got ${maxLen}`);
    }
    const lenSlot = this.at;
    const len = Number(this.uintSpan(0n, BigInt(cap)));
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      const start = this.at;
      out[i] = Number(this.pick(256n));
      this.mark(lenSlot, start);
    }
    return out;
  }

  enter() {
    const go = this.pick(2n) !== 0n;
    if (go) this.depth += 1;
    return go;
  }

  stepIn() {
    this.depth += 1;
  }

  leave() {
    if (this.depth > 0) this.depth -= 1;
  }

  reject() {
    this.rejected = true;
  }

  assume(cond) {
    if (!cond) this.reject();
  }

  setTracing(enabled) {
    this.tracing = Boolean(enabled);
  }

  trace() {
    return this.notes.slice();
  }

  show(name, val) {
    if (!this.tracing) return;
    this.notes.push({ name: String(name), value: formatShowValue(val) });
  }

  mark(lenSlot, start) {
    this.spans.push({
      lenSlot: Number(lenSlot),
      start: Number(start),
      end: this.at,
    });
  }

  isExact() {
    return this.bad === null && this.at === this.draws.length;
  }

  checkExact() {
    if (this.isExact()) return null;
    if (this.bad !== null) {
      if (this.bad.width === 0n) {
        return `witness ended before draw ${this.bad.at}`;
      }
      return `witness draw ${this.bad.at} does not fit width ${this.bad.width}`;
    }
    return `witness holds ${this.draws.length} draws, the run read ${this.at}`;
  }

  usedDraws() {
    const n = Math.min(this.at, this.draws.length);
    return this.draws.slice(0, n);
  }
}

export function checkExact(tape) {
  return tape.checkExact();
}

export function replaceSlot(draws, at, v) {
  const out = draws.slice();
  const idx = Number(at);
  if (idx >= 0 && idx < out.length) {
    out[idx] = toU64(v);
  }
  return out;
}

export function deleteSpan(draws, s) {
  const n = draws.length;
  if (s.start > s.end || s.end > n || (s.lenSlot >= s.start && s.lenSlot < s.end)) {
    return draws.slice();
  }
  const out = [];
  for (let i = 0; i < n; i += 1) {
    if (i < s.start || i >= s.end) {
      if (i === s.lenSlot && draws[i] > 0n) {
        out.push(draws[i] - 1n);
      } else {
        out.push(draws[i]);
      }
    }
  }
  return out;
}

export function shortlexLt(a, b) {
  if (a.length !== b.length) return a.length < b.length;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

export class TokenError extends Error {
  constructor(kind, message, at = null) {
    super(message);
    this.name = 'TokenError';
    this.kind = kind; // 'Malformed' | 'Overflow'
    this.at = at;
  }
}

export function replayToken(suite, seed, draws) {
  const suiteStr = String(suite);
  const suiteByteLen = Buffer.byteLength(suiteStr, 'utf8');
  const seedU64 = toU64(seed);
  const parts = [`bt1_${suiteByteLen}_${suiteStr}_${seedU64.toString()}`];
  const count = draws.length;
  let index = 0;
  while (index < count) {
    const draw = toU64(draws[index]);
    if (draw === 0n) {
      let runEnd = index + 1;
      while (runEnd < count && toU64(draws[runEnd]) === 0n) {
        runEnd += 1;
      }
      const runLen = runEnd - index;
      if (runLen >= 2) {
        parts.push(`z${runLen}`);
      } else {
        parts.push('0');
      }
      index = runEnd;
    } else {
      parts.push(draw.toString());
      index += 1;
    }
  }
  return parts.join('_');
}

function findByteFrom(buf, target, from) {
  for (let i = from; i < buf.length; i += 1) {
    if (buf[i] === target) return i;
  }
  return buf.length;
}

function parseTokenU64(buf, start, end) {
  if (start >= end) {
    throw new TokenError('Malformed', `empty decimal field at byte ${start}`, start);
  }
  let acc = 0n;
  for (let i = start; i < end; i += 1) {
    const b = buf[i];
    if (b < 0x30 || b > 0x39) {
      throw new TokenError('Malformed', `non-decimal byte at ${i}`, i);
    }
    const digit = BigInt(b - 0x30);
    if (acc > (U64_MAX - digit) / 10n) {
      throw new TokenError('Overflow', `u64 overflow at byte ${start}`, start);
    }
    acc = acc * 10n + digit;
  }
  return acc;
}

function parseTokenDraw(buf, start, end, prevZero) {
  if (start < end && buf[start] === 0x7a /* 'z' */) {
    if (prevZero) {
      throw new TokenError('Malformed', `non-canonical adjacent zero run at byte ${start}`, start);
    }
    const countStart = start + 1;
    if (countStart >= end) {
      throw new TokenError('Malformed', `empty zero run length at byte ${countStart}`, countStart);
    }
    const first = buf[countStart];
    if (first < 0x31 || first > 0x39) {
      throw new TokenError('Malformed', `invalid leading zero-run digit at byte ${countStart}`, countStart);
    }
    const runLen = parseTokenU64(buf, countStart, end);
    if (runLen < 2n) {
      throw new TokenError('Malformed', `zero run length < 2 at byte ${start}`, start);
    }
    return { kind: 'ZeroRun', value: runLen };
  }
  const value = parseTokenU64(buf, start, end);
  if (value === 0n && prevZero) {
    throw new TokenError('Malformed', `non-canonical adjacent zero draw at byte ${start}`, start);
  }
  return { kind: 'Value', value };
}

const UTF8_FATAL_DECODER = new TextDecoder('utf-8', { fatal: true });

export function decodeToken(token) {
  if (typeof token !== 'string') {
    throw new TokenError('Malformed', 'token must be a string', 0);
  }
  const buf = Buffer.from(token, 'utf8');
  if (buf.length < 4 || buf[0] !== 0x62 || buf[1] !== 0x74 || buf[2] !== 0x31 || buf[3] !== 0x5f) {
    throw new TokenError('Malformed', 'missing bt1_ prefix', 0);
  }
  const length = buf.length;
  const cut = findByteFrom(buf, 0x5f /* '_' */, 4);
  if (cut >= length) {
    throw new TokenError('Malformed', 'missing suite delimiter after byte length', 4);
  }
  const nBig = parseTokenU64(buf, 4, cut);
  const from = cut + 1;
  if (nBig >= BigInt(length - from)) {
    throw new TokenError('Malformed', 'suite byte length exceeds token length', from);
  }
  const n = Number(nBig);
  if (buf[from + n] !== 0x5f /* '_' */) {
    throw new TokenError('Malformed', 'missing delimiter after suite name', from);
  }
  let suite;
  try {
    suite = UTF8_FATAL_DECODER.decode(buf.subarray(from, from + n));
  } catch {
    throw new TokenError('Malformed', 'suite byte slice splits UTF-8 sequence', from);
  }

  const pos = from + n + 1;
  const seedEnd = findByteFrom(buf, 0x5f /* '_' */, pos);
  const seed = parseTokenU64(buf, pos, seedEnd);

  // Pass 1: validate every draw field and count total draws before allocation.
  let total = 0;
  let at = seedEnd;
  let prevZero = false;
  while (at < length) {
    const fieldStart = at + 1;
    const fieldEnd = findByteFrom(buf, 0x5f /* '_' */, fieldStart);
    const parsed = parseTokenDraw(buf, fieldStart, fieldEnd, prevZero);
    if (parsed.kind === 'ZeroRun') {
      if (parsed.value > BigInt(REPLAY_TOKEN_MAX_DRAWS - total)) {
        throw new TokenError('Overflow', `decoded draws exceed limit ${REPLAY_TOKEN_MAX_DRAWS}`, fieldStart);
      }
      total += Number(parsed.value);
      prevZero = true;
    } else {
      if (total >= REPLAY_TOKEN_MAX_DRAWS) {
        throw new TokenError('Overflow', `decoded draws exceed limit ${REPLAY_TOKEN_MAX_DRAWS}`, fieldStart);
      }
      total += 1;
      prevZero = parsed.value === 0n;
    }
    at = fieldEnd;
  }

  // Pass 2: allocate and materialize draws.
  const draws = new Array(total);
  let writeIdx = 0;
  let fillAt = seedEnd;
  while (fillAt < length) {
    const fieldStart = fillAt + 1;
    const fieldEnd = findByteFrom(buf, 0x5f /* '_' */, fieldStart);
    const parsed = parseTokenDraw(buf, fieldStart, fieldEnd, false);
    if (parsed.kind === 'ZeroRun') {
      const count = Number(parsed.value);
      for (let i = 0; i < count; i += 1) {
        draws[writeIdx++] = 0n;
      }
    } else {
      draws[writeIdx++] = parsed.value;
    }
    fillAt = fieldEnd;
  }

  return { suite, seed, draws };
}
