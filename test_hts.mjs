import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { engineTariffLookup } from './src/engines_global.js';
import { calculateImportDuty } from './src/reddit_gap_tools.js';
import { catalogStatus, clearHtsIndexCache, clearHtsScheduleCache, lookupPublished } from './src/hts.js';
import { newestEdition, newestReststopEdition } from './src/usitc_release.js';
import index from './assets/_internal/hts.json' with {type:'json'};

const now = Date.parse('2027-01-10T00:00:00Z');
const item = {contentUrl:index.url,encodingFormat:'application/json'};
const catalog = (extra=[]) => '<script type="application/ld+json">'+JSON.stringify({
  identifier:'https://hts.usitc.gov/', name:'Harmonized Tariff Schedule of the United States (2027)',
  publisher:{name:'Office of Tariff Affairs and Trade Agreements'}, distribution:[item,...extra]
})+'</script> Catalog Last Checked: <strong>January 05, 2027 at 10:34 PM</strong>';
const currentReststop = (extra=[]) => JSON.stringify([
  { name: '2027HTSBasic', description: '2027 Basic Edition', status: 'current', target: '01/01/2027', releaseStartDate: '12/31/2026', releaseEndDate: null },
  ...extra,
]);
const lookup = keyword=>engineTariffLookup({keyword,limit:1},'published');
const duty = hts=>calculateImportDuty({hts,valueUsd:100},'published');
const call = (path, init={})=>worker.fetch(new Request('https://api.eurocompliancestudio.com'+path,init),
  {GATEWAY_AUTH_MODE:'open',US_TARIFF_SOURCE:'published'},{});

