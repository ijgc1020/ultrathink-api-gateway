import { runEdgeCached } from './edge_cache.js';
import { engineSecForm4, engineSubstack, filingThreshold } from './engines_core.js';
import { clampInt } from './utils.js';

// Only content selected entirely by the public feed coordinates is eligible.
// Never share a user URL with a path/query, an empty feed or an error.
async function publicRead(key, options, load) {
  const ttl = Math.min(180,Number(options?.cacheSeconds)||0);
  if (!key || ttl<=0) return load();
  const {data,cacheStatus} = await runEdgeCached(JSON.stringify(['feed-v1',ttl,...key]),ttl,async()=>{
    const rows = await load();
    const partial = !rows.length || !!rows.sourceIssues?.length || rows.some(r=>r.partial || r.error || r.blocked_ssrf);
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
