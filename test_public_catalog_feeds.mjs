import {beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {readNewsItems, readPodcastContact} from './src/news.js';
import {clearL1EdgeCache} from './src/edge_cache.js';

const origin='https://offline.invalid';
const env={GATEWAY_AUTH_MODE:'open', CACHE_TTL_SEC:'180'};
const publicFeed='https://podcast.example.org/feed.xml';
const rss='<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>'+
  '<title>Sample</title><itunes:owner><itunes:email>producer@example.org</itunes:email></itunes:owner></channel></rss>';
const news={
  path:'/v1/google-news', tool:'google_news_intel', host:'news.google.com',
  query:'q=commerce&when=7d&limit=3', args:{queries:'commerce',when:'7d',limit:3},
  key:'query', sample:'commerce', example:'NVIDIA', selector:'queries',
  reply:id=>new Response('<rss><channel>'+(id?'<item><title>Article '+id+'</title>'+
    '<link>https://news.google.com/rss/articles/'+id+'</link></item>':'')+'</channel></rss>'),
};
const podcasts={
  path:'/v1/podcast-leads', tool:'podcast_host_leads', host:'itunes.apple.com',
  query:'q=SaaS&limit=1', args:{keywords:'SaaS',limit:1},
  key:'keyword', sample:'SaaS', example:'SaaS founders', selector:'keywords',
  reply:(id,feedUrl=publicFeed)=>Response.json({resultCount:id?1:0,results:id?[{collectionName:'Podcast '+id,feedUrl}]:[]}),
};

beforeEach(clearL1EdgeCache);
function source(t,spec,respond=id=>spec.reply(id),feed=()=>new Response(rss)) {
  const requests=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const target=new URL(url);
    if(target.hostname==='podcast.example.org') return feed(target);
    if(target.hostname!==spec.host) return new Response('unavailable',{status:503});
    requests.push({target,init});
    return respond(requests.length,target.searchParams);
  });
  return requests;
}
async function rest(spec,query=spec.query,headers={},config=env) {
  const res=await worker.fetch(new Request(origin+spec.path+'?'+query,{headers}),config,{});
  assert.match(res.headers.get('cache-control') || '',/no-store/);
  return {status:res.status,...await res.json()};
}
async function tool(spec,args=spec.args,headers={},query='') {
  const res=await worker.fetch(new Request(origin+'/mcp'+query,{method:'POST',headers,
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:spec.tool,arguments:args}}),
  }),env,{});
  assert.match(res.headers.get('cache-control') || '',/no-store/);
  const {result}=await res.json();
  if(result.isError) return {isError:true};
  return JSON.parse(result.content[0].text);
}
function shared(cold,warm) {
  assert.equal(cold.feed?.cache_status,'MISS');
  assert.equal(warm.feed?.cache_status,'L1_HIT');
  assert.ok(Number.isFinite(Date.parse(cold.feed.fetched_at)));
  assert.equal(warm.feed.fetched_at,cold.feed.fetched_at);
  assert.equal(warm.feed.max_age_seconds,180);
  assert.deepEqual(warm.data,cold.data);
}

