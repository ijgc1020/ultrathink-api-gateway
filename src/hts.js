import meta from '../data/hts_meta.json' with { type:'json' };
import { hasRepeatedJsonKeys } from './site_inputs.js';
import { archiveURL, newestEdition, newestReststopEdition, releaseListURL } from './usitc_release.js';
import { completePublicHit, decodeUtf8, encodeUtf8, fetchText, foldAsciiLower, hasAsciiControl, regionalCache, safeStr, sha256Hex } from './utils.js';

const {edition, published, url, sha256} = meta;
const EDITION_RE = /^(\d{4}) HTS (?:Revision \d+|Basic Edition)$/;
// The Data.gov identifier is stable across the 2025 -> 2026 title change.
const catalog = 'https://catalog.data.gov/dataset/harmonized-tariff-schedule-of-the-united-states-2025';
const ATTESTATION_URL = 'https://raw.githubusercontent.com/ijgc1020/ultrathink-api-gateway/hts-attestation/hts_attestation.json';
const GITHUB_JWKS_URL = 'https://token.actions.githubusercontent.com/.well-known/jwks';
const OIDC_ISSUER = 'https://token.actions.githubusercontent.com';
const OIDC_REPO = 'ijgc1020/ultrathink-api-gateway';
const OIDC_REPO_OWNER_ID = '154393382';
const OIDC_REF = 'refs/heads/main';
const OIDC_WORKFLOW_REF = 'ijgc1020/ultrathink-api-gateway/.github/workflows/upstream-canaries.yml@refs/heads/main';
const reference = { edition, published, url, sha256, archive:archiveURL, catalog, live:false };
const HOUR = 3600000;
const HTS_L2_CACHE_URL = `https://api.eurocompliancestudio.com/__edge_cache/hts-schedule-v1/${encodeURIComponent(edition)}/${published}/${sha256.slice(0, 16)}`;
let observed;
let cachedIndex = null;
let cachedMeta = null;
let cachedChapters = Object.create(null);
let cachedJwks = null;
let lastJwksRefreshAt = 0;
let dataGovSkipUntil = 0;
const jwkKeyCache = new Map();
const MAX_JWK_KEY_CACHE = 32;

async function readHtsAsset(relPath, assets, asJson) {
  if (assets && typeof assets.fetch === 'function') {
    const res = await assets.fetch(new Request(`https://assets.invalid/_internal/${relPath}`));
    if (!res.ok) {
      res.body?.cancel?.().catch(() => {});
      return { ok: false, status: res.status };
    }
    if (!asJson) return { ok: true, data: await res.text() };
    try {
      return { ok: true, data: await res.json() };
    } catch {
      throw Object.assign(new Error('Published HTS schedule asset malformed JSON.'), { statusCode: 503 });
    }
  }
  if (typeof process !== 'undefined' && process.versions?.node) {
    const fsMod = 'node:' + 'fs/promises';
    const { readFile } = await import(fsMod);
    let raw;
    try {
      raw = await readFile(new URL(`../assets/_internal/${relPath}`, import.meta.url), 'utf8');
    } catch (err) {
      if (err?.code === 'ENOENT') return { ok: false, status: 404 };
      throw Object.assign(new Error('Published HTS schedule asset unavailable.'), { statusCode: 503 });
    }
    if (!asJson) return { ok: true, data: raw };
    try {
      return { ok: true, data: JSON.parse(raw) };
    } catch {
      throw Object.assign(new Error('Published HTS schedule asset malformed JSON.'), { statusCode: 503 });
    }
  }
  throw Object.assign(new Error('Published HTS schedule asset binding unavailable.'), { statusCode: 503 });
}

async function readIndexPayload(assets) {
  const res = await readHtsAsset('hts.json', assets, true);
  if (!res.ok) {
    throw Object.assign(new Error('Published HTS schedule asset unavailable.'), { statusCode: 503 });
  }
  return res.data;
}

