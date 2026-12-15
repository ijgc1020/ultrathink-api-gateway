#!/usr/bin/env node
// node examples/sec-insider-scanner.mjs NVDA MSFT
import { demo, scan } from './demo.mjs';

const tickers = ['NVDA', 'AAPL', 'MSFT', 'GOOGL', 'TSLA'];
const inputs = process.argv.slice(2).map(t => t.trim().toUpperCase());
await scan(inputs.length ? inputs : tickers, async ticker => {
  if (!tickers.includes(ticker)) throw new Error(`Choose ${tickers.join(', ')}.`);
  const d = await demo('equity-dd', { ticker });
  const f = d.fundamentals;
  const c = d.cluster_summary;
  if (!f || !c || !Array.isArray(d.insider_trades) || !Array.isArray(d.risk_flags)) {
    throw new Error('Missing financial or filing data.');
  }
  return {
    ticker,
    revenue_period_end: f.revenue_period_end ?? 'unknown',
    revenue_usd: f.revenue_latest_usd ?? 'unknown',
    op_margin_pct: f.operating_margin_pct ?? 'unknown',
    latest_report: f.latest_annual_report_date ?? 'unknown',
    xbrl_stale: f.xbrl_data_stale ?? 'unknown',
    filings_sampled: c.filings_parsed,
    net_insider_usd: c.filings_parsed ? c.net_insider_usd ?? 'unknown' : 'unknown',
    flags: d.risk_flags.join(', '),
  };
});
