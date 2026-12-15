/** Offline contract tests for the actual tariff lookup and calculator browser scripts. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { LOOKUP_CLIENT } from './src/directory.js';
import { GAP_TOOLS } from './src/tool_catalog.js';
import { escHtml } from './src/utils.js';
import worker from './src/index.js';

const schedule = { edition: 'Example HTS edition', published: '2026-12-07', url: 'https://www.usitc.gov/example', status:'confirmed' };
const candidate = {
  hts_code: '8471.30.0100', description: 'Computers & <accessories>', general_duty: '5%',
  schedule, has_section_301_ch99_note: true, footnotes: ['See 9903.88 <note>'],
};

function makeLookup() {
  const fields = { schedule:{value:'US'}, tariff:{value:'laptop'}, tariffOut:{}, llmsDownload:{} };
  let run, result;
  runInNewContext(LOOKUP_CLIENT, {
    $: key => fields[key], esc: escHtml, URL, URLSearchParams, utSkel: () => '',
    wireCheck(id, button, out, fn) { if (id === 'tariff') run = fn; },
    async getResult() { if (result instanceof Error) throw result; return result; },
  });
  return async (response, country='US') => {
    fields.schedule.value=country;
    result=response;
    await run(new AbortController().signal);
    return fields.tariffOut.innerHTML;
  };
}

test('Unavailable, empty and incomplete schedules remain distinct and retain the official source', async () => {
  const lookup=makeLookup();
  const error=await lookup(new Error('USITC unavailable <test>'));
  assert.match(error,/USITC unavailable &lt;test&gt;/);
  assert.ok(error.includes('href="https://hts.usitc.gov/"'));
  const empty=await lookup({data:[]},'UK');
  assert.match(empty,/No matching codes/);
  assert.ok(empty.includes('href="https://www.trade-tariff.service.gov.uk/"'));
  assert.doesNotMatch(empty,/USITC unavailable/);
  assert.match(await lookup({data:[{}]}),/incomplete results/);
});

test('Lookup renders rates, edition, publication date and escaped Chapter 99 notes', async () => {
  const lookup=makeLookup();
  const html=await lookup({data:[candidate]});
  for (const required of ['8471.30.0100','5%','Chapter 99','9903.88 &lt;note&gt;',schedule.edition,schedule.published,schedule.url]) {
    assert.ok(html.includes(required),required);
  }
  assert.ok(html.includes('Computers &amp; &lt;accessories&gt;'));
  for (const url of ['https://www.usitc.gov.example.org/','https://user@www.usitc.gov/','javascript:example()']) {
    const rendered=await lookup({data:[{...candidate,schedule:{...schedule,url}}]});
    assert.ok(!rendered.includes(url));
    assert.ok(rendered.includes(schedule.edition));
  }
});

function calculator() {
  const elements={dutyData:{}};
  return runInNewContext(GAP_TOOLS.get('/us-import-duty-calculator').script+'\ndutySummary', {
    URL, esc:escHtml, document:{getElementById:key=>elements[key]},
  });
}

test('Calculator keeps a supplied zero distinct from missing or incomplete rates', () => {
  const render=calculator();
  const zero=render({destination:'US',rate_source:'user_supplied',estimate_available:true,
    hts_validation:{warnings:['User-supplied rate.']},
    breakdown_usd:{base_duty_usd:0,customs_basis_usd:100,applied_base_rate_pct:0,subtotal_usd:120}});
  assert.match(zero,/\$0\.00/);
  assert.match(zero,/Your rate/);
  assert.match(zero,/not been verified/);
  assert.doesNotMatch(zero,/No estimate/);
  const absent=render({destination:'US',estimate_available:false,alternatives:[candidate]});
  assert.match(absent,/No estimate available/);
  assert.match(absent,/Candidate classifications/);
  assert.ok(absent.includes(schedule.published));
  assert.doesNotMatch(absent,/\$0\.00/);
  assert.throws(()=>render({estimate_available:true,breakdown_usd:{base_duty_usd:null}}),/Incomplete estimate/);
});

test('Dated matches retain the code and edition without implying an available estimate', async () => {
  const render=calculator(), lookup=makeLookup();
  for (const status of ['unconfirmed','superseded']) {
    const stale={...schedule,status,latest_edition:status==='superseded'?'Example later edition':null};
    const matched_tariff={...candidate,schedule:stale};
    const views=[
      await lookup({data:[matched_tariff]}),
      render({destination:'US',matched_tariff,schedule:stale,estimate_available:false,alternatives:[]}),
    ];
    for (const html of views) {
      assert.match(html,/Dated reference only/);
      assert.match(html,/Automatic estimates are unavailable/);
      assert.ok(html.includes(candidate.hts_code));
      assert.ok(html.includes(stale.published));
      assert.doesNotMatch(html,/No matching codes|duty-value/);
      if (status==='superseded') assert.ok(html.includes(stale.latest_edition));
    }
    const empty=await lookup({data:[],schedule:stale});
    assert.match(empty,/Dated reference only/);
    assert.match(empty,/No matching codes in this schedule/);
  }
});

test('Calculator shows the base duty, subtotal and source with no landed cost claim', () => {
  const html=calculator()({destination:'US',matched_tariff:candidate,estimate_available:true,
    breakdown_usd:{base_duty_usd:5.01,customs_basis_usd:100.10,applied_base_rate_pct:5,subtotal_usd:125.11}});
  for (const required of ['$5.01','$125.11',schedule.edition,schedule.published,'Chapter 99']) assert.ok(html.includes(required),required);
  assert.doesNotMatch(html,/landed cost/i);
});

test('Public directory counts agree with local OpenAPI and MCP discovery', async () => {
  const get=(path,init)=>worker.fetch(new Request('https://eurocompliancestudio.com'+path,init),{GATEWAY_AUTH_MODE:'open'},{});
  const api=await (await get('/openapi.json')).json();
  const mcp=await (await get('/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})})).json();
  const html=await (await get('/mcp-tools-directory')).text();
  const expected=Object.keys(api.paths).length+' REST endpoints · '+mcp.result.tools.length+' MCP tools';
  assert.ok(html.includes(expected),expected);
});