test('missing current release never falls through to an older JSON URL',()=>{
  const html = '2026 HTS Revision 25 (December 14, 2026) 2026 HTS Revision 24 (December 7, 2026) <a href="'+item.contentUrl+'">';
  assert.equal(newestEdition(html).url,null);
});
test('cross-year, incomplete, unrelated, outdated and future catalogues cannot verify a rate',()=>{
  assert.equal(catalogStatus(catalog(),now).latest_edition,index.edition);
  for (const body of ['',catalog().slice(0,120),catalog().replace('Trade Agreements','X'),
    catalog().replace('January 05','January 15'),catalog().replace('January 05, 2027','December 31, 2026'),
    catalog().replace('www.usitc.gov','example.com')]) assert.equal(catalogStatus(body,now),null);
  assert.equal(catalogStatus(catalog().replace('January 05','December 31'),Date.UTC(2028,0)),null);
});
test('newer releases in any format invalidate the estimate',async t=>{
  clearHtsScheduleCache();
  t.mock.method(Date,'now',()=>now);
  const next = {contentUrl:index.url.replace('_basic_edition_json.json','_revision_1_csv.csv'),encodingFormat:'text/csv'};
  assert.equal(catalogStatus(catalog([next]), now)?.latest_edition, '2027 HTS Revision 1');
  t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify([
    { name: '2027HTSRev1', description: '2027 HTS Revision 1', status: 'current', releaseStartDate: '01/08/2027', releaseEndDate: null },
  ]), { headers: { 'content-type': 'application/json' } }));
  const report=await duty('8471300100');
  assert.equal(report.schedule.status,'superseded');
  assert.equal(report.breakdown_usd,null);
  assert.equal(report.estimate_available,false);
  clearHtsScheduleCache();
});
test('published index preserves units, inherited rates, chapter boundaries and missing matches',async t=>{
  clearHtsScheduleCache();
  t.mock.method(Date,'now',()=>now+3600001);
  const request=t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(new URL(url).host,'hts.usitc.gov');
    assert.equal(new URL(url).search,'');
    return new Response(currentReststop(), { headers: { 'content-type': 'application/json' } });
  });
  const [leaf]=await lookup('0101.21.00.10');
  assert.equal(leaf.rate_provision,'0101.21.00');
  assert.equal(leaf.general_duty,'Free');
  assert.deepEqual(leaf.units,['No.']);
  assert.ok(leaf.classification_path.some(x=>x.includes('Purebred')));
  assert.equal((await duty('2825600010')).breakdown_usd.base_duty_usd,3.7);
  assert.equal((await duty('4202221500')).breakdown_usd.base_duty_usd,16);
  for (const code of ['9801001010','99030101','42022215','1234567890']) {
    assert.equal((await duty(code)).estimate_available,false,code);
  }
  assert.equal((await lookup('laptop'))[0].match_type,'suggestion');
  assert.equal((await lookup('8471.30.0100'))[0].general_duty,'Free');
  assert.equal((await lookup('no match [{.*}]')).length,0);
  assert.equal(request.mock.calls.length,1);
});
test('expiry invalidates cached confirmation and returns explicit incomplete coverage on both protocols',async t=>{
  clearHtsScheduleCache();
  let clock = Date.UTC(2027,11,31,23,59);
  t.mock.method(Date,'now',()=>clock);
  let allow = true;
  t.mock.method(globalThis,'fetch',async()=> allow
    ? new Response(currentReststop(), { headers: { 'content-type': 'application/json' } })
    : new Response('unavailable', { status: 503 }));
  assert.equal((await duty('8471300100')).estimate_available,true);
  allow = false;
  clock+=60000;
  assert.equal((await duty('8471300100')).estimate_available,false);
  const rest = await call('/v1/tariff-hts-lookup?keyword=1234567890');
  assert.match(rest.headers.get('cache-control'),/no-store/);
  const rpc = await call('/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:4,method:'tools/call',
    params:{name:'tariff_hts_lookup',arguments:{keyword:'1234567890'}}})});
  for (const body of [await rest.json(), JSON.parse((await rpc.json()).result.content[0].text)]) {
    assert.equal(body.count,0);
    assert.equal(body.schedule.status,'unconfirmed');
    assert.equal(body.partial,true);
  }
  clearHtsScheduleCache();
});
test('stale Data.gov (>14d) falls back to authoritative USITC archive in same year and still fails closed on Revision 25', async t => {
  clearHtsScheduleCache();
  const afterJan20 = Date.UTC(2027, 0, 20, 12, 0);
  t.mock.method(Date, 'now', () => afterJan20);
  let archiveHtml = `2027 HTS Basic Edition (January 1, 2027) <a href="${item.contentUrl}">JSON</a>`;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response(catalog());
    if (u.includes('usitc.gov/harmonized_tariff_information/hts/archive/list')) return new Response(archiveHtml);
    return new Response('not found', { status: 404 });
  });
  const okReport = await duty('8471300100');
  assert.equal(okReport.schedule.status, 'confirmed');
  assert.equal(okReport.estimate_available, true);

  // Now simulate USITC publishing Revision 1 -> must immediately mark superseded!
  clearHtsScheduleCache();
  archiveHtml = `2027 HTS Revision 1 (January 20, 2027) <a href="${item.contentUrl.replace('_basic_edition_', '_revision_1_')}">JSON</a>`;
  const supReport = await duty('8471300100');
  assert.equal(supReport.schedule.status, 'superseded');
  assert.equal(supReport.estimate_available, false);
  clearHtsScheduleCache();
});
test('MCP discloses limits and keeps count equal to delivered rows',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('unavailable',{status:503}));
  const rpc = await call('/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:5,method:'tools/call',
    params:{name:'tariff_hts_lookup',arguments:{keyword:'84',limit:50}}})});
  const body=JSON.parse((await rpc.json()).result.content[0].text);
  assert.equal(body.count,body.data.length);
  assert.equal(body.truncated,true);
  assert.equal(body.available_count,50);
});
test('legacy response cannot hide rate conflicts beyond its presentation limit',async t=>{
  const item={htsno:'4202.22.1500',general:'16%',description:'Sample'};
  let body=[...Array(8).fill({...item,htsno:'0101210010'}),item];
  t.mock.method(globalThis,'fetch',async()=>Response.json(body));
  const run=()=>calculateImportDuty({hts:'4202221500',valueUsd:100});
  assert.equal((await run()).breakdown_usd.base_duty_usd,16);
  body=[...body,{...item,general:'Free'}];
  await assert.rejects(run,{statusCode:503});
  for (const bad of [{htsno:['4202221500']},{general:['Free']},{description:{}},{units:false},{footnotes:[{}]}]) {
    body=[{...item,...bad}];
    await assert.rejects(run,{statusCode:503});
  }
});
test('invalid keywords fail before requesting any data',async t=>{
  const request=t.mock.method(globalThis,'fetch',async()=>Response.json([]));
  for (const term of ['', '  ',false,[],{},'X\nY','a'.repeat(121)]) await assert.rejects(()=>lookup(term),{statusCode:400});
  assert.equal(request.mock.calls.length,0);
});
test('HTS index loads lazily via Cloudflare ASSETS binding and /_internal/hts.json stays private (404)', async t => {
  clearHtsIndexCache();
  const fetchedPaths = [];
  const metaPayload = {
    edition: index.edition,
    published: index.published,
    url: index.url,
    sha256: index.sha256,
    rowCount: index.rowCount,
    codeCount: index.codeCount,
    inherited: index.inherited,
    chapters: Object.keys(index.chapters).sort(),
    pool: index.pool,
  };
  const mockAssets = {
    async fetch(req) {
      const p = new URL(req.url).pathname;
      fetchedPaths.push(p);
      if (p === '/_internal/hts_meta.json') return Response.json(metaPayload);
      const m = /^\/_internal\/hts_ch\/(\d{2})\.tsv$/.exec(p);
      if (m && index.chapters[m[1]]) return new Response(index.chapters[m[1]], { status: 200 });
      if (p === '/_internal/hts.json') return Response.json(index);
      return new Response('missing', { status: 404 });
    },
  };
  t.mock.method(Date, 'now', () => now + 7200002);
  t.mock.method(globalThis, 'fetch', async () => new Response(catalog()));
  const res = await worker.fetch(
    new Request('https://api.eurocompliancestudio.com/v1/tariff-hts-lookup?keyword=8471.30.0100&limit=1'),
    { GATEWAY_AUTH_MODE: 'open', US_TARIFF_SOURCE: 'published', ASSETS: mockAssets },
    {},
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data[0].general_duty, 'Free');
  assert.deepEqual([...fetchedPaths].sort(), ['/_internal/hts_ch/84.tsv', '/_internal/hts_meta.json']);
  // Repeat lookup in same chapter uses in-isolate cache (0 additional ASSETS fetches)
  const resSame = await worker.fetch(
    new Request('https://api.eurocompliancestudio.com/v1/tariff-hts-lookup?keyword=8471.30&limit=1'),
    { GATEWAY_AUTH_MODE: 'open', US_TARIFF_SOURCE: 'published', ASSETS: mockAssets },
    {},
  );
  assert.equal(resSame.status, 200);
  assert.equal(fetchedPaths.length, 2);
  // Lookup in chapter 01 fetches ONLY hts_ch/01.tsv (reuses cached hts_meta.json, never hts.json)
  const res2 = await worker.fetch(
    new Request('https://api.eurocompliancestudio.com/v1/tariff-hts-lookup?keyword=0101.21.00.10&limit=1'),
    { GATEWAY_AUTH_MODE: 'open', US_TARIFF_SOURCE: 'published', ASSETS: mockAssets },
    {},
  );
  assert.equal(res2.status, 200);
  assert.deepEqual([...fetchedPaths].sort(), ['/_internal/hts_ch/01.tsv', '/_internal/hts_ch/84.tsv', '/_internal/hts_meta.json']);
  // Direct public requests to /_internal/hts* stay private (404 from Worker)
  for (const privPath of ['/_internal/hts.json', '/_internal/hts_meta.json', '/_internal/hts_ch/84.tsv']) {
    const priv = await worker.fetch(
      new Request(`https://api.eurocompliancestudio.com${privPath}`),
      { GATEWAY_AUTH_MODE: 'open', ASSETS: mockAssets },
      {},
    );
    assert.equal(priv.status, 404, `${privPath} must stay private 404`);
  }
  // Failing ASSETS binding returns clean HTTP 503 JSON instead of uncaught exception
  clearHtsIndexCache();
  const broken = await worker.fetch(
    new Request('https://api.eurocompliancestudio.com/v1/tariff-hts-lookup?keyword=laptop&limit=1'),
    { GATEWAY_AUTH_MODE: 'open', US_TARIFF_SOURCE: 'published', ASSETS: { async fetch() { return new Response('missing', { status: 404 }); } } },
    {},
  );
  assert.equal(broken.status, 503);
  const brokenBody = await broken.json();
  assert.equal(brokenBody.code, 'USITC_UNAVAILABLE');
});