async function loadIndex(assets) {
  if (cachedIndex) return cachedIndex;
  const data = await readIndexPayload(assets);
  if (!data?.chapters || typeof data.pool !== 'string') {
    throw Object.assign(new Error('Published HTS schedule asset malformed.'), { statusCode: 503 });
  }
  const chapterKeys = Object.keys(data.chapters).sort();
  // Lazy per-chapter description-only lowercase index (skips codes & JSON arrays -> -1.5 MB RAM & 11x faster keyword scans).
  const chaptersDesc = Object.create(null);
  cachedIndex = {
    chapters: data.chapters,
    chaptersDesc,
    chapterKeys,
    pool: data.pool,
  };
  // Free any previously loaded sharded chapter TSVs/metadata to avoid duplicate copies in isolate RAM.
  cachedChapters = Object.create(null);
  cachedMeta = null;
  return cachedIndex;
}

async function loadNumericChapter(ch, assets) {
  if (cachedIndex) {
    return { pool: cachedIndex.pool, chunk: cachedIndex.chapters[ch] || '' };
  }
  const meta = cachedMeta;
  if (meta) {
    if (!meta.chapterSet.has(ch)) return { pool: meta.pool, chunk: '' };
    if (cachedChapters[ch] !== undefined) return { pool: meta.pool, chunk: cachedChapters[ch] };
    const chapRes = await readHtsAsset(`hts_ch/${ch}.tsv`, assets, false);
    if (!chapRes.ok) {
      throw Object.assign(new Error('Published HTS chapter asset unavailable.'), { statusCode: 503 });
    }
    if (cachedIndex) return { pool: cachedIndex.pool, chunk: cachedIndex.chapters[ch] || '' };
    cachedChapters[ch] = chapRes.data;
    return { pool: meta.pool, chunk: chapRes.data };
  }
  const [metaRes, chapRes] = await Promise.all([
    readHtsAsset('hts_meta.json', assets, true),
    cachedChapters[ch] !== undefined
      ? Promise.resolve({ ok: true, data: cachedChapters[ch], warm: true })
      : readHtsAsset(`hts_ch/${ch}.tsv`, assets, false),
  ]);
  if (cachedIndex) {
    return { pool: cachedIndex.pool, chunk: cachedIndex.chapters[ch] || '' };
  }
  if (!metaRes.ok) {
    if (metaRes.status === 404) {
      const full = await loadIndex(assets);
      return { pool: full.pool, chunk: full.chapters[ch] || '' };
    }
    throw Object.assign(new Error('Published HTS schedule asset unavailable.'), { statusCode: 503 });
  }
  if (typeof metaRes.data?.pool !== 'string' || !Array.isArray(metaRes.data?.chapters)) {
    throw Object.assign(new Error('Published HTS metadata asset malformed.'), { statusCode: 503 });
  }
  cachedMeta = {
    pool: metaRes.data.pool,
    chapterKeys: metaRes.data.chapters,
    chapterSet: new Set(metaRes.data.chapters),
  };
  if (!cachedMeta.chapterSet.has(ch)) return { pool: cachedMeta.pool, chunk: '' };
  if (!chapRes.ok) {
    throw Object.assign(new Error('Published HTS chapter asset unavailable.'), { statusCode: 503 });
  }
  if (!chapRes.warm) cachedChapters[ch] = chapRes.data;
  return { pool: cachedMeta.pool, chunk: chapRes.data };
}

export function clearHtsIndexCache() {
  cachedIndex = null;
  cachedMeta = null;
  cachedChapters = Object.create(null);
}

export function clearHtsScheduleCache() {
  observed = undefined;
  cachedJwks = null;
  lastJwksRefreshAt = 0;
  dataGovSkipUntil = 0;
  jwkKeyCache.clear();
}

