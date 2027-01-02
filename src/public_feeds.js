import { validNewsWindow } from './news.js';
import { validWindowHit } from './sec_window.js';
import { runEdgeCached } from './edge_cache.js';
import { engineGoogleNews, enginePodcasts, FeedUnavailable, scanPurchases, engineSubstack, filingThreshold } from './engines_core.js';
import { clampInt, parseCsv } from './utils.js';

const FREE_FEED_STALE_IF_ERROR_SEC = 86400;

// Only content selected entirely by the public feed coordinates is eligible.
// Never share a user URL with a path/query, an empty feed or an error.
async function publicRead(key, options, load, eligible = null, acceptRegional = null) {
  const ttl = Math.min(180,Number(options?.cacheSeconds)||0);
  if (!key || ttl<=0) return load();
  const {data,cacheStatus,stale,fetchedAt} = await runEdgeCached(
    JSON.stringify(['feed-v1',ttl,...key]),
    ttl,
    async()=>{
      const rows = await load();
      const partial = !rows.length || !!rows.stale || !!rows.sourceIssues?.length || (eligible && !rows.every(eligible)) ||
        rows.some(r=>r.partial || r.error || r.blocked_ssrf);
      const stamp = rows.fetchedAt || new Date(Date.now()).toISOString();
      return {
        rows,
        partial,
        sourceIssues: rows.sourceIssues,
        fetched: stamp,
        ...(rows.stale ? { stale: true, fetched_at: stamp } : {}),
      };
    },
    options.ctx,
    acceptRegional,
    { staleIfErrorSec: FREE_FEED_STALE_IF_ERROR_SEC },
  );
  const rows = data.rows;
  if (data.sourceIssues) rows.sourceIssues = data.sourceIssues;
  if (stale || cacheStatus === 'STALE-IF-ERROR' || rows.stale || data.stale) {
    const stamp = fetchedAt || data.fetched_at || rows.fetchedAt || data.fetched || new Date(Date.now()).toISOString();
    rows.stale = true;
    rows.fetchedAt = stamp;
    rows.feed = { cache_status: 'STALE-IF-ERROR', fetched_at: stamp, max_age_seconds: 30, stale: true };
  } else if (!data.partial) {
    rows.feed = { cache_status: cacheStatus, fetched_at: data.fetched, max_age_seconds: ttl };
  }
  return rows;
}

