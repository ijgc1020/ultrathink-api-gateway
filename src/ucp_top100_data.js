import { readInternalAssetJson, readInternalAssetSync } from './asset_loader.js';
import { runEdgeCached } from './edge_cache.js';
import { fetchText } from './utils.js';

const source = 'https://raw.githubusercontent.com/ijgc1020/ultrathink-labs-hub/main/data/ucp_geo_benchmark_top100.json';
const botNames = new Set(['gptbot', 'claudebot', 'anthropic-ai', 'perplexitybot', 'oai-searchbot', 'google-extended']);
const keys = { ucp: 'ucp', llms_txt: 'llms.txt', robots: 'robots.txt', a2a: 'a2a' };

let bundledMeta = { measured_at_utc: '2026-12-15T00:03:21Z', brands_audited: 100, complete_count: 95, partial_count: 5, partial: true, coverage: { ucp: 95, llms_txt: 95, robots: 95, a2a: 95 }, ucp_adopted_count: 19, ucp_adopted_pct: 19.0, llms_txt_count: 51, llms_txt_pct: 51.0, a2a_agent_card_count: 2, a2a_agent_card_pct: 2.0, blocking_ai_bots_count: 6, blocking_ai_bots_pct: 6.0, avg_score: 53.0 };
let roster = new Map();
let cacheKey = 'ucp-observations-v1:init';
let hydrated = false;

export let UCP_BENCHMARK_META = bundledMeta;
export let UCP_BENCHMARK_ROWS = [];
export let BENCHMARK_BY_DOMAIN = roster;

function hydrateUcp(bundled) {
  if (!bundled?.meta || !Array.isArray(bundled.rows)) return;
  bundledMeta = bundled.meta;
  roster = new Map(bundled.rows.map((r) => [r.domain, r]));
  cacheKey = 'ucp-observations-v1:' + bundled.meta.measured_at_utc;
  UCP_BENCHMARK_META = bundled.meta;
  UCP_BENCHMARK_ROWS = bundled.rows;
  BENCHMARK_BY_DOMAIN = roster;
  hydrated = true;
}

const isValidUcp = (d) => Boolean(d && typeof d === 'object' && !Array.isArray(d) && d.meta && Array.isArray(d.rows) && d.rows.length > 0);
const localRaw = readInternalAssetSync('ucp.json');
if (localRaw) hydrateUcp(JSON.parse(localRaw));

export async function ensureUcpBenchmark(assets) {
  if (hydrated) return UCP_BENCHMARK_META;
  hydrateUcp(await readInternalAssetJson('ucp.json', assets, isValidUcp));
  return UCP_BENCHMARK_META;
}

function requireValid(ok) { if (!ok) throw new Error('Invalid brand observation'); }
function date(value) {
  requireValid(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value));
  const t = Date.parse(value);
  requireValid(Number.isFinite(t) && new Date(t).toISOString() === value.slice(0, -1) + '.000Z');
  return t;
}

