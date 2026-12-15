import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';

const site='https://eurocompliancestudio.com', api='https://api.eurocompliancestudio.com';
const trial=site+'/benchmarks?format=html';
const command='ultrathink-decision-desk trades-csv < nvda.json > nvda.csv';
const ref=name=>'#/components/schemas/'+name;

function offline(t) {
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected network request');});
  t.after(()=>assert.equal(fetch.mock.callCount(),0));
  return async (url,accept='*/*')=>{
    const res=await worker.fetch(new Request(url,{headers:{accept}}),{GATEWAY_AUTH_MODE:'open'},{});
    assert.equal(res.status,200,url);
    return res;
  };
}

test('Catalog and benchmark discovery hand off to HTML even when clients negotiate Markdown or JSON',async t=>{
  const get=offline(t);
  for(const host of [site,api]){
    const catalog=await (await get(host+'/.well-known/x402')).json();
    const bench=await (await get(host+'/benchmarks','application/json')).json();
    assert.deepEqual(catalog.sec_csv_export,bench.sec_csv_export);
    const info=bench.sec_csv_export;
    assert.equal(info.preview_html,trial);
    assert.equal(info.sample_json,host+'/v1/demo/equity-dd?ticker=NVDA&limit=5');
    assert.equal(info.offline_command,command);
    assert.match(info.instructions,/Decision Desk 1\.5/);
    assert.equal(bench.discovery.sec_csv_preview_html,trial);
    assert.equal(catalog.links.benchmarks_json,host+'/benchmarks?format=json');
    assert.ok(bench.measured_version && bench.comparisons.length);
  }
  for(const accept of ['text/markdown','application/json','text/html']){
    const html=await get(trial,accept);
    assert.match(html.headers.get('content-type'),/^text\/html/);
    const body=await html.text();
    assert.match(body,/id="ledger"[^>]*hidden/);
    assert.match(body,/id="preview"/);
    assert.match(body,/@media\(prefers-reduced-motion:no-preference\)\{@view-transition\{navigation:auto/);
    assert.match(body,/@media\(prefers-reduced-motion:reduce\)\{button\{transition:none/);
  }
});

test('Agent guides distinguish local SEC export from quotes and show a usable preview',async t=>{
  const get=offline(t);
  for(const path of [api+'/skill.md',api+'/llms.txt',api+'/llms-full.txt',api+'/agents.md',site+'/',site+'/benchmarks']){
    const text=await (await get(path,'text/markdown')).text();
    for(const phrase of [trial,command,'Decision Desk','key order','checksum']) assert.ok(text.includes(phrase),path+' missing '+phrase);
  }
  const index=await (await get(api+'/llms.txt')).text();
  assert.ok(index.includes('[EuroCompliance Studio Home]('+site+'/)'));
  assert.ok(index.includes('/v1/sec-form4-buys?filings=20&min_usd=10000'));
  assert.ok(index.includes('scan.complete'));
  const card=await (await get(api+'/.well-known/agent-card.json')).json();
  assert.ok(card.skills.some(skill=>skill.id==='sec-filing-research' && skill.description.includes(trial)));
});

test('Studio and integrations expose the browser download outside the hidden API panel',async t=>{
  const get=offline(t);
  for(const path of ['/','/en','/de','/fr','/es']){
    const html=await (await get(site+path,'text/html')).text();
    const hero=html.split('class="workbench"')[0];
    assert.ok(hero.includes('class="sec-preview" href="'+trial+'"'),path);
    assert.match(hero,/SEC[^<]{1,65}CSV/);
  }
  const integrations=await (await get(site+'/integrations')).text();
  assert.ok(integrations.includes('href="#sec"'));
  assert.ok(integrations.includes('id="sec"'));
  assert.ok(integrations.includes('href="'+trial+'"'));
  assert.ok(integrations.includes('trades-csv &lt; nvda.json &gt; nvda.csv'));
  assert.ok(integrations.includes('ticker=NVDA&amp;limit=5'));
});

test('OpenAPI describes source-linked transaction rows, coverage and SEC-only external docs',async t=>{
  const apiDoc=await (await offline(t)(api+'/openapi.json')).json();
  const sec=apiDoc.components.schemas.SecResult.properties;
  const trade=sec.insider_trades.items.properties;
  assert.deepEqual(trade.form_type.enum,['4','4/A','5','5/A']);
  assert.equal(trade.reporting_owner_names.items.type,'string');
  assert.equal(trade.filing_row.minimum,1);
  assert.equal(trade.filing_url.format,'uri');
  assert.deepEqual(trade.security_title.type,['string','null']);
  assert.deepEqual(trade.acquired_disposed.enum,['A','D',null]);
  assert.match(trade.ticker.description,/share classes/);
  for(const k of ['filing_limit','filings_with_amendments','transactions_parsed','transactions_returned','derivative_transactions_count','noise_transactions_filtered']){
    assert.equal(sec.cluster_summary.properties[k].type,'integer',k);
  }
  assert.equal(sec.cluster_summary.properties.totals_scope.type,'string');
  const linked=Object.entries(apiDoc.paths).filter(([,op])=>op.get?.externalDocs?.url===site+'/benchmarks');
  assert.deepEqual(linked.map(([path])=>path).sort(),['/v1/demo/equity-dd','/v1/x402/equity-dd','/v1/x402/insider-trades']);
  for(const [,op] of linked)assert.match(op.get.externalDocs.description,/CSV/);
});

test('Recent purchases schema distinguishes filing scan, filtered rows, mixed classes and source outages',async t=>{
  const spec=await (await offline(t)(api+'/openapi.json')).json();
  const op=spec.paths['/v1/sec-form4-buys'].get;
  const params=Object.fromEntries(op.parameters.map(p=>[p.name,p]));
  assert.equal(params.filings.required,false);
  assert.equal(params.min_usd.required,false);
  assert.deepEqual(params.filings.schema,{type:'integer',minimum:1,maximum:40,default:20});
  assert.deepEqual(params.min_usd.schema,{type:'number',minimum:0,maximum:1e8,multipleOf:0.01,default:1e4});
  for(const name of ['100 recent SEC Atom entries','distinct Form 4 and 4/A','non-derivative Code P','scan.complete']) assert.ok(op.description.includes(name));
  const schema=status=>op.responses[status].content['application/json'].schema.$ref;
  assert.equal(schema(200),ref('Form4Purchases'));
  for(const code of [400,503])assert.equal(schema(code),ref('Form4Error'));
  const {Form4Purchases:feed,Form4Scan:scan}=spec.components.schemas;
  assert.equal(feed.properties.scan.$ref,ref('Form4Scan'));
  for(const key of ['filings_requested','filings_checked','atom_entries','unique_filings','amendments_checked','with_purchases','below_threshold']){
    assert.equal(scan.properties[key].type,'integer',key);
  }
  assert.equal(scan.properties.complete.type,'boolean');
  assert.equal(scan.properties.min_usd.type,'number');
  assert.equal(scan.properties.atom_entries.maximum,100);
  for(const key of ['checked_at','newest_entry_at'])assert.equal(scan.properties[key].format,'date-time');
  const entry=feed.properties.data.items.properties;
  assert.equal(entry.reporting_owner_names.items.type,'string');
  assert.deepEqual(entry.form_type.enum,['4','4/A']);
  assert.equal(entry.mixed_security_classes.type,'boolean');
  assert.equal(entry.security_count.type,'integer');
  assert.equal(entry.total_usd.type,'number');
  const security=entry.securities.items.properties;
  for(const key of ['price_per_share_usd','shares_bought']){
    assert.deepEqual(entry[key].type,['number','null']);
    assert.equal(security[key].type,'number');
  }
  for(const row of [entry,security]){
    assert.equal(row.transaction_code.const,'P');
    assert.equal(row.purchase_transactions.type,'integer');
    assert.equal(row.transaction_dates.items.format,'date');
  }
});
