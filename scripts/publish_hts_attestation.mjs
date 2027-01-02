import { realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { archiveURL, newestEdition, newestReststopEdition, releaseListURL } from '../src/usitc_release.js';
import { verifyOidcAttestation } from '../src/hts.js';
import { sha256Hex } from '../src/utils.js';

const GITHUB_JWKS_URL = 'https://token.actions.githubusercontent.com/.well-known/jwks';
const USITC_JSON_URL_RE = /^https:\/\/www\.usitc\.gov\/sites\/default\/files\/tata\/hts\/[a-z0-9_]+\.json$/i;
const STRICT_JSON_MEDIA_RE = /^(?:application|text)\/(?:[a-z0-9.+-]+\+)?json$/i;
const TTL_MS = 48 * 3600 * 1000;
const MIN_HTS_JSON_BYTES = 1_000_000;

const DEFAULT_UA = 'EuroComplianceStudio-HTS-Attestor/4.15.0';
const ARCHIVE_UA = 'Mozilla/5.0 (compatible; EuroComplianceStudio-HTS-Attestor/4.15.0)';

async function fetchRequired(url, accept, userAgent = DEFAULT_UA, maxAttempts = 3, fetchImpl = fetch, timeoutMs = 25_000, extraHeaders = null) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: {
          'user-agent': userAgent,
          accept,
          ...extraHeaders,
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 200) return await res.text();
      await res.body?.cancel?.().catch?.(() => {});
      lastErr = new Error(`Upstream ${url} returned HTTP ${res.status} (attempt ${attempt}/${maxAttempts})`);
      if (res.status !== 408 && res.status !== 429 && res.status < 500) break;
    } catch (err) {
      lastErr = new Error(`Upstream ${url} failed (${err?.name || 'Error'}: ${err?.message || err}, attempt ${attempt}/${maxAttempts})`);
    }
    if (attempt < maxAttempts) {
      const delayMs = 1500 * (1 << (attempt - 1)) + Math.floor(Math.random() * 600);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr || new Error(`Upstream ${url} failed`);
}