for(const spec of [news,podcasts]) {
  test(spec.tool+' shares explicit samples and defaults across interfaces with distinct keys',async t=>{
    const requests=source(t,spec);
    const explicit=await rest(spec);
    assert.equal(explicit.status,200);
    assert.equal(explicit.data[0][spec.key],spec.sample);
    if(spec===podcasts) assert.equal(explicit.data[0].host_email,'producer@example.org');
    shared(explicit,await tool(spec));
    const defaults=await tool(spec,{});
    const warm=await rest(spec,'');
    assert.equal(warm.data[0][spec.key],spec.example);
    shared(defaults,warm);
    if(spec===news) assert.equal(warm.example_query,'NVIDIA');
    const otherLimit=await tool(spec,{...spec.args,limit:2});
    assert.equal(otherLimit.feed?.cache_status,'MISS');
    shared(otherLimit,await rest(spec,spec.query.replace(/limit=\d+/,'limit=2')));
    assert.equal(requests.length,3);
  });

  test(spec.tool+' shares in-flight reads only for an eligible sample',async t=>{
    const requests=source(t,spec);
    const results=await Promise.all([rest(spec),tool(spec),rest(spec),tool(spec)]);
    assert.equal(requests.length,1);
    assert.equal(results.filter(r=>r.feed?.cache_status==='MISS').length,1);
    assert.ok(results.every(r=>r.feed?.fetched_at===results[0].feed.fetched_at && r.count===1));
    const custom=spec.query.replace(spec.sample,'not-a-demo');
    const [a,b]=await Promise.all([rest(spec,custom),rest(spec,custom)]);
    assert.equal(requests.length,3);
    assert.notDeepEqual(a.data,b.data);
  });

  test(spec.tool+' never shares private, disabled or custom searches',async t=>{
    const requests=source(t,spec);
    const cold=await rest(spec);
    for(const headers of [{authorization:'Bearer fixture'},{'x-api-key':'fixture'},
      {cookie:'synthetic=1'},{'cache-control':'no-store'}]) {
      for(const result of [await rest(spec,spec.query,headers),await tool(spec,spec.args,headers)]) {
        assert.equal(result.feed,undefined);
        assert.notDeepEqual(result.data,cold.data);
      }
    }
    const disabled=await rest(spec,spec.query,{}, {...env,CACHE_TTL_SEC:'0'});
    assert.equal(disabled.feed,undefined);
    assert.notDeepEqual(disabled.data,cold.data);
    const scoped=await tool(spec,spec.args,{},'?workspace=private');
    assert.equal(scoped.feed,undefined);
    assert.notDeepEqual(scoped.data,cold.data);
    const custom='unlisted-private-search';
    const a=await rest(spec,spec.query.replace(spec.sample,custom));
    const b=await tool(spec,{...spec.args,[spec.selector]:custom});
    for(const result of [a,b]) {
      assert.equal(result.data[0][spec.key],custom);
      assert.equal(result.feed,undefined);
    }
    assert.notDeepEqual(a.data,b.data);
    shared(cold,await tool(spec));
    assert.equal(requests.length,13);
    for(const {init} of requests.slice(1)) {
      assert.ok(!(init.cf?.cacheTtlByStatus?.['200']>0),'Private search requested positive provider caching');
    }
  });

  test(spec.tool+' duplicates and extra options never inherit the public sample',async t=>{
    source(t,spec);
    const cold=await rest(spec);
    for(const result of [
      await rest(spec,spec.query+'&q='+spec.sample),
      await rest(spec,spec.query+'&limit='+spec.args.limit),
      await rest(spec,spec.query+'&unrecognized=extra'),
      await rest(spec,spec.query.replace(/limit=\d+/,'limit=garbage')),
      await tool(spec,{...spec.args,unrecognized:'extra'}),
      await tool(spec,{...spec.args,[spec.selector]:spec.sample+','+spec.sample}),
    ]) {
      assert.equal(result.feed,undefined);
      if(!result.isError && result.status!==400) {
        assert.ok(result.data?.length);
        assert.notDeepEqual(result.data,cold.data);
      }
    }
    shared(cold,await tool(spec));
  });

  test(spec.tool+' recovers after failure and empty results without caching either',async t=>{
    const requests=source(t,spec,n=>n===1 ? new Response('denied',{status:403}) : spec.reply(n===2?0:n));
    const failure=await rest(spec);
    assert.equal(failure.status,503);
    assert.equal(failure.feed,undefined);
    const empty=await tool(spec);
    assert.equal(empty.count,0);
    assert.equal(empty.feed,undefined);
    const recovered=await rest(spec);
    assert.equal(recovered.count,1);
    shared(recovered,await tool(spec));
    assert.equal(requests.length,3);
  });
}

test('n8n blank examples stay usable and a cached default never labels an explicit query as a fallback',async t=>{
  for(const [spec,params] of [[news,'q=&when=7d&limit=20'],[podcasts,'keywords=&limit=20']]) {
    const requests=source(t,spec);
    const sample=await rest(spec,params);
    assert.equal(sample.status,200);
    assert.equal(sample.data[0][spec.key],spec.example);
    shared(sample,await rest(spec,params));
    assert.equal(requests.length,1);
    if(spec===news) {
      assert.equal(sample.example_query,'NVIDIA');
      const explicit=await rest(spec,'q=NVIDIA&when=7d&limit=20');
      assert.equal(explicit.example_query,undefined);
      shared(sample,explicit);
    }
  }
});

