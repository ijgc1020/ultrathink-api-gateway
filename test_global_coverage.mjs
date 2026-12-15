import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { FeedUnavailable } from './src/engines_core.js';
import {
  engineChinaModelScope, engineEuCtisTrials, engineEuTedTenders, engineSpainBoe,
  engineTaiwanRevenue, engineEuLatamKyb, KybSourceUnavailable,
} from './src/engines_global.js';

const dateYmd = '20261214';
const direct = { identificador: 'BOE-A-1', titulo: 'Public notice' };
const nested = { identificador: 'BOE-A-2', titulo: 'Second notice' };
const gazette = {
  status: { code: '200' },
  data: { sumario: {
    metadatos: { fecha_publicacion: dateYmd },
    diario: [{ seccion: [{ departamento: {
      nombre: 'Department', item: [direct], epigrafe: { item: nested },
    } }] }],
  } },
};
const company = {
  '公司代號': '2330', '公司名稱': 'Example', '資料年月': '11511',
  '營業收入-當月營收': '123,000', '營業收入-去年同月增減(%)': '',
};
const notice = { 'publication-number': '123456-2026', 'publication-date': '2026-12-01+01:00',
  'notice-title': { eng: ['Services'] }, 'buyer-country': ['DEU'] };
const procurement = { timedOut: false, totalNoticeCount: 1, notices: [notice] };
const trial = { ctNumber: 'DEMO', ctTitle: 'Example', trialCountries: ['Italy', 'Spain'], decisionDateOverall: '2026-10-15' };
const trials = { showWarning: false, pagination: { totalRecords: 1 }, data: [trial] };
const modelPage = (rows, count = rows.length) => ({ Code: 200, Success: true, Data: { Model: { Models: rows, TotalCount: count } } });
const models = modelPage([{ Name: 'Sample', Path: 'Example', Downloads: 0 }]);

const sources = [
  { id: 'TWSE', fn: engineTaiwanRevenue, path: '/v1/taiwan-monthly-revenue', tool: 'taiwan_monthly_revenue',
    body: [company], params: {}, noMatch: { symbols: ['9999'] } },
  { id: 'EU_TED', fn: engineEuTedTenders, path: '/v1/eu-ted-tenders', tool: 'eu_ted_tenders',
    body: procurement, params: {}, empty: { timedOut: false, totalNoticeCount: 0, notices: [] } },
  { id: 'ES_BOE', fn: engineSpainBoe, path: '/v1/spain-boe-gazette?date=' + dateYmd, tool: 'spain_boe_gazette',
    body: gazette, params: { dateYmd }, noMatch: { dateYmd, keyword: 'absent' } },
  { id: 'MODELSCOPE', fn: engineChinaModelScope, path: '/v1/china-modelscope-radar', tool: 'china_modelscope_radar',
    body: models, params: {}, empty: modelPage([]) },
  { id: 'EU_CTIS', fn: engineEuCtisTrials, path: '/v1/eu-ctis-trials', tool: 'eu_ctis_clinical_trials',
    body: trials, params: {}, empty: { pagination: { totalRecords: 0 }, data: [] } },
];

function fixture(t, data, status = 200) {
  t.mock.method(globalThis, 'fetch', async () => Response.json(data, { status }));
}

function call(path, rpc) {
  return worker.fetch(new Request('https://api.eurocompliancestudio.com' + path, rpc ? {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify(rpc),
  } : {}), {}, { waitUntil() {} });
}

