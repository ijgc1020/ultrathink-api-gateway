import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';

import {
  CacheFault,
  ENVELOPE_OVERHEAD,
  EXPLORE_EDGES_U64,
  FNV_BASIS,
  GAMMA,
  I64_MAX,
  I64_MIN,
  MAX_FIX_PASSES,
  Presence,
  Proof,
  REPLAY_TOKEN_MAX_DRAWS,
  ReachBreach,
  ReachKind,
  ReachMismatch,
  ReachTracker,
  Reads,
  Rng,
  SCAN_LIMIT,
  SelfHealingStore,
  ShrinkCursor,
  ShrinkStage,
  SwarmMask,
  Tape,
  TapeMode,
  TokenError,
  TrialLedger,
  U64_MAX,
  UnknownReason,
  WIN_DEVICES,
  WatermarkDir,
  allBreak,
  assertAllBreak,
  assertOk,
  assertProved,
  assertViolated,
  breaks,
  checkEditPath,
  checkExact,
  commitFileEdits,
  compareSpans,
  computeCacheKey,
  decodeEnvelope,
  decodeToken,
  deleteSpan,
  deriveTrialSeed,
  detectEol,
  encodeEnvelope,
  failureId,
  failureIdEquals,
  fnv1a64,
  isEditBoundary,
  planFileEdits,
  proofToken,
  replayToken,
  resolveTrialSeed,
  runFixpoint,
  runPbt,
  shortlexLt,
  shrinkFixpoint,
  spliceEdits,
  splitmixMix,
  splitmixWord,
  swarmFaultMask,
  swarmMask,
  verifyCompare,
  winReservedDevice,
} from './scripts/blood/index.mjs';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// ===========================================================================
// 1. tape.mjs — SplitMix64, FNV-1a, Tape modes, intSpan zigzag, bt1_ codec
// ===========================================================================