export function readNewsletter(args, options) {
  // Keep empty and malformed entries for validation instead of dropping them
  // or silently substituting the example newsletter.
  const {publications = 'https://www.lennysnewsletter.com'} = args;
  const limit = clampInt(args.limit,10,1,30);
  const pub = Array.isArray(publications) ? (publications.length===1 ? publications[0] : null) : publications;
  const onePublicSite = typeof pub==='string' && pub.length<=256 &&
    /^(?:https:\/\/)?(?:[a-z\d-]+\.)+[a-z]{2,63}\/?$/i.test(pub);
  if (!onePublicSite) return engineSubstack({publications,limit});
  const site = 'https://'+pub.toLowerCase().replace(/^https:\/\//,'').replace(/\/$/,'');
  return publicRead(['newsletter',site,limit],options,()=>engineSubstack({publications:[site],limit}));
}

export async function readFilings(input,options) {
  const rest=input instanceof URLSearchParams;
  const bad=()=>{ throw Object.assign(new Error('Use filings (1–40) and min_usd in REST, or numeric limit and minUsd in MCP. Supply each once.'),{statusCode:400}); };
  const fields=rest ? ['filings','min_usd'] : ['limit','minUsd'];
  const seen=new Set();
  for (const key of rest ? input.keys() : Object.keys(input)) {
    if (!fields.includes(key) || seen.has(key)) bad();
    seen.add(key);
  }
  const rawLimit=rest ? input.get('filings') ?? '20' : input.limit;
  const threshold=rest ? input.get('min_usd') ?? '10000' : input.minUsd;
  if (rest ? !/^[1-9]\d?$/.test(rawLimit) :
      (rawLimit!==undefined && !Number.isInteger(rawLimit)) ||
      (threshold!==undefined && typeof threshold!=='number')) bad();
  const limit=Number(rawLimit ?? 20);
  if (limit<1 || limit>40) bad();
  const minUsd=filingThreshold(threshold);
  const ttl=options?.anonymous ? Math.min(180, Number(options.cacheSeconds)||0) : 0;
  // The scan is independent of the dollar threshold. Filter the complete
  // validated observation per caller, never a previously filtered response.
  const {data,cacheStatus,stale,fetchedAt}=await runEdgeCached(
    JSON.stringify(['sec-scan-v2',ttl,limit]),
    ttl,
    async()=>{
      const signal={stopped:false};
      try { return await scanPurchases(limit,signal); }
      finally { signal.stopped=true; }
    },
    options?.ctx,
    hit=>validWindowHit(hit,limit),
    ttl > 0 ? { staleIfErrorSec: FREE_FEED_STALE_IF_ERROR_SEC } : null,
  );
  const rows=data.rows.filter(row=>row.total_usd>=minUsd);
  rows.scan={...data.scan,min_usd:minUsd,below_threshold:data.rows.length-rows.length};
  if (stale || cacheStatus === 'STALE-IF-ERROR') {
    const stamp = fetchedAt || data.fetched_at || data.scan?.checked_at || new Date(Date.now()).toISOString();
    rows.stale = true;
    rows.fetchedAt = stamp;
    rows.feed = { cache_status: 'STALE-IF-ERROR', fetched_at: stamp, max_age_seconds: 30, stale: true };
  } else if (ttl>0 && !data.partial && rows.length) {
    rows.feed={cache_status:cacheStatus,fetched_at:data.scan.checked_at,max_age_seconds:ttl};
  }
  return rows;
}

// Only these single public examples cross REST/MCP. Inspect raw parameters
// before applying defaults, splitting lists or clamping limits.
function sampleAllowed(input, options, fields, max) {
  if (!options?.anonymous || !(Number(options.cacheSeconds) > 0)) return false;
  const rest = input instanceof URLSearchParams;
  const seen = new Set();
  for (const [key,value] of rest ? input : Object.entries(input)) {
    if (rest && /^(?:utm_|fbclid$)/i.test(key)) continue;
    if (!fields.includes(key) || seen.has(key)) return false;
    seen.add(key);
    if (key==='limit') {
      if (rest ? !/^[1-9][0-9]?$/.test(value) : !Number.isInteger(value)) return false;
      // n8n sends 20 even for podcasts, which are capped at 15.
      if (value<1 || (value>max && Number(value)!==20)) return false;
    }
  }
  return true;
}

const newsFields = ['when','country','lang','limit'];

export async function readNews(input, options) {
  const rest = input instanceof URLSearchParams;
  const values = rest ? input.getAll('q') : [];
  const example = rest ? !values.length || (values.length===1 && values[0]==='') : !Object.hasOwn(input,'queries');
  if (!rest && !example && typeof input.queries!=='string') {
    throw Object.assign(new Error('Supply queries as a comma-separated string.'),{statusCode:400});
  }
  const fields = [rest ? 'q' : 'queries', ...newsFields];
  // An unrecognized search must never turn into a successful sample.
  // Keep explicit REST searches with unrelated tracking fields private, while ignoring harmless utm_*/fbclid.
  for (const key of rest ? input.keys() : Object.keys(input)) {
    if (rest && /^(?:utm_|fbclid$)/i.test(key)) continue;
    const extra = !fields.includes(key);
    if (extra && (!rest || example || /^(q|query|queries|keywords|search)$/i.test(key))) {
      throw Object.assign(new Error(rest ? 'Use q for news searches. Omit it only for the NVIDIA example.'
        : 'Use queries for news searches. Omit it only for the NVIDIA example.'),{statusCode:400});
    }
    if (rest && !extra && key!=='q' && input.getAll(key).length>1) {
      throw Object.assign(new Error('Supply each news option once. Only q may repeat.'),{statusCode:400});
    }
  }
  const rawLimit = rest ? input.get('limit') : input.limit;
  if (rest ? rawLimit!==null && !/^(?:[1-9]\d?|100)$/.test(rawLimit) :
      rawLimit!==undefined && (!Number.isInteger(rawLimit) || rawLimit<1 || rawLimit>100)) {
    throw Object.assign(new Error('Use an integer limit from 1 to 100. At most 50 articles are available.'),{statusCode:400});
  }
  const args = rest ? {
    queries: example ? 'NVIDIA' : values.join(','), when:input.get('when') ?? undefined,
    country:input.get('country') ?? undefined, lang:input.get('lang') ?? undefined,
    limit:clampInt(rawLimit,15,1,50),
  } : input;
  const rawQueries = args.queries ?? 'NVIDIA';
  const queriesLow = typeof rawQueries === 'string' ? rawQueries.trim().toLowerCase() : '';
  const queries = queriesLow === 'nvidia' ? 'NVIDIA' : queriesLow === 'commerce' ? 'commerce' : rawQueries;
  const normArgs = queries === rawQueries ? args : { ...args, queries };
  const {when='7d',country='US',lang='en'} = normArgs;
  const shared = sampleAllowed(input,options,fields,50) &&
    (queries==='NVIDIA' || queries==='commerce') && when==='7d' && country==='US' && lang==='en';
  try {
    let data;
    if (shared) {
      // The upstream RSS URL is independent of limit. Validate the whole
      // response once and slice an isolated view for each REST/MCP caller.
      const window = await publicRead(['news-v2',queries],options,
        ()=>engineGoogleNews({...normArgs,limit:50,shared:true}),null,
        (hit,isStale)=>validNewsWindow(hit,queries,options.cacheSeconds,isStale ? Math.min(options.cacheSeconds,180) + FREE_FEED_STALE_IF_ERROR_SEC : null));
      data = window.slice(0,clampInt(rawLimit,15,1,50));
      if (window.feed) data.feed = window.feed;
      if (window.stale) { data.stale = true; data.fetchedAt = window.fetchedAt; }
    } else {
      data = await engineGoogleNews(normArgs);
    }
    if (example) data.exampleQuery='NVIDIA';
    return data;
  } catch (err) {
    // A single failed upstream request can have both default and explicit readers.
    if (!example || !(err instanceof FeedUnavailable)) throw err;
    const failure = new FeedUnavailable(err.source,err.status,err.searchUrl,err.sourceIssues);
    failure.exampleQuery='NVIDIA';
    throw failure;
  }
}

function checkedPodcast(row) {
  if (row.feed_status!=='checked') return false;
  try {
    const u = new URL(row.feed_url);
    return u.protocol==='https:' && !u.username && !u.password && !/[?#]/.test(row.feed_url);
  } catch { return false; }
}

export function readPodcasts(input, options) {
  const rest = input instanceof URLSearchParams;
  const raw = rest ? (input.get('keywords') || input.get('q') || 'SaaS founders') :
    (input.keywords===undefined ? 'SaaS founders' : input.keywords);
  const args = rest ? { keywords: parseCsv(raw), limit:clampInt(input.get('limit'),6,1,15) } : input;
  const shared = sampleAllowed(input,options,rest?['keywords','q','limit']:['keywords','limit'],15) &&
    !(rest && input.has('q') && input.has('keywords')) && (raw==='SaaS founders' || raw==='SaaS');
  const key = shared && ['podcasts',raw,clampInt(args.limit,6,1,15)];
  return publicRead(key,options,()=>enginePodcasts({...args,shared,ctx:options?.ctx || null}),checkedPodcast);
}
