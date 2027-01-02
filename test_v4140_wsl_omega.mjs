import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { Worker } from 'node:worker_threads';
import worker from './src/index.js';
import { appReviewRows, engineSeoGeo } from './src/engines_core.js';
import { preprocessEudrInput } from './src/reddit_gap_tools.js';
import { auditEuSiteCompliance, validateEinvoiceXml } from './src/engines_compliance.js';
import { readPodcastContact, validNewsWindow } from './src/news.js';
import { catalogStatus, clearHtsIndexCache, clearHtsScheduleCache, lookupPublished } from './src/hts.js';
import {
  assertSafePublicHttpUrl, csvSafeCell, escHtml, escXml, parseRssItems,
  safeJsonLd, safeStr, sanitizeOdsql, sanitizeToken, sha256Hex, stripTemplateKeepingScripts,
} from './src/utils.js';
import { renderActorsHtml } from './src/actors_html.js';
import { clearL1EdgeCache, isFreeDemoAllowed } from './src/edge_cache.js';
import { cachedStaticHydrated, clearEdgeMemo, clearStaticMemo } from './src/ssr_kit.js';
import { auditUcpAndAgenticCommerce } from './src/engines_ucp.js';
import { buildStandardChallenge, DEFAULT_PAY_TO_BASE, DEFAULT_X402_ORIGIN, handleX402Request, paymentRequiredResponse, X402_ENDPOINTS } from './src/x402.js';
import { buildMppChallengeHeader, clearMppReplayCache, keccak256Hex, settleMppCredential, TEMPO_CHAIN_ID, TEMPO_USDC_ASSET, toBase64UrlUtf8 } from './src/mpp.js';
import { buildOpenApi } from './src/openapi.js';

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
    clearStaticMemo();
  });
  return store;
}

function encodeRlpLength(len, offset) {
  if (len < 56) return Uint8Array.of(offset + len);
  const hex = len.toString(16);
  const b = Uint8Array.from(Buffer.from(hex.length & 1 ? '0' + hex : hex, 'hex'));
  return Uint8Array.from([offset + 55 + b.length, ...b]);
}
function rlpEncode(item) {
  if (Array.isArray(item)) {
    const parts = item.map(rlpEncode);
    const total = parts.reduce((s, p) => s + p.length, 0);
    const hdr = encodeRlpLength(total, 0xc0);
    const out = new Uint8Array(hdr.length + total);
    out.set(hdr, 0);
    let pos = hdr.length;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    return out;
  }
  const bytes = item instanceof Uint8Array ? item : new Uint8Array(0);
  if (bytes.length === 1 && bytes[0] < 0x80) return bytes;
  const hdr = encodeRlpLength(bytes.length, 0x80);
  const out = new Uint8Array(hdr.length + bytes.length);
  out.set(hdr, 0);
  out.set(bytes, hdr.length);
  return out;
}
function rlpUint(n) {
  const v = BigInt(n);
  if (v === 0n) return new Uint8Array(0);
  const hex = v.toString(16);
  return Uint8Array.from(Buffer.from(hex.length & 1 ? '0' + hex : hex, 'hex'));
}
function makeTip20Tx({ amount = '15000', nonce = 1n, maxPrio = 1n, maxFee = 2n, gasLimit = 100_000n } = {}) {
  const calldataHex = 'a9059cbb' + DEFAULT_PAY_TO_BASE.replace(/^0x/i, '').toLowerCase().padStart(64, '0') + BigInt(amount).toString(16).padStart(64, '0');
  const fields = [
    rlpUint(TEMPO_CHAIN_ID), rlpUint(nonce), rlpUint(maxPrio), rlpUint(maxFee), rlpUint(gasLimit),
    Uint8Array.from(Buffer.from(TEMPO_USDC_ASSET.replace(/^0x/i, ''), 'hex')),
    rlpUint(0n), Uint8Array.from(Buffer.from(calldataHex, 'hex')), [],
    rlpUint(0n), Uint8Array.from(Buffer.from('11'.repeat(32), 'hex')), Uint8Array.from(Buffer.from('22'.repeat(32), 'hex')),
  ];
  const rlp = rlpEncode(fields);
  const raw = new Uint8Array(1 + rlp.length);
  raw[0] = 0x02;
  raw.set(rlp, 1);
  return { rawHex: '0x' + Buffer.from(raw).toString('hex'), txHash: keccak256Hex(raw) };
}

// ============================================================================
// 1. P0/P1/P2 ReDoS Elimination (<10ms on 50-176 KB torture inputs) + Parity
// ============================================================================
test('v4.14.0 ReDoS #1-2: engineSeoGeo & appReviewRows run in <10ms on 50KB torture inputs and parse valid tags accurately', async (t) => {
  // 1a) engineSeoGeo 50KB cubic torture payload (warm up fetch/stream once, then assert <10ms)
  const metaTorture = '<meta name="description" '.repeat(1100) + '<link rel="canonical" '.repeat(1100) + '<title>'.repeat(1000) + '>';
  t.mock.method(globalThis, 'fetch', async () => new Response(metaTorture, { status: 200, headers: { 'content-type': 'text/html' } }));
  await engineSeoGeo({ urls: ['https://redos-seo-warm.example'], checkAux: false });
  const t0 = performance.now();
  const [tortureRes] = await engineSeoGeo({ urls: ['https://redos-seo.example'], checkAux: false });
  const seoMs = performance.now() - t0;
  assert.ok(seoMs < 10, `engineSeoGeo 50KB torture took ${seoMs.toFixed(2)}ms (expected <10ms)`);
  assert.equal(tortureRes.meta_description_len, 0);
  assert.equal(tortureRes.canonical, '');

  // 1b) Positive control: both normal and reversed attribute order on <meta> & <link>
  const goodHtml = '<!doctype html><html><head><title>  Fast  Site </title><meta content="Edge desc" name="description"><link href="https://good.example/p" rel="canonical"><meta name="viewport" content="width=device-width"></head><body><h1>Hi</h1></body></html>';
  t.mock.method(globalThis, 'fetch', async () => new Response(goodHtml, { status: 200, headers: { 'content-type': 'text/html' } }));
  const [goodRes] = await engineSeoGeo({ urls: ['https://good.example/p'], checkAux: false });
  assert.equal(goodRes.title, 'Fast Site');
  assert.equal(goodRes.meta_description_len, 9);
  assert.equal(goodRes.canonical, 'https://good.example/p');
  assert.equal(goodRes.has_viewport, true);

  // 2a) appReviewRows 50KB cubic torture payload (<10ms)
  const scriptTorture = '<script id="serialized-server-data" '.repeat(1500);
  assert.ok(scriptTorture.length >= 50_000);
  const t1 = performance.now();
  assert.throws(() => appReviewRows(scriptTorture, '123', 'us'));
  const appMs = performance.now() - t1;
  assert.ok(appMs < 10, `appReviewRows 54KB torture took ${appMs.toFixed(2)}ms (expected <10ms)`);

  // 2b) Positive control: valid App Store serialized-server-data JSON
  const validAppHtml = '<html><script type="application/json" id="serialized-server-data">{"reviews":[{"$kind":"Review","id":"r1","rating":5,"title":"Great","contents":"Solid app"}]}</script></html>';
  const rows = appReviewRows(validAppHtml, '123', 'us');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Great');
  assert.equal(rows[0].rating, 5);
});

