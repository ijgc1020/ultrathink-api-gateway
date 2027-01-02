import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import worker from './src/index.js';
import { auditEuSiteCompliance } from './src/engines_compliance.js';
import { engineBiotech, engineGoogleNews } from './src/engines_core.js';
import { clearKalshiCache, clearTokenBackoff, enginePredictionEdge, engineTokenVerdict } from './src/engines_agent_desk.js';
import { auditUcpAndAgenticCommerce } from './src/engines_ucp.js';
import { engineGlobalProductRecalls } from './src/engines_global.js';
import { clearEdgeMemo } from './src/ssr_kit.js';
import { clearL1EdgeCache, runEdgeCached } from './src/edge_cache.js';
import { readNewsItems, validNewsWindow } from './src/news.js';
import { fetchText, readBoundedText, sha256Hex, stripTemplateKeepingScripts } from './src/utils.js';
import { clearHtsScheduleCache, lookupPublished } from './src/hts.js';
import { newestReststopEdition } from './src/usitc_release.js';

const API = 'https://api.eurocompliancestudio.com';
const SITE = 'https://eurocompliancestudio.com';
const OPEN_ENV = { GATEWAY_AUTH_MODE: 'open', CACHE_TTL_SEC: '180' };
const CTX = { waitUntil() {} };

function installMockCaches(t) {
  const store = new Map();
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      default: {
        async match(req) {
          const hit = store.get(typeof req === 'string' ? req : req.url);
          return hit ? hit.clone() : undefined;
        },
        async put(req, res) {
          store.set(typeof req === 'string' ? req : req.url, res.clone());
        },
      },
    },
  });
  t.after(() => {
    if (prev) Object.defineProperty(globalThis, 'caches', prev);
    else delete globalThis.caches;
    clearL1EdgeCache();
    clearEdgeMemo();
  });
  return store;
}

// ============================================================================
// 1. [P0] EU DSGVO/TDDDG tracker & Google Fonts false-negative regression fix
// ============================================================================
test('v4.13.0 Fix 1: auditEuSiteCompliance detects <script>/<style> trackers & Google Fonts while ignoring comments & <template>', async (t) => {
  const trackedHtml = `<!doctype html><html lang="de"><head>
    <style>@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap");</style>
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST123"></script>
    <script>!function(f,b,e,v,n,t,s){s.src="https://connect.facebook.net/en_US/fbevents.js";}(window,document);</script>
    <script>(function(){var r="https://static.hotjar.com/c/hotjar-1.js";})();</script>
    <script src="https://analytics.tiktok.com/i18n/pixel/events.js"></script>
  </head><body><main><h1>Shop</h1><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/barrierefreiheit">Barrierefreiheit</a></main></body></html>`;

  const commentedAndTemplateHtml = `<!doctype html><html lang="de"><head>
    <!-- <script async src="https://www.googletagmanager.com/gtag/js?id=G-OLD"></script>
         <style>@import url("https://fonts.googleapis.com/css2?family=Roboto");</style> -->
    <template><script src="https://connect.facebook.net/en_US/fbevents.js"></script><link href="https://fonts.gstatic.com/s/inter.woff2"></template>
    <script>const snippet = "<input type='text'>";</script>
  </head><body><main><h1>Clean Site</h1><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/barrierefreiheit">Barrierefreiheit</a></main></body></html>`;

  let bodyToServe = trackedHtml;
  const fetchedPaths = [];
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') {
      const data = u.searchParams.get('name')?.startsWith('_dmarc.') ? '"v=DMARC1; p=reject"' : '"v=spf1 -all"';
      return Response.json({ Status: 0, Answer: [{ type: 16, data }] });
    }
    fetchedPaths.push(u.pathname);
    if (u.pathname === '/') return new Response(bodyToServe, { status: 200, headers: { 'content-type': 'text/html' } });
    if (u.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { status: 200, headers: { 'content-type': 'text/plain' } });
    if (u.pathname === '/llms.txt') return new Response('# Site\n\n> Summary.\n\n## Links\n- [Home](https://tracker-test.example/)\n', { status: 200, headers: { 'content-type': 'text/plain' } });
    return new Response('missing', { status: 404 });
  });

  // Positive control: trackers & @import Google Fonts inside <script>/<style> MUST be detected
  const bad = await auditEuSiteCompliance('https://tracker-test.example/');
  assert.equal(bad.dsgvo_privacy.remote_google_fonts_detected, true, '@import fonts.googleapis.com inside <style> must be detected');
  assert.deepEqual(
    bad.dsgvo_privacy.html_trackers_detected.sort(),
    ['Google Analytics / GTM', 'Hotjar', 'Meta Pixel', 'TikTok Pixel'],
    'GTM, Meta Pixel, Hotjar, and TikTok inside <script> must all be detected',
  );
  assert.ok(bad.compliance_score <= 73, `Expected >=27 penalty for fonts+trackers, got score=${bad.compliance_score}`);
  // Legal links were already in HTML -> 0 wasted /impressum, /datenschutz, /barrierefreiheit fetches!
  assert.ok(!fetchedPaths.includes('/impressum'), 'Must skip /impressum fetch when link exists in HTML');
  assert.ok(!fetchedPaths.includes('/datenschutz'), 'Must skip /datenschutz fetch when link exists in HTML');
  assert.ok(!fetchedPaths.includes('/barrierefreiheit'), 'Must skip /barrierefreiheit fetch when link exists in HTML');

  // Negative control: commented-out and <template>-wrapped trackers/fonts MUST NOT false-positive,
  // and <script>"<input>"</script> MUST NOT inflate inputs_missing_label
  bodyToServe = commentedAndTemplateHtml;
  const clean = await auditEuSiteCompliance('https://tracker-test.example/');
  assert.equal(clean.dsgvo_privacy.remote_google_fonts_detected, false, 'Commented/<template> Google Fonts must not false-positive');
  assert.deepEqual(clean.dsgvo_privacy.html_trackers_detected, [], 'Commented/<template> trackers must not false-positive');
  assert.equal(clean.bfsg_accessibility.inputs_missing_label, 0, '<input> string inside <script> must not count as missing label');
  assert.equal(clean.compliance_score, 100);

  // Own homepage must have zero false positives
  const selfRes = await worker.fetch(new Request(`${API}/v1/eu-site-compliance?url=https://eurocompliancestudio.com/`), OPEN_ENV, CTX);
  assert.equal(selfRes.status, 200);
  const selfBody = await selfRes.json();
  assert.equal(selfBody.data[0].dsgvo_privacy.remote_google_fonts_detected, false);
  assert.deepEqual(selfBody.data[0].dsgvo_privacy.html_trackers_detected, []);
});

// ============================================================================
// 2. [P0] /v1/biotech-catalysts exact &fields= projection + limit=50
// ============================================================================
test('v4.13.0 Fix 2: engineBiotech requests exact narrow fields projection and handles limit=50 cleanly', async (t) => {
  let seenUrl = '';
  t.mock.method(globalThis, 'fetch', async (raw) => {
    seenUrl = String(raw);
    const studies = Array.from({ length: 50 }, (_, i) => ({
      protocolSection: {
        identificationModule: { nctId: `NCT${String(70000000 + i)}`, briefTitle: `Phase 3 Trial #${i}` },
        statusModule: { overallStatus: 'RECRUITING', primaryCompletionDateStruct: { date: '2027-08' } },
        sponsorCollaboratorsModule: { leadSponsor: { name: `BioCorp ${i}` } },
        conditionsModule: { conditions: ['Oncology'] },
      },
    }));
    return Response.json({ studies, nextPageToken: 'tok-2' });
  });

  const rows = await engineBiotech({ condition: 'oncology', limit: 50 });
  assert.equal(rows.length, 50);
  const parsed = new URL(seenUrl);
  assert.equal(parsed.origin + parsed.pathname, 'https://clinicaltrials.gov/api/v2/studies');
  assert.equal(parsed.searchParams.get('pageSize'), '50');
  assert.equal(parsed.searchParams.get('fields'), 'NCTId,BriefTitle,LeadSponsorName,OverallStatus,PrimaryCompletionDate,Condition');
  assert.deepEqual(rows[0], {
    nct_id: 'NCT70000000',
    title: 'Phase 3 Trial #0',
    sponsor: 'BioCorp 0',
    status: 'RECRUITING',
    primary_completion_date: '2027-08',
    conditions: ['Oncology'],
  });
});