function decodeBase64UrlBytes(b64u) {
  if (typeof b64u !== 'string' || !b64u || !/^[A-Za-z0-9_-]+$/.test(b64u)) return null;
  const std = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = std.length % 4;
  if (pad === 1) return null;
  try {
    const bin = atob(std + (pad ? '='.repeat(4 - pad) : ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/**
 * Pure WebCrypto RS256 verifier for secretless GitHub Actions OIDC HTS dual-source attestations.
 * Split JWT fields (`oidc_header_b64u`, `oidc_payload_b64u`, `oidc_sig_b64u`) avoid literal JWT strings.
 */
async function verifyOidcAttestationDetailed(attText, jwksText, now = Date.now()) {
  if (!Number.isFinite(now)) return { ok: false, reason: 'invalid_now' };
  let att, jwks;
  const rawAtt = String(attText || '');
  const rawJwks = String(jwksText || '');
  try {
    att = JSON.parse(rawAtt);
    jwks = JSON.parse(rawJwks);
  } catch {
    return { ok: false, reason: 'parse_error' };
  }
  if (hasRepeatedJsonKeys(rawAtt) || hasRepeatedJsonKeys(rawJwks)) return { ok: false, reason: 'dup_keys' };
  if (!att || typeof att !== 'object' || Array.isArray(att) || att.v !== 1) return { ok: false, reason: 'bad_schema' };
  const hasArch = Array.isArray(att.sources) && att.sources.includes('usitc_archive');
  const hasDualEvidence = hasArch && (att.sources.includes('usitc_reststop') || att.sources.includes('usitc_archive_json_verified'));
  if (!hasDualEvidence) return { ok: false, reason: 'bad_sources' };
  if (typeof att.edition !== 'string' || !EDITION_RE.test(att.edition)) return { ok: false, reason: 'bad_edition' };
  if (typeof att.published !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(att.published)) return { ok: false, reason: 'bad_published' };
  if (typeof att.url !== 'string' || !/^https:\/\/www\.usitc\.gov\/sites\/default\/files\/tata\/hts\/[a-z0-9_]+\.json$/i.test(att.url)) return { ok: false, reason: 'bad_url' };
  const isoZRe = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
  if (typeof att.checked_at !== 'string' || !isoZRe.test(att.checked_at) || typeof att.expires_at !== 'string' || !isoZRe.test(att.expires_at)) return { ok: false, reason: 'bad_dates' };

  const checkedAtMs = Date.parse(att.checked_at);
  const expiresAtMs = Date.parse(att.expires_at);
  if (!Number.isFinite(checkedAtMs) || !Number.isFinite(expiresAtMs)) return { ok: false, reason: 'bad_dates' };
  const checkedYear = new Date(checkedAtMs).getUTCFullYear();
  const yearRolloverMs = Date.UTC(checkedYear + 1, 0, 1);
  if (new Date(now).getUTCFullYear() !== checkedYear || expiresAtMs > yearRolloverMs) return { ok: false, reason: 'bad_window' };
  if (checkedAtMs > now + 60_000 || expiresAtMs <= now || expiresAtMs - checkedAtMs <= 0 || expiresAtMs - checkedAtMs > 48 * HOUR) return { ok: false, reason: 'bad_window' };

  const headerBytes = decodeBase64UrlBytes(att.oidc_header_b64u);
  const payloadBytes = decodeBase64UrlBytes(att.oidc_payload_b64u);
  const sigBytes = decodeBase64UrlBytes(att.oidc_sig_b64u);
  if (!headerBytes || !payloadBytes || !sigBytes || sigBytes.length < 64) return { ok: false, reason: 'bad_b64u' };

  let header, payload;
  const headerJson = decodeUtf8(headerBytes);
  const payloadJson = decodeUtf8(payloadBytes);
  try {
    header = JSON.parse(headerJson);
    payload = JSON.parse(payloadJson);
  } catch {
    return { ok: false, reason: 'parse_error' };
  }
  if (hasRepeatedJsonKeys(headerJson) || hasRepeatedJsonKeys(payloadJson)) return { ok: false, reason: 'dup_keys' };
  if (!header || header.alg !== 'RS256' || header.crit !== undefined || typeof header.kid !== 'string' || !header.kid.trim()) return { ok: false, reason: 'bad_header' };
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { ok: false, reason: 'bad_payload' };
  if (payload.iss !== OIDC_ISSUER || payload.repository !== OIDC_REPO || payload.ref !== OIDC_REF) return { ok: false, reason: 'bad_claims' };
  if (String(payload.repository_owner_id || '') !== OIDC_REPO_OWNER_ID) return { ok: false, reason: 'bad_claims' };
  if (payload.job_workflow_ref !== OIDC_WORKFLOW_REF) return { ok: false, reason: 'bad_claims' };
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || Math.abs(payload.iat * 1000 - checkedAtMs) > 300_000) return { ok: false, reason: 'bad_claims' };
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= payload.iat) return { ok: false, reason: 'bad_claims' };
  if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf) || payload.nbf * 1000 > now + 60_000)) return { ok: false, reason: 'bad_claims' };

  const canonical = `hts-attestation-v1\n${att.edition}\n${att.published}\n${att.url}\n${att.checked_at}\n${att.expires_at}`;
  const digestHex = await sha256Hex(canonical);
  if (payload.aud !== `hts-attestation-v1:${digestHex}`) return { ok: false, reason: 'bad_aud' };

  if (!Array.isArray(jwks?.keys)) return { ok: false, reason: 'bad_jwks' };
  const matches = jwks.keys.filter((k) => k && k.kid === header.kid);
  if (matches.length === 0) return { ok: false, reason: 'unknown_kid' };
  if (matches.length !== 1) return { ok: false, reason: 'duplicate_kid' };
  const jwk = matches[0];
  if (jwk.kty !== 'RSA' || jwk.alg !== 'RS256' || jwk.use !== 'sig' || typeof jwk.n !== 'string' || typeof jwk.e !== 'string') {
    return { ok: false, reason: 'invalid_jwk' };
  }

  try {
    const keyId = `${jwk.kid}:${jwk.n}:${jwk.e}`;
    let pubKey = jwkKeyCache.get(keyId);
    if (!pubKey) {
      pubKey = await crypto.subtle.importKey(
        'jwk',
        { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', use: 'sig', ext: true },
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify'],
      );
      if (jwkKeyCache.size >= MAX_JWK_KEY_CACHE) {
        jwkKeyCache.delete(jwkKeyCache.keys().next().value);
      }
      jwkKeyCache.set(keyId, pubKey);
    }
    const signingInput = encodeUtf8(`${att.oidc_header_b64u}.${att.oidc_payload_b64u}`);
    const sigOk = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pubKey, sigBytes, signingInput);
    if (!sigOk) return { ok: false, reason: 'bad_sig' };
  } catch {
    return { ok: false, reason: 'bad_sig' };
  }

  return {
    ok: true,
    attestation: {
      edition: att.edition,
      published: att.published,
      url: att.url,
      checked_at: att.checked_at,
      expires_at: att.expires_at,
      checkedAtMs,
      expiresAtMs,
    },
  };
}