test('a non-default news edition or time window stays outside the shared sample',async t=>{
  const requests=source(t,news);
  const cold=await rest(news);
  for(const args of [{country:'CA',lang:'fr-CA'},{lang:'es'},{when:'1h'}]) {
    const params=new URLSearchParams(news.query);
    for(const [key,value] of Object.entries(args)) params.set(key,value);
    const a=await rest(news,params);
    const b=await tool(news,{...news.args,...args});
    assert.equal(a.feed,undefined);
    assert.equal(b.feed,undefined);
    assert.notDeepEqual(a.data,b.data);
  }
  assert.equal(requests.length,7);
  shared(cold,await rest(news));
});

test('missing, query-bearing and HTTP podcast feeds are never shared',async t=>{
  let url;
  const requests=source(t,podcasts,n=>podcasts.reply(n,url));
  for(url of ['',publicFeed+'?access=fixture',publicFeed.replace('https:','http:')]) {
    const a=await rest(podcasts);
    const b=await tool(podcasts);
    assert.equal(a.feed,undefined);
    assert.equal(b.feed,undefined);
    assert.notDeepEqual(a.data,b.data);
  }
  assert.equal(requests.length,6);
});

test('private redirect targets and untyped podcast URLs are ineligible even when the RSS looks valid',async t=>{
  let url,redirect;
  const requests=source(t,podcasts,n=>podcasts.reply(n,url),target=>
    target.href===publicFeed && redirect ? Response.redirect(redirect) : new Response(rss));
  for([url,redirect] of [
    [publicFeed,'https://podcast.example.org/final?access=fixture'],
    [publicFeed,'http://podcast.example.org/final'],
    [[publicFeed],null],
  ]) {
    const a=await rest(podcasts);
    const b=await tool(podcasts);
    assert.equal(a.feed,undefined);
    assert.equal(b.feed,undefined);
    assert.ok(a.status===200 || a.status===503);
  }
  assert.equal(requests.length,6);
});

test('an HTML fragment or partial feed cannot supply cached podcast contacts',async t=>{
  let answer;
  const requests=source(t,podcasts,undefined,()=>answer());
  const malformed=[
    ()=>new Response(rss,{headers:{'content-range':'bytes 0-99/200'}}),
    ()=>new Response('<html><body><channel><itunes:email>producer@example.org</itunes:email></channel></body></html>'),
    ()=>new Response('<!doctype html><!--'+rss+'-->'),
    ()=>new Response('<rss><channel>'),
    ()=>new Response('<rss><channel><error>busy</error></channel></rss>'),
  ];
  for(answer of malformed) {
    const result=await rest(podcasts);
    assert.equal(result.feed,undefined);
    assert.equal(result.data[0].feed_status,'unavailable');
    assert.equal(result.data[0].host_email,'');
  }
  assert.equal(requests.length,malformed.length);
});

test('an unreadable podcast feed cannot replace a later complete result',async t=>{
  const requests=source(t,podcasts,n=>n===1 ? Response.json({resultCount:1,results:[
    {collectionName:'Failed RSS',feedUrl:'https://feed.example.org/feed'},
  ]}) : podcasts.reply(n));
  const partial=await rest(podcasts);
  assert.equal(partial.partial,true);
  assert.equal(partial.data[0].feed_status,'unavailable');
  assert.equal(partial.feed,undefined);
  const recovered=await tool(podcasts);
  assert.equal(recovered.data[0].partial,false);
  shared(recovered,await rest(podcasts));
  assert.equal(requests.length,2);
});

for(const kind of ['Apple Content-Range','Apple complete string','RSS challenge']) {
  test(kind+' is reported honestly and the next podcast search can recover',async t=>{
    const payload={resultCount:1,results:[{collectionName:'Sample',feedUrl:publicFeed}]};
    let challenge=kind==='RSS challenge';
    const requests=source(t,podcasts,n=>{
      if(n>1 || challenge) return podcasts.reply(n);
      if(kind==='Apple Content-Range') return Response.json(payload,{headers:{'content-range':'bytes 0-100/200'}});
      return Response.json({...payload,complete:'false'});
    },()=>new Response(rss,{headers:challenge?{'cf-mitigated':'challenge'}:{}}));
    const first=await rest(podcasts);
    assert.equal(first.feed,undefined);
    if(challenge) {
      assert.equal(first.status,200);
      assert.equal(first.partial,true);
      assert.equal(first.data[0].feed_status,'unavailable');
      assert.equal(first.data[0].host_email,'');
    } else {
      assert.equal(first.status,503);
      assert.equal(first.code,'PODCASTS_UNAVAILABLE');
      assert.equal(first.data,undefined);
    }
    challenge=false;
    const next=await tool(podcasts);
    assert.equal(next.data[0].host_email,'producer@example.org');
    shared(next,await rest(podcasts));
    assert.equal(requests.length,2);
  });
}