// ============================================================================
// 3. [P0] Google News gzip/UA, cfCacheTtl decompressed length, utm/case, clock skew & RSS fast path
// ============================================================================
test('v4.13.0 Fix 3: Google News retry/UA/no-identity, cfCacheTtl decompressed Content-Length, utm_*/case sharing, 60s skew & RSS parser', async (t) => {
  clearL1EdgeCache();

  // 3a) fetchText with cfCacheTtl > 0 tolerates decompressed Content-Length growth (no Content-Encoding header),
  //     while still failing closed on truncated responses (total < cl), content-range, and cf-mitigated.
  const expanded = JSON.stringify({ ok: true, payload: 'x'.repeat(500) });
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    if (u.includes('expanded')) return new Response(expanded, { status: 200, headers: { 'content-length': '60' } });
    if (u.includes('truncated')) return new Response('short', { status: 200, headers: { 'content-length': '500' } });
    if (u.includes('ranged')) return new Response(expanded, { status: 200, headers: { 'content-range': 'bytes 0-10/100' } });
    if (u.includes('challenged')) return new Response(expanded, { status: 200, headers: { 'cf-mitigated': 'challenge' } });
    return new Response('missing', { status: 404 });
  });
  const okExp = await fetchText('https://example.org/expanded', { cfCacheTtl: 180, requireFull200: true, retries: 0 });
  assert.equal(okExp.ok, true, 'cfCacheTtl > 0 must accept decompressed stream larger than wire Content-Length');
  assert.equal(okExp.text, expanded);
  const badTrunc = await fetchText('https://example.org/truncated', { cfCacheTtl: 180, requireFull200: true, retries: 0 });
  assert.equal(badTrunc.ok, false, 'cfCacheTtl > 0 must STILL fail closed when body is shorter than Content-Length');
  const badRange = await fetchText('https://example.org/ranged', { cfCacheTtl: 180, requireFull200: true, retries: 0 });
  assert.equal(badRange.ok, false);
  const badChal = await fetchText('https://example.org/challenged', { cfCacheTtl: 180, requireFull200: true, retries: 0 });
  assert.equal(badChal.ok, false);

  // 3b) engineGoogleNews retries 502 once, omits accept-encoding: identity, sends UltrathinkEdge/4.13 UA
  const rss = '<?xml version="1.0"?><rss version="2.0"><channel><item><title>NVDA &amp; AI</title>' +
    '<link>https://news.google.com/rss/articles/n1</link>' +
    '<description>&lt;a href=&quot;https://example.com&quot;&gt;ignored &amp;amp; heavy&lt;/a&gt;</description>' +
    '<pubDate>Fri, 25 Dec 2026 12:00:00 GMT</pubDate><source url="https://reuters.com">Reuters</source></item></channel></rss>';
  let attempts = 0;
  let capturedInit = null;
  t.mock.method(globalThis, 'fetch', async (_raw, init) => {
    attempts++;
    capturedInit = init;
    if (attempts === 1) return new Response('bad gateway', { status: 502 });
    return new Response(rss, { status: 200, headers: { 'content-type': 'application/rss+xml', 'content-length': '64' } });
  });
  const rows = await engineGoogleNews({ queries: ['NVIDIA'], shared: true });
  assert.equal(attempts, 2, 'engineGoogleNews must retry once on HTTP 502');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'NVDA & AI');
  assert.equal(capturedInit.headers['accept-encoding'], undefined);
  assert.match(capturedInit.headers['user-agent'], /UltrathinkEdge\/4\.13/);

  // 3c) readNews allows utm_*/fbclid on REST without 400 AND normalizes ?q=nvidia -> shared NVIDIA cache
  clearL1EdgeCache();
  let newsFetches = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    newsFetches++;
    return new Response(rss, { status: 200, headers: { 'content-type': 'application/rss+xml' } });
  });
  const rUtm = await worker.fetch(new Request(`${API}/v1/google-news?utm_source=x&fbclid=abc123`), OPEN_ENV, CTX);
  assert.equal(rUtm.status, 200, 'utm_* and fbclid on default /v1/google-news must return 200, not 400');
  const dUtm = await rUtm.json();
  assert.equal(dUtm.feed?.cache_status, 'MISS');
  assert.equal(newsFetches, 1);

  const rLower = await worker.fetch(new Request(`${API}/v1/google-news?q=nvidia&utm_medium=social`), OPEN_ENV, CTX);
  assert.equal(rLower.status, 200);
  const dLower = await rLower.json();
  assert.equal(dLower.feed?.cache_status, 'L1_HIT', '?q=nvidia must hit the shared NVIDIA L1 cache');
  assert.equal(dLower.data[0].query, 'NVIDIA');
  assert.equal(newsFetches, 1, 'Case-normalized ?q=nvidia must make 0 extra upstream fetches');

  const rBadExtra = await worker.fetch(new Request(`${API}/v1/google-news?unknown_param=1`), OPEN_ENV, CTX);
  assert.equal(rBadExtra.status, 400, 'Non-tracking unknown params on default news must still return 400');

  // 3d) validNewsWindow tolerates up to 60s cross-PoP clock skew and rejects >60s future
  const sampleHit = {
    fetched: new Date(Date.now() + 45_000).toISOString(),
    rows: [{ query: 'NVIDIA', title: 'Chip', google_news_url: 'https://news.google.com/rss/articles/1', source_name: 'R', source_url: 'https://r.example', published_utc: 'Fri, 25 Dec 2026 12:00:00 GMT' }],
  };
  assert.equal(validNewsWindow(sampleHit, 'NVIDIA', 180), true, '45s future skew must be accepted');
  assert.equal(validNewsWindow({ ...sampleHit, fetched: new Date(Date.now() + 90_000).toISOString() }, 'NVIDIA', 180), false, '90s future skew must be rejected');

  // 3e) readNewsItems fast-path still rejects malformed entities in kept fields and nested <item> in <description>
  assert.throws(() => readNewsItems(rss.replace('NVDA &amp; AI', 'NVDA &bogus; AI'), 5));
  assert.throws(() => readNewsItems('<rss><channel><description><item><title>x</title><link>https://a.com</link></item></description></channel></rss>', 5));
});

