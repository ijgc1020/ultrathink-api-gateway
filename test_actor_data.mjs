import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildCatalog } from './scripts/build_actors.mjs';
import data from './data/actors.json' with {type:'json'};

const rows = data.actors;
const start = 'apify-actor-start';

test('the reviewed public fields and rates match the three-source snapshot',()=>{
  assert.equal(rows.length,29);
  assert.equal(new Set(rows.map(x=>x.slug)).size,29);
  assert.deepEqual(Object.keys(data),['as_of','actors']);
  const facts=rows.map(({slug,title,required,inputs,build,start_usd,event,event_usd,rate_basis})=>
    [slug,title,required,inputs,build,start_usd,event,event_usd,rate_basis]);
  // Update this digest only after comparing a new export with --check and all three inputs.
  const digest=createHash('sha256').update(JSON.stringify([data.as_of,facts])).digest('hex');
  assert.equal(digest,'6839c510565f4f3eb43765e00d3952c94803cd883c0124b998343b6522c307e1');
  assert.equal(rows.filter(x=>x.rate_basis==='FREE').length,27);
  assert.equal(rows.filter(x=>x.rate_basis==='flat').length,2);
  assert.equal(rows.filter(x=>x.start_usd===0.00005).length,28);
  assert.equal(rows.find(x=>x.slug==='deployer-reputation-heuristic').start_usd,null);
});

