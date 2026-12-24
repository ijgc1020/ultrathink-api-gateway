import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {auditUcpAndAgenticCommerce as audit, generateUcpManifest, buildSelfUcpManifest, validateUcpManifestObject as validate} from './src/engines_ucp.js';
import {compareTwoDomainsUcp,renderCompareHtml} from './src/viral_agentic.js';

const get = path => worker.fetch(new Request('https://eurocompliancestudio.com'+path),{}, {});
const fixture = (t,respond) => t.mock.method(globalThis,'fetch', async url => {
  const {hostname,pathname} = new URL(url);
  return respond(hostname,pathname) || new Response('missing',{status:404});
});
const failed = () => new Response('unavailable',{status:503});

test('a documented absence is distinct from an unavailable source', async t=>{
  fixture(t,(host,path)=>host==='down.example' && path==='/llms.txt' ? failed():null);
  const empty = await audit('empty.example');
  assert.deepEqual(empty.unavailable,[]);
  assert.equal(empty.partial,false);
  const missing = await audit('down.example');
  assert.deepEqual(missing.unavailable,['llms.txt']);
  assert.equal(missing.embed_badge_markdown,'');
  assert.equal(missing.partial,true);
  assert(!missing.issues.some(x=>x.startsWith('Missing /llms.txt')));
});
test('both agent card paths are considered when one is unavailable', async t=>{
  fixture(t,(host,path)=>path.endsWith('agent-card.json')? failed():
    path.endsWith('agent.json') && host==='legacy.example' ? Response.json({name:'Store',skills:[]}) : null);
  assert.deepEqual((await audit('none.example')).unavailable,['a2a']);
  assert.deepEqual((await audit('legacy.example')).unavailable,[]);
});
test('incomplete results never suppress a successful retry',async t=>{
  let down=true;
  fixture(t,(host,path)=>down && path==='/robots.txt'?failed():null);
  const path='/v1/ucp-audit?url=https://retry.example';
  const first=await get(path);
  assert.match(first.headers.get('cache-control'),/no-store/);
  assert.deepEqual((await first.json()).data[0].unavailable,['robots.txt']);
  down=false;
  assert.equal((await (await get(path)).json()).data[0].partial,false);
});
test('no winner, score badge or stale report on an incomplete comparison',async t=>{
  fixture(t,(host,path)=>(host==='blocked.example'||host==='amazon.com') && path==='/.well-known/ucp'?failed():null);
  const pair='?a=up.example&b=blocked.example';
  const json=await get('/v1/ucp-compare'+pair);
  assert.match(json.headers.get('cache-control'),/no-store/);
  const result=(await json.json()).data[0];
  assert.equal(result.winner,null);
  assert.equal(result.score_margin,null);
  for (const path of ['/compare'+pair,'/compare'+pair+'&format=md','/audit/blocked.example','/audit/blocked.example?format=md']){
    const r=await get(path);
    assert.match(r.headers.get('cache-control'),/no-store/);
    const text=await r.text();
    assert.match(text,/Unverified/);
    assert.match(text,/Incomplete check/);
    assert.doesNotMatch(text,/leads by|badge\/ucp\?domain=|tied at/);
  }
  const curated=await get('/compare/allbirds-vs-amazon');
  assert.equal(curated.status,200);
  assert.match(curated.headers.get('cache-control'),/public, max-age=60/);
  const curatedHtml = await curated.text();
  assert.match(curatedHtml,/Snapshot \d{4}-\d{2}-\d{2} UTC/);
  assert.match(curatedHtml,/\/compare\/allbirds-vs-amazon/);
});
test('complete comparisons compute the correct winner and ties in either direction',async t=>{
  fixture(t,(host,path)=>host==='higher.example' && path==='/.well-known/ucp'?Response.json(generateUcpManifest('https://higher.example')):null);
  for (const [a,b,expected] of [['higher','lower','higher.example'],['lower','higher','higher.example'],['lower','other','tie']]) {
    const r=await compareTwoDomainsUcp(a+'.example',b+'.example');
    assert.equal(r.winner,expected);
    assert.equal(r.score_margin,expected==='tie'?0:40);
    const html=renderCompareHtml('https://eurocompliancestudio.com',r);
    assert.match(html,/class="vs-sep"/);
    assert.match(html,/class="st /);
    assert.doesNotMatch(html,/Incomplete check/);
  }
});
test('embed script is portable, no-referrer and syntax checked',async ()=>{
  const js=await (await get('/widget.js')).text();
  assert.match(js,/no-referrer/);
  assert.match(js,/credentials:'omit'/);
  assert.doesNotMatch(js,/innerHTML|localStorage/);
  new Function(js);
});

const probes = {
  ucp: ['has_ucp_manifest','ucp_valid','ucp_version','ucp_transports','ucp_capabilities','ucp_signing_keys_count'],
  'llms.txt': ['has_llms_txt'],
  'robots.txt': ['blocked_ai_bots'],
  a2a: ['has_a2a_agent_card'],
  markdown: ['supports_markdown_for_agents'],
};
const paths = {
  '/.well-known/ucp':'ucp', '/robots.txt':'robots.txt', '/llms.txt':'llms.txt',
  '/.well-known/agent-card.json':'a2a', '/.well-known/agent.json':'a2a', '/':'markdown',
};

function liveFixture(path) {
  switch (paths[path]) {
    case 'ucp': return Response.json(generateUcpManifest('https://shop.example'));
    case 'a2a': return Response.json({ name:'Shop', skills:[] });
    case 'llms.txt': return new Response('# Example Store\n\n> A list of public products.');
    case 'robots.txt': return new Response('User-agent: *\nAllow: /');
    case 'markdown': return new Response('# Store',{headers:{'content-type':'text/markdown'}});
  }
}

function checkUnknowns(row, missing) {
  assert.equal(row.partial,true);
  assert.deepEqual(row.unavailable,missing);
  assert.equal(row.agentic_commerce_score,null);
  assert.equal(row.embed_badge_markdown,'');
  for (const [name,fields] of Object.entries(probes)) {
    for (const field of fields) {
      assert.ok(Object.hasOwn(row,field),field);
      assert.equal(row[field] === null,missing.includes(name),field);
    }
  }
}

test('each failed probe withholds the score and only its own observations',async t=>{
  let down;
  fixture(t,(host,path)=>paths[path]===down ? new Response('denied',{status:403}) : liveFixture(path));
  const healthy = await audit('healthy.example');
  assert.equal(healthy.agentic_commerce_score,95);
  for (down of Object.keys(probes)) {
    const result = await audit('missing-'+down.replace('.','-')+'.example');
    checkUnknowns(result,[down]);
    for (const [key,fields] of Object.entries(probes)) {
      if (key!==down) for (const field of fields) assert.deepEqual(result[field],healthy[field],field);
    }
  }
});

test('REST and MCP expose the same withheld results, never a zero or an automatic winner',async t=>{
  fixture(t,(host,path)=>host==='denied.example' ? new Response('denied',{status:403}) : liveFixture(path));
  const requests=[
    ['/v1/ucp-audit?url=denied.example','ucp_commerce_audit',{url:'denied.example'}],
    ['/v1/ucp-compare?a=denied.example&b=ok.example','ucp_compare',{a:'denied.example',b:'ok.example'}],
  ];
  for (const [path,name,args] of requests) {
    const rest = await get(path);
    const mcp = await worker.fetch(new Request('https://eurocompliancestudio.com/mcp',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),
    }),{},{});
    for (const response of [rest,mcp]) assert.match(response.headers.get('cache-control'),/no-store/);
    for (const payload of [await rest.json(),JSON.parse((await mcp.json()).result.content[0].text)]) {
      assert.equal(payload.partial,true);
      const row = payload.data[0];
      checkUnknowns(row.domain_a || row,Object.keys(probes));
      if (name==='ucp_compare') {
        assert.equal(row.winner,null);
        assert.equal(row.score_margin,null);
        assert.equal(row.domain_b.agentic_commerce_score,95);
      }
    }
  }
});

