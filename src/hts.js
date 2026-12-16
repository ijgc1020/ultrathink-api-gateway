import meta from '../data/hts_meta.json' with { type:'json' };
import { archiveURL } from './usitc_release.js';
import { fetchText } from './utils.js';

const {edition, published, url, sha256} = meta;
// The Data.gov identifier is stable across the 2025 -> 2026 title change.
const catalog = 'https://catalog.data.gov/dataset/harmonized-tariff-schedule-of-the-united-states-2025';
const reference = { edition, published, url, sha256, archive:archiveURL, catalog, live:false };
const HOUR = 3600000;
let observed;
let cachedIndex = null;
let loadingIndex = null;

async function readIndexPayload(assets) {
  if (assets && typeof assets.fetch === 'function') {
    const res = await assets.fetch(new Request('https://assets.invalid/_internal/hts.json'));
    if (!res.ok) throw Object.assign(new Error('Published HTS schedule asset unavailable.'), { statusCode: 503 });
    return res.json();
  }
  if (typeof process !== 'undefined' && process.versions?.node) {
    const fsMod = 'node:' + 'fs/promises';
    const { readFile } = await import(fsMod);
    const raw = await readFile(new URL('../assets/_internal/hts.json', import.meta.url), 'utf8');
    return JSON.parse(raw);
  }
  throw Object.assign(new Error('Published HTS schedule asset binding unavailable.'), { statusCode: 503 });
}

async function loadIndex(assets) {
  if (cachedIndex) return cachedIndex;
  if (!loadingIndex) {
    loadingIndex = readIndexPayload(assets).then(data => {
      if (!data?.chapters || typeof data.pool !== 'string') {
        throw Object.assign(new Error('Published HTS schedule asset malformed.'), { statusCode: 503 });
      }
      cachedIndex = {
        chapters: data.chapters,
        chapterKeys: Object.keys(data.chapters).sort(),
        pool: data.pool,
      };
      return cachedIndex;
    }).finally(() => {
      loadingIndex = null;
    });
  }
  return loadingIndex;
}

export function clearHtsIndexCache() {
  cachedIndex = null;
  loadingIndex = null;
}

export function catalogStatus(html,now) {
  const json = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)<\/script>/i)?.[1];
  const date = html.match(/Catalog Last Checked:\s*<strong>([A-Za-z]+ \d{1,2}, \d{4}) at /)?.[1];
  const checked = Date.parse(date+' UTC');
  if (!json || !Number.isFinite(checked) || checked>now || checked<Date.parse(published+'T00:00:00Z') || now-checked>=14*24*HOUR) return null;
  let doc;
  try { doc = JSON.parse(json); } catch { return null; }
  const year = edition.slice(0,4);
  if (doc?.identifier!=='https://hts.usitc.gov/' || doc.name!=='Harmonized Tariff Schedule of the United States ('+year+')' ||
      doc.publisher?.name!=='Office of Tariff Affairs and Trade Agreements' ||
      new Date(now).getUTCFullYear()!==Number(year) || !Array.isArray(doc.distribution)) return null;
  let revision = 0, found = false;
  for (const file of doc.distribution) {
    const link = file?.contentUrl;
    if (typeof link!=='string' || !link.startsWith('https://www.usitc.gov/sites/default/files/tata/hts/hts_'+year+'_')) return null;
    if (link===url && file.encodingFormat==='application/json') found = true;
    const seq = link.match(/_revision_(\d+)_/);
    if (seq) revision = Math.max(revision,Number(seq[1]));
    else if (!link.includes('_basic_edition_')) return null;
  }
  if (!found) return null;
  return {latest_edition:year+' HTS '+(revision ? 'Revision '+revision : 'Basic Edition'),
    catalog_updated:new Date(checked).toISOString().slice(0,10)};
}

// The published schedule is a dated reference. A missing, stale, or newer
// catalog disables automatic estimates. No search or shipment data is sent.
async function schedule() {
  if (observed?.until > Date.now()) return observed.info;
  const res = await fetchText(catalog, {maxBytes:850000, cfCacheTtl:900, timeoutMs:4200,
    retries:0, requireFull200:true, redirect:'manual'});
  const latest = res.ok && catalogStatus(res.text,Date.now());
  const status = !latest ? 'unconfirmed' : latest.latest_edition===edition ? 'confirmed' : 'superseded';
  const info = {...reference, status, ...latest, checked_at:new Date().toISOString()};
  if (latest) {
    const expires = Date.parse(latest.catalog_updated+'T00:00:00Z')+14*24*HOUR;
    const rollover = Date.UTC(Number(edition.slice(0,4))+1,0,1);
    observed = { info, until:Math.min(Date.now()+HOUR, expires, rollover) };
  }
  return info;
}

function pooled(pool, offset) {
  return pool.slice(offset,pool.indexOf('\n',offset));
}
function unpack(pool, chunk, start, schedule, suggestion) {
  const [digits,description,fields] = chunk.slice(start,chunk.indexOf('\n',start)).split('\t');
  const [rate,units,parents,inherited] = JSON.parse(fields);
  const [general,special,other,footnotes,additional,quota] = JSON.parse(pooled(pool, rate));
  const code = digits.replace(/(\d{4})(\d{2})?(\d{2})?(\d{2})?/, (_, ...parts) => parts.slice(0,4).filter(Boolean).join('.'));
  return { jurisdiction:'US_USITC', hts_code:code, description, classification_path:parents.map(o => pooled(pool, o)),
    general_duty:general, special_duty:special, column2_duty:other, units, footnotes,
    rate_provision:inherited ? code.slice(0,-3) : code, additional_duties:additional, quota_quantity:quota,
    has_section_301_ch99_note:footnotes.some(text => /\b99\d\d\.|chapter 99|section 301/i.test(text)),
    ...(suggestion ? { match_type:'suggestion' } : {}), schedule:{...schedule} };
}

export async function lookupPublished(keyword,limit,assets) {
  if (!keyword?.trim() || /[\x00-\x1f\x7f]/.test(keyword)) throw new TypeError('Invalid search term');
  const [{ chapters, chapterKeys, pool }, info] = await Promise.all([loadIndex(assets), schedule()]);
  const rows = [];
  rows.schedule = {...info};
  const suggestion = /^laptops?$/i.test(keyword);
  const prefix = suggestion ? '847130' : keyword.replace(/[. ]/g,'');
  if (/^\d+$/.test(prefix)) {
    const chunk = chapters[prefix.slice(0,2)];
    if (!chunk || prefix.length > 10) return rows;
    let at = 0;
    while (rows.length<limit && (at=chunk.indexOf('\n'+prefix,at))>=0) {
      rows.push(unpack(pool,chunk,++at,info,suggestion));
    }
    return rows;
  }
  // Only descriptions are searchable. Never match a rate, a reference in a
  // footnote or a number internal to the packed data.
  const term = new RegExp(keyword.replace(/[.*+?^$()|[\]\\]/g,'\\$&'),'ig');
  for (const chapter of chapterKeys) {
    const chunk = chapters[chapter];
    let hit;
    term.lastIndex = 0;
    while ((hit=term.exec(chunk))) {
      const start = chunk.lastIndexOf('\n',hit.index)+1;
      const desc = chunk.indexOf('\t',start)+1;
      if (hit.index>=desc && hit.index+hit[0].length<=chunk.indexOf('\t',desc)) {
        rows.push(unpack(pool,chunk,start,info,false));
        if (rows.length===limit) return rows;
      }
      term.lastIndex = chunk.indexOf('\n',start);
    }
  }
  return rows;
}
