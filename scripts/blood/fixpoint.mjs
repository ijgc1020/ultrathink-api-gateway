// Blood In-Memory Fixpoint Planner, Span Splicer, Path Confinement, and CAS Non-Clobbering Commit
// Zero-dependency Node 22 ESM port matching anomalyco/blood compiler/drive/{lint/fix_plan,span_apply}.blood.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MAX_FIX_PASSES = 8;

// Exact 33 Windows reserved DOS device names (compiler/drive_core/workspace/pkg_name.blood)
export const WIN_DEVICES = Object.freeze([
  'CON', 'PRN', 'AUX', 'NUL', 'CONIN$', 'CONOUT$', 'CLOCK$',
  'COM0', 'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9', 'COM¹', 'COM²', 'COM³',
  'LPT0', 'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9', 'LPT¹', 'LPT²', 'LPT³',
]);

function eqIgnoreAsciiCase(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    let ca = a.charCodeAt(i);
    let cb = b.charCodeAt(i);
    if (ca >= 0x41 && ca <= 0x5a) ca += 32;
    if (cb >= 0x41 && cb <= 0x5a) cb += 32;
    if (ca !== cb) return false;
  }
  return true;
}

export function winReservedDevice(segment) {
  let end = 0;
  while (end < segment.length && segment.charCodeAt(end) !== 0x2e /* '.' */) {
    end += 1;
  }
  while (end > 0 && segment.charCodeAt(end - 1) === 0x20 /* ' ' */) {
    end -= 1;
  }
  const stem = segment.slice(0, end);
  for (let i = 0; i < WIN_DEVICES.length; i += 1) {
    if (eqIgnoreAsciiCase(stem, WIN_DEVICES[i])) {
      return WIN_DEVICES[i];
    }
  }
  return null;
}

// Order two half-open spans by ascending end, placing a non-empty span [lo, hi) before a
// zero-width insertion [hi, hi) at the same offset, then descending start (innermost first).
export function compareSpans(aLo, aHi, bLo, bHi) {
  if (aHi !== bHi) return aHi < bHi ? -1 : 1;
  const aNe = aHi > aLo;
  const bNe = bHi > bLo;
  if (aNe !== bNe) return aNe ? -1 : 1;
  if (bLo !== aLo) return bLo < aLo ? -1 : 1;
  return 0;
}

export function spansOverlap(prevLo, prevHi, lo, hi) {
  return lo < prevHi || (lo === prevLo && hi === prevHi);
}

// UTF-8 (Buffer) or UTF-16 (string) safe boundary check that also never splits CRLF (\r\n).
export function isEditBoundary(text, pos) {
  if (!Number.isInteger(pos) || pos < 0) return false;
  if (Buffer.isBuffer(text) || text instanceof Uint8Array) {
    if (pos > text.length) return false;
    // Reject UTF-8 continuation byte (10xxxxxx)
    if (pos < text.length && (text[pos] & 0xc0) === 0x80) return false;
    // Reject splitting \r\n
    if (pos > 0 && pos < text.length && text[pos - 1] === 0x0d && text[pos] === 0x0a) return false;
    return true;
  }
  const s = String(text);
  if (pos > s.length) return false;
  // Reject splitting UTF-16 surrogate pair
  if (pos > 0 && pos < s.length) {
    const prev = s.charCodeAt(pos - 1);
    const cur = s.charCodeAt(pos);
    if (prev >= 0xd800 && prev <= 0xdbff && cur >= 0xdc00 && cur <= 0xdfff) {
      return false;
    }
    // Reject splitting \r\n
    if (prev === 0x0d && cur === 0x0a) {
      return false;
    }
  }
  return true;
}

export function detectEol(text) {
  const s = Buffer.isBuffer(text) ? text.toString('utf8') : String(text);
  const idx = s.indexOf('\n');
  if (idx > 0 && s.charCodeAt(idx - 1) === 0x0d) return '\r\n';
  return '\n';
}

export function normalizeEol(str, eol) {
  if (eol === '\r\n') {
    return str.replace(/\r?\n/g, '\r\n');
  }
  return str.replace(/\r\n/g, '\n');
}