// ============================================================================
// 4. [P0] HTS single-parse, L2 schedule cache, parallel OIDC & attestor script checks
// ============================================================================
test('v4.13.0 Fix 4: HTS newestReststopEdition accepts pre-parsed array, L2 caches confirmed schedule, and attestor script invariants hold', async (t) => {
  const htsMeta = JSON.parse(readFileSync(new URL('./data/hts_meta.json', import.meta.url), 'utf8'));
  const nowMs = Date.UTC(Number(htsMeta.edition.slice(0, 4)), 11, 25, 10, 0, 0);
  const validArr = [{ name: '2026HTSRev24', description: htsMeta.edition, status: 'current', releaseStartDate: '12/07/2026', releaseEndDate: null }];
  assert.equal(newestReststopEdition(validArr, nowMs)?.edition, htsMeta.edition);
  assert.equal(newestReststopEdition([], nowMs), null);

  // L2 cache hit skips Data.gov & USITC completely on cold isolate
  const store = installMockCaches(t);
  clearHtsScheduleCache();
  const b64u = (buf) => Buffer.from(buf).toString('base64url');
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'v413-k1', use: 'sig', alg: 'RS256' };
  const checkedAt = new Date(nowMs - 30_000).toISOString();
  const expiresAt = new Date(nowMs + 24 * 3600_000).toISOString();
  const canonical = `hts-attestation-v1\n${htsMeta.edition}\n${htsMeta.published}\n${htsMeta.url}\n${checkedAt}\n${expiresAt}`;
  const digestHex = await sha256Hex(canonical);
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'v413-k1' }));
  const p = b64u(JSON.stringify({
    iss: 'https://token.actions.githubusercontent.com',
    aud: `hts-attestation-v1:${digestHex}`,
    repository: 'ijgc1020/ultrathink-api-gateway',
    repository_owner_id: '154393382',
    ref: 'refs/heads/main',
    job_workflow_ref: 'ijgc1020/ultrathink-api-gateway/.github/workflows/upstream-canaries.yml@refs/heads/main',
    iat: Math.floor(nowMs / 1000) - 30,
    nbf: Math.floor(nowMs / 1000) - 30,
    exp: Math.floor(nowMs / 1000) + 300,
  }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, Buffer.from(`${h}.${p}`));
  const attText = JSON.stringify({
    v: 1, edition: htsMeta.edition, published: htsMeta.published, url: htsMeta.url,
    checked_at: checkedAt, expires_at: expiresAt, sources: ['usitc_reststop', 'usitc_archive'],
    oidc_header_b64u: h, oidc_payload_b64u: p, oidc_sig_b64u: b64u(new Uint8Array(sig)),
  });
  const jwksText = JSON.stringify({ keys: [jwk] });

  t.mock.method(Date, 'now', () => nowMs);
  let upstreamHits = 0;
  let archiveHits = 0;
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    upstreamHits++;
    if (u.includes('hts_attestation.json')) return new Response(attText, { headers: { 'content-type': 'application/json' } });
    if (u.includes('token.actions.githubusercontent.com/.well-known/jwks')) return new Response(jwksText, { headers: { 'content-type': 'application/json' } });
    if (u.includes('archive/list')) { archiveHits++; return new Response('blocked', { status: 403 }); }
    return new Response('unavailable', { status: 404 });
  });

  const first = await lookupPublished('8471300100', 1);
  assert.equal(first.schedule.status, 'confirmed');
  assert.equal(first.schedule.verified_via, 'usitc_oidc_attestation');
  assert.equal(archiveHits, 0, 'Confirmed parallel OIDC attestation must skip sequential archive fetch');
  assert.ok(store.size >= 1, 'Confirmed HTS schedule must be stored in L2 caches.default');

  // Simulate cold isolate by clearing L1 schedule cache -> MUST hit L2 with 0 upstream fetches!
  clearHtsScheduleCache();
  const beforeCold = upstreamHits;
  const second = await lookupPublished('8471300100', 1);
  assert.equal(second.schedule.status, 'confirmed');
  assert.equal(second.schedule.verified_via, 'usitc_oidc_attestation');
  assert.equal(upstreamHits, beforeCold, 'Cold isolate must hit L2 HTS schedule cache with 0 upstream fetches');
  clearHtsScheduleCache();

  // Static invariant checks on scripts/publish_hts_attestation.mjs
  // fetchRequired & fetchReststopWithRetries keep gzip enabled; verifyArchiveJsonArtifact uses identity for Range: bytes=0-2047.
  const attestorSrc = readFileSync(new URL('./scripts/publish_hts_attestation.mjs', import.meta.url), 'utf8');
  const beforeVerify = attestorSrc.slice(0, attestorSrc.indexOf('async function verifyArchiveJsonArtifact'));
  assert.ok(!beforeVerify.includes("'accept-encoding': 'identity'"), 'fetchRequired & fetchReststopWithRetries must keep gzip enabled');
  assert.ok(attestorSrc.slice(attestorSrc.indexOf('async function verifyArchiveJsonArtifact')).includes("'accept-encoding': 'identity'"), 'verifyArchiveJsonArtifact must send identity with Range');
  assert.match(attestorSrc, /EuroComplianceStudio-HTS-Attestor\/4\.15\.0/);
  assert.match(attestorSrc, /ARCHIVE_UA\s*=\s*'Mozilla\/5\.0/);
  assert.match(attestorSrc, /25_000/);
  assert.ok(attestorSrc.indexOf('const now = Date.now()') > attestorSrc.indexOf('Promise.all(['), 'now must be computed AFTER USITC fetches complete');
});

// ============================================================================
// 5. [P0] Cold workerd zero-asset routing, x402.json split, A2A skip, __privateUpstream & Prediction Edge
// ============================================================================
test('v4.13.0 Fix 5a: cold workerd isolate enforces minimal/zero env.ASSETS hydration per route', async () => {
  const indexUrl = new URL('./src/index.js', import.meta.url).href;
  const assetDirUrl = new URL('./assets/_internal/', import.meta.url).href;

  const runWorker = (code, workerData) => new Promise((resolve, reject) => {
    const w = new Worker(code, { eval: true, workerData });
    w.once('message', resolve);
    w.once('error', reject);
    w.once('exit', (c) => { if (c !== 0) reject(new Error(`Worker exited with code ${c}`)); });
  });

  const result = await runWorker(`
    import { readFileSync } from 'node:fs';
    import { parentPort, workerData } from 'node:worker_threads';
    const diskMap = new Map();
    for (const f of workerData.files) {
      diskMap.set(f, readFileSync(new URL(f, workerData.assetDirUrl), 'utf8'));
    }
    process.getBuiltinModule = undefined;
    globalThis.fetch = async (raw) => {
      const u = new URL(typeof raw === 'string' ? raw : raw.url);
      if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') return Response.json({ Status: 3 });
      if (u.hostname === 'example.com') {
        if (u.pathname === '/') return new Response('<html lang="en"><body><main><h1>Ex</h1><a href="/impressum">I</a><a href="/privacy">P</a><a href="/accessibility">A</a></main></body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
        return new Response('missing', { status: 404 });
      }
      return new Response('unavailable', { status: 503 });
    };
    const { default: worker } = await import(workerData.indexUrl);
    let stepFetched = [];
    const env = {
      GATEWAY_AUTH_MODE: 'open',
      ASSETS: {
        async fetch(req) {
          const name = new URL(typeof req === 'string' ? req : req.url).pathname.replace(/^\\/_internal\\//, '');
          stepFetched.push(name);
          const text = diskMap.get(name);
          return text !== undefined ? new Response(text, { status: 200 }) : new Response('missing', { status: 404 });
        },
      },
    };
    const ctx = { waitUntil() {} };
    const probe = async (req) => {
      stepFetched = [];
      const res = await worker.fetch(req, env, ctx);
      await res.text();
      return { status: res.status, fetched: [...stepFetched] };
    };
    const out = {};
    // Zero-asset routes first (before anything hydrates!)
    out.favicon = await probe(new Request('https://eurocompliancestudio.com/favicon.svg'));
    out.ogAudit = await probe(new Request('https://eurocompliancestudio.com/og/audit-example.com.svg'));
    out.demoReject = await probe(new Request('https://api.eurocompliancestudio.com/v1/demo/equity-dd?ticker=AMZN'));
    out.extEu = await probe(new Request('https://api.eurocompliancestudio.com/v1/eu-site-compliance?url=https://example.com'));
    out.auditMd = await probe(new Request('https://eurocompliancestudio.com/audit/example.com?format=md'));
    out.mcpUcp = await probe(new Request('https://api.eurocompliancestudio.com/mcp', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'ucp_commerce_audit', arguments: { url: 'https://eurocompliancestudio.com' } } }),
    }));
    out.mcpCompare = await probe(new Request('https://api.eurocompliancestudio.com/mcp', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'ucp_compare', arguments: { a: 'eurocompliancestudio.com', b: 'eurocompliancestudio.com' } } }),
    }));
    // Scoped single-asset routes
    out.benchJson = await probe(new Request('https://api.eurocompliancestudio.com/benchmarks?format=json'));
    out.benchMd = await probe(new Request('https://api.eurocompliancestudio.com/benchmarks?format=md'));
    out.ogLb = await probe(new Request('https://eurocompliancestudio.com/og/ucp-leaderboard.svg'));
    out.feedXml = await probe(new Request('https://eurocompliancestudio.com/feed.xml'));
    out.llmsTxt = await probe(new Request('https://eurocompliancestudio.com/llms.txt'));
    out.llmsFull = await probe(new Request('https://eurocompliancestudio.com/llms-full.txt'));
    parentPort.postMessage(out);
  `, {
    indexUrl,
    assetDirUrl,
    files: [
      'actors.json', 'gap_tools.json', 'hts.json', 'integrations.json', 'legal.json',
      'mcp_meta.json', 'openapi.json', 'pseo.json', 'ucp.json', 'ui_bundle.json', 'woo_plugin.php', 'x402.json',
    ],
  });

  assert.equal(result.favicon.status, 200);
  assert.deepEqual(result.favicon.fetched, [], '/favicon.svg must fetch 0 assets');
  assert.equal(result.ogAudit.status, 200);
  assert.deepEqual(result.ogAudit.fetched, [], '/og/audit-<domain>.svg must fetch 0 assets');
  assert.equal(result.demoReject.status, 402);
  assert.deepEqual(result.demoReject.fetched, [], '/v1/demo/* must fetch 0 assets (inputSchema is inline)');
  assert.equal(result.extEu.status, 200);
  assert.deepEqual(result.extEu.fetched, [], 'External /v1/eu-site-compliance must fetch 0 assets');
  assert.equal(result.auditMd.status, 200);
  assert.deepEqual(result.auditMd.fetched, [], '/audit/:domain?format=md must fetch 0 assets');
  assert.equal(result.mcpUcp.status, 200);
  assert.deepEqual(result.mcpUcp.fetched, [], 'MCP ucp_commerce_audit must fetch 0 assets');
  assert.equal(result.mcpCompare.status, 200);
  assert.deepEqual(result.mcpCompare.fetched, [], 'MCP ucp_compare must fetch 0 assets');

  assert.equal(result.benchJson.status, 200);
  assert.deepEqual(result.benchJson.fetched, ['x402.json'], '/benchmarks?format=json must fetch ONLY x402.json (never ui_bundle.json)');
  assert.equal(result.benchMd.status, 200);
  assert.deepEqual(result.benchMd.fetched, [], '/benchmarks?format=md must reuse hydrated x402.json with 0 ui_bundle.json');
  assert.equal(result.ogLb.status, 200);
  assert.deepEqual(result.ogLb.fetched, ['ucp.json'], '/og/ucp-leaderboard.svg must fetch ONLY ucp.json');
  assert.equal(result.feedXml.status, 200);
  assert.deepEqual(result.feedXml.fetched.sort(), ['gap_tools.json', 'pseo.json'], '/feed.xml must fetch only pseo+gap_tools (no ui_bundle/legal/actors)');
  assert.equal(result.llmsTxt.status, 200);
  assert.ok(!result.llmsTxt.fetched.includes('legal.json'), '/llms.txt must never fetch legal.json');
  assert.equal(result.llmsFull.status, 200);
  assert.ok(!result.llmsFull.fetched.includes('legal.json'), '/llms-full.txt must never fetch legal.json');
});