describe('blood/tape.mjs', () => {
  test('SplitMix64 matches exact upstream Stafford Mix13 & inverted reference vectors', () => {
    // Inverted SplitMix64 seeds from blood-upstream std/rand_tests.blood
    assert.equal(Rng.seeded(0x61c8864680b583ebn).next(), 0n);
    assert.equal(Rng.seeded(0xa6562d1cc8a70b75n).next(), 1n << 40n);
    assert.equal(Rng.seeded(0x31628af67b2131abn).next(), U64_MAX);

    // splitmixWord matches sequential Rng.next across seeds including U64_MAX wrap
    for (const seed of [0n, 1n, 42n, U64_MAX]) {
      const r = Rng.seeded(seed);
      for (let k = 0n; k < 8n; k += 1n) {
        assert.equal(r.next(), splitmixWord(seed, k));
      }
    }
    // k == U64_MAX wraps (k + 1) to 0 cleanly
    assert.equal(splitmixWord(42n, U64_MAX), splitmixMix(42n));
    assert.equal(GAMMA, 0x9e3779b97f4a7c15n);

    // deriveTrialSeed matches splitmixWord(splitmixMix(seed), attempt)
    assert.equal(deriveTrialSeed(7n, 3n), splitmixWord(splitmixMix(7n), 3n));
    assert.notEqual(deriveTrialSeed(1n, 0n), deriveTrialSeed(2n, 0n));

    // Unbiased below(n) handles extreme bounds without bias or overflow
    const r = Rng.seeded(0n);
    assert.equal(r.below(1n), 0n);
    assert.ok(r.below(2n) < 2n);
    assert.ok(r.below(3n) < 3n);
    assert.ok(r.below(0x8000000000000001n) < 0x8000000000000001n);
    assert.ok(r.below(U64_MAX) < U64_MAX);
  });

  test('FNV-1a 64-bit matches standard vectors and resolveTrialSeed maps 0 -> non-zero', () => {
    assert.equal(fnv1a64(''), FNV_BASIS);
    assert.equal(fnv1a64('a'), 0xaf63dc4c8601ec8cn);
    assert.equal(fnv1a64('foobar'), 0x85944171f73967e8n);
    assert.equal(resolveTrialSeed(99n, 'suite'), 99n);
    assert.equal(resolveTrialSeed(0n, 'foobar'), 0x85944171f73967e8n);
    assert.notEqual(resolveTrialSeed(0n, ''), 0n);
  });

  test('Tape modes: fresh, freshBiased, zeros, replaying, replayingStrict, drawLimit, tracing', () => {
    // zeros() draws 0 for everything and maps intSpan to closest-to-0
    const tz = Tape.zeros();
    assert.equal(tz.mode, TapeMode.Explore);
    assert.equal(tz.pick(100n), 0n);
    assert.equal(tz.bool(), false);
    assert.equal(tz.uintSpan(50n), 0n);
    assert.equal(tz.uintSpan(10n, 50n), 10n);
    assert.equal(tz.intSpan(-10n, 10n), 0n);
    assert.equal(tz.intSpan(5n, 20n), 5n);
    assert.equal(tz.intSpan(-20n, -5n), -5n);

    // freshBiased snaps to EXPLORE_EDGES_U64 + {n/2, n-3, n-2, n-1} roughly 1 in 8 times
    assert.equal(EXPLORE_EDGES_U64.length, 20);
    const tb = Tape.freshBiased(1337n);
    let edgeHits = 0;
    const edgeSet = new Set([...EXPLORE_EDGES_U64.filter((e) => e < 100001n), 50000n, 99998n, 99999n, 100000n]);
    for (let i = 0; i < 400; i += 1) {
      const v = tb.uintSpan(0n, 100000n);
      if (edgeSet.has(v)) edgeHits += 1;
    }
    assert.ok(edgeHits >= 20, `expected boundary bias hits >= 20, got ${edgeHits}`);

    // intSpan 0-centered zigzag ordering & full i64 bounds
    const expectedZigzag = [0n, 1n, -1n, 2n, -2n, 3n, -3n, -4n, -5n];
    for (let off = 0; off < expectedZigzag.length; off += 1) {
      const t = Tape.replaying([BigInt(off)]);
      assert.equal(t.intSpan(-5n, 3n), expectedZigzag[off]);
    }
    const f = Tape.fresh(12345n);
    const vFull = f.intSpan(I64_MIN, I64_MAX);
    const vMin = f.intSpan(I64_MIN, I64_MIN);
    const vMax = f.intSpan(I64_MAX, I64_MAX);
    assert.equal(vMin, I64_MIN);
    assert.equal(vMax, I64_MAX);
    const rep = Tape.replayingStrict(f.draws);
    assert.equal(rep.intSpan(I64_MIN, I64_MAX), vFull);
    assert.equal(rep.intSpan(I64_MIN, I64_MIN), I64_MIN);
    assert.equal(rep.intSpan(I64_MAX, I64_MAX), I64_MAX);
    assert.equal(checkExact(rep), null);

    // bytes() marks spans and replays strictly
    const fb = Tape.fresh(42n);
    const buf = fb.bytes(8);
    assert.equal(fb.spans.length, buf.length);
    const fbStrict = Tape.replayingStrict(fb.usedDraws());
    assert.deepEqual(fbStrict.bytes(8), buf);
    assert.equal(fbStrict.checkExact(), null);

    // StrictReplay drift messages + drawLimit sticky flag + show() no-op unless tracing
    const eofTape = Tape.replayingStrict([]);
    assert.equal(eofTape.pick(9n), 0n);
    assert.equal(eofTape.checkExact(), 'witness ended before draw 0');

    const wideTape = Tape.replayingStrict([9n]);
    assert.equal(wideTape.pick(4n), 0n);
    assert.equal(wideTape.checkExact(), 'witness draw 0 does not fit width 4');

    const trailingTape = Tape.replayingStrict([1n, 2n]);
    assert.equal(trailingTape.pick(4n), 1n);
    assert.equal(trailingTape.checkExact(), 'witness holds 2 draws, the run read 1');

    const limTape = Tape.replayingStrict([1n]);
    limTape.setDrawLimit(1);
    assert.equal(limTape.drawLimitHit(), false);
    assert.equal(limTape.pick(4n), 1n);
    assert.equal(limTape.drawLimitHit(), true);
    assert.equal(limTape.drawLimitTriggered, true);

    const traceTape = Tape.fresh(1n);
    traceTape.show('ignored', 123);
    assert.equal(traceTape.trace().length, 0);
    traceTape.setTracing(true);
    traceTape.show('x', 42n);
    assert.deepEqual(traceTape.trace(), [{ name: 'x', value: '42' }]);

    traceTape.assume(true);
    assert.equal(traceTape.rejected, false);
    traceTape.assume(false);
    assert.equal(traceTape.rejected, true);
  });

  test('bt1_ canonical codec round-trips UTF-8/zero-runs and rejects every non-canonical form', () => {
    assert.equal(replayToken('writer', 7n, [1n, 0n]), 'bt1_6_writer_7_1_0');
    assert.deepEqual(decodeToken('bt1_6_writer_7_1_0'), { suite: 'writer', seed: 7n, draws: [1n, 0n] });
    assert.deepEqual(decodeToken('bt1_6_writer_7'), { suite: 'writer', seed: 7n, draws: [] });

    // Multi-byte UTF-8 suite name byte length
    const utf8Suite = 'café_λ';
    const utf8Tok = replayToken(utf8Suite, 0n, [0n, 0n, 5n, 0n, 7n, 0n, 0n, 0n]);
    assert.equal(utf8Tok, `bt1_${Buffer.byteLength(utf8Suite, 'utf8')}_${utf8Suite}_0_z2_5_0_7_z3`);
    assert.deepEqual(decodeToken(utf8Tok), {
      suite: utf8Suite,
      seed: 0n,
      draws: [0n, 0n, 5n, 0n, 7n, 0n, 0n, 0n],
    });

    // Seed 0 followed by 0 or z2 stays valid
    assert.deepEqual(decodeToken('bt1_1_x_0_0'), { suite: 'x', seed: 0n, draws: [0n] });
    assert.deepEqual(decodeToken('bt1_1_x_0_z2'), { suite: 'x', seed: 0n, draws: [0n, 0n] });

    // Exact malformed vectors + byte offsets from upstream std/tape_tests.blood
    const malformed = [
      ['bt9_6_writer_7', 0],
      ['bt1_writer', 4],
      ['bt1_6_writer', 6],
      ['bt1_5_writer_7', 6],
      ['bt1_20_crash_9', 7],
      ['bt1_1x_a_1', 5],
      ['bt1_6_writer_x_1', 13],
      ['bt1_1_x_1_2z', 11],
      ['bt1_1_x_z_5', 8],
      ['bt1_1_x_z_18446744073709551616', 8],
      ['bt1_6_writer_7_', 15],
      ['bt1_1_x_1_z', 11],
      ['bt1_1_x_1_z0', 11],
      ['bt1_1_x_1_z02', 11],
      ['bt1_1_x_1_z+2', 11],
      ['bt1_1_x_1_z1', 10],
      ['bt1_1_x_1_z2x', 12],
      ['bt1_1_x_0_0_0', 12],
      ['bt1_1_x_1_0_z2', 12],
      ['bt1_1_x_1_z2_0', 13],
      ['bt1_1_x_1_z2_z3', 13],
      ['bt1_1_x_1_z2_', 13],
      ['bt1_1_x_1_0_z99999999999999999999', 12],
      ['bt1_1_x_1_z1048576_x', 19],
      ['bt1_1_x_1_z1048576_0', 19],
    ];
    for (const [tok, wantAt] of malformed) {
      assert.throws(
        () => decodeToken(tok),
        (err) => err instanceof TokenError && err.kind === 'Malformed' && err.at === wantAt,
        `expected Malformed@${wantAt} for ${tok}`,
      );
    }

    // Overflow vectors: u64 overflow & total draws > REPLAY_TOKEN_MAX_DRAWS (1_048_576)
    const overflows = [
      'bt1_1_a_18446744073709551616',
      'bt1_1_a_1_18446744073709551616',
      `bt1_1_a_1_z${REPLAY_TOKEN_MAX_DRAWS + 1}`,
      `bt1_1_a_1_z${REPLAY_TOKEN_MAX_DRAWS}_1`,
    ];
    for (const tok of overflows) {
      assert.throws(
        () => decodeToken(tok),
        (err) => err instanceof TokenError && err.kind === 'Overflow',
        `expected Overflow for ${tok}`,
      );
    }

    // Exact ceiling REPLAY_TOKEN_MAX_DRAWS succeeds
    const maxDecoded = decodeToken(`bt1_1_a_1_z${REPLAY_TOKEN_MAX_DRAWS}`);
    assert.equal(maxDecoded.draws.length, REPLAY_TOKEN_MAX_DRAWS);
  });
});

