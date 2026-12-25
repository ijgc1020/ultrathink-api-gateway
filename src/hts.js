import meta from '../data/hts_meta.json' with { type:'json' };
import { archiveURL, newestEdition, newestReststopEdition, releaseListURL } from './usitc_release.js';
import { fetchText, foldAsciiLower, hasAsciiControl } from './utils.js';

const {edition, published, url, sha256} = meta;
const EDITION_RE = /^(\d{4}) HTS (?:Revision \d+|Basic Edition)$/;
// The Data.gov identifier is stable across the 2025 -> 2026 title change.
const catalog = 'https://catalog.data.gov/dataset/harmonized-tariff-schedule-of-the-united-states-2025';
const reference = { edition, published, url, sha256, archive:archiveURL, catalog, live:false };
const HOUR = 3600000;
let observed;
let cachedIndex = null;

async function readIndexPayload(assets) {
  if (assets && typeof assets.fetch === 'function') {
    const res = await assets.fetch(new Request('https://assets.invalid/_internal/hts.json'));
    if (!res.ok) {
      res.body?.cancel?.().catch(() => {});
      throw Object.assign(new Error('Published HTS schedule asset unavailable.'), { statusCode: 503 });
    }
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
  const data = await readIndexPayload(assets);
  if (!data?.chapters || typeof data.pool !== 'string') {
    throw Object.assign(new Error('Published HTS schedule asset malformed.'), { statusCode: 503 });
  }
  const chapterKeys = Object.keys(data.chapters).sort();
  // Lazy per-chapter ASCII-lowercase cache: numeric HTS lookups never lowercase all 98 chapters.
  const chaptersLower = Object.create(null);
  cachedIndex = {
    chapters: data.chapters,
    chaptersLower,
    chapterKeys,
    pool: data.pool,
  };
  return cachedIndex;
}

export function clearHtsIndexCache() {
  cachedIndex = null;
}

export function clearHtsScheduleCache() {
  observed = undefined;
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
// catalog disables automatic estimates. When Data.gov harvest lags past 14 days
// or crosses into a new calendar year before USITC publishes the next year's
// Basic Edition, fall back to the authoritative USITC reststop API & archive list.
async function schedule() {
  const now = Date.now();
  if (observed && now >= observed.at && observed.until > now) return observed.info;
  const res = await fetchText(catalog, {maxBytes:850000, cfCacheTtl:900, timeoutMs:4200,
    retries:0, requireFull200:true, redirect:'manual'});
  let doneAt = Date.now();
  let latest = res.ok && catalogStatus(res.text, doneAt);
  const year = edition.slice(0, 4);
  const editionYear = Number(year);
  let fallbackErr = null;
  if (!latest && new Date(doneAt).getUTCFullYear() >= editionYear) {
    // Avoid cfCacheTtl + requireFull200 compressed Content-Length mismatch in workerd on gzipped Akamai origins,
    // while keeping requireComplete: true so truncated/overflowed bodies are never accepted.
    const rest = await fetchText(releaseListURL, {
      maxBytes: 256000, timeoutMs: 4200, requireComplete: true,
      headers: {
        'user-agent': 'EuroComplianceStudio-HTS-Check/1.0',
        accept: 'application/json',
        'accept-encoding': 'identity',
      },
      retries: 0, redirect: 'manual',
    });
    doneAt = Date.now();
    const restOk = rest.ok && !rest.capped && rest.status === 200 && !rest.headers?.has('content-range') && rest.headers?.get('cf-mitigated') !== 'challenge';
    let restAuthoritativeJson = false;
    if (restOk) {
      try { const parsed = JSON.parse(rest.text); restAuthoritativeJson = Array.isArray(parsed) && parsed.length > 0; } catch {}
    }
    const apiPrimary = new Date(doneAt).getUTCFullYear() >= editionYear && restOk && newestReststopEdition(rest.text, doneAt);
    const apiEdMatch = typeof apiPrimary?.edition === 'string' && EDITION_RE.exec(apiPrimary.edition);
    if (apiPrimary && apiEdMatch && Number(apiEdMatch[1]) >= editionYear) {
      if (apiPrimary.edition !== edition || apiPrimary.published === published) {
        latest = {
          latest_edition: apiPrimary.edition,
          catalog_updated: new Date(doneAt).toISOString().slice(0, 10),
          verified_via: 'usitc_reststop',
        };
      }
    } else {
      fallbackErr = `reststop:${rest.status || 0}:${rest.error || (restAuthoritativeJson ? 'rejected_by_validator' : '')}`;
    }
    // Fail closed if official reststop API returned a valid non-empty JSON array that our validator rejected
    // (never let a lagging HTML archive page override an authoritative API rejection).
    if (!latest && !restAuthoritativeJson && rest.status !== 503 && rest.status !== 0 && new Date(doneAt).getUTCFullYear() >= editionYear) {
      const arch = await fetchText(archiveURL, {
        maxBytes: 512000, timeoutMs: 4200, requireComplete: true,
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; EuroComplianceStudio-HTS-Check/1.0)',
          accept: 'text/html',
          'accept-encoding': 'identity',
        },
        retries: 0, redirect: 'manual',
      });
      doneAt = Date.now();
      const archOk = arch.ok && !arch.capped && arch.status === 200 && !arch.headers?.has('content-range') && arch.headers?.get('cf-mitigated') !== 'challenge';
      const primary = new Date(doneAt).getUTCFullYear() >= editionYear && archOk && newestEdition(arch.text);
      const archEdMatch = typeof primary?.edition === 'string' && EDITION_RE.exec(primary.edition);
      if (primary && archEdMatch && Number(archEdMatch[1]) >= editionYear) {
        if (primary.edition !== edition || primary.url === url) {
          latest = {
            latest_edition: primary.edition,
            catalog_updated: new Date(doneAt).toISOString().slice(0, 10),
            verified_via: 'usitc_archive',
          };
        }
      } else {
        fallbackErr = `${fallbackErr || 'datagov_stale'}|archive:${arch.status || 0}:${arch.error || ''}`;
      }
    }
  }
  const status = !latest ? 'unconfirmed' : latest.latest_edition===edition ? 'confirmed' : 'superseded';
  if (status === 'unconfirmed' && fallbackErr) {
    console.error(JSON.stringify({ ts: new Date(doneAt).toISOString(), level: 'error', path: '/v1/tariff-hts-lookup', code: 'HTS_UNCONFIRMED', source: 'hts_schedule', error: fallbackErr.slice(0, 220) }));
  }
  const info = { ...reference, status, ...latest, checked_at: new Date(doneAt).toISOString() };
  if (latest) {
    const expires = Date.parse(latest.catalog_updated+'T00:00:00Z')+14*24*HOUR;
    // Re-check at the next UTC New Year boundary (never in the past once we cross Jan 1).
    const nextRollover = Date.UTC(new Date(doneAt).getUTCFullYear() + 1, 0, 1);
    observed = { info, at: doneAt, until: Math.min(doneAt + HOUR, expires, nextRollover) };
  } else {
    observed = { info, at:doneAt, until:doneAt+60_000 };
  }
  return info;
}

