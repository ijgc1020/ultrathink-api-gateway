/**
 * Blood Core Engine (exact Blood 0.0.28 semantics — dev/test library ONLY).
 *
 * DO NOT import this module from src/index.js or any Cloudflare Worker runtime module;
 * it stays 0 bytes in the production Worker bundle while powering deterministic state-space
 * conquest, ShortLex counterexample shrinking, anti-vacuity reachability, fail-first mutation
 * gates, SwarmMask feature-interaction minimization, and CAS fixpoint commits in tests/tooling.
 */

import { createHash } from 'node:crypto';
import * as nodeFs from 'node:fs';

// ============================================================================
// 1. SplitMix64 + BloodTape + StrictReplay + Canonical bt1_ Codec
// ============================================================================

export const MASK64 = 0xffffffffffffffffn;
export const SPLITMIX_GAMMA = 0x9e3779b97f4a7c15n;
export const SPLITMIX_MUL1 = 0xbf58476d1ce4e5b9n;
export const SPLITMIX_MUL2 = 0x94d049bb133111ebn;
export const MAX_TAPE_LEN = 1_048_576;

const RANGE64 = 1n << 64n;
const CANON_SUITE_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const CANON_DEC_RE = /^(?:0|[1-9][0-9]*)$/;
const CANON_ZERO_RUN_RE = /^z([2-9]|[1-9][0-9]+)$/;

export class StrictReplayError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'StrictReplayError';
    this.code = code;
  }
}

export class TapeCodecError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'TapeCodecError';
    this.code = code;
  }
}

export class SplitMix64 {
  constructor(seed = 0n) {
    const s = typeof seed === 'bigint' ? seed : BigInt(seed);
    this.state = s & MASK64;
  }

  nextU64() {
    this.state = (this.state + SPLITMIX_GAMMA) & MASK64;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * SPLITMIX_MUL1) & MASK64;
    z = ((z ^ (z >> 27n)) * SPLITMIX_MUL2) & MASK64;
    return (z ^ (z >> 31n)) & MASK64;
  }

  below(n) {
    const bn = typeof n === 'bigint' ? n : BigInt(n);
    if (bn < 1n || bn > RANGE64) {
      throw new RangeError(`SplitMix64.below bound must be in [1, 2^64], got ${bn}`);
    }
    if (bn === RANGE64) return this.nextU64();
    const skip = (RANGE64 - bn) % bn;
    while (true) {
      const r = this.nextU64();
      if (r >= skip) return r % bn;
    }
  }

  pick(n) {
    if (!Number.isSafeInteger(n) || n < 1) {
      throw new RangeError(`SplitMix64.pick bound must be a positive safe integer, got ${n}`);
    }
    return Number(this.below(BigInt(n)));
  }
}

function normalizeDraw(v) {
  const bv = typeof v === 'bigint' ? v : BigInt(v);
  if (bv < 0n || bv > MASK64) {
    throw new RangeError(`Tape draw out of uint64 range: ${bv}`);
  }
  return bv;
}

export class BloodTape {
  constructor({ mode = 'record', suite = 'default', seed = 0n, draws = [] } = {}) {
    if (!CANON_SUITE_RE.test(String(suite))) {
      throw new TapeCodecError('invalid_suite', `Invalid canonical suite name: ${suite}`);
    }
    const seedBig = normalizeDraw(seed);
    this.mode = mode;
    this.suite = String(suite);
    this.seed = seedBig;
    this.rng = mode === 'record' ? new SplitMix64(seedBig) : null;
    this.draws = mode === 'replay' ? draws.map(normalizeDraw) : [];
    this.cursor = 0;
    this.spans = [];
  }

  static fromSeed(seed = 0n, suite = 'default') {
    return new BloodTape({ mode: 'record', suite, seed });
  }

  static replay(draws, { suite = 'default', seed = 0n } = {}) {
    return new BloodTape({ mode: 'replay', suite, seed, draws });
  }

  static fromEncoded(bt1String) {
    const decoded = decodeTape(bt1String);
    return BloodTape.replay(decoded.draws, { suite: decoded.suite, seed: decoded.seed });
  }

  below(n) {
    const bn = typeof n === 'bigint' ? n : BigInt(n);
    if (bn < 1n || bn > RANGE64) {
      throw new RangeError(`BloodTape.below bound must be in [1, 2^64], got ${bn}`);
    }
    if (this.mode === 'replay') {
      if (this.cursor >= this.draws.length) {
        throw new StrictReplayError('exhausted', `StrictReplay exhausted at draw ${this.cursor} (len=${this.draws.length})`);
      }
      const val = this.draws[this.cursor++];
      if (val >= bn) {
        throw new StrictReplayError('out_of_bounds', `StrictReplay draw ${val} >= bound ${bn} at index ${this.cursor - 1}`);
      }
      return val;
    }
    if (this.draws.length >= MAX_TAPE_LEN) {
      throw new TapeCodecError('max_len_exceeded', `Tape exceeded MAX_TAPE_LEN (${MAX_TAPE_LEN})`);
    }
    const val = this.rng.below(bn);
    this.draws.push(val);
    this.cursor = this.draws.length;
    return val;
  }

  pick(n) {
    if (!Number.isSafeInteger(n) || n < 1) {
      throw new RangeError(`BloodTape.pick bound must be positive safe integer, got ${n}`);
    }
    return Number(this.below(BigInt(n)));
  }

  bool() {
    return this.pick(2) === 1;
  }

