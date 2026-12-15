// Exercise the shipped calculator together with its real shared request lifecycle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { TOOL_STATE } from './src/tool_state.js';
import { GAP_TOOLS } from './src/tool_catalog.js';
import { escHtml } from './src/utils.js';

function calculator() {
  const element = (value='') => ({
    value, hidden:false, validity:{badInput:false}, setAttribute(){}, removeAttribute(){},
    matches:()=>true, replaceChildren(){ this.innerHTML=''; },
  });
  const fields = {out:element(), dutySummary:element(), dutyData:element(), hIn:element('4202221500'),
    vIn:element('100'), fIn:element('25'), oIn:element('CN'), qIn:element('1'), dIn:element('US'), rateIn:element()};
  const submit=element(), copy=element(), requests=[];
  let invalidate;
  fields.main = {
    querySelector:selector=>selector==='[data-operation]' ? submit : fields[selector.split(',')[0].slice(1)],
    querySelectorAll:()=>[copy],
    addEventListener(type,fn){ if(type==='input') invalidate=fn; },
  };
  const run = runInNewContext(TOOL_STATE+'\n'+GAP_TOOLS.get('/us-import-duty-calculator').script+
    '\n()=>runTool(submit,calcDuty)', {
      document:{getElementById:key=>fields[key]}, submit, URL, URLSearchParams, AbortController,
      clearTimeout,setTimeout, esc:escHtml, utToast(){},
      fetch(path,{signal}){
        return new Promise(resolve=>requests.push({params:new URL(path,'https://offline.invalid').searchParams,signal,resolve}));
      },
    });
  return {run,fields,requests,submit,copy,edit(value,badInput=false){
    fields.rateIn.value=value;
    fields.rateIn.validity.badInput=badInput;
    invalidate({target:fields.rateIn});
  }};
}

const quote=rate=>Response.json({data:[{destination:'US',rate_source:'user_supplied',estimate_available:true,
  breakdown_usd:{base_duty_usd:rate,customs_basis_usd:100,applied_base_rate_pct:rate,subtotal_usd:125+rate}}]});

test('unfinished or invalid percentages never start automatic rate lookup',async()=>{
  const {edit,run,fields,requests,copy}=calculator();
  for(const [value,bad] of [['',true],['-1'],['1e2'],['0.0000001'],['1001']]) {
    edit(value,bad);
    await run();
    assert.equal(requests.length,0);
    assert.equal(fields.rateIn.value,value);
    assert.match(fields.out.textContent,/Enter a rate/);
    assert.equal(fields.dutySummary.innerHTML,'');
    assert.ok(fields.dutyData.hidden && copy.disabled);
  }
});

test('blank, zero and fractional scenarios stay distinct, with inputs intact on a failed request',async()=>{
  const {edit,run,fields,requests,copy}=calculator();
  for(const [value,expected] of [['',null],['0','0'],['.5','0.5']]){
    edit(value);
    const pending=run(), request=requests.at(-1);
    assert.equal(request.params.get('base_rate_pct'),expected);
    request.resolve(Response.json({error:'Check the commodity code.'},{status:400}));
    await pending;
    assert.equal(fields.rateIn.value,value);
    assert.equal(fields.hIn.value,'4202221500');
    assert.equal(fields.vIn.value,'100');
    assert.equal(fields.out.textContent,'Check the commodity code.');
    assert.ok(fields.dutyData.hidden && copy.disabled);
  }
});

test('duplicate submits coalesce, edits cancel pending work and a late reply cannot replace the latest estimate',async()=>{
  const {edit,run,fields,requests,copy,submit}=calculator();
  edit('20');
  const first=run();
  await run();
  assert.equal(requests.length,1);
  edit('0');
  assert.ok(requests[0].signal.aborted);
  assert.ok(!submit.disabled && copy.disabled);
  const second=run();
  requests[1].resolve(quote(0));
  await second;
  requests[0].resolve(quote(20));
  await first;
  assert.match(fields.dutySummary.innerHTML,/\$0\.00/);
  assert.equal(JSON.parse(fields.out.textContent).breakdown_usd.base_duty_usd,0);
  assert.ok(!fields.dutyData.hidden && !copy.disabled && !submit.disabled);
  edit('',true);
  assert.equal(fields.dutySummary.innerHTML,'');
  assert.ok(fields.dutyData.hidden && copy.disabled);
  assert.doesNotMatch(fields.out.textContent,/base_duty_usd/);
});
