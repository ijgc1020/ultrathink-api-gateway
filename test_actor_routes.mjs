import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';

const api = 'https://api.eurocompliancestudio.com';
const page = 'https://eurocompliancestudio.com/actors';
const uri = api + '/actors.json';

function setup(t) {
  const net = t.mock.method(globalThis, 'fetch', async () => { throw Error('Network disabled'); });
  t.after(() => assert.equal(net.mock.callCount(), 0));
  const get = (url, init, mode = 'open') => worker.fetch(
    new Request(new URL(url, api), init), {GATEWAY_AUTH_MODE:mode}, {});
  const rpc = (id, method, params, mode) => get('/mcp', {
    method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0', id, method, params}),
  }, mode);
  return {get, rpc};
}

test('Both hosts and discovery surfaces point to the same read-only catalog', async t => {
  const {get} = setup(t);
  const canon = await (await get(uri)).text();
  const doc = JSON.parse(canon);
  assert.equal(doc.schema_version, 1);
  assert.equal(doc.self, uri);
  assert.equal(doc.directory, page);
  assert.equal(doc.count, doc.actors.length);
  assert.equal(doc.count, 29);
  assert.match(doc.pricing, /can carry charges/);
  for (const url of [page+'.json', page+'?format=json', '/actors?format=json']) {
    assert.equal(await (await get(url)).text(), canon);
  }
  const health = await (await get('/health')).json();
  assert.equal(health.apify_directory_url, uri);
  assert.equal(health.apify_actors_url, page);
  const guide = await (await get('/skill.md')).text();
  for (const link of [uri, page, 'resources/read']) assert.ok(guide.includes(link));
  assert.ok((await (await get('/sitemap.xml')).text()).includes('/actors</loc>'));
  const md = await (await get(page+'?format=md')).text();
  for (const row of doc.actors) {
    assert.equal(row.id, 'ultrathink-labs/'+row.slug);
    assert.equal(row.store, 'https://apify.com/'+row.id);
    assert.equal(row.openapi, 'https://api.apify.com/v2/acts/'+row.id.replace('/','~')+'/builds/default/openapi.json');
    assert.equal(row.mcp_server, 'https://mcp.apify.com?tools='+row.id);
    for (const link of [row.store, row.openapi]) assert.ok(md.includes('('+link+')'));
  }
});

test('Weights, exclusions, validators and HEAD stay isolated across negotiated formats', async t => {
  const {get} = setup(t);
  for (const url of [page, '/benchmarks']) {
    const validators = new Set();
    for (const [accept, expect] of [
      ['text/html, text/markdown;q=0.1', 'text/html'],
      ['text/html;q=0, text/markdown;q=0.4, */*;q=0.3', 'text/markdown'],
      ['text/*;q=0, application/*', 'application/json'],
    ]) {
      const res = await get(url, {headers:{accept}});
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('content-type').split(';')[0], expect);
      assert.match(res.headers.get('vary'), /accept/i);
      const etag = res.headers.get('etag');
      assert.ok(etag && !validators.has(etag));
      validators.add(etag);
      const head = await get(url, {method:'HEAD', headers:{accept}});
      assert.equal(head.headers.get('etag'), etag);
      assert.equal(head.body, null);
      const same = await get(url, {headers:{accept, 'if-none-match':etag}});
      assert.equal(same.status, 304);
      assert.equal(same.body, null);
      const other = await get(url+'?format='+(expect==='text/html'?'md':'html'), {headers:{accept, 'if-none-match':etag}});
      assert.equal(other.status, 200);
      assert.notEqual(other.headers.get('etag'), etag);
    }
    const bad = await get(url, {method:'HEAD', headers:{accept:'image/png'}});
    assert.equal(bad.status, 406);
    assert.equal(bad.body, null);
    assert.equal((await get(url, {method:'POST'})).status, 405);
  }
  assert.equal((await get(uri, {method:'DELETE'})).status, 405);
});

test('MCP advertises one resource and gives simultaneous readers the same bytes with distinct IDs', async t => {
  const {get, rpc} = setup(t);
  const manifest = await (await get('/.well-known/mcp.json')).json();
  assert.deepEqual((await (await rpc(1, 'initialize')).json()).result.capabilities.resources, {});
  const list = (await (await rpc(2, 'resources/list')).json()).result.resources;
  assert.deepEqual(list, manifest.resources);
  assert.deepEqual(list.map(r => r.uri), [uri]);
  assert.deepEqual((await (await rpc(3, 'resources/templates/list', {})).json()).result.resourceTemplates, []);
  const text = await (await get(uri)).text();
  await Promise.all([0, -1, '"\\😀', 'a', 3].map(async id => {
    const res = await rpc(id, 'resources/read', {uri});
    assert.match(res.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await res.json(), {jsonrpc:'2.0', id, result:{contents:[{uri, mimeType:'application/json', text}]}});
  }));
});

test('MCP rejects malformed and unknown resources without following caller links', async t => {
  const {rpc} = setup(t);
  for (const [id, method, params, code] of [
    [1, 'resources/list', {cursor:'stale'}, -32602],
    [2, 'resources/read', null, -32602],
    [3, 'resources/read', {uri:[]}, -32602],
    [4, 'resources/read', {uri:uri+'?other'}, -32002],
    [5, 'resources/read', {uri:'https://example.invalid/'}, -32002],
    [{}, 'resources/read', {uri}, -32600],
  ]) {
    const msg = await (await rpc(id, method, params)).json();
    assert.equal(msg.error.code, code);
    assert.equal(msg.id, typeof id === 'object' ? null : id);
    assert.equal(msg.result, undefined);
    assert.ok(!JSON.stringify(msg).includes('example.invalid'));
  }
  const notification = await rpc(undefined, 'resources/read', {uri});
  assert.equal(notification.status, 202);
  assert.equal(notification.body, null);
  assert.equal((await rpc(1, 'resources/read', {uri}, 'enforced')).status, 401);
});