test('v4.13.0 Fix 5b: A2A skips legacy fallback on 0/403/429, __privateUpstream blocks L2 caching, and Prediction Edge uses L2 Kalshi index', async (t) => {
  const store = installMockCaches(t);

  // A2A skips /.well-known/agent.json when agent-card.json returns 403 or 429 or timeout(0)
  for (const status of [403, 429]) {
    let legacyCalled = false;
    t.mock.method(globalThis, 'fetch', async (raw) => {
      const u = new URL(typeof raw === 'string' ? raw : raw.url);
      if (u.pathname === '/.well-known/agent-card.json') return new Response('denied', { status });
      if (u.pathname === '/.well-known/agent.json') { legacyCalled = true; return new Response('missing', { status: 404 }); }
      return new Response('missing', { status: 404 });
    });
    const res = await auditUcpAndAgenticCommerce(`https://a2a-skip-${status}.example`, { noCache: true });
    assert.equal(legacyCalled, false, `Must skip /.well-known/agent.json when agent-card.json returns ${status}`);
    assert.equal(res.has_a2a_agent_card, null, `a2a must stay null/unavailable when agent-card.json returns ${status}`);
  }

  // __privateUpstream: upstream Cache-Control: private prevents L2 caches.default put on /v1/ucp-audit & /audit/:domain
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') return Response.json({ Status: 3 });
    if (u.pathname === '/') {
      return new Response('<html lang="en"><body><main><h1>Private</h1><a href="/impressum">I</a><a href="/privacy">P</a><a href="/accessibility">A</a></main></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html', 'cache-control': 'private, max-age=60' },
      });
    }
    return new Response('missing', { status: 404, headers: { 'cache-control': 'private, no-store' } });
  });
  store.clear();
  clearEdgeMemo();
  const rUcp = await worker.fetch(new Request(`${API}/v1/ucp-audit?url=https://priv-cache-test.example`), OPEN_ENV, CTX);
  assert.equal(rUcp.status, 200);
  assert.match(rUcp.headers.get('cache-control') || '', /no-store/, '/v1/ucp-audit must not cache __privateUpstream responses');
  assert.equal(store.size, 0, 'L2 caches.default must not store __privateUpstream /v1/ucp-audit');

  const rAudit = await worker.fetch(new Request(`${SITE}/audit/priv-cache-test.example?format=md`), OPEN_ENV, CTX);
  assert.equal(rAudit.status, 200);
  assert.match(rAudit.headers.get('cache-control') || '', /no-store/, '/audit/:domain must not cache __privateUpstream responses');
  assert.equal(store.size, 0, 'L2 caches.default must not store __privateUpstream /audit/:domain');

  // Prediction Edge: compact L2 Kalshi index survives isolate clear + strict leap-year ISO expiry check
  store.clear();
  clearKalshiCache();
  clearL1EdgeCache();
  let kalshiFetches = 0;
  const closeIso = '2028-02-29T12:00:00Z'; // leap year!
  const polyList = [
    { id: '1', slug: 'nba-game', question: 'Lakers vs Celtics?', active: true, closed: false, endDate: closeIso, outcomes: 'not-even-parsed-if-filtered', clobTokenIds: 'bad', liquidity: 500000 },
    { id: '2', slug: 'btc-target', question: 'Will Bitcoin reach $150k?', active: true, closed: false, endDate: closeIso, outcomes: '["Yes","No"]', clobTokenIds: '["ty","tn"]', outcomePrices: '["0.50","0.50"]', liquidity: 90000, conditionId: '0xc1', feesEnabled: false },
  ];
  const kalshiPayload = {
    events: [{
      event_ticker: 'KXBTC',
      markets: [{
        ticker: 'KXBTC-150K', status: 'open', market_type: 'binary',
        title: 'Will Bitcoin reach $150k?', close_time: closeIso,
        yes_ask_dollars: '0.55', yes_bid_dollars: '0.53', yes_ask_size_fp: '500', yes_bid_size_fp: '500',
      }],
    }],
  };
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    if (u.includes('gamma-api.polymarket.com/markets')) return Response.json(polyList);
    if (u.includes('clob.polymarket.com/book?token_id=ty')) return Response.json({ market: '0xc1', asset_id: 'ty', bids: [{ price: '0.49', size: '5000' }], asks: [{ price: '0.51', size: '5000' }] });
    if (u.includes('clob.polymarket.com/book?token_id=tn')) return Response.json({ market: '0xc1', asset_id: 'tn', bids: [{ price: '0.49', size: '5000' }], asks: [{ price: '0.51', size: '5000' }] });
    if (u.includes('clob.polymarket.com/fee-rate')) return Response.json({ base_fee: 0 });
    if (u.includes('api.elections.kalshi.com')) { kalshiFetches++; return Response.json(kalshiPayload); }
    return new Response('missing', { status: 404 });
  });
  const p1 = await enginePredictionEdge({ query: 'bitcoin', shared: true, ctx: CTX });
  assert.equal(p1.market.id, '2');
  assert.equal(p1.kalshi_cross_venue.matched, true);
  assert.equal(p1.kalshi_cross_venue.ticker, 'KXBTC-150K');
  assert.equal(kalshiFetches, 1);

  // Clear isolate Kalshi cache & L1 -> MUST hit L2 compact Kalshi index with 0 new Kalshi fetches!
  clearKalshiCache();
  clearL1EdgeCache();
  const p2 = await enginePredictionEdge({ query: 'bitcoin', shared: true, ctx: CTX });
  assert.equal(p2.kalshi_cross_venue.matched, true);
  assert.equal(p2.kalshi_cross_venue.ticker, 'KXBTC-150K');
  assert.equal(kalshiFetches, 1, 'Cold isolate must hit L2 compact Kalshi index with 0 upstream Kalshi fetches');
});

