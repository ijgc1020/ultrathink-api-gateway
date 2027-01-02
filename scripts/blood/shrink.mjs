// Blood ShortLex ShrinkCursor, Identity-Locked shrinkFixpoint, runPbt, and verifyCompare
// Zero-dependency Node 22 ESM port matching anomalyco/blood std/tape/shrink.blood & pkg/verify/{shrink,pbt,compare}.blood.

import {
  Tape,
  TokenError,
  U64_MAX,
  checkExact,
  decodeToken,
  deleteSpan,
  deriveTrialSeed,
  replayToken,
  replaceSlot,
  resolveTrialSeed,
  shortlexLt,
} from './tape.mjs';
import {
  Proof,
  UnknownReason,
  failureId,
  failureIdEquals,
} from './proof.mjs';

export { shortlexLt };

export const SCAN_LIMIT = 64n;

export const ShrinkStage = Object.freeze({
  Seed: 'Seed',
  Reduce: 'Reduce',
  Reframe: 'Reframe',
  Done: 'Done',
});

const Plan = Object.freeze({
  Tapes: 'Tapes',
  Frames: 'Frames',
});

const Phase = Object.freeze({
  Seed: 'Seed',
  TrimHeader: 'TrimHeader',
  Spans: 'Spans',
  Ddmin: 'Ddmin',
  Zero: 'Zero',
  Halve: 'Halve',
  Swap: 'Swap',
  Scan: 'Scan',
  Reframe: 'Reframe',
  Done: 'Done',
});

const RETIRED_LEN_SLOT = Number.MAX_SAFE_INTEGER;

function spanSame(a, b) {
  return a.lenSlot === b.lenSlot && a.start === b.start && a.end === b.end;
}

function decodeLenSlot(raw, n) {
  return raw < n ? raw : null;
}

function encodeLenSlot(slot) {
  return slot === null ? RETIRED_LEN_SLOT : slot;
}

function spanPos(p, sp) {
  if (p <= sp.start) return p;
  if (p >= sp.end) return p - (sp.end - sp.start);
  return sp.start;
}

function spanSlot(slot, sp) {
  if (slot === null) return null;
  if (slot < sp.start) return slot;
  if (slot >= sp.end) return slot - (sp.end - sp.start);
  return null;
}

function spanDelete(spans, sp, n) {
  const out = [];
  let dropped = false;
  for (let i = 0; i < spans.length; i += 1) {
    const s = spans[i];
    if (!dropped && spanSame(s, sp)) {
      dropped = true;
      continue;
    }
    const start = spanPos(s.start, sp);
    const end = spanPos(s.end, sp);
    const newSlot = spanSlot(decodeLenSlot(s.lenSlot, n), sp);
    if (s.start === s.end) {
      if (newSlot !== null && !(sp.start < s.start && s.start < sp.end)) {
        out.push({ lenSlot: newSlot, start, end });
      }
    } else if (end > start) {
      out.push({ lenSlot: encodeLenSlot(newSlot), start, end });
    }
  }
  return out;
}

function swapPos(p, a, b, c) {
  if (p < a) return p;
  if (p < b) return p + (c - b);
  if (p < c) return p - (b - a);
  return p;
}

function swapSpan(s, a, b, c) {
  const slot = swapPos(s.lenSlot, a, b, c);
  if (s.end <= a || s.start >= c || (s.start <= a && c <= s.end)) {
    return { lenSlot: slot, start: s.start, end: s.end };
  }
  if (a <= s.start && s.end <= b) {
    return { lenSlot: slot, start: s.start + (c - b), end: s.end + (c - b) };
  }
  if (b <= s.start && s.end <= c) {
    return { lenSlot: slot, start: s.start - (b - a), end: s.end - (b - a) };
  }
  return null;
}

function spanSwap(spans, i) {
  const s0 = spans[i];
  const s1 = spans[i + 1];
  const a = s0.start;
  const b = s0.end;
  const c = s1.end;
  const l1 = c - b;
  const out = [];
  for (let j = 0; j < spans.length; j += 1) {
    if (j === i) {
      out.push({ lenSlot: swapPos(s1.lenSlot, a, b, c), start: a, end: a + l1 });
    } else if (j === i + 1) {
      out.push({ lenSlot: swapPos(s0.lenSlot, a, b, c), start: a + l1, end: c });
    } else {
      const moved = swapSpan(spans[j], a, b, c);
      if (moved !== null) out.push(moved);
    }
  }
  return out;
}

function swapDrawRange(xs, a, b, c) {
  const out = [];
  for (let i = 0; i < a; i += 1) out.push(xs[i]);
  for (let i = b; i < c; i += 1) out.push(xs[i]);
  for (let i = a; i < b; i += 1) out.push(xs[i]);
  for (let i = c; i < xs.length; i += 1) out.push(xs[i]);
  return out;
}

function cutFrames(draws, start, end, frames) {
  const framesBig = BigInt(frames);
  const out = [];
  for (let i = 0; i < draws.length; i += 1) {
    if (i === 0) {
      const v = draws[0];
      out.push(v > framesBig ? v - framesBig : 0n);
    } else if (i < start || i >= end) {
      out.push(draws[i]);
    }
  }
  return out;
}

function framesKeepEnd(at, spans) {
  let keep = at;
  for (const sp of spans) {
    if (sp.start >= 1 && sp.end >= sp.start && sp.end > keep) {
      keep = sp.end;
    }
  }
  return keep;
}

function drawsEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export class ShrinkCursor {
  constructor(plan, failingTape, maxSteps, maxFrameSteps = U64_MAX) {
    this._best = failingTape;
    this._plan = plan;
    this._phase = Phase.Seed;
    this._left = Math.max(0, Number(maxSteps));
    this._steps = 0;
    this._accepted = 0;
    this._stopped = false;
    this._pending = null;
    this._moved = false;
    this._framed = false;
    this._i = 0;
    this._chunk = 0;
    this._slot = 0;
    this._shape = 0;
    this._lo = 0n;
    this._hi = 0n;
    this._mid = 0n;
    this._v = 1n;
    this._maxPlanned = null;
    this._maxStepsCap = typeof maxFrameSteps === 'bigint' ? maxFrameSteps : BigInt(maxFrameSteps);
    this._trimStep = 0;
  }

  static new(failingTape, maxSteps) {
    return new ShrinkCursor(Plan.Tapes, failingTape, maxSteps, U64_MAX);
  }

  static forFrames(failingTape, maxSteps, maxFrameSteps) {
    return new ShrinkCursor(Plan.Frames, failingTape, maxSteps, maxFrameSteps);
  }

  setMaxPlanned(limit) {
    if (this._plan === Plan.Frames) {
      this._maxPlanned = limit === null || limit === undefined ? null : BigInt(limit);
    }
  }

  stage() {
    if (this._phase === Phase.Seed) return ShrinkStage.Seed;
    if (this._phase === Phase.Reframe) return ShrinkStage.Reframe;
    if (this._phase === Phase.Done) return ShrinkStage.Done;
    return ShrinkStage.Reduce;
  }

  best() {
    return this._best;
  }

  stats() {
    return Object.freeze({
      steps: this._steps,
      accepted: this._accepted,
      exhausted: this._stopped,
    });
  }

  _slot0OverPlanned(slot0) {
    return (
      this._plan === Plan.Frames
      && this._maxPlanned !== null
      && slot0 > this._maxPlanned
      && slot0 <= this._maxStepsCap
    );
  }

  _spend() {
    if (this._left === 0) {
      this._stopped = true;
      return false;
    }
    this._left -= 1;
    this._steps += 1;
    return true;
  }

  _offer(draws, spans) {
    if (!this._spend()) {
      this._phase = Phase.Done;
      this.trimTail();
      return null;
    }
    const drawsLen = draws.length;
    const limit = this._best.draws.length;
    const t = Tape.replayingStrict(draws);
    t.setDrawLimit(limit > 0 ? limit : 1);
    this._pending = { drawsLen, spans, fixes: 0, extended: false };
    return t;
  }

  _spanOk(sp) {
    if (sp.lenSlot >= sp.start && sp.lenSlot < sp.end) return false;
    const n = this._best.draws.length;
    const emptyOk = (
      sp.start === sp.end
      && sp.end <= n
      && sp.lenSlot < n
      && this._best.draws[sp.lenSlot] > 0n
    );
    if (this._plan === Plan.Frames) {
      return sp.start !== 0 && ((sp.start < sp.end && sp.end <= n) || emptyOk);
    }
    return (sp.start < sp.end && sp.end <= n) || emptyOk;
  }

  _startHalve() {
    this._shape = this._best.draws.length;
    this._lo = 0n;
    const cur = this._slot < this._best.draws.length ? this._best.draws[this._slot] : 0n;
    if (this._plan === Plan.Frames && this._slot === 0 && this._maxPlanned !== null) {
      const cap = this._maxPlanned < U64_MAX ? this._maxPlanned + 1n : U64_MAX;
      this._hi = cur < cap ? cur : cap;
    } else {
      this._hi = cur;
    }
  }

  nextCandidate() {
    while (true) {
      switch (this._phase) {
        case Phase.Done:
          return null;

        case Phase.Seed:
          return this._offer(this._best.draws.slice(), this._best.spans.map((s) => ({ ...s })));

        case Phase.TrimHeader: {
          const n = this._best.spans.length;
          if (this._best.draws.length > 0 && this._slot0OverPlanned(this._best.draws[0])) {
            if (this._maxPlanned !== null) {
              const limit = this._maxPlanned;
              const cur0 = this._best.draws[0];
              const nBig = BigInt(n);
              if (this._trimStep === 0 && nBig < limit && nBig < cur0) {
                this._trimStep = 1;
                const cand = replaceSlot(this._best.draws, 0, nBig);
                return this._offer(cand, this._best.spans.map((s) => ({ ...s })));
              }
              if (this._trimStep < 2 && limit < cur0) {
                this._trimStep = 2;
                const cand = replaceSlot(this._best.draws, 0, limit);
                return this._offer(cand, this._best.spans.map((s) => ({ ...s })));
              }
            }
          }
          this._phase = Phase.Ddmin;
          this._chunk = Math.floor(n / 2);
          this._i = 0;
          continue;
        }

        case Phase.Spans: {
          if (this._i >= this._best.spans.length) {
            this._i = 0;
            if (this._plan === Plan.Tapes) {
              this._phase = Phase.Ddmin;
              this._chunk = Math.floor(this._best.draws.length / 2);
            } else {
              this._phase = Phase.Zero;
              this._slot = 1;
            }
            continue;
          }
          const sp = this._best.spans[this._i];
          let dup = false;
          for (let prev = 0; prev < this._i; prev += 1) {
            if (spanSame(this._best.spans[prev], sp)) {
              dup = true;
              break;
            }
          }
          if (dup || !this._spanOk(sp)) {
            this._i += 1;
            continue;
          }
          if (this._plan === Plan.Frames && this._best.draws.length > 0) {
            const cur0 = this._best.draws[0];
            const next0 = sp.lenSlot === 0 && cur0 > 0n ? cur0 - 1n : cur0;
            if (this._slot0OverPlanned(next0)) {
              this._i += 1;
              continue;
            }
          }
          const cand = deleteSpan(this._best.draws, sp);
          const spans = spanDelete(this._best.spans, sp, this._best.draws.length);
          return this._offer(cand, spans);
        }

        case Phase.Ddmin: {
          if (this._plan === Plan.Frames) {
            const n = this._best.spans.length;
            if (this._chunk === 0 || n <= 1) {
              this._phase = Phase.Spans;
              this._i = 0;
              continue;
            }
            if (this._chunk >= n || this._i + this._chunk > n) {
              this._chunk = Math.floor(this._chunk / 2);
              this._i = 0;
              continue;
            }
            const first = this._best.spans[this._i];
            const last = this._best.spans[this._i + this._chunk - 1];
            if (first.start < 1 || last.end <= first.start || last.end > this._best.draws.length) {
              this._i += this._chunk;
              continue;
            }
            if (this._best.draws.length > 0) {
              const cur0 = this._best.draws[0];
              const sub = cur0 > BigInt(n) ? cur0 - BigInt(n) : 0n;
              if (this._slot0OverPlanned(sub)) {
                this._phase = Phase.Spans;
                this._i = 0;
                continue;
              }
            }
            const cand = cutFrames(this._best.draws, first.start, last.end, this._chunk);
            if (cand.length > 0 && this._slot0OverPlanned(cand[0])) {
              this._i += this._chunk;
              continue;
            }
            const sp = { lenSlot: 0, start: first.start, end: last.end };
            return this._offer(cand, spanDelete(this._best.spans, sp, this._best.draws.length));
          }
          if (this._chunk === 0 || this._best.draws.length <= 1) {
            this._phase = Phase.Zero;
            this._slot = 0;
            continue;
          }
          if (this._i >= this._best.draws.length) {
            this._chunk = Math.floor(this._chunk / 2);
            this._i = 0;
            continue;
          }
          const hi = Math.min(this._i + this._chunk, this._best.draws.length);
          if (this._i === 0 && hi === this._best.draws.length) {
            this._chunk = Math.floor(this._chunk / 2);
            this._i = 0;
            continue;
          }
          const sp = { lenSlot: this._best.draws.length, start: this._i, end: hi };
          const cand = deleteSpan(this._best.draws, sp);
          const spans = spanDelete(this._best.spans, sp, this._best.draws.length);
          return this._offer(cand, spans);
        }

        case Phase.Zero: {
          if (this._slot >= this._best.draws.length) {
            this._phase = Phase.Halve;
            this._slot = 0;
            this._startHalve();
            continue;
          }
          if (this._slot >= 1 && this._slot0OverPlanned(this._best.draws[0])) {
            this._slot = this._best.draws.length;
            continue;
          }
          if (this._best.draws[this._slot] === 0n) {
            this._slot += 1;
            continue;
          }
          const cand = replaceSlot(this._best.draws, this._slot, 0n);
          return this._offer(cand, this._best.spans.map((s) => ({ ...s })));
        }

        case Phase.Halve: {
          if (this._slot >= this._best.draws.length) {
            this._phase = Phase.Swap;
            this._i = 0;
            continue;
          }
          if (this._slot >= 1 && this._slot0OverPlanned(this._best.draws[0])) {
            this._slot = this._best.draws.length;
            continue;
          }
          if (this._shape !== this._best.draws.length || this._lo >= this._hi) {
            this._slot += 1;
            this._startHalve();
            continue;
          }
          this._mid = this._lo + (this._hi - this._lo) / 2n;
          const cand = replaceSlot(this._best.draws, this._slot, this._mid);
          return this._offer(cand, this._best.spans.map((s) => ({ ...s })));
        }

        case Phase.Swap: {
          if (
            this._i + 1 >= this._best.spans.length
            || (this._best.draws.length > 0 && this._slot0OverPlanned(this._best.draws[0]))
          ) {
            this._phase = Phase.Scan;
            this._slot = this._plan === Plan.Tapes ? 0 : 1;
            this._v = 1n;
            continue;
          }
          const s0 = this._best.spans[this._i];
          const s1 = this._best.spans[this._i + 1];
          const adjacent = (
            s0.lenSlot === s1.lenSlot
            && s0.start < s0.end
            && s0.end === s1.start
            && s1.start < s1.end
            && s1.end <= this._best.draws.length
          );
          if (!adjacent) {
            if (this._plan === Plan.Tapes) {
              this._i += 1;
              continue;
            }
            this._phase = Phase.Scan;
            this._slot = 1;
            this._v = 1n;
            continue;
          }
          const cand = swapDrawRange(this._best.draws, s0.start, s0.end, s1.end);
          if (!shortlexLt(cand, this._best.draws)) {
            this._i += 1;
            continue;
          }
          const spans = spanSwap(this._best.spans, this._i);
          return this._offer(cand, spans);
        }

        case Phase.Scan: {
          if (this._slot >= this._best.draws.length) {
            if (this._plan === Plan.Tapes) {
              if (this._moved) {
                this._moved = false;
                this._phase = Phase.Spans;
                this._i = 0;
              } else {
                this._phase = Phase.Done;
                this.trimTail();
              }
            } else {
              this._phase = Phase.Reframe;
            }
            continue;
          }
          if (this._slot >= 1 && this._slot0OverPlanned(this._best.draws[0])) {
            this._slot = this._best.draws.length;
            continue;
          }
          if (this._v >= this._best.draws[this._slot] || this._best.draws[this._slot] > SCAN_LIMIT) {
            this._slot += 1;
            this._v = 1n;
            continue;
          }
          const cand = replaceSlot(this._best.draws, this._slot, this._v);
          return this._offer(cand, this._best.spans.map((s) => ({ ...s })));
        }

        case Phase.Reframe: {
          if (this._framed && this._left === 0) {
            this._phase = Phase.Done;
            this.trimTail();
            return null;
          }
          return this._offer(this._best.draws.slice(), this._best.spans.map((s) => ({ ...s })));
        }
      }
    }
  }

  recordTape(t) {
    const offer = this._pending;
    this._pending = null;
    if (!offer) return false;
    if (t.rejected || t.drawLimitTriggered || t.bad !== null) {
      this._rejectAdvance();
      return false;
    }
    if (t.at === 0 && t.spans.length === 0 && t.draws.length === offer.drawsLen) {
      t.spans = offer.spans;
    } else if (this._plan === Plan.Frames) {
      if (this._phase !== Phase.Seed) {
        const keep = framesKeepEnd(t.at, t.spans);
        if (keep >= 1 && keep < t.draws.length) {
          t.draws.length = keep;
        }
      }
    } else if (t.at > 0 && t.at < t.draws.length) {
      t.draws.length = t.at;
      t.spans = t.spans.filter((sp) => sp.end <= t.at);
    }

    const refresh = this._phase === Phase.Seed || this._phase === Phase.Reframe;
    if (!shortlexLt(t.draws, this._best.draws) && !(refresh && drawsEqual(t.draws, this._best.draws))) {
      this._rejectAdvance();
      return false;
    }
    this._best = t;
    this._framed = true;
    if (!refresh) {
      this._accepted += 1;
      this._moved = true;
    }
    this._keptAdvance();
    return true;
  }

  recordReject() {
    if (!this._pending) return;
    this._pending = null;
    this._rejectAdvance();
  }

  cancelPending() {
    if (!this._pending) return;
    this._pending = null;
    if (this._steps > 0) this._steps -= 1;
    this._left += 1;
    this._phase = Phase.Done;
    this.trimTail();
  }

  trimTail() {
    if (this._plan !== Plan.Frames) return;
    const keep = framesKeepEnd(this._best.at, this._best.spans);
    if (keep >= 1 && keep < this._best.draws.length) {
      this._best.draws.length = keep;
    }
  }

  repairDrift(drift, candidate, observed) {
    const offer = this._pending;
    if (!offer) return false;
    this._pending = null;

    const widthFix = (
      drift.width > 0n
      && drift.at < candidate.length
      && candidate[drift.at] !== 0n
      && offer.fixes < candidate.length
    );
    if (widthFix) {
      const ok = this._spend();
      if (ok) {
        candidate[drift.at] = 0n;
        offer.fixes += 1;
      }
      this._pending = offer;
      return ok;
    }

    const eofFix = (
      drift.width === 0n
      && !offer.extended
      && observed.length > candidate.length
      && shortlexLt(observed, this._best.draws)
    );
    if (eofFix && this._spend()) {
      candidate.splice(0, candidate.length, ...observed);
      offer.extended = true;
      this._pending = offer;
      return true;
    }
    this._pending = offer;
    return false;
  }

  _rejectAdvance() {
    switch (this._phase) {
      case Phase.Seed:
        this._phase = Phase.Spans;
        this._i = 0;
        break;
      case Phase.TrimHeader:
        if (this._trimStep >= 2) {
          this._phase = Phase.Ddmin;
          this._chunk = Math.floor(this._best.spans.length / 2);
          this._i = 0;
        }
        break;
      case Phase.Spans:
        this._i += 1;
        break;
      case Phase.Ddmin:
        this._i += this._chunk;
        break;
      case Phase.Zero:
        this._slot += 1;
        break;
      case Phase.Halve:
        this._lo = this._mid + 1n;
        break;
      case Phase.Swap:
        this._i += 1;
        break;
      case Phase.Scan:
        this._v += 1n;
        break;
      case Phase.Reframe:
        this._phase = Phase.Done;
        this.trimTail();
        break;
      case Phase.Done:
        break;
    }
  }

  _keptAdvance() {
    switch (this._phase) {
      case Phase.Seed:
        if (this._plan === Plan.Tapes) {
          this._phase = Phase.Spans;
          this._i = 0;
        } else {
          this._phase = Phase.TrimHeader;
        }
        break;
      case Phase.TrimHeader:
        this._phase = Phase.Ddmin;
        this._chunk = Math.floor(this._best.spans.length / 2);
        this._i = 0;
        break;
      case Phase.Spans:
        this._i = 0;
        break;
      case Phase.Ddmin:
        break;
      case Phase.Zero:
        this._slot += 1;
        break;
      case Phase.Halve: {
        const cur = this._slot < this._best.draws.length ? this._best.draws[this._slot] : 0n;
        this._shape = this._best.draws.length;
        this._hi = this._mid < cur ? this._mid : cur;
        break;
      }
      case Phase.Swap:
        this._i += 1;
        break;
      case Phase.Scan:
        this._slot += 1;
        this._v = 1n;
        break;
      case Phase.Reframe:
        this._phase = Phase.Done;
        this.trimTail();
        break;
      case Phase.Done:
        break;
    }
  }
}