  u64() {
    if (this.mode === 'replay') {
      if (this.cursor >= this.draws.length) {
        throw new StrictReplayError('exhausted', `StrictReplay exhausted at draw ${this.cursor} (len=${this.draws.length})`);
      }
      return this.draws[this.cursor++];
    }
    if (this.draws.length >= MAX_TAPE_LEN) {
      throw new TapeCodecError('max_len_exceeded', `Tape exceeded MAX_TAPE_LEN (${MAX_TAPE_LEN})`);
    }
    const val = this.rng.nextU64();
    this.draws.push(val);
    this.cursor = this.draws.length;
    return val;
  }

  range(min, max) {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
      throw new RangeError(`BloodTape.range invalid bounds [${min}, ${max}]`);
    }
    return min + this.pick(max - min + 1);
  }

  choose(items) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new RangeError('BloodTape.choose requires a non-empty array');
    }
    return items[this.pick(items.length)];
  }

  span(label, fn) {
    const start = this.cursor;
    try {
      return fn();
    } finally {
      const end = this.cursor;
      if (end > start) {
        this.spans.push({ label: String(label || ''), start, end });
      }
    }
  }

  assertConsumed() {
    if (this.mode === 'replay' && this.cursor !== this.draws.length) {
      throw new StrictReplayError('trailing_draws', `StrictReplay left ${this.draws.length - this.cursor} unconsumed draws`);
    }
  }

  snapshot() {
    return {
      suite: this.suite,
      seed: this.seed,
      draws: this.draws.slice(0, this.mode === 'replay' ? this.cursor : this.draws.length),
      spans: this.spans.map((s) => ({ ...s })),
    };
  }

  encode() {
    return encodeTape({ suite: this.suite, seed: this.seed, draws: this.draws });
  }
}

export const StrictReplay = Object.freeze({
  from: (draws, opts = {}) => BloodTape.replay(draws, opts),
  fromEncoded: (bt1String) => BloodTape.fromEncoded(bt1String),
});

export function encodeTape(suiteOrObj, seedArg = 0n, drawsArg = []) {
  let suite, seed, draws;
  if (suiteOrObj && typeof suiteOrObj === 'object' && !Array.isArray(suiteOrObj)) {
    suite = suiteOrObj.suite ?? 'default';
    seed = suiteOrObj.seed ?? 0n;
    draws = suiteOrObj.draws ?? [];
  } else {
    suite = suiteOrObj ?? '';
    seed = seedArg;
    draws = drawsArg;
  }
  if (typeof suite !== 'string') {
    throw new TapeCodecError('invalid_suite', `Invalid suite type`);
  }
  const seedBig = normalizeDraw(seed);
  if (!Array.isArray(draws)) {
    throw new TapeCodecError('invalid_draws', 'draws must be an array');
  }
  if (draws.length > MAX_TAPE_LEN) {
    throw new TapeCodecError('len_exceeds_max', `Tape length ${draws.length} > ${MAX_TAPE_LEN}`);
  }
  const suiteByteLen = Buffer.byteLength(suite, 'utf8');
  const head = `bt1_${suiteByteLen}_${suite}_${seedBig.toString(10)}`;
  if (draws.length === 0) return head;
  const tail = [];
  let zeroRun = 0;
  const flushZeros = () => {
    if (zeroRun === 1) tail.push('0');
    else if (zeroRun >= 2) tail.push(`z${zeroRun}`);
    zeroRun = 0;
  };
  for (let i = 0; i < draws.length; i++) {
    const v = normalizeDraw(draws[i]);
    if (v === 0n) {
      zeroRun++;
    } else {
      flushZeros();
      tail.push(v.toString(10));
    }
  }
  flushZeros();
  return `${head}_${tail.join('_')}`;
}