export async function verifyOidcAttestation(attText, jwksText, now = Date.now()) {
  const res = await verifyOidcAttestationDetailed(attText, jwksText, now);
  return res.ok ? res.attestation : null;
}

export function catalogStatus(html,now) {
  const rawHtml = safeStr(html);
  const low = foldAsciiLower(rawHtml);
  let json = '';
  const openTag = '<script type="application/ld+json">';
  const openIdx = low.indexOf(openTag);
  if (openIdx >= 0) {
    let bodyStart = openIdx + openTag.length;
    while (bodyStart < rawHtml.length && rawHtml.charCodeAt(bodyStart) <= 32) bodyStart++;
    const closeIdx = low.indexOf('</script>', bodyStart);
    if (closeIdx >= 0) json = rawHtml.slice(bodyStart, closeIdx);
  }
  const date = rawHtml.match(/Catalog Last Checked:\s*<strong>([A-Za-z]+ \d{1,2}, \d{4}) at /)?.[1];
  const checked = Date.parse(date+' UTC');
  if (!json || !Number.isFinite(checked) || checked>now || checked<Date.parse(published+'T00:00:00Z') || now-checked>=14*24*HOUR) return null;
  let doc;
  try { doc = JSON.parse(json); } catch { return null; }
  const year = edition.slice(0,4);
  if (doc?.identifier!=='https://hts.usitc.gov/' || doc.name!=='Harmonized Tariff Schedule of the United States ('+year+')' ||
      doc.publisher?.name!=='Office of Tariff Affairs and Trade Agreements' ||
      new Date(now).getUTCFullYear()!==Number(year) || !Array.isArray(doc.distribution)) return null;
  let revision = 0, found = false;
  for (const file of doc.distribution) {
    const link = file?.contentUrl;
    if (typeof link!=='string' || !link.startsWith('https://www.usitc.gov/sites/default/files/tata/hts/hts_'+year+'_')) return null;
    if (link===url && file.encodingFormat==='application/json') found = true;
    const seq = link.match(/_revision_(\d+)_/);
    if (seq) revision = Math.max(revision,Number(seq[1]));
    else if (!link.includes('_basic_edition_')) return null;
  }
  if (!found) return null;
  return {latest_edition:year+' HTS '+(revision ? 'Revision '+revision : 'Basic Edition'),
    catalog_updated:new Date(checked).toISOString().slice(0,10)};
}

