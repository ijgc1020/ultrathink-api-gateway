import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import worker from './src/index.js';
import { buildX402Catalog, renderBenchmarksHtml } from './src/x402_pages.js';
import { renderActorsHtml } from './src/actors_html.js';

const origin='https://api.eurocompliancestudio.com', site='https://eurocompliancestudio.com';
const html=renderBenchmarksHtml(origin,{});
const get=path=>worker.fetch(new Request(origin+path),{},{});
const source='https://www.sec.gov/Archives/edgar/data/1045810/000124382126000011/0001243821-26-000011-index.htm';

test('API-hosted pages send readers to Studio and the trial, retaining service JSON links',()=>{
  const {links}=buildX402Catalog(origin,{});
  assert.equal(links.benchmarks_html,site+'/benchmarks');
  assert.equal(links.benchmarks_json,origin+'/benchmarks?format=json');
  assert.ok(html.includes('href="'+site+'/" class="brand"'));
  assert.ok(html.includes('href="'+site+'/actors#sec-edgar-insider-clusters"'));
  const actors=renderActorsHtml(origin);
  assert.ok(actors.includes('class="tb-brand" href="'+site+'/"'));
  assert.equal(actors.split('href="'+site+'/">Studio</a>').length-1,2);
  for (const section of ['invoice','maps','website','commerce','data']) {
    assert.ok(actors.includes(site+'/#'+section));
  }
});

// Exercise the actual emitted browser script. Only the fetch and DOM boundaries
// are simulated. The unsigned challenge comes from the Worker, with no wallet.
function browser(fetch=get) {
  const el=tag=>({
    tag,children:[],textContent:'',dataset:{},events:{},scrolls:[],box:{},
    append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},
    setAttribute(name,value){this[name]=value;},
    addEventListener(type,fn){this.events[type]=fn;},
    click(){return this.events.click();},
    getBoundingClientRect(){return this.box;},
    scrollIntoView({block,behavior}){this.scrolls.push([block,behavior]);},
  });
  const ids=Object.fromEntries(['ledger','preview','quote','price','result','sample','config','unsigned','command'].map(k=>[k,el(k)]));
  ids.config.textContent=html.match(/id="config">([^<]+)<\/script>/)[1];
  ids.sample.href='/v1/demo/equity-dd?ticker=NVDA&limit=5';
  ids.quote.box.top=790;
  ids.price.box.bottom=966;
  const tabs=['NVDA','AAPL'].map(ticker=>({...el('button'),dataset:{ticker}}));
  const copy=[...html.matchAll(/data-copy="([^"]+)" data-script hidden/g)].map(([,key])=>({
    ...el('button'),dataset:{copy:key},previousElementSibling:el('status'),
  }));
  const groups={'[data-ticker]':tabs,'[data-copy]':copy,'[data-script]':copy,'.copy-state':copy.map(b=>b.previousElementSibling)};
  const clipboard={writeText:async text=>{clipboard.copied=text;}};
  const selection={removeAllRanges(){},addRange(range){selection.text=range.text;}};
  const window={scrollY:780,innerHeight:844,getSelection:()=>selection};
  const document={
    querySelectorAll:selector=>groups[selector],getElementById:key=>ids[key],createElement:el,
    createRange:()=>({selectNodeContents(node){this.text=node.textContent;}}),
  };
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  runInNewContext(script,{window,document,fetch,crypto,TextEncoder,navigator:{clipboard},location:{origin},atob,setTimeout,clearTimeout,AbortController});
  return {...ids,window,tabs,copy,clipboard,selection};
}

