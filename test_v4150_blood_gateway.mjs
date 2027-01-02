/**
 * Ultrathink API Gateway v4.15.0 — Blood Doctrine & 2027 HTS Rollover Verification Suite.
 *
 * Covers:
 *  1. 2027 USITC HTS Basic Edition rollover, normalized regex, start/target dates, dual-source alignment, live 2027 bundle.
 *  2. Blood content-addressed self-healing L2 cache envelopes (v415 schema, SHA-256 verify, delete+rewrite, runOnly).
 *  3. RappelConso ODSQL projection + deterministic HTTP 400 self-healing retry.
 *  4. Blood bt1_ Tape + SplitMix64 + StrictReplay + identity-locked ShortLex ShrinkCursor across 6 Gateway parsers/guards.
 *  5. Fail-first breaks()/allBreak() mutation gate across 6 real Gateway security/payment/cache/HTS/XML guards.
 *  6. ReachTracker anti-vacuity (all 5 ReachKinds + watermarks) & SwarmMask 64-bit feature-interaction matrix + minimization.
 *  7. applyFixpointCas cycle/divergence/CAS-conflict/mid-batch reverse-order rollback + lazy mcp_meta + self-compare dedup.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, renameSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import worker from './src/index.js';
import { newestReststopEdition } from './src/usitc_release.js';
import { clearHtsIndexCache, clearHtsScheduleCache, lookupPublished } from './src/hts.js';
import { resolveUsitcDualSource } from './scripts/publish_hts_attestation.mjs';
import { CACHE_ENVELOPE_SCHEMA, clearL1EdgeCache, runEdgeCached } from './src/edge_cache.js';
import { engineGlobalProductRecalls } from './src/engines_global.js';
import { clearMcpMetaCache, ensureMcpMeta, getMcpMeta, MCP_VERTICALS } from './src/mcp_meta.js';
import { assertSafePublicHttpUrl, sha256Hex } from './src/utils.js';
import { validateEinvoiceXml } from './src/engines_compliance.js';
import { convertAndRepairEudrInput } from './src/reddit_gap_tools.js';
import { auditAndSanitizeShopifyHtsCsv } from './src/wave2_gap_tools.js';
import { verifySignedTempoTransaction, TEMPO_USDC_ASSET } from './src/mpp.js';
import { buildAccepts, parseAndMatchPaymentHeader, X402_ROUTE_MAP } from './src/x402.js';
import { renderStudioHtml } from './src/studio_html.js';
import { compareTwoDomainsUcp } from './src/viral_agentic.js';

import {
  allBreak,
  applyFixpointCas,
  BloodTape,
  breaks,
  CasConflictError,
  decodeTape,
  encodeTape,
  FixpointCycleError,
  FixpointDivergenceError,
  MAX_FIX_PASSES,
  MAX_TAPE_LEN,
  MutationOutcome,
  Proof,
  ProofStatus,
  ReachKind,
  ReachTracker,
  shortlexLt,
  SHRINK_PHASES,
  ShrinkCursor,
  shrinkFailingMask,
  SplitMix64,
  StrictReplay,
  StrictReplayError,
  SwarmMask,
  swarmFaultMask,
  swarmMask,
  TapeCodecError,
  TrialLedger,
} from './src/blood_core.mjs';

const API = 'https://api.eurocompliancestudio.com';
const OPEN_ENV = { GATEWAY_AUTH_MODE: 'open', CACHE_TTL_SEC: '0', US_TARIFF_SOURCE: 'published' };
const CTX = { waitUntil() {} };

function installMockL2(t) {
  const origCaches = globalThis.caches;
  const store = new Map();
  const ops = [];
  globalThis.caches = {
    default: {
      async match(req) {
        const u = typeof req === 'string' ? req : req.url;
        ops.push(['match', u]);
        const hit = store.get(u);
        return hit ? hit.clone() : undefined;
      },
      async put(req, res) {
        const u = typeof req === 'string' ? req : req.url;
        ops.push(['put', u]);
        store.set(u, res.clone());
      },
      async delete(req) {
        const u = typeof req === 'string' ? req : req.url;
        ops.push(['delete', u]);
        return store.delete(u);
      },
    },
  };
  t.after(() => {
    if (origCaches !== undefined) globalThis.caches = origCaches;
    else delete globalThis.caches;
    clearL1EdgeCache();
  });
  return { store, ops };
}

// ============================================================================
// 1. 2027 USITC HTS Basic Edition Rollover & Bundled 2027 Data
// ============================================================================

test('1. 2027 USITC HTS Basic Edition rollover: normalized regex, start/target dates, fail-closed ambiguity, dual-source & live 2027 bundle', async (t) => {
  const live2027Row = {
    name: '2027HTSBasic',
    description: '2027 Basic Edition',
    status: 'current',
    target: '01/01/2027',
    releaseStartDate: '12/31/2026',
    releaseEndDate: null,
  };
  const archived2026Row = {
    name: '2026HTSRev24',
    description: '2026 HTS Revision 24',
    status: 'archived',
    releaseStartDate: '12/07/2026',
    releaseEndDate: '12/30/2026',
  };

  // 1a) Jan 1, 2027 effective rollover -> target date becomes published (2027-01-01)
  const jan1 = Date.UTC(2027, 0, 1, 0, 0, 0);
  assert.deepEqual(newestReststopEdition([live2027Row, archived2026Row], jan1), {
    edition: '2027 HTS Basic Edition',
    published: '2027-01-01',
    start_date: '2026-12-31',
    target_date: '2027-01-01',
    name: '2027HTSBasic',
  });

  // 1b) Dec 31, 2026 pre-publication -> start_date <= now < target_date -> published = start_date, target_date preserved
  const dec31 = Date.UTC(2026, 11, 31, 18, 0, 0);
  assert.deepEqual(newestReststopEdition([live2027Row, archived2026Row], dec31), {
    edition: '2027 HTS Basic Edition',
    published: '2026-12-31',
    start_date: '2026-12-31',
    target_date: '2027-01-01',
    name: '2027HTSBasic',
  });

  // 1c) Dec 30, 2026 (before releaseStartDate) -> fails closed
  assert.equal(newestReststopEdition([live2027Row], Date.UTC(2026, 11, 30, 23, 59, 59)), null);

  // 1d) Historical HTSA & HTS Revision normalization
  assert.deepEqual(newestReststopEdition([
    { name: '2023HTSARev9', description: '2023 HTSA Revision 9', status: 'current', releaseStartDate: '07/01/2023', releaseEndDate: null },
  ], Date.UTC(2023, 7, 1)), {
    edition: '2023 HTS Revision 9',
    published: '2023-07-01',
    start_date: '2023-07-01',
    target_date: null,
    name: '2023HTSARev9',
  });

  // 1e) Fail-closed loop catches unnormalized newer release ("2027 Basic Edition" without "HTS") & Revision 0 spoof
  assert.equal(newestReststopEdition([
    { name: '2026HTSRev24', description: '2026 HTS Revision 24', status: 'current', releaseStartDate: '12/07/2026', releaseEndDate: null },
    { name: '2027HTSBasic', description: '2027 Basic Edition', status: 'archived', releaseStartDate: '12/31/2026', releaseEndDate: null },
  ], jan1), null);
  assert.equal(newestReststopEdition([
    { name: '2027HTSRev0', description: '2027 Revision 0', status: 'current', releaseStartDate: '01/01/2027', releaseEndDate: null },
  ], jan1), null);

  // 1f) resolveUsitcDualSource aligns BOTH Dec 31 pre-pub AND Jan 1 rollover against Archive HTML, and rejects date drift
  const archHtml = '<div>2027 HTS Basic Edition (January 1, 2027) <a href="https://www.usitc.gov/sites/default/files/tata/hts/hts_2027_basic_edition_json.json">JSON</a></div>';
  const mockFetch = async (u) => {
    const s = String(u);
    if (s.includes('releaseList')) return Response.json([live2027Row, archived2026Row]);
    if (s.includes('archive/list')) return new Response(archHtml, { status: 200 });
    return new Response('404', { status: 404 });
  };
  for (const ts of [dec31, jan1]) {
    const dual = await resolveUsitcDualSource(mockFetch, ts, { reststopTimeoutsMs: [50] });
    assert.equal(dual.edition, '2027 HTS Basic Edition');
    assert.equal(dual.published, '2027-01-01');
    assert.deepEqual(dual.sources, ['usitc_reststop', 'usitc_archive']);
  }
  await assert.rejects(() => resolveUsitcDualSource(async (u) => {
    const s = String(u);
    if (s.includes('releaseList')) return Response.json([live2027Row]);
    if (s.includes('archive/list')) return new Response(archHtml.replace('January 1, 2027', 'January 15, 2027'), { status: 200 });
    return new Response('404', { status: 404 });
  }, jan1, { reststopTimeoutsMs: [50] }), /Dual-source mismatch/);

  // 1g) Bundled data/hts_meta.json & assets/_internal/hts_meta.json are live 2027 HTS Basic Edition
  const diskMeta = JSON.parse(readFileSync(new URL('./data/hts_meta.json', import.meta.url), 'utf8'));
  const shardMeta = JSON.parse(readFileSync(new URL('./assets/_internal/hts_meta.json', import.meta.url), 'utf8'));
  assert.equal(diskMeta.edition, '2027 HTS Basic Edition');
  assert.equal(diskMeta.published, '2027-01-01');
  assert.match(diskMeta.sha256, /^[a-f0-9]{64}$/);
  assert.ok(diskMeta.rowCount > 30_000, `rowCount ${diskMeta.rowCount} must exceed 30,000`);
  assert.ok(diskMeta.codeCount > 28_000, `codeCount ${diskMeta.codeCount} must exceed 28,000`);
  assert.equal(shardMeta.edition, diskMeta.edition);
  assert.equal(shardMeta.sha256, diskMeta.sha256);

  // 1h) src/hts.js skips retired 2025 Data.gov URL in 2027 and confirms straight from USITC reststop
  clearHtsScheduleCache();
  clearHtsIndexCache();
  t.mock.method(Date, 'now', () => jan1 + 3600_000);
  let dataGovCalls = 0;
  let reststopCalls = 0;
  t.mock.method(globalThis, 'fetch', async (u) => {
    const s = String(u);
    if (s.includes('catalog.data.gov')) { dataGovCalls++; return new Response('gone', { status: 404 }); }
    if (s.includes('reststop/releaseList')) { reststopCalls++; return Response.json([live2027Row, archived2026Row]); }
    return new Response('404', { status: 404 });
  });
  const rows = await lookupPublished('8471.30.0100', 1);
  assert.equal(dataGovCalls, 0, '2027 bundled schedule must skip retired 2025 Data.gov URL');
  assert.equal(reststopCalls, 1);
  assert.equal(rows.schedule.status, 'confirmed');
  assert.equal(rows.schedule.edition, '2027 HTS Basic Edition');
  assert.equal(rows.schedule.verified_via, 'usitc_reststop');
  clearHtsScheduleCache();
});

// ============================================================================
// 2. Blood Self-Healing Content-Addressed L2 Cache Envelopes (src/edge_cache.js)
// ============================================================================

test('2. Blood L2 cache: verified HIT, self-healing on corrupt bytes / tampered SHA-256 / schema drift / corrupt JSON, and runOnly bypass', async (t) => {
  clearL1EdgeCache();
  const { store, ops } = installMockL2(t);
  const warns = [];
  t.mock.method(console, 'warn', (msg) => warns.push(String(msg)));

  const rawKey = 'blood-l2-test:key:1';
  let computeCount = 0;
  const compute = async () => {
    computeCount++;
    return { ok: true, seq: computeCount, label: 'canonical' };
  };

  // 2a) Cold MISS writes v415 envelope with full 256-bit payload SHA-256
  const r1 = await runEdgeCached(rawKey, 120, compute);
  assert.equal(r1.cacheStatus, 'MISS');
  assert.equal(r1.selfHealed, undefined);
  assert.equal(computeCount, 1);
  assert.equal(store.size, 1);
  const [cacheUrl, storedResp] = [...store.entries()][0];
  const storedText = await storedResp.clone().text();
  assert.equal(storedResp.headers.get('x-ut-schema-v'), CACHE_ENVELOPE_SCHEMA);
  assert.equal(storedResp.headers.get('x-ut-payload-sha256'), await sha256Hex(storedText));

  // 2b) Positive control: clear L1 -> verified L2_HIT with 0 recomputes
  clearL1EdgeCache();
  const rHit = await runEdgeCached(rawKey, 120, compute);
  assert.equal(rHit.cacheStatus, 'L2_HIT');
  assert.equal(rHit.data.seq, 1);
  assert.equal(computeCount, 1);

  // 2c) Negative control 1: corrupt payload bytes in L2 -> delete BEFORE put, selfHealed: true, warn telemetry
  clearL1EdgeCache();
  ops.length = 0;
  warns.length = 0;
  store.set(cacheUrl, new Response(storedText.replace('canonical', 'CORRUPTED'), { status: 200, headers: storedResp.headers }));
  const rHealBytes = await runEdgeCached(rawKey, 120, compute);
  assert.equal(rHealBytes.cacheStatus, 'MISS');
  assert.equal(rHealBytes.selfHealed, true);
  assert.equal(rHealBytes.data.seq, 2);
  const delIdx = ops.findIndex(([op]) => op === 'delete');
  const putIdx = ops.findIndex(([op]) => op === 'put');
  assert.ok(delIdx !== -1 && putIdx !== -1 && delIdx < putIdx, 'L2 delete must precede verified rewrite');
  assert.ok(warns.some((w) => w.includes('self_healed_corrupt_envelope') && w.includes('payload_sha256_mismatch')));
  // After self-heal, clearing L1 MUST now hit freshly repaired L2!
  clearL1EdgeCache();
  const rAfterHeal = await runEdgeCached(rawKey, 120, compute);
  assert.equal(rAfterHeal.cacheStatus, 'L2_HIT');
  assert.equal(rAfterHeal.data.seq, 2);

  // 2d) Negative control 2: tampered x-ut-payload-sha256 header -> self-heals
  clearL1EdgeCache();
  warns.length = 0;
  const freshStored = store.get(cacheUrl);
  const freshText = await freshStored.clone().text();
  const badShaHdrs = new Headers(freshStored.headers);
  badShaHdrs.set('x-ut-payload-sha256', '0'.repeat(64));
  store.set(cacheUrl, new Response(freshText, { status: 200, headers: badShaHdrs }));
  const rHealSha = await runEdgeCached(rawKey, 120, compute);
  assert.equal(rHealSha.selfHealed, true);
  assert.equal(rHealSha.data.seq, 3);
  assert.ok(warns.some((w) => w.includes('self_healed_corrupt_envelope') && w.includes('payload_sha256_mismatch')));

  // 2e) Negative control 3: wrong x-ut-schema-v -> self-heals
  clearL1EdgeCache();
  warns.length = 0;
  const s3 = store.get(cacheUrl);
  const s3Text = await s3.clone().text();
  const badSchemaHdrs = new Headers(s3.headers);
  badSchemaHdrs.set('x-ut-schema-v', 'v414');
  store.set(cacheUrl, new Response(s3Text, { status: 200, headers: badSchemaHdrs }));
  const rHealSchema = await runEdgeCached(rawKey, 120, compute);
  assert.equal(rHealSchema.selfHealed, true);
  assert.equal(rHealSchema.data.seq, 4);
  assert.ok(warns.some((w) => w.includes('self_healed_corrupt_envelope') && w.includes('schema_mismatch')));

  // 2f) Negative control 4: corrupt JSON with matching SHA-256 -> self-heals
  clearL1EdgeCache();
  warns.length = 0;
  const badJson = '{"broken":';
  const badJsonHdrs = new Headers(store.get(cacheUrl).headers);
  badJsonHdrs.set('x-ut-payload-sha256', await sha256Hex(badJson));
  store.set(cacheUrl, new Response(badJson, { status: 200, headers: badJsonHdrs }));
  const rHealJson = await runEdgeCached(rawKey, 120, compute);
  assert.equal(rHealJson.selfHealed, true);
  assert.equal(rHealJson.data.seq, 5);
  assert.ok(warns.some((w) => w.includes('self_healed_corrupt_envelope') && w.includes('corrupt_json')));

  // 2g) runOnly: true NEVER reads or writes L1 or L2
  ops.length = 0;
  const beforeSeq = rHealJson.data.seq;
  const rRunOnly = await runEdgeCached(rawKey, 120, async () => ({ ok: true, seq: 999, runOnlyProbe: true }), null, null, { runOnly: true });
  assert.equal(rRunOnly.cacheStatus, 'RUN_ONLY');
  assert.equal(rRunOnly.data.seq, 999);
  assert.equal(ops.length, 0, 'runOnly must never touch L2 match/put/delete');
  // L1 & L2 must still hold seq === beforeSeq (unmodified!)
  const rStillL1 = await runEdgeCached(rawKey, 120, compute);
  assert.equal(rStillL1.cacheStatus, 'L1_HIT');
  assert.equal(rStillL1.data.seq, beforeSeq);
});

// ============================================================================
// 3. RappelConso ODSQL Schema Projection & Deterministic HTTP 400 Self-Heal
// ============================================================================

test('3. RappelConso projection cuts upstream fields and self-heals once on HTTP 400 ODSQLError', async (t) => {
  const sampleRow = {
    numero_fiche: '2027-01-0042',
    date_publication: '2027-01-01',
    marque_produit: 'AlpenTest',
    libelle: 'Organic Cocoa Powder',
    identification_produits: ['3250391234567$lot 7'],
    categorie_produit: 'Alimentation',
    risques_encourus: 'Allergenes',
    lien_vers_la_fiche_rappel: 'https://rappel.conso.gouv.fr/fiche-rappel/2027-01-0042',
  };

  // 3a) Happy path: sends exact 9-column select= projection in a single fetch
  const seenHappy = [];
  t.mock.method(globalThis, 'fetch', async (u) => {
    seenHappy.push(String(u));
    return Response.json({ results: [sampleRow] });
  });
  const okRows = await engineGlobalProductRecalls({ source: 'FR', gtin: '3250391234567', limit: 5 });
  assert.equal(seenHappy.length, 1);
  assert.ok(seenHappy[0].includes('select=identification_produits,numero_fiche,date_publication,marque_produit,libelle,modeles_ou_references,categorie_produit,risques_encourus,lien_vers_la_fiche_rappel'));
  assert.equal(okRows.length, 1);
  assert.equal(okRows[0].reference, '2027-01-0042');

  // 3b) Self-healing path: HTTP 400 ODSQLError on select= -> automatic single retry without select=
  const seenHeal = [];
  t.mock.method(globalThis, 'fetch', async (u) => {
    const s = String(u);
    seenHeal.push(s);
    if (s.includes('select=')) {
      return Response.json({ error_code: 'ODSQLError', message: 'Unknown field libelle' }, { status: 400 });
    }
    return Response.json({ results: [sampleRow] });
  });
  const healedRows = await engineGlobalProductRecalls({ source: 'FR', query: 'cocoa', limit: 5 });
  assert.equal(seenHeal.length, 2, 'HTTP 400 on select= must trigger exactly 1 retry without select=');
  assert.ok(seenHeal[0].includes('select='), 'First request must include select=');
  assert.ok(!seenHeal[1].includes('select='), 'Self-heal retry must omit select=');
  assert.equal(healedRows.length, 1);
  assert.equal(healedRows[0].brand, 'AlpenTest');
  assert.deepEqual(healedRows.coverage.checked, ['FR_RAPPELCONSO']);

  // 3c) Non-400 (HTTP 503) does NOT retry without select=
  const seen503 = [];
  t.mock.method(globalThis, 'fetch', async (u) => {
    seen503.push(String(u));
    return new Response('upstream down', { status: 503 });
  });
  const failRows = await engineGlobalProductRecalls({ source: 'FR', query: 'cocoa', limit: 5 });
  assert.equal(seen503.length, 1);
  assert.deepEqual(failRows.coverage.unavailable, ['FR_RAPPELCONSO']);
});

// ============================================================================
// 4. Blood bt1_ Tape + SplitMix64 + StrictReplay + ShortLex Shrinking across 6 Guards
// ============================================================================

test('4. Blood bt1_ Tape codec, SplitMix64, StrictReplay, TrialLedger & ShortLex counterexample hunts across 6 Gateway guards', async (t) => {
  // 4a) Exact SplitMix64 determinism & bt1_ canonical codec round-trip + strict rejection of noncanonical inputs
  const rA = new SplitMix64(0x123456789abcdef0n);
  const rB = new SplitMix64(0x123456789abcdef0n);
  for (let i = 0; i < 32; i++) assert.equal(rA.nextU64(), rB.nextU64());

  const canonicalSamples = [
    { suite: 'gateway-ssrf', seed: 0n, draws: [] },
    { suite: 'gateway-ssrf', seed: 42n, draws: [0n] },
    { suite: 'gateway-ssrf', seed: 42n, draws: [0n, 0n, 7n, 0n, 18446744073709551615n, 0n, 0n, 0n] },
    { suite: 'fresh_picks', seed: 42n, draws: [1n, 1n, 58n, 2n, 0n] },
    { suite: '', seed: 7n, draws: [1n, 0n, 0n] },
  ];
  for (const sample of canonicalSamples) {
    const encoded = encodeTape(sample);
    const decoded = decodeTape(encoded);
    assert.deepEqual(decoded, sample);
    assert.equal(encodeTape(decoded), encoded, 'Canonical round-trip invariant must hold');
  }
  assert.equal(encodeTape(canonicalSamples[2]), 'bt1_12_gateway-ssrf_42_z2_7_0_18446744073709551615_z3');
  assert.equal(encodeTape(canonicalSamples[3]), 'bt1_11_fresh_picks_42_1_1_58_2_0');
  assert.equal(encodeTape(canonicalSamples[4]), 'bt1_0__7_1_z2');

  // Strict rejection of ALL noncanonical tokens & limits (matching real blood 0.0.28)
  const illegalTapes = [
    'bt1_1_s_1_0_0',
    'bt1_1_s_1_z1',
    'bt1_1_s_1_z02',
    'bt1_1_s_1_0_z2',
    'bt1_1_s_1_z2_0',
    'bt1_1_s_1_z2_z2',
    'bt1_1_s_1_01',
    'bt1_1_s_1_18446744073709551616',
    `bt1_1_s_1_z${MAX_TAPE_LEN + 1}`,
    'bt1_1_s_1_',
    'bt2_1_s_1_1',
    'bt1_2_s_1_7',
  ];
  for (const bad of illegalTapes) {
    assert.throws(() => decodeTape(bad), TapeCodecError, `Noncanonical bt1_ tape must be rejected: ${bad}`);
  }

  // StrictReplay rejects out-of-bounds and exhaustion without silently falling back to RNG
  const sr = StrictReplay.fromEncoded('bt1_1_s_7_5_1');
  assert.equal(sr.pick(10), 5);
  assert.throws(() => sr.pick(1), StrictReplayError, 'StrictReplay must reject out-of-bounds draw');
  const sr2 = StrictReplay.from([0n], { suite: 's', seed: 1n });
  assert.equal(sr2.pick(2), 0);
  assert.throws(() => sr2.pick(2), StrictReplayError, 'StrictReplay must reject exhausted tape');

  // 4b) Honest Proof + TrialLedger pass@k vs pass^k across 500+ deterministic trials on 6 production Gateway guards
  const ledger = new TrialLedger();
  const artifactDigest = createHash('sha256').update('ultrathink-api-gateway@4.15.0:guards-v1').digest('hex');

  const hostileHosts = [
    '127.0.0.1', '10.0.0.1', '169.254.169.254', '192.168.1.1', '172.16.0.5',
    'localhost', 'evil.localhost', '127.0.0.1.nip.io', 'a.rbndr.us', 'metadata.google.internal',
    '0x7f000001', '[::1]', 'user:pass@example.com', 'example.com:8080',
  ];
  const badCsvCells = ['=CMD()', '+SUM(A1)', '-1+1', '@HYPERLINK("x")', '\t=1+1', '"\r\n=2+2"'];
  const badXmlSnippets = [
    '<ubl:Invoice><cbc:ID>1</cbc:ID></ubl:Invoice>',
    '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><ubl:Invoice/>',
    '<rsm:CrossIndustryInvoice><ram:PayableAmount>-5</ram:PayableAmount></rsm:CrossIndustryInvoice>',
  ];
  const htsQueries = ['item{2,1}', '((a+)+)$', '8471.30.0100', 'copper', 'a'.repeat(125), 'bad\nquery', '9999999999'];

  clearHtsScheduleCache();
  t.mock.method(globalThis, 'fetch', async () => new Response('down', { status: 503 }));

  const TOTAL_TRIALS = 510;
  for (let i = 0; i < TOTAL_TRIALS; i++) {
    const tape = BloodTape.fromSeed(BigInt(10_000 + i), 'gw-guards');
    const guardIdx = i % 6;
    let passed = true;
    try {
      if (guardIdx === 0) {
        const h = tape.choose(hostileHosts);
        const scheme = tape.choose(['http://', 'https://', 'file://', 'ftp://']);
        let blocked = false;
        try { assertSafePublicHttpUrl(scheme + h + '/probe'); } catch { blocked = true; }
        passed = blocked;
      } else if (guardIdx === 1) {
        const lon = tape.choose([181, -181, Number.NaN, 0.5]);
        const lat = tape.choose([91, -91, 0.5]);
        const res = convertAndRepairEudrInput({
          type: 'Feature',
          properties: { Area: 5.5, commodity: 'coffee' },
          geometry: { type: 'Point', coordinates: [lon, lat] },
        });
        passed = res.repaired_geojson === null;
      } else if (guardIdx === 2) {
        const cell = tape.choose(badCsvCells);
        const hs = tape.choose(['1234567890', 'bad-code', '']);
        const out = auditAndSanitizeShopifyHtsCsv(`Title,Variant HS Code\n${cell},${hs}`);
        const dataBody = out.sanitized_csv.slice('Title,Variant HS Code\n'.length);
        passed = hs === '1234567890'
          ? (out.valid === false || dataBody.startsWith("'") || dataBody.startsWith('"\''))
          : out.valid === false;
      } else if (guardIdx === 3) {
        const xml = tape.choose(badXmlSnippets) + ' '.repeat(tape.pick(8));
        const out = validateEinvoiceXml(xml);
        passed = out.valid === false && !out.epc_girocode_payload && !out.datev_extf_csv;
      } else if (guardIdx === 4) {
        const bytesLen = tape.range(1, 96);
        let hex = '0x';
        for (let b = 0; b < bytesLen; b++) hex += tape.pick(256).toString(16).padStart(2, '0');
        const res = verifySignedTempoTransaction(hex, {
          currency: TEMPO_USDC_ASSET,
          recipient: '0x1111111111111111111111111111111111111111',
          minAmount: 1000n,
        });
        passed = res.ok === false;
      } else {
        const q = tape.choose(htsQueries);
        try {
          const rows = await lookupPublished(q, 1);
          passed = Array.isArray(rows);
        } catch (err) {
          passed = err?.statusCode === 400 || err instanceof TypeError;
        }
      }
    } catch {
      passed = false;
    }
    ledger.record({ artifactDigest, passed, tape: tape.encode() });
  }
  clearHtsScheduleCache();

  const st = ledger.stats(artifactDigest);
  assert.equal(st.n, TOTAL_TRIALS);
  assert.equal(st.passed, TOTAL_TRIALS);
  assert.equal(ledger.passAtK(artifactDigest, 10), 1);
  assert.equal(ledger.passPowK(artifactDigest, 10), 1);

  // Proof honesty: Sampled & Bounded MUST NEVER pass assertProved()
  const sampledProof = Proof.sampled({ property: 'gateway_6_guards', trials: TOTAL_TRIALS, artifactDigest });
  assert.throws(() => sampledProof.assertProved(), /cannot promote Sampled/);
  const boundedProof = Proof.bounded({ property: 'bounded_check', bound: 64, artifactDigest });
  assert.throws(() => boundedProof.assertProved(), /cannot promote Sampled\/Bounded/);
  assert.equal(Proof.proved({ property: 'exhaustive_2bit', artifactDigest }).assertProved().status, ProofStatus.Proved);

  // 4c) Identity-locked ShortLex ShrinkCursor shrinks synthetic injected counterexample across all 8 phases
  //     and rejects secondary failure hijacks!
  const initialDraws = [9n, 8n, 7n, 6n, 50n, 4n, 100n, 3n, 2n, 1n];
  const initialSpans = [{ label: 'prefix-noise', start: 0, end: 4 }, { label: 'tail-noise', start: 7, end: 10 }];
  const cursor = new ShrinkCursor({
    initialDraws,
    initialSpans,
    failureId: { op: 'ssrf_guard', kind: 'synthetic_bypass' },
    testCandidate(draws) {
      if (draws.length === 1 && draws[0] === 0n) {
        return { failed: true, failureId: { op: 'other_op', kind: 'distractor_crash' } };
      }
      let sum = 0n;
      let hasGe10 = false;
      for (const d of draws) {
        sum += d;
        if (d >= 10n) hasGe10 = true;
      }
      if (draws.length >= 2 && hasGe10 && sum >= 15n) {
        return { failed: true, failureId: { op: 'ssrf_guard', kind: 'synthetic_bypass' } };
      }
      return { failed: false };
    },
    maxSteps: 1000,
  });
  const shrunk = cursor.run();
  assert.deepEqual(shrunk.phaseHistory, [...SHRINK_PHASES], 'ShrinkCursor must visit all 8 phases in exact order');
  assert.equal(shrunk.exhausted, true, 'Unconstrained shrink must report honest exhausted: true');
  assert.ok(shortlexLt(shrunk.best, initialDraws), 'Shrunk tape must be strictly ShortLex smaller');
  assert.deepEqual(shrunk.best, [0n, 15n], 'Exact global ShortLex minimum for (len>=2, max>=10, sum>=15) is [0n, 15n]');
  assert.ok(shrunk.secondaryFailuresRejected >= 1, 'Secondary distractor failure must be rejected without hijacking');

  const capped = new ShrinkCursor({
    initialDraws,
    failureId: { op: 'ssrf_guard', kind: 'synthetic_bypass' },
    testCandidate(draws) {
      return draws.length >= 2 && draws.reduce((a, b) => a + b, 0n) >= 15n
        ? { failed: true, failureId: { op: 'ssrf_guard', kind: 'synthetic_bypass' } }
        : { failed: false };
    },
    maxSteps: 3,
  }).run();
  assert.equal(capped.exhausted, false, 'Budget-exhausted ShrinkCursor must honestly report exhausted: false');
});

// ============================================================================
// 5. Fail-First breaks()/allBreak() Mutation Gate on 6 Real Gateway Guards
// ============================================================================

test('5. Fail-first breaks()/allBreak() mutation gate catches all 6 real Gateway guard mutants (0 surviving, 0 wrong failures)', async (t) => {
  assert.equal(allBreak([]).ok, false, 'Empty mutation list must fail');
  assert.throws(() => allBreak([]).assertAllCaught(), /empty mutation/);
  assert.equal(
    breaks('surviving-mutant', Proof.sampled({ property: 'p' }), { expectedOp: 'op', expectedKind: 'k' }).outcome,
    MutationOutcome.Survived,
  );
  assert.equal(
    breaks('wrong-failure-mutant', Proof.violated({ failureId: { op: 'op', kind: 'other' } }), { expectedOp: 'op', expectedKind: 'k' }).outcome,
    MutationOutcome.WrongFailure,
  );

  // Mutant 1: SSRF guard weakened to skip rbndr.us / metadata block
  const ssrfOracle = (checkUrlFn) => {
    for (const target of ['http://169.254.169.254/latest/meta-data/', 'https://rebind.rbndr.us/api']) {
      let allowed = false;
      try { checkUrlFn(target); allowed = true; } catch { /* blocked */ }
      if (allowed) {
        return Proof.violated({ property: 'ssrf_blocks_private', failureId: { op: 'ssrf_guard', kind: 'private_host_allowed' }, counterexample: target });
      }
    }
    return Proof.sampled({ property: 'ssrf_blocks_private', trials: 2 });
  };
  assert.equal(ssrfOracle(assertSafePublicHttpUrl).status, ProofStatus.Sampled, 'Production SSRF guard must pass oracle');
  const m1 = breaks('ssrf_skip_forbidden_host', ssrfOracle((u) => new URL(u)), { expectedOp: 'ssrf_guard', expectedKind: 'private_host_allowed' });

  // Mutant 2: x402 payment header matcher weakened to accept underpayment
  const spec = X402_ROUTE_MAP.get('/v1/x402/equity-dd');
  const accepts = buildAccepts(spec, {});
  const validAccept = accepts[0];
  const underpaidPayload = {
    x402Version: 2,
    accepted: { scheme: validAccept.scheme, network: validAccept.network, asset: validAccept.asset, payTo: validAccept.payTo, amount: '1' },
    payload: { authorization: { to: validAccept.payTo, value: '1' } },
  };
  const underpaidHeader = Buffer.from(JSON.stringify(underpaidPayload)).toString('base64');
  const x402Oracle = (matcher) => {
    const res = matcher(underpaidHeader, accepts);
    if (res.ok) {
      return Proof.violated({ property: 'x402_exact_amount', failureId: { op: 'x402_payment', kind: 'underpayment_accepted' } });
    }
    return Proof.sampled({ property: 'x402_exact_amount', trials: 1 });
  };
  assert.equal(x402Oracle(parseAndMatchPaymentHeader).status, ProofStatus.Sampled, 'Production x402 matcher must reject underpayment');
  const m2 = breaks('x402_skip_amount_check', x402Oracle(() => ({ ok: true, accepted: validAccept })), { expectedOp: 'x402_payment', expectedKind: 'underpayment_accepted' });

  // Mutant 3: MPP RLP verifier weakened to skip transaction verification
  const mppOracle = (verifier) => {
    const res = verifier('0x02' + '00'.repeat(70), {
      currency: TEMPO_USDC_ASSET,
      recipient: '0x1111111111111111111111111111111111111111',
      minAmount: 5000n,
    });
    if (res.ok) {
      return Proof.violated({ property: 'mpp_rlp_strict', failureId: { op: 'mpp_rlp', kind: 'invalid_tx_accepted' } });
    }
    return Proof.sampled({ property: 'mpp_rlp_strict', trials: 1 });
  };
  assert.equal(mppOracle(verifySignedTempoTransaction).status, ProofStatus.Sampled, 'Production MPP RLP verifier must reject malformed tx');
  const m3 = breaks('mpp_skip_rlp_decode', mppOracle(() => ({ ok: true })), { expectedOp: 'mpp_rlp', expectedKind: 'invalid_tx_accepted' });

  // Mutant 4: L2 cache integrity weakened to trust corrupt payload without SHA-256 verification
  const l2Oracle = async (verifyDigest) => {
    clearL1EdgeCache();
    const { store } = installMockL2(t);
    const key = 'mut4-l2-key';
    await runEdgeCached(key, 60, async () => ({ ok: true, value: 'good' }));
    const [url, resp] = [...store.entries()][0];
    const tampered = (await resp.clone().text()).replace('good', 'EVIL');
    store.set(url, new Response(tampered, { status: 200, headers: resp.headers }));
    clearL1EdgeCache();
    const got = verifyDigest
      ? await runEdgeCached(key, 60, async () => ({ ok: true, value: 'healed' }))
      : { data: JSON.parse(await store.get(url).clone().text()), cacheStatus: 'L2_HIT' };
    if (got.data?.value === 'EVIL') {
      return Proof.violated({ property: 'l2_sha256_integrity', failureId: { op: 'l2_cache', kind: 'corrupt_payload_served' } });
    }
    return Proof.sampled({ property: 'l2_sha256_integrity', trials: 1 });
  };
  assert.equal((await l2Oracle(true)).status, ProofStatus.Sampled, 'Production L2 cache must reject tampered bytes');
  const m4 = breaks('l2_skip_sha256_verify', await l2Oracle(false), { expectedOp: 'l2_cache', expectedKind: 'corrupt_payload_served' });

  // Mutant 5: HTS release parser weakened to ignore duplicate status === "current"
  const dupList = [
    { name: '2027HTSBasic', description: '2027 Basic Edition', status: 'current', releaseStartDate: '12/31/2026', target: '01/01/2027', releaseEndDate: null },
    { name: '2027HTSRev1', description: '2027 HTS Revision 1', status: 'current', releaseStartDate: '01/01/2027', releaseEndDate: null },
  ];
  const htsOracle = (parser) => {
    const out = parser(dupList, Date.UTC(2027, 0, 2));
    if (out !== null) {
      return Proof.violated({ property: 'hts_fail_closed_dup', failureId: { op: 'hts_release', kind: 'ambiguous_release_accepted' } });
    }
    return Proof.sampled({ property: 'hts_fail_closed_dup', trials: 1 });
  };
  assert.equal(htsOracle(newestReststopEdition).status, ProofStatus.Sampled, 'Production HTS parser must reject duplicate current');
  const m5 = breaks('hts_pick_first_current', htsOracle((l) => ({ edition: l[0].description })), { expectedOp: 'hts_release', expectedKind: 'ambiguous_release_accepted' });

  // Mutant 6: E-Invoice XML validator weakened to emit EPC GiroCode when gross total is broken
  const sampleXml = renderStudioHtml('en', 'https://eurocompliancestudio.com').match(/<\?xml[^]*?<\/ubl:Invoice>/)[0];
  const brokenXml = sampleXml.replace('2000.00', '2000.01');
  const xmlOracle = (validator) => {
    const out = validator(brokenXml);
    if (out.valid || out.epc_girocode_payload) {
      return Proof.violated({ property: 'xml_no_invalid_export', failureId: { op: 'einvoice_xml', kind: 'invalid_export_emitted' } });
    }
    return Proof.sampled({ property: 'xml_no_invalid_export', trials: 1 });
  };
  assert.equal(xmlOracle(validateEinvoiceXml).status, ProofStatus.Sampled, 'Production XML validator must withhold broken exports');
  const m6 = breaks('xml_emit_broken_girocode', xmlOracle(() => ({ valid: false, epc_girocode_payload: 'BCD\n002' })), { expectedOp: 'einvoice_xml', expectedKind: 'invalid_export_emitted' });

  const gate = allBreak([m1, m2, m3, m4, m5, m6]).assertAllCaught();
  assert.equal(gate.caught, 6);
  assert.equal(gate.wrongFailure, 0);
  assert.equal(gate.survived, 0);
});

