import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { engineSubstack, FeedUnavailable } from './src/engines_core.js';
import { clearL1EdgeCache } from './src/edge_cache.js';
import { sourceIssue } from './src/news.js';

const origin='https://api.eurocompliancestudio.com';
const archive='/v1/substack-posts';
const news='/v1/google-news';
const env={GATEWAY_AUTH_MODE:'open',CACHE_TTL_SEC:'180'};
const request=(path,init)=>worker.fetch(new Request(origin+path,init),env,{});
const post=(site,id=1)=>({title:'Story '+id,canonical_url:site+'/p/'+id});
const feed='<rss><channel><item><title>Report on rate limits</title><link>https://publisher.example/story</link>'+
  '<source url="https://publisher.example">Publisher</source></item></channel></rss>';
const busy=(seconds='72')=>new Response('provider diagnostic',{status:429,headers:{'retry-after':seconds}});
const fake=(t,answer)=>{
  clearL1EdgeCache();
  return t.mock.method(globalThis,'fetch',async raw=>answer(new URL(raw)));
};

async function tool(name,args) {
  const res=await request('/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({id:3,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})});
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control'),/no-store/);
  return (await res.json()).result;
}

test('mixed newsletters preserve verified results, aliases, source order and a safe failure index',async t=>{
  const calls=fake(t,url=>url.host==='busy.example' ? busy() :
    Response.json({posts:[post(url.origin),post(url.origin,2)]}));
  const res=await request(archive+'?pub=a.example&publications=busy.example/private%3Ftoken%3Ddummy&pub=b.example&limit=2');
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.equal(res.headers.get('retry-after'),null);
  const result=await tool('substack_archive',{publications:'a.example,busy.example/private?token=dummy,b.example',limit:2});
  assert.ok(!result.isError);
  for (const doc of [await res.json(),JSON.parse(result.content[0].text)]) {
    assert.equal(doc.count,2);
    assert.equal(doc.partial,true);
    assert.equal(doc.feed,undefined);
    assert.deepEqual(doc.coverage,{checked:['https://a.example','https://b.example'],unavailable:['https://busy.example']});
    assert.deepEqual(doc.data.map(row=>row.publication),doc.coverage.checked);
    assert.deepEqual(doc.data.map(row=>row.canonical_url),['https://a.example/p/1','https://b.example/p/1']);
    const [issue]=doc.source_issues;
    assert.equal(issue.source,'SUBSTACK');
    assert.equal(issue.source_index,1);
    assert.equal(issue.reason,'rate_limited');
    assert.equal(issue.retry_after_seconds,72);
    assert.doesNotMatch(JSON.stringify(doc),/private|dummy|provider diagnostic/);
  }
  assert.equal(calls.mock.callCount(),6);
});

test('partial zero is distinct from confirmed empty and unverified archive errors',async t=>{
  const fetch=fake(t,url=>url.host==='empty.example' ? Response.json({posts:[]}) :
    Response.json({posts:[],total:3}));
  const mixed=await (await request(archive+'?pub=empty.example,bad.example')).json();
  assert.equal(mixed.count,0);
  assert.equal(mixed.partial,true);
  assert.equal(mixed.source_issues[0].reason,'invalid_response');
  assert.deepEqual(mixed.coverage.checked,['https://empty.example']);
  const empty=await (await request(archive+'?pub=empty.example')).json();
  assert.equal(empty.count,0);
  assert.ok(!empty.partial && !empty.source_issues);
  assert.equal((await request(archive+'?pub=bad.example')).status,503);
  assert.equal(fetch.mock.callCount(),4);
});

test('news keeps publisher attribution and distinguishes access denial from rate limits after deduplication',async t=>{
  const fetch=fake(t,url=>{
    const q=url.searchParams.get('q');
    if(q.startsWith('denied')) return new Response('provider diagnostic',{status:403,headers:{'retry-after':'300'}});
    return q.startsWith('busy') ? busy() : new Response(feed);
  });
  const res=await request(news+'?q=daily,daily,denied,busy');
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control'),/no-store/);
  const doc=await res.json();
  assert.equal(doc.count,1);
  assert.equal(doc.data[0].source_name,'Publisher');
  assert.equal(doc.data[0].source_url,'https://publisher.example');
  assert.deepEqual(doc.coverage,{checked:['daily'],unavailable:['denied','busy']});
  assert.deepEqual(doc.source_issues.map(i=>[i.source_index,i.reason,i.retry_after_seconds]),
    [[2,'access_restricted',undefined],[3,'rate_limited',72]]);
  assert.doesNotMatch(JSON.stringify(doc.source_issues),/provider diagnostic|daily|denied|busy|https:/);
  assert.equal(fetch.mock.callCount(),3);
});

for(const [source,path,name,args] of [
  ['GOOGLE_NEWS',news+'?q=test','google_news_intel',{queries:'test'}],
  ['SUBSTACK',archive+'?pub=busy.example','substack_archive',{publications:'busy.example'}],
]) test(source+' 429 is non-cacheable with provider delay in HTTP and MCP, no automatic retries',async t=>{
  const fetch=fake(t,()=>busy());
  const res=await request(path);
  assert.equal(res.status,503);
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.equal(res.headers.get('retry-after'),'72');
  assert.match(res.headers.get('access-control-expose-headers'),/retry-after/i);
  const failure=await tool(name,args);
  assert.equal(failure.isError,true);
  for(const doc of [await res.json(),failure.structuredContent]) {
    assert.equal(doc.code,source+'_UNAVAILABLE');
    assert.equal(doc.upstream_status,429);
    assert.equal(doc.retry_after_seconds,72);
    assert.equal(doc.source_issues[0].source,source);
    assert.equal(doc.source_issues[0].reason,'rate_limited');
    assert.equal(doc.source_issues[0].source_index,0);
    assert.equal(Boolean(doc.search_url),source==='GOOGLE_NEWS');
    assert.doesNotMatch(JSON.stringify(doc),/provider diagnostic/);
  }
  assert.equal(fetch.mock.callCount(),2);
});

test('provider delays are positive, bounded and never inferred from arbitrary text',t=>{
  const now=Date.UTC(2026,11,14,12,0,0);
  t.mock.method(Date,'now',()=>now);
  const retry=(value,status=429)=>sourceIssue('SUBSTACK',0,{
    status,headers:new Headers({'Retry-After':value})}).retry_after_seconds;
  assert.equal(retry(new Date(now+90000).toUTCString(),503),90);
  assert.equal(retry('86400'),86400);
  assert.equal(retry('5',403),undefined);
  for(const value of ['0','-3','2.8','1e2','86401','300 seconds','unknown','',new Date(now-9000).toUTCString()]) {
    assert.equal(retry(value),undefined,value);
  }
});

test('only a safe common retry interval is exposed at batch level',async t=>{
  fake(t,url=>url.host==='blocked.example'?new Response(null,{status:451}):busy(url.host==='a.example'?'60':'300'));
  for(const [pubs,expected] of [['a.example,b.example','300'],['b.example,a.example','300'],
      ['a.example,blocked.example',null],['blocked.example,a.example',null]]) {
    const res=await request(archive+'?pub='+pubs);
    assert.equal(res.status,503);
    assert.equal(res.headers.get('retry-after'),expected);
    const doc=await res.json();
    const failure=await tool('substack_archive',{publications:pubs});
    assert.equal(failure.isError,true);
    assert.equal(failure.structuredContent.error,doc.error);
    assert.equal(failure.structuredContent.retry_after_seconds,doc.retry_after_seconds);
    assert.deepEqual(failure.structuredContent.source_issues,doc.source_issues);
    for(const text of [doc.error,failure.content[0].text]) {
      if(expected) assert.match(text,/at least 300 seconds/);
      else assert.match(text,/Stop automatic retries.*source_issues/);
      assert.doesNotMatch(text,/60 seconds/);
    }
    assert.equal(doc.source_issues.length,2);
    assert.equal(doc.retry_after_seconds,expected ? Number(expected) : undefined);
  }
});

test('news does not imply a batch wait when one query lacks provider timing',async t=>{
  fake(t,url=>url.searchParams.get('q').startsWith('first') ? busy('10') : new Response(null,{status:503}));
  const res=await request(news+'?q=first,second');
  assert.equal(res.headers.get('retry-after'),null);
  const doc=await res.json();
  const failure=await tool('google_news_intel',{queries:'first,second'});
  assert.equal(failure.isError,true);
  assert.deepEqual(failure.structuredContent.source_issues,doc.source_issues);
  assert.equal(doc.retry_after_seconds,undefined);
  assert.deepEqual(doc.source_issues.map(i=>i.retry_after_seconds),[10,undefined]);
  assert.match(doc.error,/Stop automatic retries/);
  assert.doesNotMatch(failure.content[0].text,/10 seconds/);
  assert.equal(new URL(failure.structuredContent.search_url).searchParams.get('q'),'first when:7d');
});

test('incomplete or challenged HTTP 200 is unusable even with superficially valid posts or RSS',async t=>{
  let headers;
  fake(t,url=>url.host==='news.google.com'?new Response(feed,{headers}):Response.json([post(url.origin)],{headers}));
  for(const [h,reason] of [[{'content-range':'bytes 0-5/200'},'incomplete'],[{'cf-mitigated':'challenge'},'access_restricted']]){
    headers=h;
    for(const path of [news+'?q=story',archive+'?pub=partial.example']) {
      const res=await request(path);
      assert.equal(res.status,503);
      assert.equal((await res.json()).source_issues[0].reason,reason);
    }
  }
});

test('bad items and malformed archives cannot become verified empty results',async t=>{
  let data;
  fake(t,()=>Response.json(data));
  for(data of [{posts:[],success:false},{posts:[],partial:true},{posts:[],errors:['busy']},
    {posts:[post('https://site.example'),{canonical_url:'missing'}]},[{...post('https://a.example'),comment_count:-1}]]) {
    await assert.rejects(engineSubstack({publications:'test.example',limit:1}),
      err=>err instanceof FeedUnavailable && err.sourceIssues[0].reason==='invalid_response');
  }
});

test('oversize and malformed batches never fetch a default or silently drop a selector',async t=>{
  const fetch=fake(t,url=>Response.json([post(url.origin)]));
  for (const query of ['pub=','publications=','pub=&publications=a.example']) {
    assert.equal((await request(archive+'?'+query)).status,400,query);
  }
  for(const value of ['a.example,b.example,c.example,d.example','a.example,,b.example','%20','https%3A%2F%2F','ftp%3A%2F%2Fftp.example']) {
    const res=await request(archive+'?pub='+value);
    assert.equal(res.status,400,value);
    assert.equal((await res.json()).code,'INVALID_INPUT');
  }
  for(const publications of ['',[],[null],123]) {
    assert.equal((await tool('substack_archive',{publications})).isError,true);
  }
  assert.equal(fetch.mock.callCount(),0);
  const sample=await (await request(archive)).json();
  assert.equal(sample.data[0].publication,'https://www.lennysnewsletter.com');
  assert.equal(fetch.mock.callCount(),1);
});

test('blocked publication credentials never enter source labels, posts or worker requests',async t=>{
  const fetch=fake(t,url=>Response.json([post(url.origin)]));
  const bad='https://fixture:fixture@blocked.example/segment?access=dummy';
  for(const value of [bad,bad+',a.example']){
    const res=await request(archive+'?pub='+encodeURIComponent(value));
    assert.equal(res.status,200);
    const doc=await res.json();
    assert.equal(doc.partial,true);
    assert.equal(doc.source_issues[0].reason,'blocked_url');
    assert.doesNotMatch(JSON.stringify(doc),/fixture|blocked\.example|segment|dummy/);
    if(value===bad) assert.equal(doc.data[0].blocked_ssrf,true);
    else assert.deepEqual(doc.data.map(row=>row.publication),['https://a.example']);
  }
  assert.equal(fetch.mock.callCount(),1);
});

test('an entirely blocked archive batch preserves safe REST issue details in the MCP error',async t=>{
  const fetch=fake(t,()=>{throw new Error('Blocked publication must not reach an upstream');});
  const publications='https://fixture:fixture@blocked.example/private,https://localhost';
  const rest=await (await request(archive+'?pub='+encodeURIComponent(publications))).json();
  const failure=await tool('substack_archive',{publications});
  assert.equal(failure.isError,true);
  assert.deepEqual(failure.structuredContent?.source_issues,rest.source_issues);
  assert.deepEqual(rest.source_issues.map(i=>[i.source_index,i.reason]),[[0,'blocked_url'],[1,'blocked_url']]);
  assert.doesNotMatch(JSON.stringify(failure),/fixture|blocked\.example|localhost|private/);
  assert.equal(fetch.mock.callCount(),0);
});
