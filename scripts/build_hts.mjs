// Run with Node 22. Refresh only after reviewing the official release metadata.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { archiveURL, newestEdition } from '../src/usitc_release.js';

const dest = new URL('../assets/_internal/hts.json',import.meta.url);
const shardMetaDest = new URL('../assets/_internal/hts_meta.json',import.meta.url);
const shardDir = new URL('../assets/_internal/hts_ch/',import.meta.url);
const metaDest = new URL('../data/hts_meta.json',import.meta.url);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const BROWSER_HEADERS = {
  'user-agent': 'Mozilla/5.0 (compatible; EuroComplianceStudio-HTS-Check/1.0)',
  accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
};
async function get(url) {
  const response = await fetch(url, { redirect: 'error', headers: BROWSER_HEADERS, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, url);
  return Buffer.from(await response.arrayBuffer());
}

const [mode, acceptedHash] = process.argv.slice(2);
assert.ok(['--check','--write'].includes(mode),'Use --check or --write <reviewed SHA-256>');
const info = newestEdition((await get(archiveURL)).toString('utf8'));
assert.ok(info?.url,'Missing current edition or JSON download');
assert.ok(info.url.toLowerCase().includes(info.edition.toLowerCase().replace(' hts','').replaceAll(' ','_')), 'Edition / URL mismatch');
const raw = await get(info.url);
const sha256 = digest(raw);
console.log(info,sha256);
const rows = JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''));
assert.ok(rows.length>30000);
const codes = new Map();
for (const row of rows) {
  assert.equal(typeof row.htsno,'string');
  if (!row.htsno) continue;
  assert.match(row.htsno,/^\d{4}(?:\.\d{2}){0,3}$/);
  const code = row.htsno.replaceAll('.','');
  assert.ok(!codes.has(code),'Duplicate '+code);
  codes.set(code,row);
}

// Each chapter has its own sorted, newline-delimited index. Numeric lookups
// read one record. Structural headings describe products but carry no code.
// Repeated ancestor labels and rate bundles share one address in a text pool.
// String offsets are UTF-16 code units in both the builder and the Worker.
let pool = '';
const offsets = new Map();
function intern(text) {
  if (!offsets.has(text)) {
    offsets.set(text,pool.length);
    pool += text+'\n';
  }
  return offsets.get(text);
}
const chapters = {}, parents = [];
let previous = '', inherited = 0;
for (const row of rows) {
  const depth = Number(row.indent), code = row.htsno.replaceAll('.','');
  assert.ok(Number.isSafeInteger(depth) && depth>=0 && depth<30);
  const name = row.description.replace(/\s+/g,' ').trim();
  assert.ok(name);
  parents.length = Math.min(parents.length,depth);
  const context = parents.filter(Boolean).map(intern);
  parents[depth] = name;
  if (!code) continue;
  assert.ok(code>previous,'Unsorted '+code);
  previous = code;
  const key = code.slice(0,2);
  const ordinary = code.length===10 && key<'98';
  const rate = ordinary && !row.general.trim() ? codes.get(code.slice(0,8)) : row;
  if (ordinary) assert.ok(rate?.general.trim(),'Missing provision '+code);
  if (rate!==row) inherited++;
  const notes = [...new Set([...(rate.footnotes||[]),...(row.footnotes||[])].map(f=>f.value.trim()).filter(Boolean))];
  const tariff = [rate.general.trim(),rate.special.trim(),rate.other.trim(),notes,
    rate.additionalDuties || '', rate.quotaQuantity || ''];
  const details = [intern(JSON.stringify(tariff)),row.units,context,rate!==row];
  chapters[key] ??= [];
  chapters[key].push(code+'\t'+name+'\t'+JSON.stringify(details));
}
assert.ok(codes.size>28000 && inherited>10000 && Object.keys(chapters).length>=98);
for (const key of Object.keys(chapters)) chapters[key] = '\n'+chapters[key].join('\n')+'\n';
const chapterKeys = Object.keys(chapters).sort();
const data = { ...info, sha256, rowCount:rows.length, codeCount:codes.size, inherited, pool, chapters };
console.log({records:rows.length, codes:codes.size, inherited});
const metaBytes = JSON.stringify({ ...info, sha256, rowCount:rows.length, codeCount:codes.size, inherited }, null, 2) + '\n';
const shardMetaBytes = JSON.stringify({ ...info, sha256, rowCount:rows.length, codeCount:codes.size, inherited, chapters: chapterKeys, pool });
const bytes = JSON.stringify(data,null,1)+'\n';
if (mode==='--check') {
  assert.equal(digest(await readFile(dest)),digest(bytes),'Rebuild the reviewed index before release');
  assert.equal(digest(await readFile(metaDest)),digest(metaBytes),'Rebuild hts_meta.json before release');
  assert.equal(digest(await readFile(shardMetaDest)),digest(shardMetaBytes),'Rebuild assets/_internal/hts_meta.json before release');
  for (const ch of chapterKeys) {
    assert.equal(digest(await readFile(new URL(`${ch}.tsv`, shardDir))), digest(chapters[ch]), `Rebuild assets/_internal/hts_ch/${ch}.tsv before release`);
  }
} else {
  assert.equal(acceptedHash,sha256,'Check the new revision and digest first');
  await mkdir(shardDir, { recursive: true });
  const staging = new URL('./hts.json.tmp',dest);
  await writeFile(staging,bytes,{flag:'wx'});
  await rename(staging,dest);
  await writeFile(metaDest,metaBytes);
  await writeFile(shardMetaDest,shardMetaBytes);
  for (const ch of chapterKeys) {
    await writeFile(new URL(`${ch}.tsv`, shardDir), chapters[ch]);
  }
}