// ============================================================================
// 6. [P1] /v1/demo/token-verdict dex-v1 + rc-v1 stale fallback, GoPlus 402/5000, Warning: 110
// ============================================================================
test('v4.13.0 Fix 6: /v1/demo/token-verdict serves stale dex-v1/rc-v1/gp-v1 (402/5000) with Warning 110; paid x402 NEVER serves stale', async (t) => {
  clearL1EdgeCache();
  clearTokenBackoff();
  let fakeNow = Date.UTC(2026, 11, 26, 12, 0, 0);
  t.mock.method(Date, 'now', () => fakeNow);

  const solAddr = 'So11111111111111111111111111111111111111112';
  let gpMode = 'ok';
  let dexMode = 'ok';
  let rcMode = 'ok';
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    if (u.includes('api.gopluslabs.io')) {
      if (gpMode === '5000') return Response.json({ code: 5000, message: 'internal error' });
      if (gpMode === '402') return Response.json({ code: 402, message: 'quota' });
      return Response.json({
        code: 1,
        result: { [solAddr]: { metadata: { name: 'Wrapped SOL', symbol: 'SOL' }, holder_count: '1000000', mintable: { status: '0' }, closable: { status: '0' }, freezable: { status: '0' }, transfer_fee: {} } },
      });
    }
    if (u.includes('api.dexscreener.com')) {
      if (dexMode === '503') return new Response('down', { status: 503 });
      return Response.json({ pairs: [{ chainId: 'solana', pairAddress: 'orca1', dexId: 'orca', baseToken: { address: solAddr, name: 'Wrapped SOL', symbol: 'SOL' }, priceUsd: '150', fdv: 85000000000, liquidity: { usd: 50000000 }, volume: { h24: 250000000 }, txns: { h24: { buys: 5000, sells: 4800 } }, pairCreatedAt: fakeNow - 86400_000 * 365 }] });
    }
    if (u.includes('api.rugcheck.xyz')) {
      if (rcMode === '429') return new Response('rate limit', { status: 429 });
      return Response.json({ mint: solAddr, score: 1, risks: [], tokenMeta: { name: 'Wrapped SOL', symbol: 'SOL' } });
    }
    return new Response('unexpected', { status: 500 });
  });

  // 1) Warm free demo cache
  const warmRes = await worker.fetch(new Request(`${API}/v1/demo/token-verdict?chain=solana&address=${solAddr}`), OPEN_ENV, CTX);
  assert.equal(warmRes.status, 200);
  const warmBody = await warmRes.json();
  assert.equal(warmBody.stale, undefined);
  assert.equal(warmRes.headers.get('warning'), null);

  // 2) Advance past TTLs (>180s), fail ALL 3 upstreams (GoPlus 5000, DexScreener 503, RugCheck 429) -> demo serves 200 stale with Warning 110!
  fakeNow += 200_000;
  gpMode = '5000';
  dexMode = '503';
  rcMode = '429';
  const staleRes = await worker.fetch(new Request(`${API}/v1/demo/token-verdict?chain=solana&address=${solAddr}`), OPEN_ENV, CTX);
  assert.equal(staleRes.status, 200, 'Free demo token-verdict must survive transient dex/rc/gp outage via 24h stale-if-error');
  assert.equal(staleRes.headers.get('warning'), '110 - "Response is Stale"');
  assert.equal(staleRes.headers.get('cache-control'), 'public, max-age=30');
  assert.equal(staleRes.headers.get('x-ultrathink-cache'), 'STALE-IF-ERROR');
  const staleBody = await staleRes.json();
  assert.equal(staleBody.stale, true);
  assert.deepEqual(staleBody.stale_sources.sort(), ['dexscreener', 'goplus', 'rugcheck']);

  // 3) GoPlus code 402 also triggers stale fallback on demo
  fakeNow += 35_000; // expire 30s outer cap
  gpMode = '402';
  dexMode = 'ok';
  rcMode = 'ok';
  const gp402 = await engineTokenVerdict({ chain: 'solana', address: solAddr, shared: true, allowProviderStale: true, ctx: CTX });
  assert.equal(gp402.stale, true);
  assert.deepEqual(gp402.stale_sources, ['goplus']);

  // 4) Paid route (allowProviderStale: false) MUST NEVER serve stale on DexScreener 503!
  fakeNow += 200_000;
  gpMode = 'ok';
  dexMode = '503';
  rcMode = 'ok';
  await assert.rejects(
    engineTokenVerdict({ chain: 'solana', address: solAddr, shared: true, allowProviderStale: false, ctx: CTX }),
    (err) => err.statusCode === 503 && err.source === 'dexscreener',
  );
  clearL1EdgeCache();
  clearTokenBackoff();
});

// ============================================================================
// 7. [P1] CPSC O(N) pre-parsed sort & edge_cache single serialization + clone:false
// ============================================================================
test('v4.13.0 Fix 7: CPSC recalls sort descending with O(N) Date.parse & edge_cache serializes once and honors clone:false in l1Set', async (t) => {
  const store = installMockCaches(t);
  clearL1EdgeCache();

  // 7a) CPSC descending order + fail-closed on malformed RecallDate
  const nowMs = Date.now();
  const d1 = new Date(nowMs - 10 * 86_400_000).toISOString();
  const d2 = new Date(nowMs - 2 * 86_400_000).toISOString();
  const d3 = new Date(nowMs - 30 * 86_400_000).toISOString();
  let cpscPayload = [
    { RecallID: '101', RecallNumber: '26-001', RecallDate: d1, Title: 'Middle', Products: [{ Name: 'P1' }], Hazards: [{ Name: 'H1' }], URL: 'https://cpsc.gov/1' },
    { RecallID: '102', RecallNumber: '26-002', RecallDate: d2, Title: 'Newest', Products: [{ Name: 'P2' }], Hazards: [{ Name: 'H2' }], URL: 'https://cpsc.gov/2' },
    { RecallID: '103', RecallNumber: '26-003', RecallDate: d3, Title: 'Oldest', Products: [{ Name: 'P3' }], Hazards: [{ Name: 'H3' }], URL: 'https://cpsc.gov/3' },
  ];
  t.mock.method(globalThis, 'fetch', async () => Response.json(cpscPayload));
  const sorted = await engineGlobalProductRecalls({ source: 'US', limit: 10 });
  assert.deepEqual(sorted.map((r) => r.product), ['Newest', 'Middle', 'Oldest']);

  // Negative: invalid RecallDate still fails closed
  cpscPayload = [{ RecallID: '104', RecallDate: 'not-a-date', Title: 'Bad' }];
  const failed = await engineGlobalProductRecalls({ source: 'US', limit: 10 });
  assert.deepEqual(failed.coverage.unavailable, ['US_CPSC']);

  // 7b) edge_cache serializes data ONCE on loadFresh (MISS -> L1 + L2) and honors clone:false in l1Set
  let serializeCalls = 0;
  const payload = {
    value: 42,
    toJSON() {
      serializeCalls++;
      return { value: this.value };
    },
  };
  const rMiss = await runEdgeCached('v413:single-ser', 60, async () => payload, CTX, null, { clone: false });
  assert.equal(rMiss.cacheStatus, 'MISS');
  assert.equal(serializeCalls, 1, 'loadFresh must serialize payload exactly ONCE for both L1 byte sizing and L2 put');
  assert.equal(store.size, 1);

  const rHit = await runEdgeCached('v413:single-ser', 60, async () => { throw new Error('must hit L1'); }, CTX, null, { clone: false });
  assert.equal(rHit.cacheStatus, 'L1_HIT');
  assert.equal(rHit.data, payload, 'clone:false must skip structuredClone in both l1Set and L1_HIT');

  // Default clone:true MUST still deep-clone on write and read (preserving mutation isolation)
  const mutable = { items: ['a'] };
  await runEdgeCached('v413:default-clone', 60, async () => mutable, CTX);
  mutable.items.push('mutated-after-miss');
  const read1 = await runEdgeCached('v413:default-clone', 60, async () => { throw new Error('must hit L1'); }, CTX);
  assert.deepEqual(read1.data.items, ['a'], 'Default clone:true must isolate L1 from post-MISS mutations');
  read1.data.items.push('mutated-after-hit');
  const read2 = await runEdgeCached('v413:default-clone', 60, async () => { throw new Error('must hit L1'); }, CTX);
  assert.deepEqual(read2.data.items, ['a'], 'Default clone:true must isolate L1 from post-HIT mutations');
});

