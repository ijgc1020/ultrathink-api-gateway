// Blood Proof Lattice, TrialLedger, Mutation Break Gate, ReachTracker, and Groce SwarmMask
// Zero-dependency Node 22 ESM port matching anomalyco/blood pkg/verify/{model,assert,break_gate,reach}.blood.

import { U64_MAX, toU64, decodeToken } from './tape.mjs';

export function failureId({ suite = null, op, kind }) {
  const normSuite = suite && String(suite).length > 0 ? String(suite) : null;
  return Object.freeze({
    suite: normSuite,
    op: String(op),
    kind: String(kind),
  });
}

export function failureIdEquals(a, b) {
  if (!a || !b) return false;
  return (a.suite ?? null) === (b.suite ?? null) && a.op === b.op && a.kind === b.kind;
}

export function failureIdText(id) {
  return id.suite ? `${id.suite} ${id.op} ${id.kind}` : `${id.op} ${id.kind}`;
}

export const UnknownReason = Object.freeze({
  NoTrials: 'NoTrials',
  AllRejected: 'AllRejected',
  EmptyProperties: 'EmptyProperties',
  IncompleteSpace: 'IncompleteSpace',
  BudgetExceeded: 'BudgetExceeded',
  DriftedReplay: 'DriftedReplay',
  FoldedLiveness: 'FoldedLiveness',
  InvalidSpec: 'InvalidSpec',
  Internal: 'Internal',
});

export const Proof = Object.freeze({
  Proved(stats = {}) {
    return Object.freeze({ tag: 'Proved', stats: Object.freeze({ ...stats }) });
  },
  Bounded(info = {}) {
    return Object.freeze({
      tag: 'Bounded',
      states: info.states ?? 0,
      edges: info.edges ?? 0,
      depth: info.depth ?? 0,
      reason: info.reason ?? 'MaxStates',
    });
  },
  Sampled(info = {}) {
    return Object.freeze({
      tag: 'Sampled',
      accepted: info.accepted ?? 0,
      rejected: info.rejected ?? 0,
      masked: info.masked ?? 0,
    });
  },
  Violated(info) {
    if (!info || !info.id) {
      throw new TypeError('Proof.Violated requires an id');
    }
    return Object.freeze({
      tag: 'Violated',
      id: failureId(info.id),
      detail: String(info.detail ?? ''),
      witness: info.witness ?? null,
      secondary: Object.freeze((info.secondary ?? []).map((s) => failureId(s))),
    });
  },
  Unknown(reason, detail = '') {
    return Object.freeze({
      tag: 'Unknown',
      reason: String(reason),
      detail: String(detail),
    });
  },
});

export function proofToken(proof) {
  if (!proof || proof.tag !== 'Violated') return null;
  const w = proof.witness;
  if (!w) return null;
  if (typeof w.token === 'string' && w.token.length > 0) return w.token;
  if (w.origin && typeof w.origin.token === 'string' && w.origin.token.length > 0) {
    return w.origin.token;
  }
  return null;
}

export function formatProof(proof) {
  if (!proof || typeof proof !== 'object') return `invalid(${String(proof)})`;
  switch (proof.tag) {
    case 'Proved': {
      const s = proof.stats ?? {};
      if ('calls' in s) {
        return `proved (${s.calls} calls, ${s.configs ?? 0} configs, ${s.keys ?? 0} keys)`;
      }
      return `proved (${s.states ?? 0} states, ${s.edges ?? 0} edges, depth ${s.depth ?? 0})`;
    }
    case 'Bounded':
      return `bounded at ${proof.states} states, ${proof.edges} edges, depth ${proof.depth} (${proof.reason})`;
    case 'Sampled':
      return `sampled (${proof.accepted} accepted, ${proof.rejected} rejected, ${proof.masked} masked)`;
    case 'Unknown':
      return `unknown (${proof.reason}): ${proof.detail}`;
    case 'Violated': {
      const tok = proofToken(proof);
      const suffix = tok ? ` [replay: ${tok}]` : '';
      return `violated ${failureIdText(proof.id)}: ${proof.detail}${suffix}`;
    }
    default:
      return `unknown-tag(${String(proof.tag)})`;
  }
}