// ---------------------------------------------------------------------------
// Identity-locked shrinkFixpoint (matches pkg/verify/shrink.blood)
// ---------------------------------------------------------------------------

function noteUniqueId(ids, id) {
  const norm = failureId(id);
  if (!ids.some((existing) => failureIdEquals(existing, norm))) {
    ids.push(norm);
  }
}

export function shrinkFixpoint(cursor, lockIn, replayFn) {
  const lock = failureId(lockIn);
  let frames = [];
  let steps = 0;
  let detail = '';
  let hasHit = false;
  let tapeError = false;
  let budgetStopped = false;
  const secondary = [];
  let seedMaxPlanned = 0;

  while (!tapeError && !budgetStopped) {
    const candidate = cursor.nextCandidate();
    if (!candidate) break;
    const draws = candidate.draws.slice();
    const stage = cursor.stage();
    const atSeed = stage === ShrinkStage.Seed;
    const atReframe = stage === ShrinkStage.Reframe;
    const drawLimit = cursor.best().draws.length;
    const maxPlanned = atSeed || atReframe ? 0 : seedMaxPlanned;

    while (true) {
      const stepRes = replayFn(draws, drawLimit, maxPlanned);
      if (!stepRes || stepRes.status === 'skip') {
        cursor.recordReject();
        break;
      }
      if (stepRes.status === 'stop_before_replay') {
        budgetStopped = true;
        cursor.cancelPending();
        break;
      }
      if (stepRes.status === 'stop') {
        budgetStopped = true;
        cursor.recordReject();
        cursor.trimTail();
        break;
      }
      if (stepRes.status === 'tape_error') {
        tapeError = true;
        cursor.recordReject();
        break;
      }
      const { hit, tape, frames: hitFrames = [] } = stepRes;
      if (tape.rejected || tape.drawLimitTriggered) {
        cursor.recordReject();
        break;
      }
      const hitId = failureId(hit.id);
      const bad = tape.bad;
      if (!failureIdEquals(hitId, lock)) {
        if (bad === null) {
          noteUniqueId(secondary, hitId);
        }
        cursor.recordReject();
        break;
      }
      if (bad !== null) {
        if (cursor.repairDrift(bad, draws, tape.draws)) {
          continue;
        }
        cursor.recordReject();
        break;
      }
      if (cursor.recordTape(tape)) {
        steps = hitFrames.length > 0 ? hitFrames.length : (hit.at > 0 ? hit.at + 1 : 0);
        detail = String(hit.detail ?? '');
        frames = hitFrames.slice();
        hasHit = true;
      }
      break;
    }

    if (atSeed && seedMaxPlanned === 0) {
      const bestFrames = frames.length;
      const curDraws = cursor.best().draws.length;
      const base = bestFrames > 0
        ? bestFrames
        : (steps > 0 ? Math.min(steps, curDraws) : curDraws);
      seedMaxPlanned = base + 1;
      cursor.setMaxPlanned(seedMaxPlanned);
    }
  }

  const stats = cursor.stats();
  return {
    draws: cursor.best().draws.slice(),
    frames,
    replays: stats.steps,
    accepted: stats.accepted,
    stopped: stats.exhausted || tapeError || budgetStopped,
    secondary,
    steps,
    detail,
    hasHit,
    tapeError,
  };
}

