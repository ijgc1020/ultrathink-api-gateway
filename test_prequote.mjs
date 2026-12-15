import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import {fromBase64Utf8} from './src/x402.js';
import {wordpressArchive} from './src/wordpress_archive.js';

const call=(path,init={})=>worker.fetch(new Request('https://api.eurocompliancestudio.com'+path,init),
  {GATEWAY_AUTH_MODE:'open',GATEWAY_API_KEYS:'test-offline-plan'},{});
const tools={
  'token-verdict':'token_safety_verdict','web-extract':'safe_web_extract',
  'company-compliance-dd':'company_compliance_dd','equity-dd':'equity_dd_verdict',
};
const evm='0x0011223344556677889900112233445566778899';
const mint='So11111111111111111111111111111111111111112';
const failed=[
  ['token-verdict',{address:'invalid'}],['token-verdict',{address:evm,chain:'solana'}],
  ['token-verdict',{mint,chain:'eth'}],['company-compliance-dd',{url:'not a url'}],
  ['web-extract',{url:'not a url'}],['equity-dd',{ticker:'0000000000'}],['equity-dd',{ticker:'0000-USD'}],
  ['company-compliance-dd',{q:'mistral',url:'not a url'}],
  ...['BR','PL','CZ'].flatMap(country=>['abc','0000000000','00000000000000','00000000']
    .map(q=>['company-compliance-dd',{q,country}])),
];
for (const [route,params] of failed) test(route+' rejects before quoting '+JSON.stringify(params),async t=>{
  const reads=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected read');});
  const query=new URLSearchParams(params);
  for(const [prefix,headers] of [['demo',{}],['x402',{}],['x402',{'payment-signature':'unsigned-fixture'}],
    ['x402',{'x-api-key':'test-offline-plan'}]]){
    const r=await call('/v1/'+prefix+'/'+route+'?'+query,{headers});
    assert.equal(r.status,400);
    assert.equal(r.headers.get('payment-required'),null);
    assert.match(r.headers.get('cache-control'),/no-store/);
    const o=await r.json();
    assert.ok(o.error&&o.charged===false&&o.settled===false&&!o.payment_required);
  }
  const rpc=await (await call('/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',
    params:{name:tools[route],arguments:params}})})).json();
  assert.equal(rpc.result.isError,true);
  const body=JSON.parse(rpc.result.content[0].text);
  assert.ok(body.error&&body.charged===false&&body.settled===false&&!body.payment_required);
  assert.equal(reads.mock.callCount(),0);
});
test('valid selections still return a challenge, for both networks and with no upstream read',async t=>{
  const reads=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected read');});
  for(const path of ['token-verdict?address='+evm+'&chain=eth','token-verdict?mint='+mint,
    'company-compliance-dd?country=PL&q=123-456-78-90','company-compliance-dd?country=CZ&q=12345678',
    'company-compliance-dd?country=BR&q=12.345.678%2F0001-90','company-compliance-dd?url=shop.example&country=BR',
    'web-extract?url=example.com','equity-dd?ticker=AMD&limit=8','insider-trades?ticker=AMD&limit=10',
    ...Object.keys(tools),'insider-trades','prediction-edge']){
    const r=await call('/v1/x402/'+path);
    assert.equal(r.status,402,path);
    const quote=JSON.parse(fromBase64Utf8(r.headers.get('payment-required')));
    assert.equal(quote.accepts.length,2);
    if(/^(equity-dd|insider-trades)/.test(path)){
      assert.ok(quote.extensions.bazaar.schema.properties.input.required.includes('queryParams'));
      assert.ok(quote.accepts.every(x=>x.amount==='20000'));
    }
  }
  assert.equal(reads.mock.callCount(),0);
});
test('duplicate paid selectors are rejected before a demo or payment request',async t=>{
  const reads=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected read');});
  const raw='{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"equity_dd_verdict","arguments":{"ticker":"NVDA","t\\u0069cker":"AMD"}}}';
  const doc=await (await call('/mcp',{method:'POST',body:raw})).json();
  assert.equal(doc.error.code,-32602);
  assert.equal(reads.mock.callCount(),0);
});
test('the plugin ZIP carries identical PHP and a distinct filtered catalog profile',async()=>{
  const base='/downloads/ultrathink-google-ucp-geo.';
  const php=await (await call(base+'php')).text();
  const zip=await call(base+'zip');
  assert.equal(zip.headers.get('content-type'),'application/zip');
  assert.ok(zip.headers.get('strict-transport-security')&&zip.headers.get('access-control-allow-origin')&&zip.headers.get('etag'));
  const zip304=await call(base+'zip',{headers:{'if-none-match':zip.headers.get('etag')}});
  assert.equal(zip304.status,304);
  assert.deepEqual(new Uint8Array(await zip.arrayBuffer()),wordpressArchive(php));
  assert.equal((await (await call(base+'zip',{method:'HEAD'})).arrayBuffer()).byteLength,0);
  const row=(await (await call('/v1/woo-ucp-pack?url=store.example')).json()).data[0];
  const service='com.eurocompliancestudio.woocommerce';
  const {ucp}=row.plugin_manifest;
  assert.ok(php.includes(JSON.stringify(row.plugin_manifest)));
  assert.ok(php.includes('woocommerce_coming_soon')&&php.includes('->is_visible()')&&php.includes("header('X-Content-Type-Options: nosniff');"));
  assert.equal(ucp.services[service][0].endpoint,'https://store.example/ultrathink/v1');
  assert.equal(row.ucp_manifest.ucp.services[service][0].endpoint,'https://store.example/wp-json/wc/store/v1');
  const schema=await (await call(new URL(ucp.capabilities[service+'.catalog'][0].schema).pathname)).json();
  assert.equal(schema.maxItems,50);
  assert.deepEqual(schema.items.required,['id','name','permalink']);
  assert.equal(schema.items.additionalProperties,false);
});
test('all WooCommerce form choices work with native GET submission and scripting off',async()=>{
  const page=await (await call('/woocommerce-ucp-generator')).text();
  const form=page.split('<form id="wooForm"')[1].split('</form>')[0];
  const choices=[...form.matchAll(/<option value="([^"]+)">/g)].map(m=>m[1]);
  assert.ok(choices.includes('manual'));
  for(const platform of choices){
    const r=await call('/v1/woo-ucp-pack?url=https://store.example&platform='+platform);
    assert.equal(r.status,200,platform);
    assert.equal((await r.json()).data[0].platform,platform==='manual'?'woocommerce':platform);
  }
  const mcpManual=await (await call('/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:9,method:'tools/call',
    params:{name:'generate_woocommerce_ucp_pack',arguments:{url:'https://store.example',platform:'manual'}}})})).json();
  assert.ok(!mcpManual.result.isError);
  const mcpBody=JSON.parse(mcpManual.result.content[0].text);
  assert.equal((mcpBody.data?.[0] ?? mcpBody[0] ?? mcpBody).platform,'woocommerce');
});
test('repeated quotes isolate recipients, fee payer, origin and rejections across all aliases',async()=>{
  const quote='/v1/x402/equity-dd?ticker=AMD&limit=8';
  for(const marker of ['a','b','a']){
    const env={GATEWAY_AUTH_MODE:'open',X402_FACILITATOR_URL:'https://provider.example/internal-path',
      X402_SOLANA_FEE_PAYER:'fee-'+marker,X402_PAY_TO_BASE:'receiver-'+marker,X402_PAY_TO_SOLANA:'sol-'+marker};
    const origin='https://'+marker+'.example';
    const get=(path,headers)=>worker.fetch(new Request(origin+path,{headers}),env,{});
    for(const path of ['/v1/x402/catalog','/.well-known/x402','/.well-known/x402.json']){
      const catalog=await (await get(path)).json();
      assert.equal(catalog.networks[1].feePayer,'fee-'+marker);
      assert.equal(catalog.networks[1].payTo,'sol-'+marker);
      assert.ok(!JSON.stringify(catalog).includes('internal-path'));
    }
    for(const alt of ['x','y']){
      env.X402_SOLANA_FEE_PAYER='payer-'+alt;
      const cat=await (await get('/.well-known/x402')).json();
      assert.equal(cat.networks[1].feePayer,'payer-'+alt);
      const rejected=await get(quote,{'payment-signature':'not-signed'});
      assert.ok((await rejected.json()).invalidReason);
      for(const selector of [quote,quote.replace('AMD','INTC')]){
        const r=await get(selector);
        const body=await r.json();
        assert.deepEqual(JSON.parse(fromBase64Utf8(r.headers.get('payment-required'))),body);
        assert.equal(body.error,'Payment Required');
        assert.equal(body.invalidReason,undefined);
        assert.equal(body.resource.url,origin+'/v1/x402/equity-dd');
        assert.equal(body.accepts[0].payTo,'receiver-'+marker);
        assert.equal(body.accepts[1].extra.feePayer,'payer-'+alt);
        assert.equal(r.headers.get('cache-control'),'no-store');
        r.headers.delete('payment-required');
      }
    }
  }
});

test('canonical Bazaar selectors declare what each execution accepts',async()=>{
  const catalog=await (await call('/.well-known/x402')).json();
  for (const {path,challenge_preview:preview} of catalog.endpoints) {
    const input=preview.extensions.bazaar.schema.properties.input;
    const query=input.properties.queryParams;
    assert.equal(query.additionalProperties,false);
    assert.equal(input.required.includes('queryParams'),!path.endsWith('prediction-edge'));
    if(path.endsWith('token-verdict')) assert.deepEqual(query.required,['address']);
    if(path.endsWith('web-extract')) assert.deepEqual(query.required,['url']);
    if(path.endsWith('company-compliance-dd')) {
      assert.deepEqual(query.anyOf.map(v=>v.required[0]),['q','url','vat_number']);
      assert.deepEqual(query.dependentRequired.vat_country,['vat_number']);
    }
    if(path.endsWith('prediction-edge')) assert.deepEqual(query.not.required,['slug','market_id']);
  }
});
