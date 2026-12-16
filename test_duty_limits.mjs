// Offline only. Exercise the bundled tariff, HTTP and MCP contracts and Studio output.
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import worker from './src/index.js';
import { calculateImportDuty, parseDutyRatePct } from './src/reddit_gap_tools.js';
import { GAP_TOOLS } from './src/tool_catalog.js';
import { escHtml } from './src/utils.js';
import index from './assets/_internal/hts.json' with {type:'json'};

const sample = {hts:'4202221500',valueUsd:100};
const tariff = [{htsno:sample.hts,general:'16%',other:'45%',description:'Fixture'}];
const run = args => calculateImportDuty({...sample,...args});
const call = (path,init) => worker.fetch(new Request('https://offline.invalid'+path,init),
  {GATEWAY_AUTH_MODE:'open', CACHE_TTL_SEC:'0'},{});
const rest = params => call('/v1/import-duty-calc?hts='+sample.hts+'&value_usd=100&'+params);
const mcp = async args => (await (await call('/mcp',{
  method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',
    params:{name:'calculate_import_duty',arguments:{...sample,...args}}}),
})).json()).result;
const render = runInNewContext(GAP_TOOLS.get('/us-import-duty-calculator').script+'\ndutySummary',
  {URL,esc:escHtml,document:{getElementById:()=>({})}});

test('published HTS never supplies the Column 1 estimate for a Column 2 origin',async t=>{
  // Control only the catalog freshness check. Rates come from the shipped HTS.
  const date = new Date(index.published+'T12:00:00Z');
  t.mock.method(Date,'now',()=>+date);
  const checked = date.toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'long',day:'2-digit'});
  const catalog = {identifier:'https://hts.usitc.gov/',
    name:'Harmonized Tariff Schedule of the United States ('+index.edition.slice(0,4)+')',
    publisher:{name:'Office of Tariff Affairs and Trade Agreements'},
    distribution:[{contentUrl:index.url,encodingFormat:'application/json'}]};
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(new URL(url).host,'catalog.data.gov');
    return new Response('<script type="application/ld+json">'+JSON.stringify(catalog)+
      '</script> Catalog Last Checked: <strong>'+checked+' at 10:00 AM</strong>');
  });
  for(const origin of ['BY',' cu ','kP','RU']) {
    const row = await calculateImportDuty({...sample,origin},'published');
    assert.equal(row.schedule.status,'confirmed');
    assert.notEqual(row.matched_tariff.general_duty,row.matched_tariff.column2_duty);
    assert.equal(row.origin_country,origin.trim().toUpperCase());
    assert.equal(row.estimate_status,'column_2_origin');
    assert.equal(row.rate_source,null);
    assert.equal(row.estimate_available,false);
    assert.equal(row.breakdown_usd,null);
    const html = render(row);
    assert.match(html,/Column 2/);
    assert.doesNotMatch(html,/General rate|duty-value|\$0\.00/);
  }
  for (const input of [{hts:'4202',origin:'RU'},{keyword:'bag',origin:'BY'},{keyword:'bag',origin:'EU'}]) {
    const row = await calculateImportDuty({valueUsd:100,...input},'published');
    assert.ok(row.alternatives.length);
    assert.equal(row.estimate_status,input.origin==='EU'?'unsupported_origin':'column_2_origin');
    assert.doesNotMatch(render(row),/General rate|duty-value/);
  }
  const row = await calculateImportDuty({...sample,origin:'CN'},'published');
  assert.equal(row.estimate_available,true);
  assert.equal(row.breakdown_usd.base_duty_usd,parseDutyRatePct(row.matched_tariff.general_duty));
});

test('unsupported origins and group labels cannot fall through as MFN',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json(tariff));
  for(const origin of ['EU','ZZ','RF','NK','SU']) {
    const row = await run({origin});
    assert.equal(row.estimate_status,'unsupported_origin');
    assert.equal(row.breakdown_usd,null);
    assert.doesNotMatch(render(row),/General rate|duty-value/);
  }
  const gb = await run({origin:' uk '});
  assert.equal(gb.origin_country,'GB');
  assert.equal(gb.estimate_available,true);
  assert.equal(gb.origin_defaulted,false);
  for(const origin of [' ',null,'RUS','KOR','Russia',123]) await assert.rejects(run({origin}),{statusCode:400});
});

test('REST and MCP agree on origin, scope, source and exclusions',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json(tariff));
  for(const origin of [undefined,'RU','KR','CN']) {
    const response = await rest(origin?'origin='+origin:'');
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control'),/no-store/);
    const rpc = await mcp({origin});
    const a = await response.json(), b = JSON.parse(rpc.content[0].text);
    assert.equal(a.partial,true);
    assert.equal(b.partial,true);
    assert.deepEqual(a.data,b.data);
    const [d] = a.data;
    assert.equal(d.origin_defaulted,origin===undefined);
    assert.equal(d.origin_country,origin || 'CN');
    assert.equal(d.partial_reason,'base_duty_only');
    assert.equal(d.estimate_available,origin!=='RU');
    if(d.estimate_available) {
      assert.equal(d.breakdown_usd.base_mfn_duty_usd,16);
      for (const key of ['total_duties_and_fees_usd','total_landed_cost_usd','section_301_estimated_usd',
        'us_mpf_fee_usd','effective_duty_pct','landed_cost_per_unit_usd']) assert.equal(d.breakdown_usd[key],null);
    }
  }
});