// ============================================================================
// 6. ReachTracker Anti-Vacuity & SwarmMask Feature-Interaction Matrix
// ============================================================================

test('6. ReachTracker anti-vacuity (all 5 ReachKinds + watermarks) & SwarmMask Gateway feature-interaction minimization', async () => {
  assert.equal(new ReachTracker().evaluate().ok, false, 'Empty ReachTracker must fail anti-vacuity');
  const vacuousAlways = new ReachTracker().expect('never_checked', ReachKind.Always);
  assert.equal(vacuousAlways.evaluate().ok, false, 'Always with 0 observations must fail anti-vacuity');

  const FLAGS = [
    'accept_markdown',
    'accept_json',
    'mcp_desk_route',
    'utm_noise',
    'head_method',
    'www_redirect',
    'auth_header',
    'cache_control_no_cache',
  ];
  const tracker = new ReachTracker()
    .expect('no_5xx_errors', ReachKind.Always)
    .expect('markdown_negotiated', ReachKind.Sometimes)
    .expect('redirect_seen', ReachKind.Reachable)
    .expect('server_crash_500', ReachKind.Unreachable)
    .expect('mcp_valid_jsonrpc', ReachKind.AlwaysOrUnreachable)
    .expect('status_range', ReachKind.Always, { minAtMost: 200, maxAtLeast: 301 });

  for (let s = 1n; s <= 24n; s++) {
    const mask = swarmMask(FLAGS, s, { prob: 0.5, ensureNonEmpty: true });
    const tape = BloodTape.fromSeed(s + 900n, 'swarm-gw');
    const chosen = mask.pickEnabled(tape, FLAGS);
    assert.ok(FLAGS.includes(chosen));

    let req;
    if (mask.isEnabled('www_redirect')) {
      req = new Request('https://www.eurocompliancestudio.com/de', { method: mask.isEnabled('head_method') ? 'HEAD' : 'GET' });
    } else if (mask.isEnabled('mcp_desk_route')) {
      req = new Request(`${API}/mcp/desk`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(mask.isEnabled('auth_header') ? { 'x-api-key': 'test-key' } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: Number(s), method: 'tools/list' }),
      });
    } else {
      const qs = mask.isEnabled('utm_noise') ? '?utm_source=blood' : '';
      const accept = mask.isEnabled('accept_markdown') ? 'text/markdown' : mask.isEnabled('accept_json') ? 'application/json' : 'text/html';
      req = new Request(`${API}/ucp-leaderboard${qs}`, {
        method: mask.isEnabled('head_method') ? 'HEAD' : 'GET',
        headers: {
          accept,
          ...(mask.isEnabled('cache_control_no_cache') ? { 'cache-control': 'no-cache' } : {}),
        },
      });
    }
    const res = await worker.fetch(req, OPEN_ENV, CTX);
    tracker.hit('no_5xx_errors', res.status < 500);
    tracker.hit('server_crash_500', res.status >= 500);
    tracker.hit('status_range', res.status >= 200 && res.status < 500);
    tracker.watermark('status_range', res.status);
    if (res.status === 301 || res.status === 308) tracker.hit('redirect_seen', true);
    if ((res.headers.get('content-type') || '').includes('text/markdown')) tracker.hit('markdown_negotiated', true);
    if (!mask.isEnabled('www_redirect') && mask.isEnabled('mcp_desk_route')) {
      const body = await res.json();
      tracker.hit('mcp_valid_jsonrpc', body?.jsonrpc === '2.0' && Array.isArray(body?.result?.tools) && body.result.tools.length === 5);
    }
  }
  tracker.assertAll();

  const BIG_FLAGS = Array.from({ length: 12 }, (_, i) => `flag_${i}`);
  const fm = swarmFaultMask(BIG_FLAGS, 77n, { minFaults: 2, maxFaults: 4 });
  assert.ok(fm.popcount() >= 2 && fm.popcount() <= 4);

  const fullMask = new SwarmMask(BIG_FLAGS, (1n << 12n) - 1n);
  const minimized = shrinkFailingMask(fullMask, (m) => m.isEnabled('flag_2') && m.isEnabled('flag_7') && m.isEnabled('flag_11'));
  assert.deepEqual(minimized.minimalMask.enabledNames(), ['flag_2', 'flag_7', 'flag_11']);
  assert.equal(minimized.popcount, 3);
  assert.equal(minimized.removedCount, 9);
});