export function decodeTape(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('bt1_')) {
    throw new TapeCodecError('bad_prefix', 'Tape must start with bt1_');
  }
  const bytes = Buffer.from(raw, 'utf8');
  const sep1 = bytes.indexOf(0x5f, 4); // '_' after <suite_byte_len>
  if (sep1 < 5) {
    throw new TapeCodecError('truncated_header', 'Tape header requires bt1_<suite_bytes>_<suite>_<seed>');
  }
  const lenStr = bytes.subarray(4, sep1).toString('utf8');
  if (!CANON_DEC_RE.test(lenStr)) {
    throw new TapeCodecError('noncanonical_len', `Noncanonical suite length token "${lenStr}"`);
  }
  const suiteLen = Number(lenStr);
  if (!Number.isSafeInteger(suiteLen) || suiteLen < 0 || sep1 + 1 + suiteLen >= bytes.length) {
    throw new TapeCodecError('truncated_suite', `Suite length ${lenStr} out of bounds`);
  }
  const suiteStart = sep1 + 1;
  const suiteEnd = suiteStart + suiteLen;
  if (bytes[suiteEnd] !== 0x5f) {
    throw new TapeCodecError('missing_seed_sep', 'Expected "_" delimiter immediately after suite bytes');
  }
  const suite = bytes.subarray(suiteStart, suiteEnd).toString('utf8');
  const rest = bytes.subarray(suiteEnd + 1).toString('utf8');
  if (!rest.length) {
    throw new TapeCodecError('missing_seed', 'Missing seed after suite');
  }
  const parts = rest.split('_');
  const seedStr = parts[0];
  if (!CANON_DEC_RE.test(seedStr)) {
    throw new TapeCodecError('noncanonical_seed', `Noncanonical seed token "${seedStr}"`);
  }
  const seed = BigInt(seedStr);
  if (seed > MASK64) {
    throw new TapeCodecError('seed_overflow', `Seed exceeds uint64 max: ${seedStr}`);
  }
  const tokens = parts.slice(1);
  if (tokens.length === 0) {
    return { suite, seed, draws: [] };
  }

  const draws = [];
  let prevWasZero = false;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok) {
      throw new TapeCodecError('empty_token', `Empty token at position ${i}`);
    }
    if (tok === '0') {
      if (prevWasZero) {
        throw new TapeCodecError('noncanonical_zero_run', `Adjacent zero token "${tok}" at position ${i}`);
      }
      if (draws.length + 1 > MAX_TAPE_LEN) {
        throw new TapeCodecError('len_exceeds_max', `Decoded draw count exceeds MAX_TAPE_LEN (${MAX_TAPE_LEN})`);
      }
      draws.push(0n);
      prevWasZero = true;
      continue;
    }
    if (tok.startsWith('z')) {
      const zm = CANON_ZERO_RUN_RE.exec(tok);
      if (!zm) {
        throw new TapeCodecError('noncanonical_zero_run', `Noncanonical zero-run token "${tok}"`);
      }
      if (prevWasZero) {
        throw new TapeCodecError('noncanonical_zero_run', `Adjacent zero-run token "${tok}" at position ${i}`);
      }
      const runLen = Number(zm[1]);
      if (!Number.isSafeInteger(runLen) || runLen < 2 || draws.length + runLen > MAX_TAPE_LEN) {
        throw new TapeCodecError('len_exceeds_max', `Zero-run "${tok}" exceeds MAX_TAPE_LEN (${MAX_TAPE_LEN})`);
      }
      for (let j = 0; j < runLen; j++) draws.push(0n);
      prevWasZero = true;
      continue;
    }
    if (!CANON_DEC_RE.test(tok)) {
      throw new TapeCodecError('invalid_token', `Invalid/noncanonical draw token "${tok}"`);
    }
    const val = BigInt(tok);
    if (val > MASK64) {
      throw new TapeCodecError('uint64_overflow', `Draw token overflows uint64: ${tok}`);
    }
    if (draws.length + 1 > MAX_TAPE_LEN) {
      throw new TapeCodecError('len_exceeds_max', `Decoded draw count exceeds MAX_TAPE_LEN (${MAX_TAPE_LEN})`);
    }
    draws.push(val);
    prevWasZero = false;
  }
  return { suite, seed, draws };
}

// ============================================================================
// 2. Identity-Locked ShortLex ShrinkCursor
// ============================================================================

export function shortlexLt(a, b) {
  if (a.length !== b.length) return a.length < b.length;
  for (let i = 0; i < a.length; i++) {
    const ai = typeof a[i] === 'bigint' ? a[i] : BigInt(a[i]);
    const bi = typeof b[i] === 'bigint' ? b[i] : BigInt(b[i]);
    if (ai !== bi) return ai < bi;
  }
  return false;
}

export function sameFailureId(a, b) {
  if (!a || !b) return false;
  return typeof a.op === 'string' && typeof a.kind === 'string'
    && a.op.length > 0 && a.kind.length > 0
    && a.op === b.op && a.kind === b.kind;
}

export const SHRINK_PHASES = Object.freeze(['Seed', 'Spans', 'Ddmin', 'Zero', 'Halve', 'Swap', 'Scan', 'Done']);

export class ShrinkCursor {
  constructor({ initialDraws, initialSpans = [], failureId = null, testCandidate, maxSteps = 2000 }) {
    if (!Array.isArray(initialDraws)) throw new TypeError('initialDraws must be an array');
    if (typeof testCandidate !== 'function') throw new TypeError('testCandidate must be a function');
    this.best = initialDraws.map(normalizeDraw);
    this.spans = initialSpans.map((s) => ({ ...s }));
    this.lockedFailureId = failureId ? { op: String(failureId.op), kind: String(failureId.kind) } : null;
    this.testCandidate = testCandidate;
    this.maxSteps = Math.max(1, Math.trunc(Number(maxSteps) || 2000));
    this.phase = 'Seed';
    this.phaseHistory = [];
    this.steps = 0;
    this.accepted = 0;
    this.secondaryFailuresRejected = 0;
    this.budgetHit = false;
    this.exhausted = false;
  }

  _enterPhase(name) {
    this.phase = name;
    this.phaseHistory.push(name);
  }

  _tryCandidate(candidate) {
    if (this.steps >= this.maxSteps) {
      this.budgetHit = true;
      return false;
    }
    if (!shortlexLt(candidate, this.best)) return false;
    this.steps++;
    const res = this.testCandidate(candidate);
    if (!res || !res.failed) return false;
    if (!sameFailureId(res.failureId, this.lockedFailureId)) {
      this.secondaryFailuresRejected++;
      return false;
    }
    this.best = candidate;
    if (Array.isArray(res.spans)) this.spans = res.spans.map((s) => ({ ...s }));
    this.accepted++;
    return true;
  }

