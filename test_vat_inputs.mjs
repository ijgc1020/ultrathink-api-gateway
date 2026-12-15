// Fully synthetic VIES and account fixtures. No network, credentials or payments.
import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './src/index.js';

const base = 'https://offline.invalid';
const registry = '/v1/eu-kyb-registry';
const dossier = '/v1/x402/company-compliance-dd';
const sample = '/v1/demo/company-compliance-dd';
const paths = [registry,'eu_latam_kyb_registry',dossier,'company_compliance_dd'];
const synthetic = 'offline-test-entitlement';
const testId = {vat_number:'DE123456788'};
const expected = {countryCode:'DE',vatNumber:'123456788'};
const accepted = input => ({...input,valid:true,userError:'VALID',errorWrappers:[]});
const companyTool = path => path === dossier || path === 'company_compliance_dd';

function mockVies(t,reply=accepted) {
  const requests = [];
  t.mock.method(globalThis,'fetch',async (url,init) => {
    const input = JSON.parse(init.body);
    requests.push(input);
    assert.equal(String(url),'https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number');
    assert.equal(init.method,'POST');
    assert.ok(!init.cf?.cacheTtl);
    return Response.json(reply(input));
  });
  return requests;
}

async function invoke(path,args,pro=companyTool(path)) {
  const rpc = !path.startsWith('/');
  const headers = pro ? {'x-api-key':synthetic} : {};
  const req = rpc ? new Request(base+'/mcp',{
    method:'POST',headers:{...headers,'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:path,arguments:args}}),
  }) : new Request(base+path+'?'+new URLSearchParams(args),{headers});
  const env = {GATEWAY_AUTH_MODE:'open',GATEWAY_API_KEYS:synthetic,CACHE_TTL_SEC:'180'};
  const pending = [];
  const res = await worker.fetch(req,env,{waitUntil:promise=>pending.push(promise)});
  await Promise.all(pending);
  assert.match(res.headers.get('cache-control') || '',/no-store/,path);
  const json = await res.json();
  let body = json;
  if (rpc) {
    const text = json.result?.content?.[0]?.text;
    assert.ok(text,path);
    try { body = JSON.parse(text); } catch { body = {error:text}; }
  }
  return {res,json,body,rpc,failed:rpc ? json.result.isError===true : !res.ok};
}

test('VAT aliases, optional issuer for prefixed IDs and legacy country selection work on every path',async t=>{
  const calls = mockVies(t);
  for (const [args,canonical] of [
    [testId,expected],
    [{vat:'de 123.456.788'},expected],
    [{vatCountry:'DE',vatNumber:'123456788'},expected],
    [{vat_country:'de',vat_number:'DE123456788'},expected],
    [{country:'DE',vat_number:'123456788'},expected],
    [{vat_country:'GR',vat_number:'GR123456789'},{countryCode:'EL',vatNumber:'123456789'}],
    // A French VAT key can look like another issuer. Strip the prefix only once.
    [{vat_country:'FR',vat_number:'FRDE123456789'},{countryCode:'FR',vatNumber:'DE123456789'}],
  ]) for (const path of paths) {
    const {body,failed} = await invoke(path,args);
    assert.equal(failed,false,path);
    assert.deepEqual(calls.pop(),canonical,path);
    const row = body.data?.[0] ?? body;
    if(companyTool(path)) {
      assert.equal(row.identity_verified,false);
      assert.equal(row.verdict,'REVIEW');
      assert.deepEqual(row.sources_checked,['eu_vies_vat']);
    }
    const record = companyTool(path) ? row.kyb_matches[0] : row;
    assert.equal(record.registry,'EU_VIES_VAT');
    assert.equal(record.valid,true);
  }
  assert.deepEqual(calls,[]);
});

test('missing, contradictory and invalid issuers fail before any lookup or unsigned offer',async t=>{
  const calls = mockVies(t);
  for(const args of [
    {vat_number:'123456788'}, {vat_number:'US123456788'}, {vat_country:'US',vat_number:'123456788'},
    {vat_country:'DE',vat_number:'FRDE123456789'}, {vat_number:'DE12'}, {vat_country:'DE'},
    {vat_number:'DE000000000'}, {vat_number:' '}, {...testId,vat:'DE123456788'},
    {...testId,vatNumber:'DE123456788'}, {vatNumber:'DE123456788',vatCountry:'DE',vat_country:'DE'},
  ]) {
    for(const path of paths) {
      const {res,json,failed,rpc} = await invoke(path,args);
      assert.equal(failed,true,path);
      if(!rpc) assert.equal(res.status,400,path);
      assert.doesNotMatch(JSON.stringify(json),/12345678/);
    }
    const quote = await invoke(dossier,args,false);
    assert.equal(quote.res.status,400);
    assert.equal(quote.res.headers.has('payment-required'),false);
  }
  assert.deepEqual(calls,[]);
});

test('a failed or contradictory VIES response cannot be mistaken for a VAT result',async t=>{
  let fragment;
  const calls = mockVies(t,input=>({...accepted(input),...fragment}));
  for (fragment of [
    {countryCode:'FR'}, {countryCode:false}, {countryCode:''}, {vatNumber:'987654321'},
    {errorWrappers:false}, {errorWrappers:{}}, {errorWrappers:[{error:'MS_UNAVAILABLE'}]},
    {userError:'MS_UNAVAILABLE'}, {status:'error'}, {errors:['invalid response']},
    {isValid:false}, {partial:true}, {incomplete:true}, {truncated:true},
  ]) for(const path of paths) {
    const {res,json,failed,rpc,body} = await invoke(path,testId);
    assert.equal(failed,true,path+' '+JSON.stringify(fragment));
    if(!rpc) assert.equal(res.status,503,path);
    assert.equal(body.data,undefined);
    assert.equal(body.verdict,undefined);
    assert.doesNotMatch(JSON.stringify(json),/123456788|VIES_VAT_VALID/);
    assert.deepEqual(calls.pop(),expected);
  }
});

test('a genuine negative is visible on the direct registry, never a verified identity',async t=>{
  mockVies(t,input=>({...input,valid:false,userError:'INVALID'}));
  for(const path of paths) {
    const {res,body,failed} = await invoke(path,testId);
    if(companyTool(path)) {
      assert.equal(failed,true);
      assert.equal(body.verdict,undefined);
      if(path===dossier) {
        assert.equal(res.status,400);
        assert.equal(body.settled,false);
      }
    } else {
      assert.equal(failed,false);
      assert.equal(body.data[0].valid,false);
    }
  }
});

test('public VAT handoffs disclose the required fields without exposing the number',async t=>{
  const calls = mockVies(t);
  for(const path of [sample,dossier,'company_compliance_dd']) {
    const {res,json,body,rpc} = await invoke(path,testId,false);
    if(!rpc) assert.equal(res.status,402);
    if(path===dossier) assert.equal(body.x402Version,2);
    else {
      assert.equal(body.payment_required,true);
      assert.ok(body.request_fields.includes('vat_number'));
      assert.equal(body.request_url,undefined);
    }
    assert.doesNotMatch(JSON.stringify(json),/123456788/);
  }
  assert.deepEqual(calls,[]);
});

test('parallel and repeated VAT checks never share results or read or write edge caches',async t=>{
  const calls = mockVies(t);
  const previous = Object.getOwnPropertyDescriptor(globalThis,'caches');
  const access = [];
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:{
    match:async()=>{access.push('read');}, put:async()=>{access.push('write');},
  }}});
  t.after(()=>{
    if(previous) Object.defineProperty(globalThis,'caches',previous);
    else delete globalThis.caches;
  });
  for (const path of paths) {
    const hits = await Promise.all([invoke(path,testId),invoke(path,testId)]);
    hits.push(await invoke(path,testId));
    for (const {failed,res} of hits) {
      assert.equal(failed,false);
      assert.match(res.headers.get('cache-control'),/private/);
    }
  }
  assert.equal(calls.length,paths.length*3);
  assert.deepEqual(access,[]);
});