function pooled(pool, offset) {
  return pool.slice(offset,pool.indexOf('\n',offset));
}
function unpack(pool, chunk, start, schedule, suggestion) {
  const end = chunk.indexOf('\n',start);
  const [digits,description,fields] = (end < 0 ? chunk.slice(start) : chunk.slice(start,end)).split('\t');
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
  if (!keyword?.trim() || hasAsciiControl(keyword)) throw new TypeError('Invalid search term');
  const [{ chapters, chaptersLower, chapterKeys, pool }, info] = await Promise.all([loadIndex(assets), schedule()]);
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
  const needle = foldAsciiLower(keyword);
  for (const chapter of chapterKeys) {
    const chunk = chapters[chapter];
    const low = chaptersLower[chapter] ?? (chaptersLower[chapter] = foldAsciiLower(chunk));
    let pos = 0;
    while ((pos = low.indexOf(needle, pos)) >= 0) {
      const start = low.lastIndexOf('\n', pos) + 1;
      const desc = low.indexOf('\t', start) + 1;
      if (desc > 0 && pos < desc) { pos = desc; continue; }
      const descEnd = desc > 0 ? low.indexOf('\t', desc) : -1;
      if (desc > 0 && descEnd > desc && pos >= desc && pos + needle.length <= descEnd) {
        rows.push(unpack(pool, chunk, start, info, false));
        if (rows.length === limit) return rows;
      }
      const nl = low.indexOf('\n', start);
      if (nl < 0) break;
      pos = nl + 1;
    }
  }
  return rows;
}
