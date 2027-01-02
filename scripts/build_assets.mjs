#!/usr/bin/env node
/**
 * Deterministically builds (or verifies via --check) internal static JSON/PHP assets under assets/_internal/
 * that are served via env.ASSETS in Cloudflare Workers and read synchronously in Node tests.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateOpenApiTemplate } from './openapi_source.mjs';
import { GAP_TOOLS_RAW, PSEO_RAW } from './catalog_sources.mjs';
import { generateMcpMeta } from './mcp_meta_source.mjs';
import { generateWooPluginPhp, INTEGRATIONS_PAGE_DATA, LEGAL_PAGES_DATA } from './static_pages_source.mjs';
import { generateUiBundle, generateX402CatalogData } from './ui_bundle_source.mjs';
import { applyX402Catalog, buildStandardChallenge, DEFAULT_X402_ORIGIN, X402_ROUTE_MAP } from '../src/x402.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'assets', '_internal');
const HTS_CH_DIR = join(OUT_DIR, 'hts_ch');
const CHECK = process.argv.includes('--check');
const sha256Buf = (buf) => createHash('sha256').update(buf).digest('hex');

const actorsRaw = JSON.parse(readFileSync(join(ROOT, 'data', 'actors.json'), 'utf8'));
const ucpRaw = JSON.parse(readFileSync(join(ROOT, 'data', 'ucp.json'), 'utf8'));
const x402Data = generateX402CatalogData();
applyX402Catalog(x402Data);
const x402WithChallenges = x402Data.map((row) => {
  const spec = X402_ROUTE_MAP.get(row.path);
  const { body, encoded } = buildStandardChallenge(spec, DEFAULT_X402_ORIGIN, null, 'Payment Required');
  return { ...row, defaultChallenge: { body, encoded } };
});
applyX402Catalog(x402WithChallenges);

const htsRaw = JSON.parse(readFileSync(join(OUT_DIR, 'hts.json'), 'utf8'));
const htsChapters = Object.keys(htsRaw.chapters).sort();
const htsMetaJson = JSON.stringify({
  edition: htsRaw.edition,
  published: htsRaw.published,
  url: htsRaw.url,
  sha256: htsRaw.sha256,
  rowCount: htsRaw.rowCount,
  codeCount: htsRaw.codeCount,
  inherited: htsRaw.inherited,
  chapters: htsChapters,
  pool: htsRaw.pool,
});

const outputs = new Map([
  ['actors.json', JSON.stringify(actorsRaw)],
  ['ucp.json', JSON.stringify(ucpRaw)],
  ['openapi.json', JSON.stringify(generateOpenApiTemplate())],
  ['pseo.json', JSON.stringify(PSEO_RAW)],
  ['gap_tools.json', JSON.stringify(GAP_TOOLS_RAW)],
  ['mcp_meta.json', JSON.stringify(generateMcpMeta())],
  ['legal.json', JSON.stringify(LEGAL_PAGES_DATA)],
  ['integrations.json', JSON.stringify(INTEGRATIONS_PAGE_DATA)],
  ['woo_plugin.php', generateWooPluginPhp()],
  ['ui_bundle.json', JSON.stringify(generateUiBundle())],
  ['x402.json', JSON.stringify(x402WithChallenges)],
  ['hts_meta.json', htsMetaJson],
]);

// Phase 1: Validate all output strings, JSON integrity, and SHA-256 digests in memory BEFORE touching disk.
const entries = [];
const seenDest = new Set();
const registerEntry = (rel, dest, content) => {
  if (typeof content !== 'string' || content.length === 0) {
    throw new Error(`Invalid empty/non-string asset payload for ${rel}`);
  }
  if (rel.endsWith('.json')) {
    try { JSON.parse(content); } catch (err) {
      throw new Error(`Invalid JSON generated for ${rel}: ${err?.message || err}`);
    }
  }
  if (seenDest.has(dest)) throw new Error(`Duplicate asset destination: ${dest}`);
  seenDest.add(dest);
  const buf = Buffer.from(content, 'utf8');
  entries.push({ rel, dest, content, buf, sha256: sha256Buf(buf) });
};
for (const [name, content] of outputs) registerEntry(name, join(OUT_DIR, name), content);
for (const ch of htsChapters) registerEntry(`hts_ch/${ch}.tsv`, join(HTS_CH_DIR, `${ch}.tsv`), htsRaw.chapters[ch]);

const mismatches = [];
if (CHECK) {
  for (const { rel, dest, sha256 } of entries) {
    if (!existsSync(dest)) {
      mismatches.push(`Missing assets/_internal/${rel}`);
      continue;
    }
    const existingBuf = readFileSync(dest);
    if (sha256Buf(existingBuf) !== sha256) {
      mismatches.push(`Out of sync: assets/_internal/${rel} (run: node scripts/build_assets.mjs)`);
    }
  }
  if (mismatches.length) {
    console.error('FAIL assets/_internal check:\n - ' + mismatches.join('\n - '));
    process.exit(1);
  }
  console.log(`PASS assets/_internal check (${outputs.size} core + ${htsChapters.length} HTS chapter shards in sync)`);
} else {
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(HTS_CH_DIR, { recursive: true });
  // Phase 2: Snapshot base digests/bytes for CAS check & rollback, then stage .tmp + atomic renameSync.
  const pending = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const existed = existsSync(entry.dest);
    const prevBuf = existed ? readFileSync(entry.dest) : null;
    const prevSha = prevBuf ? sha256Buf(prevBuf) : null;
    if (prevSha === entry.sha256) continue;
    pending.push({
      ...entry,
      existed,
      prevBuf,
      prevSha,
      tmpPath: `${entry.dest}.${process.pid}.${i}.tmp`,
    });
  }
  const staged = [];
  const committed = [];
  try {
    for (const item of pending) {
      writeFileSync(item.tmpPath, item.buf);
      staged.push(item);
      const writtenSha = sha256Buf(readFileSync(item.tmpPath));
      if (writtenSha !== item.sha256) {
        throw new Error(`Staged SHA-256 mismatch for ${item.rel}: ${writtenSha} !== ${item.sha256}`);
      }
    }
    // CAS pre-flight check before committing renames
    for (const item of staged) {
      const curSha = existsSync(item.dest) ? sha256Buf(readFileSync(item.dest)) : null;
      if (curSha !== item.prevSha) {
        throw new Error(`CAS conflict on assets/_internal/${item.rel}: file changed externally before commit`);
      }
    }
    for (const item of staged) {
      renameSync(item.tmpPath, item.dest);
      committed.push(item);
    }
  } catch (err) {
    // Cleanup any remaining .tmp files and roll back committed files in reverse order
    for (const item of staged) {
      try { if (existsSync(item.tmpPath)) unlinkSync(item.tmpPath); } catch { /* ignore */ }
    }
    for (let i = committed.length - 1; i >= 0; i--) {
      const item = committed[i];
      try {
        if (item.existed && item.prevBuf !== null) {
          const rbTmp = `${item.dest}.${process.pid}.rb.tmp`;
          writeFileSync(rbTmp, item.prevBuf);
          renameSync(rbTmp, item.dest);
        } else if (!item.existed && existsSync(item.dest)) {
          unlinkSync(item.dest);
        }
      } catch { /* best-effort rollback */ }
    }
    throw err;
  }
  const summary = [...outputs.entries()].map(([k, v]) => `${k}=${(Buffer.byteLength(v) / 1024).toFixed(1)}KB`).join(', ');
  console.log(`Built ${outputs.size} assets/_internal files + ${htsChapters.length} HTS chapter shards (${committed.length} updated atomically): ${summary}`);
}
