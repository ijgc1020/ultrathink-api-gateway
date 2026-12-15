import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './src/index.js';
import { validateEinvoiceXml as invoice } from './src/engines_compliance.js';
import { convertAndRepairEudrInput as plots } from './src/reddit_gap_tools.js';
import { renderStudioHtml } from './src/studio_html.js';

const sample = renderStudioHtml('en','https://eurocompliancestudio.com').match(/<\?xml[^]*?<\/ubl:Invoice>/)[0];
const check = (path, init, env={}) => worker.fetch(new Request('https://api.eurocompliancestudio.com'+path, init),env,{});
const storefront = 'https://eurocompliancestudio.com';
test('canonical redirects preserve write methods and never publicly cache API requests', async () => {
  for (const path of ['/mcp', '/v1/compliance-validate?mode=einvoice', '/v1/hts-csv-audit']) {
    const req = new Request('https://www.eurocompliancestudio.com'+path, { method: 'POST', body: 'sample' });
    const response = await worker.fetch(req, {}, {});
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), storefront+path);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.equal(req.bodyUsed, false);
  }
  const read = await worker.fetch(new Request('https://www.eurocompliancestudio.com/v1/auth-check'), {}, {});
  assert.equal(read.status, 301);
  assert.match(read.headers.get('cache-control'), /no-store/);
  const head = await worker.fetch(new Request('http://eurocompliancestudio.com/de?a=1&a=2', {method:'HEAD'}), {}, {});
  assert.equal(head.status, 301);
  assert.equal(head.headers.get('location'), storefront+'/de?a=1&a=2');
  assert.match(head.headers.get('cache-control'), /no-store/);
  const home = await worker.fetch(new Request('http://eurocompliancestudio.com/de'), {}, {});
  assert.match(home.headers.get('cache-control'), /public/);
});
test('public Shopify referrals use the standalone landing page', async () => {
  for (const path of ['/en', '/llms.txt', '/llms-full.txt']) {
    const text = await (await check(path)).text();
    assert.ok(text.includes('https://app.eurocompliancestudio.com/'), path);
    assert.ok(!text.includes('https://app.eurocompliancestudio.com/app'), path);
  }
});
test('API-hosted pages identify the public website, leaving service discovery on the API host', async () => {
  for (const path of ['/de', '/integrations', '/privacy', '/ucp-validator', '/ucp-leaderboard']) {
    const page = await check(path);
    assert.equal(page.status, 200);
    assert.ok((await page.text()).includes('rel="canonical" href="'+storefront+path+'"'), path);
  }
  const service = await check('/');
  assert.equal((await service.json()).status, 'ok');
  const spec = await (await check('/openapi.json')).json();
  assert.equal(spec.servers[0].url, 'https://api.eurocompliancestudio.com');
});
test('sitemap advertises the installation guide without an invented global last-modified date', async () => {
  const xml = await (await check('/sitemap.xml')).text();
  assert.ok(xml.includes('<loc>'+storefront+'/integrations</loc>'));
  assert.doesNotMatch(xml, /<lastmod>2026-12-04<\/lastmod>/);
});
const due = '<cbc:PayableAmount currencyID="EUR">2380.00</cbc:PayableAmount>';
const prepaid = sample.replace(due, '<cbc:PrepaidAmount>2000.00</cbc:PrepaidAmount><cbc:PayableRoundingAmount>-0.01</cbc:PayableRoundingAmount><cbc:PayableAmount>379.99</cbc:PayableAmount>');
test('sample, prepayment and signed rounding separate gross and amount due', () => {
  const result = invoice(prepaid);
  assert(result.valid, result.errors);
  assert.equal(result.invoice.gross_total,2380);
  assert.equal(result.invoice.amount_due,379.99);
  assert(result.epc_girocode_payload.includes('EUR379.99'));
  assert(result.invoice_review_csv.includes('2380,00'));
  assert.equal(invoice(prepaid.replace('379.99','380.00')).valid,false);
});
test('paid in full and credit notes never yield payment instructions',()=>{
  const paid=invoice(sample.replace(due,'<cbc:PrepaidAmount>2380</cbc:PrepaidAmount><cbc:PayableAmount>0</cbc:PayableAmount>'));
  assert(paid.valid); assert.equal(paid.epc_girocode_payload,'');
  const credit=invoice(sample.replaceAll('ubl:Invoice','ubl:CreditNote'));
  assert(credit.valid); assert.equal(credit.epc_girocode_payload,''); assert(credit.invoice_review_csv.includes(';H;'));
});
for (const [label, body] of Object.entries({
  incomplete: sample.slice(0,-6),
  currency:sample.replace(due,due.replace('EUR','USD')),
  missingSubtotal: sample.replaceAll('TaxExclusiveAmount','LineExtensionAmount'),
  missingTotal: sample.replaceAll('TaxInclusiveAmount','Comment'),
  missingDue:sample.replace(due,''),
  duplicateDue:sample.replace(due,due+due),
  overpaid:sample.replace(due,'<cbc:PrepaidAmount>2381</cbc:PrepaidAmount><cbc:PayableAmount>-1</cbc:PayableAmount>'),
  reference:sample.replace('<cbc:ID>RE-2026-1048</cbc:ID>','<cac:OrderReference><cbc:ID>1</cbc:ID></cac:OrderReference>'),
  invalidDate:sample.replace('2026-12-01','2026-02-29'),
  invalidEntity:sample.replace('Nordic','&#1114112;'),
  fractionalCent:sample.replace('2000.00','2000.004'),
  brokenTotals:sample.replace('2000.00','2000.01'),
})) test('withhold exports for '+label,()=>{
  const result=invoice(body);
  assert.equal(result.valid,false); assert(!result.epc_girocode_payload);assert(!result.datev_extf_csv);assert(!result.invoice_review_csv);
});
test('partial batches keep a header and only include checked rows, oversized batches fail',async()=>{
  const batch=items=>check('/v1/compliance-batch',{method:'POST',headers:{'x-api-key':'fixture'},body:JSON.stringify({mode:'einvoice',items})},{GATEWAY_API_KEYS:'fixture'});
  const resp=await batch(['invalid',sample]);
  assert.match(resp.headers.get('cache-control'),/no-store/);
  const data=await resp.json();assert.equal(data.valid_count,1);
  assert.equal(data.combined_invoice_review_csv.split('\n').length,2);
  assert.equal((await batch(Array(26).fill('a'))).status,400);
});
test('invoice POST never publicly cacheable',async()=>{
  const r=await check('/v1/compliance-validate',{method:'POST',body:sample});
  assert.match(r.headers.get('cache-control'),/private, no-store/);
});
test('geography rejects incomplete input without dropping rows or filling omitted area',()=>{
  for (const text of ['lon,lat\n1,2\n3,','lon,lat\n'+('1,2\n'.repeat(501)),'<kml><innerBoundaryIs><coordinates>1,2 3,4 1,2</coordinates></innerBoundaryIs></kml>']) {
    assert.equal(plots(text).repaired_geojson,null);
  }
});
test('preserve precision, identity, winding, interior exclusions and total area on round-trip',()=>{
  const outer=[[0,0],[0,1],[1,1],[1,0]];
  const hole=[[.2,.2],[.8,.2],[.8,.8],[.2,.8]];
  const result = plots({type:'Feature',id:0,geometry:{type:'Polygon',coordinates:[outer,hole]}});
  const feature=result.repaired_geojson.features[0];
  assert.equal(feature.id,0);assert.equal(feature.geometry.coordinates.length,2);
  const next=plots(result.repaired_geojson); assert(next.valid_original);assert.equal(next.total_area_ha,result.total_area_ha);
  assert.equal(plots({type:'MultiPolygon',coordinates:[[outer],[outer]]}).repaired_geojson,null);
  assert.equal(plots({type:'Polygon',coordinates:[outer,[[.1,.1],[1.2,.1],[.6,.8]]]}).repaired_geojson,null);
});
test('point checks respect the strict four-hectare threshold and cattle exception',()=>{
  const point=(Area,commodity)=>plots({type:'Feature',properties:{Area,commodity},geometry:{type:'Point',coordinates:[-75.345678901,6.12345678]}});
  assert(point(4,'coffee').valid_original);
  assert.equal(point(4.1,'coffee').repaired_geojson,null);
  assert(point(5,'cattle').valid_original);
});
test('barcode search excludes partial identifiers and unrelated sources, distinguishes unavailable data',async()=>{
  const old=global.fetch;
  try {
    const urls=[];
    global.fetch=async u=>{urls.push(String(u));return Response.json({results:[
      {identification_produits:['1234567890123$lot A']},
      {identification_produits:['11234567890123$lot A','x$1234567890123']},
    ]})};
    const path='/v1/global-recalls?gtin=1234567890123';
    const r=await (await check(path)).json(); assert.equal(r.count,1);
    assert.equal(r.data[0].gtin,'1234567890123');assert.equal(urls.length,1);
    assert(decodeURIComponent(urls[0]).includes('identification_produits'));
    assert.equal((await check(path+'&source=US')).status,400);
    global.fetch=async()=>new Response('offline',{status:503});
    assert.equal((await check('/v1/global-recalls?gtin=12345678')).status,503);
  } finally { global.fetch=old; }
});

