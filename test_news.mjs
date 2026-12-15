import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { engineGoogleNews, FeedUnavailable } from './src/engines_core.js';
import { readNewsItems } from './src/news.js';

const origin = 'https://api.eurocompliancestudio.com';
const feed = (body = '') => '<?xml version="1.0"?><rss version="2.0"><channel>' + body + '</channel></rss>';
const item = id => '<item><title>' + id + '</title><link>https://news.google.com/rss/articles/' + id + '</link></item>';
const call = query => worker.fetch(new Request(origin + '/v1/google-news?' + query), { GATEWAY_AUTH_MODE: 'open' }, {});
const fake = (t, answer) => t.mock.method(globalThis, 'fetch', async (raw, options) => {
  const url = new URL(raw);
  assert.equal(url.origin + url.pathname, 'https://news.google.com/rss/search');
  return answer(url.searchParams, options);
});

test('RSS reads escaped text exactly once, quoted source URLs, CDATA and attributed items', () => {
  const raw = '<item xml:lang="en"><title>AT&amp;T &#8212; &#x2605; &amp;lt; <![CDATA[&amp;]]></title>' +
    '<source url=\'https://example.org/?x=1&amp;y=2\'><![CDATA[News & Data]]></source>' +
    '<link><![CDATA[https://news.google.com/rss/articles/id?x=1&y=2]]></link>' +
    '<pubDate>Mon, 14 Dec 2026 16:04:00 GMT</pubDate></item>';
  const rows = readNewsItems(feed(raw), 5);
  assert.deepEqual(rows, [{ title: 'AT&T — ★ &lt; &amp;', source: 'News & Data',
    link: 'https://news.google.com/rss/articles/id?x=1&y=2', sourceUrl: 'https://example.org/?x=1&y=2',
    pubDate: 'Mon, 14 Dec 2026 16:04:00 GMT' }]);
});

test('comments, escaped HTML and descriptions do not manufacture news', () => {
  const raw = '<!--' + item('comment') + '--><description><![CDATA[' + item('example') + ']]></description>';
  assert.deepEqual(readNewsItems(feed(raw), 5), []);
  assert.equal(readNewsItems(feed(raw + item('real') + item('real')), 5).length, 1);
  assert.deepEqual(readNewsItems('<rss><channel/></rss>', 3), []);
});

test('malformed RSS, invalid URLs and bad records beyond the requested limit fail closed', () => {
  const ok = item('ok');
  for (const body of [
    '', feed().slice(0, -2), '<html>' + feed(ok) + '</html>', feed(ok) + feed(),
    feed('<error>busy</error>'), feed('<partial>true</partial>'), '<rss><channel/><channel/></rss>',
    feed(ok + '<item>'), feed(ok + '<item><title>missing link</title></item>'), feed(ok + '<item/>'),
    feed(ok.replace('https://news.google.com', 'invalid')), feed(ok.replace('https://', 'ftp://')),
    feed(ok.replace('https://', 'https://someone@')), feed(ok.replace('</item>', '<source url="malformed">News</source></item>')),
    feed(ok.replace('</item>', '<pubDate>not a date</pubDate></item>')),
    feed(ok.replace('</item>', '<title>duplicate</title></item>')), feed(ok.replace('ok', '&#x110000;')),
    feed(ok.replace('ok', '&unresolved;')), feed(ok.replace('ok', '\ufffd')),
    feed('<description>' + ok + '</description>'), feed('<![CDATA[unclosed'), '<!DOCTYPE rss>' + feed(ok),
  ]) assert.throws(() => readNewsItems(body, 1), body);
});

test('denial, rate limit and redirect cancel immediately without waiting for the response body', async t => {
  let status, cancelled = 0, reads = 0;
  const fetch = fake(t, (_, options) => {
    assert.equal(options.redirect, 'manual');
    const body = new ReadableStream({
      pull(controller) { reads++; controller.error(new Error('denial body must not be read')); },
      cancel() { cancelled++; },
    }, { highWaterMark: 0 });
    return new Response(body, { status });
  });
  for (status of [206, 302, 403, 429, 503]) {
    const res = await call('q=denial' + status);
    assert.equal(res.status, 503);
    assert.match(res.headers.get('cache-control'), /no-store/);
    const doc = await res.json();
    assert.equal(doc.upstream_status, status);
    assert.equal(doc.code, 'GOOGLE_NEWS_UNAVAILABLE');
    assert.equal(new URL(doc.search_url).origin, 'https://news.google.com');
  }
  assert.equal(fetch.mock.callCount(), 5);
  assert.equal(reads, 0);
  assert.equal(cancelled, 5);
});

test('header and stream overflow, partial content and malformed bodies never reach the cache', async t => {
  let response;
  fake(t, () => response);
  const valid = feed(item('one'));
  for (const [i, part] of [
    new Response(valid, { headers: { 'content-range': 'bytes 0-99/1000' } }),
    new Response(valid, { headers: { 'content-length': '1500001' } }),
    new Response(valid, { headers: { 'content-length': '2000' } }),
    new Response(valid + ' '.repeat(1_500_000)), new Response(feed(item('one') + '<item>')),
    new Response(feed('<error>denied</error>')),
  ].entries()) {
    response = part;
    const res = await call('q=truncated' + i + '&limit=1');
    assert.equal(res.status, 503);
    assert.match(res.headers.get('cache-control'), /no-store/);
  }
});