test('ambiguous inputs never reach the tariff provider or become a different calculation',async t=>{
  const requests = t.mock.method(globalThis,'fetch',async()=>Response.json(tariff));
  for(const params of ['origin=CN&origin=RU','origin_country=RU','country=BY','value_usd=10','hts=1234567890',
    'keyword=bag','q=bag','q=bag&keyword=bag','base_rate_pct=0&base_rate_pct=5','dest=US&dest=UK','freight_usd=5&freight_usd=50']) {
    assert.equal((await rest(params)).status,400,params);
  }
  for(const args of [{origin_country:'RU'},{country:'CU'},{keyword:'bag'},{base_rate_pct:5},{freight_usd:8}]) {
    assert.equal((await mcp(args)).isError,true);
  }
  assert.equal(requests.mock.calls.length,0);
});

test('manual scenarios leave legal applicability, preferences and MFN unverified',async t=>{
  const requests = t.mock.method(globalThis,'fetch',async()=>Response.json(tariff));
  for(const origin of ['BY','CU','KP','RU','EU','CN']) {
    const row = await run({origin,freightUsd:25,baseRatePct:'0'});
    assert.equal(row.rate_source,'user_supplied');
    assert.equal(row.estimate_status,'user_scenario');
    assert.equal(row.breakdown_usd.base_mfn_rate_pct,null);
    assert.equal(row.breakdown_usd.base_mfn_duty_usd,null);
    assert.equal(row.breakdown_usd.base_duty_usd,0);
    assert.equal(row.breakdown_usd.customs_basis_usd,100);
    assert.equal(row.breakdown_usd.subtotal_usd,125);
    assert.equal(row.matched_tariff,null);
    assert.match(render(row),/not been verified/);
    assert.match(render(row),/does not authorize trade/);
    if (['BY','CU','KP','RU'].includes(origin)) assert.match(render(row),/Column 2/);
  }
  assert.equal(requests.mock.calls.length,0);
});

test('UK search returns codes only and keeps the manual USD basis explicit',async t=>{
  const requests=t.mock.method(globalThis,'fetch',async()=>Response.json({data:{attributes:{
    type:'exact_match',entry:{id:sample.hts,endpoint:'commodities'}
  }}}));
  const uk = await run({dest:'UK'});
  assert.equal(uk.estimate_status,'uk_rate_required');
  assert.equal(uk.breakdown_usd,null);
  assert.match(render(uk),/UK lookup supplies codes only/);
  const manual = await run({dest:'UK',freightUsd:25,baseRatePct:5});
  assert.equal(manual.breakdown_usd.customs_basis_usd,125);
  assert.equal(manual.breakdown_usd.base_duty_usd,6.25);
  assert.match(render(manual),/UK border/);
  assert.match(render(manual),/No conversion to GBP/);
  assert.equal(requests.mock.calls.length,1);
});

test('simple rates respect six decimal places before numeric conversion',async t=>{
  let general;
  t.mock.method(globalThis,'fetch',async()=>Response.json([{...tariff[0],general}]));
  for(general of ['0.'+'0'.repeat(340)+'1%','1.0000000000000001%','1000.000001%','3% + 1¢/kg','N/A','Free*']) {
    const row = await run({});
    assert.equal(row.estimate_status,'rate_unavailable');
    assert.equal(row.breakdown_usd,null);
  }
  for (const [text,value] of [['Free',0],['0%',0],['.1%',0.1],['0.000001%',0.000001],['1000%',1000]]) {
    assert.equal(parseDutyRatePct(text),value);
  }
});

test('cent boundaries, per-unit rounding and maximum values retain exact minor units', async t=>{
  const requests=t.mock.method(globalThis,'fetch',async()=>Response.json(tariff));
  for (const [valueUsd,baseRatePct,cents] of [['0.10','4.999999',0],['0.10','5',1],['500000','0.000001',1]]) {
    const r = await run({valueUsd,baseRatePct});
    assert.equal(r.breakdown_usd.base_duty_usd,cents/100);
  }
  const half = await run({valueUsd:'0.03',qty:2,baseRatePct:0});
  assert.equal(half.breakdown_usd.subtotal_per_unit_usd,0.02);
  const max = await run({dest:'UK',valueUsd:'999999999999.99',freightUsd:'999999999999.99',baseRatePct:1000,qty:1000000});
  assert.equal(max.breakdown_usd.subtotal_usd.toFixed(2),'21999999999999.78');
  for(const bad of [{valueUsd:'1000000000000'},{qty:1000001},{baseRatePct:1000.000001},{baseRatePct:'0.0000001'}]) {
    await assert.rejects(run({baseRatePct:5,...bad}),{statusCode:400});
  }
  assert.equal(requests.mock.calls.length,0);
});
