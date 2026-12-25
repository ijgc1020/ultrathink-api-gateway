import { writeFileSync } from 'node:fs';
import { archiveURL, newestEdition, newestReststopEdition, releaseListURL } from '../src/usitc_release.js';
import { verifyOidcAttestation } from '../src/hts.js';
import { sha256Hex } from '../src/utils.js';

const GITHUB_JWKS_URL = 'https://token.actions.githubusercontent.com/.well-known/jwks';
const TTL_MS = 48 * 3600 * 1000;

async function fetchRequired(url, accept) {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'EuroComplianceStudio-HTS-Attestor/4.12.0',
      accept,
      'accept-encoding': 'identity',
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status !== 200) throw new Error(`Upstream ${url} returned HTTP ${res.status}`);
  return res.text();
}

async function main() {
  const outPath = process.argv[2] || 'hts_attestation.json';
  const reqUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const reqToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!reqUrl || !reqToken) {
    throw new Error('Missing ACTIONS_ID_TOKEN_REQUEST_URL or ACTIONS_ID_TOKEN_REQUEST_TOKEN (requires id-token: write).');
  }

  const now = Date.now();
  const [restText, archText] = await Promise.all([
    fetchRequired(releaseListURL, 'application/json'),
    fetchRequired(archiveURL, 'text/html'),
  ]);

  const rest = newestReststopEdition(restText, now);
  const arch = newestEdition(archText);
  if (!rest || !arch || !arch.url) {
    throw new Error(`Dual-source parse failed: rest=${JSON.stringify(rest)} arch=${JSON.stringify(arch)}`);
  }
  if (rest.edition !== arch.edition || rest.published !== arch.published) {
    throw new Error(`Dual-source mismatch: reststop=${rest.edition} (${rest.published}) vs archive=${arch.edition} (${arch.published})`);
  }

  const checkedAt = new Date(now).toISOString();
  const nextRollover = Date.UTC(new Date(now).getUTCFullYear() + 1, 0, 1);
  const expiresAt = new Date(Math.min(now + TTL_MS, nextRollover)).toISOString();
  const canonical = `hts-attestation-v1\n${rest.edition}\n${rest.published}\n${arch.url}\n${checkedAt}\n${expiresAt}`;
  const digestHex = await sha256Hex(canonical);
  const audience = `hts-attestation-v1:${digestHex}`;

  const sep = reqUrl.includes('?') ? '&' : '?';
  const oidcRes = await fetch(`${reqUrl}${sep}audience=${encodeURIComponent(audience)}`, {
    headers: { authorization: `Bearer ${reqToken}`, accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!oidcRes.ok) {
    throw new Error(`GitHub OIDC token request failed: HTTP ${oidcRes.status}`);
  }
  const oidcJson = await oidcRes.json();
  const rawJwt = String(oidcJson?.value || '').trim();
  const parts = rawJwt.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new Error('Malformed OIDC token returned by GitHub Actions');
  }

  const attestation = {
    v: 1,
    edition: rest.edition,
    published: rest.published,
    url: arch.url,
    checked_at: checkedAt,
    expires_at: expiresAt,
    sources: ['usitc_reststop', 'usitc_archive'],
    oidc_header_b64u: parts[0],
    oidc_payload_b64u: parts[1],
    oidc_sig_b64u: parts[2],
  };
  const attText = JSON.stringify(attestation, null, 2) + '\n';

  // Self-verify against live GitHub OIDC JWKS before writing artifact
  const jwksText = await fetchRequired(GITHUB_JWKS_URL, 'application/json');
  const verified = await verifyOidcAttestation(attText, jwksText, Date.now());
  if (!verified || verified.edition !== rest.edition) {
    throw new Error('Self-verification of OIDC attestation against live GitHub JWKS failed!');
  }

  writeFileSync(outPath, attText, 'utf8');
  console.log(`Published & self-verified OIDC HTS attestation: ${rest.edition} (${rest.published}), expires ${expiresAt}`);
}

main().catch((err) => {
  console.error('HTS attestation failed:', err?.message || err);
  process.exit(1);
});