// Only the checked-in roster supplies identity or editorial text. A weekly
// snapshot may change observations, never a destination, label or formula.
export function checkBenchmark(snapshot, now = Date.now()) {
  const { meta, rows } = snapshot;
  requireValid(date(meta.measured_at_utc) <= now + 300000 && Array.isArray(rows) &&
    rows.length === 100 && rows.length === roster.size && meta.brands_audited === rows.length);
  const seen = new Set();
  const coverage = { ucp: 0, llms_txt: 0, robots: 0, a2a: 0 };
  const checked = rows.map((row) => {
    const { domain, brand, sector, region, has_ucp, has_llms_txt, has_a2a, ucp_version, blocked_ai_bots, score, partial, unavailable } = row;
    const ref = roster.get(domain);
    requireValid(ref && !seen.has(domain) && ref.brand === brand && ref.sector === sector && ref.region === region);
    seen.add(domain);
    requireValid(Array.isArray(unavailable) && unavailable.length <= 4 &&
      unavailable.every((k) => Object.values(keys).includes(k)) && new Set(unavailable).size === unavailable.length &&
      partial === (unavailable.length > 0));
    const known = (key) => !unavailable.includes(keys[key]);
    for (const key in keys) if (known(key)) coverage[key]++;
    for (const [key, flag] of [['ucp', has_ucp], ['llms_txt', has_llms_txt], ['a2a', has_a2a]]) {
      requireValid(known(key) ? typeof flag === 'boolean' : flag === null);
    }
    requireValid(has_ucp ? typeof ucp_version === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,39}$/.test(ucp_version)
      : ucp_version === (has_ucp === null ? null : ''));
    requireValid(known('robots') ? Array.isArray(blocked_ai_bots) && blocked_ai_bots.length <= botNames.size &&
      blocked_ai_bots.every((b) => botNames.has(b)) && new Set(blocked_ai_bots).size === blocked_ai_bots.length : blocked_ai_bots === null);
    const expected = partial ? null : 25 + 45 * has_ucp + 20 * has_llms_txt +
      (blocked_ai_bots.length ? -Math.min(20, 7 * blocked_ai_bots.length) : 10);
    requireValid(score === expected);
    return { domain, brand, sector, region, score, has_ucp, ucp_version, has_llms_txt, has_a2a, blocked_ai_bots, partial, unavailable };
  });
  const complete = checked.filter((r) => !r.partial);
  requireValid(complete.length >= 75);
  const partial_count = checked.length - complete.length;
  const sum = complete.reduce((n, r) => n + r.score, 0);
  const summary = {
    measured_at_utc: meta.measured_at_utc, brands_audited: checked.length,
    complete_count: complete.length, partial_count, partial: partial_count > 0, coverage, avg_score: Math.round(sum * 10 / complete.length) / 10,
  };
  for (const [name, field] of [['ucp_adopted', 'has_ucp'], ['llms_txt', 'has_llms_txt'], ['a2a_agent_card', 'has_a2a'], ['blocking_ai_bots', 'blocked_ai_bots']]) {
    const count = checked.filter((r) => field === 'blocked_ai_bots' ? r[field]?.length : r[field]).length;
    summary[name + '_count'] = count;
    summary[name + '_pct'] = 100 * count / checked.length;
  }
  for (const [k, v] of Object.entries(summary)) {
    if (k === 'coverage') requireValid(Object.keys(keys).every((signal) => coverage[signal] === meta.coverage?.[signal]));
    else if (k === 'avg_score') requireValid(Number.isFinite(meta[k]) && Math.abs(meta[k] - sum / complete.length) <= 0.05000001);
    else requireValid(meta[k] === v);
  }
  checked.sort((a, b) => {
    const cmp = Number(a.partial) - Number(b.partial) || b.score - a.score || b.has_ucp - a.has_ucp || b.has_llms_txt - a.has_llms_txt;
    if (cmp) return cmp;
    const ab = a.brand.toLowerCase();
    const bb = b.brand.toLowerCase();
    return ab < bb ? -1 : ab > bb ? 1 : 0;
  });
  return { meta: summary, rows: checked };
}

let nextCheck = 0;
const day = 86_400_000;

// The Hub runs weekly. Use the local snapshot immediately for six days.
// After that, read only a fixed public URL, independently of user inputs.
// Validation failure leaves the prior dated snapshot available.
export async function refreshBenchmark(ctx, now = Date.now(), assets = null) {
  await ensureUcpBenchmark(assets);
  if (!ctx?.waitUntil || now < nextCheck) return;
  const recent = now - Date.parse(bundledMeta.measured_at_utc) < 6 * day;
  if (recent) return;
  // IoContext-safe cooldown: claim this refresh slot synchronously without sharing an I/O Promise across requests.
  nextCheck = now + 600000;
  try {
    const { data } = await runEdgeCached(cacheKey, 3600, async () => {
      const result = await fetchText(source, { timeoutMs: 1800, maxBytes: 96000, retries: 0, redirect: 'manual', requireFull200: true });
      requireValid(result.ok);
      return { snapshot: checkBenchmark(JSON.parse(result.text), now) };
    }, ctx, (hit) => !!checkBenchmark(hit.snapshot, now));
    const { meta, rows } = data.snapshot;
    if (meta.measured_at_utc > UCP_BENCHMARK_META.measured_at_utc) {
      UCP_BENCHMARK_META = meta;
      UCP_BENCHMARK_ROWS = rows;
      BENCHMARK_BY_DOMAIN = new Map(rows.map((r) => [r.domain, r]));
    }
    nextCheck = now + 3600000;
  } catch {
    nextCheck = now + 600000;
  }
}