// The published schedule is a dated reference. A missing, stale, or newer
// catalog disables automatic estimates. When Data.gov harvest lags past 14 days
// or crosses into a new calendar year before USITC publishes the next year's
// Basic Edition, fall back to the authoritative USITC reststop API & archive list.
async function fetchOidcConfirmation(editionYear) {
  const fetchFreshJwks = async () => {
    const jwksRes = await fetchText(GITHUB_JWKS_URL, {
      maxBytes: 32768, timeoutMs: 2500, requireComplete: true, retries: 0, redirect: 'manual', cfCacheTtl: 300,
    });
    const ts = Date.now();
    if (jwksRes.ok && !jwksRes.capped && jwksRes.status === 200 && !jwksRes.headers?.has('content-range') && jwksRes.headers?.get('cf-mitigated') !== 'challenge') {
      cachedJwks = { text: jwksRes.text, until: ts + HOUR };
      return { text: jwksRes.text, ts };
    }
    return { text: null, ts };
  };
  const jwksFromCache = Boolean(cachedJwks && cachedJwks.until > Date.now());
  const cachedJwksText = jwksFromCache ? cachedJwks.text : null;
  const attPromise = fetchText(ATTESTATION_URL, {
    maxBytes: 16384, timeoutMs: 2500, requireComplete: true, retries: 0, redirect: 'manual', cfCacheTtl: 300,
  });
  const [attRes, jwksInit] = jwksFromCache
    ? [await attPromise, { text: cachedJwksText, ts: Date.now() }]
    : await Promise.all([attPromise, fetchFreshJwks()]);
  let doneAt = Math.max(Date.now(), jwksInit.ts);
  const attOk = attRes.ok && !attRes.capped && attRes.status === 200 && !attRes.headers?.has('content-range') && attRes.headers?.get('cf-mitigated') !== 'challenge';
  if (!attOk) {
    return { latest: null, doneAt, err: `oidc_att:${attRes.status || 0}:${attRes.error || ''}` };
  }
  let jwksText = jwksInit.text;
  let vRes = jwksText ? await verifyOidcAttestationDetailed(attRes.text, jwksText, doneAt) : { ok: false, reason: 'jwks_unavailable' };
  // Refresh cached JWKS ONLY on unknown_kid/bad_sig and at most once per 60s (prevents JWKS stampede).
  if (!vRes.ok && jwksFromCache && (vRes.reason === 'unknown_kid' || vRes.reason === 'bad_sig') && (doneAt - lastJwksRefreshAt >= 60_000)) {
    lastJwksRefreshAt = doneAt;
    const refreshed = await fetchFreshJwks();
    doneAt = Math.max(doneAt, refreshed.ts);
    if (refreshed.text && refreshed.text !== jwksText) {
      jwksText = refreshed.text;
      vRes = await verifyOidcAttestationDetailed(attRes.text, jwksText, doneAt);
    }
  }
  const verified = vRes.ok ? vRes.attestation : null;
  const attEdMatch = verified && EDITION_RE.exec(verified.edition);
  if (verified && attEdMatch && Number(attEdMatch[1]) >= editionYear) {
    if (verified.edition !== edition || (verified.published === published && verified.url === url)) {
      return {
        latest: {
          latest_edition: verified.edition,
          catalog_updated: verified.checked_at.slice(0, 10),
          verified_via: 'usitc_oidc_attestation',
          attestation_expires_at: verified.expires_at,
        },
        doneAt,
        err: null,
      };
    }
    return { latest: null, doneAt, err: 'oidc:metadata_mismatch' };
  }
  return { latest: null, doneAt, err: `oidc:${jwksText ? (vRes.reason || 'verify_failed') : 'jwks_unavailable'}` };
}

