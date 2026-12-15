/** Offline checks for the real server-rendered directory and its client filter. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { ACTOR_DIRECTORY } from './src/actor_directory.js';
import { renderActorsHtml } from './src/actors_html.js';
import { CLIENT_UTIL_JS } from './src/ssr_kit.js';
import { escHtml } from './src/utils.js';

const {actors,as_of}=ACTOR_DIRECTORY;
const html=renderActorsHtml('https://eurocompliancestudio.com');
const rows=[...html.matchAll(/<article class="ad-item" id="([^"]+)"[\s\S]*?<\/article>/g)];
const usd=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:10}).format(value);

test('Directory renders the entire public inventory and setup disclosures without scripts',()=>{
  assert.equal(rows.length,actors.length);
  assert.equal(new Set(rows.map(r=>r[1])).size,actors.length);
  assert.ok(html.includes('<link rel="canonical" href="https://eurocompliancestudio.com/actors"'));
  assert.match(html,/<form class="ad-tools"[^>]*hidden>/);
  assert.match(html,/for="actor-search"/);
  assert.match(html,/for="actor-category"/);
  assert.match(html,/<output [^>]+aria-live="polite"/);
  assert.doesNotMatch(html,/<script[^>]*\bsrc=|<iframe|<form[^>]*action=/i);
  for(const url of ['/actors.json','/integrations#apify','/benchmarks']) assert.ok(html.includes('href="'+url+'"'));
  for(const [i,actor] of actors.entries()){
    const [row,slug]=rows[i];
    assert.equal(slug,actor.slug);
    assert.equal((row.match(/<details/g)||[]).length,1);
    assert.equal((row.match(/<button hidden/g)||[]).length,2);
    for (const text of [actor.title,actor.summary,actor.category,actor.build,actor.id,actor.mcp_server,...actor.inputs]){
      assert.ok(row.includes(escHtml(text)),slug+' missing '+text);
    }
    assert.deepEqual([...row.matchAll(/<a [^>]*href="([^"]+)"/g)].map(m=>m[1]),[actor.store,actor.openapi]);
    const summary=row.match(/<summary>([\s\S]*?)<\/summary>/)[1];
    assert.deepEqual([...summary.matchAll(/<code>([^<]+)<\/code>/g)].map(m=>m[1]),actor.required);
    for(const keyword of actor.keywords)assert.ok(row.includes(escHtml(keyword)),slug+' missing '+keyword);
  }
});

test('Dated USD prices distinguish FREE plan from flat pricing and item charges from start events',()=>{
  assert.ok(html.includes('datetime="'+as_of+'"'));
  for(const fact of ['FREE plan can incur charges','multiple start events','Store price','spending limit']) assert.ok(html.includes(fact),fact);
  for(const [i,a] of actors.entries()){
    const row=rows[i][0];
    const price=row.match(/<div class="ad-price">([\s\S]*?)<div class="ad-actions">/)[1];
    assert.ok(price.includes(a.rate_basis==='FREE'?'Apify FREE plan':'Flat event rate'));
    assert.ok(price.includes('<strong>'+usd(a.event_usd)+'</strong> per '));
    assert.ok(row.includes('<code>'+a.event+'</code>'));
    if(a.start_usd===null)assert.ok(price.includes('No separate start event'));
    else assert.ok(price.includes(usd(a.start_usd)+' per start event'));
  }
});

// Load exactly the code appended to the Worker response. Network access and
// application credentials are intentionally absent from this test environment.
function directory(){
  const controls = children=>({
    value:'',events:{},querySelector:key=>children[key],
    addEventListener(type,fn){this.events[type]=fn;},
    getBoundingClientRect:()=>({top:50,bottom:50}),
    focus(){this.focused=true;},
  });
  const items=actors.map(a=>({
    id:a.slug, dataset:{category:a.category,terms:a.keywords.join(' ')},
    querySelectorAll:()=>[a.id,a.event,a.mcp_server,...a.inputs].map(textContent=>({textContent})),
    querySelector:key=>({textContent:key==='h2'?a.title:a.summary}),
  }));
  const input=controls(), select=controls(), button=controls(), showAll=controls();
  const form=controls({input,select,button}), empty=controls({button:showAll}), output={};
  const root=controls({'.ad-tools':form,output,'.ad-empty':empty,'.ad-bar':controls()});
  root.querySelectorAll=key=>key==='.ad-item'?items:[];
  const source=html.split(CLIENT_UTIL_JS+'\n').at(-1).split('</script>')[0];
  runInNewContext(source,{document:{querySelector:()=>root},window:controls(),location:{hash:''}});
  const visible=()=>items.filter(a=>!a.hidden).map(a=>a.id);
  return {empty,output,showAll,input,visible,
    find(value){input.value=value;input.events.input({type:'input'});return visible();},
    category(value){select.value=value;select.events.change({type:'change'});return visible();},
  };
}

test('Task phrases, punctuation, input field and Actor slug searches find the right entry',()=>{
  const d=directory();
  for(const [slug,queries] of Object.entries({
    'sec-edgar-insider-clusters':['insider trades','SEC Form 4','sEC-form4','secUserAgent'],
    'eu-latam-kyb-company-registry':['company registry','EU VAT'],
    'us-uk-hts-tariff-duty-api':['HTS tariff'],
    'eu-einvoice-eudr-compliance-pro':['invoice validation'],
    'eu-ted-procurement-tenders':['EU procurement tenders'],
    'taiwan-semiconductor-monthly-revenue':['Taiwan revenue'],
    'eu-ctis-global-recalls-radar':['product recalls'],
    'website-contact-email-tech-extractor':['website contacts'],
    'shopify-store-catalog-intel':['shopify catalog'],
  })) for(const query of queries) assert.ok(d.find(query).includes(slug),query);
  for(const a of actors) assert.ok(d.find(a.id).includes(a.slug),a.id);
});

test('VAT is a word prefix, never an internal match in private purchases',()=>{
  const d=directory();
  for (const phrase of ['EU VAT','vat','VAT country code','vatCountryCode']) {
    assert.deepEqual(d.find(phrase),['eu-latam-kyb-company-registry'],phrase);
  }
  assert.deepEqual(d.find('SEC user agent'),['sec-edgar-insider-clusters']);
  assert.deepEqual(d.find('FR'),['eu-ctis-global-recalls-radar','eu-latam-kyb-company-registry']);
  assert.deepEqual(d.find('SEC'),['sec-edgar-insider-clusters']);
  assert.deepEqual(d.find('US'),[
    'eu-ctis-global-recalls-radar', 'federal-register-rules-monitor', 'openfda-drug-device-recalls',
    'sec-edgar-insider-clusters', 'us-uk-hts-tariff-duty-api',
  ]);
  assert.deepEqual(d.find('...'),[]);
  assert.deepEqual(d.find(' #!? '),[]);
  assert.equal(d.find('   ').length,actors.length);
});

test('Category and query combine, announce a count and recover from an empty state',()=>{
  const d=directory();
  assert.equal(d.visible().length,actors.length);
  for(const name of new Set(actors.map(a=>a.category))){
    assert.deepEqual(d.category(name),actors.filter(a=>a.category===name).map(a=>a.slug));
  }
  d.category('Commerce');
  assert.deepEqual(d.find('insider trades'),[]);
  assert.match(d.output.textContent,/^0 of /);
  assert.ok(!d.empty.hidden);
  d.showAll.events.click({type:'click'});
  assert.equal(d.visible().length,actors.length);
  assert.ok(d.empty.hidden && d.input.focused);
});