test('catalog prices, stock, and scores distinguish zero from unavailable evidence', async () => {
  const {engineShopify, engineSeoGeo}=await import('./src/engines_core.js');
  const old=global.fetch;
  try {
    global.fetch=async u=>String(u).includes('products.json') ? Response.json({products:[
      {id:1,variants:[{price:'0',currency:'EUR'}]},
      {id:2,variants:[{available:false}]},
      {id:3,variants:[{price:'12.99',currency:'USD',available:true}]},
    ]}) : new Response('<html></html>');
    const rows=await engineShopify({stores:['example.com']});
    assert.equal(rows[0].price_min,0);assert.equal(rows[0].price_min_usd,null);
    assert.equal(rows[0].in_stock,null);assert.equal(rows[1].in_stock,false);
    assert.equal(rows[1].price_max,null);assert.equal(rows[2].price_max_usd,12.99);
    global.fetch=async()=>new Response('Service unavailable',{status:503});
    assert((await engineShopify({stores:['example.org']}))[0].error);
    assert.equal((await engineSeoGeo({urls:['https://example.org']}))[0].seo_score,null);
  } finally { global.fetch=old; }
});

test('CSV handling preserves quoted rows, rejects incomplete exports and flags unknown formats',async()=>{
  const {auditAndSanitizeShopifyHtsCsv: review}=await import('./src/wave2_gap_tools.js');
  const complete=review('Title,Variant HS Code\n"Bag,\ncanvas",1234567890\n=2+2,1234567890');
  assert.equal(complete.rows_checked,2);
  assert(complete.sanitized_csv.includes("Bag,\ncanvas") && complete.sanitized_csv.includes("'=2+2"));
  for(const csv of ['Item,\n','Item,abc1234567890','"Item,1234','Item,1234567890\n'.repeat(2001)]){
    assert(!review('Title,Variant HS Code\n'+csv).valid);
  }
});