async function schedule(ctx = null) {
  const now = Date.now();
  if (observed && now >= observed.at && observed.until > now) return observed.info;
  const edgeCache = regionalCache();
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(new Request(HTS_L2_CACHE_URL));
      if (completePublicHit(hit)) {
        const cached = await hit.json();
        if (cached && typeof cached.at === 'number' && typeof cached.until === 'number' &&
            now >= cached.at && cached.until > now &&
            new Date(now).getUTCFullYear() === new Date(cached.at).getUTCFullYear() &&
            cached.info?.edition === edition && cached.info?.published === published && cached.info?.url === url &&
            (cached.info.status === 'confirmed' || cached.info.status === 'superseded')) {
          observed = { info: cached.info, at: cached.at, until: cached.until };
          return cached.info;
        }
      } else {
        hit?.body?.cancel?.().catch?.(() => {});
      }
    } catch { /* Fall through to live verification on L2 read error */ }
  }
  const year = edition.slice(0, 4);
  const editionYear = Number(year);
  let doneAt = now;
  let latest = null;
  // Data.gov's retired 2025 package returns HTTP 404 for 2027+; only probe Data.gov when editionYear <= 2026 or catalog matches current year.
  const dataGovEligible = editionYear <= 2026 || catalog.endsWith(`-${year}`);
  if (dataGovEligible && new Date(now).getUTCFullYear() === editionYear && now >= dataGovSkipUntil) {
    const res = await fetchText(catalog, {maxBytes:850000, cfCacheTtl:900, timeoutMs:2200,
      retries:0, requireFull200:true, redirect:'manual'});
    doneAt = Date.now();
    latest = res.ok && catalogStatus(res.text, doneAt);
    if (!latest && (res.status === 404 || res.status === 410 || (res.ok && res.status === 200))) {
      dataGovSkipUntil = doneAt + 6 * HOUR;
    }
  }
  let fallbackErr = null;
  if (!latest && new Date(doneAt).getUTCFullYear() >= editionYear) {
    // Avoid cfCacheTtl + requireFull200 compressed Content-Length mismatch in workerd on gzipped Akamai origins,
    // while keeping requireComplete: true so truncated/overflowed bodies are never accepted.
    const rest = await fetchText(releaseListURL, {
      maxBytes: 256000, timeoutMs: 2200, requireComplete: true,
      headers: {
        'user-agent': 'EuroComplianceStudio-HTS-Check/1.0',
        accept: 'application/json',
        'accept-encoding': 'identity',
      },
      retries: 0, redirect: 'manual',
    });
    doneAt = Date.now();
    const restOk = rest.ok && !rest.capped && rest.status === 200 && !rest.headers?.has('content-range') && rest.headers?.get('cf-mitigated') !== 'challenge';
    let restParsed = null;
    let restAuthoritativeJson = false;
    let restNonJson200 = false;
    if (restOk) {
      try {
        restParsed = JSON.parse(rest.text);
        restAuthoritativeJson = Array.isArray(restParsed) && restParsed.length > 0;
      } catch { restNonJson200 = true; }
    }
    const apiPrimary = new Date(doneAt).getUTCFullYear() >= editionYear && restAuthoritativeJson && newestReststopEdition(restParsed, doneAt);
    const apiEdMatch = typeof apiPrimary?.edition === 'string' && EDITION_RE.exec(apiPrimary.edition);
    if (apiPrimary && apiEdMatch && Number(apiEdMatch[1]) >= editionYear) {
      if (apiPrimary.edition !== edition || apiPrimary.published === published || apiPrimary.start_date === published || (apiPrimary.target_date && apiPrimary.target_date === published)) {
        latest = {
          latest_edition: apiPrimary.edition,
          catalog_updated: new Date(doneAt).toISOString().slice(0, 10),
          verified_via: 'usitc_reststop',
        };
      }
    } else {
      fallbackErr = `reststop:${rest.status || 0}:${rest.error || (restAuthoritativeJson ? 'rejected_by_validator' : restNonJson200 ? 'non_json_200' : '')}`;
    }
    // Fail closed if official reststop API returned a valid non-empty JSON array that our validator rejected
    // (never let a lagging archive page or attestation override an authoritative API rejection).
    if (!latest && !restAuthoritativeJson && new Date(doneAt).getUTCFullYear() >= editionYear) {
      const oidcResult = await fetchOidcConfirmation(editionYear);
      doneAt = Math.max(Date.now(), oidcResult.doneAt);
      if (oidcResult.latest) {
        latest = oidcResult.latest;
      } else {
        const arch = await fetchText(archiveURL, {
          maxBytes: 512000, timeoutMs: rest.status === 0 ? 3200 : 4200, requireComplete: true,
          headers: {
            'user-agent': 'Mozilla/5.0 (compatible; EuroComplianceStudio-HTS-Check/1.0)',
            accept: 'text/html',
            'accept-encoding': 'identity',
          },
          retries: 0, redirect: 'manual',
        });
        doneAt = Date.now();
        const archOk = arch.ok && !arch.capped && arch.status === 200 && !arch.headers?.has('content-range') && arch.headers?.get('cf-mitigated') !== 'challenge';
        const primary = new Date(doneAt).getUTCFullYear() >= editionYear && archOk && newestEdition(arch.text);
        const archEdMatch = typeof primary?.edition === 'string' && EDITION_RE.exec(primary.edition);
        if (primary && archEdMatch && Number(archEdMatch[1]) >= editionYear) {
          if (primary.edition !== edition || primary.url === url) {
            latest = {
              latest_edition: primary.edition,
              catalog_updated: new Date(doneAt).toISOString().slice(0, 10),
              verified_via: 'usitc_archive',
            };
          }
        } else {
          fallbackErr = `${fallbackErr || 'datagov_stale'}|archive:${arch.status || 0}:${arch.error || ''}`;
        }
        if (!latest && oidcResult.err) {
          fallbackErr = `${fallbackErr || 'datagov_stale'}|${oidcResult.err}`;
        }
      }
    }
  }
  const status = !latest ? 'unconfirmed' : latest.latest_edition===edition ? 'confirmed' : 'superseded';
  if (status === 'unconfirmed' && fallbackErr) {
    console.error(JSON.stringify({ ts: new Date(doneAt).toISOString(), level: 'error', path: '/v1/tariff-hts-lookup', code: 'HTS_UNCONFIRMED', source: 'hts_schedule', error: fallbackErr.slice(0, 220) }));
  }
  const info = { ...reference, status, ...latest, checked_at: new Date(doneAt).toISOString() };
  if (latest) {
    const expires = Date.parse(latest.catalog_updated+'T00:00:00Z')+14*24*HOUR;
    const attExpMs = latest.attestation_expires_at ? Date.parse(latest.attestation_expires_at) : Infinity;
    // Re-check at the next UTC New Year boundary (never in the past once we cross Jan 1).
    const nextRollover = Date.UTC(new Date(doneAt).getUTCFullYear() + 1, 0, 1);
    const until = Math.min(doneAt + HOUR, expires, attExpMs, nextRollover);
    observed = { info, at: doneAt, until };
    if (edgeCache && until > doneAt + 5000) {
      const ttlSec = Math.max(30, Math.min(3600, Math.floor((until - doneAt) / 1000)));
      const writeL2 = async () => {
        try {
          await edgeCache.put(new Request(HTS_L2_CACHE_URL), new Response(JSON.stringify({ info, at: doneAt, until }), {
            status: 200,
            headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${ttlSec}, s-maxage=${ttlSec}` },
          }));
        } catch { /* Never fail request on L2 write error */ }
      };
      if (ctx?.waitUntil) {
        try { ctx.waitUntil(writeL2()); } catch { /* Request context already closed. */ }
      } else {
        await writeL2();
      }
    }
  } else {
    observed = { info, at:doneAt, until:doneAt+60_000 };
  }
  return info;
}

function pooled(pool, offset) {
  return pool.slice(offset,pool.indexOf('\n',offset));
}
function unpack(pool, chunk, start, schedule, suggestion) {
  const end = chunk.indexOf('\n',start);
  const [digits,description,fields] = (end < 0 ? chunk.slice(start) : chunk.slice(start,end)).split('\t');
  const [rate,units,parents,inherited] = JSON.parse(fields);
  const [general,special,other,footnotes,additional,quota] = JSON.parse(pooled(pool, rate));
  const code = digits.replace(/(\d{4})(\d{2})?(\d{2})?(\d{2})?/, (_, ...parts) => parts.slice(0,4).filter(Boolean).join('.'));
  return { jurisdiction:'US_USITC', hts_code:code, description, classification_path:parents.map(o => pooled(pool, o)),
    general_duty:general, special_duty:special, column2_duty:other, units, footnotes,
    rate_provision:inherited ? code.slice(0,-3) : code, additional_duties:additional, quota_quantity:quota,
    has_section_301_ch99_note:footnotes.some(text => /\b99\d\d\.|chapter 99|section 301/i.test(text)),
    ...(suggestion ? { match_type:'suggestion' } : {}), schedule:{...schedule} };
}

function getChapterDescIndex(chaptersDesc, chapter, chunk) {
  let idx = chaptersDesc[chapter];
  if (idx) return idx;
  const descParts = [];
  const rowStarts = [];
  const descOffsets = [];
  let pos = 0;
  let descPos = 0;
  const len = chunk.length;
  while (pos < len) {
    if (chunk.charCodeAt(pos) === 10) { pos++; continue; }
    const rowStart = pos;
    const t1 = chunk.indexOf('\t', pos);
    if (t1 < 0) break;
    const t2 = chunk.indexOf('\t', t1 + 1);
    if (t2 < 0) break;
    const d = chunk.slice(t1 + 1, t2);
    descParts.push(d);
    rowStarts.push(rowStart);
    descOffsets.push(descPos);
    descPos += d.length + 1;
    const nl = chunk.indexOf('\n', t2 + 1);
    pos = nl < 0 ? len : nl + 1;
  }
  idx = {
    text: foldAsciiLower(descParts.join('\n')),
    rowStarts: new Int32Array(rowStarts),
    descOffsets: new Int32Array(descOffsets),
  };
  chaptersDesc[chapter] = idx;
  return idx;
}

function findRowByDescPos(descOffsets, pos) {
  let lo = 0;
  let hi = descOffsets.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (descOffsets[mid] <= pos) lo = mid + 1;
    else hi = mid - 1;
  }
  return hi;
}

export async function lookupPublished(keyword, limit, assets, ctx = null) {
  if (!keyword?.trim() || hasAsciiControl(keyword)) throw new TypeError('Invalid search term');
  const safeLimit = Math.trunc(Number(limit));
  if (!Number.isFinite(safeLimit) || safeLimit <= 0) return [];
  const suggestion = /^laptops?$/i.test(keyword);
  const prefix = suggestion ? '847130' : keyword.replace(/[. ]/g, '');
  if (/^\d+$/.test(prefix)) {
    if (prefix.length < 2 || prefix.length > 10) {
      const info = await schedule(ctx);
      const rows = [];
      rows.schedule = { ...info };
      return rows;
    }
    const ch = prefix.slice(0, 2);
    const [{ pool, chunk }, info] = await Promise.all([loadNumericChapter(ch, assets), schedule(ctx)]);
    const rows = [];
    rows.schedule = { ...info };
    if (!chunk) return rows;
    let at = 0;
    while (rows.length < safeLimit && (at = chunk.indexOf('\n' + prefix, at)) >= 0) {
      rows.push(unpack(pool, chunk, ++at, info, suggestion));
    }
    return rows;
  }
  const [{ chapters, chaptersDesc, chapterKeys, pool }, info] = await Promise.all([loadIndex(assets), schedule(ctx)]);
  const rows = [];
  rows.schedule = { ...info };
  // Only descriptions are searchable. Never match a rate, a reference in a
  // footnote or a number internal to the packed data.
  const needle = foldAsciiLower(keyword);
  for (const chapter of chapterKeys) {
    const chunk = chapters[chapter];
    const idx = getChapterDescIndex(chaptersDesc, chapter, chunk);
    const { text, rowStarts, descOffsets } = idx;
    let pos = 0;
    while ((pos = text.indexOf(needle, pos)) >= 0) {
      const r = findRowByDescPos(descOffsets, pos);
      if (r < 0) break;
      rows.push(unpack(pool, chunk, rowStarts[r], info, false));
      if (rows.length >= safeLimit) return rows;
      pos = r + 1 < descOffsets.length ? descOffsets[r + 1] : text.length;
    }
  }
  return rows;
}