test('v4.14.0 ReDoS #3: parseKmlToGeoJson runs in <5ms on 176KB KML torture input and converts valid KML', () => {
  const kmlTorture = '<kml>' + '<Placemark><coordinates>'.repeat(7500);
  assert.ok(kmlTorture.length >= 176_000);
  const t0 = performance.now();
  const bad = preprocessEudrInput(kmlTorture);
  const kmlMs = performance.now() - t0;
  assert.ok(kmlMs < 5, `parseKmlToGeoJson 176KB torture took ${kmlMs.toFixed(2)}ms (expected <5ms)`);
  assert.ok(bad.error);

  const validKml = '<?xml version="1.0"?><kml><Document><Placemark><name><![CDATA[Farm Alpha]]></name><Point><coordinates>-75.5,4.6,0</coordinates></Point></Placemark></Document></kml>';
  const ok = preprocessEudrInput(validKml);
  assert.equal(ok.error, undefined);
  assert.equal(ok.sourceFormat, 'kml');
  assert.equal(ok.geojson.features.length, 1);
  assert.equal(ok.geojson.features[0].properties.ProducerName, 'Farm Alpha');
  assert.deepEqual(ok.geojson.features[0].geometry.coordinates, [-75.5, 4.6]);
});

test('v4.14.0 ReDoS #4 & Entities: validateEinvoiceXml early-returns on UNKNOWN, runs linear on 50KB CII, and never double-decodes &#38;lt;', async (t) => {
  // 4a) Early-return on UNKNOWN syntax (<10ms on 50KB)
  const unkXml = '<NotAnInvoice>' + '<TaxTotalAmount>'.repeat(3200);
  const t0 = performance.now();
  const unk = validateEinvoiceXml(unkXml);
  const unkMs = performance.now() - t0;
  assert.ok(unkMs < 10, `validateEinvoiceXml UNKNOWN 51KB took ${unkMs.toFixed(2)}ms (expected <10ms)`);
  assert.equal(unk.valid, false);
  assert.equal(unk.syntax, 'UNKNOWN');
  assert.equal(unk.invoice, null);
  assert.equal(unk.errors.length, 1);

  // 4b) Valid well-formed CII with 50KB+ monetary/attribute elements inside totals (<10ms)
  const ciiTorture = '<rsm:CrossIndustryInvoice><rsm:ExchangedDocument><ram:ID>INV-1</ram:ID></rsm:ExchangedDocument><rsm:SupplyChainTradeTransaction><ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:SpecifiedTradeSettlementHeaderMonetarySummation>'
    + '<ram:AllowanceTotalAmount currencyID="EUR">0.00</ram:AllowanceTotalAmount>'.repeat(700)
    + '<ram:TaxBasisTotalAmount currencyID="EUR">100.00</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">19.00</ram:TaxTotalAmount><ram:GrandTotalAmount currencyID="EUR">119.00</ram:GrandTotalAmount><ram:DuePayableAmount currencyID="EUR">119.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>';
  assert.ok(ciiTorture.length >= 50_000);
  const t1 = performance.now();
  const ciiRes = validateEinvoiceXml(ciiTorture);
  const ciiMs = performance.now() - t1;
  assert.ok(ciiMs < 10, `validateEinvoiceXml CII 50KB took ${ciiMs.toFixed(2)}ms (expected <10ms)`);
  assert.equal(ciiRes.syntax, 'CII_D16B');
  // Inconsistent currencyID in totals still caught accurately
  const ciiBadCur = ciiTorture.replace('TaxBasisTotalAmount currencyID="EUR"', 'TaxBasisTotalAmount currencyID="USD"');
  const ciiBadRes = validateEinvoiceXml(ciiBadCur);
  assert.ok(ciiBadRes.errors.some((e) => e.includes('CURRENCY:')), 'Inconsistent currencyID in CII totals must still be rejected');

  // 4c) Single-pass decodeXmlEntities: &#38;lt; -> &lt; (NOT <), &amp;lt; -> &lt;
  const ublEntityXml = `<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2">
    <cbc:ID>INV-&#38;lt;1&#38;gt;</cbc:ID>
    <cbc:IssueDate>2026-12-26</cbc:IssueDate>
    <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
    <cac:AccountingSupplierParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>ACME &amp;lt;GmbH&amp;gt; &#x41;&#66;</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
    <cac:AccountingCustomerParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>Buyer AG</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>
    <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">19.00</cbc:TaxAmount></cac:TaxTotal>
    <cac:LegalMonetaryTotal>
      <cbc:TaxExclusiveAmount currencyID="EUR">100.00</cbc:TaxExclusiveAmount>
      <cbc:TaxInclusiveAmount currencyID="EUR">119.00</cbc:TaxInclusiveAmount>
      <cbc:PayableAmount currencyID="EUR">119.00</cbc:PayableAmount>
    </cac:LegalMonetaryTotal>
  </ubl:Invoice>`;
  const entRes = validateEinvoiceXml(ublEntityXml);
  assert.equal(entRes.valid, true, JSON.stringify(entRes.errors));
  assert.equal(entRes.invoice.invoice_number, 'INV-&lt;1&gt;');
  assert.equal(entRes.invoice.seller_name, 'ACME &lt;GmbH&gt; AB');

  // 4d) auditEuSiteCompliance 50KB <html / <label / <img / <input torture (<10ms)
  const bfsgTorture = '<html '.repeat(4500) + '<label '.repeat(4000) + '<img '.repeat(1000) + '<input '.repeat(1000);
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') return Response.json({ Status: 3 });
    if (u.pathname === '/') return new Response(bfsgTorture, { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response('', { status: 404 });
  });
  const t2 = performance.now();
  const bfsgRes = await auditEuSiteCompliance('https://bfsg-redos.example/');
  const bfsgMs = performance.now() - t2;
  assert.ok(bfsgMs < 20, `auditEuSiteCompliance 60KB torture took ${bfsgMs.toFixed(2)}ms (expected <20ms)`);
  assert.equal(bfsgRes.bfsg_accessibility.has_html_lang, false);
});