test('HTS literal search resists regex crash, 586ms ReDoS, missing trailing newline, body leak and Jan 1 2027 cache cliff', async t => {
  clearHtsIndexCache();
  clearHtsScheduleCache();
  let clock = Date.UTC(2027, 0, 1, 0, 0, 5);
  t.mock.method(Date, 'now', () => clock);
  let catalogFetches = 0;
  let reststopFetches = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) catalogFetches++;
    if (u.includes('reststop/releaseList')) reststopFetches++;
    return new Response(catalog());
  });
  // Brace quantifier crash regression: item{2,1} must return [] cleanly (no SyntaxError / 503)
  const braceRes = await lookupPublished('item{2,1}', 5);
  assert.equal(braceRes.length, 0);
  assert.equal(braceRes.schedule.status, 'unconfirmed');
  assert.equal(catalogFetches, 0, 'Jan 1 2027 must skip wasted Data.gov fetch');
  assert.equal(reststopFetches, 1);

  // 586ms ReDoS regression: "0{0,9}".repeat(19)+"§" must finish in <50ms and hit 60s negative cache
  const t0 = performance.now();
  const redosRes = await lookupPublished('0{0,9}'.repeat(19) + '§', 5);
  const elapsed = performance.now() - t0;
  assert.equal(redosRes.length, 0);
  assert.ok(elapsed < 50, `HTS ReDoS regression: took ${elapsed.toFixed(1)}ms`);
  assert.equal(reststopFetches, 1, 'Jan 1 2027 negative catalog status must be cached for 60s');

  // Repeated calls within 60s must not hammer USITC
  for (let i = 0; i < 4; i++) {
    const r = await lookupPublished('copper', 2);
    assert.equal(r.schedule.status, 'unconfirmed');
  }
  assert.equal(reststopFetches, 1);

  // After 60s, schedule refreshes once
  clock += 60_001;
  await lookupPublished('copper', 1);
  assert.equal(reststopFetches, 2);
  assert.equal(catalogFetches, 0);

  // Infinite-loop guard: chunk without trailing newline must terminate cleanly
  clearHtsIndexCache();
  const noTrailingNl = {
    chapters: { '01': '0101210010\tLive horses\t[0,[],[],false]' },
    pool: '["Free","","",[],[],""]\n',
  };
  const noNlRows = await lookupPublished('horses', 5, {
    async fetch() { return Response.json(noTrailingNl); },
  });
  assert.equal(noNlRows.length, 1);
  assert.equal(noNlRows[0].description, 'Live horses');

  // !res.ok on ASSETS fetch cancels body cleanly
  clearHtsIndexCache();
  let canceled = false;
  await assert.rejects(() => lookupPublished('horses', 1, {
    async fetch() {
      return { ok: false, status: 500, body: { cancel: async () => { canceled = true; } } };
    },
  }), { statusCode: 503 });
  assert.equal(canceled, true, '!res.ok must cancel response body');
  clearHtsIndexCache();
  clearHtsScheduleCache();
});

