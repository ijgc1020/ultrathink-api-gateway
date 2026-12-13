import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {auditUcpAndAgenticCommerce as audit, generateUcpManifest} from './src/engines_ucp.js';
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
  assert.equal(curated.status,503);
  assert.equal(curated.headers.get('retry-after'),'60');
  assert.match(curated.headers.get('cache-control'),/no-store/);
  assert.match(await curated.text(),/\/compare\/allbirds-vs-amazon/);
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