test('v4.14.0 ReDoS #5-6: news.js email cap + validNewsWindow non-throw, hts catalogStatus & utils parseRssItems (<10ms)', () => {
  // 5a) readPodcastContact checks email.length <= 254 BEFORE regex
  const hugeEmail = 'a'.repeat(50_000) + '@example.com';
  const podXml = `<rss><channel><title>Show</title><itunes:email>${hugeEmail}</itunes:email></channel></rss>`;
  const t0 = performance.now();
  assert.equal(readPodcastContact(podXml), '');
  const podMs = performance.now() - t0;
  assert.ok(podMs < 10, `readPodcastContact 50KB email took ${podMs.toFixed(2)}ms`);

  // 5b) validNewsWindow returns false instead of throwing on corrupt cache entries
  assert.equal(validNewsWindow(null, 'NVIDIA', 180), false);
  assert.equal(validNewsWindow({
    fetched: new Date().toISOString(),
    rows: [{ query: 'NVIDIA', title: 'Bad', google_news_url: 'javascript:alert(1)', source_name: 'X', source_url: '', published_utc: 'not-a-date' }],
  }, 'NVIDIA', 180), false);

  // 6a) hts catalogStatus 50KB <script type="application/ld+json"> torture (<10ms)
  const ldTorture = '<script type="application/ld+json">'.repeat(1600);
  const t1 = performance.now();
  assert.equal(catalogStatus(ldTorture, Date.now()), null);
  const ldMs = performance.now() - t1;
  assert.ok(ldMs < 10, `catalogStatus 54KB torture took ${ldMs.toFixed(2)}ms`);

  // 6b) utils parseRssItems 50KB <item> & <source torture (<10ms) + positive parse
  const rssTorture = '<item>'.repeat(8500);
  const srcTorture = '<item>' + '<source '.repeat(6500) + '</item>';
  const t2 = performance.now();
  assert.deepEqual(parseRssItems(rssTorture, 50), []);
  const srcOut = parseRssItems(srcTorture, 50);
  const rssMs = performance.now() - t2;
  assert.ok(rssMs < 10, `parseRssItems 100KB torture took ${rssMs.toFixed(2)}ms`);
  assert.equal(srcOut.length, 1);
  assert.equal(srcOut[0].sourceUrl, '');

  const validRss = '<rss><channel><item><title><![CDATA[Chip & Co]]></title><link>https://x.test/1</link><dc:date>2026-12-26</dc:date><source url="https://pub.test?a=1&amp;b=2">Pub</source></item></channel></rss>';
  const parsed = parseRssItems(validRss, 10);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'Chip & Co');
  assert.equal(parsed[0].pubDate, '2026-12-26');
  assert.equal(parsed[0].source, 'Pub');
  assert.equal(parsed[0].sourceUrl, 'https://pub.test?a=1&b=2');
});

