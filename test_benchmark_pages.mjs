import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/index.js';
import bundled from './data/ucp.json' with {type:'json'};
import { refreshBenchmark } from './src/ucp_top100_data.js';
import { renderCompareOgSvg } from './src/viral_agentic.js';

const site='https://eurocompliancestudio.com';
const stamp=bundled.meta.measured_at_utc;
const date=stamp.slice(0,10);
const route='/ucp-leaderboard';
const htmlRows=html=>[...html.matchAll(/<tr data-ucp=[\s\S]*?<\/tr>/g)].map(m=>m[0]);
const rowFor=(html,domain)=>htmlRows(html).find(row=>row.includes('<small>'+domain+'</small>'));
const times=(s,fragment)=>s.split(fragment).length-1;
async function get(path,accept='text/html') {
  const response=await worker.fetch(new Request(site+path,{headers:{accept}}),{},{});
  assert.equal(response.status,200,path);
  return response.text();
}

test('dated HTML displays only measured scores and separates unresolved probes from negatives',async ()=>{
  const page=await get(route);
  const rows=htmlRows(page);
  assert.equal(rows.length,100);
  assert.ok(page.includes('datetime="'+stamp+'"'));
  assert.ok(page.includes('53/100</strong> across 95 complete checks'));
  assert.ok(page.includes('UCP not detected (76)'));
  assert.ok(page.includes('UCP detected (19)'));
  assert.ok(page.includes('Incomplete (5)'));
  assert.equal(times(page,'class="bar-wrap"'),95);
  assert.equal(times(page,'data-ucp="unknown"'),5);
  for (const r of bundled.rows) {
    const row=rowFor(page,r.domain);
    assert.ok(row,r.domain);
    assert.equal(times(row,'Unavailable'),r.unavailable.length);
    assert.equal(row.includes('Unranked'),r.partial);
    if (r.partial) {
      assert.doesNotMatch(row,/bar-wrap|<td>#|Not detected|None detected|\/100/);
    } else {
      assert.ok(row.includes('>'+r.score+'/100<'));
      assert.ok(row.includes('data-ucp="'+r.has_ucp+'"'));
    }
  }
  assert.match(rowFor(page,'asos.com'),/data-eu="true" data-uk="true"/);
  assert.match(rowFor(page,'gymshark.com'),/data-eu="false" data-uk="true"/);
  assert.match(rowFor(page,'adyen.com'),/data-eu="true" data-uk="false"/);
  for (const script of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(script[1]);
});

test('Dataset, FAQ, Markdown, feed and comparison cards represent the same snapshot',async ()=>{
  const page=await get(route);
  const schemas=[...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  const dataset=schemas.find(s=>s['@type']==='Dataset');
  assert.equal(dataset.dateModified,date);
  assert.equal(dataset.temporalCoverage,date);
  assert.ok(dataset.description.includes('5 unknown') && dataset.description.includes('95 complete'));
  assert.ok(dataset.distribution[0].contentUrl.endsWith('/v1/ucp-leaderboard'));
  const faq=schemas.find(s=>s['@type']==='FAQPage');
  assert.ok(faq.mainEntity.every(q=>q.acceptedAnswer.text.includes('5') && q.acceptedAnswer.text.includes('unavailable')));
  const md=await get(route,'text/markdown');
  assert.ok(md.includes(stamp) && md.includes('53/100 across 95 complete checks'));
  assert.equal(times(md,'5 unknown'),4);
  const lines=md.split('\n').filter(line=>/^\| (?:#\d+|—) \|/.test(line));
  assert.equal(lines.length,100);
  assert.equal(lines.filter(line=>line.includes('Unranked')).length,5);
  for (const line of lines.filter(x=>x.includes('Unranked'))) assert.equal(times(line,'Unavailable'),4);
  const feed=await get('/feed.xml','application/atom+xml');
  const first=feed.split('</entry>')[0];
  assert.equal(times(first,'<updated>'+stamp+'</updated>'),2);
  assert.ok(first.includes(date) && first.includes('5 unknown'));
  const svg=renderCompareOgSvg('asos.com','allbirds.com');
  assert.ok(svg.includes('Incomplete checks') && svg.includes('100/100') && svg.includes(date));
  assert.ok(renderCompareOgSvg('asos.com','allbirds.com',0).includes('Provided score'));
  assert.ok(renderCompareOgSvg('sample.example.com','asos.com').includes('No snapshot'));
  for (const doc of [dataset.description,JSON.stringify(faq),md,first,svg]) {
    assert.doesNotMatch(doc,/\blive\b|null\/100|undefined|NaN|Measured live/i);
  }
});

test('a new validated snapshot refreshes cached pages and preserves signals from a partly observed brand',async t=>{
  const before=await get(route);
  const next=structuredClone(bundled);
  const now=Date.parse(stamp)+7*86400000;
  const newStamp=new Date(now).toISOString().replace('.000Z','Z');
  next.meta.measured_at_utc=newStamp;
  const row=next.rows.find(r=>r.domain==='asos.com');
  Object.assign(row,{has_ucp:true,ucp_version:'updated-test',has_llms_txt:false,blocked_ai_bots:[],unavailable:['a2a']});
  Object.assign(next.meta.coverage,{ucp:96,llms_txt:96,robots:96});
  next.meta.ucp_adopted_count++;
  next.meta.ucp_adopted_pct++;
  t.mock.method(globalThis,'fetch',async()=>Response.json(next));
  await refreshBenchmark({waitUntil(){}},now);
  const after=await get(route);
  assert.ok(before.includes(stamp) && !after.includes(stamp) && after.includes(newStamp));
  assert.ok(after.includes('20/100 · 4 unknown') && after.includes('2/100 · 5 unknown'));
  const changed=rowFor(after,row.domain);
  assert.ok(changed.includes('Unranked') && changed.includes('data-ucp="true"'));
  assert.ok(changed.includes('updated-test') && changed.includes('Not detected') && changed.includes('None detected'));
  assert.equal(times(changed,'Unavailable'),1);
  assert.ok(after.includes('ucp_geo_benchmark_'+newStamp.slice(0,10)+'.csv'));
  const md=await get(route,'text/markdown');
  assert.ok(md.includes(newStamp) && md.includes('Unranked | Detected (updated-test) | Not detected | Unavailable | None detected'));
  assert.ok((await get('/feed.xml','application/atom+xml')).includes(newStamp));
  assert.ok(renderCompareOgSvg(row.domain,'allbirds.com').includes(newStamp.slice(0,10)));
});

test('leaderboard client dlCsv reconstructs exact 14-column CSV from table rows without duplicating payload', async () => {
  const { runInNewContext } = await import('node:vm');
  const page = await get(route);
  // Ensure the 17.7 KB embedded CSV blob is gone
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const mainScript = scripts.at(-1);
  assert.ok(mainScript.length < 13000 && !mainScript.includes('allbirds.com'), `Expected lean leaderboard script without embedded CSV, got ${mainScript.length} bytes`);

  const stripTags = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const parseCell = tdHtml => {
    const b = tdHtml.match(/<b>([\s\S]*?)<\/b>/)?.[1];
    const small = tdHtml.match(/<small>([\s\S]*?)<\/small>/)?.[1];
    const barSpan = tdHtml.match(/<div class="bar-wrap"><span>([\s\S]*?)<\/span>/)?.[1];
    const st = tdHtml.match(/<span class="([^"]*st[^"]*)">/)?.[1];
    const firstText = stripTags(tdHtml.replace(/<small>[\s\S]*?<\/small>/, ''));
    return {
      textContent: stripTags(tdHtml),
      firstChild: { textContent: firstText },
      querySelector(sel) {
        if (sel === 'b') return b != null ? { textContent: stripTags(b) } : null;
        if (sel === 'small') return small != null ? { textContent: stripTags(small) } : null;
        if (sel === '.bar-wrap span') return barSpan != null ? { textContent: stripTags(barSpan) } : null;
        if (sel === '.st') return st != null ? { classList: { contains: c => st.split(/\s+/).includes(c) } } : null;
        return null;
      },
    };
  };
  const trNodes = htmlRows(page).map(trHtml => {
    const attrs = Object.fromEntries([...trHtml.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
    const cells = [...trHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => parseCell(m[1]));
    return { dataset: attrs, cells, hidden: false };
  });
  let captured = null;
  const stubEl = () => ({
    addEventListener() {}, setAttribute() {}, removeAttribute() {}, focus() {},
    querySelector: () => null, querySelectorAll: () => [],
    classList: { add() {}, remove() {}, toggle() {} },
    dataset: {}, value: '', textContent: '', hidden: false,
  });
  const ctx = {
    document: {
      querySelectorAll: sel => (sel === '#tb tr' ? trNodes : []),
      getElementById: stubEl,
      addEventListener() {},
      documentElement: { dataset: {} },
    },
    window: { addEventListener() {}, matchMedia: () => ({ matches: false }) },
    navigator: {},
    __capture: (content, mime, name) => { captured = { content, mime, name }; },
  };
  runInNewContext(mainScript + '\ndlBlob = __capture; dlCsv();', ctx);
  assert.ok(captured && captured.mime === 'text/csv;charset=utf-8');
  const lines = captured.content.trimEnd().split('\r\n');
  assert.equal(lines[0], 'brand,domain,sector,region,score,has_ucp,ucp_version,has_llms_txt,blocked_ai_bots,has_a2a,robots_checked,partial,unavailable,measured_at_utc');
  assert.equal(lines.length, 101);
  assert.ok(lines.some(l => l.includes('"Allbirds","allbirds.com"') && l.includes('"100","true","2026-08-25","true","","false","true","false",""')));
  assert.ok(lines.some(l => l.includes('"Best Buy","bestbuy.com"') && l.includes('"","","","false","true","ucp, llms.txt, robots.txt, a2a"')));
});
