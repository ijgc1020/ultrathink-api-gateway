import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { generateUcpManifest } from './src/engines_ucp.js';

const site='https://eurocompliancestudio.com';
const get=(path,accept='text/html')=>worker.fetch(new Request(site+path,{headers:{accept}}),{},{});
async function mcp(name,args) {
  const r=await worker.fetch(new Request(site+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:5,method:'tools/call',params:{name,arguments:args}})}),{},{});
  assert.match(r.headers.get('cache-control'),/no-store/);
  const {result}=await r.json();
  assert.ok(!result.isError);
  return JSON.parse(result.content[0].text);
}
const failure=()=>new Response('unavailable',{status:503});
function fixture(t,intercept) {
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    const {hostname:h,pathname:p,origin}=new URL(url);
    if(h==='cloudflare-dns.com' || h==='dns.google')return Response.json({Status:0,Answer:[]});
    if(h==='recherche-entreprises.api.gouv.fr')return Response.json({results:[],total_results:0});
    const special=intercept(h,p,opts.headers.accept);
    if (special) return special;
    if(p==='/')return new Response('<html lang="en"><main><h1>Store</h1></main></html>',{headers:{'content-type':'text/html'}});
    if(p==='/.well-known/ucp')return Response.json(generateUcpManifest(origin));
    if(p==='/llms.txt')return new Response('# Store\n\n> Information for assistants');
    return new Response('',{status:404});
  });
}

test('REST and MCP preserve unavailable signals through both sides of a comparison',async t=>{
  fixture(t,h=>h==='unverified.example' && failure());
  const a='unverified.example',b='observed.example';
  const rest=await get('/v1/ucp-compare?a='+a+'&b='+b);
  assert.match(rest.headers.get('cache-control'),/no-store/);
  for(const payload of [await rest.json(),await mcp('ucp_compare',{a,b})]) {
    const item=payload.data[0];
    assert.equal(payload.partial,true);
    assert.equal(item.winner,null);
    assert.equal(item.score_margin,null);
    assert.equal(item.domain_a.agentic_commerce_score,null);
    assert.equal(item.domain_a.blocked_ai_bots,null);
    assert.ok(Number.isInteger(item.domain_b.agentic_commerce_score));
  }
  for(const type of ['text/html','text/markdown']) {
    const r=await get('/compare?a='+a+'&b='+b,type);
    assert.match(r.headers.get('cache-control'),/no-store/);
    const doc=await r.text();
    assert.match(doc,/Unverified/);
    assert.doesNotMatch(doc,/leads by|tied at|(?:null|\d+)\/100|badge\/ucp\?/);
  }
});

test('EU-only outage with complete UCP has no misleading score, badge or cached failure',async t=>{
  let down=true;
  fixture(t,(h,p,accept)=>down && p==='/' && accept!=='text/markdown' && failure());
  const path='/audit/partial-eu.example';
  for(const type of ['text/html','text/markdown']) {
    const r=await get(path,type);
    assert.match(r.headers.get('cache-control'),/no-store/);
    const doc=await r.text();
    assert.match(doc,/EU site checks/);
    assert.match(doc,/Unverified/);
    assert.doesNotMatch(doc,/badge\/ucp\?|(?:null|\d+)\/100|Share Scorecard/);
  }
  down=false;
  const recovered=await (await get(path)).text();
  assert.match(recovered,/badge\/ucp\?/);
  assert.doesNotMatch(recovered,/Incomplete check/);
});

test('EU auxiliary outages never become missing pages or open crawler permission',async t=>{
  fixture(t,(h,p)=>h==='signals.example' && p!=='/' &&
    (p==='/robots.txt'?new Response('User-agent: *',{status:206}):p==='/llms.txt'?new Response('<html>Not a signal</html>'):failure()));
  const r=await get('/v1/eu-site-compliance?url=https://signals.example');
  assert.match(r.headers.get('cache-control'),/no-store/);
  const [row]=(await r.json()).data;
  assert.ok(row.partial);
  assert.equal(row.bfsg_accessibility.has_accessibility_statement,null);
  assert.equal(row.dsgvo_privacy.has_impressum,null);
  assert.equal(row.dsgvo_privacy.has_privacy_policy,null);
  assert.equal(row.ai_search_geo.has_llms_txt,null);
  assert.equal(row.ai_search_geo.blocked_ai_bots,null);
  const [known]=(await (await get('/v1/eu-site-compliance?url=https://absent.example')).json()).data;
  assert.equal(known.partial,false);
  assert.equal(known.bfsg_accessibility.has_accessibility_statement,false);
  assert.equal(known.dsgvo_privacy.has_impressum,false);
  assert.deepEqual(known.ai_search_geo.blocked_ai_bots,[]);
});

test('the company sample never calls an incomplete website clear',async t=>{
  fixture(t,(h,p)=>p==='/llms.txt' && failure());
  const args={q:'mistral',country:'FR',url:'https://mistral.ai'};
  const response=await get('/v1/demo/company-compliance-dd?'+new URLSearchParams(args));
  assert.match(response.headers.get('cache-control'),/no-store/);
  const tool=await mcp('company_compliance_dd',args);
  assert.equal(tool.partial,true);
  for(const result of [await response.json(),tool.data[0]]) {
    assert.equal(result.partial,true);
    assert.notEqual(result.verdict,'CLEAR');
    assert.equal(result.ucp_agentic_readiness.agentic_commerce_score,null);
    assert.equal(result.site_compliance.ai_search_geo.has_llms_txt,null);
    assert.ok(result.findings.includes('SITE_AUDIT_INCOMPLETE'));
  }
});

test('badges require one explicit score, including zero, and identify self-reported data',async()=>{
  for(const path of ['/badge/ucp','/badge/geo','/badge/compliance']) {
    for(const input of ['', '?score=', '?score=none','?score=100&score=5','?score=-5','?score=101','?score=7.2']) {
      const r=await get(path+input);
      assert.equal(r.status,400);
      assert.match(r.headers.get('cache-control'),/no-store/);
      assert.doesNotMatch(await r.text(),/\/100/);
    }
    for(const score of [0,95,100]){
      const r=await get(path+'?score='+score);
      assert.equal(r.status,200);
      assert.ok((await r.text()).includes(score+'/100 · Self-reported'));
    }
  }
  for(const query of ['sa=','sb=999','sa=12&sa=13','sa=null']) assert.equal((await get('/og/vs.svg?'+query)).status,400);
});

test('observed but invalid UCP is distinct from missing in text reports',async t=>{
  fixture(t,(h,p)=>h==='review.example' && p==='/.well-known/ucp' && Response.json({ucp:{version:'bad'}}));
  for(const path of ['/audit/review.example','/compare?a=review.example&b=reference.example']){
    const md=await (await get(path,'text/markdown')).text();
    assert.match(md,/INVALID/);
    assert.doesNotMatch(md,/MISSING/);
  }
});