export function planFileEdits(text, candidates) {
  const valid = [];
  const rejected = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const ed = candidates[i];
    const ok = (
      Number.isInteger(ed.lo)
      && Number.isInteger(ed.hi)
      && ed.lo <= ed.hi
      && isEditBoundary(text, ed.lo)
      && isEditBoundary(text, ed.hi)
    );
    if (!ok) {
      rejected.push(ed);
    } else {
      valid.push({ idx: i, edit: ed });
    }
  }
  valid.sort((a, b) => {
    const cs = compareSpans(a.edit.lo, a.edit.hi, b.edit.lo, b.edit.hi);
    if (cs !== 0) return cs;
    const sa = String(a.edit.symbol ?? '');
    const sb = String(b.edit.symbol ?? '');
    if (sa !== sb) return sa < sb ? -1 : 1;
    const aa = String(a.edit.after ?? '');
    const ab = String(b.edit.after ?? '');
    if (aa !== ab) return aa < ab ? -1 : 1;
    return a.idx - b.idx;
  });

  const kept = [];
  const deferred = [];
  let lastLo = 0;
  let lastHi = 0;
  for (const item of valid) {
    const ed = item.edit;
    if (kept.length > 0 && spansOverlap(lastLo, lastHi, ed.lo, ed.hi)) {
      deferred.push(ed);
      continue;
    }
    lastLo = ed.lo;
    lastHi = ed.hi;
    kept.push(ed);
  }
  return { kept, deferred, rejected };
}

export function spliceEdits(text, keptEdits, { preserveEol = true } = {}) {
  const eol = detectEol(text);
  let out = '';
  let at = 0;
  let lastLo = 0;
  let hasEdit = false;
  for (const ed of keptEdits) {
    const valid = (
      ed.lo <= ed.hi
      && isEditBoundary(text, ed.lo)
      && isEditBoundary(text, ed.hi)
      && (!hasEdit || !spansOverlap(lastLo, at, ed.lo, ed.hi))
    );
    if (!valid) {
      throw new Error(`Invalid or overlapping edit pushed to spliceEdits: [${ed.lo}, ${ed.hi})`);
    }
    if (at < ed.lo) out += text.slice(at, ed.lo);
    const replacement = preserveEol && ed.preserveEol !== false
      ? normalizeEol(String(ed.after), eol)
      : String(ed.after);
    out += replacement;
    lastLo = ed.lo;
    at = ed.hi;
    hasEdit = true;
  }
  if (at < text.length) out += text.slice(at);
  return out;
}

// ---------------------------------------------------------------------------
// Checkout path confinement & Windows device/symlink guard
// ---------------------------------------------------------------------------

export function checkEditPath(relPath) {
  if (typeof relPath !== 'string' || relPath.length === 0) {
    return { ok: false, code: 'UnsafePath', reason: 'path is empty' };
  }
  if (relPath.includes('\0')) {
    return { ok: false, code: 'UnsafePath', reason: 'path contains NUL byte' };
  }
  if (relPath.includes('\\')) {
    return { ok: false, code: 'UnsafePath', reason: 'path contains backslash' };
  }
  if (relPath.startsWith('/') || relPath.endsWith('/')) {
    return { ok: false, code: 'UnsafePath', reason: 'path must be normalized relative without leading or trailing /' };
  }
  const parts = relPath.split('/');
  for (let i = 0; i < parts.length; i += 1) {
    const seg = parts[i];
    if (seg.length === 0) {
      return { ok: false, code: 'UnsafePath', reason: 'path contains empty segment' };
    }
    if (seg === '.' || seg === '..') {
      return { ok: false, code: 'UnsafePath', reason: `path contains '${seg}' traversal segment` };
    }
    if (seg.startsWith('.')) {
      return { ok: false, code: 'ForbiddenDir', reason: `segment '${seg}' is a hidden dot segment` };
    }
    const tail = seg[seg.length - 1];
    if (tail === '.' || tail === ' ') {
      return { ok: false, code: 'UnsafePath', reason: `segment '${seg}' has a trailing dot or space` };
    }
    if (seg.includes(':')) {
      return { ok: false, code: 'UnsafePath', reason: `segment '${seg}' contains ':'` };
    }
    const dev = winReservedDevice(seg);
    if (dev !== null) {
      return { ok: false, code: 'UnsafePath', reason: `segment '${seg}' is reserved Windows device ${dev}` };
    }
  }
  return { ok: true, parts };
}

