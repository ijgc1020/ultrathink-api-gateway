/** Public documentation contracts. All requests stay inside the local Worker. */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import { X402_ENDPOINTS } from './src/x402.js';

const origin = 'https://api.eurocompliancestudio.com';
function offline(t) {
  const calls = [];
  t.mock.method(globalThis,'fetch',async url => {
    calls.push(new URL(url).hostname);
    throw new Error('Unexpected network request');
  });
  t.after(()=>assert.deepEqual(calls,[]));
  return (path,init) => worker.fetch(new Request(origin+path,init),{GATEWAY_AUTH_MODE:'open'},{});
}

async function callTool(get,name,args) {
  const res=await get('/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:3,method:'tools/call',params:{name,arguments:args}})});
  assert.equal(res.status,200);
  const {result}=await res.json();
  assert.equal(result.isError,true);
  return JSON.parse(result.content[0].text);
}

test('Discovery pages agree with the endpoint and tool lists and link to SEC evaluation', async t => {
  const get=offline(t);
  const api=await (await get('/openapi.json')).json();
  const manifest=await (await get('/.well-known/mcp.json')).json();
  const rpc=await (await get('/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})})).json();
  const count=rpc.result.tools.length;
  const tools=Object.fromEntries(rpc.result.tools.map(tool=>[tool.name,tool.inputSchema]));
  assert.ok(tools.safe_web_extract.required.includes('url'));
  assert.ok(tools.token_safety_verdict.required.includes('address'));
  const size=tools.safe_web_extract.properties.max_chars;
  const paidSize=api.paths['/v1/x402/web-extract'].get.parameters.find(p=>p.name==='max_chars').schema;
  for(const key of ['type','minimum','maximum','default']) assert.equal(size[key],paidSize[key]);
  const filingLimit=tools.equity_dd_verdict.properties.limit;
  assert.equal(filingLimit.minimum,1);
  assert.equal(filingLimit.maximum,8);
  assert.equal(manifest.tool_count,count);
  assert.equal(manifest.tools.length,count);
  assert.ok(manifest.description.includes(count+' MCP tools'));
  const trial = 'https://eurocompliancestudio.com/benchmarks';
  assert.equal(manifest.sec_trial_url,trial);
  assert.equal((await (await get('/health')).json()).benchmarks_url,trial);
  const card = await (await get('/.well-known/agent-card.json')).json();
  assert.equal(card.interfaces.benchmarks,trial);
  assert.equal(manifest.endpoint,origin+'/mcp');
  for (const name of ['equity-dd','insider-trades']) {
    assert.equal(api.paths['/v1/x402/'+name].get.externalDocs.url,trial);
  }
  assert.ok(manifest.usage.includes('tools/list'));
  assert.equal(manifest.x402_catalog_url,origin+'/.well-known/x402');
  for (const path of ['/llms.txt','/llms-full.txt','/agents.md','/AGENTS.md']) {
    const text=await (await get(path)).text();
    for (const token of [Object.keys(api.paths).length+' REST endpoints',count+' MCP tools','/benchmarks',
      '/v1/demo/equity-dd?ticker=NVDA','equity_dd_verdict','/v1/x402/insider-trades','/v1/x402/equity-dd',
      'payment_required','request_url','result.isError','PAYMENT-REQUIRED']) {
      assert.ok(text.includes(token),path+' missing '+token);
    }
    assert.doesNotMatch(text,/Head-to-Head Agent API Benchmarks|45 Edge API|40 Remote MCP/i);
  }
  const directory=await (await get('/mcp-tools-directory')).text();
  assert.match(directory,/href="\/benchmarks"[^>]*>Free SEC trial and unsigned quotes/);
});

test('Free REST and MCP SEC limits hand off the same filters to an unsigned quote', async t => {
  const get=offline(t);
  const args={ticker:'amzn',limit:8,transaction_type:'S',form_type:'4/A'};
  const demo=await get('/v1/demo/equity-dd?'+new URLSearchParams(args));
  assert.equal(demo.status,402);
  assert.equal(demo.headers.get('payment-required'),null);
  const api=await (await get('/openapi.json')).json();
  const rest=await demo.json();
  const mcp=await callTool(get,'equity_dd_verdict',args);
  for(const field of api.components.schemas.DemoLimit.required) assert.ok(Object.hasOwn(rest,field),field);
  for(const handoff of [rest,mcp]) {
    assert.equal(handoff.payment_required,true);
    assert.equal(handoff.x402_endpoint,origin+'/v1/x402/equity-dd');
    assert.deepEqual(handoff.request_fields.toSorted(),Object.keys(args).toSorted());
    const url=new URL(handoff.request_url);
    assert.equal(url.origin+url.pathname,handoff.x402_endpoint);
    assert.deepEqual(Object.fromEntries(url.searchParams),{ticker:'AMZN',limit:'8',transaction_type:'s',form_type:'4/A'});
  }
  assert.equal(rest.request_url,mcp.request_url);
  const quote=await get(rest.request_url.slice(origin.length));
  assert.equal(quote.status,402);
  assert.ok(quote.headers.has('payment-required'));
  const body=await quote.json();
  assert.equal(body.resource.url,rest.x402_endpoint);
  for(const option of body.accepts) assert.equal(Number(option.amount),rest.price_usdc*1e6);
});

test('Discovery distinguishes REST-only defaults and omits private query values in upgrade links', async t => {
  const get=offline(t);
  const {paths}=await (await get('/openapi.json')).json();
  for(const [path,key] of [['web-extract','url'],['token-verdict','address']]) {
    const demo=paths['/v1/demo/'+path].get.parameters.find(p=>p.name===key);
    assert.ok(demo.schema.default);
    assert.ok(!demo.required);
    const paid=paths['/v1/x402/'+path].get.parameters.find(p=>p.name===key);
    assert.equal(paid.required,true);
  }
  for(const [prefix,max,def] of [['demo',12000,6000],['x402',50000,12000]]) {
    const path='/v1/'+prefix+'/web-extract';
    const {schema}=paths[path].get.parameters.find(p=>p.name==='max_chars');
    assert.equal(schema.minimum,500);
    assert.equal(schema.maximum,max);
    assert.equal(schema.default,def);
    for (const value of [499,max+1]) assert.equal((await get(path+'?url=https://example.com&max_chars='+value)).status,400);
  }
  for(const [name,args] of [['safe_web_extract',{}],['safe_web_extract',{url:'https://example.com',max_chars:50001}],['token_safety_verdict',{}]]) {
    const failure=await callTool(get,name,args);
    assert.ok(failure.error);
    assert.equal(failure.charged,false);
    assert.equal(failure.settled,false);
  }
  for (const [path,name,args] of [
    ['web-extract','safe_web_extract',{url:'https://external.invalid/test',max_chars:12000}],
    ['company-compliance-dd','company_compliance_dd',{q:'SyntheticCorp'}],
    ['company-compliance-dd','company_compliance_dd',{vat_country:'DE',vat_number:'123456789'}],
  ]) {
    const res=await get('/v1/demo/'+path+'?'+new URLSearchParams(args));
    assert.equal(res.status,402);
    for (const handoff of [await res.json(),await callTool(get,name,args)]) {
      assert.equal(handoff.request_url,undefined);
      assert.equal(handoff.x402_endpoint,origin+'/v1/x402/'+path);
      for (const key of Object.keys(args)) assert.ok(handoff.request_fields.includes(key),key);
      assert.doesNotMatch(JSON.stringify(handoff),/external\.invalid|SyntheticCorp|123456789/);
    }
  }
});

test('Each paid operation documents its quote, signature, success receipt and recovery states', async t => {
  const get=offline(t);
  const api=await (await get('/openapi.json')).json();
  const {securitySchemes,schemas}=api.components;
  assert.equal(securitySchemes.PaymentSignature.name,'PAYMENT-SIGNATURE');
  assert.equal(securitySchemes.PaymentSignature.in,'header');
  assert.equal(schemas.SettlementUnknown.properties.charged.type,'null');
  assert.equal(schemas.SettlementUnknown.properties.settled.type,'null');
  for (const route of X402_ENDPOINTS) {
    const op=api.paths[route.path].get;
    assert.ok(op.summary.includes(route.priceUsd.toFixed(3)+' USDC'));
    assert.ok(op.security.some(x=>x.ApiKeyAuth) && op.security.some(x=>x.PaymentSignature));
    assert.ok(op.description.includes('unsigned GET'));
    assert.deepEqual(op.parameters.map(p=>p.name),Object.keys(route.inputSchema));
    for (const status of [200,400,402,502,503]) {
      const schema=op.responses[status].content['application/json'].schema.$ref;
      assert.ok(schemas[schema.split('/').at(-1)],route.path+' '+status);
    }
    assert.ok(op.responses[200].headers['PAYMENT-RESPONSE']);
    assert.ok(op.responses[402].headers['PAYMENT-REQUIRED']);
    const quote=await get(route.path+'?'+new URLSearchParams(route.inputExample));
    assert.equal(quote.status,402,route.path);
    const body=await quote.json();
    assert.deepEqual(JSON.parse(Buffer.from(quote.headers.get('payment-required'),'base64')),body);
    assert.equal(body.x402Version,schemas.Challenge.properties.x402Version.const);
    assert.equal(body.accepts.length,2);
    for(const option of body.accepts) {
      for(const key of schemas.Challenge.properties.accepts.items.required) assert.ok(Object.hasOwn(option,key),key);
      assert.equal(option.amount,route.amountAtomic);
    }
  }
});

test('SEC demo and paid routes describe their distinct limits, filters and result fields', async t => {
  const get=offline(t);
  const {paths,components}=await (await get('/openapi.json')).json();
  const sec=components.schemas.SecResult;
  for (const key of sec.required) assert.ok(sec.properties[key],key);
  assert.deepEqual(sec.properties.insider_trades.items.properties.transaction_value_usd.type,['number','null']);
  for (const [path,max] of [['/v1/demo/equity-dd',8],['/v1/x402/equity-dd',8],['/v1/x402/insider-trades',10]]) {
    const op=paths[path].get;
    const p=Object.fromEntries(op.parameters.map(q=>[q.name,q]));
    assert.equal(p.limit.schema.maximum,max);
    assert.equal(p.limit.schema.minimum,1);
    assert.equal(p.limit.schema.default,5);
    assert.deepEqual(p.form_type.schema.enum,['4','4/A','5','5/A']);
    assert.match(p.transaction_type.description,/exact match/);
    assert.match(op.description,/Cluster totals use the full filing sample/);
    assert.equal(op.responses[200].content['application/json'].schema.$ref,'#/components/schemas/SecResult');
    if (path.startsWith('/v1/demo/')) {
      assert.equal(p.ticker.schema.default,'NVDA');
      assert.equal(op.responses[402].content['application/json'].schema.$ref,'#/components/schemas/DemoLimit');
      const outside=await get(path+'?ticker=PLTR');
      assert.equal(outside.status,402);
      assert.equal(outside.headers.get('payment-required'),null);
      assert.equal((await outside.json()).payment_required,true);
    } else {
      assert.equal(p.ticker.required,true);
      const invalid=await get(path+'?ticker=NVDA&limit='+(max+1));
      assert.equal(invalid.status,400);
      const error=await invalid.json();
      assert.equal(error.charged,false);
      assert.equal(error.settled,false);
    }
  }
});