// ---------------------------------------------------------------------------
// Strict replay helpers + trace formatting
// ---------------------------------------------------------------------------

function strictDrawCeiling(limit) {
  return limit > 0 ? limit : 1;
}

function strictReplayBounded(draws, limit) {
  const t = Tape.replayingStrict(draws);
  t.setDrawLimit(strictDrawCeiling(limit));
  return t;
}

function strictReplayDrift(t, limit) {
  if (t.drawLimitTriggered) {
    return `replay exceeded recorded draw limit (${limit})`;
  }
  return checkExact(t);
}

function formatTraceNotes(t, limit, held) {
  if (t.drawLimitTriggered) return '; trace: did not reproduce (draw limit)';
  if (strictReplayDrift(t, limit) !== null) return '; trace: did not reproduce (drifted)';
  if (t.rejected) return '; trace: did not reproduce (rejected)';
  if (held) return '; trace: did not reproduce (passed)';
  const notes = t.trace();
  if (notes.length === 0) return '';
  return `; trace: ${notes.map((n) => `${n.name}=${n.value}`).join(', ')}`;
}

function formatDraws(draws) {
  return `[${draws.map((d) => d.toString()).join(', ')}]`;
}

function formatSeedTail(seed, token) {
  return token ? `; seed ${seed}; replay ${token}` : `; seed ${seed}`;
}