// ============================================================================
// 2. Edge CPU Optimizations: HTS Sharding, Parallel OIDC, RSA Key Cache, /compare, pSEO L2, Cold 402
// ============================================================================
test('v4.14.0 CPU #1: HTS sharded numeric vs text lookup parity, zero mcp_meta fetch on REST duty/kyb, and parallel OIDC + CryptoKey cache + waitUntil L2', async (t) => {
  // 1a) Parity between sharded numeric lookup and full hts.json
  const fullHts = JSON.parse(readFileSync(new URL('./assets/_internal/hts.json', import.meta.url), 'utf8'));
  const shardMeta = JSON.parse(readFileSync(new URL('./assets/_internal/hts_meta.json', import.meta.url), 'utf8'));
  assert.equal(shardMeta.edition, fullHts.edition);
  assert.equal(shardMeta.chapters.length, Object.keys(fullHts.chapters).length);

  clearHtsIndexCache();
  clearHtsScheduleCache();
  const seenAssets = [];
  const shardAssets = {
    async fetch(req) {
      const name = new URL(req.url).pathname.replace(/^\/_internal\//, '');
      seenAssets.push(name);
      if (name === 'hts_meta.json') return Response.json(shardMeta);
      if (name.startsWith('hts_ch/')) {
        const ch = name.slice(7, 9);
        return fullHts.chapters[ch] ? new Response(fullHts.chapters[ch], { status: 200 }) : new Response('missing', { status: 404 });
      }
      if (name === 'hts.json') return Response.json(fullHts);
      return new Response('missing', { status: 404 });
    },
  };
  t.mock.method(globalThis, 'fetch', async () => new Response('down', { status: 503 }));

  const numRows = await lookupPublished('8471.30.0100', 1, shardAssets, CTX);
  assert.equal(numRows.length, 1);
  assert.equal(numRows[0].hts_code, '8471.30.01.00');
  assert.equal(numRows[0].general_duty, 'Free');
  assert.deepEqual([...seenAssets].sort(), ['hts_ch/84.tsv', 'hts_meta.json'], 'Numeric lookup must NOT fetch 4.13MB hts.json');

  // Non-existent chapter 77 returns [] cleanly without error
  const ch77 = await lookupPublished('7701.00.0000', 1, shardAssets, CTX);
  assert.equal(ch77.length, 0);

  // Text description search loads hts.json lazily and returns matches
  const txtRows = await lookupPublished('copper', 3, shardAssets, CTX);
  assert.equal(txtRows.length, 3);
  assert.ok(seenAssets.includes('hts.json'), 'Text search must load hts.json lazily');

  // 1b) Parallel ATTESTATION + JWKS fetch, RSA CryptoKey caching, and ctx.waitUntil L2 put
  const store = installMockCaches(t);
  clearHtsScheduleCache();
  const htsMetaDisk = JSON.parse(readFileSync(new URL('./data/hts_meta.json', import.meta.url), 'utf8'));
  const nowMs = Date.UTC(Number(htsMetaDisk.edition.slice(0, 4)), 11, 26, 12, 0, 0);
  t.mock.method(Date, 'now', () => nowMs);
  const b64u = (buf) => Buffer.from(buf).toString('base64url');
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'v414-k1', use: 'sig', alg: 'RS256' };
  const checkedAt = new Date(nowMs - 30_000).toISOString();
  const expiresAt = new Date(nowMs + 24 * 3600_000).toISOString();
  const canonical = `hts-attestation-v1\n${htsMetaDisk.edition}\n${htsMetaDisk.published}\n${htsMetaDisk.url}\n${checkedAt}\n${expiresAt}`;
  const digestHex = await sha256Hex(canonical);
  const hdrB64 = b64u(JSON.stringify({ alg: 'RS256', kid: 'v414-k1', typ: 'JWT' }));
  const payB64 = b64u(JSON.stringify({
    iss: 'https://token.actions.githubusercontent.com',
    repository: 'ijgc1020/ultrathink-api-gateway',
    repository_owner_id: '154393382',
    ref: 'refs/heads/main',
    job_workflow_ref: 'ijgc1020/ultrathink-api-gateway/.github/workflows/upstream-canaries.yml@refs/heads/main',
    aud: `hts-attestation-v1:${digestHex}`,
    iat: Math.floor((nowMs - 30_000) / 1000),
    exp: Math.floor((nowMs + 300_000) / 1000),
  }));
  const sigBuf = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(`${hdrB64}.${payB64}`));
  const attText = JSON.stringify({
    v: 1, sources: ['usitc_archive', 'usitc_reststop'], edition: htsMetaDisk.edition, published: htsMetaDisk.published,
    url: htsMetaDisk.url, checked_at: checkedAt, expires_at: expiresAt,
    oidc_header_b64u: hdrB64, oidc_payload_b64u: payB64, oidc_sig_b64u: b64u(new Uint8Array(sigBuf)),
  });
  const jwksText = JSON.stringify({ keys: [jwk] });

  let inFlightOidc = 0;
  let maxConcurrentOidc = 0;
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    if (u.includes('hts_attestation.json') || u.includes('token.actions.githubusercontent.com/.well-known/jwks')) {
      inFlightOidc++;
      if (inFlightOidc > maxConcurrentOidc) maxConcurrentOidc = inFlightOidc;
      await new Promise((r) => setTimeout(r, 15));
      inFlightOidc--;
      return new Response(u.includes('jwks') ? jwksText : attText, { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('down', { status: 503 });
  });
  const waitPromises = [];
  const ctxSpy = { waitUntil(p) { waitPromises.push(p); } };
  const verified = await lookupPublished('8471.30.0100', 1, shardAssets, ctxSpy);
  assert.equal(verified.schedule.status, 'confirmed');
  assert.equal(verified.schedule.verified_via, 'usitc_oidc_attestation');
  assert.equal(maxConcurrentOidc, 2, 'ATTESTATION_URL and GITHUB_JWKS_URL must be fetched in parallel when JWKS is cold');
  assert.equal(waitPromises.length, 1, 'L2 schedule cache put must run inside ctx.waitUntil');
  await Promise.all(waitPromises);
  assert.equal(store.size, 1, 'L2 schedule cache put must populate caches.default');
  clearHtsIndexCache();
  clearHtsScheduleCache();
});

test('v4.14.0 CPU #2: Cold workerd REST /v1/import-duty-calc & /v1/eu-kyb-registry skip mcp_meta.json, and /ai-bot-robots-checker skips legal/actors & hits L2 static cache with 0 asset fetches', async () => {
  const indexUrl = new URL('./src/index.js', import.meta.url).href;
  const assetDirUrl = new URL('./assets/_internal/', import.meta.url).href;
  const out = await new Promise((resolve, reject) => {
    const w = new Worker(`
      import { readFileSync } from 'node:fs';
      import { parentPort, workerData } from 'node:worker_threads';
      const diskMap = new Map(workerData.files.map((f) => [f, readFileSync(new URL(f, workerData.assetDirUrl), 'utf8')]));
      process.getBuiltinModule = undefined;
      const l2Store = new Map();
      Object.defineProperty(globalThis, 'caches', {
        configurable: true,
        value: {
          default: {
            async match(req) {
              const hit = l2Store.get(typeof req === 'string' ? req : req.url);
              return hit ? hit.clone() : undefined;
            },
            async put(req, res) {
              l2Store.set(typeof req === 'string' ? req : req.url, res.clone());
            },
          },
        },
      });
      globalThis.fetch = async () => new Response('down', { status: 503 });
      const { default: worker } = await import(workerData.indexUrl);
      const { clearStaticMemo } = await import(workerData.ssrKitUrl);
      const fetched = [];
      const waits = [];
      const env = {
        GATEWAY_AUTH_MODE: 'open',
        US_TARIFF_SOURCE: 'published',
        ASSETS: {
          async fetch(req) {
            const name = new URL(typeof req === 'string' ? req : req.url).pathname.replace(/^\\/_internal\\//, '');
            fetched.push(name);
            const text = diskMap.get(name);
            return text !== undefined ? new Response(text, { status: 200 }) : new Response('missing', { status: 404 });
          },
        },
      };
      const ctx = { waitUntil(p) { waits.push(p); } };
      // 1) /v1/import-duty-calc unknown selector rejects 400 with 0 mcp_meta.json fetch
      const dutyBad = await worker.fetch(new Request('https://api.eurocompliancestudio.com/v1/import-duty-calc?bad_param=1&value_usd=100'), env, ctx);
      const dutyOk = await worker.fetch(new Request('https://api.eurocompliancestudio.com/v1/import-duty-calc?hts=8471300100&value_usd=100'), env, ctx);
      const kybBad = await worker.fetch(new Request('https://api.eurocompliancestudio.com/v1/eu-kyb-registry?unknown=1'), env, ctx);
      const dutyKybFetched = [...fetched];
      fetched.length = 0;

      // 2) Cold pSEO /ai-bot-robots-checker fetches ONLY pseo, gap_tools, ui_bundle (NO legal.json, NO actors.json)
      const pseo1 = await worker.fetch(new Request('https://eurocompliancestudio.com/ai-bot-robots-checker'), env, ctx);
      await Promise.all(waits.splice(0));
      const pseoColdFetched = [...fetched].sort();
      fetched.length = 0;

      // 3) Simulate cold isolate on warm POP (clear L1 STATIC_MEMO; keep L2 caches.default)
      clearStaticMemo();
      const pseo2 = await worker.fetch(new Request('https://eurocompliancestudio.com/ai-bot-robots-checker'), env, ctx);
      const pseoWarmEdgeFetched = [...fetched];

      parentPort.postMessage({
        dutyBadStatus: dutyBad.status,
        dutyOkStatus: dutyOk.status,
        kybBadStatus: kybBad.status,
        dutyKybFetched,
        pseo1Status: pseo1.status,
        pseoColdFetched,
        pseo2Status: pseo2.status,
        pseo2EdgeHdr: pseo2.headers.get('x-edge-cache'),
        pseoWarmEdgeFetched,
      });
    `, {
      eval: true,
      workerData: {
        indexUrl,
        ssrKitUrl: new URL('./src/ssr_kit.js', import.meta.url).href,
        assetDirUrl,
        files: ['actors.json', 'gap_tools.json', 'hts.json', 'hts_meta.json', 'hts_ch/84.tsv', 'legal.json', 'mcp_meta.json', 'pseo.json', 'ui_bundle.json'],
      },
    });
    w.once('message', resolve);
    w.once('error', reject);
    w.once('exit', (c) => { if (c !== 0) reject(new Error(`Worker exited ${c}`)); });
  });

  assert.equal(out.dutyBadStatus, 400);
  assert.equal(out.dutyOkStatus, 200);
  assert.equal(out.kybBadStatus, 400);
  assert.ok(!out.dutyKybFetched.includes('mcp_meta.json'), 'REST /v1/import-duty-calc & /v1/eu-kyb-registry must NOT fetch mcp_meta.json');
  assert.ok(!out.dutyKybFetched.includes('hts.json'), 'Numeric /v1/import-duty-calc must NOT fetch full hts.json');
  assert.deepEqual(out.dutyKybFetched.sort(), ['hts_ch/84.tsv', 'hts_meta.json']);

  assert.equal(out.pseo1Status, 200);
  assert.deepEqual(out.pseoColdFetched, ['gap_tools.json', 'pseo.json', 'ui_bundle.json'], '/ai-bot-robots-checker must NOT fetch legal.json or actors.json');
  assert.equal(out.pseo2Status, 200);
  assert.equal(out.pseo2EdgeHdr, 'STATIC-EDGE');
  assert.deepEqual(out.pseoWarmEdgeFetched, [], 'Warm POP L2 static hit must fetch 0 env.ASSETS files');
});