for (const { id, fn, path, tool, body, empty, noMatch, params } of sources) {
  test(`${id} preserves a clean no-match`, async t => {
    fixture(t, empty ?? body);
    assert.deepEqual(await fn(noMatch ?? params), []);
  });
  for (const status of [206, 403, 429, 503]) {
    test(`${id} rejects HTTP ${status} even with a normal-looking body`, async t => {
      fixture(t, body, status);
      await assert.rejects(fn(params), err => err instanceof FeedUnavailable && err.status === status && err.source === id);
    });
  }
  test(`${id} upstream failure is an uncached HTTP 503 and an MCP tool error`, async t => {
    fixture(t, { errors: { problem: 'incomplete' } });
    const rest = await call(path);
    assert.equal(rest.status, 503);
    assert.match(rest.headers.get('cache-control'), /no-store/);
    const result = await rest.json();
    assert.equal(result.code, id + '_UNAVAILABLE');
    const mcp = await call('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: tool, arguments: params } });
    assert.equal((await mcp.json()).result.isError, true);
  });
}

for (const [id, data] of [
  ['TWSE', [{ ...company, '公司代號':'invalid' }]], ['TWSE', [{ ...company, '營業收入-當月營收':'9'.repeat(44) }]],
  ['TWSE', []], ['TWSE', [{ ...company, '營業收入-當月營收': '' }]],
  ['EU_TED', { ...procurement, timedOut: true }], ['EU_TED', { ...procurement, notices: [] }],
  ['EU_TED', { ...procurement, notices: [{}] }], ['EU_TED', { ...procurement, partial: true }],
  ['ES_BOE', { ...gazette, status: { code: '500' } }], ['ES_BOE', { ...gazette, data: {} }],
  ['MODELSCOPE', { ...models, Success: false }], ['MODELSCOPE', { ...models, Code: 429 }],
  ['MODELSCOPE', modelPage([], 10)], ['MODELSCOPE', modelPage([{}])],
  ['EU_CTIS', { ...trials, showWarning: true }], ['EU_CTIS', { ...trials, data: [] }],
  ['EU_CTIS', { ...trials, data: [{ ...trial, partial: true }] }],
].entries()) {
  const [source, body] = data;
  test(`${source} rejects incomplete or contradictory response ${id + 1}`, async t => {
    fixture(t, body);
    const { fn, params } = sources.find(item => item.id === source);
    await assert.rejects(fn(params), FeedUnavailable);
  });
}

test('BOE reads direct and nested records and checks publication date', async t => {
  fixture(t, gazette);
  assert.deepEqual((await engineSpainBoe({ dateYmd })).map(row => row.boe_id), ['BOE-A-1', 'BOE-A-2']);
  await assert.rejects(engineSpainBoe({ dateYmd: '20261212' }), FeedUnavailable);
  await assert.rejects(engineSpainBoe({ dateYmd: '20260230' }), err => err.statusCode === 400);
});

test('TWSE does not invent zero growth for a missing metric', async t => {
  fixture(t, [company]);
  const [row] = await engineTaiwanRevenue({});
  assert.equal(row.yoy_change_pct, null);
  assert.equal(row.monthly_revenue_twd_thousands, 123000);
  assert.equal(row.period_iso, '2026-11');
  assert.deepEqual(await engineTaiwanRevenue({ minYoyPct: 0 }), []);
});

test('CTIS separates decision date, start date and countries', async t => {
  fixture(t, trials);
  const [row] = await engineEuCtisTrials({});
  assert.equal(row.decision_date, trial.decisionDateOverall);
  assert.equal(row.start_date, null);
  assert.equal(row.countries, 'Italy, Spain');
});

test('TED rejects unsupported country input instead of broadening a search', async t => {
  fixture(t, procurement);
  await assert.rejects(engineEuTedTenders({ countries: 'DE' }), err => err.statusCode === 400);
  const [row] = await engineEuTedTenders({ countries: 'DEU' });
  assert.equal(row.title, 'Services');
});

test('ModelScope separates a missing count from zero downloads', async t => {
  fixture(t, models);
  const [row] = await engineChinaModelScope({});
  assert.equal(row.stars, null);
  assert.equal(row.downloads, 0);
});

for (const [country, query] of [['CZ', '12345678'], ['BR', '12345678901234'], ['PL', '1234567890']]) {
  test(`${country} generic 404 has no verified registry outcome`, async t => {
    fixture(t, { error: 'Not found' }, 404);
    await assert.rejects(engineEuLatamKyb({ country, query }), KybSourceUnavailable);
  });
}

for (const [country, data] of [
  ['NO', { page: { totalElements: 2 }, _embedded: { enheter: [] } }],
  ['GLOBAL', { data: [], meta: { pagination: { total: 2 } } }],
]) {
  test(`${country} cannot report a contradictory empty page`, async t => {
    fixture(t, data);
    await assert.rejects(engineEuLatamKyb({ country, query: 'Example' }), KybSourceUnavailable);
  });
}

const twseHeader = '資料年月,公司代號,公司名稱,營業收入-當月營收,營業收入-去年同月增減(%),備註\r\n';
const twseRow = '"11511","2330","Example, ""A""","123,000","","multi\r\nline"';
test('TWSE CSV matches JSON, including a BOM, quoted text, blank growth and the one-row minimum', async t => {
  let input = twseHeader + twseRow + '\r\n11511,2317,B,3,-1.5,-\r\n';
  t.mock.method(globalThis,'fetch',async()=>new Response('\ufeff'+input,{headers:{'content-type':'text/csv'}}));
  const res = await call('/v1/taiwan-monthly-revenue?limit=-1');
  assert.equal(res.status,200);
  const { count, data } = await res.json();
  assert.equal(count,1);
  assert.equal(data[0].company_name_zh,'Example, "A"');
  assert.equal(data[0].note_zh,'multi\r\nline');
  assert.equal(data[0].monthly_revenue_twd_thousands,123000);
  assert.equal(data[0].yoy_change_pct,null);
  const rows = await engineTaiwanRevenue({symbols:['2317']});
  assert.equal(rows[0].yoy_change_pct,-1.5);
  input=twseHeader+'11511,2317,B,3,-1.5,';
  assert.equal((await engineTaiwanRevenue({}))[0].note_zh,'');
  input = JSON.stringify([{...company,'公司名稱':'Example, "A"','備註':'multi\r\nline'}]);
  assert.deepEqual(await engineTaiwanRevenue({}),data);
});
test('TWSE rejects malformed CSV, duplicate codes, hidden partial content and oversized complete prefixes',async t=>{
  let input,headers;
  t.mock.method(globalThis,'fetch',async()=>new Response(input,{headers}));
  const valid = twseHeader + twseRow;
  for (input of [twseHeader, twseHeader.replace('公司名稱','公司代號')+twseRow,
    valid.slice(0,-1), valid+'junk', valid+',1', valid+'\n'+twseRow,
    valid+'\n11511,1234,short', valid+'\n11511,1234,bad"name,1,2,-', 'x'.repeat(2500001)]) {
    await assert.rejects(engineTaiwanRevenue({symbols:['2330']}),FeedUnavailable);
  }
  input=valid;
  headers={'content-range':'bytes 0-100/1000'};
  await assert.rejects(engineTaiwanRevenue({}),FeedUnavailable);
});