test('trusted negative observations remain measurable and malformed probes are never retained',async t=>{
  let pathToFail, failure;
  fixture(t,(host,path)=>host==='gone.example' ? new Response('gone',{status:410}) :
    path===pathToFail ? failure() : path.endsWith('agent.json') ? null : liveFixture(path));
  const absent=await audit('gone.example');
  assert.equal(absent.partial,false);
  assert.equal(absent.agentic_commerce_score,35);
  assert.equal(absent.ucp_valid,false);
  assert.equal(absent.ucp_signing_keys_count,0);
  assert.deepEqual(absent.blocked_ai_bots,[]);
  for ([pathToFail,failure] of [
    ['/.well-known/ucp',()=>Response.json({error:'not available'})],
    ['/.well-known/ucp',()=>new Response('{"ucp":')],
    ['/.well-known/ucp',()=>new Response('{"ucp":{}}',{status:206})],
    ['/robots.txt',()=>new Response('User-agent: *\nAllow: /',{headers:{'content-range':'bytes 0-21/120'}})],
    ['/llms.txt',()=>new Response('# Store\n\n> Public products',{headers:{'cf-mitigated':'challenge'}})],
    ['/llms.txt',()=>new Response('x'.repeat(524289))],
    ['/.well-known/agent-card.json',()=>Response.json({name:'Error'})],
    ['/',()=>new Response('busy',{status:429})],
  ]) checkUnknowns(await audit('untrusted.example'),[paths[pathToFail]]);
  pathToFail=null;
  assert.equal((await audit('untrusted.example')).agentic_commerce_score,95);
});