// ============================================================================
// 8. Clean-Room Inquisitor A (3c376047) 4 P1 + 5 P2 Closure Regressions
// ============================================================================
test('v4.13.0 Inquisitor P1 #1 + P2 #1: single-pass <template> strip skips <script>/<style> and tracks nested <template> depth in O(n)', async (t) => {
  // 1) <template> inside JS string MUST NOT swallow the rest of the page
  const jsTemplateHtml = `<!doctype html><html lang="de"><head>
    <script>const tmpl = "<template>";</script>
    <script src="https://www.googletagmanager.com/gtag/js"></script>
  </head><body><main><h1>Shop</h1><a href="/impressum">I</a><a href="/datenschutz">D</a><a href="/barrierefreiheit">B</a></main></body></html>`;

  // 2) Nested <template> MUST NOT close early on inner </template> and leak Hotjar
  const nestedTemplateHtml = `<!doctype html><html lang="de"><head>
    <template><template>inner</template><script src="https://static.hotjar.com/c/h.js"></script></template>
  </head><body><main><h1>Clean</h1><a href="/impressum">I</a><a href="/datenschutz">D</a><a href="/barrierefreiheit">B</a></main></body></html>`;

  let bodyToServe = jsTemplateHtml;
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') {
      const data = u.searchParams.get('name')?.startsWith('_dmarc.') ? '"v=DMARC1; p=reject"' : '"v=spf1 -all"';
      return Response.json({ Status: 0, Answer: [{ type: 16, data }] });
    }
    if (u.pathname === '/') return new Response(bodyToServe, { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response('missing', { status: 404 });
  });

  const r1 = await auditEuSiteCompliance('https://inquisitor-tmpl.example/');
  assert.deepEqual(r1.dsgvo_privacy.html_trackers_detected, ['Google Analytics / GTM'], 'GTM after <script>"<template>"</script> must be detected');
  assert.equal(r1.bfsg_accessibility.has_main_landmark, true, '<main> must not be swallowed by <template> in JS string');
  assert.equal(r1.bfsg_accessibility.has_h1, true, '<h1> must not be swallowed by <template> in JS string');
  assert.equal(r1.dsgvo_privacy.has_impressum, true, '/impressum link must not be swallowed by <template> in JS string');

  bodyToServe = nestedTemplateHtml;
  const r2 = await auditEuSiteCompliance('https://inquisitor-tmpl.example/');
  assert.deepEqual(r2.dsgvo_privacy.html_trackers_detected, [], 'Hotjar inside nested <template> must NOT trigger tracker finding');
  assert.equal(r2.bfsg_accessibility.has_h1, true);

  // 3) O(n) ReDoS check on 6,000 unclosed <template> tags
  const t0 = performance.now();
  stripTemplateKeepingScripts('<template>'.repeat(6000));
  const ms = performance.now() - t0;
  assert.ok(ms < 50, `stripTemplateKeepingScripts ReDoS regression: ${ms.toFixed(1)}ms`);
});

test('v4.13.0 Inquisitor P1 #2: readBoundedText rejects malformed/negative/multi Content-Length under checkLength="min"', async () => {
  for (const bad of ['abc', '-10', '10, 20', '', '-Infinity', '10', '1e2', '3.5']) {
    const res = new Response('hello', { headers: { 'content-length': bad } });
    const out = await readBoundedText(res, 1000, 'min');
    assert.equal(out, null, `Malformed or truncated Content-Length "${bad}" must return null under checkLength="min"`);
  }
  const okCompressed = new Response('hello', { headers: { 'content-length': '3' } });
  assert.equal(await readBoundedText(okCompressed, 1000, 'min'), 'hello', 'Valid wire CL <= expanded length must succeed under checkLength="min"');
});

test('v4.13.0 Inquisitor P1 #3: cold workerd GET /v1/bfsg-statement?url=%20%20 hydrates UI assets and returns 200', async () => {
  const indexUrl = new URL('./src/index.js', import.meta.url).href;
  const assetDirUrl = new URL('./assets/_internal/', import.meta.url).href;
  const res = await new Promise((resolve, reject) => {
    const w = new Worker(`
      import { readFileSync } from 'node:fs';
      import { parentPort, workerData } from 'node:worker_threads';
      const diskMap = new Map(workerData.files.map((f) => [f, readFileSync(new URL(f, workerData.assetDirUrl), 'utf8')]));
      process.getBuiltinModule = undefined;
      globalThis.fetch = async (raw) => {
        const u = new URL(typeof raw === 'string' ? raw : raw.url);
        if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') return Response.json({ Status: 3 });
        return new Response('missing', { status: 404 });
      };
      const { default: worker } = await import(workerData.indexUrl);
      const env = {
        GATEWAY_AUTH_MODE: 'open',
        ASSETS: {
          async fetch(req) {
            const name = new URL(typeof req === 'string' ? req : req.url).pathname.replace(/^\\/_internal\\//, '');
            const text = diskMap.get(name);
            return text !== undefined ? new Response(text, { status: 200 }) : new Response('missing', { status: 404 });
          },
        },
      };
      const r = await worker.fetch(new Request('https://api.eurocompliancestudio.com/v1/bfsg-statement?url=%20%20'), env, { waitUntil() {} });
      const body = await r.json();
      parentPort.postMessage({ status: r.status, count: body.count, url: body.data?.[0]?.url });
    `, {
      eval: true,
      workerData: {
        indexUrl,
        assetDirUrl,
        files: ['actors.json', 'gap_tools.json', 'legal.json', 'pseo.json', 'ui_bundle.json'],
      },
    });
    w.once('message', resolve);
    w.once('error', reject);
    w.once('exit', (c) => { if (c !== 0) reject(new Error(`Worker exited with code ${c}`)); });
  });
  assert.equal(res.status, 200, 'Whitespace url=%20%20 on /v1/bfsg-statement must return 200 on cold workerd');
  assert.equal(res.count, 1);
  assert.equal(res.url, 'https://eurocompliancestudio.com/');
});

