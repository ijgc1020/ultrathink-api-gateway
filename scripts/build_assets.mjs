#!/usr/bin/env node
/**
 * Deterministically builds (or verifies via --check) internal static JSON/PHP assets under assets/_internal/
 * that are served via env.ASSETS in Cloudflare Workers and read synchronously in Node tests.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateOpenApiTemplate } from './openapi_source.mjs';
import { GAP_TOOLS_RAW, PSEO_RAW } from './catalog_sources.mjs';
import { generateMcpMeta } from './mcp_meta_source.mjs';
import { generateWooPluginPhp, INTEGRATIONS_PAGE_DATA, LEGAL_PAGES_DATA } from './static_pages_source.mjs';
import { generateUiBundle, generateX402CatalogData } from './ui_bundle_source.mjs';
import { applyX402Catalog } from '../src/x402.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'assets', '_internal');
const CHECK = process.argv.includes('--check');

const actorsRaw = JSON.parse(readFileSync(join(ROOT, 'data', 'actors.json'), 'utf8'));
const ucpRaw = JSON.parse(readFileSync(join(ROOT, 'data', 'ucp.json'), 'utf8'));
const x402Data = generateX402CatalogData();
applyX402Catalog(x402Data);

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
  ['x402.json', JSON.stringify(x402Data)],
]);

if (!CHECK) mkdirSync(OUT_DIR, { recursive: true });

const mismatches = [];
for (const [name, content] of outputs) {
  const dest = join(OUT_DIR, name);
  if (CHECK) {
    if (!existsSync(dest)) {
      mismatches.push(`Missing assets/_internal/${name}`);
      continue;
    }
    const existing = readFileSync(dest, 'utf8');
    if (existing !== content) {
      mismatches.push(`Out of sync: assets/_internal/${name} (run: node scripts/build_assets.mjs)`);
    }
  } else {
    writeFileSync(dest, content, 'utf8');
  }
}

if (CHECK) {
  if (mismatches.length) {
    console.error('FAIL assets/_internal check:\n - ' + mismatches.join('\n - '));
    process.exit(1);
  }
  console.log(`PASS assets/_internal check (${outputs.size} files in sync)`);
} else {
  const summary = [...outputs.entries()].map(([k, v]) => `${k}=${(Buffer.byteLength(v) / 1024).toFixed(1)}KB`).join(', ');
  console.log(`Built ${outputs.size} assets/_internal files: ${summary}`);
}
