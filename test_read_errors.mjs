import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';

const origin='https://api.eurocompliancestudio.com';
const api=(path,options)=>worker.fetch(new Request(origin+path,options),{GATEWAY_AUTH_MODE:'open'},{});
const deny=()=>new Response('upstream private diagnostic',{status:403});
async function tool(name,args){
  const response=await api('/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:7,method:'tools/call',params:{name,arguments:args}})});
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'),/no-store/);
  const {result,id}=await response.json();
  assert.equal(id,7);
  assert.doesNotMatch(JSON.stringify(result),/upstream private diagnostic/);
  return result;
}
const host='unreadable-store.example';
const url='https://'+host;
const sources=[
  ['seo-geo-audit','seo_geo_audit',{urls:url}],
  ['enrich-domain','enrich_domain_tech',{domains:host}],
  ['shopify-catalog','shopify_catalog_apps',{stores:host}],
  ['eu-site-compliance','eu_site_compliance',{url}],
  ['bfsg-statement','generate_bfsg_statement',{url}],
];
for (const [path,name,args] of sources) test(path+' reports the same read failure over REST and MCP',async t=>{
  t.mock.method(globalThis,'fetch',async()=>deny());
  const res=await api('/v1/'+path+'?'+new URLSearchParams(args));
  assert.equal(res.status,503);
  assert.match(res.headers.get('cache-control'),/no-store/);
  const rest=await res.json();
  const mcp=await tool(name,args);
  assert.equal(mcp.isError,true);
  assert.match(mcp.content[0].text,/Tool execution error/);
  for(const doc of [rest,mcp.structuredContent]) {
    assert.equal(doc?.code,'SOURCE_UNAVAILABLE');
    assert.equal(doc.upstream_status,403);
    assert.equal(doc.error,rest.error);
    assert.doesNotMatch(JSON.stringify(doc),/upstream private diagnostic/);
  }
});

test('a failed recall check is distinguishable from a checked empty feed and invalid request',async t=>{
  let offline=true;
  t.mock.method(globalThis,'fetch',async()=>offline?deny():Response.json({results:[]}));
  const path='/v1/global-recalls?source=FR',name='global_product_recalls';
  const res=await api(path);
  assert.equal(res.status,503);
  assert.match(res.headers.get('cache-control'),/no-store/);
  const rest=await res.json();
  const failed=await tool(name,{source:'FR'});
  assert.equal(failed.isError,true);
  for(const data of [rest,failed.structuredContent]){
    assert.equal(data?.code,'SOURCE_UNAVAILABLE');
    assert.equal(data.error,rest.error);
    assert.deepEqual(data.coverage,{checked:[],unavailable:['FR_RAPPELCONSO']});
  }
  const invalid=await tool(name,{source:'FR',gtin:'123'});
  assert.equal(invalid.isError,true);
  assert.equal(invalid.structuredContent.code,'INVALID_INPUT');
  assert.equal((await api(path+'&gtin=123')).status,400);
  offline=false;
  const ok=await tool(name,{source:'FR'});
  assert.ok(!ok.isError);
  const data=JSON.parse(ok.content[0].text);
  assert.equal(data.count,0);
  assert.deepEqual(data.coverage,{checked:['FR_RAPPELCONSO'],unavailable:[]});
});

test('no UCP evidence is an MCP error with the original withheld report still readable',async t=>{
  t.mock.method(globalThis,'fetch',async()=>deny());
  for (const [name,args] of [['ucp_commerce_audit',{url}],['ucp_compare',{a:host,b:'other-unreadable.example'}]]) {
    const result=await tool(name,args);
    assert.equal(result.isError,true);
    const body=JSON.parse(result.content[0].text);
    assert.deepEqual(body,result.structuredContent);
    assert.equal(body.code,'SOURCE_UNAVAILABLE');
    assert.equal(body.partial,true);
    assert.equal(body.count,1);
    const [row]=body.data;
    if(row.domain_a)assert.deepEqual([row.winner,row.score_margin],[null,null]);
    for(const site of row.domain_a?[row.domain_a,row.domain_b]:[row]){
      assert.equal(site.agentic_commerce_score,null);
      assert.equal(site.unavailable.length,5);
    }
  }
});

test('measured negatives and partially useful results still succeed',async t=>{
  t.mock.method(globalThis,'fetch',async raw=>{
    const u=new URL(raw);
    if (u.hostname===host)return deny();
    return u.pathname==='/robots.txt'?new Response('',{status:404}):deny();
  });
  for(const [name,args] of [
    ['ucp_commerce_audit',{url:'https://known-absence.example'}],
    ['ucp_compare',{a:host,b:'known-absence.example'}],
  ]){
    const result=await tool(name,args);
    assert.ok(!result.isError);
    const {data:[row],partial}=JSON.parse(result.content[0].text);
    assert.equal(partial,true);
    assert.deepEqual((row.domain_b||row).blocked_ai_bots,[]);
  }
});

test('one failed store does not erase another store’s verified products',async t=>{
  t.mock.method(globalThis,'fetch',async raw=>{
    const u=new URL(raw);
    if(u.hostname===host)return deny();
    if(u.pathname==='/products.json')return Response.json({products:[{id:42,title:'One product'}]});
    return new Response('<html><body>Public storefront</body></html>');
  });
  const result=await tool('shopify_catalog_apps',{stores:host+',another-shop.example'});
  assert.ok(!result.isError);
  const {data,partial}=JSON.parse(result.content[0].text);
  assert.equal(partial,true);
  assert.equal(data.find(r=>!r.error).title,'One product');
  assert.equal(data.find(r=>r.error).http_status,403);
});

test('empty 200 pages and connection failures preserve distinct statuses, not empty contact lists',async t=>{
  let status=200;
  t.mock.method(globalThis,'fetch',async()=>{
    if (!status)throw new Error('upstream private diagnostic');
    return new Response('   ',{status});
  });
  for(status of [200,0]){
    const args={domains:'no-page.example'};
    const res=await api('/v1/enrich-domain?domains='+args.domains);
    const result=await tool('enrich_domain_tech',args);
    assert.equal(res.status,503);
    assert.equal(result.isError,true);
    for(const failure of [await res.json(),result.structuredContent]){
      assert.equal(failure.code,'SOURCE_UNAVAILABLE');
      assert.equal(failure.upstream_status,status);
      assert.deepEqual(failure.data,[]);
    }
  }
});

for(const headers of [{'cf-mitigated':'challenge'},{'content-range':'bytes 0-127/512'}]) {
  test('200 with '+Object.keys(headers)[0]+' cannot supply a score, contact, review or product', async t=>{
    t.mock.method(globalThis,'fetch',async raw=>{
      const u=new URL(raw);
      if(u.pathname==='/products.json') return Response.json({products:[{id:1,title:'Unverified'}]},{headers});
      if(u.hostname==='apps.apple.com') return new Response('<script id="serialized-server-data">[{"$kind":"Review","id":1,"title":"Unverified","rating":5}]</script>',{headers});
      return new Response('<html><title>Unverified</title>contact@example.org</html>',{headers});
    });
    for(const [path,name,args] of [...sources.slice(0,3),['appstore-reviews','appstore_reviews',{appIds:'123'}]]){
      const rest=await api('/v1/'+path+'?'+new URLSearchParams(path==='appstore-reviews'?{app_ids:'123'}:args));
      assert.equal(rest.status,503);
      const result=await tool(name,args);
      assert.equal(result.isError,true);
      assert.equal(result.structuredContent.upstream_status,200);
      assert.doesNotMatch(JSON.stringify(result),/contact@example.org|Unverified/);
    }
  });
}

test('unverified auxiliary resources do not invalidate independently checked pages or products',async t=>{
  const headers={'cf-mitigated':'challenge'};
  t.mock.method(globalThis,'fetch',async raw=>{
    const u=new URL(raw);
    if(u.pathname==='/products.json') return Response.json({products:[{id:1,title:'Observed'}]});
    if(u.hostname==='store-data.example' && u.pathname==='/')return new Response('<html><title>Observed</title></html>');
    return new Response('cdn.shopify.com',{headers});
  });
  const seo=await tool('seo_geo_audit',{urls:'https://store-data.example'});
  const shop=await tool('shopify_catalog_apps',{stores:'apps-down.example'});
  for(const result of [seo,shop]){
    assert.ok(!result.isError);
    const {partial,data:[row]}=JSON.parse(result.content[0].text);
    assert.equal(partial,true);
    assert.equal(row.title,'Observed');
    if(result===shop) assert.equal(row.store_apps,null);
    else assert.deepEqual(row.unavailable,['robots.txt','sitemap.xml','llms.txt']);
  }
});