test('HTML date revalidation works when the edge omits an ETag, but a stale explicit tag takes precedence',async()=>{
  const response=await check('/en');
  const date=response.headers.get('last-modified');
  assert(Number.isFinite(Date.parse(date)));
  const conditional=await check('/en',{headers:{'if-modified-since':date}});
  assert.equal(conditional.status,304);
  assert.equal((await conditional.text()).length,0);
  assert.equal((await check('/en',{headers:{'if-modified-since':date,'if-none-match':'"old"'}})).status,200);
  assert.equal((await check('/en',{headers:{'if-modified-since':'invalid date'}})).status,200);
});

test('the storefront example checks the current Worker documents without invented network timing',async()=>{
  const result = await (await check('/v1/seo-geo-audit?url=https://eurocompliancestudio.com')).json();
  const row=result.data[0];
  assert.equal(row.source,'worker-render');
  assert.equal(row.ttfb_ms,null);
  assert.ok(row.has_sitemap && row.has_robots_txt && row.has_llms_txt);
  assert.ok(Number.isInteger(row.seo_score));
  assert.ok(renderStudioHtml('en','https://eurocompliancestudio.com',1,'/').includes('<title>'+row.title+'</title>'));
});

test('news and SEC feed denials cannot masquerade as empty result sets',async()=>{
  const saved=globalThis.fetch;
  try {
    for (const [path,code] of [['/v1/google-news?q=sample','GOOGLE_NEWS'],['/v1/sec-form4-buys?filings=3','SEC']]) {
      for (const status of [200,403,503]) {
        globalThis.fetch=async()=>new Response('unavailable',{status});
        const r=await check(path);
        assert.equal(r.status,503);
        assert.equal((await r.json()).code,code+'_UNAVAILABLE');
      }
      globalThis.fetch=async()=>new Response(code==='SEC'?'<feed></feed>':'<rss><channel></channel></rss>');
      const empty=await check(path);
      assert.equal(empty.status,200);
      assert.equal((await empty.json()).count,0);
    }
  } finally {globalThis.fetch=saved;}
});