function prepareReplayToken(tokenStr, label) {
  if (typeof tokenStr !== 'string' || tokenStr.length === 0) {
    return {
      ok: false,
      reason: UnknownReason.InvalidSpec,
      detail: `${label}: empty replay token`,
    };
  }
  try {
    const rp = decodeToken(tokenStr);
    return { ok: true, replay: rp };
  } catch (err) {
    if (err instanceof TokenError) {
      if (err.kind === 'Overflow') {
        return {
          ok: false,
          reason: UnknownReason.InvalidSpec,
          detail: `${label}: overflow decoding bt1 token`,
        };
      }
      return {
        ok: false,
        reason: UnknownReason.InvalidSpec,
        detail: `${label}: malformed bt1 token at byte ${err.at ?? 0}`,
      };
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// runPbt (exact parity with pkg/verify/pbt.blood)
// ---------------------------------------------------------------------------

export function runPbt(options = {}, propFn) {
  const suite = (options.suite && options.suite.length > 0)
    ? options.suite
    : ((options.name && options.name.length > 0) ? options.name : 'property');
  const resolvedSeed = resolveTrialSeed(options.seed ?? 0n, suite);
  const trials = options.trials ?? 100;
  const shrinkReplays = options.shrinkReplays ?? 256;
  const replayOpt = options.replay ?? '';
  const regressOpt = options.regress ?? [];

  const runSingleReplay = (tokenStr, label, index, fromRegress) => {
    const prep = prepareReplayToken(tokenStr, label);
    if (!prep.ok) {
      return { done: true, proof: Proof.Unknown(prep.reason, `property: ${prep.detail}`) };
    }
    const { suite: rpSuite, seed: rpSeed, draws } = prep.replay;
    const limit = draws.length;
    const t = strictReplayBounded(draws, limit);
    const held = Boolean(propFn(t));
    const drift = strictReplayDrift(t, limit);
    if (drift !== null) {
      return {
        done: true,
        proof: Proof.Unknown(UnknownReason.DriftedReplay, `property: ${label}: ${drift}`),
      };
    }
    if (t.rejected) {
      return {
        done: true,
        proof: Proof.Unknown(UnknownReason.AllRejected, `property: ${label}: the tape rejects its own witness`),
      };
    }
    if (held) {
      if (fromRegress) {
        return { done: false };
      }
      return { done: true, proof: Proof.Sampled({ accepted: 1, rejected: 0, masked: 0 }) };
    }
    const used = t.usedDraws();
    // Final tracing strict replay
    const traceTape = strictReplayBounded(used, used.length);
    traceTape.setTracing(true);
    const traceHeld = Boolean(propFn(traceTape));
    const traceSuffix = formatTraceNotes(traceTape, used.length, traceHeld);
    const token = rpSuite.length > 0 ? replayToken(rpSuite, rpSeed, used) : null;
    const prefix = rpSuite.length > 0 ? `${rpSuite} ` : '';
    const tail = formatSeedTail(rpSeed, token);
    const detail = `property: ${prefix}failed on ${label}: draws ${formatDraws(used)} (${used.length} draws)${traceSuffix}${tail}`;
    return {
      done: true,
      proof: Proof.Violated({
        id: failureId({ suite: rpSuite, op: 'property', kind: 'custom:falsified' }),
        detail,
        witness: {
          origin: {
            kind: 'Trial',
            attempt: index,
            trialSeed: rpSeed,
            campaignSeed: null,
            rejectedBefore: 0,
            draws: used,
            token,
          },
          shrink: { drawsBefore: used.length, drawsAfter: used.length, replays: 0, stopped: false },
          trace: traceTape.trace(),
          token,
        },
        secondary: [],
      }),
    };
  };

  if (replayOpt.length > 0) {
    return runSingleReplay(replayOpt, 'replay', 0, false).proof;
  }

  let regressOk = 0;
  for (let i = 0; i < regressOpt.length; i += 1) {
    const res = runSingleReplay(regressOpt[i], `regress[${i}]`, i, true);
    if (res.done) return res.proof;
    regressOk += 1;
  }

  let ran = 0;
  let rejected = 0;
  let failedTrial = null;
  let initialDraws = null;
  let initialSpans = null;
  let trialSeed = 0n;

  for (let attempt = 0; attempt < trials; attempt += 1) {
    const tSeed = deriveTrialSeed(resolvedSeed, BigInt(attempt));
    const t = options.biased ? Tape.freshBiased(tSeed) : Tape.fresh(tSeed);
    const held = Boolean(propFn(t));
    if (t.rejected) {
      rejected += 1;
      continue;
    }
    ran += 1;
    if (!held) {
      failedTrial = attempt;
      trialSeed = tSeed;
      initialDraws = t.usedDraws();
      initialSpans = t.spans.map((s) => ({ ...s }));
      break;
    }
  }

  if (failedTrial === null) {
    const accepted = regressOk + ran;
    if (accepted === 0) {
      if (rejected > 0) {
        return Proof.Unknown(
          UnknownReason.AllRejected,
          `property: all ${rejected} trials were rejected (0 accepted), so nothing was sampled`,
        );
      }
      return Proof.Unknown(
        UnknownReason.NoTrials,
        'property: 0 trials configured, so nothing was sampled',
      );
    }
    return Proof.Sampled({ accepted, rejected, masked: 0 });
  }

  // Shrink the first failure with ShrinkCursor
  const initialTape = Tape.replayingStrict(initialDraws);
  initialTape.spans = initialSpans;
  const cursor = ShrinkCursor.new(initialTape, shrinkReplays);
  let retry = false;
  let cand = [];
  while (true) {
    if (!retry) {
      const nextCand = cursor.nextCandidate();
      if (!nextCand) break;
      cand = nextCand.draws.slice();
    }
    retry = false;
    const bestLen = cursor.best().draws.length;
    const t = strictReplayBounded(cand, bestLen);
    const held = Boolean(propFn(t));
    if (t.rejected || t.drawLimitTriggered || held || t.at > bestLen) {
      cursor.recordReject();
    } else if (t.bad !== null) {
      if (cursor.repairDrift(t.bad, cand, t.draws)) {
        retry = true;
      } else {
        cursor.recordReject();
      }
    } else {
      const acc = Tape.replayingStrict(t.usedDraws());
      acc.at = acc.draws.length;
      acc.spans = t.spans.map((s) => ({ ...s }));
      cursor.recordTape(acc);
    }
  }

  const bestDraws = cursor.best().draws.slice();
  const stats = cursor.stats();

  // Final strict replay with tracing enabled
  const traceTape = strictReplayBounded(bestDraws, bestDraws.length);
  traceTape.setTracing(true);
  const traceHeld = Boolean(propFn(traceTape));
  const traceSuffix = formatTraceNotes(traceTape, bestDraws.length, traceHeld);

  const token = suite.length > 0 ? replayToken(suite, trialSeed, bestDraws) : null;
  const rejText = rejected > 0 ? ` (${rejected} rejected)` : '';
  const budgetText = stats.exhausted ? ' [shrink budget ran out: not proven minimal]' : '';
  const tail = formatSeedTail(resolvedSeed, token);
  const detail = `property: ${suite} failed at trial ${failedTrial + 1} of ${trials}${rejText}: draws ${formatDraws(bestDraws)} (${bestDraws.length} draws, ${stats.steps} shrink replays)${budgetText}${traceSuffix}${tail}`;

  return Proof.Violated({
    id: failureId({ suite, op: 'property', kind: 'custom:falsified' }),
    detail,
    witness: {
      origin: {
        kind: 'Trial',
        attempt: failedTrial,
        trialSeed,
        campaignSeed: resolvedSeed,
        rejectedBefore: rejected,
        draws: bestDraws,
        token,
      },
      shrink: {
        drawsBefore: initialDraws.length,
        drawsAfter: bestDraws.length,
        replays: stats.steps,
        stopped: stats.exhausted,
      },
      trace: traceTape.trace(),
      token,
    },
    secondary: [],
  });
}

// ---------------------------------------------------------------------------
// verifyCompare (exact parity with pkg/verify/compare.blood)
// ---------------------------------------------------------------------------

function defaultEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (a instanceof Uint8Array && b instanceof Uint8Array) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!defaultEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (const k of ka) {
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!defaultEqual(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

function renderVal(v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'bigint') return v.toString();
  if (v instanceof Uint8Array) return `[${Array.from(v).join(',')}]`;
  try {
    return JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? `${x}n` : x));
  } catch {
    return String(v);
  }
}

export function verifyCompare(options = {}, genFn, fastFn, fullFn, eqFn = defaultEqual) {
  const suite = (options.suite && options.suite.length > 0)
    ? options.suite
    : ((options.name && options.name.length > 0) ? options.name : 'compare');
  const resolvedSeed = resolveTrialSeed(options.seed ?? 0n, suite);
  const trials = options.trials ?? 100;
  const shrinkReplays = options.shrinkReplays ?? 256;
  const replayOpt = options.replay ?? '';
  const regressOpt = options.regress ?? [];

  let observed = null;

  const evalCompare = (t, strictLimit) => {
    const input = genFn(t);
    if (t.rejected) return { skipped: true, held: true };
    if (strictLimit !== null && strictReplayDrift(t, strictLimit) !== null) {
      return { skipped: true, held: true };
    }
    const fast = fastFn(input);
    const oracle = fullFn(input);
    const held = Boolean(eqFn(fast, oracle));
    return { skipped: false, held, snapshot: { input, fast, oracle } };
  };

  const runSingleReplay = (tokenStr, label, index, fromRegress) => {
    const prep = prepareReplayToken(tokenStr, label);
    if (!prep.ok) {
      return { done: true, proof: Proof.Unknown(prep.reason, `compare: ${prep.detail}`) };
    }
    const { suite: rpSuite, seed: rpSeed, draws } = prep.replay;
    const limit = draws.length;
    const t = strictReplayBounded(draws, limit);
    const res = evalCompare(t, limit);
    const drift = strictReplayDrift(t, limit);
    if (drift !== null) {
      return {
        done: true,
        proof: Proof.Unknown(UnknownReason.DriftedReplay, `compare: ${label}: ${drift}`),
      };
    }
    if (t.rejected) {
      return {
        done: true,
        proof: Proof.Unknown(UnknownReason.AllRejected, `compare: ${label}: the tape rejects its own witness`),
      };
    }
    if (res.held) {
      if (fromRegress) return { done: false };
      return { done: true, proof: Proof.Sampled({ accepted: 1, rejected: 0, masked: 0 }) };
    }
    const used = t.usedDraws();
    const token = rpSuite.length > 0 ? replayToken(rpSuite, rpSeed, used) : null;
    const prefix = rpSuite.length > 0 ? `${rpSuite} ` : '';
    const tail = formatSeedTail(rpSeed, token);
    const snap = res.snapshot;
    const detail = `compare: ${prefix}diverged on ${label}: input ${renderVal(snap.input)}: fast ${renderVal(snap.fast)}, oracle ${renderVal(snap.oracle)} (${used.length} draws)${tail}`;
    return {
      done: true,
      proof: Proof.Violated({
        id: failureId({ suite: rpSuite, op: 'compare', kind: 'diff.diverge' }),
        detail,
        witness: {
          origin: {
            kind: 'Trial',
            attempt: index,
            trialSeed: rpSeed,
            campaignSeed: null,
            rejectedBefore: 0,
            draws: used,
            token,
          },
          shrink: { drawsBefore: used.length, drawsAfter: used.length, replays: 0, stopped: false },
          rendered: {
            input: renderVal(snap.input),
            fast: renderVal(snap.fast),
            oracle: renderVal(snap.oracle),
            raw: snap,
          },
          token,
        },
        secondary: [],
      }),
    };
  };

  if (replayOpt.length > 0) {
    return runSingleReplay(replayOpt, 'replay', 0, false).proof;
  }

  let regressOk = 0;
  for (let i = 0; i < regressOpt.length; i += 1) {
    const res = runSingleReplay(regressOpt[i], `regress[${i}]`, i, true);
    if (res.done) return res.proof;
    regressOk += 1;
  }

  let ran = 0;
  let rejected = 0;
  let failedTrial = null;
  let initialDraws = null;
  let initialSpans = null;
  let trialSeed = 0n;

  for (let attempt = 0; attempt < trials; attempt += 1) {
    const tSeed = deriveTrialSeed(resolvedSeed, BigInt(attempt));
    const t = options.biased ? Tape.freshBiased(tSeed) : Tape.fresh(tSeed);
    const res = evalCompare(t, null);
    if (t.rejected) {
      rejected += 1;
      continue;
    }
    ran += 1;
    if (!res.held) {
      failedTrial = attempt;
      trialSeed = tSeed;
      initialDraws = t.usedDraws();
      initialSpans = t.spans.map((s) => ({ ...s }));
      observed = res.snapshot;
      break;
    }
  }

  if (failedTrial === null) {
    const accepted = regressOk + ran;
    if (accepted === 0) {
      if (rejected > 0) {
        return Proof.Unknown(
          UnknownReason.AllRejected,
          `compare: all ${rejected} trials were rejected (0 accepted), so nothing was sampled`,
        );
      }
      return Proof.Unknown(
        UnknownReason.NoTrials,
        'compare: 0 trials configured, so nothing was sampled',
      );
    }
    return Proof.Sampled({ accepted, rejected, masked: 0 });
  }

  const initialTape = Tape.replayingStrict(initialDraws);
  initialTape.spans = initialSpans;
  const cursor = ShrinkCursor.new(initialTape, shrinkReplays);
  let retry = false;
  let cand = [];
  while (true) {
    if (!retry) {
      const nextCand = cursor.nextCandidate();
      if (!nextCand) break;
      cand = nextCand.draws.slice();
    }
    retry = false;
    const bestLen = cursor.best().draws.length;
    const t = strictReplayBounded(cand, bestLen);
    const input = genFn(t);
    const skip = t.rejected || t.drawLimitTriggered || t.at > bestLen;
    if (skip) {
      cursor.recordReject();
      continue;
    }
    if (t.bad !== null) {
      const fast = fastFn(input);
      const oracle = fullFn(input);
      const held = Boolean(eqFn(fast, oracle));
      if (held) {
        cursor.recordReject();
      } else if (cursor.repairDrift(t.bad, cand, t.draws)) {
        retry = true;
      } else {
        cursor.recordReject();
      }
      continue;
    }
    const fast = fastFn(input);
    const oracle = fullFn(input);
    const held = Boolean(eqFn(fast, oracle));
    if (held) {
      cursor.recordReject();
    } else {
      const acc = Tape.replayingStrict(t.usedDraws());
      acc.at = acc.draws.length;
      acc.spans = t.spans.map((s) => ({ ...s }));
      if (cursor.recordTape(acc)) {
        observed = { input, fast, oracle };
      }
    }
  }

  const bestDraws = cursor.best().draws.slice();
  const stats = cursor.stats();
  const token = suite.length > 0 ? replayToken(suite, trialSeed, bestDraws) : null;
  const rejText = rejected > 0 ? ` (${rejected} rejected)` : '';
  const budgetText = stats.exhausted ? ' [shrink budget ran out: not proven minimal]' : '';
  const tail = formatSeedTail(resolvedSeed, token);
  const detail = `compare: ${suite} diverged at trial ${failedTrial + 1} of ${trials}${rejText}: smallest diverging input found ${renderVal(observed.input)}: fast ${renderVal(observed.fast)}, oracle ${renderVal(observed.oracle)} (${bestDraws.length} draws, ${stats.steps} shrink replays)${budgetText}${tail}`;

  return Proof.Violated({
    id: failureId({ suite, op: 'compare', kind: 'diff.diverge' }),
    detail,
    witness: {
      origin: {
        kind: 'Trial',
        attempt: failedTrial,
        trialSeed,
        campaignSeed: resolvedSeed,
        rejectedBefore: rejected,
        draws: bestDraws,
        token,
      },
      shrink: {
        drawsBefore: initialDraws.length,
        drawsAfter: bestDraws.length,
        replays: stats.steps,
        stopped: stats.exhausted,
      },
      rendered: {
        input: renderVal(observed.input),
        fast: renderVal(observed.fast),
        oracle: renderVal(observed.oracle),
        raw: observed,
      },
      token,
    },
    secondary: [],
  });
}