function checkNoSymlinkUnder(rootDir, parts) {
  const resolvedRoot = path.resolve(rootDir);
  let realRoot;
  try {
    const rootLstat = fs.lstatSync(resolvedRoot);
    if (rootLstat.isSymbolicLink() || !rootLstat.isDirectory()) {
      return { ok: false, reason: 'rootDir is not a real directory' };
    }
    realRoot = fs.realpathSync(resolvedRoot);
  } catch {
    return { ok: false, reason: 'rootDir is unreadable' };
  }

  let cur = resolvedRoot;
  for (let i = 0; i < parts.length; i += 1) {
    cur = path.join(cur, parts[i]);
    let st;
    try {
      st = fs.lstatSync(cur);
    } catch {
      return { ok: false, reason: `missing path component ${parts[i]}` };
    }
    if (st.isSymbolicLink()) {
      return { ok: false, reason: `symlink/reparse point forbidden at ${parts[i]}` };
    }
    if (i < parts.length - 1) {
      if (!st.isDirectory()) {
        return { ok: false, reason: `ancestor ${parts[i]} is not a directory` };
      }
    } else if (!st.isFile()) {
      return { ok: false, reason: `leaf ${parts[i]} is not a regular file` };
    }
  }

  try {
    const realLeaf = fs.realpathSync(cur);
    const rel = path.relative(realRoot, realLeaf);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      return { ok: false, reason: 'resolved path escapes rootDir' };
    }
  } catch {
    return { ok: false, reason: 'failed realpath confinement check' };
  }

  return { ok: true, fullPath: cur };
}

function sha256Hex(bufOrStr) {
  return crypto.createHash('sha256').update(bufOrStr).digest('hex');
}

function toBytes(v) {
  return Buffer.isBuffer(v) ? v : Buffer.from(String(v), 'utf8');
}

function atomicWriteFile(fullPath, nextBytes, tempPrefix) {
  const dir = path.dirname(fullPath);
  const base = path.basename(fullPath);
  const rand = crypto.randomBytes(6).toString('hex');
  const tmpPath = path.join(dir, `${tempPrefix}${base}.${process.pid}.${rand}.tmp`);
  let fd = null;
  try {
    fd = fs.openSync(tmpPath, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY, 0o600);
    fs.writeFileSync(fd, nextBytes);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, fullPath);
    return { ok: true };
  } catch (err) {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
    try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
    return { ok: false, err };
  }
}

async function replaceOne({ rootDir, parts, entry, tempPrefix, hook }) {
  const safe = checkNoSymlinkUnder(rootDir, parts);
  if (!safe.ok) return { status: 'NotAFile' };
  const fullPath = safe.fullPath;

  const baseBytes = toBytes(entry.base);
  const nextBytes = toBytes(entry.next);

  let diskBytes;
  try {
    diskBytes = fs.readFileSync(fullPath);
  } catch {
    return { status: 'NotAFile' };
  }
  if (!diskBytes.equals(baseBytes)) {
    return { status: 'Stale' };
  }

  if (hook && typeof hook.beforePublish === 'function') {
    const step = await hook.beforePublish(fullPath, entry);
    if (step === 'Fail' || step === false) {
      return { status: 'Unpublished' };
    }
  }

  // Re-verify symlink & base bytes right before atomic publish (catches hook-injected races)
  const safe2 = checkNoSymlinkUnder(rootDir, parts);
  if (!safe2.ok) return { status: 'NotAFile' };
  let diskBytes2;
  try {
    diskBytes2 = fs.readFileSync(fullPath);
  } catch {
    return { status: 'NotAFile' };
  }
  if (!diskBytes2.equals(baseBytes)) {
    return { status: 'Stale' };
  }

  const wr = atomicWriteFile(fullPath, nextBytes, tempPrefix);
  if (!wr.ok) {
    return { status: 'FailedUncertain' };
  }

  if (hook && typeof hook.afterPublish === 'function') {
    const step = await hook.afterPublish(fullPath, entry);
    if (step === 'Fail' || step === false) {
      // Reconcile whether file on disk is still our published bytes or externally modified
      const safeAfter = checkNoSymlinkUnder(rootDir, parts);
      if (safeAfter.ok) {
        try {
          const cur = fs.readFileSync(fullPath);
          if (cur.equals(nextBytes)) {
            return { status: 'PostPublishFailed', state: 'Ours' };
          }
        } catch { /* fall through */ }
      }
      return { status: 'PostPublishFailed', state: 'Other' };
    }
  }

  return { status: 'Published' };
}

