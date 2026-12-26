import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import worker from './src/index.js';

const base = 'https://api.eurocompliancestudio.com';
const skillDir = new URL('./skills/', import.meta.url);
const examples = readdirSync(skillDir, { withFileTypes: true }).filter(e => e.isDirectory()).map(entry => {
  const doc = readFileSync(new URL(`${entry.name}/SKILL.md`, skillDir), 'utf8').replaceAll('\r\n', '\n');
  const url = doc.match(/curl [^\n]*"(https:\/\/[^"]+)"/)[1];
  const rpc = JSON.parse(doc.match(/```json\s+([^\n]+)/)[1]);
  return { name: entry.name, doc, url, rpc };
});

async function request(url, body) {
  const req = new Request(url, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify(body),
  } : {});
  const res = await worker.fetch(req, {}, { waitUntil() {} });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ifError(data.error);
  assert.ok(!data.result?.isError);
  return data;
}

// Every public example runs through the actual Worker routes, with offline source fixtures.
async function fixture(raw) {
  const { hostname: host, pathname: path } = new URL(raw.url || raw);
  const reply = data => Response.json(data);
  if (path.endsWith('company_tickers.json')) return reply({ 0: { ticker: 'NVDA', cik_str: 1045810, title: 'Sample' } });
  if (path.includes('/submissions/')) return reply({ name: 'Sample', tickers: ['NVDA'], filings: { recent: { form: [] } } });
  if (path.includes('/companyfacts/')) return reply({ facts: { 'us-gaap': {} } });
  if (host === 'api.usaspending.gov') return reply({ results: [] });
  if (host === 'recherche-entreprises.api.gouv.fr') return reply({ results: [{ nom_complet: 'Mistral', siren: '123456789' }] });
  if (host.includes('bodacc')) return reply({ results: [] });
  if (host === 'gamma-api.polymarket.com') return reply([{ id: '1', question: 'Will Bitcoin rise?', clobTokenIds: '["yes","no"]', outcomes: '["Yes","No"]' }]);
  if (host === 'api.elections.kalshi.com') return reply({ events: [] });
  if (path === '/book') return reply({ bids: [{ price: '.49', size: 5000 }], asks: [{ price: '.51', size: 5000 }] });
  if (path === '/fee-rate') return reply({ base_fee: 0 });
  if (host === 'api.gopluslabs.io') return reply({ code: 1, result: {} });
  if (host === 'api.dexscreener.com') return reply({ pairs: [] });
  if (host === 'api.rugcheck.xyz') return reply({ score: 10 });
  throw new Error('Unexpected upstream in demo example');
}

const fields = {
  equity_dd_verdict: 'company.ticker fundamentals.status fundamentals.xbrl_data_stale fundamentals.xbrl_filing_lag_days fundamentals.revenue_latest_usd fundamentals.operating_margin_pct fundamentals.latest_annual_report_date fundamentals.period_end cluster_summary.insider_buy_sell_ratio insider_trades recent_8k_events risk_flags sources_checked',
  company_compliance_dd: 'query sources_checked partial kyb_matches verdict identity_verified bodacc_status bodacc_sirens_checked insolvency_notices site_compliance ucp_agentic_readiness',
  prediction_market_edge: 'market.question market.end_date market.outcomes orderbooks.yes.buy_slippage.0.vwap orderbooks.yes.sell_slippage.0.full_fill orderbooks.no.sell_slippage.0.size_usd kalshi_cross_venue.matched kalshi_cross_venue.comparison_status kalshi_cross_venue.comparisons kalshi_cross_venue.indicative_net_edge_bps kalshi_cross_venue.resolution_rules_verified kalshi_cross_venue.fee_schedule_verified risk_flags',
  token_safety_verdict: 'chain address verdict sources_checked warnings hard_vetoes safety_score risk_breakdown security token.price_usd liquidity.total_liquidity_usd',
  safe_web_extract: 'url title status_code canonical_url markdown headings estimated_tokens prompt_injection_detected injection_risk',
};

test('the overview covers every example and references advertised MCP schemas', async () => {
  const listing = await request(base + '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const overview = examples.find(e => e.name === 'ultrathink-decision-desk').doc;
  assert.equal(examples.length, 5);
  assert.deepEqual(new Set(examples.map(e => e.rpc.params.name)), new Set(Object.keys(fields)));
  for (const { name, doc, rpc, url } of examples) {
    assert.ok(doc.startsWith('---\nname: ' + name + '\n') && doc.includes('version: "4.13.0"'));
    assert.equal(rpc.method, 'tools/call');
    const tool = listing.result.tools.find(t => t.name === rpc.params.name);
    assert.ok(tool, name);
    const args = rpc.params.arguments;
    for (const key of Object.keys(args)) assert.ok(Object.hasOwn(tool.inputSchema.properties, key), key);
    const route = new URL(url).pathname.split('/').at(-1);
    assert.ok(overview.includes([tool.name, route, JSON.stringify(args)].map(x => '`' + x + '`').join(' | ')));
  }
});

for (const { name, url, rpc } of examples) {
  test(`${name} REST and MCP examples return the documented record`, async t => {
    t.mock.method(globalThis, 'fetch', fixture);
    assert.ok(url.startsWith(base + '/v1/demo/'));
    const rest = await request(url);
    const response = await request(base + '/mcp', rpc);
    const payload = JSON.parse(response.result.content[0].text);
    for (const item of [rest, payload]) assert.equal(item.tier, 'free_sandbox_demo');
    const record = payload.data[0];
    const suffix = new URL(url).pathname.split('/').at(-1);
    assert.ok(record.engine.endsWith(suffix) && rest.engine.endsWith(suffix));
    for (const row of [rest, record]) {
      for (const key of fields[rpc.params.name].split(' ')) {
        assert.notEqual(key.split('.').reduce((obj, part) => obj?.[part], row), undefined, key);
      }
    }
  });
}