// ===========================================================================
// 2. shrink.mjs — ShortLex shrinking, identity-lock secondary, runPbt, verifyCompare
// ===========================================================================

describe('blood/shrink.mjs', () => {
  test('shortlexLt orders shorter first then lexicographic BigInt', () => {
    assert.equal(shortlexLt([999n], [0n, 0n]), true);
    assert.equal(shortlexLt([0n, 0n], [999n]), false);
    assert.equal(shortlexLt([1n, 2n], [1n, 3n]), true);
    assert.equal(shortlexLt([1n, 2n], [1n, 2n]), false);
    assert.equal(shortlexLt([1n, 3n], [1n, 2n]), false);
    assert.equal(SCAN_LIMIT, 64n);
  });

  test('ShrinkCursor converges in ShortLex order and reports budget exhaustion honestly', () => {
    // Failing predicate: sum of drawn bytes >= 100
    const prop = (t) => {
      const b = t.bytes(10);
      let sum = 0;
      for (const x of b) sum += x;
      return sum < 100;
    };

    const res = runPbt({ seed: 123n, trials: 200, shrinkReplays: 512, suite: 'sum_lt_100' }, prop);
    assertViolated(res);
    // Minimal failing bytes vector with sum >= 100 is 1 byte: [100] -> draws [1n, 100n]
    assert.deepEqual(res.witness.origin.draws, [1n, 100n]);
    assert.equal(res.witness.shrink.stopped, false);

    // Budget exhaustion flag is true when budget runs out mid-shrink
    const tight = runPbt({ seed: 123n, trials: 200, shrinkReplays: 2, suite: 'sum_lt_100' }, prop);
    assertViolated(tight);
    assert.equal(tight.witness.shrink.stopped, true);
    assert.match(tight.detail, /shrink budget ran out/);

    // Strict replay of shrunk token reproduces exact failure + trace notes
    const traced = runPbt(
      { replay: res.witness.token },
      (t) => {
        const b = t.bytes(10);
        let sum = 0;
        for (const x of b) sum += x;
        t.show('len', b.length);
        t.show('sum', sum);
        return sum < 100;
      },
    );
    assertViolated(traced);
    assert.match(traced.detail, /; trace: len=1, sum=100/);

    // Non-reproducing trace replay reports did not reproduce
    let callCount = 0;
    const flaky = runPbt(
      { replay: res.witness.token },
      (t) => {
        t.bytes(10);
        callCount += 1;
        return callCount > 1; // fails first replay, passes tracing replay
      },
    );
    assertViolated(flaky);
    assert.match(flaky.detail, /; trace: did not reproduce \(passed\)/);
  });

  test('shrinkFixpoint locks FailureId, harvests drift-free secondary bugs, and rejects drifted/rejected', () => {
    const lock = failureId({ suite: 'state', op: 'transfer', kind: 'custom:bugA' });
    const bugB = failureId({ suite: 'state', op: 'transfer', kind: 'custom:bugB' });
    const bugDrifted = failureId({ suite: 'state', op: 'transfer', kind: 'custom:bugDrifted' });

    const initial = Tape.replayingStrict([10n, 20n, 30n]);
    const cursor = ShrinkCursor.new(initial, 128);

    const out = shrinkFixpoint(cursor, lock, (draws, drawLimit) => {
      const t = Tape.replayingStrict(draws);
      t.setDrawLimit(drawLimit > 0 ? drawLimit : 1);
      const a = t.pick(50n);
      const b = t.pick(50n);
      const c = t.pick(50n);
      if (t.bad !== null) {
        // Drifted secondary bug MUST NOT be harvested into secondary!
        return { status: 'hit', hit: { at: 0, id: bugDrifted, detail: 'drifted bug' }, tape: t, frames: [] };
      }
      if (a === 0n && c === 30n) {
        // Drift-free DIFFERENT bug -> MUST be harvested in secondary & rejected!
        return { status: 'hit', hit: { at: 0, id: bugB, detail: 'hit bugB' }, tape: t, frames: [] };
      }
      if (a >= 5n && c >= 10n) {
        return { status: 'hit', hit: { at: 0, id: lock, detail: 'hit bugA' }, tape: t, frames: [] };
      }
      return { status: 'skip' };
    });

    assert.equal(out.hasHit, true);
    assert.deepEqual(out.draws, [5n, 0n, 10n]);
    assert.equal(out.secondary.length, 1);
    assert.equal(failureIdEquals(out.secondary[0], bugB), true);
  });

  test('runPbt handles regress-first, NoTrials, AllRejected, and DriftedReplay honestly', () => {
    const noTrials = runPbt({ trials: 0, suite: 'empty' }, () => true);
    assert.equal(noTrials.tag, 'Unknown');
    assert.equal(noTrials.reason, UnknownReason.NoTrials);

    const allRej = runPbt({ trials: 10, suite: 'rej' }, (t) => {
      t.pick(5n);
      t.reject();
      return true;
    });
    assert.equal(allRej.tag, 'Unknown');
    assert.equal(allRej.reason, UnknownReason.AllRejected);

    const tok = replayToken('reg', 1n, [7n]);
    const regFail = runPbt({ trials: 10, regress: [tok], suite: 'reg' }, (t) => t.pick(10n) !== 7n);
    assertViolated(regFail);
    assert.match(regFail.detail, /failed on regress\[0\]/);

    // Drifted replay (extra draw past witness width)
    const drifted = runPbt({ replay: replayToken('d', 1n, [9n]) }, (t) => t.pick(4n) < 4n);
    assert.equal(drifted.tag, 'Unknown');
    assert.equal(drifted.reason, UnknownReason.DriftedReplay);
  });

  test('verifyCompare shrinks differential divergence to minimal counterexample', () => {
    const gen = (t) => ({ a: Number(t.uintSpan(0n, 200n)), b: Number(t.uintSpan(0n, 200n)) });
    const fast = ({ a, b }) => (a >= 17 && b >= 9 ? a + b + 1 : a + b); // bug when a>=17 && b>=9
    const oracle = ({ a, b }) => a + b;

    const proof = verifyCompare({ seed: 77n, trials: 500, shrinkReplays: 256, suite: 'add_diff' }, gen, fast, oracle);
    assertViolated(proof);
    assert.equal(proof.id.op, 'compare');
    assert.equal(proof.id.kind, 'diff.diverge');
    assert.deepEqual(proof.witness.rendered.raw.input, { a: 17, b: 9 });
    assert.equal(proof.witness.rendered.raw.fast, 27);
    assert.equal(proof.witness.rendered.raw.oracle, 26);

    // Passing differential returns Sampled (never Proved)
    const ok = verifyCompare({ seed: 77n, trials: 30, suite: 'add_ok' }, gen, oracle, oracle);
    assert.equal(ok.tag, 'Sampled');
    assert.equal(ok.accepted, 30);
    assertOk(ok);
    assert.throws(() => assertProved(ok), /expected Proved, got sampled/);
  });
});

