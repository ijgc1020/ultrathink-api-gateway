#!/usr/bin/env node
/**
 * Ultrathink SEC Insider & XBRL Scanner (Zero dependencies, Node 18+)
 *
 * Runs FREE out-of-the-box on flagship tickers (NVDA, AAPL, MSFT, GOOGL, TSLA)
 * via /v1/demo/equity-dd. Pass ULTRATHINK_API_KEY or X402_PAYMENT_SIGNATURE to
 * scan ANY US public ticker via /v1/x402/equity-dd ($0.02 USDC).
 *
 * Usage:
 *   node examples/sec-insider-scanner.mjs
 *   node examples/sec-insider-scanner.mjs NVDA MSFT TSLA
 */

const BASE = process.env.ULTRATHINK_BASE_URL || 'https://api.eurocompliancestudio.com';
const DEMO_TICKERS = new Set(['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'TSLA']);
const tickers = process.argv.slice(2).length
  ? process.argv.slice(2).map((t) => t.toUpperCase())
  : ['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'TSLA'];

const fmtUsd = (n) => {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 'n/a';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
};

async function scanTicker(ticker) {
  const isDemo = DEMO_TICKERS.has(ticker) && !process.env.ULTRATHINK_API_KEY && !process.env.X402_PAYMENT_SIGNATURE;
  const path = isDemo ? '/v1/demo/equity-dd' : '/v1/x402/equity-dd';
  const headers = { 'user-agent': 'ultrathink-example-scanner/4.0' };
  if (process.env.ULTRATHINK_API_KEY) headers['x-api-key'] = process.env.ULTRATHINK_API_KEY;
  if (process.env.X402_PAYMENT_SIGNATURE) headers['payment-signature'] = process.env.X402_PAYMENT_SIGNATURE;

  const t0 = performance.now();
  const res = await fetch(`${BASE}${path}?ticker=${encodeURIComponent(ticker)}`, { headers });
  const ms = Math.round(performance.now() - t0);
  const body = await res.json();

  if (res.status === 402) {
    return { ticker, status: '402 PAID ($0.02 USDC)', ms, cache: '-', rev: '-', yoy: '-', opMargin: '-', netInsider: '-', signal: 'Set X402_PAYMENT_SIGNATURE or ULTRATHINK_API_KEY' };
  }
  const d = body.data?.[0] || body;
  const f = d.fundamentals || {};
  const ins = d.insider_summary || {};
  return {
    ticker,
    status: `${res.status} ${isDemo ? 'FREE' : 'LIVE'}`,
    ms: `${ms}ms`,
    cache: res.headers.get('x-ultrathink-cache') || 'n/a',
    rev: fmtUsd(f.revenue_latest_usd),
    yoy: typeof f.revenue_yoy_pct === 'number' ? `${f.revenue_yoy_pct.toFixed(1)}%` : 'n/a',
    opMargin: typeof f.operating_margin_pct === 'number' ? `${f.operating_margin_pct.toFixed(1)}%` : 'n/a',
    netInsider: fmtUsd(ins.net_insider_usd),
    signal: ins.signal || d.verdict || 'n/a',
  };
}

const rows = await Promise.all(tickers.map(scanTicker));
console.log('\nUltrathink Agent Decision Desk — Live SEC XBRL + Form 4 Insider Scan');
console.table(rows);