test('v4.14.0 CPU #3: /compare lowercase cache key + deferred assets, ucp 16KB /llms.txt + 404 no __privateUpstream, lazy actors_html & precomputed 402', async (t) => {
  // 3a) actors_html lazy Intl.NumberFormat works identically
  const actorsHtml = renderActorsHtml(SITE);
  assert.ok(actorsHtml.includes('Apify Actor'));

  // 3b) engines_ucp: 40KB /llms.txt succeeds under 16KB cap AND 404 Cache-Control: no-store never sets __privateUpstream
  const bigLlms = '# Brand AI Index\n\n> Storefront catalog.\n\n' + '- [Item](https://shop.example/p)\n'.repeat(1200);
  assert.ok(bigLlms.length > 30_000);
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.pathname === '/llms.txt') return new Response(bigLlms, { status: 200, headers: { 'content-type': 'text/plain' } });
    if (u.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { status: 200, headers: { 'content-type': 'text/plain' } });
    if (u.pathname === '/') return new Response('<html><body>ok</body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response('missing', { status: 404, headers: { 'cache-control': 'private, no-store' } });
  });
  const ucpOut = await auditUcpAndAgenticCommerce('https://llms-cap-v414.example', { noCache: true });
  assert.equal(ucpOut.has_llms_txt, true, 'Large >16KB /llms.txt must still be detected as valid');
  assert.equal(Boolean(ucpOut.__privateUpstream), false, 'HTTP 404 with Cache-Control: no-store must NOT set __privateUpstream');

  // 3c) /compare normalizes domA/domB lowercase before cache key (ALLBIRDS.COM hits allbirds.com cache)
  const store = installMockCaches(t);
  clearEdgeMemo();
  let compareFetches = 0;
  t.mock.method(globalThis, 'fetch', async (raw) => {
    compareFetches++;
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { status: 200, headers: { 'content-type': 'text/plain' } });
    if (u.pathname === '/') return new Response('<html><body>ok</body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response('missing', { status: 404 });
  });
  const waits = [];
  const ctxSpy = { waitUntil(p) { waits.push(p); } };
  const c1 = await worker.fetch(new Request(`${SITE}/compare?a=allbirds-v414.example&b=amazon-v414.example&format=md`), OPEN_ENV, ctxSpy);
  assert.equal(c1.status, 200);
  await Promise.all(waits.splice(0));
  const afterFirst = compareFetches;
  const c2 = await worker.fetch(new Request(`${SITE}/compare?a=ALLBIRDS-V414.EXAMPLE&b=AMAZON-V414.EXAMPLE&format=md`), OPEN_ENV, ctxSpy);
  assert.equal(c2.status, 200);
  assert.equal(c2.headers.get('x-edge-cache'), 'MEM-HIT');
  assert.equal(compareFetches, afterFirst, 'Uppercase /compare domains must reuse lowercase cache key');
  assert.equal(store.size, 1);

  // 3d) Precomputed cold 402 matches dynamic buildStandardChallenge bit-for-bit
  for (const spec of X402_ENDPOINTS) {
    assert.ok(spec.defaultChallenge?.body && spec.defaultChallenge?.encoded, `${spec.path} missing precomputed defaultChallenge`);
    const dynamic = buildStandardChallenge(spec, DEFAULT_X402_ORIGIN, null, 'Payment Required');
    assert.equal(spec.defaultChallenge.body, dynamic.body, `${spec.path} precomputed body drifted`);
    assert.equal(spec.defaultChallenge.encoded, dynamic.encoded, `${spec.path} precomputed header drifted`);
    const res402 = paymentRequiredResponse(spec, DEFAULT_X402_ORIGIN, OPEN_ENV);
    assert.equal(res402.status, 402);
    assert.equal(res402.headers.get('payment-required'), dynamic.encoded);
    assert.equal(await res402.text(), dynamic.body);
  }
});