export function assertProved(proof) {
  if (!proof || proof.tag !== 'Proved') {
    throw new Error(`expected Proved, got ${formatProof(proof)}`);
  }
  return proof;
}

export function assertOk(proof) {
  if (!proof || (proof.tag !== 'Proved' && proof.tag !== 'Sampled')) {
    throw new Error(`expected Proved or Sampled, got ${formatProof(proof)}`);
  }
  return proof;
}

export function assertViolated(proof) {
  if (!proof || proof.tag !== 'Violated') {
    throw new Error(`expected Violated, got ${formatProof(proof)}`);
  }
  return proof;
}

// ---------------------------------------------------------------------------
// TrialLedger: pass@k, pass^k, first-attempt rate, recovery rate
// Grouped STRICTLY by artifactDigest — pre-repair and post-repair NEVER pool!
// ---------------------------------------------------------------------------

function unbiasedPassAtK(n, c, k) {
  if (n <= 0 || k <= 0) return 0;
  if (c <= 0) return 0;
  if (n - c < k) return 1;
  // Exact 1 - prod_{i=0..k-1} (n - c - i) / (n - i)
  let failProb = 1;
  for (let i = 0; i < k; i += 1) {
    failProb *= (n - c - i) / (n - i);
  }
  return 1 - failProb;
}

export class TrialLedger {
  constructor() {
    this._groups = new Map(); // artifactDigest -> Array<{ artifactDigest, passed, attempt, detail }>
  }

  record({ artifactDigest, passed, attempt = 1, detail = '' }) {
    if (typeof artifactDigest !== 'string' || artifactDigest.length === 0) {
      throw new TypeError('TrialLedger.record requires a non-empty string artifactDigest');
    }
    if (typeof passed !== 'boolean') {
      throw new TypeError('TrialLedger.record requires a boolean passed');
    }
    const att = Number(attempt);
    if (!Number.isInteger(att) || att < 1) {
      throw new RangeError(`TrialLedger.record requires integer attempt >= 1, got ${attempt}`);
    }
    let list = this._groups.get(artifactDigest);
    if (!list) {
      list = [];
      this._groups.set(artifactDigest, list);
    }
    const entry = Object.freeze({
      artifactDigest,
      passed,
      attempt: att,
      detail: String(detail ?? ''),
    });
    list.push(entry);
    return entry;
  }

  digests() {
    return Array.from(this._groups.keys());
  }

  entriesFor(artifactDigest) {
    return (this._groups.get(artifactDigest) ?? []).slice();
  }

  passAtK(artifactDigest, k) {
    const list = this._groups.get(artifactDigest);
    if (!list || list.length === 0) return 0;
    const n = list.length;
    const c = list.reduce((acc, r) => acc + (r.passed ? 1 : 0), 0);
    const kk = k === undefined ? n : Number(k);
    return unbiasedPassAtK(n, c, kk);
  }

  passPowK(artifactDigest, k) {
    const list = this._groups.get(artifactDigest);
    if (!list || list.length === 0) return 0;
    const n = list.length;
    const c = list.reduce((acc, r) => acc + (r.passed ? 1 : 0), 0);
    const kk = k === undefined ? n : Number(k);
    if (kk <= 0) return 0;
    return (c / n) ** kk;
  }