test('a long podcast episode does not obscure the checked channel owner in the RSS header',async t=>{
  const large=rss.replace('</channel>','<item><title>Episode</title><description>'+
    'Extended show notes. '.repeat(3000)+'</description></item></channel>');
  assert.ok(large.length>24576 && large.indexOf('<item>')<24576);
  const requests=source(t,podcasts,undefined,()=>new Response(large,{
    headers:{'content-type':'application/rss+xml','content-length':String(large.length)},
  }));
  const first=await rest(podcasts);
  assert.equal(first.data[0].feed_status,'checked');
  assert.equal(first.data[0].host_email,'producer@example.org');
  shared(first,await tool(podcasts));
  assert.equal(requests.length,1);
});

test('only direct channel and channel owner contact fields identify the podcast host',async t=>{
  const fake='<itunes:email>guest@example.org</itunes:email>';
  const owner='<itunes:owner>'+fake+'</itunes:owner>';
  let fragment;
  source(t,podcasts,undefined,()=>new Response(rss.replace(/<itunes:owner>.*?<\/itunes:owner>/,fragment)));
  for(const [content,expected] of [
    ['<item><title>Episode</title>'+owner+'</item>',''],
    ['<!--'+owner+'-->',''],
    ['<description><![CDATA['+owner+']]></description>',''],
    ['<unrelated>'+fake+'</unrelated>',''],
    ['<itunes:email>contact@example.org</itunes:email>','contact@example.org'],
    ['<!--'+fake+'--><itunes:owner><itunes:email>host@example.org</itunes:email></itunes:owner>','host@example.org'],
  ]) {
    clearL1EdgeCache();
    fragment=content;
    const row=(await rest(podcasts)).data[0];
    assert.equal(row.host_email,expected,content);
  }
});

test('a shared Google rejection preserves per-request example labels without retaining the error',async t=>{
  const requests=source(t,news,n=>n===1 ? new Response('Wait',{status:429,headers:{'retry-after':'90'}}) : news.reply(n));
  const [implicit,explicit]=await Promise.all([rest(news,''),rest(news,'q=NVIDIA')]);
  for(const failure of [implicit,explicit]) {
    assert.equal(failure.status,503);
    assert.equal(failure.retry_after_seconds,90);
    assert.equal(failure.feed,undefined);
  }
  assert.equal(implicit.example_query,'NVIDIA');
  assert.equal(explicit.example_query,undefined);
  assert.equal(requests.length,1);
  assert.equal((await rest(news,'')).count,1);
  assert.equal(requests.length,2);
});

test('a partial multi-query news batch never substitutes for the complete single-query sample',async t=>{
  const requests=source(t,news,(n,params)=>params.get('q').startsWith('missing') ?
    new Response('denied',{status:403}) : news.reply(n));
  const mixed=await rest(news,'q=commerce,missing&when=7d&limit=3');
  assert.equal(mixed.partial,true);
  assert.deepEqual(mixed.coverage.unavailable,['missing']);
  assert.equal(mixed.feed,undefined);
  const complete=await tool(news);
  assert.notDeepEqual(complete.data,mixed.data);
  shared(complete,await rest(news));
  assert.equal(requests.length,3);
});

test('ignore one empty podcast presentation element without requesting or evaluating its source',t=>{
  const net=t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected fetch');});
  const start='<script xmlns="http://www.w3.org/1999/xhtml" src="https://assets.example.org/view.js" charset="utf-8">';
  const wrap=tag=>rss.replace('<channel>',tag+'<channel>');
  const empty=start+'</script>';
  for(const tag of [empty,start.replace('>','/>')]){
    assert.equal(readPodcastContact(wrap(tag)),'producer@example.org');
    assert.throws(()=>readNewsItems(wrap(tag),1));
  }
  for(const tag of [start,start+'inline</script>',start+'<itunes:email>wrong@example.org</itunes:email></script>',
    empty+empty,empty.replace('https:','http:'),empty.replace('1999/xhtml','other'),'<script/>']){
    assert.throws(()=>readPodcastContact(wrap(tag)));
  }
  assert.equal(net.mock.callCount(),0);
});