// ============================================================================
// 3. Security, Protocol, Contract & OpenAPI 3.1 Fixes
// ============================================================================
test('v4.14.0 High Bug #1: /v1/demo/company-compliance-dd allows allowlisted demo URLs when q is omitted and still gates non-allowlisted inputs', async (t) => {
  // Unit allowlist checks
  assert.equal(isFreeDemoAllowed('compliance', { url: 'https://eurocompliancestudio.com' }), true);
  assert.equal(isFreeDemoAllowed('compliance', { url: 'https://example.com' }), true);
  assert.equal(isFreeDemoAllowed('compliance', { url: 'https://mistral.ai' }), true);
  assert.equal(isFreeDemoAllowed('compliance', { q: 'mistral', url: 'https://mistral.ai' }), true);
  assert.equal(isFreeDemoAllowed('compliance', { url: 'https://evil.example' }), false);
  assert.equal(isFreeDemoAllowed('compliance', { q: 'acme-corp', url: 'https://eurocompliancestudio.com' }), false);
  assert.equal(isFreeDemoAllowed('compliance', { q: 'mistral', url: 'https://evil.example' }), false);
  assert.equal(isFreeDemoAllowed('compliance', {}), false);

  // Full Worker HTTP 200 on /v1/demo/company-compliance-dd?url=https://eurocompliancestudio.com
  clearL1EdgeCache();
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = new URL(typeof raw === 'string' ? raw : raw.url);
    if (u.hostname === 'cloudflare-dns.com' || u.hostname === 'dns.google') {
      const data = u.searchParams.get('name')?.startsWith('_dmarc.') ? '"v=DMARC1; p=reject"' : '"v=spf1 -all"';
      return Response.json({ Status: 0, Answer: [{ type: 16, data }] });
    }
    return new Response('missing', { status: 404 });
  });
  const okRes = await worker.fetch(new Request(`${API}/v1/demo/company-compliance-dd?url=https://eurocompliancestudio.com`), OPEN_ENV, CTX);
  assert.equal(okRes.status, 200, 'Allowlisted demo URL on /v1/demo/company-compliance-dd must return HTTP 200');
  const body = await okRes.json();
  assert.equal(body.tier, 'free_sandbox_demo');
  assert.ok(body.site_compliance?.compliance_score >= 0);

  const badUrl = await worker.fetch(new Request(`${API}/v1/demo/company-compliance-dd?url=https://evil.example`), OPEN_ENV, CTX);
  assert.equal(badUrl.status, 402);
  const badQuery = await worker.fetch(new Request(`${API}/v1/demo/company-compliance-dd?q=acme-corp&url=https://eurocompliancestudio.com`), OPEN_ENV, CTX);
  assert.equal(badQuery.status, 402);
});

test('v4.14.0 P1 MPP Pull-Mode DoS Hardening: rejects zero/low gas pre-flight & burns rejected pull challenge/tx to KV across isolates', async () => {
  clearMppReplayCache();
  const kvMap = new Map();
  const kv = {
    async get(k) { return kvMap.has(k) ? kvMap.get(k) : null; },
    async put(k, v) { kvMap.set(k, String(v)); },
  };
  const secret = 'b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1';
  const env = { GATEWAY_AUTH_MODE: 'open', MPP_SECRET_KEY: secret, MPP_REPLAY_KV: kv };
  const spec = X402_ENDPOINTS.find((s) => s.id === 'x402WebExtract');
  const validResult = structuredClone(spec.outputExample);

  const parseWwwAuth = (header) => {
    const params = {};
    for (const [, k, v] of header.slice(8).matchAll(/([a-zA-Z]+)="((?:\\.|[^"\\])*)"/g)) {
      params[k] = v.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
    return params;
  };

  // 1) Pre-execution guard blocks low gasLimit (<21000) and maxFee < maxPrio BEFORE executing engine
  const hdr1 = await buildMppChallengeHeader(spec, API, env, DEFAULT_PAY_TO_BASE);
  const ch1 = parseWwwAuth(hdr1);
  let engineCalls = 0;
  for (const badTx of [
    makeTip20Tx({ gasLimit: 100n }),
    makeTip20Tx({ maxPrio: 10n, maxFee: 5n }),
    makeTip20Tx({ maxPrio: 0n, maxFee: 0n }),
  ]) {
    const cred = toBase64UrlUtf8(JSON.stringify({
      challenge: { id: ch1.id, realm: ch1.realm, method: ch1.method, intent: ch1.intent, request: ch1.request, expires: ch1.expires, opaque: ch1.opaque },
      payload: { type: 'transaction', signature: badTx.rawHex },
    }));
    const r = await handleX402Request(
      new Request(`${API}${spec.path}?url=https://example.com`, { headers: { authorization: `Payment ${cred}` } }),
      env, API, spec, async () => { engineCalls++; return validResult; },
    );
    assert.equal(r.status, 402);
    assert.equal((await r.json()).invalidReason, 'invalid_transaction_gas_or_fee');
  }
  assert.equal(engineCalls, 0, 'Invalid gas/fee pull txs must be rejected BEFORE engine execution');

  // 2) Rejected pull tx (insufficient funds) burns idKey & txKey into MPP_REPLAY_KV across isolate clears
  const { rawHex: unfundedTx, txHash } = makeTip20Tx({ nonce: 42n });
  const unfundedCred = toBase64UrlUtf8(JSON.stringify({
    challenge: { id: ch1.id, realm: ch1.realm, method: ch1.method, intent: ch1.intent, request: ch1.request, expires: ch1.expires, opaque: ch1.opaque },
    payload: { type: 'transaction', signature: unfundedTx },
  }));
  const rejRes = await handleX402Request(
    new Request(`${API}${spec.path}?url=https://example.com`, { headers: { authorization: `Payment ${unfundedCred}` } }),
    env, API, spec, async () => { engineCalls++; return validResult; },
    { fetchImpl: async () => Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'insufficient funds for gas * price + value' } }) },
  );
  assert.equal(rejRes.status, 402);
  assert.equal(engineCalls, 1);
  assert.equal(kvMap.has(`mpp:id:${ch1.id}`), true, 'Rejected pull challenge idKey must be persisted to MPP_REPLAY_KV');
  assert.equal(kvMap.has(`mpp:tx:${txHash}`), true, 'Rejected pull txKey must be persisted to MPP_REPLAY_KV');

  // Clear isolate RAM (simulating fresh isolate in another POP) -> replay blocked BEFORE engine execution!
  clearMppReplayCache();
  const replayRes = await handleX402Request(
    new Request(`${API}${spec.path}?url=https://example.com`, { headers: { authorization: `Payment ${unfundedCred}` } }),
    env, API, spec, async () => { engineCalls++; return validResult; },
  );
  assert.equal(replayRes.status, 402);
  assert.equal((await replayRes.json()).invalidReason, 'credential_replayed');
  assert.equal(engineCalls, 1, 'Cross-isolate replay of burned pull challenge must NOT execute engine');
});

