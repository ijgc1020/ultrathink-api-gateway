import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';

const origin = 'https://api.eurocompliancestudio.com';
function call(path, init) {
  return worker.fetch(new Request(origin + path, init), { GATEWAY_AUTH_MODE: 'open' }, {});
}
async function tool(name, args) {
  const response = await call('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 27, method: 'tools/call', params: { name, arguments: args } }) });
  const reply = await response.json();
  assert.equal(response.status, 200);
  assert.equal(reply.id, 27);
  return reply.result;
}
async function unavailable(path, code, status) {
  const res = await call(path);
  assert.equal(res.status, 503, path);
  assert.match(res.headers.get('cache-control'), /no-store/);
  const d = await res.json();
  assert.equal(d.code, code + '_UNAVAILABLE');
  assert.equal(d.upstream_status, status);
  assert.ok(d.error);
  assert.ok(!d.data?.length);
}
const ats = '/v1/ats-jobs?companies=greenhouse:example';
const study = { protocolSection: { identificationModule: { nctId: 'NCT01234567', briefTitle: 'Example study' } } };
const trials = '/v1/biotech-catalysts?limit=1';

for (const [name, path, source, empty, full, malformed] of [
  ['Greenhouse', ats, 'ATS', { jobs: [] }, { jobs: [{ id: 1, title: 'Product manager' }] },
    [{ jobs: [null] }, { jobs: [{}] }, { jobs: [], meta: { total: 2 } }, { jobs: [], error: 'denied' },
      { jobs: [], truncated: true }, { jobs: [], success: false }, { jobs: [{ title: 'QA', error: 'denied' }] }]],
  ['Ashby', '/v1/ats-jobs?companies=ashby:org', 'ATS', { jobs: [] }, { jobs: [{ title: 'QA', jobUrl: 'https://example.com/job' }] },
    [{ jobs: [{ title: [] }] }, { jobs: [], partial: true }, { jobs: 'no data' }]],
  ['Lever', '/v1/ats-jobs?companies=lever:org', 'ATS', [], [{ id: 'A', text: 'Test', createdAt: 'invalid' }],
    [[{ title: 'wrong shape' }], [null], [{ text: '' }], { jobs: [] }, [{ text:'QA', partial:true }]]],
  ['ClinicalTrials', trials, 'CLINICAL_TRIALS', { studies: [] }, { studies: [study] },
    [{ studies: [], totalCount: 4 }, { studies: [null] }, { studies: [{}] }, { studies: [study], errors: ['incomplete'] },
      { studies: [study], totalCount: 0 }, { studies: [], totalCount: 'invalid' }, { studies: [], complete: false },
      { studies: [], nextPageToken: 'next' }, { studies: [{ protocolSection: { identificationModule: { nctId: 'NCT123', briefTitle: 'broken' } } }] }]],
]) {
  test(name + ' distinguishes genuine empty pages from denials, malformed records and truncated responses', async t => {
    let data = empty, status = 200;
    t.mock.method(globalThis, 'fetch', async () => typeof data === 'string'
      ? new Response(data, { status }) : Response.json(data, { status }));
    for (status of [206, 403, 429, 503]) await unavailable(path, source, status);
    status = 200;
    for (data of [{}, null, 'invalid JSON', ...malformed]) await unavailable(path, source, 200);
    data = empty;
    const res = await call(path);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control'), /no-store/);
    const result = await res.json();
    assert.equal(result.count, 0);
    assert.deepEqual(result.data, []);
    assert.ok(!result.partial && !result.error);
    data = full;
    const valid = await (await call(path)).json();
    assert.equal(valid.count, 1);
    assert.ok(valid.data[0].title);
    if (name === 'ClinicalTrials') assert.equal(valid.data[0].nct_id, 'NCT01234567');
    if (name === 'Lever') assert.equal(valid.data[0].published_at, '');
  });
}

test('ATS reports partial board coverage independently of the row limit and job filters in REST and MCP', async t => {
  const companies = 'greenhouse:one,lever:two,ashby:three';
  const coverage = { checked: ['greenhouse:one', 'ashby:three'], unavailable: ['lever:two'] };
  t.mock.method(globalThis, 'fetch', async url => {
    if (String(url).includes('lever.co/')) return new Response('unavailable', { status: 429 });
    if (String(url).includes('ashbyhq.com/')) return Response.json({ jobs: [] });
    return Response.json({ jobs: [
      { id: 1, title: 'QA engineer', location: { name: 'Remote' } },
      { id: 2, title: 'Developer', location: { name: 'On site' } },
    ] });
  });
  for (const [keywords, expected] of [['engineer', 1], ['absent', 0]]) {
    const res = await call('/v1/ats-jobs?companies=' + companies + '&limit=1&keywords=' + keywords);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control'), /no-store/);
    const mcp = await tool('ats_direct_jobs', { companies, limit: 1, keywords });
    assert.ok(!mcp.isError);
    for (const d of [await res.json(), JSON.parse(mcp.content[0].text)]) {
      assert.equal(d.count, expected);
      assert.equal(d.partial, true);
      assert.deepEqual(d.coverage, coverage);
      if (d.count) assert.equal(d.data[0].job_id, '1');
    }
  }
});

test('ATS rejects invalid board identifiers without making requests or rewriting a company name', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ jobs: [] }));
  for (const value of ['unknown:example', 'greenhouse:', 'greenhouse:a/b', 'lever:a:b', 'ashby:a,invalid:x', Array(11).fill('test').join(',')]) {
    const res = await call('/v1/ats-jobs?companies=' + encodeURIComponent(value));
    assert.equal(res.status, 400);
    assert.equal((await res.json()).code, 'INVALID_INPUT');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('domain outages never produce contacts from an error response and mixed results remain usable', async t => {
  let status = 503;
  t.mock.method(globalThis, 'fetch', async url => String(url).includes('online.example.org')
    ? new Response('<html><p>Available</p></html>')
    : new Response(status === 200 ? ' ' : 'contact@example.org stripe.com', { status }));
  const path = '/v1/enrich-domain?domains=offline.example.org';
  for (status of [200, 206, 403, 503]) await unavailable(path, 'SOURCE', status);
  const res = await call(path + ',online.example.org');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /no-store/);
  const doc = await res.json();
  const [bad, good] = doc.data;
  assert.equal(doc.partial, true);
  assert.ok(bad.error);
  assert.deepEqual(bad.tech_stack, []);
  assert.deepEqual(bad.emails, []);
  assert.equal(bad.email_count, null);
  assert.equal(good.email_count, 0);
  assert.equal(good.status, 'ok');
  assert.ok(!JSON.stringify(doc).includes('contact@example.org'));
});