test('first-party discovery and a replay against a different domain use identical scoring',async t=>{
  const origin='https://eurocompliancestudio.com';
  const responses=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const {hostname,pathname}=new URL(url);
    assert.equal(hostname,'replay.example');
    const replay=await worker.fetch(new Request(origin+pathname,{headers:options.headers}),{},{});
    responses.push([pathname,replay.status]);
    return replay;
  });
  const own=await audit(origin);
  assert.equal(responses.length,0);
  const replay=await audit('replay.example');
  assert.equal(responses.length,5);
  assert.ok(!responses.some(([p])=>p==='/.well-known/agent.json'),'skips legacy agent.json when agent-card.json is valid');
  assert.ok(responses.every(([,code])=>code===200));
  for (const field of ['agentic_commerce_score','partial','unavailable','issues',...Object.values(probes).flat()]) {
    assert.deepEqual(own[field],replay[field],field);
  }
  assert.equal(own.ucp_signing_keys_count,0);
  assert.equal(own.agentic_commerce_score,95);
  assert.match(own.embed_badge_markdown,/score=95\b/);
});

test('legacy /.well-known/agent.json is probed when /.well-known/agent-card.json is missing',async t=>{
  const seen=[];
  fixture(t,(_,path)=>{
    seen.push(path);
    if (path==='/.well-known/agent-card.json') return new Response('not found',{status:404});
    if (path==='/.well-known/agent.json') return Response.json({name:'LegacyAgent',url:'https://legacy.example',version:'1.0.0',skills:[{id:'s1',name:'S1'}]});
    return liveFixture(path);
  });
  const res=await audit('legacy-fallback.example');
  assert.ok(seen.includes('/.well-known/agent-card.json'));
  assert.ok(seen.includes('/.well-known/agent.json'));
  assert.equal(res.has_a2a_agent_card,true);
});