async function rollbackFiles({ rootDir, undo, tempPrefix, hook }) {
  const unrestored = [];
  for (let i = undo.length - 1; i >= 0; i -= 1) {
    const entry = undo[i];
    const checked = checkEditPath(entry.path);
    if (!checked.ok) {
      unrestored.push(entry.path);
      continue;
    }
    // Non-clobbering CAS rollback: replaceOne checks symlink + exact match against entry.base
    // (which is the `next` text we published). Any external modification or symlink swap fails
    // with Stale/NotAFile and is reported honestly in `unrestored` without overwriting!
    const res = await replaceOne({
      rootDir,
      parts: checked.parts,
      entry,
      tempPrefix,
      hook: hook?.rollbackHook ?? null,
    });
    if (res.status !== 'Published') {
      unrestored.push(entry.path);
    }
  }
  return unrestored;
}

export async function commitFileEdits({
  rootDir,
  changes,
  tempPrefix = '.blood-tmp-',
  hook = null,
}) {
  const seen = new Set();
  const parsed = [];

  for (const entry of changes) {
    const checked = checkEditPath(entry.path);
    if (!checked.ok) {
      return {
        status: 'Aborted',
        abort: { kind: 'PathDenied', path: entry.path, code: checked.code, reason: checked.reason },
        unrestored: [],
      };
    }
    if (seen.has(entry.path)) {
      return {
        status: 'Aborted',
        abort: { kind: 'PathDenied', path: entry.path, code: 'DuplicatePath', reason: 'duplicate path in edit batch' },
        unrestored: [],
      };
    }
    seen.add(entry.path);
    parsed.push(checked.parts);
  }

  // Preflight: every target must exist as a regular non-symlink file AND match base bytes
  for (let i = 0; i < changes.length; i += 1) {
    const entry = changes[i];
    const safe = checkNoSymlinkUnder(rootDir, parsed[i]);
    if (!safe.ok) {
      return {
        status: 'Aborted',
        abort: { kind: 'NotAFile', path: entry.path, reason: safe.reason },
        unrestored: [],
      };
    }
    let diskBytes;
    try {
      diskBytes = fs.readFileSync(safe.fullPath);
    } catch {
      return {
        status: 'Aborted',
        abort: { kind: 'NotAFile', path: entry.path, reason: 'unreadable' },
        unrestored: [],
      };
    }
    if (!diskBytes.equals(toBytes(entry.base))) {
      return {
        status: 'Aborted',
        abort: { kind: 'Stale', path: entry.path },
        unrestored: [],
      };
    }
  }

  const undo = [];
  const committed = [];

  const abortWithRollback = async (abort, unverified = null) => {
    const unrestored = await rollbackFiles({ rootDir, undo, tempPrefix, hook });
    if (unverified !== null && !unrestored.includes(unverified)) {
      unrestored.push(unverified);
    }
    return { status: 'Aborted', abort, unrestored };
  };

  for (let i = 0; i < changes.length; i += 1) {
    const entry = changes[i];
    const baseBytes = toBytes(entry.base);
    const nextBytes = toBytes(entry.next);
    if (baseBytes.equals(nextBytes)) {
      continue; // Skip no-ops cleanly
    }
    const res = await replaceOne({ rootDir, parts: parsed[i], entry, tempPrefix, hook });
    if (res.status === 'Published') {
      undo.push({ path: entry.path, base: entry.next, next: entry.base });
      committed.push(entry.path);
    } else if (res.status === 'NotAFile') {
      return abortWithRollback({ kind: 'NotAFile', path: entry.path });
    } else if (res.status === 'Stale') {
      return abortWithRollback({ kind: 'Stale', path: entry.path });
    } else if (res.status === 'Unpublished') {
      return abortWithRollback({ kind: 'WriteFailed', path: entry.path });
    } else if (res.status === 'PostPublishFailed') {
      if (res.state === 'Ours') {
        undo.push({ path: entry.path, base: entry.next, next: entry.base });
        return abortWithRollback({ kind: 'WriteFailed', path: entry.path }, null);
      }
      return abortWithRollback({ kind: 'WriteFailed', path: entry.path }, entry.path);
    } else {
      // FailedUncertain: inspect disk safely
      const safe = checkNoSymlinkUnder(rootDir, parsed[i]);
      let unverified = entry.path;
      if (safe.ok) {
        try {
          const cur = fs.readFileSync(safe.fullPath);
          if (cur.equals(baseBytes)) {
            unverified = null;
          } else if (cur.equals(nextBytes)) {
            undo.push({ path: entry.path, base: entry.next, next: entry.base });
            unverified = null;
          }
        } catch { /* keep unverified */ }
      }
      return abortWithRollback({ kind: 'WriteFailed', path: entry.path }, unverified);
    }
  }

  return { status: 'Applied', committed };
}