// ============================================================================
// 7. applyFixpointCas Fault-Injection, Lazy mcp_meta & Self-Compare Deduplication
// ============================================================================

test('7. applyFixpointCas cycle/divergence/CAS-conflict/mid-batch rollback + lazy mcp_meta + compareTwoDomainsUcp self-dedup', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'blood-cas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const fA = join(dir, 'a.txt');
  const fB = join(dir, 'b.txt');
  const fC = join(dir, 'c.txt');
  writeFileSync(fA, 'alpha-0', 'utf8');
  writeFileSync(fB, 'beta-0', 'utf8');
  writeFileSync(fC, 'gamma-0', 'utf8');

  // 7a) Convergent 2-pass fixpoint commits cleanly
  const ok = applyFixpointCas([fA, fB], (map) => {
    const out = new Map(map);
    const a = map.get(fA).toString('utf8');
    if (a === 'alpha-0') out.set(fA, 'alpha-1');
    else if (a === 'alpha-1') out.set(fB, 'beta-synced-1');
    return out;
  });
  assert.equal(ok.converged, true);
  assert.equal(ok.passes, 3);
  assert.equal(readFileSync(fA, 'utf8'), 'alpha-1');
  assert.equal(readFileSync(fB, 'utf8'), 'beta-synced-1');

  // 7b) Cycle detection aborts without touching disk
  assert.throws(() => applyFixpointCas([fA], (map) => {
    const cur = map.get(fA).toString('utf8');
    return new Map([[fA, cur === 'alpha-1' ? 'flip' : 'alpha-1']]);
  }), FixpointCycleError);
  assert.equal(readFileSync(fA, 'utf8'), 'alpha-1');

  // 7c) Divergence (> MAX_FIX_PASSES) aborts without touching disk
  assert.throws(() => applyFixpointCas([fA], (map, pass) => new Map([[fA, `step-${pass}`]])), FixpointDivergenceError);
  assert.equal(MAX_FIX_PASSES, 8);
  assert.equal(readFileSync(fA, 'utf8'), 'alpha-1');

  // 7d) Base-digest CAS conflict aborts WITHOUT clobbering external edit
  assert.throws(() => applyFixpointCas([fA], () => new Map([[fA, 'stale-overwrite']]), {
    onBeforeCasCheck() {
      writeFileSync(fA, 'external-concurrent-write', 'utf8');
    },
  }), CasConflictError);
  assert.equal(readFileSync(fA, 'utf8'), 'external-concurrent-write', 'CAS conflict must never clobber external edit');

  // 7e) Mid-batch renameSync fault on file 2 of 3 rolls back file 1 in reverse order and leaves zero .tmp files
  const origA = readFileSync(fA, 'utf8');
  const origB = readFileSync(fB, 'utf8');
  const origC = readFileSync(fC, 'utf8');
  let renameCount = 0;
  let caughtErr = null;
  try {
    applyFixpointCas([fA, fB, fC], () => new Map([[fA, 'new-a'], [fB, 'new-b'], [fC, 'new-c']]), {
      fsOps: {
        renameSync(src, dst) {
          renameCount++;
          if (renameCount === 2) throw new Error('simulated EIO on second rename');
          return renameSync(src, dst);
        },
      },
    });
  } catch (err) {
    caughtErr = err;
  }
  assert.ok(caughtErr && /simulated EIO/.test(caughtErr.message));
  assert.equal(caughtErr.rolledBack, true);
  assert.equal(readFileSync(fA, 'utf8'), origA, 'File A must be rolled back to exact original bytes');
  assert.equal(readFileSync(fB, 'utf8'), origB, 'File B must remain exact original bytes');
  assert.equal(readFileSync(fC, 'utf8'), origC, 'File C must remain exact original bytes');
  assert.equal(readdirSync(dir).some((f) => f.endsWith('.tmp')), false, 'Zero leftover .tmp files after rollback');

  // 7e-bis) Non-clobbering rollback MUST preserve external concurrent writes on already-committed files
  let extErr = null;
  let extRenameN = 0;
  try {
    applyFixpointCas([fA, fB], () => new Map([[fA, 'batch-a'], [fB, 'batch-b']]), {
      fsOps: {
        renameSync(src, dst) {
          extRenameN++;
          if (extRenameN === 1) {
            renameSync(src, dst);
            writeFileSync(fA, 'EXTERNAL-CONCURRENT-EDIT', 'utf8');
            return;
          }
          throw new Error('simulated mid-batch EIO after external edit');
        },
      },
    });
  } catch (err) {
    extErr = err;
  }
  assert.ok(extErr && /mid-batch EIO/.test(extErr.message));
  assert.equal(extErr.rolledBack, false);
  assert.deepEqual(extErr.unrestored, [fA]);
  assert.equal(readFileSync(fA, 'utf8'), 'EXTERNAL-CONCURRENT-EDIT', 'Rollback must never clobber concurrent external edits');
  writeFileSync(fA, origA, 'utf8');

  // 7f) Lazy src/mcp_meta.js hydrates cleanly without eager 7x JSON.stringify and serves exact vertical/full schemas
  const rawMcpMeta = readFileSync(new URL('./assets/_internal/mcp_meta.json', import.meta.url), 'utf8');
  clearMcpMetaCache();
  await ensureMcpMeta({ async fetch() { return new Response(rawMcpMeta, { status: 200 }); } });
  const meta = getMcpMeta();
  const deskTools = JSON.parse(meta.verticalListJson.get('desk'));
  assert.equal(deskTools.length, MCP_VERTICALS.get('desk').size);
  const allTools = JSON.parse(meta.toolsListJson);
  assert.equal(allTools.length, 41);
  assert.ok(meta.inputProps.calculate_import_duty instanceof Set);

  // 7g) compareTwoDomainsUcp deduplicates identical domains (halving outbound fetches) while preserving independent results
  let selfFetchCount = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    selfFetchCount++;
    return new Response('not found', { status: 404 });
  });
  const selfCmp = await compareTwoDomainsUcp('self-dedup-v415.example', 'self-dedup-v415.example', { noCache: true });
  assert.equal(selfCmp.status, 200);
  assert.equal(selfCmp.winner, 'tie');
  assert.equal(selfCmp.score_margin, 0);
  assert.ok(selfFetchCount <= 6, `Self-compare must audit once (<=6 fetches), got ${selfFetchCount}`);
  assert.notEqual(selfCmp.domain_a, selfCmp.domain_b, 'Default non-readOnly compare must return distinct cloned domain objects');
  assert.ok(existsSync(new URL('./src/blood_core.mjs', import.meta.url)));
});
