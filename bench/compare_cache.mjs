// Local benchmark. One batch per cold key. No upstream calls or real payments.
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = process.argv[2] || '.';
const { clearL1EdgeCache, runEdgeCached } = await import(pathToFileURL(resolve(root,'src/edge_cache.js')));
const response = { data: Array.from({length:30}, (_,i) => ({ i, text:'sample'.repeat(30) })) };
const report = { node: process.version, bytes: Buffer.byteLength(JSON.stringify(response)), groups: [] };
for (const concurrent of [1, 8, 128]) {
  const timings = [];
  let reads = 0, shared = 0;
  const rounds = 9;
  for (let i=0; i<rounds; i++) {
    clearL1EdgeCache();
    const start = performance.now();
    const out = await Promise.all(Array.from({length:concurrent},() => runEdgeCached('public:fixture', 90, async () => {
      reads++;
      await new Promise(done => setTimeout(done, 8));
      return structuredClone(response);
    })));
    timings.push(performance.now()-start);
    shared += out.filter(x => x.cacheStatus==='COALESCED').length;
    out[0].data.data[0].text = 'changed';
    if (out.length>1) assert.notEqual(out[1].data.data[0].text,'changed');
    assert.notEqual((await runEdgeCached('public:fixture',90,async()=>assert.fail())).data.data[0].text,'changed');
  }
  timings.sort((a,b)=>a-b);
  report.groups.push({ concurrent, rounds, reads, shared, batchMedianMs:+timings[4].toFixed(3), batchMaxMs:+timings[8].toFixed(3) });
}
const start = performance.now();
for (let i=0;i<2000;i++) await runEdgeCached('public:fixture',90,async()=>assert.fail());
report.warmUsPerRead=+(1000*(performance.now()-start)/2000).toFixed(3);
console.log(JSON.stringify(report,null,2));