test('Repeated rows share a filing link, preserving counts, owners and table distinctions',async()=>{
  const row={ticker:'NVDA',title:'Director',transaction_type:'Sale',transaction_shares:2,
    transaction_price_per_share:5,transaction_value_usd:10,shares_owned_after:null,transaction_date:'2026-12-09',filing_date:'2026-12-11',filing_url:source,name:'Owner',table:'non_derivative',transaction_code:'S'};
  const sample={provider:'ultrathink-labs',engine:'demo-equity-dd',schema_version:'1.0.0',fields_guaranteed:true,partial:true,
    company:{ticker:'NVDA',cik:'0001045810',name:'NVIDIA'},tier:'free_sandbox_demo',timestamp_utc:'2026-12-15T00:00:00.000Z',
    cluster_summary:{filings_parsed:2,filings_unavailable:1},
    insider_trades:[row,row,{...row,name:'Second',table:'derivative'},{...row,filing_url:source.replaceAll('000011','000012')}],
  };
  const {preview,result,ledger}=browser(async()=>Response.json({...sample,receipt_sha256:createHash('sha256').update(JSON.stringify(sample)).digest('hex')}));
  await preview.click();
  assert.match(result.children[0].textContent,/Partial/);
  assert.equal(ledger.hidden,false);
  assert.equal(ledger.children[1].id,'transactions');
  assert.equal(ledger.children[1].children[1].children[1].children.length,4);
  const [,a,b]=result.children[3].children;
  assert.equal(result.children[3].children.length,3);
  assert.equal(a.href,source);
  assert.notEqual(a.href,b.href);
  assert.match(a.textContent,/Owner.*Second/);
  assert.equal(a.children[0].textContent,'S × 2 · S (derivative) × 1');
  assert.equal(result.children[2].children[1].children[0].textContent,4);
  assert.equal(result.children[2].children[3].children[0].textContent,3);
  sample.insider_trades[0]={...row,filing_url:'https://example.com/'};
  await preview.click();
  assert.match(result.children[0].textContent,/Could not verify/);
  assert.equal(ledger.hidden,true);
  sample.insider_trades=[];
  await preview.click();
  assert.match(result.children[3].textContent,/No transaction rows/);
});

test('Low-screen quotes reveal the nearest edge, without moving a visible confirmation',async()=>{
  const {quote,price}=browser();
  await quote.click();
  assert.match(price.children[1].textContent,/HTTP 402 received\. No funds sent/);
  assert.deepEqual(price.scrolls,[['nearest','instant']]);
  price.box.bottom=820;
  await quote.click();
  assert.equal(price.scrolls.length,1);
});

test('Quote failures remain visible but scrolling away or changing issuer cancels auto-reveal',async()=>{
  const app=browser(async()=>Response.json({}, {status:503}));
  await app.quote.click();
  assert.match(app.price.children[0].textContent,/Quote unavailable/);
  assert.equal(app.price.scrolls.length,1);
  const pending=app.quote.click();
  app.window.scrollY+=140;
  await pending;
  assert.equal(app.price.scrolls.length,1);
  const stale=app.quote.click();
  app.tabs[1].click();
  await stale;
  assert.equal(app.price.children.length,0);
  assert.equal(app.price.scrolls.length,1);
});

test('Copy controls track issuer, expose manual selection on denial, and clear stale feedback',async()=>{
  const {copy,clipboard,tabs,selection,unsigned,command}=browser();
  assert.equal(copy.length,2);
  tabs[1].click();
  await copy[0].click();
  assert.match(clipboard.copied,/equity AAPL --free --json$/);
  assert.equal(clipboard.copied,command.textContent);
  assert.equal(copy[0].previousElementSibling.textContent,'Copied');
  clipboard.writeText=async()=>{throw Error('denied');};
  await copy[1].click();
  assert.equal(selection.text,unsigned.textContent);
  assert.match(selection.text,/quote insider-trades AAPL --json$/);
  assert.match(copy[1].previousElementSibling.textContent,/Copy manually/);
  const pending=copy[0].click();
  tabs[0].click();
  await pending;
  for(const b of copy) assert.equal(b.previousElementSibling.textContent,'');
});

test('Trial page ships clean footer links container, favicon, OG/Twitter/JSON-LD, high-contrast tokens and dark mode',()=>{
  assert.match(html,/<footer><span>Ultrathink Agent Decision Desk<\/span><div class="links"><a href="https:\/\/whatagentsbuy\.com\/s\/api\.eurocompliancestudio\.com\?utm_source=badge">What Agents Buy \(Grade A\) ↗<\/a><a href="https:\/\/glama\.ai\/mcp\/connectors\/io\.github\.ijgc1020\/ultrathink-api-gateway">Glama MCP connector ↗<\/a><a href="\/privacy">Privacy<\/a><a href="\/terms">Terms<\/a><a href="\/llms\.txt">\/llms\.txt<\/a><\/div><\/footer>/);
  for (const token of ['rel="icon" type="image/svg+xml"', 'property="og:title"', 'name="twitter:card"', 'type="application/ld+json"', 'id="ut-theme-init"', 'id="themeBtn"', 'html[data-theme="dark"]', '#597268', '#f5d36c']) {
    assert.ok(html.includes(token), 'Missing token on /benchmarks: ' + token);
  }
});