// ===========================================================================
// 3. proof.mjs — Proof honesty, TrialLedger, breaks/allBreak, ReachTracker, SwarmMask
// ===========================================================================

describe('blood/proof.mjs', () => {
  test('Proof honesty: assertProved rejects Sampled/Bounded/Violated/Unknown; assertOk rejects Bounded', () => {
    const proved = Proof.Proved({ states: 12, edges: 34, depth: 5 });
    const bounded = Proof.Bounded({ states: 100, edges: 200, depth: 10, reason: 'MaxStates' });
    const sampled = Proof.Sampled({ accepted: 50, rejected: 2, masked: 0 });
    const violated = Proof.Violated({ id: { op: 'op', kind: 'custom:boom' }, detail: 'boom' });
    const unknown = Proof.Unknown(UnknownReason.NoTrials, '0 trials');

    assertProved(proved);
    assertOk(proved);
    assertOk(sampled);
    assertViolated(violated);

    for (const p of [bounded, sampled, violated, unknown]) {
      assert.throws(() => assertProved(p), /expected Proved/);
    }
    for (const p of [bounded, violated, unknown]) {
      assert.throws(() => assertOk(p), /expected Proved or Sampled/);
    }
  });

  test('TrialLedger groups strictly by artifactDigest (pre-repair and post-repair NEVER pool)', () => {
    const ledger = new TrialLedger();
    // Pre-repair artifact A: 1/4 passes, attempt 1 failed twice, attempt 2 recovered once
    ledger.record({ artifactDigest: 'sha256:pre', passed: false, attempt: 1, detail: 'fail1' });
    ledger.record({ artifactDigest: 'sha256:pre', passed: false, attempt: 1, detail: 'fail2' });
    ledger.record({ artifactDigest: 'sha256:pre', passed: true, attempt: 2, detail: 'rec1' });
    ledger.record({ artifactDigest: 'sha256:pre', passed: false, attempt: 2, detail: 'fail3' });

    // Post-repair artifact B: 3/3 passes on attempt 1
    ledger.record({ artifactDigest: 'sha256:post', passed: true, attempt: 1 });
    ledger.record({ artifactDigest: 'sha256:post', passed: true, attempt: 1 });
    ledger.record({ artifactDigest: 'sha256:post', passed: true, attempt: 1 });

    assert.deepEqual(ledger.digests(), ['sha256:pre', 'sha256:post']);

    const pre = ledger.summaryFor('sha256:pre', 2);
    assert.equal(pre.totalRuns, 4);
    assert.equal(pre.passedRuns, 1);
    assert.equal(pre.firstAttemptRate, 0);
    assert.equal(pre.recoveryRate, 0.5);
    // Unbiased pass@2 with n=4, c=1: 1 - (3*2)/(4*3) = 0.5
    assert.ok(Math.abs(pre.passAtK - 0.5) < 1e-12);
    // pass^2 = (1/4)^2 = 0.0625
    assert.ok(Math.abs(pre.passPowK - 0.0625) < 1e-12);

    const post = ledger.summaryFor('sha256:post', 3);
    assert.equal(post.totalRuns, 3);
    assert.equal(post.passedRuns, 3);
    assert.equal(post.firstAttemptRate, 1);
    assert.equal(post.recoveryRate, null);
    assert.equal(post.passAtK, 1);
    assert.equal(post.passPowK, 1);
  });

  test('breaks and allBreak enforce fail-first mutation gating (Caught/WrongFailure/Survived/empty)', () => {
    const tok = replayToken('mut', 1n, [3n]);
    const vProof = Proof.Violated({
      id: { suite: 'mut', op: 'verify', kind: 'custom:overflow' },
      detail: 'overflow caught',
      witness: { token: tok },
    });
    assert.equal(proofToken(vProof), tok);

    const caught = breaks('m_overflow', vProof, { op: 'verify', kind: 'custom:overflow' });
    assert.equal(caught.tag, 'Caught');

    const wrong = breaks('m_wrong', vProof, { op: 'verify', kind: 'custom:underflow' });
    assert.equal(wrong.tag, 'WrongFailure');

    const survived = breaks('m_survived', Proof.Sampled({ accepted: 100 }));
    assert.equal(survived.tag, 'Survived');
    assert.equal(survived.kind, 'Sampled');

    // Empty array MUST fail
    const emptyRes = allBreak([]);
    assert.equal(emptyRes.ok, false);
    assert.match(emptyRes.error, /no mutants checked/);

    // WrongFailure and Survived MUST fail
    const wrongRes = allBreak([caught, wrong]);
    assert.equal(wrongRes.ok, false);
    assert.match(wrongRes.error, /replay token:/);

    const survRes = allBreak([caught, survived]);
    assert.equal(survRes.ok, false);

    // All Caught with >= 1 succeeds
    const okRes = allBreak([caught]);
    assert.deepEqual(okRes, { ok: true, count: 1 });
    assertAllBreak([caught]);
  });

  test('ReachTracker enforces all 5 kinds, anti-vacuity, watermarks, merge, and Mismatch detection', () => {
    const rt = new ReachTracker();
    rt.expect(ReachKind.Always, 'never_hit_always');
    rt.expect(ReachKind.AlwaysOrUnreachable, 'optional_invariant');
    rt.expect(ReachKind.Sometimes, 'never_true_sometimes');
    rt.expect(ReachKind.Reachable, 'dead_branch');

    rt.observe(ReachKind.Always, 'good_always', true);
    rt.observe(ReachKind.Sometimes, 'never_true_sometimes', false);
    rt.observe(ReachKind.Sometimes, 'good_sometimes', false);
    rt.observe(ReachKind.Sometimes, 'good_sometimes', true);
    rt.observe(ReachKind.Reachable, 'hit_branch');
    rt.observe(ReachKind.Unreachable, 'bad_unreachable');
    assert.equal(rt.failed(), true);
    assert.equal(rt.immediateFailure().breach, ReachBreach.Immediate);

    // SiteKind mismatch + WatermarkDir mismatch
    rt.observe(ReachKind.Sometimes, 'good_always', true);
    rt.maximize('queue_depth', 5);
    rt.maximize('queue_depth', 12);
    rt.minimize('latency', 40);
    rt.minimize('latency', 10);
    assert.equal(rt.watermark('queue_depth').best, 12);
    assert.equal(rt.watermark('latency').best, 10);

    // Merge another tracker that introduces a watermark direction mismatch
    const other = new ReachTracker();
    other.minimize('queue_depth', 1);
    other.observe(ReachKind.AlwaysOrUnreachable, 'optional_invariant', true);
    rt.merge(other);

    const fails = rt.checkAll();
    const names = fails.map((f) => `${f.tag}:${f.name}:${f.kind ?? f.mismatch}`);
    assert.ok(names.includes('Mismatch:good_always:SiteKind'));
    assert.ok(names.includes('Mismatch:queue_depth:WatermarkDir'));
    assert.ok(names.includes('Contract:never_hit_always:Always'));
    assert.ok(names.includes('Contract:never_true_sometimes:Sometimes'));
    assert.ok(names.includes('Contract:dead_branch:Reachable'));
    assert.ok(names.includes('Contract:bad_unreachable:Unreachable'));
    // Passing contracts MUST NOT be listed
    assert.ok(!names.some((n) => n.includes('optional_invariant')));
    assert.ok(!names.some((n) => n.includes('good_sometimes')));
    assert.ok(!names.some((n) => n.includes('hit_branch')));
  });

  test('SwarmMask shrinks a 32-feature mask down to the exact 2-feature interaction bug', () => {
    // Verify SwarmMask basics & 64-bit support
    const all64 = SwarmMask.all(64);
    assert.equal(all64.activeCount(), 64);
    assert.equal(all64.enabled(0), true);
    assert.equal(all64.enabled(63), true);
    assert.equal(all64.enabled(64), false);

    // swarmMask uses constant count draws and guarantees >= 1 enabled bit
    const t0 = Tape.zeros();
    const m0 = swarmMask(t0, 32);
    assert.equal(t0.at, 32);
    assert.equal(m0.activeCount(), 1);
    assert.equal(m0.enabled(0), true);

    // swarmFaultMask allows 0 active bits
    const tf = Tape.zeros();
    const mf = swarmFaultMask(tf, 16);
    assert.equal(tf.at, 16);
    assert.equal(mf.activeCount(), 0);

    // Feature-interaction bug: fails ONLY when BOTH feature 7 AND feature 23 are enabled
    const proof = runPbt(
      { seed: 2027n, trials: 400, shrinkReplays: 512, suite: 'swarm32_interaction' },
      (t) => {
        const mask = swarmMask(t, 32);
        return !(mask.enabled(7) && mask.enabled(23));
      },
    );
    assertViolated(proof);

    // Replay shrunk witness and verify ONLY the exact 2 features (7 and 23) remain enabled!
    const rep = Tape.replayingStrict(proof.witness.origin.draws);
    const shrunkMask = swarmMask(rep, 32);
    assert.equal(rep.checkExact(), null);
    assert.deepEqual(shrunkMask.activeIndices(), [7, 23]);
    assert.equal(shrunkMask.activeCount(), 2);

    // fromBits clamps bits above count; pickEnabled selects only enabled indices
    const mMasked = SwarmMask.fromBits(0xffn, 4);
    assert.equal(mMasked.bits, 0x0fn);
    assert.equal(mMasked.activeCount(), 4);
    const tp = Tape.replayingStrict([0n, 1n]);
    assert.equal(shrunkMask.pickEnabled(tp), 7);
    assert.equal(shrunkMask.pickEnabled(tp), 23);
    assert.equal(SwarmMask.fromBits(0n, 4).pickEnabled(Tape.zeros()), null);
  });
});