test('only omitted engine queries use the default and invalid parameters never reach the source', async t => {
  const fetch = fake(t, () => new Response(feed()));
  for (const queries of ['', ' ', ',', 'A,,B', 4, {}, null, [], [null], [4], [''], 'a,b,c,d,e,f', 'x'.repeat(513)]) {
    await assert.rejects(engineGoogleNews({ queries }), { statusCode: 400 });
  }
  for (const q of ['q=&q=apple','q=apple&q=', 'q=%20', 'q=test&lang=', 'q=test&country=', 'q=test&when=',
    'q=a,b,c,d,e,f','q=t&country=12','q=t&when=none','q=t&lang=fr-CA&country=US']) {
    assert.equal((await call(q)).status, 400, q);
  }
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(await engineGoogleNews({}), []);
  assert.equal(new URL(fetch.mock.calls[0].arguments[0]).searchParams.get('q'), 'NVIDIA when:7d');
});

test('any window, specific locale, duplicate queries and encoded search text are preserved', async t => {
  const fetch = fake(t, () => new Response(feed()));
  const res = await call('q=R%26D%23weekly&q=R%26D%23weekly&when=any&lang=fr-CA');
  assert.equal(res.status, 200);
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(Object.fromEntries(new URL(fetch.mock.calls[0].arguments[0]).searchParams),
    { q: 'R&D#weekly', gl: 'CA', hl: 'fr-CA', ceid: 'CA:fr' });
});

test('multi-query results alternate, deduplicate and report every source even under a row limit', async t => {
  const fetch = fake(t, params => {
    const q = params.get('q').split(' ')[0];
    return new Response(feed(item(q) + item('shared')));
  });
  const res = await call('q=first,first&q=second&limit=3');
  const doc = await res.json();
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(doc.coverage, { checked: ['first', 'second'], unavailable: [] });
  assert.deepEqual(doc.data.map(row => row.title), ['first', 'second', 'shared']);
  assert.ok(!doc.partial);
});

test('mixed denials remain partial, including zero matching rows. A wholly denied search fails', async t => {
  fake(t, params => {
    const q = params.get('q').split(' ')[0];
    return q === 'denied' ? new Response('denied', { status: 429 }) : new Response(feed(q === 'empty' ? '' : item(q)));
  });
  for (const q of ['valid', 'empty']) {
    const res = await call('q=' + q + ',denied&limit=1');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control'), /no-store/);
    const doc = await res.json();
    assert.equal(doc.partial, true);
    assert.equal(doc.count, q === 'valid' ? 1 : 0);
    assert.deepEqual(doc.coverage, { checked: [q], unavailable: ['denied'] });
  }
  await assert.rejects(engineGoogleNews({ queries: 'denied' }), FeedUnavailable);
});

test('a syndication channel with generator, image, namespaces, guid and escaped description yields one real item', async t => {
  const link = 'https://news.google.com/rss/articles/opaque-id?oc=5';
  const raw = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>' +
    '<generator>NFE/5.0</generator><title>News &amp; updates</title><link>https://news.google.com/</link>' +
    '<image><url>https://example.org/image</url><title>Logo</title></image><language>en-GB</language>' +
    '<item><title>Chips &amp; devices</title><link>' + link + '</link><guid isPermaLink="false">opaque-id</guid>' +
    '<pubDate>Mon, 14 Dec 2026 16:04:00 GMT</pubDate><description>&lt;a href="https://example.org/"&gt;Title&lt;/a&gt;</description>' +
    '<media:thumbnail url="https://example.org/preview" width="80"/><source url="https://example.org">Publisher</source></item></channel></rss>';
  fake(t, () => new Response(raw, { headers: { 'content-length': '506', 'content-encoding': 'gzip' } }));
  const doc = await (await call('q=widgets&country=GB')).json();
  assert.equal(doc.count, 1);
  assert.equal(doc.data[0].google_news_url, link);
  assert.equal(doc.data[0].title, 'Chips & devices');
  assert.equal(doc.data[0].source_name, 'Publisher');
});

test('MCP carries coverage and a same-edition search link for an unavailable query', async t => {
  fake(t, params => params.get('q').startsWith('blocked') ? new Response('', {status:403}) : new Response(feed(item('hit'))));
  const invoke = async queries => {
    const r = await worker.fetch(new Request(origin + '/mcp', { method: 'POST', headers: { 'content-type':'application/json' },
      body: JSON.stringify({ jsonrpc:'2.0', id:7, method:'tools/call', params:{ name:'google_news_intel',
        arguments:{ queries, lang:'fr', country:'CA', when:'1d' } } }) }), { GATEWAY_AUTH_MODE:'open' }, {});
    assert.match(r.headers.get('cache-control'), /no-store/);
    return (await r.json()).result;
  };
  const denied = await invoke('blocked');
  assert.equal(denied.isError, true);
  const target = new URL(denied.content[0].text.match(/https:\/\/news\.google\.com\/search\?\S+/)[0]);
  assert.deepEqual(Object.fromEntries(target.searchParams), { q:'blocked when:1d', gl:'CA', hl:'fr-CA', ceid:'CA:fr' });
  const mixed = JSON.parse((await invoke('ok,blocked')).content[0].text);
  assert.equal(mixed.partial, true);
  assert.equal(mixed.count, 1);
  assert.deepEqual(mixed.coverage, { checked:['ok'], unavailable:['blocked'] });
});

test('n8n 2.1.1 blank REST query explicitly returns the documented example', async t => {
  const calls = fake(t, params => new Response(feed(item('demo'))));
  for (const q of ['q=&when=7d&limit=20','when=7d','q=NVIDIA']) {
    const res = await call(q);
    const data = await res.json();
    assert.equal(res.status,200);
    assert.equal(data.data[0].query,'NVIDIA');
    assert.equal(data.example_query,q==='q=NVIDIA'?undefined:'NVIDIA');
  }
  assert.equal(new URL(calls.mock.calls[0].arguments[0]).searchParams.get('q'),'NVIDIA when:7d');
});