test('MCP reports errors for unavailable jobs, trials and domain sources', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('service busy', { status: 503 }));
  for (const [name, args] of [['ats_direct_jobs', { companies: 'ashby:sample' }],
    ['biotech_phase3_catalysts', {}], ['enrich_domain_tech', { domains: 'test.example.com' }]]) {
    const r = await tool(name, args);
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /unavailable/i);
  }
});

test('SEO excludes unverified and intentionally skipped files from missing-file claims', async t => {
  let status = 503;
  const fetch = t.mock.method(globalThis, 'fetch', async url => new URL(url).pathname === '/'
    ? new Response('<html><title>Store</title><h1>Store</h1></html>') : new Response('', { status }));
  const path = '/v1/seo-geo-audit?url=https://store.example.org';
  const skipped = (await (await call(path + '&check_aux=false')).json()).data[0];
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(skipped.auxiliary_checks_requested, false);
  assert.equal(skipped.has_sitemap, null);
  const unavailableRes = await call(path);
  assert.match(unavailableRes.headers.get('cache-control'), /no-store/);
  const partial = await unavailableRes.json();
  assert.equal(partial.partial, true);
  assert.deepEqual(partial.data[0].unavailable, ['robots.txt', 'sitemap.xml', 'llms.txt']);
  for (const d of [skipped, partial.data[0]]) {
    assert.equal(d.has_robots_txt, null);
    assert.equal(d.has_llms_txt, null);
    assert.equal(d.has_sitemap, null);
    assert.doesNotMatch(d.issues.join(' '), /llms\.txt|sitemap/i);
    assert.deepEqual(d.seo_score_range, [d.seo_score - 5, d.seo_score]);
    assert.deepEqual(d.ai_geo_score_range, [d.ai_geo_score - 30, d.ai_geo_score + 25]);
  }
  status = 404;
  const absent = (await (await call(path)).json()).data[0];
  assert.equal(absent.partial, false);
  assert.equal(absent.has_llms_txt, false);
  assert.equal(absent.has_sitemap, false);
  assert.equal(absent.seo_score, skipped.seo_score - 5);
});

test('HTTP partial responses are never treated as complete news, review, catalog or RSS checks', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    const host = new URL(url).hostname;
    if (host === 'news.google.com') return new Response('<rss><channel></channel></rss>', { status: 206 });
    if (host === 'apps.apple.com') return new Response('<script id="serialized-server-data">[{"$kind":"Review","id":1,"title":"review","rating":5}]</script>', { status: 206 });
    if (host === 'itunes.apple.com') return Response.json({ results: [{ collectionName: 'Feed', feedUrl: 'https://feed.example.org/feed' }] });
    if (String(url).includes('/products.json')) return Response.json({ products: [{ id: 7, title: 'Test' }] });
    return new Response('<rss><channel></channel></rss>', { status: 206 });
  });
  await unavailable('/v1/google-news', 'GOOGLE_NEWS', 206);
  await unavailable('/v1/appstore-reviews', 'APP_STORE', 206);
  const pod = await (await call('/v1/podcast-leads')).json();
  assert.equal(pod.partial, true);
  assert.equal(pod.data[0].feed_status, 'unavailable');
  const catalog = await (await call('/v1/shopify-catalog')).json();
  assert.equal(catalog.partial, true);
  assert.equal(catalog.data[0].store_apps, null);
});