test('an unverified commerce probe cannot make a company result eligible for payment',async t=>{
  const {engineCompanyComplianceDd}=await import('./src/engines_agent_desk.js');
  const {isCacheablePayload}=await import('./src/edge_cache.js');
  fixture(t,(host,path)=>{
    if (host!=='company.example') return Response.json({Status:0,Answer:[]});
    if (path==='/.well-known/ucp') return new Response('busy',{status:429});
    return liveFixture(path);
  });
  const result=await engineCompanyComplianceDd({url:'https://company.example'});
  assert.equal(result.site_compliance.partial,false);
  checkUnknowns(result.ucp_agentic_readiness,['ucp']);
  assert.equal(result.partial,true);
  assert.notEqual(result.verdict,'CLEAR');
  assert.equal(result.findings.includes('GOOGLE_UCP_MANIFEST_LIVE'),false);
  assert.equal(isCacheablePayload(result),false);
});

test('versioned business profiles supply payment registry and correct discovery links',()=>{
  const template=generateUcpManifest('https://shop.example');
  const self=buildSelfUcpManifest('https://api.eurocompliancestudio.com');
  for(const doc of [template,self]) {
    assert.equal(validate(doc).valid,true);
    assert.equal(validate(doc).key_count,0);
    assert.deepEqual(doc.ucp.payment_handlers,{});
  }
  for (const [name,entries] of Object.entries(template.ucp.capabilities)) {
    assert.equal(entries[0].schema,'https://ucp.dev/2026-08-25/schemas/shopping/'+name.split('.').pop()+'.json');
  }
  for(const rows of Object.values(self.ucp.capabilities)){
    assert.equal(new URL(rows[0].schema).hostname,'eurocompliancestudio.com');
  }
  const service=doc=>doc.ucp.services['dev.ucp.shopping'][0];
  for(const broken of [
    d=>delete d.ucp.payment_handlers,d=>d.ucp.payment_handlers=[],d=>d.ucp.version='2026-02-31',
    d=>d.ucp.services=[],d=>d.ucp.services={'org.shop':[]},d=>d.ucp.services={'org.shop':[null]},
    d=>delete service(d).transport,d=>delete service(d).endpoint,d=>delete service(d).version,
    d=>service(d).endpoint='https://',d=>service(d).transport='unknown',d=>service(d).spec='http://shop.example',
    d=>d.ucp.capabilities={'org.sample':[{}]},d=>d.keys=['placeholder'],d=>d.keys=[{}],
    d=>d.keys=[{kid:'sample',kty:'EC',crv:'P-256',x:'test',y:'test',d:'private-placeholder'}],
  ]){
    const doc=structuredClone(template);
    broken(doc);
    const result=validate(doc);
    assert.equal(result.valid,false,String(broken));
    assert.equal(result.key_count,0);
    assert.doesNotMatch(JSON.stringify(result),/private-placeholder/);
  }
});

test('a present but malformed profile earns no valid-manifest bonus on a company report',async t=>{
  const {engineCompanyComplianceDd}=await import('./src/engines_agent_desk.js');
  fixture(t,(host,path)=>{
    if (!host.endsWith('.example')) return Response.json({Status:0,Answer:[]});
    if (path==='/.well-known/ucp' && host==='badprofile.example') {
      const doc=generateUcpManifest('https://badprofile.example');
      delete doc.ucp.payment_handlers;
      return Response.json(doc);
    }
    return liveFixture(path);
  });
  const bad=await engineCompanyComplianceDd({url:'https://badprofile.example'});
  const good=await engineCompanyComplianceDd({url:'https://goodprofile.example'});
  assert.equal(bad.partial,false);
  assert.equal(bad.ucp_agentic_readiness.has_ucp_manifest,true);
  assert.equal(bad.ucp_agentic_readiness.ucp_valid,false);
  assert.ok(bad.findings.includes('UCP_MANIFEST_NEEDS_REVIEW'));
  assert.ok(!bad.findings.includes('GOOGLE_UCP_MANIFEST_LIVE'));
  assert.ok(good.findings.includes('GOOGLE_UCP_MANIFEST_LIVE'));
  assert.equal(good.compliance_score-bad.compliance_score,6);
});