test('each entry is compact, public, and uses only documented field names',()=>{
  assert.deepEqual([...new Set(rows.map(x=>x.category))].sort(),
    ['Business','Commerce','Compliance','Markets','Media','Research']);
  for(const a of rows) {
    assert.deepEqual(Object.keys(a),['slug','title','category','summary','required','inputs','keywords',
      'build','start_usd','event','event_usd','rate_basis']);
    assert.match(a.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(a.summary,/^[^<>\r\n]{40,160}$/);
    assert.ok(a.inputs.length && a.required.every(k=>a.inputs.includes(k)));
    assert.ok(a.keywords.length>=3 && a.keywords.length<=8);
    assert.equal(a.keywords.length,new Set(a.keywords.map(k=>k.toLowerCase())).size);
    for(const k of a.keywords) assert.match(k,/^[^<>\r\n]{2,32}$/);
    assert.ok(Number.isFinite(a.event_usd) && a.event_usd>0);
    assert.doesNotMatch(JSON.stringify(a),/https?:|[a-z]:[\\/]|@|api[_-]?key|permissions|totalUsers|totalRuns/i);
  }
});

test('agent queries match their intended tool and SEC limits stay explicit',()=>{
  for (const [slug,terms] of Object.entries({
    'sec-edgar-insider-clusters':['insider trades','SEC Form 4','EDGAR insider clusters'],
    'eu-latam-kyb-company-registry':['company registry','EU VAT'],
    'us-uk-hts-tariff-duty-api':['HTS tariff'],
    'eu-einvoice-eudr-compliance-pro':['invoice validation'],
    'eu-ted-procurement-tenders':['EU procurement tenders'],
    'taiwan-semiconductor-monthly-revenue':['Taiwan revenue'],
    'eu-ctis-global-recalls-radar':['product recalls'],
    'website-contact-email-tech-extractor':['website contacts'],
    'shopify-store-catalog-intel':['Shopify catalog'],
  })) {
    const keywords=rows.find(a=>a.slug===slug).keywords.map(k=>k.toLowerCase());
    for (const term of terms) assert.ok(keywords.includes(term.toLowerCase()),term);
  }
  const sec=rows.find(a=>a.slug==='sec-edgar-insider-clusters');
  assert.deepEqual(sec.required,['secUserAgent']);
  assert.match(sec.summary,/Code P.*private purchases.*real SEC contact email/);
  assert.equal(sec.event,'insider-buy');
  assert.equal(sec.event_usd,0.008);
});

// Reconstruct public-shaped fixtures so CI can exercise source validation
// without shipping the raw Store response or accessing the network.
function fixtures() {
  const eligibility=[],store=[],directory={actors:[]};
  for(const a of rows) {
    const name='ultrathink-labs/'+a.slug;
    const url='https://apify.com/'+name;
    const api='https://api.apify.com/v2/acts/ultrathink-labs~'+a.slug;
    const inspected=data.as_of+'T03:30:00.000000+00:00';
    const permission='LIMITED_PERMISSIONS';
    eligibility.push({ok:true,actor:a.slug,public:true,deprecated:false,permission,url,api,inspected,
      title:a.title,build:a.build,status:'SUCCEEDED',defaultBuild:'latest',latest:'fixture',id:'fixture',
      fields:[...a.inputs],required:[...a.required],run_schema:true,dataset_schema:true});
    const events={[a.event]:{isPrimaryEvent:true,isOneTimeEvent:false}};
    const prices={[a.event]:a.event_usd};
    if(a.rate_basis==='FREE') events[a.event].eventTieredPricingUsd={
      FREE:{tieredEventPriceUsd:a.event_usd},GOLD:{tieredEventPriceUsd:0.00001}};
    else events[a.event].eventPriceUsd=a.event_usd;
    if(a.start_usd!==null) {
      events[start]={isOneTimeEvent:true,eventPriceUsd:a.start_usd};
      prices[start]=a.start_usd;
    }
    store.push({username:'ultrathink-labs',name:a.slug,url,title:a.title,stats:{totalUsers:999},
      currentPricingInfo:{pricingModel:'PAY_PER_EVENT',pricingPerEvent:{actorChargeEvents:events}}});
    directory.actors.push({actor:name,store:url,title:a.title,build:a.build,permission,
      openapi:api+'/builds/default/openapi.json',verified_at:inspected,visible_pricing_matches_archive:true,
      available_fields:[...a.inputs],required_fields:[...a.required],free_plan_or_flat_usd_per_event:prices});
  }
  return [eligibility,store,directory];
}

test('regeneration is deterministic across listing orders and excludes unrelated fields',()=>{
  const [e,s,d]=fixtures();
  assert.deepEqual(buildCatalog(e,s,d),data);
  assert.deepEqual(buildCatalog(e.reverse(),s,d),data);
  assert.deepEqual(buildCatalog(e,s.reverse(),{actors:d.actors.reverse()}),data);
});

test('missing, stale, duplicate and contradictory records prevent publication',()=>{
  for (const change of [
    e=>e.pop(), e=>{e[0]=e[1];}, e=>{e[0].public=false;}, e=>{e[0].deprecated=true;},
    e=>{e[0].permission='FULL_PERMISSIONS';},e=>{e[0].latest='other';},e=>{e[0].run_schema=false;},
    (e,s)=>{s[0].username='other';},(e,s)=>{s[0].title+=' (new)';},
    (e,s,d)=>{d.actors[0].build='0.0.1';},(e,s,d)=>{d.actors[0].available_fields.pop();},
    (e,s,d)=>{e[0].required=d.actors[0].required_fields=['missing'];},
    (e,s,d)=>{e[0].inspected=d.actors[0].verified_at='2020-01-01T00:00:00Z';},
    (e,s,d)=>{e[0].inspected=d.actors[0].verified_at=null;},
  ]) {
    const source=fixtures();
    change(...source);
    assert.throws(()=>buildCatalog(...source));
  }
});

test('the generator never substitutes another plan, adds unlisted charges or ignores a new fee',()=>{
  for(const change of [
    (events,primary)=>{delete primary.eventTieredPricingUsd.FREE;},
    (events,primary)=>{primary.eventTieredPricingUsd.FREE.tieredEventPriceUsd=NaN;},
    (events,primary)=>{primary.eventTieredPricingUsd.FREE.tieredEventPriceUsd=0;},
    (events,primary)=>{primary.eventPriceUsd=0.01;},
    events=>{delete events[start];},events=>{events[start].eventPriceUsd=-1;},
    events=>{events.extra={eventPriceUsd:1};},
  ]) {
    const source=fixtures();
    const events=source[1][0].currentPricingInfo.pricingPerEvent.actorChargeEvents;
    change(events,events[rows[0].event]);
    assert.throws(()=>buildCatalog(...source));
  }
});