  run() {
    // Phase 1: Seed — lock FailureId and verify witness reproduces
    this._enterPhase('Seed');
    const seedRes = this.testCandidate(this.best);
    if (!seedRes || !seedRes.failed || !seedRes.failureId?.op || !seedRes.failureId?.kind) {
      throw new Error('ShrinkCursor Seed phase failed: initial tape did not reproduce a failure with valid FailureId');
    }
    if (this.lockedFailureId) {
      if (!sameFailureId(seedRes.failureId, this.lockedFailureId)) {
        throw new Error(`ShrinkCursor Seed FailureId mismatch: expected ${JSON.stringify(this.lockedFailureId)}, got ${JSON.stringify(seedRes.failureId)}`);
      }
    } else {
      this.lockedFailureId = { op: String(seedRes.failureId.op), kind: String(seedRes.failureId.kind) };
    }
    if (Array.isArray(seedRes.spans) && seedRes.spans.length > 0) {
      this.spans = seedRes.spans.map((s) => ({ ...s }));
    }

    // Phase 2: Spans — delete largest recorded structural spans first
    this._enterPhase('Spans');
    let spanProgress = true;
    while (spanProgress && !this.budgetHit && this.spans.length > 0) {
      spanProgress = false;
      const ordered = this.spans
        .filter((s) => s.start >= 0 && s.end > s.start && s.end <= this.best.length)
        .sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
      const seen = new Set();
      for (const s of ordered) {
        if (this.budgetHit) break;
        const key = `${s.start}:${s.end}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const cand = this.best.slice(0, s.start).concat(this.best.slice(s.end));
        if (this._tryCandidate(cand)) {
          spanProgress = true;
          break;
        }
      }
    }

    // Phase 3: Ddmin — delta-debugging chunk deletion
    this._enterPhase('Ddmin');
    let n = 2;
    while (!this.budgetHit && this.best.length >= 2 && n <= this.best.length) {
      let reduced = false;
      const chunk = Math.max(1, Math.ceil(this.best.length / n));
      for (let start = 0; start < this.best.length && !this.budgetHit; start += chunk) {
        const end = Math.min(this.best.length, start + chunk);
        if (end - start >= this.best.length) continue;
        const cand = this.best.slice(0, start).concat(this.best.slice(end));
        if (this._tryCandidate(cand)) {
          n = Math.max(2, n - 1);
          reduced = true;
          break;
        }
      }
      if (!reduced) {
        if (n >= this.best.length) break;
        n = Math.min(this.best.length, n * 2);
      }
    }

    // Phase 4: Zero — zero individual non-zero draws
    this._enterPhase('Zero');
    for (let i = 0; i < this.best.length && !this.budgetHit; i++) {
      if (this.best[i] === 0n) continue;
      const cand = this.best.slice();
      cand[i] = 0n;
      this._tryCandidate(cand);
    }

    // Phase 5: Halve — binary search each remaining non-zero draw down toward 0n
    this._enterPhase('Halve');
    for (let i = 0; i < this.best.length && !this.budgetHit; i++) {
      let hi = this.best[i];
      if (hi <= 1n) continue;
      let lo = 0n;
      while (lo + 1n < hi && !this.budgetHit) {
        const mid = lo + ((hi - lo) >> 1n);
        const cand = this.best.slice();
        cand[i] = mid;
        if (this._tryCandidate(cand)) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
    }

    // Phase 6: Swap — eliminate adjacent inversions (best[i] > best[i+1])
    this._enterPhase('Swap');
    let swapProgress = true;
    while (swapProgress && !this.budgetHit) {
      swapProgress = false;
      for (let i = 0; i + 1 < this.best.length && !this.budgetHit; i++) {
        if (this.best[i] > this.best[i + 1]) {
          const cand = this.best.slice();
          const tmp = cand[i];
          cand[i] = cand[i + 1];
          cand[i + 1] = tmp;
          if (this._tryCandidate(cand)) {
            swapProgress = true;
          }
        }
      }
    }

    // Phase 7: Scan — final single-element delete and decrement fixpoint
    this._enterPhase('Scan');
    let scanProgress = true;
    while (scanProgress && !this.budgetHit) {
      scanProgress = false;
      for (let i = this.best.length - 1; i >= 0 && !this.budgetHit; i--) {
        const delCand = this.best.slice(0, i).concat(this.best.slice(i + 1));
        if (this._tryCandidate(delCand)) {
          scanProgress = true;
          break;
        }
      }
      if (scanProgress || this.budgetHit) continue;
      for (let i = 0; i < this.best.length && !this.budgetHit; i++) {
        if (this.best[i] === 0n) continue;
        const decCand = this.best.slice();
        decCand[i] = this.best[i] - 1n;
        if (this._tryCandidate(decCand)) {
          scanProgress = true;
        }
      }
    }

    // Phase 8: Done — honest exhaustion reporting
    this._enterPhase('Done');
    this.exhausted = !this.budgetHit;
    return {
      best: this.best.slice(),
      steps: this.steps,
      accepted: this.accepted,
      secondaryFailuresRejected: this.secondaryFailuresRejected,
      exhausted: this.exhausted,
      phase: this.phase,
      phaseHistory: this.phaseHistory.slice(),
      failureId: { ...this.lockedFailureId },
    };
  }
}

// ============================================================================
// 3. Proof Status & TrialLedger (pass@k vs pass^k grouped by artifact SHA-256)
// ============================================================================

export const ProofStatus = Object.freeze({
  Proved: 'Proved',
  Bounded: 'Bounded',
  Sampled: 'Sampled',
  Violated: 'Violated',
  Unknown: 'Unknown',
});

const VALID_PROOF_STATUSES = new Set(Object.values(ProofStatus));

export class Proof {
  constructor({ status, property = '', evidence = '', trials = 0, artifactDigest = '', counterexample = null, failureId = null, bound = null }) {
    if (!VALID_PROOF_STATUSES.has(status)) {
      throw new TypeError(`Invalid Proof status: ${status}`);
    }
    this.status = status;
    this.property = String(property);
    this.evidence = String(evidence);
    this.trials = Number(trials) || 0;
    this.artifactDigest = String(artifactDigest);
    this.counterexample = counterexample;
    this.failureId = failureId;
    this.bound = bound;
    Object.freeze(this);
  }

  static proved(opts = {}) { return new Proof({ ...opts, status: ProofStatus.Proved }); }
  static bounded(opts = {}) { return new Proof({ ...opts, status: ProofStatus.Bounded }); }
  static sampled(opts = {}) { return new Proof({ ...opts, status: ProofStatus.Sampled }); }
  static violated(opts = {}) { return new Proof({ ...opts, status: ProofStatus.Violated }); }
  static unknown(opts = {}) { return new Proof({ ...opts, status: ProofStatus.Unknown }); }

  assertProved() {
    if (this.status !== ProofStatus.Proved) {
      throw new Error(`Proof.assertProved() failed for "${this.property || 'property'}": status is "${this.status}" (cannot promote Sampled/Bounded/Violated/Unknown to Proved)`);
    }
    return this;
  }
}

export class TrialLedger {
  constructor() {
    this.byDigest = new Map();
  }

  record({ artifactDigest, passed, failureId = null, tape = null, durationMs = 0 }) {
    const digest = String(artifactDigest || '').trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(digest)) {
      throw new TypeError(`TrialLedger requires a 64-hex SHA-256 artifactDigest, got "${artifactDigest}"`);
    }
    let list = this.byDigest.get(digest);
    if (!list) {
      list = [];
      this.byDigest.set(digest, list);
    }
    list.push({
      passed: Boolean(passed),
      failureId: failureId ? { op: String(failureId.op || ''), kind: String(failureId.kind || '') } : null,
      tape: tape ? String(tape) : null,
      durationMs: Number(durationMs) || 0,
    });
  }

  digests() {
    return [...this.byDigest.keys()];
  }

  stats(artifactDigest) {
    const digest = String(artifactDigest || '').trim().toLowerCase();
    const list = this.byDigest.get(digest) || [];
    const n = list.length;
    let passed = 0;
    for (const r of list) if (r.passed) passed++;
    return {
      artifactDigest: digest,
      n,
      passed,
      failed: n - passed,
      passRate: n > 0 ? passed / n : 0,
    };
  }

  passAtK(artifactDigest, k) {
    if (!Number.isSafeInteger(k) || k < 1) {
      throw new RangeError(`k must be a positive integer, got ${k}`);
    }
    const { n, passed: c } = this.stats(artifactDigest);
    if (n < k) {
      throw new RangeError(`Cannot compute pass@${k} from only ${n} recorded trials`);
    }
    if (n - c < k) return 1;
    let failProd = 1;
    for (let i = 0; i < k; i++) {
      failProd *= (n - c - i) / (n - i);
    }
    return 1 - failProd;
  }

  passPowK(artifactDigest, k) {
    if (!Number.isSafeInteger(k) || k < 1) {
      throw new RangeError(`k must be a positive integer, got ${k}`);
    }
    const { n, passed: c } = this.stats(artifactDigest);
    if (n < 1) {
      throw new RangeError(`Cannot compute pass^${k} with 0 recorded trials`);
    }
    return (c / n) ** k;
  }
}

// ============================================================================
// 4. Fail-First Mutation Gate: breaks / allBreak
// ============================================================================

export const MutationOutcome = Object.freeze({
  Caught: 'Caught',
  WrongFailure: 'WrongFailure',
  Survived: 'Survived',
});

export function breaks(name, verdict, opts = {}) {
  const label = String(name || '').trim();
  if (!label) throw new TypeError('breaks() requires a non-empty mutant name');
  const expectedOp = opts?.expectedOp !== undefined ? String(opts.expectedOp) : null;
  const expectedKind = opts?.expectedKind !== undefined ? String(opts.expectedKind) : null;
  if (!expectedOp && !expectedKind) {
    throw new TypeError(`breaks("${label}") must pin expectedOp and/or expectedKind (anti-vacuity)`);
  }
  if (!verdict || verdict.status !== ProofStatus.Violated) {
    return Object.freeze({
      name: label,
      outcome: MutationOutcome.Survived,
      ok: false,
      actualStatus: verdict?.status ?? 'missing',
      actualFailureId: verdict?.failureId ?? null,
    });
  }
  const actual = verdict.failureId || null;
  const opOk = !expectedOp || actual?.op === expectedOp;
  const kindOk = !expectedKind || actual?.kind === expectedKind;
  if (!opOk || !kindOk) {
    return Object.freeze({
      name: label,
      outcome: MutationOutcome.WrongFailure,
      ok: false,
      expected: { op: expectedOp, kind: expectedKind },
      actual,
    });
  }
  return Object.freeze({
    name: label,
    outcome: MutationOutcome.Caught,
    ok: true,
    failureId: actual,
  });
}

export function allBreak(checks) {
  if (!Array.isArray(checks) || checks.length === 0) {
    return Object.freeze({
      ok: false,
      reason: 'empty_mutation_suite',
      total: 0,
      caught: 0,
      wrongFailure: 0,
      survived: 0,
      results: [],
      assertAllCaught() {
        throw new Error('allBreak failed: empty mutation check list is rejected (anti-vacuity)');
      },
    });
  }
  let caught = 0;
  let wrongFailure = 0;
  let survived = 0;
  for (const c of checks) {
    if (c?.outcome === MutationOutcome.Caught && c.ok === true) caught++;
    else if (c?.outcome === MutationOutcome.WrongFailure) wrongFailure++;
    else survived++;
  }
  const ok = caught === checks.length;
  return Object.freeze({
    ok,
    reason: ok ? 'all_caught' : 'mutant_escaped_or_wrong_failure',
    total: checks.length,
    caught,
    wrongFailure,
    survived,
    results: checks.slice(),
    assertAllCaught() {
      if (!ok) {
        const bad = checks.filter((c) => !c?.ok).map((c) => `${c?.name || 'unnamed'}:${c?.outcome || 'invalid'}`).join(', ');
        throw new Error(`allBreak failed (${caught}/${checks.length} caught, ${wrongFailure} wrongFailure, ${survived} survived): ${bad}`);
      }
      return this;
    },
  });
}

// ============================================================================
// 5. ReachTracker (Anti-Vacuity) + SwarmMask (64-bit Feature Interaction)
// ============================================================================

export const ReachKind = Object.freeze({
  Always: 'Always',
  Sometimes: 'Sometimes',
  Reachable: 'Reachable',
  Unreachable: 'Unreachable',
  AlwaysOrUnreachable: 'AlwaysOrUnreachable',
});

const VALID_REACH_KINDS = new Set(Object.values(ReachKind));

export class ReachTracker {
  constructor() {
    this.expectations = new Map();
    this.counts = new Map();
    this.watermarks = new Map();
  }

  expect(name, kind, opts = {}) {
    const key = String(name || '').trim();
    if (!key) throw new TypeError('ReachTracker.expect requires a non-empty name');
    if (!VALID_REACH_KINDS.has(kind)) throw new TypeError(`Invalid ReachKind: ${kind}`);
    this.expectations.set(key, {
      name: key,
      kind,
      minAtMost: opts?.minAtMost,
      maxAtLeast: opts?.maxAtLeast,
    });
    if (!this.counts.has(key)) this.counts.set(key, { hits: 0, total: 0 });
    return this;
  }

  hit(name, cond = true) {
    const key = String(name || '').trim();
    let rec = this.counts.get(key);
    if (!rec) {
      rec = { hits: 0, total: 0 };
      this.counts.set(key, rec);
    }
    rec.total++;
    if (cond) rec.hits++;
    return Boolean(cond);
  }

  observe(name, cond) {
    return this.hit(name, Boolean(cond));
  }

  watermark(name, value) {
    const key = String(name || '').trim();
    const num = Number(value);
    if (!Number.isFinite(num)) return;
    let wm = this.watermarks.get(key);
    if (!wm) {
      wm = { min: num, max: num, count: 1 };
      this.watermarks.set(key, wm);
    } else {
      if (num < wm.min) wm.min = num;
      if (num > wm.max) wm.max = num;
      wm.count++;
    }
  }

  evaluate() {
    if (this.expectations.size === 0) {
      return { ok: false, failures: ['No reachability expectations registered (vacuous tracker)'], details: [] };
    }
    const failures = [];
    const details = [];
    for (const [key, exp] of this.expectations) {
      const rec = this.counts.get(key) || { hits: 0, total: 0 };
      const wm = this.watermarks.get(key) || null;
      let passed = false;
      switch (exp.kind) {
        case ReachKind.Always:
          passed = rec.total > 0 && rec.hits === rec.total;
          break;
        case ReachKind.Sometimes:
          passed = rec.total > 0 && rec.hits > 0;
          break;
        case ReachKind.Reachable:
          passed = rec.hits > 0;
          break;
        case ReachKind.Unreachable:
          passed = rec.hits === 0;
          break;
        case ReachKind.AlwaysOrUnreachable:
          passed = rec.hits === 0 || rec.hits === rec.total;
          break;
      }
      if (passed && exp.minAtMost !== undefined) {
        if (!wm || wm.min > exp.minAtMost) passed = false;
      }
      if (passed && exp.maxAtLeast !== undefined) {
        if (!wm || wm.max < exp.maxAtLeast) passed = false;
      }
      details.push({ name: key, kind: exp.kind, hits: rec.hits, total: rec.total, watermark: wm, passed });
      if (!passed) {
        failures.push(`${key} (${exp.kind}): hits=${rec.hits}/${rec.total}${wm ? ` wm=[${wm.min},${wm.max}]` : ''}`);
      }
    }
    return { ok: failures.length === 0, failures, details };
  }

  assertAll() {
    const res = this.evaluate();
    if (!res.ok) {
      throw new Error(`ReachTracker.assertAll() failed:\n - ${res.failures.join('\n - ')}`);
    }
    return res;
  }
}

export class SwarmMask {
  constructor(names, bits = 0n) {
    if (!Array.isArray(names) || names.length === 0 || names.length > 64) {
      throw new RangeError('SwarmMask requires 1..64 feature names');
    }
    this.names = names.map((n) => String(n));
    this.indexByName = new Map(this.names.map((n, i) => [n, i]));
    if (this.indexByName.size !== this.names.length) {
      throw new TypeError('SwarmMask feature names must be unique');
    }
    const widthMask = this.names.length === 64 ? MASK64 : ((1n << BigInt(this.names.length)) - 1n);
    this.bits = (typeof bits === 'bigint' ? bits : BigInt(bits)) & widthMask;
  }

  has(index) {
    if (!Number.isSafeInteger(index) || index < 0 || index >= this.names.length) return false;
    return ((this.bits >> BigInt(index)) & 1n) === 1n;
  }

  isEnabled(name) {
    const idx = this.indexByName.get(String(name));
    return idx !== undefined ? this.has(idx) : false;
  }

  withBit(index, on) {
    if (!Number.isSafeInteger(index) || index < 0 || index >= this.names.length) {
      throw new RangeError(`Bit index out of range: ${index}`);
    }
    const bit = 1n << BigInt(index);
    return new SwarmMask(this.names, on ? (this.bits | bit) : (this.bits & ~bit));
  }

  enabledIndices() {
    const out = [];
    for (let i = 0; i < this.names.length; i++) if (this.has(i)) out.push(i);
    return out;
  }

  enabledNames() {
    return this.enabledIndices().map((i) => this.names[i]);
  }

  popcount() {
    let x = this.bits;
    let c = 0;
    while (x !== 0n) {
      x &= (x - 1n);
      c++;
    }
    return c;
  }

  pickEnabled(tape, candidates = null) {
    const pool = Array.isArray(candidates)
      ? candidates.filter((c) => this.isEnabled(c))
      : this.enabledNames();
    if (!pool.length) return null;
    return tape.choose(pool);
  }

  toHex() {
    return '0x' + this.bits.toString(16);
  }
}

export function swarmMask(names, seed = 0n, { prob = 0.5, ensureNonEmpty = true } = {}) {
  const rng = new SplitMix64(seed);
  const threshold = Math.max(0, Math.min(1000, Math.round(prob * 1000)));
  let bits = 0n;
  for (let i = 0; i < names.length; i++) {
    if (rng.pick(1000) < threshold) bits |= (1n << BigInt(i));
  }
  if (ensureNonEmpty && bits === 0n && names.length > 0) {
    bits = 1n << BigInt(rng.pick(names.length));
  }
  return new SwarmMask(names, bits);
}

export function swarmFaultMask(names, seed = 0n, { minFaults = 1, maxFaults = 3 } = {}) {
  const rng = new SplitMix64(seed);
  const cap = Math.min(names.length, Math.max(1, maxFaults));
  const lo = Math.min(cap, Math.max(0, minFaults));
  const k = lo + rng.pick(cap - lo + 1);
  const indices = names.map((_, i) => i);
  let bits = 0n;
  for (let c = 0; c < k; c++) {
    const pickIdx = c + rng.pick(indices.length - c);
    const tmp = indices[c];
    indices[c] = indices[pickIdx];
    indices[pickIdx] = tmp;
    bits |= (1n << BigInt(indices[c]));
  }
  return new SwarmMask(names, bits);
}

export function shrinkFailingMask(initialMask, failsFn) {
  if (!(initialMask instanceof SwarmMask)) {
    throw new TypeError('shrinkFailingMask requires a SwarmMask instance');
  }
  if (typeof failsFn !== 'function') {
    throw new TypeError('shrinkFailingMask requires a failsFn(mask) => boolean');
  }
  if (!failsFn(initialMask)) {
    throw new Error('shrinkFailingMask: initial mask did not trigger failure');
  }
  let best = initialMask;
  let steps = 0;
  let active = best.enabledIndices();

  // Delta-debugging drop halves first when many bits are active
  let n = 2;
  while (active.length >= 2 && n <= active.length) {
    let reduced = false;
    const chunk = Math.max(1, Math.ceil(active.length / n));
    for (let start = 0; start < active.length; start += chunk) {
      const end = Math.min(active.length, start + chunk);
      if (end - start >= active.length) continue;
      let candBits = best.bits;
      for (let j = start; j < end; j++) candBits &= ~(1n << BigInt(active[j]));
      const cand = new SwarmMask(best.names, candBits);
      steps++;
      if (failsFn(cand)) {
        best = cand;
        active = best.enabledIndices();
        n = Math.max(2, n - 1);
        reduced = true;
        break;
      }
    }
    if (!reduced) {
      if (n >= active.length) break;
      n = Math.min(active.length, n * 2);
    }
  }

  // Final single-bit 1-minimality pass
  let progress = true;
  while (progress) {
    progress = false;
    for (const bitIdx of best.enabledIndices()) {
      const cand = best.withBit(bitIdx, false);
      steps++;
      if (failsFn(cand)) {
        best = cand;
        progress = true;
        break;
      }
    }
  }

  return {
    minimalMask: best,
    removedCount: initialMask.popcount() - best.popcount(),
    popcount: best.popcount(),
    steps,
  };
}

// ============================================================================
// 6. In-Memory Fixpoint with SHA-256 Cycle Detection + Base-Digest CAS Commit & Rollback
// ============================================================================

export const MAX_FIX_PASSES = 8;

export class FixpointCycleError extends Error {
  constructor(message, pass, cycleStartPass) {
    super(message);
    this.name = 'FixpointCycleError';
    this.pass = pass;
    this.cycleStartPass = cycleStartPass;
  }
}

export class FixpointDivergenceError extends Error {
  constructor(message, maxPasses) {
    super(message);
    this.name = 'FixpointDivergenceError';
    this.maxPasses = maxPasses;
  }
}

export class CasConflictError extends Error {
  constructor(message, path) {
    super(message);
    this.name = 'CasConflictError';
    this.path = path;
  }
}

function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function toBuffer(val) {
  if (Buffer.isBuffer(val)) return val;
  if (val instanceof Uint8Array) return Buffer.from(val);
  return Buffer.from(String(val ?? ''), 'utf8');
}

function compositeStateDigest(sortedPaths, contentMap) {
  const h = createHash('sha256');
  for (const p of sortedPaths) {
    const val = contentMap.get(p);
    h.update(p);
    h.update('\0');
    if (val === null || val === undefined) {
      h.update('<ABSENT>');
    } else {
      h.update(sha256Buffer(toBuffer(val)));
    }
    h.update('\n');
  }
  return h.digest('hex');
}

export function applyFixpointCas(filePaths, transformFn, opts = {}) {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
    throw new TypeError('applyFixpointCas requires a non-empty filePaths array');
  }
  if (typeof transformFn !== 'function') {
    throw new TypeError('applyFixpointCas requires a transformFn');
  }
  const maxPasses = Math.max(1, Math.trunc(Number(opts.maxPasses ?? MAX_FIX_PASSES)));
  const fsOps = {
    existsSync: opts.fsOps?.existsSync ?? nodeFs.existsSync,
    readFileSync: opts.fsOps?.readFileSync ?? nodeFs.readFileSync,
    writeFileSync: opts.fsOps?.writeFileSync ?? nodeFs.writeFileSync,
    renameSync: opts.fsOps?.renameSync ?? nodeFs.renameSync,
    unlinkSync: opts.fsOps?.unlinkSync ?? nodeFs.unlinkSync,
  };
  const sortedPaths = [...new Set(filePaths.map((p) => String(p)))].sort();

  // 1. Read base snapshot & SHA-256 digests in memory
  const baseState = new Map();
  let current = new Map();
  for (const p of sortedPaths) {
    const existed = fsOps.existsSync(p);
    const bytes = existed ? fsOps.readFileSync(p) : null;
    const sha256 = bytes !== null ? sha256Buffer(bytes) : null;
    baseState.set(p, { existed, bytes, sha256 });
    current.set(p, bytes !== null ? Buffer.from(bytes) : null);
  }

  // 2. Run in-memory fixpoint loop with SHA-256 cycle detection
  let prevDigest = compositeStateDigest(sortedPaths, current);
  const seenDigests = new Map([[prevDigest, 0]]);
  let converged = false;
  let passes = 0;

  for (let pass = 1; pass <= maxPasses; pass++) {
    passes = pass;
    const nextRaw = transformFn(new Map(current), pass);
    if (!(nextRaw instanceof Map)) {
      throw new TypeError(`transformFn must return a Map<path, Buffer|string|null> on pass ${pass}`);
    }
    const next = new Map();
    for (const p of sortedPaths) {
      const v = nextRaw.has(p) ? nextRaw.get(p) : current.get(p);
      next.set(p, v === null || v === undefined ? null : toBuffer(v));
    }
    const nextDigest = compositeStateDigest(sortedPaths, next);
    if (nextDigest === prevDigest) {
      current = next;
      converged = true;
      break;
    }
    if (seenDigests.has(nextDigest)) {
      throw new FixpointCycleError(
        `Fixpoint cycle detected on pass ${pass} (repeated state from pass ${seenDigests.get(nextDigest)})`,
        pass,
        seenDigests.get(nextDigest),
      );
    }
    seenDigests.set(nextDigest, pass);
    current = next;
    prevDigest = nextDigest;
  }

  if (!converged) {
    throw new FixpointDivergenceError(`Fixpoint failed to converge within MAX_FIX_PASSES=${maxPasses}`, maxPasses);
  }

  // Optional hook for deterministic CAS race testing before pre-flight check
  if (typeof opts.onBeforeCasCheck === 'function') opts.onBeforeCasCheck();

  // 3. Base-digest CAS pre-flight check on every target file before touching disk
  for (const p of sortedPaths) {
    const base = baseState.get(p);
    const nowExists = fsOps.existsSync(p);
    const nowSha = nowExists ? sha256Buffer(fsOps.readFileSync(p)) : null;
    if (nowSha !== base.sha256) {
      throw new CasConflictError(`CAS conflict on ${p}: expected base digest ${base.sha256}, found ${nowSha}`, p);
    }
  }

  // Identify changed files
  const changed = [];
  const nonce = Math.random().toString(16).slice(2, 10);
  for (let i = 0; i < sortedPaths.length; i++) {
    const p = sortedPaths[i];
    const base = baseState.get(p);
    const targetBytes = current.get(p);
    const targetSha = targetBytes !== null ? sha256Buffer(targetBytes) : null;
    if (targetSha === base.sha256) continue;
    changed.push({
      path: p,
      base,
      targetBytes,
      targetSha,
      tmpPath: `${p}.${process.pid}.${nonce}.${i}.tmp`,
    });
  }

  if (changed.length === 0) {
    return { converged: true, passes, changed: [], rolledBack: false };
  }

  // 4. Atomic stage + rename commit with non-clobbering reverse-order rollback on fault
  const staged = [];
  const committed = [];
  try {
    for (const item of changed) {
      if (item.targetBytes !== null) {
        staged.push(item);
        fsOps.writeFileSync(item.tmpPath, item.targetBytes);
      }
    }
    for (const item of changed) {
      if (item.targetBytes !== null) {
        fsOps.renameSync(item.tmpPath, item.path);
      } else if (fsOps.existsSync(item.path)) {
        fsOps.unlinkSync(item.path);
      }
      committed.push(item);
    }
  } catch (err) {
    for (const item of staged) {
      try { if (fsOps.existsSync(item.tmpPath)) fsOps.unlinkSync(item.tmpPath); } catch { /* ignore */ }
    }
    const unrestored = [];
    for (let i = committed.length - 1; i >= 0; i--) {
      const item = committed[i];
      const rbTmp = `${item.path}.${process.pid}.${nonce}.rb.${i}.tmp`;
      try {
        // Non-clobbering CAS guard: only restore if current disk bytes still match what we published.
        const curExists = nodeFs.existsSync(item.path);
        const curSha = curExists ? sha256Buffer(nodeFs.readFileSync(item.path)) : null;
        if (curSha !== item.targetSha) {
          unrestored.push(item.path);
          continue;
        }
        if (item.base.existed && item.base.bytes !== null) {
          nodeFs.writeFileSync(rbTmp, item.base.bytes);
          nodeFs.renameSync(rbTmp, item.path);
        } else if (!item.base.existed && curExists) {
          nodeFs.unlinkSync(item.path);
        }
      } catch {
        try { if (nodeFs.existsSync(rbTmp)) nodeFs.unlinkSync(rbTmp); } catch { /* ignore */ }
        unrestored.push(item.path);
      }
    }
    err.rolledBack = unrestored.length === 0;
    err.unrestored = unrestored;
    throw err;
  }

  return {
    converged: true,
    passes,
    changed: changed.map((c) => ({ path: c.path, sha256: c.targetSha })),
    rolledBack: false,
  };
}