test('explicit UCP source failures with a valid-looking body stay unknown and cannot earn company credit',async t=>{
  let fault;
  fixture(t,(host,path)=>{
    if (!host.endsWith('.example')) return Response.json({Status:0,Answer:[]});
    if (path!=='/.well-known/ucp') return liveFixture(path);
    const doc=generateUcpManifest('https://down.example');
    Object.assign(doc.ucp,fault);
    return Response.json(doc);
  });
  const {engineCompanyComplianceDd}=await import('./src/engines_agent_desk.js');
  const {isCacheablePayload}=await import('./src/edge_cache.js');
  for(const v of [{status:'error'},{status:'failed'},{incomplete:true},{truncated:true},{ok:false},{success:false}]){
    fault=v;
    const r=await engineCompanyComplianceDd({url:'https://down.example'});
    assert.equal(r.partial,true);
    assert.equal(r.ucp_agentic_readiness.agentic_commerce_score,null);
    assert.ok(!r.findings.includes('GOOGLE_UCP_MANIFEST_LIVE'));
    assert.equal(isCacheablePayload(r),false);
  }
});

test('UCP configuration, versions and key declarations are validated without assuming ownership',()=>{
  const doc=()=>generateUcpManifest('https://store.example');
  for(const mutate of [
    u=>u.status='failed',u=>u.map_order={foo:'not-a-list'},u=>u.supported_versions={foo:2},
    u=>u.services['dev.ucp.shopping'][0].config=null,u=>u.services['dev.ucp.shopping'][0].id=[],
    u=>u.capabilities['dev.ucp.shopping.fulfillment'][0].extends=[],
    u=>u.capabilities['dev.ucp.shopping.fulfillment'][0].extends='invalid',
    u=>u.payment_handlers={'com.example.handler':[{id:'h',version:u.version,available_instruments:[]}]},
  ]){
    const value=doc();
    mutate(value.ucp);
    assert.equal(validate(value).valid,false,String(mutate));
  }
  const key={kid:'demo',kty:'EC',crv:'P-256',x:'A'.repeat(43),y:'B'.repeat(42)+'E'};
  const check=entry=>validate({...doc(),keys:[entry]});
  assert.equal(check(key).key_count,1);
  for (const k of [{x:'a'},{y:'b'},{alg:'ES384'},{use:false},{x:'B'.repeat(43)}]){
    assert.equal(check({...key,...k}).valid,false);
  }
  for(const k of [{...key,use:'enc'},{kid:'future',kty:'unknown'}]){
    assert.equal(check(k).key_count,0);
    assert.equal(check(k).valid,true);
  }
});

test('an example site audit is labeled on REST and MCP, and aliases never request it silently',async ()=>{
  const call=async (path,init)=>worker.fetch(new Request('https://offline.example'+path,init),{GATEWAY_AUTH_MODE:'open'},{});
  for (const qs of ['', '?utm_source=studio']) {
    const r=await (await call('/v1/ucp-audit'+qs)).json();
    assert.equal(r.example_url,'https://eurocompliancestudio.com');
    assert.equal(r.data[0].agentic_commerce_score,95);
  }
  const explicit=await (await call('/v1/ucp-audit?url=https://eurocompliancestudio.com')).json();
  assert.equal(explicit.example_url,undefined);
  assert.equal((await call('/v1/ucp-audit?domain=store.example')).status,400);
  const rpc=await (await call('/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:9,method:'tools/call',
    params:{name:'ucp_commerce_audit',arguments:{}}})})).json();
  assert.equal(JSON.parse(rpc.result.content[0].text).example_url,'https://eurocompliancestudio.com');
});