// ---------------------------------------------------------------------------
// Closed rule allowlist & test-assertion modification guard
// ---------------------------------------------------------------------------

const TEST_ASSERTION_PATTERN = /\b(?:assert|assert\.\w+|assertProved|assertOk|assertViolated|assertAllBreak|expect\s*\(|strictEqual|deepStrictEqual|notStrictEqual|throws|rejects)\b/;
const TEST_FILE_PATTERN = /(?:^|\/)(?:test_[^/]+|[^/]+\.(?:test|spec)\.[^/]+)$/i;

function computeOverlayDigest(overlayMap) {
  const h = crypto.createHash('sha256');
  h.update('blood.fixpoint.state.v1\0');
  const keys = Array.from(overlayMap.keys()).sort();
  for (const k of keys) {
    const kb = Buffer.from(k, 'utf8');
    const vb = Buffer.from(overlayMap.get(k), 'utf8');
    const lenBuf = Buffer.allocUnsafe(8);
    lenBuf.writeUInt32BE(kb.length, 0);
    lenBuf.writeUInt32BE(vb.length, 4);
    h.update(lenBuf);
    h.update(kb);
    h.update(vb);
  }
  return h.digest('hex');
}

export async function runFixpoint({
  rootDir,
  targets,
  rules,
  validateOverlay,
  maxPasses = MAX_FIX_PASSES,
  dryRun = false,
  hook = null,
  allowedPaths = null,
}) {
  if (!Array.isArray(rules)) {
    throw new TypeError('runFixpoint requires rules array');
  }
  for (const rule of rules) {
    if (!rule || rule.safeAutoFix !== true) {
      throw new Error(`Rule '${rule?.id ?? '<unnamed>'}' is not on the closed safeAutoFix allowlist (safeAutoFix === true required)`);
    }
  }

  const allowSet = allowedPaths ? new Set(allowedPaths) : null;
  const seenTargets = new Set();
  const baseTexts = new Map();
  const observed = new Map();
  const overlay = new Map();

  for (const relPath of targets) {
    const checked = checkEditPath(relPath);
    if (!checked.ok) {
      return {
        status: 'path_denied',
        path: relPath,
        code: checked.code,
        reason: checked.reason,
        committed: [],
        passes: 0,
      };
    }
    if (seenTargets.has(relPath)) {
      return {
        status: 'path_denied',
        path: relPath,
        code: 'DuplicatePath',
        reason: 'duplicate target path',
        committed: [],
        passes: 0,
      };
    }
    if (allowSet !== null && !allowSet.has(relPath)) {
      throw new Error(`Target path '${relPath}' is outside the closed allowlist`);
    }
    seenTargets.add(relPath);

    const safe = checkNoSymlinkUnder(rootDir, checked.parts);
    if (!safe.ok) {
      return {
        status: 'path_denied',
        path: relPath,
        code: 'NotAFile',
        reason: safe.reason,
        committed: [],
        passes: 0,
      };
    }
    const rawBytes = fs.readFileSync(safe.fullPath);
    const text = rawBytes.toString('utf8');
    baseTexts.set(relPath, text);
    observed.set(relPath, sha256Hex(rawBytes));
    overlay.set(relPath, text);
  }

  const seenStates = new Set([computeOverlayDigest(overlay)]);
  let passes = 0;
  let totalKept = 0;
  let totalDeferred = 0;
  let totalRejected = 0;
  let cycleDetected = false;
  let hitMaxPasses = false;

  for (let pass = 0; pass < maxPasses; pass += 1) {
    const nextOverlay = new Map(overlay);
    let passKept = 0;
    let passDeferred = 0;

    for (const relPath of targets) {
      const text = overlay.get(relPath);
      const candidates = [];
      for (const rule of rules) {
        if (Array.isArray(rule.allowedPaths) && !rule.allowedPaths.includes(relPath)) {
          continue;
        }
        const rawEdits = rule.plan(relPath, text) ?? [];
        for (const ed of rawEdits) {
          const targetPath = ed.path ?? relPath;
          if (targetPath !== relPath) {
            throw new Error(`Rule '${rule.id}' attempted cross-file edit to non-allowlisted path '${targetPath}'`);
          }
          if (allowSet !== null && !allowSet.has(targetPath)) {
            throw new Error(`Rule '${rule.id}' attempted to modify non-allowlisted path '${targetPath}'`);
          }
          if (Array.isArray(rule.allowedPaths) && !rule.allowedPaths.includes(targetPath)) {
            throw new Error(`Rule '${rule.id}' attempted to modify path outside its allowedPaths '${targetPath}'`);
          }
          // Guard against modifying test assertions
          if (Number.isInteger(ed.lo) && Number.isInteger(ed.hi) && ed.lo >= 0 && ed.hi <= text.length && ed.lo <= ed.hi) {
            const beforeSlice = text.slice(ed.lo, ed.hi);
            if (TEST_ASSERTION_PATTERN.test(beforeSlice) || TEST_FILE_PATTERN.test(relPath)) {
              throw new Error(`Rule '${rule.id}' attempted to modify test assertions in '${relPath}'`);
            }
          }
          candidates.push({
            lo: ed.lo,
            hi: ed.hi,
            after: ed.after,
            symbol: ed.symbol ?? rule.id ?? '',
            preserveEol: ed.preserveEol,
          });
        }
      }

      if (candidates.length === 0) continue;
      const { kept, deferred, rejected } = planFileEdits(text, candidates);
      totalRejected += rejected.length;
      passDeferred += deferred.length;
      totalDeferred += deferred.length;

      if (kept.length > 0) {
        const spliced = spliceEdits(text, kept);
        if (spliced !== text) {
          nextOverlay.set(relPath, spliced);
          passKept += kept.length;
          totalKept += kept.length;
        }
      }
    }

    if (passKept === 0) {
      break;
    }

    passes += 1;
    const nextDigest = computeOverlayDigest(nextOverlay);
    if (seenStates.has(nextDigest)) {
      cycleDetected = true;
      break;
    }
    seenStates.add(nextDigest);
    for (const [k, v] of nextOverlay.entries()) {
      overlay.set(k, v);
    }

    if (pass === maxPasses - 1) {
      hitMaxPasses = passDeferred > 0;
    }
  }

  if (cycleDetected) {
    return {
      status: 'cycle_detected',
      passes,
      totalKept,
      totalDeferred,
      totalRejected,
      observed,
      overlay,
      committed: [],
    };
  }

  // Validate overlay BEFORE any disk write!
  if (typeof validateOverlay === 'function') {
    const verdict = await validateOverlay(new Map(overlay));
    const ok = verdict === true || (verdict && typeof verdict === 'object' && verdict.ok === true);
    if (!ok) {
      return {
        status: 'validation_failed',
        detail: (verdict && typeof verdict === 'object' && verdict.detail) ? verdict.detail : 'overlay validation failed',
        passes,
        totalKept,
        totalDeferred,
        totalRejected,
        observed,
        overlay,
        committed: [],
      };
    }
  }

  const changes = [];
  for (const relPath of targets) {
    changes.push({
      path: relPath,
      base: baseTexts.get(relPath),
      next: overlay.get(relPath),
    });
  }

  if (dryRun) {
    return {
      status: 'dry_run',
      passes,
      hitMaxPasses,
      totalKept,
      totalDeferred,
      totalRejected,
      observed,
      overlay,
      changes,
      committed: [],
    };
  }

  const commitRes = await commitFileEdits({ rootDir, changes, hook });
  if (commitRes.status === 'Applied') {
    return {
      status: 'applied',
      passes,
      hitMaxPasses,
      totalKept,
      totalDeferred,
      totalRejected,
      observed,
      overlay,
      committed: commitRes.committed,
    };
  }

  return {
    status: 'commit_aborted',
    abort: commitRes.abort,
    unrestored: commitRes.unrestored,
    passes,
    hitMaxPasses,
    totalKept,
    totalDeferred,
    totalRejected,
    observed,
    overlay,
    committed: [],
  };
}
