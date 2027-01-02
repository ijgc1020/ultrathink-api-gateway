import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

const root = process.cwd();
const errors = [];

function check(cond, msg) {
  if (!cond) errors.push(msg);
}

// 1. Version parity across package.json, server.json, README.md, and all SKILL.md files
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const srv = JSON.parse(readFileSync(join(root, 'server.json'), 'utf8'));
const readme = readFileSync(join(root, 'README.md'), 'utf8');
check(pkg.version === srv.version, `package.json (${pkg.version}) !== server.json (${srv.version})`);
check(readme.includes(`# Ultrathink API Gateway · ${pkg.version}`), `README.md title missing version ${pkg.version}`);
const pluginManifest = JSON.parse(readFileSync(join(root, '.claude-plugin', 'plugin.json'), 'utf8'));
const marketManifest = JSON.parse(readFileSync(join(root, '.claude-plugin', 'marketplace.json'), 'utf8'));
check(pluginManifest.version === pkg.version, `.claude-plugin/plugin.json (${pluginManifest.version}) !== package.json (${pkg.version})`);
check(marketManifest.metadata?.version === pkg.version, `.claude-plugin/marketplace.json metadata.version (${marketManifest.metadata?.version}) !== package.json (${pkg.version})`);
check(marketManifest.plugins?.[0]?.version === pkg.version, `.claude-plugin/marketplace.json plugins[0].version (${marketManifest.plugins?.[0]?.version}) !== package.json (${pkg.version})`);
for (const dir of readdirSync(join(root, 'skills'))) {
  const p = join(root, 'skills', dir, 'SKILL.md');
  if (!existsSync(p)) continue;
  const doc = readFileSync(p, 'utf8');
  check(doc.includes(`version: "${pkg.version}"`), `skills/${dir}/SKILL.md missing version "${pkg.version}"`);
}

// 2. Cloudflare Workers IoContext hygiene: generic static detection of module-level shared I/O Promise singletons & Maps
const srcFiles = readdirSync(join(root, 'src')).filter((f) => f.endsWith('.js'));
const forbiddenPromisePatterns = [
  { re: /^(?:export\s+)?(?:const|let|var)\s+\w*(?:in_?flight|pending|loading|fetching|promise|fills)\w*\s*=\s*new\s+(?:Map|WeakMap)\b/im, label: 'Module-level in-flight/pending Promise Map' },
  { re: /^(?:export\s+)?(?:let|var)\s+\w*(?:promise|in_?flight|loading|fetching|pending)\w*\s*(?:=\s*(?:null|undefined|Promise\b|fetch\()|;)/im, label: 'Module-level shared loading/in-flight Promise variable' },
  { re: /^(?:export\s+)?(?:const|let|var)\s+\w+\s*=\s*(?:(?:await\s+)?fetch\(|new\s+Promise\(|Promise\.(?:resolve|all|race)\(|\(\s*async\b)/m, label: 'Top-level module I/O or shared Promise singleton' },
  { re: /\b(?:IN_FLIGHT|API_FILLS|UCP_INFLIGHT)\b/, label: 'Legacy in-flight Promise Map reference' },
];
for (const f of srcFiles) {
  const text = readFileSync(join(root, 'src', f), 'utf8');
  for (const { re, label } of forbiddenPromisePatterns) {
    check(!re.test(text), `src/${f}: ${label} violates Cloudflare Workers IoContext isolation`);
  }
}

// 3. wrangler.toml production invariants & generated assets/_internal parity
const wrangler = readFileSync(join(root, 'wrangler.toml'), 'utf8');
check(/\bminify\s*=\s*true\b/.test(wrangler), 'wrangler.toml must keep minify = true');
check(/\bdirectory\s*=\s*"\.\/assets"/.test(wrangler), 'wrangler.toml must bind ./assets for internal assets');
check(/\bcompatibility_date\s*=\s*"202[6-9]-/.test(wrangler), 'wrangler.toml compatibility_date should stay on 2026+');
try {
  execSync('node scripts/build_assets.mjs --check', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
} catch (err) {
  check(false, `Generated assets/_internal parity check failed: ${err.stderr || err.message}`);
}

// 4. Required Shift-Left workflows & Semgrep rules exist
for (const rel of [
  '.github/workflows/ci.yml',
  '.github/workflows/publish-mcp.yml',
  '.github/workflows/upstream-canaries.yml',
  '.semgrep/workers-rules.yml',
  'test_fuzz_properties.mjs',
  'test_v4110_overdrive.mjs',
  'test_v4120_omega.mjs',
  'test_v4130_v4pass.mjs',
  'test_v4140_wsl_omega.mjs',
  'test_v4150_blood.mjs',
  'test_v4150_blood_gateway.mjs',
]) {
  check(existsSync(join(root, rel)), `Missing Shift-Left gate file: ${rel}`);
}

// 5. Optional bundle-size budget check (--bundle)
if (process.argv.includes('--bundle')) {
  const out = execSync('npx wrangler deploy --dry-run', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const m = out.match(/Total Upload:\s*([0-9.]+)\s*KiB\s*\/\s*gzip:\s*([0-9.]+)\s*KiB/i);
  check(Boolean(m), 'Could not parse Total Upload / gzip size from wrangler deploy --dry-run');
  if (m) {
    const rawKib = Number(m[1]);
    const gzipKib = Number(m[2]);
    check(gzipKib <= 200, `Worker gzip bundle (${gzipKib} KiB) exceeded 200 KiB budget`);
    console.log(`Bundle budget OK: ${rawKib} KiB raw / ${gzipKib} KiB gzip (limit 200 KiB)`);
  }
}

if (errors.length) {
  console.error('FAIL Shift-Left static gates:\n - ' + errors.join('\n - '));
  process.exit(1);
}
console.log(`PASS Shift-Left static gates (v${pkg.version}, ${srcFiles.length} src modules, 0 IoContext traps, version parity 100%)`);