test('catalog discovery declares public product access and three distinct self capability schemas',async ()=>{
  const call=(path,init)=>worker.fetch(new Request('https://eurocompliancestudio.com'+path,init),{GATEWAY_AUTH_MODE:'open'},{});
  const doc=await (await call('/.well-known/ucp')).json();
  const pack=await (await call('/v1/woo-ucp-pack?url=shop.example')).json();
  const row=pack.data[0];
  assert.equal(row.profile_scope,'woocommerce_catalog');
  assert.equal(validate(row.ucp_manifest).valid,true);
  assert.deepEqual(row.ucp_manifest.ucp.payment_handlers,{});
  assert.doesNotMatch(JSON.stringify(row.ucp_manifest),/checkout|fulfillment|dev\.ucp\.shopping/);
  assert.match(row.installation_note,/catalog discovery only/);
  assert.equal(row.ucp_manifest.ucp.services['com.eurocompliancestudio.woocommerce'][0].endpoint,
    'https://shop.example/wp-json/wc/store/v1');
  const schemas=new Set();
  for(const profile of [doc,row.ucp_manifest]){
    for(const [name,[binding]] of Object.entries(profile.ucp.capabilities)) {
      const url=new URL(binding.schema);
      assert.equal(url.origin,'https://eurocompliancestudio.com');
      const response=await call(url.pathname);
      assert.equal(response.status,200);
      assert.match(response.headers.get('content-type'),/application\/schema\+json/);
      const schema=await response.json();
      assert.equal(schema.$id,binding.schema);
      assert.equal(schema.type,name.endsWith('.catalog')?'array':'object');
      assert.ok(schema.$schema.endsWith('/2020-12/schema'));
      schemas.add(schema.$id);
    }
  }
  assert.equal(schemas.size,4);
  const custom=await (await call('/v1/woo-ucp-pack?url=shop.example&platform=custom')).json();
  assert.equal(custom.data[0].profile_scope,'merchant_example');
  assert.doesNotMatch(custom.data[0].agents_md,/wp-json/);
  for(const suffix of ['url=','url=https://host.example/orders','url=shop.example&url=shop.example',
    'url=https://shop.example?query','url=http://store.example','url=localhost','platform=wrong']){
    const r=await call('/v1/woo-ucp-pack?'+suffix);
    assert.equal(r.status,400,suffix);
    assert.match(r.headers.get('cache-control'),/no-store/);
  }
  const php=await (await call('/downloads/ultrathink-google-ucp-geo.php')).text();
  assert.match(php,/get_catalog_visibility/);
  assert.match(php,/get_post_field\('post_password'/);
  assert.match(php,/Cache-Control: no-store/);
  assert.match(php,/http_response_code\(503\)/);
  assert.doesNotMatch(php,/dev\.ucp\.shopping\.checkout|->get_sku\(/);
});

test('EU primary page denial is a structured no-store failure over both transports',async t=>{
  t.mock.method(globalThis,'fetch',async ()=>new Response('unavailable',{status:403}));
  const url='https://blocked-shop.example';
  const call=(path,init)=>worker.fetch(new Request('https://offline.example'+path,init),{GATEWAY_AUTH_MODE:'open'},{});
  const rest=await call('/v1/eu-site-compliance?url='+encodeURIComponent(url));
  const mcp=await call('/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',
    params:{name:'eu_site_compliance',arguments:{url}}})});
  assert.equal(rest.status,503);
  assert.equal(mcp.status,200);
  for(const r of [rest,mcp]) assert.match(r.headers.get('cache-control'),/no-store/);
  const result=(await mcp.json()).result;
  assert.equal(result.isError,true);
  for (const doc of [await rest.json(),result.structuredContent]){
    assert.equal(doc.code,'SOURCE_UNAVAILABLE');
    assert.equal(doc.upstream_status,403);
    assert.ok(!doc.data?.length);
  }
});
