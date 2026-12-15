import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';

const scenarios = [
  {route:'ucp-audit',name:'ucp_commerce_audit',example:{url:'https://eurocompliancestudio.com'},response:'LiveUcpReport'},
  {route:'eu-site-compliance',name:'eu_site_compliance',example:{url:'https://apify.com'},response:'SiteChecks'},
  {route:'ucp-compare',name:'ucp_compare',example:{a:'allbirds.com',b:'amazon.com'},response:'UcpComparison'},
];
const call = (path,init) => worker.fetch(new Request('https://offline.example'+path,init),{GATEWAY_AUTH_MODE:'open'}, {});
const rpc = body => call('/mcp',{method:'POST',body});
const tool = (name,args,extra={}) => rpc(JSON.stringify({jsonrpc:'2.0',id:7,method:'tools/call',params:{name,arguments:args,...extra}}));
async function payload(response) {
  const {result}=await response.json();
  assert.ok(result && !result.isError);
  return JSON.parse(result.content[0].text);
}
function fixtures(t, denied=false) {
  return t.mock.method(globalThis,'fetch',async input=>{
    const {hostname,pathname}=new URL(input.url ?? input);
    if (hostname==='cloudflare-dns.com' || hostname==='dns.google') return Response.json({Status:0,Answer:[]});
    if (pathname==='/' || pathname==='/about') return denied ? new Response('unavailable',{status:403}) :
      new Response('<html lang="en"><body><main><h1>Sample</h1></main></body></html>',{headers:{'content-type':'text/html'}});
    return new Response('missing',{status:404});
  });
}
async function invalidRpc(response) {
  const {error,result}=await response.json();
  assert.match(response.headers.get('cache-control'),/no-store/);
  if (error) assert.equal(error.code,-32602);
  else {
    assert.equal(result.isError,true);
    assert.equal(result.structuredContent.code,'INVALID_INPUT');
  }
}

for (const {route,name,example} of scenarios) {
  const path='/v1/'+route;
  const pair='a' in example;
  const marker=pair ? 'example_domains' : 'example_url';
  const id=pair ? example : example.url;
  const key=pair ? 'a' : 'url';

  test(route+' labels only omitted targets, including tracking links and MCP clients',async t=>{
    fixtures(t);
    for (const row of [
      await (await call(path)).json(),
      await (await call(path+'?utm_source=docs&fbclid=test')).json(),
      await payload(await tool(name,undefined)),
      await payload(await tool(name,{}, {_meta:{progressToken:'example "key":{}'}})),
    ]) {
      assert.deepEqual(row[marker],id);
      assert.equal(row.count,1);
    }
    for (const args of [example, pair ? {a:'Store.Example',b:'https://Vendor.example'} : {url:'HTTPS://Store.Example/about'}]) {
      const rest=await call(path+'?'+new URLSearchParams(args)+'&utm_medium=studio&cb=1&_=2');
      for (const row of [await rest.json(),await payload(await tool(name,args))]) {
        assert.equal(row[marker],undefined);
        const actual=row.data[0];
        if (pair) {
          assert.equal(actual.domain_a.domain,args.a.toLowerCase());
          assert.equal(actual.domain_b.domain,args.b.replace('https://','').toLowerCase());
        } else {
          assert.equal(actual.domain,new URL(args.url).hostname);
        }
      }
    }
  });

  test(route+' rejects empty, repeated, partial and unknown inputs before loading a site',async t=>{
    const fetch=fixtures(t);
    const cases=[
      {[key.toUpperCase()]:'shop.example'},
      {...example,domain:'other.example'}, {...example,[key]:''}, {...example,[key]:' '},
      {...example,[key]:'store.ex\nample'}, {...example,[key.toUpperCase()]:'shop.example'},
      ...(pair ? [{a:example.a},{b:example.b},{a:example.a,b:''},{domainA:'a.example',domainB:'b.example'}] : [{domain:'shop.example'}]),
    ];
    const repeated=new URLSearchParams(example);
    repeated.append(key,'store.example');
    for (const params of [...cases,repeated]) {
      const response=await call(path+'?'+new URLSearchParams(params));
      assert.equal(response.status,400);
      assert.equal((await response.json()).code,'INVALID_INPUT');
      assert.match(response.headers.get('cache-control'),/no-store/);
    }
    for (const args of [...cases,null,[],true,7,'',...[null,0,false,[],{}].map(v=>({...example,[key]:v}))]) {
      await invalidRpc(await tool(name,args));
    }
    await invalidRpc(await tool(name,{},example));
    const request=JSON.stringify({jsonrpc:'2.0',id:7,method:'tools/call',params:{name,arguments:example}});
    const escaped=pair ? '\\u0061' : 'u\\u0072l';
    await invalidRpc(await rpc(request.replace('"arguments":{','"arguments":{"'+escaped+'":"x.example",')));
    await invalidRpc(await rpc(request.replace('"arguments":','"arguments":{}, "arguments":')));
    assert.equal(fetch.mock.callCount(),0);
  });
}

test('an unavailable EU example remains identified in the error response',async t=>{
  fixtures(t,true);
  const rest=await call('/v1/eu-site-compliance?nocache=1');
  assert.equal(rest.status,503);
  const {result}=await (await tool('eu_site_compliance',{})).json();
  assert.equal(result.isError,true);
  for (const body of [await rest.json(),result.structuredContent]) {
    assert.equal(body.code,'SOURCE_UNAVAILABLE');
    assert.equal(body.example_url,'https://apify.com');
  }
});

test('schemas describe explicit nonempty targets, separate examples and pair requirements',async ()=>{
  const api=await (await call('/openapi.json')).json();
  const {result}=await (await rpc(JSON.stringify({id:7,jsonrpc:'2.0',method:'tools/list'}))).json();
  for (const {route,name,example,response} of scenarios) {
    const schema=result.tools.find(t=>t.name===name).inputSchema;
    const op=api.paths['/v1/'+route].get;
    assert.equal(schema.additionalProperties,false);
    for (const param of op.parameters) {
      assert.equal(param.example,example[param.name]);
      assert.equal(param.schema.default,undefined);
      assert.equal(param.schema.minLength,1);
      assert.equal(schema.properties[param.name].minLength,1);
    }
    const marker='a' in example ? 'example_domains' : 'example_url';
    assert.ok(op.description.includes(marker));
    assert.ok(api.components.schemas[response].properties[marker]);
    if ('a' in example) assert.deepEqual(schema.dependentRequired,{a:['b'],b:['a']});
  }
});