test('v4.14.0 SSRF & Coercion Hardening: rbndr.us blocked, safeStr/escHtml/escXml/csvSafeCell/safeJsonLd survive null-proto & throwing objects', () => {
  for (const host of ['https://rbndr.us/', 'https://7f000001.c0a80001.rbndr.us/secret', 'http://sub.rbndr.us']) {
    assert.throws(() => assertSafePublicHttpUrl(host), /forbidden/i, `Must block DNS rebinding host: ${host}`);
  }
  const nullProto = Object.create(null);
  const throwing = { toString() { throw new Error('boom'); } };
  for (const hostile of [nullProto, throwing, undefined, null]) {
    assert.equal(safeStr(hostile), '');
    assert.equal(escHtml(hostile), '');
    assert.equal(escXml(hostile), '');
    assert.equal(csvSafeCell(hostile), '""');
    assert.equal(sanitizeOdsql(hostile), '');
    assert.equal(sanitizeToken(hostile, 'fb'), 'fb');
    assert.equal(stripTemplateKeepingScripts(hostile), '');
  }
  assert.equal(safeJsonLd(undefined), 'null');
  assert.equal(safeJsonLd(() => {}), 'null');
  assert.equal(safeJsonLd({ a: '</script>' }), '{"a":"\\u003c/script>"}');
});

test('v4.14.0 OpenAPI 3.1 + Discovery Drift + Live Canary Parity', async () => {
  const oa = buildOpenApi(API);
  assert.equal(oa.info.version, '4.15.0');
  assert.equal(Object.keys(oa.paths).length, 50);

  // All 6 /v1/x402/* routes expose both GET and POST with JSON requestBody and unique operationIds
  const opIds = new Set();
  for (const ep of X402_ENDPOINTS) {
    const item = oa.paths[ep.path];
    assert.ok(item?.get, `Missing GET on ${ep.path}`);
    assert.ok(item?.post, `Missing POST on ${ep.path}`);
    assert.ok(item.post.requestBody?.content?.['application/json']?.schema, `Missing POST JSON schema on ${ep.path}`);
    assert.ok(item.post['x-payment-info'], `Missing x-payment-info on POST ${ep.path}`);
    assert.notEqual(item.get.operationId, item.post.operationId);
    assert.ok(!opIds.has(item.post.operationId));
    opIds.add(item.post.operationId);
  }

  // /v1/taiwan-monthly-revenue symbols has no misleading default
  const twSym = oa.paths['/v1/taiwan-monthly-revenue'].get.parameters.find((x) => x.name === 'symbols');
  assert.equal(twSym.schema.default, undefined);
  assert.ok(twSym.example);

  // /v1/eu-kyb-registry limit bounds + documented country/q defaults (without breaking VIES no-default invariant)
  const kybParams = oa.paths['/v1/eu-kyb-registry'].get.parameters;
  const kybLimit = kybParams.find((x) => x.name === 'limit');
  assert.equal(kybLimit.schema.minimum, 1);
  assert.equal(kybLimit.schema.maximum, 20);
  const kybCountry = kybParams.find((x) => x.name === 'country');
  assert.equal(kybCountry.schema.default, undefined);
  assert.equal(kybCountry.example, 'FR');
  assert.match(kybCountry.description, /defaults to FR/);
  const kybQ = kybParams.find((x) => x.name === 'q');
  assert.equal(kybQ.example, 'mistral');
  assert.match(kybQ.description, /defaults to "mistral"/);

  // /v1/compliance-batch explicit schema (mode + items 1..25)
  const batchSchema = oa.paths['/v1/compliance-batch'].post.requestBody.content['application/json'].schema;
  assert.deepEqual(batchSchema.properties.mode.enum, ['einvoice', 'eudr']);
  assert.equal(batchSchema.properties.items.minItems, 1);
  assert.equal(batchSchema.properties.items.maxItems, 25);

  // /.well-known/x402 advertises Tempo MPP (eip155:4217) + methods: ['GET', 'POST']
  const wkX402 = await (await worker.fetch(new Request(`${API}/.well-known/x402`), OPEN_ENV, CTX)).json();
  assert.ok(wkX402.networks.some((n) => n.network === 'eip155:4217' && n.asset === TEMPO_USDC_ASSET && n.protocol === 'mpp'));
  for (const ep of wkX402.endpoints) {
    assert.deepEqual(ep.methods, ['GET', 'POST']);
    assert.equal(ep.defaultChallenge, undefined, 'Internal precomputed defaultChallenge must never leak into /.well-known/x402');
  }

  // A2A schemes + chrome_web_store_v1_3_3 + /mcp/server-card serverInfo.name alignment
  const a2a = await (await worker.fetch(new Request(`${API}/.well-known/agent-card.json`), OPEN_ENV, CTX)).json();
  assert.ok(a2a.authentication.schemes.includes('mpp') && a2a.authentication.schemes.includes('bearer'));
  assert.ok(a2a.ecosystem.chrome_web_store_v1_3_3);
  assert.equal(a2a.ecosystem.chrome_web_store_v1_3_0, undefined);

  const mcpDisc = await (await worker.fetch(new Request(`${API}/.well-known/mcp.json`), OPEN_ENV, CTX)).json();
  assert.ok(mcpDisc.ecosystem.chrome_web_store_v1_3_3);
  assert.equal(mcpDisc.ecosystem.chrome_web_store_v1_3_0, undefined);

  const strictCard = await (await worker.fetch(new Request(`${API}/mcp/server-card`), OPEN_ENV, CTX)).json();
  assert.equal(strictCard.name, 'io.github.ijgc1020/ultrathink-api-gateway');
  assert.equal(strictCard.serverInfo.name, 'ultrathink-labs-edge-mcp');
  assert.equal(strictCard.serverInfo.version, '4.15.0');

  // live-canary.yml uses shared 24h stale-if-error path (?q=NVIDIA&when=7d&limit=2)
  const canary = readFileSync(new URL('./.github/workflows/live-canary.yml', import.meta.url), 'utf8');
  assert.ok(canary.includes('/v1/google-news?q=NVIDIA&when=7d&limit=2'));
  assert.ok(!canary.includes('/v1/google-news?q=NVIDIA&when=1d&limit=2'));
});