async function fetchReststopWithRetries(fetchImpl, timeoutsMs) {
  let lastErr = 'unknown';
  for (const timeoutMs of timeoutsMs) {
    try {
      const res = await fetchImpl(releaseListURL, {
        headers: {
          'user-agent': DEFAULT_UA,
          accept: 'application/json',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 200) {
        const text = await res.text();
        let authoritativeJson = false;
        try {
          const parsed = JSON.parse(text);
          authoritativeJson = Array.isArray(parsed) && parsed.length > 0;
        } catch {
          authoritativeJson = false;
        }
        return { ok: true, status: 200, text, authoritativeJson };
      }
      await res.body?.cancel?.().catch?.(() => {});
      lastErr = `HTTP ${res.status}`;
    } catch (err) {
      lastErr = String(err?.message || err);
    }
  }
  return { ok: false, status: 0, text: '', authoritativeJson: false, error: lastErr };
}

async function verifyArchiveJsonArtifact(url, fetchImpl, timeoutMs = 15_000) {
  if (typeof url !== 'string' || !USITC_JSON_URL_RE.test(url)) {
    throw new Error(`Archive JSON URL failed allowlist check: ${url}`);
  }
  const res = await fetchImpl(url, {
    headers: {
      'user-agent': ARCHIVE_UA,
      accept: 'application/json',
      'accept-encoding': 'identity',
      range: 'bytes=0-2047',
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  try {
    if (res.status !== 206 && res.status !== 200) {
      throw new Error(`Archive JSON artifact ${url} returned HTTP ${res.status}`);
    }
    const ct = String(res.headers?.get?.('content-type') || '');
    const mediaType = ct.split(';')[0].trim().toLowerCase();
    if (!STRICT_JSON_MEDIA_RE.test(mediaType)) {
      throw new Error(`Archive JSON artifact returned non-JSON content-type: ${mediaType || 'missing'}`);
    }
    const rawCr = res.headers?.get?.('content-range');
    let totalBytes = 0;
    let chunkedVerify = false;
    if (res.status === 206) {
      const crMatch = /^bytes\s+0-\d+\/(\d+)$/i.exec(String(rawCr || '').trim());
      if (!crMatch) {
        throw new Error(`Archive JSON artifact HTTP 206 missing zero-offset content-range: ${rawCr || 'missing'}`);
      }
      totalBytes = Number(crMatch[1]);
    } else {
      if (rawCr !== null && rawCr !== undefined && String(rawCr).trim() !== '') {
        throw new Error('Archive JSON artifact HTTP 200 must not include content-range');
      }
      const rawClHdr = res.headers?.get?.('content-length');
      const rawCl = rawClHdr === null || rawClHdr === undefined ? '' : String(rawClHdr).trim();
      if (rawCl === '') {
        // Akamai/USITC serves rev JSON with HTTP 200 + Transfer-Encoding: chunked (no Content-Length).
        // Stream-verify >= MIN_HTS_JSON_BYTES directly instead of trusting headers.
        chunkedVerify = true;
      } else {
        if (!/^\d+$/.test(rawCl)) {
          throw new Error(`Archive JSON artifact HTTP 200 invalid content-length: ${rawCl}`);
        }
        totalBytes = Number(rawCl);
      }
    }
    if (!chunkedVerify && (!Number.isSafeInteger(totalBytes) || totalBytes < MIN_HTS_JSON_BYTES)) {
      throw new Error(`Archive JSON artifact total size below minimum (${totalBytes} < ${MIN_HTS_JSON_BYTES})`);
    }
    const targetReadBytes = chunkedVerify ? MIN_HTS_JSON_BYTES : 2048;
    let prefix = '';
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let readBytes = 0;
      try {
        while (readBytes < targetReadBytes) {
          const { value, done } = await reader.read();
          if (done) break;
          if (prefix.length < 2048) {
            prefix += dec.decode(value.subarray(0, 2048 - prefix.length), { stream: true });
          }
          readBytes += value.byteLength;
        }
        if (prefix.length < 2048) prefix += dec.decode();
      } finally {
        await reader.cancel().catch(() => {});
        try { reader.releaseLock(); } catch { /* ignore */ }
      }
      if (chunkedVerify) totalBytes = readBytes;
    } else {
      const txt = await res.text();
      prefix = txt.slice(0, 2048);
      if (chunkedVerify) totalBytes = Buffer.byteLength(txt, 'utf8');
    }
    if (!Number.isSafeInteger(totalBytes) || totalBytes < MIN_HTS_JSON_BYTES) {
      throw new Error(`Archive JSON artifact total size below minimum (${totalBytes} < ${MIN_HTS_JSON_BYTES})`);
    }
    const trimmed = prefix.trimStart();
    if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) {
      throw new Error('Archive JSON artifact prefix is not valid JSON');
    }
    return { verified: true, totalBytes };
  } finally {
    await res.body?.cancel?.().catch?.(() => {});
  }
}

export async function resolveUsitcDualSource(
  fetchImpl = fetch,
  now = null,
  { reststopTimeoutsMs = [20_000, 25_000], archiveTimeoutMs = 25_000 } = {},
) {
  const [restRes, archText] = await Promise.all([
    fetchReststopWithRetries(fetchImpl, reststopTimeoutsMs),
    fetchRequired(archiveURL, 'text/html', ARCHIVE_UA, 3, fetchImpl, archiveTimeoutMs),
  ]);
  const checkNow = now ?? Date.now();
  const arch = newestEdition(archText);
  if (!arch || !arch.url) {
    throw new Error(`Archive parse failed: arch=${JSON.stringify(arch)}`);
  }
  if (restRes.authoritativeJson) {
    const rest = newestReststopEdition(restRes.text, checkNow);
    if (!rest) {
      throw new Error('Authoritative reststop JSON failed newestReststopEdition validation; refusing archive fallback');
    }
    const datesAligned = rest.published === arch.published
      || rest.start_date === arch.published
      || Boolean(rest.target_date && rest.target_date === arch.published);
    if (rest.edition !== arch.edition || !datesAligned) {
      throw new Error(`Dual-source mismatch: reststop=${rest.edition} (${rest.published}) vs archive=${arch.edition} (${arch.published})`);
    }
    return { edition: rest.edition, published: arch.published, url: arch.url, sources: ['usitc_reststop', 'usitc_archive'] };
  }
  // Reststop unavailable/timed out or returned non-JSON challenge: verify archive HTML against the actual USITC JSON artifact.
  await verifyArchiveJsonArtifact(arch.url, fetchImpl, archiveTimeoutMs);
  return {
    edition: arch.edition,
    published: arch.published,
    url: arch.url,
    sources: ['usitc_archive', 'usitc_archive_json_verified'],
    fallbackReason: restRes.error || `non_json_http_${restRes.status}`,
  };
}

async function main() {
  const outPath = process.argv[2] || 'hts_attestation.json';
  const reqUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const reqToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!reqUrl || !reqToken) {
    throw new Error('Missing ACTIONS_ID_TOKEN_REQUEST_URL or ACTIONS_ID_TOKEN_REQUEST_TOKEN (requires id-token: write).');
  }

  const resolved = await resolveUsitcDualSource(fetch);
  const now = Date.now();
  if (resolved.fallbackReason) {
    console.warn(`WARN: USITC reststop unavailable (${resolved.fallbackReason}); verified archive JSON artifact directly.`);
  }

  const checkedAt = new Date(now).toISOString();
  const nextRollover = Date.UTC(new Date(now).getUTCFullYear() + 1, 0, 1);
  const expiresAt = new Date(Math.min(now + TTL_MS, nextRollover)).toISOString();
  const canonical = `hts-attestation-v1\n${resolved.edition}\n${resolved.published}\n${resolved.url}\n${checkedAt}\n${expiresAt}`;
  const digestHex = await sha256Hex(canonical);
  const audience = `hts-attestation-v1:${digestHex}`;

  const sep = reqUrl.includes('?') ? '&' : '?';
  const oidcText = await fetchRequired(
    `${reqUrl}${sep}audience=${encodeURIComponent(audience)}`,
    'application/json',
    DEFAULT_UA,
    3,
    fetch,
    15_000,
    { authorization: `Bearer ${reqToken}` },
  );
  const oidcJson = JSON.parse(oidcText);
  const rawJwt = String(oidcJson?.value || '').trim();
  const parts = rawJwt.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new Error('Malformed OIDC token returned by GitHub Actions');
  }

  const attestation = {
    v: 1,
    edition: resolved.edition,
    published: resolved.published,
    url: resolved.url,
    checked_at: checkedAt,
    expires_at: expiresAt,
    sources: resolved.sources,
    oidc_header_b64u: parts[0],
    oidc_payload_b64u: parts[1],
    oidc_sig_b64u: parts[2],
  };
  const attText = JSON.stringify(attestation, null, 2) + '\n';

  // Self-verify against live GitHub OIDC JWKS before writing artifact
  const jwksText = await fetchRequired(GITHUB_JWKS_URL, 'application/json');
  const verified = await verifyOidcAttestation(attText, jwksText, Date.now());
  if (!verified || verified.edition !== resolved.edition) {
    throw new Error('Self-verification of OIDC attestation against live GitHub JWKS failed!');
  }

  writeFileSync(outPath, attText, 'utf8');
  console.log(`Published & self-verified OIDC HTS attestation: ${resolved.edition} (${resolved.published}), sources=${resolved.sources.join('+')}, expires ${expiresAt}`);
}

function isDirectRun() {
  if (!process.argv[1]) return false;
  try {
    const selfPath = realpathSync(fileURLToPath(import.meta.url));
    const entryPath = realpathSync(process.argv[1]);
    return process.platform === 'win32'
      ? selfPath.toLowerCase() === entryPath.toLowerCase()
      : selfPath === entryPath;
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  main().catch((err) => {
    console.error('HTS attestation failed:', err?.message || err);
    process.exit(1);
  });
}
