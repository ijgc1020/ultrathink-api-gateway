#!/usr/bin/env node
/**
 * Reproducible Live Benchmark Suite for Ultrathink Agent Decision Desk v4.2.0
 *
 * Measures:
 *  1. First vs repeat latency with actual cache labels across all 5 Free Sandbox endpoints
 *  2. x402 v2 challenge & discovery endpoint latencies
 *  3. Client latency through download completion and response bytes
 *
 * Usage:
 *   node bench/run_benchmark.mjs
 *   ULTRATHINK_BASE_URL=https://api.eurocompliancestudio.com node bench/run_benchmark.mjs --json
 */

const BASE = process.env.ULTRATHINK_BASE_URL || 'https://api.eurocompliancestudio.com';
const AS_JSON = process.argv.includes('--json');
const HEADERS = { 'user-agent': 'Ultrathink-Bench/4.2.0', accept: 'application/json' };

const PROBES = [
  { name: 'health', path: '/health', repeats: 3 },
  { name: 'well-known-x402', path: '/.well-known/x402', repeats: 3 },
  { name: 'x402-challenge-equity', path: '/v1/x402/equity-dd?ticker=AMD', repeats: 3, expectStatus: 402 },
  { name: 'demo-equity-dd (NVDA)', path: '/v1/demo/equity-dd?ticker=NVDA', repeats: 4 },
  { name: 'demo-prediction-edge (bitcoin)', path: '/v1/demo/prediction-edge?q=bitcoin&limit=3', repeats: 4 },
  { name: 'demo-token-verdict (SOL)', path: '/v1/demo/token-verdict?address=So11111111111111111111111111111111111111112&chain=solana', repeats: 4 },
  { name: 'demo-company-compliance (Mistral)', path: '/v1/demo/company-compliance-dd?company=Mistral&country=FR', repeats: 4 },
  { name: 'demo-web-extract (homepage)', path: '/v1/demo/web-extract?url=https://eurocompliancestudio.com', repeats: 4 },
];

const results = [];

for (const probe of PROBES) {
  const runs = [];
  let bytes = 0;
  let status = 0;
  let serverTimingLast = '';
  for (let i = 0; i < probe.repeats; i++) {
    const t0 = performance.now();
    const res = await fetch(`${BASE}${probe.path}`, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
    const txt = await res.text();
    const ms = Math.round(performance.now() - t0);
    status = res.status;
    bytes = Buffer.byteLength(txt, 'utf8');
    const cache = res.headers.get('x-ultrathink-cache') || '-';
    serverTimingLast = res.headers.get('server-timing') || '-';
    runs.push({ ms, cache, status });
  }
  const expected = probe.expectStatus || 200;
  const valid = runs.every(r => r.status === expected);
  if (!valid) process.exitCode = 1;
  const median = values => {
    if (!values.length) return null;
    const sorted = values.slice().sort((a,b) => a-b);
    const mid = Math.floor(sorted.length/2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
  };
  const repeats = runs.slice(1).filter(r=>r.status === expected);
  results.push({
    endpoint: probe.name, status, expected, valid,
    first_ms: runs[0].ms,
    repeat_median_ms: median(repeats.map(r=>r.ms)),
    warm_median_ms: median(repeats.filter(r=>['L1_HIT','L2_HIT'].includes(r.cache)).map(r=>r.ms)),
    runs,
    server_timing_last: serverTimingLast,
    payload_bytes: bytes,
  });
}

if (AS_JSON) {
  console.log(JSON.stringify({ base_url: BASE, timestamp: new Date().toISOString(), results }, null, 2));
} else {
  console.log(`\nUltrathink Agent Decision Desk v4.2.0 — Reproducible Live Edge Benchmark (${BASE})`);
  console.table(results);
}