test('v4.14.0 Clean-Room Inquisitor A (P1 #1, P1 #2, P2 #3, P2 #4, P2 #5) closure regressions', async (t) => {
  // P1 #1: UTF-8 multi-byte character straddling byte 16,384 in /llms.txt must NOT invalidate valid llms.txt
  const prefix = '# Brand AI Index\n\n> Summary.\n\n';
  const body = prefix + 'a'.repeat(16383 - Buffer.byteLength(prefix, 'utf8')) + '— trailing\n' + '- [Link](https://x.test)\n'.repeat(100);
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const u = String(raw);
    if (u.endsWith('/llms.txt')) return new Response(body, { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (u.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /\n', { status: 200, headers: { 'content-type': 'text/plain' } });
    if (u === 'https://utf8-boundary-test.example' || u === 'https://utf8-boundary-test.example/') return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response('not found', { status: 404 });
  });
  const ucpAudit = await auditUcpAndAgenticCommerce('https://utf8-boundary-test.example', { noCache: true });
  assert.equal(ucpAudit.has_llms_txt, true, 'UTF-8 boundary truncation at 16KB must preserve has_llms_txt=true');
  assert.equal(ucpAudit.partial, false, 'Valid >16KB UTF-8 /llms.txt must not mark audit partial');

  // P1 #2 & P2 #3: cachedStaticHydrated strips content-encoding/content-length/cf-cache-status/age/date, rejects missing etag, and scopes L2 key to release.version
  clearStaticMemo();
  const store = installMockCaches(t);
  const plainHtml = '<!doctype html><html><body>' + 'hello '.repeat(400) + '</body></html>';
  const l2KeyUrl = 'https://api.eurocompliancestudio.com/__static_v4.15.0/inq-p1-2-key';
  store.set(l2KeyUrl, new Response(plainHtml, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      'content-encoding': 'gzip',
      'content-length': '123',
      'cf-cache-status': 'HIT',
      age: '42',
      date: 'Sat, 26 Dec 2026 00:00:00 GMT',
      etag: 'W/"abc-123"',
    },
  }));
  const rEdge = await cachedStaticHydrated(new Request(`${SITE}/`), 'inq-p1-2-key', async () => { throw new Error('must not hydrate on L2 hit'); }, () => 'fresh', 'text/html; charset=utf-8', 'public, max-age=300', {}, CTX);
  assert.equal(rEdge.headers.get('x-edge-cache'), 'STATIC-EDGE');
  assert.equal(rEdge.headers.get('content-encoding'), null);
  assert.equal(rEdge.headers.get('content-length'), null);
  assert.equal(rEdge.headers.get('cf-cache-status'), null);
  assert.equal(rEdge.headers.get('age'), null);
  assert.equal(rEdge.headers.get('date'), null);
  assert.equal(rEdge.headers.get('etag'), 'W/"abc-123"');
  assert.equal(await rEdge.text(), plainHtml);
  // Second hit from L1 STATIC_MEMO must also stay clean (unpoisoned)
  const rMem = await cachedStaticHydrated(new Request(`${SITE}/`), 'inq-p1-2-key', async () => {}, () => 'fresh', 'text/html; charset=utf-8', 'public, max-age=300', {}, CTX);
  assert.equal(rMem.headers.get('x-edge-cache'), 'STATIC-MEM');
  assert.equal(rMem.headers.get('content-encoding'), null);
  assert.equal(rMem.headers.get('content-length'), null);
  // Missing etag in L2 must fall through to fresh render (never emit empty-string etag)
  clearStaticMemo();
  store.set('https://api.eurocompliancestudio.com/__static_v4.15.0/inq-no-etag', new Response(plainHtml, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  }));
  let hydrated = false;
  const rFresh = await cachedStaticHydrated(new Request(`${SITE}/`), 'inq-no-etag', async () => { hydrated = true; }, () => '<p>fresh</p>', 'text/html; charset=utf-8', 'public, max-age=300', {}, CTX);
  assert.equal(hydrated, true, 'L2 entry missing ETag must fall through to fresh render');
  assert.equal(await rFresh.text(), '<p>fresh</p>');

  // P2 #4: burnRejectedChallenge catches synchronous MPP_REPLAY_KV.put throws -> returns 402 (never 500)
  clearMppReplayCache();
  const syncThrowKv = { async get() { return null; }, put() { throw new Error('SYNC_KV_BOOM'); } };
  const settleRes = await settleMppCredential(
    {
      challenge: { id: 'inq-sync-kv-id', method: 'tempo', intent: 'charge', realm: 'api.eurocompliancestudio.com' },
      payload: { type: 'transaction', signature: '0x02f8' },
      currency: TEMPO_USDC_ASSET,
      recipient: DEFAULT_PAY_TO_BASE,
      amount: '1000',
      realm: 'api.eurocompliancestudio.com',
      rpcUrl: 'https://rpc.tempo.example',
      expectedTxHash: '0x' + 'aa'.repeat(32),
      preVerifiedPush: null,
    },
    { MPP_REPLAY_KV: syncThrowKv },
    async () => Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'insufficient funds for gas' } }),
  );
  assert.equal(settleRes.ok, false);
  assert.equal(settleRes.status, 402, 'Sync KV.put throw must not turn 402 settlement rejection into 500');

  // P2 #5: stripTemplateKeepingScripts with stripComments=false skips <!-- <template> --> without swallowing subsequent markup
  const kept = stripTemplateKeepingScripts('<!-- <template> --><div>REAL_CONTENT</div>', { stripComments: false });
  assert.ok(kept.includes('<div>REAL_CONTENT</div>'), `Expected REAL_CONTENT preserved, got: ${kept}`);
  const stripped = stripTemplateKeepingScripts('<!-- <template> --><div>REAL_CONTENT</div>', { stripComments: true });
  assert.ok(stripped.includes('<div>REAL_CONTENT</div>') && !stripped.includes('<!--'));
});