test('USITC reststop/releaseList JSON fallback confirms live edition when Data.gov is stale and archive HTML is blocked, and fails closed on Revision 25 or ambiguity', async (t) => {
  const afterDec22 = Date.UTC(2026, 11, 24, 12, 0);
  const validList = [
    { name: '2026HTSRev24', description: '2026 HTS Revision 24', status: 'current', releaseStartDate: '12/07/2026', releaseEndDate: null },
    { name: '2026HTSRev23', description: '2026 HTS Revision 23', status: 'archived', releaseStartDate: '11/10/2026', releaseEndDate: '12/06/2026' },
  ];
  assert.deepEqual(newestReststopEdition(JSON.stringify(validList), afterDec22), {
    edition: '2026 HTS Revision 24', published: '2026-12-07', start_date: '2026-12-07', target_date: null, name: '2026HTSRev24',
  });
  // Ambiguous / invalid / future / newer-effective states MUST fail closed
  assert.equal(newestReststopEdition('not json', afterDec22), null);
  assert.equal(newestReststopEdition('[]', afterDec22), null);
  assert.equal(newestReststopEdition(JSON.stringify([validList[0], { ...validList[0], name: 'dup' }]), afterDec22), null);
  assert.equal(newestReststopEdition(JSON.stringify([{ ...validList[0], releaseEndDate: '12/31/2026' }]), afterDec22), null);
  assert.equal(newestReststopEdition(JSON.stringify([{ ...validList[0], releaseStartDate: '12/29/2026' }]), afterDec22), null);
  assert.equal(newestReststopEdition(JSON.stringify([
    validList[0],
    { name: '2026HTSRev25', description: '2026 HTS Revision 25', status: 'archived', releaseStartDate: '12/23/2026', releaseEndDate: null },
  ]), afterDec22), null);

  clearHtsScheduleCache();
  const jan15_2027 = Date.UTC(2027, 0, 15, 12, 0);
  t.mock.method(Date, 'now', () => jan15_2027);
  let restBody = currentReststop();
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response(catalog());
    if (u.includes('usitc.gov/harmonized_tariff_information/hts/archive/list')) return new Response('Forbidden', { status: 403 });
    if (u.includes('hts.usitc.gov/reststop/releaseList')) return new Response(restBody, { headers: { 'content-type': 'application/json' } });
    return new Response('not found', { status: 404 });
  });
  const okReport = await duty('8471300100');
  assert.equal(okReport.schedule.status, 'confirmed');
  assert.equal(okReport.schedule.verified_via, 'usitc_reststop');
  assert.equal(okReport.estimate_available, true);

  // Revision 1 current -> immediately marks superseded and disables estimate
  clearHtsScheduleCache();
  restBody = JSON.stringify([
    { name: '2027HTSRev1', description: '2027 HTS Revision 1', status: 'current', releaseStartDate: '01/14/2027', releaseEndDate: null },
  ]);
  const supReport = await duty('8471300100');
  assert.equal(supReport.schedule.status, 'superseded');
  assert.equal(supReport.estimate_available, false);

  // Red-Team P1-2 / P2-1 / P2-3 regressions:
  // 1) Non-finite `now` and already-effective next-year editions MUST fail closed
  assert.equal(newestReststopEdition(JSON.stringify([{ ...validList[0], releaseStartDate: '12/31/2099' }]), Number.NaN), null);
  assert.equal(newestReststopEdition(JSON.stringify([
    validList[0],
    { name: '2027HTSBasic', description: '2027 HTS Basic Edition', status: 'archived', releaseStartDate: '12/20/2026', releaseEndDate: null },
  ]), afterDec22), null);

  // 2) Authoritative reststop rejection MUST NOT fall through to a lagging HTML archive page
  clearHtsScheduleCache();
  let archiveCalled = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response(catalog());
    if (u.includes('hts.usitc.gov/reststop/releaseList')) {
      return new Response(JSON.stringify([
        { name: '2027HTSBasic', description: '2027 Basic Edition', status: 'current', releaseStartDate: '12/31/2026', releaseEndDate: '01/14/2027' },
        { name: '2027HTSRev1', description: '2027 HTS Revision 1', status: 'archived', releaseStartDate: '01/14/2027', releaseEndDate: null },
      ]), { headers: { 'content-type': 'application/json' } });
    }
    if (u.includes('usitc.gov/harmonized_tariff_information/hts/archive/list')) {
      archiveCalled++;
      return new Response(`2027 HTS Basic Edition (January 1, 2027) <a href="${item.contentUrl}">JSON</a>`);
    }
    return new Response('not found', { status: 404 });
  });
  const rejectedReport = await duty('8471300100');
  assert.equal(rejectedReport.schedule.status, 'unconfirmed');
  assert.equal(rejectedReport.estimate_available, false);
  assert.equal(archiveCalled, 0, 'Lagging archive HTML must never override authoritative reststop JSON rejection');

  // 3) Oversized/truncated >512 KB archive HTML MUST be rejected by requireComplete
  clearHtsScheduleCache();
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    if (u.includes('catalog.data.gov')) return new Response(catalog());
    if (u.includes('hts.usitc.gov/reststop/releaseList')) return new Response('Forbidden', { status: 403 });
    if (u.includes('usitc.gov/harmonized_tariff_information/hts/archive/list')) {
      return new Response(`2027 HTS Basic Edition (January 1, 2027) <a href="${item.contentUrl}">JSON</a>` + ' '.repeat(600_000));
    }
    return new Response('not found', { status: 404 });
  });
  const truncReport = await duty('8471300100');
  assert.equal(truncReport.schedule.status, 'unconfirmed');
  assert.equal(truncReport.estimate_available, false);
  clearHtsScheduleCache();
});