test('a missing or incomplete news feed offers the same search without copying unrelated parameters', async () => {
  const saved=globalThis.fetch;
  try {
    const route='/v1/google-news?q=books%20%26%20crafts%23weekly&when=1d&country=ca&lang=fr&extra=private';
    for (const body of ['<rss><channel><item>', '<rss><channel><item></item></channel></rss>', 'unavailable']) {
      let rss;
      globalThis.fetch=async url=>{rss=new URL(url);return new Response(body,{status:body==='unavailable'?503:200});};
      const reply=await check(route);
      assert.equal(reply.status,503);
      assert.match(reply.headers.get('cache-control'),/no-store/);
      const result=await reply.json();
      assert.equal(result.data,undefined);
      const target=new URL(result.search_url);
      assert.equal(target.origin+target.pathname,'https://news.google.com/search');
      assert.equal(target.search,rss.search);
      assert.deepEqual(Object.fromEntries(target.searchParams),{q:'books & crafts#weekly when:1d',hl:'fr-CA',gl:'CA',ceid:'CA:fr'});
    }
    globalThis.fetch=async()=>new Response('<rss><channel><item><title>Sample</title><link>https://news.google.com/sample</link></item></channel></rss>');
    const result=await (await check(route)).json();
    assert.equal(result.search_url,undefined);
    assert.equal(result.data[0].title,'Sample');
  } finally { globalThis.fetch=saved; }
});

test('arbitrary SEC limits use supported feed sizes, count unique filings and read each archive once', async () => {
  const saved = globalThis.fetch;
  const received = [];
  const path = '/Archives/edgar/data/';
  const id = '0000112233-26-000123';
  const index = cik => path+cik+'/'+id.replaceAll('-','')+'/'+id+'-index.htm';
  const entry = ref => '<entry><link rel="alternate" href="'+ref+'"/></entry>';
  const feed = '<feed>'+entry('https://www.sec.gov'+index(100))+entry(index(101))+'</feed>';
  const tx = '<nonDerivativeTransaction><transactionCode>P</transactionCode><transactionShares><value>250</value></transactionShares><transactionPricePerShare><value>120</value></transactionPricePerShare></nonDerivativeTransaction>';
  const document = '<SEC-DOCUMENT><XML><ownershipDocument><issuerTradingSymbol>EXAMPLE</issuerTradingSymbol>'+tx+'</ownershipDocument></XML></SEC-DOCUMENT>';
  try {
    globalThis.fetch=async url=>{
      const u=new URL(url);
      assert.equal(u.origin,'https://www.sec.gov');
      received.push(u);
      return new Response(u.pathname.startsWith('/cgi-bin/')?feed:document);
    };
    const r=await check('/v1/sec-form4-buys?min_usd=25000&filings=25');
    assert.equal(r.status,200);
    assert.equal(received[0].searchParams.get('count'),'40');
    assert.equal(received.length,2);
    assert.equal(received[1].pathname,index(100).replace('-index.htm','.txt'));
    const body=await r.json();
    assert.equal(body.count,1);
    assert.equal(body.data[0].total_usd,30000);
    assert.equal(body.data[0].filing_url,'https://www.sec.gov'+index(100));
    assert.equal(body.data[0].transaction_date,'');
  } finally { globalThis.fetch=saved; }
});

test('SEC feed and filing truncation are failures, never empty results', async () => {
  const saved=globalThis.fetch;
  try {
    for(const feed of ['<feed><entry></entry></feed>', '<feed><entry>', '<feed><entry><link href="/Archives/edgar/data/1/000011223326000123/0000112233-26-000123-index.htm"/></entry></feed>']){
      globalThis.fetch=async url=>new Response(url.includes('browse-edgar')?feed:'<ownershipDocument><periodOfReport>2026-12-01');
      const r=await check('/v1/sec-form4-buys?filings=1');
      assert.equal(r.status,503);
      assert.equal((await r.json()).code,'SEC_UNAVAILABLE');
      assert.match(r.headers.get('cache-control'),/no-store/);
    }
  } finally { globalThis.fetch=saved; }
});