// ===========================================================================
// 4. fixpoint.mjs — Multi-pass deferral, cycle halt, validateOverlay, 33 WIN_DEVICES, CAS rollback
// ===========================================================================

describe('blood/fixpoint.mjs', () => {
  test('compareSpans, isEditBoundary (UTF-16 surrogate & CRLF), planFileEdits innermost-first', () => {
    const crlf = 'a\r\nb';
    assert.equal(isEditBoundary(crlf, 0), true);
    assert.equal(isEditBoundary(crlf, 1), true);
    assert.equal(isEditBoundary(crlf, 2), false); // mid \r\n forbidden!
    assert.equal(isEditBoundary(crlf, 3), true);

    const emoji = 'x😀y'; // '😀' is 2 UTF-16 code units at indices 1,2
    assert.equal(isEditBoundary(emoji, 1), true);
    assert.equal(isEditBoundary(emoji, 2), false); // mid UTF-16 surrogate forbidden!
    assert.equal(isEditBoundary(emoji, 3), true);

    // Buffer UTF-8 continuation byte check
    const utf8Buf = Buffer.from('x😀y', 'utf8');
    assert.equal(isEditBoundary(utf8Buf, 1), true);
    assert.equal(isEditBoundary(utf8Buf, 2), false);
    assert.equal(isEditBoundary(utf8Buf, 5), true);

    // compareSpans: innermost first
    assert.ok(compareSpans(2, 5, 0, 10) < 0);
    assert.ok(compareSpans(2, 5, 0, 5) < 0);

    // planFileEdits separates kept, deferred (overlapping outer), and rejected (bad boundary)
    const text = 'f(g(x))\r\n';
    const sel = planFileEdits(text, [
      { lo: 0, hi: 7, after: 'OUTER', symbol: 'outer' }, // overlaps inner
      { lo: 2, hi: 6, after: 'INNER', symbol: 'inner' }, // innermost wins!
      { lo: 7, hi: 8, after: 'BAD', symbol: 'crlf_split' }, // splits \r\n -> rejected!
    ]);
    assert.equal(sel.kept.length, 1);
    assert.equal(sel.kept[0].symbol, 'inner');
    assert.equal(sel.deferred.length, 1);
    assert.equal(sel.deferred[0].symbol, 'outer');
    assert.equal(sel.rejected.length, 1);
    assert.equal(sel.rejected[0].symbol, 'crlf_split');
    assert.equal(detectEol(text), '\r\n');
    assert.equal(spliceEdits(text, sel.kept), 'f(INNER)\r\n');
  });

  test('rejects all 33 WIN_DEVICES, hidden dot segments, traversal, trailing dot/space, colon, duplicates', () => {
    assert.equal(WIN_DEVICES.length, 33);
    for (const dev of WIN_DEVICES) {
      assert.equal(winReservedDevice(dev), dev);
      assert.equal(winReservedDevice(`${dev.toLowerCase()}.js`), dev);
      assert.equal(winReservedDevice(`${dev} .mjs`), dev);
      assert.equal(checkEditPath(`src/${dev}.mjs`).ok, false);
    }
    assert.equal(checkEditPath('src/normal.mjs').ok, true);
    assert.equal(checkEditPath('../escape.mjs').ok, false);
    assert.equal(checkEditPath('.git/config').ok, false);
    assert.equal(checkEditPath('src/.hidden.mjs').ok, false);
    assert.equal(checkEditPath('src/trailing.').ok, false);
    assert.equal(checkEditPath('src/trailing ').ok, false);
    assert.equal(checkEditPath('src/alt:stream.mjs').ok, false);
    assert.equal(checkEditPath('C:/abs.mjs').ok, false);
  });

  test('runFixpoint: multi-pass overlap deferral, cycle halt, validateOverlay abort (0 disk writes), allowlist guard', async () => {
    const dir = makeTempDir('blood-fixpoint-');
    try {
      const target = 'app.mjs';
      const full = path.join(dir, target);
      fs.writeFileSync(full, 'wrap(wrap(val))\r\n', 'utf8');

      // Rule unwraps nested wrap(...) — overlaps on pass 1 so outer defers to pass 2!
      const unwrapRule = {
        id: 'unwrap',
        safeAutoFix: true,
        plan(_rel, text) {
          const edits = [];
          const re = /wrap\(([^()]+)\)/g;
          // Emit both outer and inner candidates to force overlap deferral
          if (text.startsWith('wrap(wrap(')) {
            const endOuter = text.indexOf('))') + 2;
            edits.push({ lo: 0, hi: endOuter, after: 'OUTER_DEFERRED', symbol: 'outer' });
          }
          let m;
          while ((m = re.exec(text)) !== null) {
            edits.push({ lo: m.index, hi: m.index + m[0].length, after: m[1], symbol: 'inner' });
          }
          return edits;
        },
      };

      // 1) validateOverlay abort must leave disk untouched (0 writes)
      const abortedVal = await runFixpoint({
        rootDir: dir,
        targets: [target],
        rules: [unwrapRule],
        validateOverlay: async () => ({ ok: false, detail: 'syntax gate rejected' }),
      });
      assert.equal(abortedVal.status, 'validation_failed');
      assert.equal(abortedVal.committed.length, 0);
      assert.equal(fs.readFileSync(full, 'utf8'), 'wrap(wrap(val))\r\n');

      // 2) Clean validateOverlay converges across 2 passes and preserves CRLF
      const ok = await runFixpoint({
        rootDir: dir,
        targets: [target],
        rules: [unwrapRule],
        validateOverlay: async (overlay) => overlay.get(target) === 'val\r\n',
      });
      assert.equal(ok.status, 'applied');
      assert.equal(ok.passes, 2);
      assert.ok(ok.totalDeferred >= 1);
      assert.deepEqual(ok.committed, [target]);
      assert.equal(fs.readFileSync(full, 'utf8'), 'val\r\n');

      // 3) Cycle / oscillation detection halts cleanly without looping or writing
      fs.writeFileSync(full, 'A\n', 'utf8');
      const oscRule = {
        id: 'oscillate',
        safeAutoFix: true,
        plan(_rel, text) {
          if (text === 'A\n') return [{ lo: 0, hi: 1, after: 'B' }];
          if (text === 'B\n') return [{ lo: 0, hi: 1, after: 'A' }];
          return [];
        },
      };
      const cyc = await runFixpoint({
        rootDir: dir,
        targets: [target],
        rules: [oscRule],
        maxPasses: MAX_FIX_PASSES,
      });
      assert.equal(cyc.status, 'cycle_detected');
      assert.equal(cyc.committed.length, 0);
      assert.equal(fs.readFileSync(full, 'utf8'), 'A\n');

      // 4) Closed allowlist rejects rule without safeAutoFix: true and rejects test assertion edits
      await assert.rejects(
        () => runFixpoint({ rootDir: dir, targets: [target], rules: [{ id: 'unsafe', plan: () => [] }] }),
        /safeAutoFix/,
      );
      fs.writeFileSync(full, 'assert.equal(x, 1);\n', 'utf8');
      await assert.rejects(
        () => runFixpoint({
          rootDir: dir,
          targets: [target],
          rules: [{
            id: 'weaken',
            safeAutoFix: true,
            plan: () => [{ lo: 0, hi: 19, after: '// removed' }],
          }],
        }),
        /test assertions/,
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('commitFileEdits FileReplaceHook fault-injection: clean rollback, Stale rejection, non-clobbering unrestored', async () => {
    const dir = makeTempDir('blood-commit-');
    try {
      const f1 = path.join(dir, 'a.mjs');
      const f2 = path.join(dir, 'b.mjs');
      fs.writeFileSync(f1, 'base-a\n', 'utf8');
      fs.writeFileSync(f2, 'base-b\n', 'utf8');

      // A) Mid-batch failure on file 2 -> clean rollback of file 1!
      const resMidFail = await commitFileEdits({
        rootDir: dir,
        changes: [
          { path: 'a.mjs', base: 'base-a\n', next: 'next-a\n' },
          { path: 'b.mjs', base: 'base-b\n', next: 'next-b\n' },
        ],
        hook: {
          beforePublish(fullPath) {
            if (fullPath.endsWith('b.mjs')) return 'Fail';
            return 'Continue';
          },
        },
      });
      assert.equal(resMidFail.status, 'Aborted');
      assert.equal(resMidFail.abort.kind, 'WriteFailed');
      assert.equal(resMidFail.abort.path, 'b.mjs');
      assert.deepEqual(resMidFail.unrestored, []);
      assert.equal(fs.readFileSync(f1, 'utf8'), 'base-a\n');
      assert.equal(fs.readFileSync(f2, 'utf8'), 'base-b\n');

      // B) External edit before publish -> Stale rejection and zero writes!
      const resStale = await commitFileEdits({
        rootDir: dir,
        changes: [
          { path: 'a.mjs', base: 'WRONG-BASE\n', next: 'next-a\n' },
          { path: 'b.mjs', base: 'base-b\n', next: 'next-b\n' },
        ],
      });
      assert.equal(resStale.status, 'Aborted');
      assert.equal(resStale.abort.kind, 'Stale');
      assert.equal(fs.readFileSync(f1, 'utf8'), 'base-a\n');
      assert.equal(fs.readFileSync(f2, 'utf8'), 'base-b\n');

      // C) Rollback conflict: external process modifies a.mjs AFTER a.mjs published and BEFORE b.mjs fails!
      // Non-clobbering CAS rollback MUST NOT overwrite external edit and MUST report a.mjs in unrestored!
      const resConflict = await commitFileEdits({
        rootDir: dir,
        changes: [
          { path: 'a.mjs', base: 'base-a\n', next: 'next-a\n' },
          { path: 'b.mjs', base: 'base-b\n', next: 'next-b\n' },
        ],
        hook: {
          beforePublish(fullPath) {
            if (fullPath.endsWith('b.mjs')) {
              // Simulate concurrent external editor modifying a.mjs after a.mjs was published
              fs.writeFileSync(f1, 'EXTERNAL-USER-EDIT\n', 'utf8');
              return 'Fail';
            }
            return 'Continue';
          },
        },
      });
      assert.equal(resConflict.status, 'Aborted');
      assert.equal(resConflict.abort.kind, 'WriteFailed');
      assert.deepEqual(resConflict.unrestored, ['a.mjs']);
      // Critical safety invariant: external user edit was NEVER clobbered!
      assert.equal(fs.readFileSync(f1, 'utf8'), 'EXTERNAL-USER-EDIT\n');
      assert.equal(fs.readFileSync(f2, 'utf8'), 'base-b\n');

      // D) afterPublish failure when disk still holds our published bytes -> rolls back cleanly!
      fs.writeFileSync(f1, 'base-a\n', 'utf8');
      const resAfterOurs = await commitFileEdits({
        rootDir: dir,
        changes: [
          { path: 'a.mjs', base: 'base-a\n', next: 'next-a\n' },
          { path: 'b.mjs', base: 'base-b\n', next: 'next-b\n' },
        ],
        hook: {
          afterPublish(fullPath) {
            if (fullPath.endsWith('b.mjs')) return 'Fail';
            return 'Continue';
          },
        },
      });
      assert.equal(resAfterOurs.status, 'Aborted');
      assert.equal(resAfterOurs.abort.kind, 'WriteFailed');
      assert.deepEqual(resAfterOurs.unrestored, []);
      assert.equal(fs.readFileSync(f1, 'utf8'), 'base-a\n');
      assert.equal(fs.readFileSync(f2, 'utf8'), 'base-b\n');

      // E) Duplicate path in batch rejected cleanly with zero writes
      const resDup = await commitFileEdits({
        rootDir: dir,
        changes: [
          { path: 'a.mjs', base: 'base-a\n', next: 'next-a\n' },
          { path: 'a.mjs', base: 'base-a\n', next: 'next-a2\n' },
        ],
      });
      assert.equal(resDup.status, 'Aborted');
      assert.equal(resDup.abort.kind, 'PathDenied');
      assert.equal(resDup.abort.code, 'DuplicatePath');
      assert.equal(fs.readFileSync(f1, 'utf8'), 'base-a\n');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ===========================================================================
// 5. store.mjs — Reads, CacheKey, RunOnly, Inconsistent, Hit, Self-Healing
// ===========================================================================

describe('blood/store.mjs', () => {
  test('computeCacheKey is order-independent, collapses identical repeats, rejects empty/Inconsistent', () => {
    // Empty reads rejected
    assert.throws(
      () => computeCacheKey('probe.v1', new Reads()),
      (err) => err instanceof CacheFault && err.kind === 'EmptyReads',
    );

    const h1 = crypto.createHash('sha256').update('file-a').digest('hex');
    const h2 = crypto.createHash('sha256').update('file-b').digest('hex');

    // Different order + duplicate identical read -> identical 256-bit key
    const rA = new Reads()
      .observe('src/b.mjs', Presence.present(h2))
      .observe('src/a.mjs', Presence.present(h1))
      .observe('src/missing.mjs', Presence.absent())
      .observe('src/a.mjs', Presence.present(h1));

    const rB = new Reads()
      .observe('src/missing.mjs', Presence.absent())
      .observe('src/a.mjs', Presence.present(h1))
      .observe('src/b.mjs', Presence.present(h2));

    const kA = computeCacheKey('probe.v1', rA);
    const kB = computeCacheKey('probe.v1', rB);
    assert.match(kA, /^[0-9a-f]{64}$/);
    assert.equal(kA, kB);

    // Different probeTag -> different key
    assert.notEqual(kA, computeCacheKey('probe.v2', rA));

    // Conflicting observations of same selector -> CacheFault('Inconsistent')
    const rBad1 = new Reads()
      .observe('src/a.mjs', Presence.present(h1))
      .observe('src/a.mjs', Presence.present(h2));
    assert.throws(
      () => computeCacheKey('probe.v1', rBad1),
      (err) => err instanceof CacheFault && err.kind === 'Inconsistent',
    );

    const rBad2 = new Reads()
      .observe('src/a.mjs', Presence.present(h1))
      .observe('src/a.mjs', Presence.absent());
    assert.throws(
      () => computeCacheKey('probe.v1', rBad2),
      (err) => err instanceof CacheFault && err.kind === 'Inconsistent',
    );
  });

  test('SelfHealingStore: RunOnly bypass, positive HIT (0 recomputes), and automatic corruption self-healing', async () => {
    const dir = makeTempDir('blood-store-');
    try {
      const store = new SelfHealingStore({ dir });
      const h1 = crypto.createHash('sha256').update('canonical-input').digest('hex');

      // Envelope binary layout check: 8 B u64_le len + payload + 32 B SHA-256
      const env = encodeEnvelope('tag.v1', Buffer.from('hello'));
      assert.equal(env.length, ENVELOPE_OVERHEAD + 5);
      assert.equal(env.readBigUInt64LE(0), 5n);
      assert.equal(decodeEnvelope('tag.v1', env).toString('utf8'), 'hello');
      assert.throws(() => decodeEnvelope('tag.v2', env), (e) => e instanceof CacheFault && e.kind === 'Corrupt');

      // 1) RunOnly bypasses cache completely (never reads or writes disk)
      const runOnlyReads = new Reads()
        .observe('src/a.mjs', Presence.present(h1))
        .untracked('Unsealed');
      assert.equal(runOnlyReads.isRunOnly(), true);
      assert.equal(runOnlyReads.gap(), 'Unsealed');
      let runOnlyCalls = 0;
      const ro1 = await store.getOrCompute('eval.v1', runOnlyReads, () => {
        runOnlyCalls += 1;
        return { ans: 1 };
      });
      const ro2 = await store.getOrCompute('eval.v1', runOnlyReads, () => {
        runOnlyCalls += 1;
        return { ans: 2 };
      });
      assert.equal(ro1.status, 'run_only');
      assert.equal(ro2.status, 'run_only');
      assert.equal(runOnlyCalls, 2);
      assert.equal(fs.readdirSync(dir).length, 0);

      // 2) Miss -> computes & writes envelope; second call -> HIT with 0 recomputes!
      const reads = new Reads().observe('src/a.mjs', Presence.present(h1));
      let computeCount = 0;
      const compute = () => {
        computeCount += 1;
        return { computed: 'fresh-value', seq: computeCount };
      };

      const miss = await store.getOrCompute('eval.v1', reads, compute);
      assert.equal(miss.status, 'miss');
      assert.equal(miss.healed, false);
      assert.equal(computeCount, 1);

      const hit = await store.getOrCompute('eval.v1', reads, compute);
      assert.equal(hit.status, 'hit');
      assert.equal(hit.healed, false);
      assert.equal(computeCount, 1); // ZERO recomputes on HIT!
      assert.deepEqual(hit.value, { computed: 'fresh-value', seq: 1 });

      // 3) Byte-corrupt the on-disk envelope -> automatic self-healing rebuild + verified re-open!
      const envPath = store.pathForKey(miss.key);
      const raw = fs.readFileSync(envPath);
      raw[10] ^= 0xff; // flip a payload byte so SHA-256 trailer mismatches
      fs.writeFileSync(envPath, raw);

      const healed = await store.getOrCompute('eval.v1', reads, compute);
      assert.equal(healed.status, 'healed');
      assert.equal(healed.healed, true);
      assert.equal(computeCount, 2);
      assert.deepEqual(healed.value, { computed: 'fresh-value', seq: 2 });

      // 4) Subsequent call after self-heal is a clean HIT again (0 recomputes)!
      const postHealHit = await store.getOrCompute('eval.v1', reads, compute);
      assert.equal(postHealHit.status, 'hit');
      assert.equal(computeCount, 2);
      assert.deepEqual(postHealHit.value, { computed: 'fresh-value', seq: 2 });

      // 5) Truncated envelope also self-heals cleanly!
      fs.writeFileSync(envPath, raw.subarray(0, 12));
      const healedTrunc = await store.getOrCompute('eval.v1', reads, compute);
      assert.equal(healedTrunc.status, 'healed');
      assert.equal(computeCount, 3);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
