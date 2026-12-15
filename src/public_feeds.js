import { runEdgeCached } from './edge_cache.js';
import { engineGoogleNews, enginePodcasts, FeedUnavailable, engineSecForm4, engineSubstack, filingThreshold } from './engines_core.js';
import { clampInt, parseCsv } from './utils.js';

// Only content selected entirely by the public feed coordinates is eligible.
// Never share a user URL with a path/query, an empty feed or an error.
async function publicRead(key, options, load, eligible = null) {
  const ttl = Math.min(180,Number(options?.cacheSeconds)||0);
  if (!key || ttl<=0) return load();
  const {data,cacheStatus} = await runEdgeCached(JSON.stringify(['feed-v1',ttl,...key]),ttl,async()=>{
    const rows = await load();
    const partial = !rows.length || !!rows.sourceIssues?.length || (eligible && !rows.every(eligible)) ||
      rows.some(r=>r.partial || r.error || r.blocked_ssrf);
    return {rows,partial,sourceIssues:rows.sourceIssues,fetched:new Date().toISOString()};
  },options.ctx);
  const rows = data.rows;
  if (data.sourceIssues) rows.sourceIssues = data.sourceIssues;
  if (!data.partial) rows.feed = {cache_status:cacheStatus, fetched_at:data.fetched, max_age_seconds:ttl};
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

export async function readFilings(args, options) {
  const limit = clampInt(args.limit,20,1,40);
  const minUsd = filingThreshold(args.minUsd);
  return publicRead(['form4',limit,minUsd], options, ()=>engineSecForm4({limit,minUsd}));
}

// Only these single public examples cross REST/MCP. Inspect raw parameters
// before applying defaults, splitting lists or clamping limits.
function sampleAllowed(input, options, fields, max) {
  if (!options?.anonymous || !options.cacheSeconds) return false;
  const rest = input instanceof URLSearchParams;
  const seen = new Set();
  for (const [key,value] of rest ? input : Object.entries(input)) {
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

export async function readNews(input, options) {
  const rest = input instanceof URLSearchParams;
  const values = rest ? input.getAll('q') : [];
  const example = rest && (!values.length || (values.length===1 && values[0]===''));
  const args = rest ? {
    queries: example ? 'NVIDIA' : values.join(','), when:input.get('when') ?? undefined,
    country:input.get('country') ?? undefined, lang:input.get('lang') ?? undefined,
    limit:clampInt(input.get('limit'),15,1,50),
  } : input;
  const {queries='NVIDIA',when='7d',country='US',lang='en',limit=15} = args;
  const shared = sampleAllowed(input,options,[rest?'q':'queries','when','country','lang','limit'],50) &&
    (queries==='NVIDIA' || queries==='commerce') && when==='7d' && country==='US' && lang==='en';
  try {
    const data = await publicRead(shared && ['news',queries,limit],options,()=>engineGoogleNews(args));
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
  return publicRead(key,options,()=>enginePodcasts(args),checkedPodcast);
}