  summaryFor(artifactDigest, k) {
    const list = this._groups.get(artifactDigest);
    if (!list || list.length === 0) {
      return Object.freeze({
        artifactDigest,
        totalRuns: 0,
        passedRuns: 0,
        failedRuns: 0,
        k: k ?? 0,
        passAtK: 0,
        passPowK: 0,
        firstAttemptRate: null,
        recoveryRate: null,
      });
    }
    const totalRuns = list.length;
    const passedRuns = list.reduce((acc, r) => acc + (r.passed ? 1 : 0), 0);
    const failedRuns = totalRuns - passedRuns;
    const kk = k === undefined ? totalRuns : Number(k);

    const firstAttempts = list.filter((r) => r.attempt === 1);
    const firstAttemptRate = firstAttempts.length === 0
      ? null
      : firstAttempts.reduce((acc, r) => acc + (r.passed ? 1 : 0), 0) / firstAttempts.length;

    const retries = list.filter((r) => r.attempt > 1);
    const recoveryRate = retries.length === 0
      ? null
      : retries.reduce((acc, r) => acc + (r.passed ? 1 : 0), 0) / retries.length;

    return Object.freeze({
      artifactDigest,
      totalRuns,
      passedRuns,
      failedRuns,
      k: kk,
      passAtK: unbiasedPassAtK(totalRuns, passedRuns, kk),
      passPowK: kk > 0 ? (passedRuns / totalRuns) ** kk : 0,
      firstAttemptRate,
      recoveryRate,
    });
  }