test('v4.13.0 Inquisitor P1 #4 & P2 #3: Kalshi L2 validation rejects corrupt entries, multi-pass prefers dated over undated, expiryTime rejects year < 1970', async (t) => {
  const store = installMockCaches(t);
  const digest = await sha256Hex('kalshi-index-v1');
  const cacheUrl = `https://api.eurocompliancestudio.com/__edge_cache/v490/${digest}`;
  const closeIso = '2028-06-01T12:00:00Z';

  // P1 #4: corrupt L2 payloads must be discarded (no TypeError, no bogus ok) and fall back cleanly
  for (const corrupt of [
    { count: 1, entries: [12345] },
    { count: 1, entries: [['will bitcoin hit $150k', { bad: true }]] },
    { count: 1, entries: [['will bitcoin hit $150k', [{ closeMs: 123, bad: true }]]] },
  ]) {
    clearKalshiCache();
    clearL1EdgeCache();
    store.clear();
    const corruptBody = JSON.stringify(corrupt);
    store.set(cacheUrl, new Response(corruptBody, {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'public, max-age=60',
        'x-ut-cache-key': digest,
        'x-ut-schema-v': 'v415',
        'x-ut-payload-sha256': await sha256Hex(corruptBody),
        'x-ut-expires': String(Date.now() + 30_000),
      },
    }));
    let kalshiCalled = 0;
    t.mock.method(globalThis, 'fetch', async (raw) => {
      const u = String(raw);
      if (u.includes('gamma-api.polymarket.com/markets/777')) {
        return Response.json({ id: '777', slug: 'btc', question: 'Will Bitcoin hit $150k?', active: true, closed: false, endDate: closeIso, outcomes: '["Yes","No"]', clobTokenIds: '["ty","tn"]', outcomePrices: '["0.5","0.5"]', conditionId: '0x7', feesEnabled: false });
      }
      if (u.includes('clob.polymarket.com/book')) return Response.json({ market: '0x7', asset_id: u.includes('ty') ? 'ty' : 'tn', bids: [{ price: '0.49', size: '5000' }], asks: [{ price: '0.51', size: '5000' }] });
      if (u.includes('clob.polymarket.com/fee-rate')) return Response.json({ base_fee: 0 });
      if (u.includes('api.elections.kalshi.com')) { kalshiCalled++; return new Response('down', { status: 503 }); }
      return new Response('missing', { status: 404 });
    });
    const out = await enginePredictionEdge({ marketId: '777', shared: true, ctx: CTX });
    assert.equal(kalshiCalled, 1, `Corrupt L2 Kalshi payload must be rejected and trigger live fallback: ${JSON.stringify(corrupt)}`);
    assert.equal(out.kalshi_cross_venue.status, 'unavailable', 'Must report unavailable rather than crashing or returning bogus ok');
  }

  // P2 #3a: multi-pass topic search MUST prefer a dated pass-2 (slug) match over an undated pass-1 (question) match
  clearKalshiCache();
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    if (u.includes('gamma-api.polymarket.com/markets')) {
      return Response.json([
        { id: 'undated-q', slug: 'other-slug', question: 'Will Bitcoin reach $1M eventually?', active: true, closed: false, endDate: null, outcomes: '["Yes","No"]', clobTokenIds: '["u1","u2"]', outcomePrices: '["0.5","0.5"]', conditionId: '0xu', feesEnabled: false },
        { id: 'dated-slug', slug: 'bitcoin-price-target', question: 'Will BTC close above $150k?', active: true, closed: false, endDate: closeIso, outcomes: '["Yes","No"]', clobTokenIds: '["d1","d2"]', outcomePrices: '["0.5","0.5"]', conditionId: '0xd', feesEnabled: false },
      ]);
    }
    if (u.includes('clob.polymarket.com/book')) return Response.json({ market: '0xd', asset_id: u.includes('d1') ? 'd1' : 'd2', bids: [{ price: '0.49', size: '5000' }], asks: [{ price: '0.51', size: '5000' }] });
    if (u.includes('clob.polymarket.com/fee-rate')) return Response.json({ base_fee: 0 });
    if (u.includes('api.elections.kalshi.com')) return Response.json({ events: [] });
    return new Response('missing', { status: 404 });
  });
  // Query 'bitcoin' matches undated-q on question (pass 1) and dated-slug on slug (pass 2) -> dated-slug must win!
  const picked = await enginePredictionEdge({ query: 'bitcoin' });
  assert.equal(picked.market.id, 'dated-slug', 'Multi-pass search must prefer dated pass-2 match over undated pass-1 match');

  // P2 #3b: expiryTime rejects years < 1970 (preventing Date.UTC(26,...) -> 1926 rollover)
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    if (u.includes('gamma-api.polymarket.com/markets/26')) {
      return Response.json({ id: '26', slug: 'old-yr', question: 'Year 26?', active: true, closed: false, endDate: '0026-01-01T00:00:00Z', outcomes: '["Yes","No"]', clobTokenIds: '["a","b"]', outcomePrices: '["0.5","0.5"]' });
    }
    return new Response('missing', { status: 404 });
  });
  await assert.rejects(
    enginePredictionEdge({ marketId: '26' }),
    (err) => err.statusCode === 503 && /Invalid Polymarket close time/.test(err.message),
    'Year < 1970 (0026-01-01) must be rejected as invalid close time, not mapped to 1926',
  );
});

test('v4.13.0 Inquisitor P2 #2, #4, #5: HTS Data.gov recovers after transient 503, edge_cache skips non-string JSON, news rejects bad entities in <description>', async (t) => {
  // P2 #2: 2027+ skips retired 2025 Data.gov URL and USITC reststop recovers cleanly after transient 503 (no 6h lockout)
  clearHtsScheduleCache();
  const htsMeta = JSON.parse(readFileSync(new URL('./data/hts_meta.json', import.meta.url), 'utf8'));
  const yr = Number(htsMeta.edition.slice(0, 4));
  let fakeNow = Date.UTC(yr, 0, 15, 0, 0, 0);
  t.mock.method(Date, 'now', () => fakeNow);
  const [py, pm, pd] = htsMeta.published.split('-');
  const usPub = `${pm}/${pd}/${py}`;

  let upMode = '503';
  let dgCalls = 0;
  let restCalls = 0;
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    if (u.includes('catalog.data.gov')) { dgCalls++; return new Response('retired', { status: 404 }); }
    if (u.includes('reststop/releaseList')) {
      restCalls++;
      return upMode === '503'
        ? new Response('transient outage', { status: 503 })
        : Response.json([{ name: `${yr}HTSBasic`, description: htsMeta.edition, status: 'current', releaseStartDate: usPub, target: usPub, releaseEndDate: null }]);
    }
    return new Response('unavailable', { status: 503 });
  });
  const fail1 = await lookupPublished('8471300100', 1);
  assert.equal(fail1.schedule.status, 'unconfirmed');
  assert.equal(dgCalls, 0, '2027+ bundled HTS must skip retired 2025 Data.gov URL');
  assert.equal(restCalls, 1);

  // Advance 61s (past 60s negative cache, well under 6h!) and restore reststop -> MUST recover!
  fakeNow += 61_000;
  upMode = 'ok';
  const rec = await lookupPublished('8471300100', 1);
  assert.equal(rec.schedule.status, 'confirmed', 'USITC reststop must recover after transient 503 without 6h lockout');
  assert.equal(restCalls, 2);
  clearHtsScheduleCache();

  // P2 #4: edge_cache must NOT write empty string to L2 when toJSON() returns undefined (both clone:true and clone:false)
  const store = installMockCaches(t);
  clearL1EdgeCache();
  await runEdgeCached('v413:undef-tojson-clone', 60, async () => ({ toJSON() { return undefined; } }), CTX);
  await runEdgeCached('v413:undef-tojson-noclone', 60, async () => ({ toJSON() { return undefined; } }), CTX, null, { clone: false });
  assert.equal(store.size, 0, 'toJSON() => undefined must NOT write empty Response to L2 caches.default');

  // P2 #5: news.js validateXmlEntities rejects malformed entities in discarded <description> while accepting valid XML entities
  const baseRss = (desc) => `<?xml version="1.0"?><rss version="2.0"><channel><item><title>Ok</title><link>https://news.google.com/rss/articles/1</link><description>${desc}</description></item></channel></rss>`;
  assert.equal(readNewsItems(baseRss('&lt;a href=&quot;https://x.com/?a=1&amp;amp;b=2&quot;&gt;&apos;&#65;&#x41;&lt;/a&gt;'), 5).length, 1);
  for (const badDesc of ['&bogus;', 'AT&T unescaped', '&#x110000;', '&#x;', '&#;', '&amp', '&nbsp;']) {
    assert.throws(() => readNewsItems(baseRss(badDesc), 5), `Malformed entity in <description> must fail closed: ${badDesc}`);
  }
});

test('v4.13.0 Omega v4 WSL closure: non-shared Google News gzip CL, script-safe comment/template stripping, L1 stale fetchedAt parity & CR CSV with quoted LF', async (t) => {
  // 1) [P1] Non-shared Google News query accepts decompressed RSS > wire Content-Length while still rejecting truncated bodies
  const rss = '<?xml version="1.0"?><rss version="2.0"><channel><item><title>Apple launches M6 - Reuters</title><link>https://news.google.com/rss/articles/apple1</link><pubDate>Sat, 26 Dec 2026 12:00:00 GMT</pubDate><source url="https://reuters.com">Reuters</source></item></channel></rss>';
  t.mock.method(globalThis, 'fetch', async () => new Response(rss, {
    status: 200,
    headers: { 'content-type': 'application/rss+xml', 'content-length': '120' },
  }));
  const rows = await engineGoogleNews({ queries: ['Apple'], when: '1d', limit: 3, shared: false });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Apple launches M6 - Reuters');

  // Truncated body (decompressed bytes < wire Content-Length) MUST still fail closed
  t.mock.method(globalThis, 'fetch', async () => new Response(rss, {
    status: 200,
    headers: { 'content-type': 'application/rss+xml', 'content-length': String(rss.length + 500) },
  }));
  await assert.rejects(() => engineGoogleNews({ queries: ['Apple'], when: '1d', limit: 3, shared: false }));

  // 2) [P1] Script-aware comment & non-void trailing-slash template stripping preserves real GTM + Google Fonts
  const commentInScript = '<!doctype html><html lang="de"><head><script>const marker = "<!--";</script><script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script><link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet"></head><body><main><h1>Hi</h1></main></body></html>';
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') return Response.json({ Status: 0, Answer: [{ type: 16, data: '"v=DMARC1; p=reject"' }] });
    if (u.pathname === '/') return new Response(commentInScript, { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response('', { status: 404 });
  });
  const euRes = await auditEuSiteCompliance('https://comment-script.example/');
  assert.equal(euRes.dsgvo_privacy.remote_google_fonts_detected, true);
  assert.ok(euRes.dsgvo_privacy.html_trackers_detected.includes('Google Analytics / GTM'));

  const slashAttr = '<script src=https://example.com/>const s = "<template>";</script><p>visible</p><script src="https://www.googletagmanager.com/gtag/js"></script>';
  const stripped = stripTemplateKeepingScripts(slashAttr, { stripComments: true });
  assert.ok(stripped.includes('googletagmanager.com/gtag/js'), 'Unquoted trailing slash on <script> must not be treated as self-closing');

  // 3) [P2] L1 runEdgeCached must NOT re-arm staleIfError or fabricate fetchedAt on already-stale payloads
  clearL1EdgeCache();
  let fakeNow = Date.UTC(2026, 11, 26, 20, 0, 0);
  t.mock.method(Date, 'now', () => fakeNow);
  const origTs = '2026-12-20T00:00:00.000Z';
  const r1 = await runEdgeCached('v413:stale-l1-no-rearm', 2, async () => ({ ok: true, stale: true, fetched_at: origTs }), null, null, { staleIfErrorSec: 3600, staleRetryCooldownMs: 0 });
  assert.equal(r1.cacheStatus, 'MISS');
  fakeNow += 3_000;
  await assert.rejects(
    () => runEdgeCached('v413:stale-l1-no-rearm', 2, async () => { throw new Error('upstream down'); }, null, null, { staleIfErrorSec: 3600, staleRetryCooldownMs: 0 }),
    /upstream down/,
    'Already-stale payload in L1 must NOT re-arm staleIfError past effectiveTtl',
  );
  clearL1EdgeCache();

  // 4) [P2] CR-delimited Shopify CSV with quoted \n inside description parses all rows cleanly
  const { auditAndSanitizeShopifyHtsCsv } = await import('./src/wave2_gap_tools.js');
  const crCsv = 'Title,Variant HS Code,Body\r"Widget A",0101210000,"Line 1\nLine 2"\r"Widget B",101210000,"Desc"\r';
  const csvOut = auditAndSanitizeShopifyHtsCsv(crCsv);
  assert.equal(csvOut.rows_checked, 2);
  assert.equal(csvOut.valid_10_digit_count, 1);
  assert.equal(csvOut.auto_fixed_zero_strips, 1);
  assert.equal(csvOut.issues[0]?.code, 'SHOPIFY-CSV-ZERO-STRIP');

  // 5) [Inquisitor P1/P2] HTML5 abrupt comments <!--> / <!--->, prose `< template >`, non-void <script .../>, L2_HIT stale parity & inch-mark CSV pre-scan
  const abruptHtml = '<!doctype html><html lang="de"><head><!--><!---><script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script><link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet"></head><body><p>a < template > b</p><script src=https://example.com/>const fake = "<img src=x><input type=text>";</script><main><h1>Hi</h1></main></body></html>';
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') return Response.json({ Status: 0, Answer: [{ type: 16, data: '"v=DMARC1; p=reject"' }] });
    if (u.pathname === '/') return new Response(abruptHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response('', { status: 404 });
  });
  const euAbrupt = await auditEuSiteCompliance('https://abrupt-comment.example/');
  assert.equal(euAbrupt.dsgvo_privacy.remote_google_fonts_detected, true, 'HTML5 <!--> / <!---> and prose < template > must not swallow trackers/fonts');
  assert.ok(euAbrupt.dsgvo_privacy.html_trackers_detected.includes('Google Analytics / GTM'));
  assert.equal(euAbrupt.bfsg_accessibility.images_missing_alt, 0, 'Unquoted trailing slash on <script> in stripTagBlockLinear must not leak fake <img>');
  assert.equal(euAbrupt.bfsg_accessibility.inputs_missing_label, 0, 'Unquoted trailing slash on <script> in stripTagBlockLinear must not leak fake <input>');

  // L2_HIT on already-stale payload must NOT re-arm l1StaleUntil or overwrite fetched_at
  const storeL2 = installMockCaches(t);
  clearL1EdgeCache();
  let l2Now = Date.UTC(2026, 11, 26, 20, 0, 0);
  t.mock.method(Date, 'now', () => l2Now);
  await runEdgeCached('v413:l2-stale-no-rearm', 10, async () => ({ ok: true, stale: true, fetched_at: origTs }), CTX, null, { staleIfErrorSec: 3600, staleRetryCooldownMs: 0 });
  assert.ok(storeL2.size >= 1);
  clearL1EdgeCache();
  l2Now += 2_000;
  const r2Hit = await runEdgeCached('v413:l2-stale-no-rearm', 10, async () => { throw new Error('should hit L2'); }, CTX, null, { staleIfErrorSec: 3600, staleRetryCooldownMs: 0 });
  assert.equal(r2Hit.cacheStatus, 'L2_HIT');
  l2Now += 15_000;
  await assert.rejects(
    () => runEdgeCached('v413:l2-stale-no-rearm', 10, async () => { throw new Error('upstream down'); }, CTX, null, { staleIfErrorSec: 3600, staleRetryCooldownMs: 0 }),
    /upstream down/,
    'Cold-isolate L2_HIT on already-stale payload must NOT re-arm staleIfError',
  );
  clearL1EdgeCache();

  // CR-only CSV with mid-field inch mark (10") AND quoted \n, plus CRLF CSV with inch mark AND literal \r before comma
  const crInch = auditAndSanitizeShopifyHtsCsv('Title,Variant HS Code,Body\r10" Widget,8471300100,"line1\nline2"\r20" Gadget,0101210000,ok\r');
  assert.equal(crInch.valid, true);
  assert.equal(crInch.rows_checked, 2);
  const crlfInch = auditAndSanitizeShopifyHtsCsv('10" Title,Variant HS Code,Body\r\n"foo"\r,8471300100,ok\r\n');
  assert.equal(crlfInch.valid, true);
  assert.equal(crlfInch.rows_checked, 1);

  // Linear O(n) anti-DoS guard on 30,000 repeated comments (both --> and --!> forms)
  const tDos0 = performance.now();
  stripTemplateKeepingScripts('<!--x-->'.repeat(30000), { stripComments: true });
  stripTemplateKeepingScripts('<!--x--!>'.repeat(30000), { stripComments: true });
  const dosMs = performance.now() - tDos0;
  assert.ok(dosMs < 250, `Expected linear O(n) comment stripping under 250ms, got ${dosMs.toFixed(1)}ms`);
});