  allSummaries(k) {
    const out = {};
    for (const digest of this._groups.keys()) {
      out[digest] = this.summaryFor(digest, k);
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// Fail-first mutation break gate: breaks() & allBreak()
// ---------------------------------------------------------------------------

function validReplayLine(token) {
  if (!token || typeof token !== 'string') return '';
  try {
    const rp = decodeToken(token);
    if (!rp.suite || rp.suite.length === 0) return '';
    return `\n  replay token: ${token}`;
  } catch {
    return '';
  }
}

export function breaks(mutant, proof, options = {}) {
  const mutantName = String(mutant);
  const wantOp = options?.op ?? null;
  const wantKind = options?.kind ?? null;

  if (proof && proof.tag === 'Violated') {
    const opOk = wantOp === null || proof.id.op === wantOp;
    const kindOk = wantKind === null || proof.id.kind === wantKind;
    const token = proofToken(proof);
    if (opOk && kindOk) {
      return Object.freeze({
        tag: 'Caught',
        mutant: mutantName,
        id: proof.id,
        token,
        detail: proof.detail,
      });
    }
    const why = `${mutantName} tripped ${proof.id.op} ${proof.id.kind}, expected ${wantOp ?? '*'} ${wantKind ?? '*'}`;
    return Object.freeze({
      tag: 'WrongFailure',
      mutant: mutantName,
      id: proof.id,
      token,
      why,
    });
  }

  const kind = proof?.tag ?? 'Unknown';
  const why = `${mutantName} survived (${formatProof(proof)}): a check you have never seen fail proves nothing`;
  return Object.freeze({
    tag: 'Survived',
    mutant: mutantName,
    kind,
    why,
  });
}

export function allBreak(verdicts) {
  if (!Array.isArray(verdicts) || verdicts.length === 0) {
    return Object.freeze({
      ok: false,
      count: 0,
      error: 'no mutants checked: a check you have never seen fail proves nothing',
    });
  }
  for (let i = 0; i < verdicts.length; i += 1) {
    const v = verdicts[i];
    if (!v || v.tag !== 'Caught') {
      if (v?.tag === 'WrongFailure') {
        return Object.freeze({
          ok: false,
          count: 0,
          verdict: v,
          error: `${v.why}${validReplayLine(v.token)}`,
        });
      }
      return Object.freeze({
        ok: false,
        count: 0,
        verdict: v ?? null,
        error: v?.why ?? `mutant at index ${i} was not Caught`,
      });
    }
  }
  return Object.freeze({ ok: true, count: verdicts.length });
}

export function assertAllBreak(verdicts) {
  const res = allBreak(verdicts);
  if (!res.ok) {
    throw new Error(res.error);
  }
  return res;
}

// ---------------------------------------------------------------------------
// Antithesis-style ReachTracker & Guidance Watermarks
// ---------------------------------------------------------------------------

export const ReachKind = Object.freeze({
  Always: 'Always',
  AlwaysOrUnreachable: 'AlwaysOrUnreachable',
  Sometimes: 'Sometimes',
  Reachable: 'Reachable',
  Unreachable: 'Unreachable',
});

const REACH_KIND_LABEL = Object.freeze({
  Always: 'always',
  AlwaysOrUnreachable: 'always_or_unreachable',
  Sometimes: 'sometimes',
  Reachable: 'reachable',
  Unreachable: 'unreachable',
});

export const WatermarkDir = Object.freeze({
  Maximize: 'Maximize',
  Minimize: 'Minimize',
});

export const ReachMismatch = Object.freeze({
  SiteKind: 'SiteKind',
  WatermarkDir: 'WatermarkDir',
});

export const ReachBreach = Object.freeze({
  Immediate: 'Immediate',
  EndOfRun: 'EndOfRun',
});

function sameReachFailureKey(a, b) {
  if (a.tag !== b.tag || a.name !== b.name) return false;
  if (a.tag === 'Contract') return a.kind === b.kind;
  return a.mismatch === b.mismatch;
}

function sameReachFailure(a, b) {
  return sameReachFailureKey(a, b) && a.detail === b.detail && a.breach === b.breach;
}

export class ReachTracker {
  constructor() {
    this._sites = [];
    this._siteIx = new Map();
    this._marks = [];
    this._markIx = new Map();
    this._firstFailure = null;
    this._mismatches = [];
  }

  sitesLen() {
    return this._sites.length;
  }

  _noteImmediate(f) {
    if (this._firstFailure === null) {
      this._firstFailure = f;
    }
  }

  _noteMismatch(mf) {
    const dup = this._mismatches.some((m) => sameReachFailure(m, mf));
    if (!dup) {
      if (this._firstFailure === null) {
        this._firstFailure = mf;
      }
      this._mismatches.push(mf);
    } else {
      this._noteImmediate(mf);
    }
  }

  _ensureSite(name, kind) {
    if (!REACH_KIND_LABEL[kind]) {
      throw new TypeError(`Unknown ReachKind: ${kind}`);
    }
    const key = String(name);
    if (this._siteIx.has(key)) {
      const idx = this._siteIx.get(key);
      const prev = this._sites[idx].kind;
      if (prev !== kind) {
        this._noteMismatch(Object.freeze({
          tag: 'Mismatch',
          name: key,
          mismatch: ReachMismatch.SiteKind,
          detail: `reach site '${key}' declared as ${REACH_KIND_LABEL[prev]} then used as ${REACH_KIND_LABEL[kind]}`,
        }));
        return null;
      }
      return idx;
    }
    const idx = this._sites.length;
    this._siteIx.set(key, idx);
    this._sites.push({ name: key, kind, hits: 0, trueHits: 0 });
    return idx;
  }

  _addSiteCounts(idx, addHits, addTrue) {
    const site = this._sites[idx];
    const prevFalse = Math.max(0, site.hits - site.trueHits);
    const addFalse = Math.max(0, addHits - addTrue);
    const hadFalse = prevFalse > 0 || addFalse > 0;
    const newHits = site.hits + addHits;
    const rawTrue = site.trueHits + addTrue;
    let newTrue = rawTrue;
    if (hadFalse && rawTrue >= newHits && newHits > 0) {
      newTrue = newHits - 1;
    } else if (rawTrue > newHits) {
      newTrue = newHits;
    }
    site.hits = newHits;
    site.trueHits = newTrue;
    return [newHits, newTrue];
  }

  expect(kind, name) {
    this._ensureSite(name, kind);
  }

  observe(kind, name, cond = true) {
    switch (kind) {
      case ReachKind.Always:
        return this.always(name, Boolean(cond));
      case ReachKind.AlwaysOrUnreachable:
        return this.alwaysOrUnreachable(name, Boolean(cond));
      case ReachKind.Sometimes:
        return this.sometimes(name, Boolean(cond));
      case ReachKind.Reachable:
        this.reachable(name);
        return true;
      case ReachKind.Unreachable:
        this.unreachable(name);
        return false;
      default:
        throw new TypeError(`Unknown ReachKind: ${kind}`);
    }
  }

  _recordAlways(name, kind, cond) {
    const idx = this._ensureSite(name, kind);
    if (idx === null) return cond;
    const [hits, trueHits] = this._addSiteCounts(idx, 1, cond ? 1 : 0);
    if (!cond) {
      const falseHits = hits - trueHits;
      this._noteImmediate(Object.freeze({
        tag: 'Contract',
        name: String(name),
        kind,
        breach: ReachBreach.Immediate,
        detail: `${REACH_KIND_LABEL[kind]} '${name}' failed (true=${trueHits}, false=${falseHits})`,
      }));
    }
    return cond;
  }

  always(name, cond) {
    return this._recordAlways(name, ReachKind.Always, Boolean(cond));
  }

  alwaysOrUnreachable(name, cond) {
    return this._recordAlways(name, ReachKind.AlwaysOrUnreachable, Boolean(cond));
  }

  sometimes(name, cond) {
    const idx = this._ensureSite(name, ReachKind.Sometimes);
    if (idx === null) return Boolean(cond);
    this._addSiteCounts(idx, 1, cond ? 1 : 0);
    return Boolean(cond);
  }

  reachable(name) {
    const idx = this._ensureSite(name, ReachKind.Reachable);
    if (idx === null) return;
    this._addSiteCounts(idx, 1, 1);
  }

  unreachable(name) {
    const idx = this._ensureSite(name, ReachKind.Unreachable);
    if (idx === null) return;
    const [hits] = this._addSiteCounts(idx, 1, 0);
    this._noteImmediate(Object.freeze({
      tag: 'Contract',
      name: String(name),
      kind: ReachKind.Unreachable,
      breach: ReachBreach.Immediate,
      detail: `unreachable '${name}' was reached (${hits} time(s))`,
    }));
  }

  _recordWatermark(name, dir, val) {
    const key = String(name);
    const num = typeof val === 'bigint' ? val : Number(val);
    if (this._markIx.has(key)) {
      const idx = this._markIx.get(key);
      const m = this._marks[idx];
      if (m.dir !== dir) {
        const prevLbl = m.dir === WatermarkDir.Maximize ? 'max' : 'min';
        const curLbl = dir === WatermarkDir.Maximize ? 'max' : 'min';
        this._noteMismatch(Object.freeze({
          tag: 'Mismatch',
          name: key,
          mismatch: ReachMismatch.WatermarkDir,
          detail: `watermark '${key}' declared as ${prevLbl} then used as ${curLbl}`,
        }));
        return false;
      }
      const improved = dir === WatermarkDir.Maximize ? num > m.best : num < m.best;
      m.hits += 1;
      m.last = num;
      if (improved) m.best = num;
      return improved;
    }
    const idx = this._marks.length;
    this._markIx.set(key, idx);
    this._marks.push({ name: key, dir, hits: 1, best: num, last: num });
    return true;
  }

  maximize(name, val) {
    return this._recordWatermark(name, WatermarkDir.Maximize, val);
  }

  minimize(name, val) {
    return this._recordWatermark(name, WatermarkDir.Minimize, val);
  }

  failed() {
    return this._firstFailure !== null;
  }

  immediateFailure() {
    return this._firstFailure;
  }

  site(name) {
    const key = String(name);
    if (!this._siteIx.has(key)) return null;
    const s = this._sites[this._siteIx.get(key)];
    return Object.freeze({ ...s, falseHits: s.hits - s.trueHits });
  }

  watermark(name) {
    const key = String(name);
    if (!this._markIx.has(key)) return null;
    return Object.freeze({ ...this._marks[this._markIx.get(key)] });
  }

  merge(src) {
    if (!(src instanceof ReachTracker)) {
      throw new TypeError('ReachTracker.merge expects another ReachTracker');
    }
    if (this._firstFailure === null && src._firstFailure !== null) {
      this._firstFailure = src._firstFailure;
    }
    for (const m of src._mismatches) {
      this._noteMismatch(m);
    }
    for (const s of src._sites) {
      const idx = this._ensureSite(s.name, s.kind);
      if (idx !== null) {
        this._addSiteCounts(idx, s.hits, s.trueHits);
      }
    }
    for (const w of src._marks) {
      if (w.hits === 0) continue;
      if (this._markIx.has(w.name)) {
        const idx = this._markIx.get(w.name);
        const cur = this._marks[idx];
        if (cur.dir !== w.dir) {
          const prevLbl = cur.dir === WatermarkDir.Maximize ? 'max' : 'min';
          const curLbl = w.dir === WatermarkDir.Maximize ? 'max' : 'min';
          this._noteMismatch(Object.freeze({
            tag: 'Mismatch',
            name: w.name,
            mismatch: ReachMismatch.WatermarkDir,
            detail: `watermark '${w.name}' declared as ${prevLbl} then used as ${curLbl}`,
          }));
        } else {
          cur.hits += w.hits;
          cur.last = w.last;
          const better = cur.dir === WatermarkDir.Maximize ? w.best > cur.best : w.best < cur.best;
          if (better) cur.best = w.best;
        }
      } else {
        const idx = this._marks.length;
        this._markIx.set(w.name, idx);
        this._marks.push({ ...w });
      }
    }
  }

  checkAll() {
    const out = this._mismatches.slice();
    for (const s of this._sites) {
      const falseHits = s.hits - s.trueHits;
      switch (s.kind) {
        case ReachKind.Always:
          if (falseHits > 0) {
            out.push(Object.freeze({
              tag: 'Contract',
              name: s.name,
              kind: ReachKind.Always,
              breach: ReachBreach.Immediate,
              detail: `always '${s.name}' failed ${falseHits}/${s.hits} times`,
            }));
          } else if (s.hits === 0) {
            out.push(Object.freeze({
              tag: 'Contract',
              name: s.name,
              kind: ReachKind.Always,
              breach: ReachBreach.EndOfRun,
              detail: `always '${s.name}' was never evaluated (vacuous pass prevented)`,
            }));
          }
          break;
        case ReachKind.AlwaysOrUnreachable:
          if (falseHits > 0) {
            out.push(Object.freeze({
              tag: 'Contract',
              name: s.name,
              kind: ReachKind.AlwaysOrUnreachable,
              breach: ReachBreach.Immediate,
              detail: `always_or_unreachable '${s.name}' failed ${falseHits}/${s.hits} times`,
            }));
          }
          break;
        case ReachKind.Sometimes:
          if (s.hits === 0) {
            out.push(Object.freeze({
              tag: 'Contract',
              name: s.name,
              kind: ReachKind.Sometimes,
              breach: ReachBreach.EndOfRun,
              detail: `sometimes '${s.name}' was never evaluated across the campaign`,
            }));
          } else if (s.trueHits === 0) {
            out.push(Object.freeze({
              tag: 'Contract',
              name: s.name,
              kind: ReachKind.Sometimes,
              breach: ReachBreach.EndOfRun,
              detail: `sometimes '${s.name}' was never true across ${s.hits} evaluation(s)`,
            }));
          }
          break;
        case ReachKind.Reachable:
          if (s.hits === 0) {
            out.push(Object.freeze({
              tag: 'Contract',
              name: s.name,
              kind: ReachKind.Reachable,
              breach: ReachBreach.EndOfRun,
              detail: `reachable '${s.name}' was never reached across the campaign`,
            }));
          }
          break;
        case ReachKind.Unreachable:
          if (s.hits > 0) {
            out.push(Object.freeze({
              tag: 'Contract',
              name: s.name,
              kind: ReachKind.Unreachable,
              breach: ReachBreach.Immediate,
              detail: `unreachable '${s.name}' was reached ${s.hits} time(s)`,
            }));
          }
          break;
      }
    }
    if (this._firstFailure !== null) {
      const seen = out.some((f) => sameReachFailureKey(f, this._firstFailure));
      if (!seen) out.push(this._firstFailure);
    }
    return out;
  }

  assertAll() {
    const fails = this.checkAll();
    if (fails.length === 0) return true;
    throw new Error(fails.map((f) => f.detail).join('; '));
  }

  summary() {
    const lines = [];
    for (const s of this._sites) {
      lines.push(`${REACH_KIND_LABEL[s.kind]} ${s.name}: hits=${s.hits} true=${s.trueHits} false=${s.hits - s.trueHits}`);
    }
    for (const w of this._marks) {
      const tag = w.dir === WatermarkDir.Maximize ? 'max' : 'min';
      lines.push(`${tag} ${w.name}: best=${w.best} last=${w.last} hits=${w.hits}`);
    }
    return lines.join('\n');
  }
}

// ---------------------------------------------------------------------------
// Groce SwarmMask (up to 64 features via BigInt)
// ---------------------------------------------------------------------------

function maskOfWidth(n) {
  if (n <= 0) return 0n;
  if (n >= 64) return U64_MAX;
  return (1n << BigInt(n)) - 1n;
}

function popcount64(bits) {
  let x = bits & U64_MAX;
  let c = 0;
  while (x !== 0n) {
    x &= x - 1n;
    c += 1;
  }
  return c;
}

export class SwarmMask {
  constructor(bits, count) {
    const n = Math.max(0, Math.min(64, Number(count)));
    this._bits = toU64(bits) & maskOfWidth(n);
    this._count = n;
    Object.freeze(this);
  }

  get bits() {
    return this._bits;
  }

  get count() {
    return this._count;
  }

  static all(count) {
    const n = Math.max(0, Math.min(64, Number(count)));
    return new SwarmMask(maskOfWidth(n), n);
  }

  static fromBits(bits, count) {
    return new SwarmMask(bits, count);
  }

  enabled(idx) {
    const i = Number(idx);
    if (!Number.isInteger(i) || i < 0 || i >= this._count) return false;
    return ((this._bits >> BigInt(i)) & 1n) !== 0n;
  }

  activeCount() {
    return popcount64(this._bits);
  }

  activeIndices() {
    const out = [];
    for (let i = 0; i < this._count; i += 1) {
      if (((this._bits >> BigInt(i)) & 1n) !== 0n) out.push(i);
    }
    return out;
  }

  pickEnabled(tape) {
    const active = this.activeCount();
    if (active === 0) return null;
    const target = Number(tape.pick(BigInt(active)));
    let seen = 0;
    for (let i = 0; i < this._count; i += 1) {
      if (((this._bits >> BigInt(i)) & 1n) !== 0n) {
        if (seen === target) return i;
        seen += 1;
      }
    }
    return null;
  }
}

export function swarmMask(tape, count) {
  const n = Math.max(0, Math.min(64, Number(count)));
  if (n === 0) return new SwarmMask(0n, 0);
  const first = Number(tape.pick(BigInt(n)));
  let bits = 1n << BigInt(first);
  for (let i = 0; i < n; i += 1) {
    if (i !== first) {
      if (tape.pick(2n) === 1n) {
        bits |= 1n << BigInt(i);
      }
    }
  }
  return new SwarmMask(bits, n);
}

export function swarmFaultMask(tape, count) {
  const n = Math.max(0, Math.min(64, Number(count)));
  let bits = 0n;
  for (let i = 0; i < n; i += 1) {
    if (tape.pick(2n) === 1n) {
      bits |= 1n << BigInt(i);
    }
  }
  return new SwarmMask(bits, n);
}
