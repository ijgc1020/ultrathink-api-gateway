import release from '../server.json' with { type: 'json' };
import { purchaseFiling } from './sec_submission.js';
import { decodeAtom, filingWindow } from './sec_window.js';
/** Core pure-HTTP intelligence engines (10 endpoints — parallel mapConcurrent, SSRF-hardened, streaming-capped). */

import {
  clampInt, completeJson, completeRecord, createConcurrencyGate, encodeUtf8, extractEmailsSafe, extractFirstTagBodyLinear, fetchJson, fetchText,
  foldAsciiLower, forEachOpenTag, hasAsciiControl, hasText, isValidLlmsTxt, mapConcurrent, parseBlockedAiBots, parseRetryAfterMs, readTagAttr, safeFetchJson, safeFetchText, toStringArray, validPage as validPageBase,
} from './utils.js';
import { runEdgeCached } from './edge_cache.js';
import { articleUrl, readNewsItems, readPodcastContact, sourceIssue } from './news.js';

const TECH_SIGNATURES = [
  ['Cloudflare', /cloudflare/i], ['Stripe', /js\.stripe\.com|stripe\.com/i], ['Shopify', /cdn\.shopify\.com/i],
  ['Next.js', /_next\/static/i], ['React', /react-dom|__REACT/i], ['HubSpot', /hs-scripts\.com|hubspot/i],
  ['Klaviyo', /klaviyo/i], ['Intercom', /widget\.intercom\.io/i], ['Segment', /cdn\.segment\.com/i],
  ['Google Analytics', /googletagmanager\.com|gtag\(/i], ['PostHog', /posthog/i], ['Tailwind CSS', /tailwind/i],
  ['WordPress', /wp-content\//i], ['Webflow', /webflow/i], ['Sentry', /sentry\.io/i],
];

const SHOPIFY_APPS = [
  ['Klaviyo', /klaviyo/i], ['Recharge', /recharge/i], ['Yotpo', /yotpo/i],
  ['Judge.me', /judge\.me/i], ['Gorgias', /gorgias/i], ['Attentive', /attentive/i], ['Loox', /loox/i],
];

const cleanDomain = (raw) => String(raw || '').replace(/^https?:\/\//i, '').split(/[/?#]/)[0].trim();

const incompletePage = r => r.headers?.has('content-range') || r.headers?.get('cf-mitigated') === 'challenge';
const invalidInput = message => Object.assign(new Error(message), { statusCode: 400 });
// These APIs sometimes omit the total. When supplied it must agree with the first page.
const validPage = (rows, total) => validPageBase(rows, total, true);

function atsBoard(raw) {
  const [provider, slug, extra] = raw.includes(':') ? raw.split(':') : ['greenhouse', raw];
  const prov = provider.trim().toLowerCase(), name = slug.trim();
  if (!['greenhouse', 'ashby', 'lever'].includes(prov) || extra !== undefined ||
      !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(name) || name.includes('..')) {
    throw invalidInput('Use a Greenhouse, Ashby or Lever company slug, for example greenhouse:stripe.');
  }
  const path = encodeURIComponent(name);
  const url = prov === 'greenhouse' ? `https://boards-api.greenhouse.io/v1/boards/${path}/jobs`
    : prov === 'ashby' ? `https://api.ashbyhq.com/posting-api/job-board/${path}`
    : `https://api.lever.co/v0/postings/${path}?mode=json`;
  return { prov, slug: name, id: `${prov}:${name}`, url };
}

function atsJob({ prov, slug }, job) {
  const identity = { ats_provider: prov, company_slug: slug, job_id: String(job.id ?? '') };
  if (prov === 'greenhouse') return {
    ...identity, title: job.title, department: job.departments?.[0]?.name || '', location: job.location?.name || '',
    is_remote: /remote/i.test(job.location?.name || ''), published_at: job.updated_at || '', apply_url: job.absolute_url || '',
  };
  if (prov === 'ashby') return {
    ...identity, title: job.title, department: job.department || job.team || '', location: job.location || '',
    is_remote: job.isRemote === true || /remote/i.test(job.location || ''), published_at: job.publishedAt || '',
    apply_url: job.jobUrl || job.applyUrl || '',
  };
  const date = new Date(job.createdAt);
  return {
    ...identity, title: job.text, department: job.categories?.team || job.categories?.department || '',
    location: job.categories?.location || '', is_remote: /remote/i.test(job.categories?.location || job.workplaceType || ''),
    published_at: job.createdAt != null && Number.isFinite(date.getTime()) ? date.toISOString() : '',
    apply_url: job.hostedUrl || job.applyUrl || '',
  };
}

/** 1. Direct ATS open jobs. Keep board coverage independent of job filters and the result limit. */
export async function engineAtsJobs({ companies = ['greenhouse:stripe', 'ashby:linear'], keywords = [], remoteOnly = false, limit = 20 }) {
  const safeLimit = clampInt(limit, 20, 1, 100);
  const names = toStringArray(companies, ['greenhouse:stripe', 'ashby:linear']);
  if (!names.length || names.length > 10) throw invalidInput('Select between one and ten company boards.');
  const boards = names.map(atsBoard);
  const kws = toStringArray(keywords, []).map(k => k.toLowerCase());
  const batches = await mapConcurrent(boards, 5, async board => {
    const r = await fetchJson(board.url, { cfCacheTtl: 120 });
    const jobs = board.prov === 'lever' ? r.data : r.data?.jobs;
    if (!completeJson(r) || !validPage(jobs, r.data?.meta?.total) ||
        jobs.some(job => !completeRecord(job) || !hasText(board.prov === 'lever' ? job.text : job.title))) {
      return { id: board.id, status: r.status };
    }
    const rows = jobs.map(job => atsJob(board, job)).filter(job =>
      (!remoteOnly || job.is_remote) && (!kws.length || kws.some(k => job.title.toLowerCase().includes(k))));
    return { id: board.id, rows };
  });
  const checked = batches.filter(batch => Array.isArray(batch.rows));
  if (!checked.length) throw new FeedUnavailable('ATS', batches[0].status);
  const out = checked.flatMap(batch => batch.rows).slice(0, safeLimit);
  if (checked.length !== batches.length) {
    out.coverage = {
      checked: checked.map(batch => batch.id),
      unavailable: batches.filter(batch => !Array.isArray(batch.rows)).map(batch => batch.id),
    };
  }
  return out;
}

export class FeedUnavailable extends Error {
  constructor(source, status, searchUrl, issues) {
    const label = source === 'GOOGLE_NEWS' ? 'Google News' : source === 'SUBSTACK' ? 'Substack' : source;
    // A batch retry is appropriate only if every source gave an explicit delay.
    const wait = issues?.length && issues.every(issue => issue.retry_after_seconds)
      ? Math.max(...issues.map(issue => issue.retry_after_seconds)) : undefined;
    let guidance = issues?.[0]?.guidance || 'Please retry later.';
    if (issues?.length > 1) {
      guidance = wait ? 'Wait at least ' + wait + ' seconds before retrying the batch.'
        : 'Stop automatic retries. Check source_issues for guidance on each input.';
    }
    super(label + ' feed unavailable. ' + guidance + (searchUrl ? ' Open the search in your browser.' : ''));
    this.source = source;
    this.status = status;
    this.searchUrl = searchUrl;
    if (issues?.length) this.sourceIssues = issues;
    if (wait) this.retryAfterSeconds = wait;
  }
}

/** 2. Technical SEO & AI-Search (llms.txt / GEO) 0-100 auditor — parallel 1-wave aux fetches. */
export async function engineSeoGeo({ urls = ['https://apify.com'], checkAux = true }, renderLocal) {
  const list = toStringArray(urls, ['https://apify.com']).slice(0, 5);
  // Gate outbound sockets <= 4 to stay safely below Cloudflare Workers' 6-connection cap.
  const gate = createConcurrencyGate(4);
  return mapConcurrent(list, 4, async (raw) => {
    const t0 = Date.now();
    const local = renderLocal?.(raw);
    const fetchAuxFiles = (o) => Promise.all([
      gate(() => safeFetchText(`${o}/robots.txt`, { timeoutMs: 5000, maxBytes: 65_536 })),
      gate(() => safeFetchText(`${o}/llms.txt`, { timeoutMs: 5000, maxBytes: 65_536 })),
      gate(() => safeFetchText(`${o}/sitemap.xml`, { timeoutMs: 5000, maxBytes: 65_536 })),
    ]);
    // Always prioritize the primary HTML page fetch ahead of auxiliary discovery files.
    const page = local?.page || await gate(() => safeFetchText(raw, { maxBytes: 512_000 }));
    const ttfb = Date.now() - t0;
    if (page.blocked_ssrf) {
      return { url: String(raw), http_status: 400, blocked_ssrf: true, error: page.error, seo_score: 0, ai_geo_score: 0, issues: [page.error] };
    }
    if (page.status !== 200 || incompletePage(page) || !hasText(page.text)) {
      const error = 'The storefront did not return a readable page.';
      return { url:String(raw), http_status:page.status || 0, error, seo_score:null, ai_geo_score:null, issues:[error] };
    }
    let origin = '';
    try { origin = new URL(page.url).origin; }
    catch { return { url: String(raw), http_status: 400, error: 'Invalid URL', seo_score: 0, ai_geo_score: 0, issues: ['Invalid URL'] }; }
    const html = page.text || '';
    const htmlLow = foldAsciiLower(html);
    const title = extractFirstTagBodyLinear(html, htmlLow, 'title').replace(/\s+/g, ' ').trim();
    let metaDesc = '';
    let foundMetaDesc = false;
    let hasViewport = false;
    forEachOpenTag(html, 'meta', (tag) => {
      const name = readTagAttr(tag, 'name', true)?.toLowerCase();
      if (!foundMetaDesc && name === 'description') {
        const content = readTagAttr(tag, 'content', true);
        if (content !== null) { metaDesc = content.trim(); foundMetaDesc = true; }
      } else if (!hasViewport && name === 'viewport') {
        hasViewport = true;
      }
      if (foundMetaDesc && hasViewport) return false;
    }, htmlLow);
    let canonical = '';
    forEachOpenTag(html, 'link', (tag) => {
      if (readTagAttr(tag, 'rel', true)?.toLowerCase() === 'canonical') {
        const href = readTagAttr(tag, 'href', true);
        if (href !== null) { canonical = href.trim(); return false; }
      }
    }, htmlLow);
    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    const ogTags = (html.match(/property=["']og:/gi) || []).length;
    const jsonLdTypes = [...new Set([...html.matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map((m) => m[1]))];

    let hasRobots = null, hasSitemap = null, hasLlms = null, blockedAiBots = [];
    const unavailable = [];
    if (checkAux) {
      const [rob, llms, sm] = local?.files || await fetchAuxFiles(origin);
      // Only a completed check can establish absence. A denial is different from a missing file.
      const observed = (res, file, valid) => {
        if (!incompletePage(res)) {
          if (res.status === 200) return valid(res);
          if ([404, 410].includes(res.status)) return false;
        }
        unavailable.push(file);
        return null;
      };
      hasRobots = observed(rob, 'robots.txt', r => /^\s*(?:user-agent|sitemap)\s*:/im.test(r.text));
      if (hasRobots) blockedAiBots = parseBlockedAiBots(rob.text);
      const announced = hasRobots && /^\s*sitemap:\s*https?:\/\/\S+/im.test(rob.text);
      hasSitemap = announced || observed(sm, 'sitemap.xml', r => /<(?:urlset|sitemapindex)\b/i.test(r.text));
      if (hasSitemap === false && hasRobots === null) hasSitemap = null;
      hasLlms = observed(llms, 'llms.txt', isValidLlmsTxt);
    }
    const issues = [];
    let seo = 100;
    const checks = [
      [!title, 15, 'Missing <title> tag'], [!metaDesc, 12, 'Missing meta description'],
      [h1Count === 0, 12, 'Missing primary <h1>'], [!canonical, 8, 'Missing rel="canonical"'],
      [!hasViewport, 8, 'Missing viewport meta'], [ogTags < 2, 5, 'Incomplete OpenGraph tags'],
      [hasSitemap === false, 5, 'No XML sitemap found'],
    ];
    for (const [bad, pen, msg] of checks) if (bad) { seo -= pen; issues.push(msg); }
    const geo = 40 + (hasLlms ? 25 : 0) + (jsonLdTypes.length ? 20 : 0) + (html.length > 4000 ? 15 : 0) - Math.min(30, blockedAiBots.length * 10);
    if (hasLlms === false) issues.push('Missing /llms.txt for AI-Search (GEO)');
    if (!jsonLdTypes.length) issues.push('Missing JSON-LD structured data');
    if (blockedAiBots.length) issues.push(`robots.txt blocks AI bots: ${blockedAiBots.join(', ')}`);
    return {
      url: page.url, final_url: page.url, http_status: page.status, ttfb_ms: local ? null : ttfb,
      source: local ? 'worker-render' : 'http', auxiliary_checks_requested: checkAux,
      partial: unavailable.length > 0, unavailable,
      seo_score_range: [Math.max(0, seo - (hasSitemap === null ? 5 : 0)), seo],
      ai_geo_score_range: [Math.max(0, geo - (hasRobots === null ? 30 : 0)), Math.min(100, geo + (hasLlms === null ? 25 : 0))],
      seo_score: Math.max(0, Math.min(100, seo)), ai_geo_score: Math.max(0, Math.min(100, geo)),
      title, title_len: title.length, meta_description_len: metaDesc.length, h1_count: h1Count, canonical,
      has_viewport: hasViewport, open_graph_tags: ogTags, json_ld_types: jsonLdTypes,
      has_robots_txt: hasRobots, has_sitemap: hasSitemap, has_llms_txt: hasLlms, blocked_ai_bots: blockedAiBots, issues,
    };
  });
}

/** 3. Google News RSS. Treat each query as a separate coverage obligation. */
export async function engineGoogleNews({ queries = ['NVIDIA'], when = '7d', country, lang = 'en', limit = 15, shared = false }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const list = typeof queries === 'string' ? queries.split(',') : queries;
  if (!Array.isArray(list) || !list.length || list.length > 5 ||
      list.some(q => typeof q !== 'string' || !q.trim() || q.length > 512 || hasAsciiControl(q))) {
    throw invalidInput('Supply one to five nonempty news queries, up to 512 characters each.');
  }
  const inputs = list.map(q => q.trim());
  const names = [...new Set(inputs)];
  const locale = typeof lang === 'string' && /^([a-z]{2,3})(?:-([a-z]{4}))?(?:-([a-z]{2}))?$/i.exec(lang.trim());
  if (!locale) throw invalidInput('Use a language code such as en or fr-CA.');
  const region = locale[3]?.toUpperCase();
  const cc = country === undefined ? region || 'US' : typeof country === 'string' && country.trim().toUpperCase();
  if (!cc || !/^[A-Z]{2}$/.test(cc) || (region && region !== cc)) throw invalidInput('Use a two-letter country matching your language edition.');
  const lg = locale[1].toLowerCase() + (locale[2] ? '-' + locale[2][0].toUpperCase() + locale[2].slice(1).toLowerCase() : '');
  const wh = typeof when === 'string' && when.trim().toLowerCase();
  if (!wh || !/^(?:any|[1-9]\d{0,3}[hd])$/.test(wh)) throw invalidInput('Use a news window such as 12h, 7d or any.');
  const batches = await mapConcurrent(names, 5, async query => {
    const q = wh === 'any' ? query : query + ' when:' + wh;
    const params = new URLSearchParams({ q, hl: lg + '-' + cc, gl: cc, ceid: cc + ':' + lg });
    const r = await fetchText('https://news.google.com/rss/search?' + params, {
      maxBytes: 1_500_000, timeoutMs: 5500, totalTimeoutMs: 9500, retries: 1, retryStatuses: [0, 502, 504], redirect: 'manual', requireFull200: true, allowDecompressedLength: true,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; UltrathinkEdge/4.13; +https://eurocompliancestudio.com/integrations#help)',
        accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.8',
      },
      ...(shared === true ? { cfCacheTtl: 180 } : {}),
    });
    const type = r.headers?.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (r.ok && (!type || /^(?:text\/(?:plain|xml)|application\/(?:xml|rss\+xml))$/.test(type))) {
      try { return { query, rows: readNewsItems(r.text, safeLimit) }; }
      catch { /* A malformed feed is unavailable, even if the first matching article looked valid. */ }
    }
    return { query, issue:sourceIssue('GOOGLE_NEWS',inputs.indexOf(query),r), searchUrl:'https://news.google.com/search?' + params };
  });
  const checked = batches.filter(b => b.rows);
  const issues = batches.filter(b => b.issue).map(b => b.issue);
  if (!checked.length) throw new FeedUnavailable('GOOGLE_NEWS', issues[0].upstream_status, batches[0].searchUrl, issues);
  const out = [], seen = new Set();
  // Round-robin keeps one busy source from monopolizing a multi-query limit.
  for (let i = 0; i < safeLimit && out.length < safeLimit; i++) {
    for (const { query, rows } of checked) {
      const it = rows[i];
      if (!it || seen.has(it.link)) continue;
      seen.add(it.link);
      out.push({ query, title: it.title, source_name: it.source, source_url: it.sourceUrl,
        published_utc: it.pubDate, google_news_url: it.link });
      if (out.length === safeLimit) break;
    }
  }
  if (names.length > 1) out.coverage = {
    checked: checked.map(b => b.query),
    unavailable: batches.filter(b => !b.rows).map(b => b.query),
  };
  if (issues.length) out.sourceIssues = issues;
  return out;
}

/** 4. B2B domain email, social, and tech-stack extractor (SSRF-safe, parallel). */
export async function engineEnrichDomain({ domains = ['apify.com'] }) {
  return mapConcurrent(toStringArray(domains, ['apify.com']).slice(0, 5), 5, async (raw) => {
    const dom = cleanDomain(raw);
    const r = await safeFetchText(`https://${dom}`, { maxBytes: 512_000 });
    if (r.blocked_ssrf) {
      return { domain: dom, url: r.url, status: 'blocked_ssrf', blocked_ssrf: true, error: r.error, dns_resolves: false, emails: [], email_count: 0, linkedin: '', twitter_x: '', tech_stack: [] };
    }
    if (r.status !== 200 || incompletePage(r) || !hasText(r.text) || /\bjson\b/i.test(r.headers?.get('content-type') || '')) {
      // Do not extract contact details or technology signatures from an upstream error page.
      return {
        domain: dom, url: r.url, status: r.status === 200 ? 'unreadable' : 'http_' + r.status,
        http_status: r.status, dns_resolves: r.status > 0 ? true : null,
        error: 'Website unavailable for domain enrichment.', partial: true,
        emails: [], email_count: null, linkedin: '', twitter_x: '', tech_stack: [],
      };
    }
    const html = r.text;
    const emails = extractEmailsSafe(html, 10);
    return {
      domain: dom, url: r.url, status: r.ok ? 'ok' : `http_${r.status}`, dns_resolves: r.status > 0,
      emails, email_count: emails.length,
      linkedin: html.match(/https?:\/\/(?:www\.)?linkedin\.com\/company\/[A-Za-z0-9_-]+/i)?.[0] || '',
      twitter_x: html.match(/https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/[A-Za-z0-9_]+/i)?.[0] || '',
      tech_stack: TECH_SIGNATURES.filter(([, re]) => re.test(html)).map(([name]) => name),
    };
  });
}

// Apple's view data is structured JSON. Ratings, escaped text and field order vary by storefront.
export function appReviewRows(text, appId, country) {
  const src = String(text || '');
  const low = foldAsciiLower(src);
  let raw = '';
  forEachOpenTag(src, 'script', (tag, _lt, gt) => {
    if (readTagAttr(tag, 'id', true)?.toLowerCase() !== 'serialized-server-data') return;
    let cPos = gt + 1;
    while (cPos < src.length) {
      const closeLt = low.indexOf('</script', cPos);
      if (closeLt === -1) return false;
      const after = low[closeLt + 8];
      if (after === '>' || after === ' ' || after === '\t' || after === '\n' || after === '\r') {
        raw = src.slice(gt + 1, closeLt);
        return false;
      }
      cPos = closeLt + 8;
    }
    return false;
  }, low);
  if (!raw) throw new FeedUnavailable('APP_STORE', 200);
  let data;
  try { data = JSON.parse(raw); } catch { throw new FeedUnavailable('APP_STORE', 200); }
  const stack = [data], rows = [], seen = new Set();
  while (stack.length && rows.length < 20) {
    const entry = stack.pop();
    if (!entry || typeof entry !== 'object') continue;
    if (entry.$kind === 'Review' && entry.id) {
      const rating = Number(entry.rating), title = String(entry.title || ''), content = String(entry.contents || '');
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || (!content && !title) || seen.has(entry.id)) continue;
      seen.add(entry.id);
      const tags = [];
      if (/crash|bug|freeze|broken/i.test(content)) tags.push('bug_crash');
      if (/paywall|subscription|price|expensive/i.test(content)) tags.push('pricing_paywall');
      rows.push({ app_id: appId, country, rating, title, content, signal_tags: tags });
      continue;
    }
    const values = Object.values(entry);
    for (let i = values.length - 1; i >= 0; --i) if (values[i] && typeof values[i] === 'object') stack.push(values[i]);
  }
  if (!rows.length) throw new FeedUnavailable('APP_STORE', 200);
  return rows;
}

export async function engineAppStore({ appIds = ['1232780281'], countries = ['us'] }) {
  const pairs = [];
  for (const id of toStringArray(appIds, ['1232780281']).slice(0, 3)) {
    for (const cc of toStringArray(countries, ['us']).slice(0, 2)) {
      if (!/^\d{1,16}$/.test(id) || !/^[a-z]{2}$/i.test(cc)) {
        throw Object.assign(new Error('Use numeric App Store IDs and two-letter storefront codes.'), { statusCode: 400 });
      }
      pairs.push([id, cc.toLowerCase()]);
    }
  }
  const batches = await mapConcurrent(pairs, 4, async ([id, cc]) => {
    const r = await fetchText('https://apps.apple.com/' + cc + '/app/id' + id + '?see-all=reviews', { maxBytes: 1_500_000, cfCacheTtl: 300 });
    if (r.status !== 200 || incompletePage(r)) throw new FeedUnavailable('APP_STORE', r.status);
    return appReviewRows(r.text, id, cc);
  });
  return batches.flat();
}

/** 6. Apple Podcasts host email & RSS extractor — parallel + bounded RSS header read. */
function completePodcastRecord(record) {
  return completeRecord(record) &&
    ['ok','complete','success'].every(key=>!(key in record) || record[key]===true) &&
    ['isPartial','partial','truncated','incomplete','hasMore','has_more'].every(key=>!(key in record) || record[key]===false);
}

function isCleanPublicFeedUrl(feedUrl) {
  if (typeof feedUrl !== 'string' || !feedUrl) return false;
  try {
    const u = new URL(feedUrl);
    return u.protocol === 'https:' && !u.username && !u.password && !/[?#]/.test(feedUrl);
  } catch { return false; }
}

async function fetchPodcastBatch(kws, safeLimit, shared) {
  const searchResults = await mapConcurrent(kws, 3, async (kw) => {
    const r = await fetchJson(`https://itunes.apple.com/search?media=podcast&limit=${safeLimit}&term=${encodeURIComponent(kw)}`, {
      requireFull200: true,
      retries: 1,
      ...(shared === true ? { cfCacheTtl: 180 } : {}),
    });
    if (completeJson(r) && completePodcastRecord(r.data) && validPage(r.data.results, r.data.resultCount) &&
        !r.data.results.some(p => !completePodcastRecord(p) || !hasText(p.collectionName))) {
      return r.data.results.slice(0, safeLimit).map((p) => ({ kw, p }));
    }
    if (r.status === 429 || r.status === 503) {
      const fy = await fetchJson(`https://api.fyyd.de/0.2/search/podcast?title=${encodeURIComponent(kw)}&count=${safeLimit}`, {
        requireFull200: true,
        timeoutMs: 5500,
        retries: 0,
        redirect: 'manual',
        ...(shared === true ? { cfCacheTtl: 180 } : {}),
      });
      if (fy.ok && completePodcastRecord(fy.data) && fy.data?.status === 1 && Array.isArray(fy.data.data) &&
          fy.data.data.every((p) => completePodcastRecord(p) && hasText(p.title))) {
        return fy.data.data.slice(0, safeLimit).map((p) => ({
          kw,
          p: {
            collectionName: p.title,
            artistName: typeof p.author === 'string' ? p.author : '',
            feedUrl: typeof p.xmlURL === 'string' ? p.xmlURL : '',
            primaryGenreName: '',
          },
        }));
      }
    }
    throw new FeedUnavailable('PODCASTS', r.status);
  });
  const candidates = searchResults.flat().slice(0, safeLimit * 2);
  return mapConcurrent(candidates, 4, async ({ kw, p }) => {
    const feedUrl = typeof p.feedUrl==='string' ? p.feedUrl : '';
    let hostEmail = '', feedStatus = p.feedUrl ? 'unavailable' : 'no_feed';
    if (feedUrl) {
      const rss = await safeFetchText(feedUrl, { timeoutMs:4000, maxBytes:24_576 });
      const redirected = rss.url!==feedUrl && (!rss.url?.startsWith('https://') || /[?#]/.test(rss.url));
      const length = rss.headers?.get('content-length');
      const short = length!=null && !rss.capped && !rss.headers.has('content-encoding') &&
        Number(length)!==encodeUtf8(rss.text).length;
      if (rss.ok && rss.status===200 && !short && !redirected && !rss.headers.has('content-range') &&
          rss.headers.get('cf-mitigated')!=='challenge' &&
          !/^text\/html\b/i.test(rss.headers.get('content-type')||'')) {
        try {
          hostEmail=readPodcastContact(rss.text,rss.capped);
          feedStatus='checked';
        } catch { /* A search result can exist while the feed is malformed. */ }
      }
    }
    return {
      keyword: kw, podcast_name: p.collectionName || '', host_name: p.artistName || '',
      feed_status: feedStatus, partial: feedStatus === 'unavailable', host_email: hostEmail, feed_url: feedUrl, feed_scope:'channel_metadata', primary_genre: p.primaryGenreName || '',
    };
  });
}

export async function enginePodcasts({ keywords = ['SaaS founders'], limit = 6, shared = false, ctx = null }) {
  const safeLimit = clampInt(limit, 6, 1, 15);
  const kws = toStringArray(keywords, ['SaaS founders']).slice(0, 3);
  if (shared === true && kws.length === 1) {
    const kwNorm = kws[0].toLowerCase();
    const res = await runEdgeCached(
      `itunes-v1:${kwNorm}:${safeLimit}`,
      300,
      async () => {
        const rows = await fetchPodcastBatch(kws, safeLimit, true);
        const checkedCount = rows.filter((row) => row.feed_status === 'checked' && isCleanPublicFeedUrl(row.feed_url)).length;
        // Decouple healthy multi-podcast batches from 1 slow third-party RSS host while keeping single-row checks strict.
        const cacheable = rows.length > 0 && checkedCount > 0 && (rows.length > 1 || checkedCount === rows.length);
        return { rows, partial: !cacheable, fetched: new Date().toISOString() };
      },
      ctx,
      null,
      { staleIfErrorSec: 86400 },
    );
    const out = res.data.rows;
    if (res.stale || res.cacheStatus === 'STALE-IF-ERROR') {
      out.stale = true;
      out.fetchedAt = res.fetchedAt || res.data.fetched || new Date().toISOString();
    }
    return out;
  }
  return fetchPodcastBatch(kws, safeLimit, shared);
}

/** 7. Shopify product catalog & installed app-stack detector (SSRF-safe, parallel). */
function validShopifyProducts(prod) {
  return completeJson(prod) && Array.isArray(prod.data?.products) &&
    !prod.data.products.some(p => !completeRecord(p) || (!p.id && !p.title) || (p.variants != null &&
      (!Array.isArray(p.variants) || p.variants.some(v => !v || typeof v !== 'object' || Array.isArray(v)))));
}

export async function engineShopify({ stores = ['colourpop.com'], limit = 20, shared = false, ctx = null }) {
  const safeLimit = clampInt(limit, 20, 1, 50);
  const storeList = toStringArray(stores, ['colourpop.com']).slice(0, 3);
  let staleMeta = null;
  const batches = await mapConcurrent(storeList, 3, async (raw) => {
    const dom = cleanDomain(raw);
    const fetchProducts = () => safeFetchJson(`https://${dom}/products.json?limit=${safeLimit}`, {
      maxBytes: 2_500_000, requireFull200: true, retries: 1,
      ...(shared === true ? { cfCacheTtl: 180 } : {}),
    });
    let prod;
    const isSharedSingle = shared === true && storeList.length === 1;
    if (isSharedSingle) {
      const PROD_ERR = Symbol('shopify_prod_err');
      try {
        const cached = await runEdgeCached(
          `shopify-prod-v1:${dom.toLowerCase()}:${safeLimit}`,
          180,
          async () => {
            const p = await fetchProducts();
            if (p.blocked_ssrf || !validShopifyProducts(p)) {
              const e = new Error('Shopify products unavailable');
              e[PROD_ERR] = p;
              e.statusCode = p.blocked_ssrf ? 400 : 503;
              throw e;
            }
            return { ok: true, status: 200, data: p.data, fetched: new Date().toISOString() };
          },
          ctx,
          null,
          { staleIfErrorSec: 86400, clone: false },
        );
        prod = { ok: true, status: 200, data: cached.data.data };
        if (cached.stale || cached.cacheStatus === 'STALE-IF-ERROR') {
          staleMeta = cached.fetchedAt || cached.data.fetched || new Date().toISOString();
        }
      } catch (err) {
        prod = err?.[PROD_ERR] || { ok: false, status: 503, data: null, error: 'Public catalog unavailable.' };
      }
    } else {
      prod = await fetchProducts();
    }
    if (prod.blocked_ssrf) return [{ store_domain: dom, blocked_ssrf: true, error: prod.error }];
    if (!validShopifyProducts(prod)) {
      return [{ store_domain:dom, http_status:prod.status || 0, error:'Public catalog unavailable. For your own store, open the Shopify app or use a product export.' }];
    }
    let apps = null;
    if (isSharedSingle) {
      const homeCached = await runEdgeCached(
        `shopify-home-v1:${dom.toLowerCase()}`,
        300,
        async () => {
          const home = await safeFetchText(`https://${dom}`, { maxBytes: 512_000, cfCacheTtl: 180 });
          if (home.blocked_ssrf) return { partial: true, blocked_ssrf: true, error: home.error };
          if (home.status === 200 && !incompletePage(home) && hasText(home.text)) {
            return { ok: true, apps: SHOPIFY_APPS.filter(([, re]) => re.test(home.text)).map(([name]) => name) };
          }
          return { partial: true, apps: null };
        },
        ctx,
        null,
        { clone: false },
      );
      if (homeCached.data?.blocked_ssrf) return [{ store_domain: dom, blocked_ssrf: true, error: homeCached.data.error }];
      apps = Array.isArray(homeCached.data?.apps) ? [...homeCached.data.apps] : null;
    } else {
      const home = await safeFetchText(`https://${dom}`, { maxBytes: 512_000 });
      if (home.blocked_ssrf) return [{ store_domain: dom, blocked_ssrf: true, error: home.error }];
      apps = home.status === 200 && !incompletePage(home) && hasText(home.text)
        ? SHOPIFY_APPS.filter(([, re]) => re.test(home.text)).map(([name]) => name) : null;
    }
    return (prod.data?.products || []).slice(0, safeLimit).map((p) => {
      const variants = Array.isArray(p.variants) ? p.variants.filter(Boolean) : [];
      const prices = variants.map(v => String(v.price ?? '').trim()).filter(v => /^\d+(?:\.\d+)?$/.test(v)).map(Number).filter(Number.isFinite);
      const codes = new Set(variants.map(v => String(v.currency || p.currency || prod.data.currency || '').toUpperCase()));
      const candidate = codes.size === 1 ? [...codes][0] : '';
      const currency = /^[A-Z]{3}$/.test(candidate) ? candidate : null;
      const known = codes.size === 1 && prices.length && prices.length === variants.length;
      const low = known ? Math.min(...prices) : null;
      const high = known ? Math.max(...prices) : null;
      const available = variants.some(v => v.available === true) ? true :
        variants.length && variants.every(v => v.available === false) ? false : null;
      return {
        store_domain: dom, product_id: String(p.id || ''), title: p.title || '', vendor: p.vendor || '',
        product_type: p.product_type || '', product_url: `https://${dom}/products/${p.handle || ''}`,
        currency, price_min:low, price_max:high,
        price_min_usd:currency === 'USD' ? low : null, price_max_usd:currency === 'USD' ? high : null,
        in_stock:available, store_apps:apps, partial: apps === null,
      };
    });
  });
  // Preserve failure rows even when a successful store fills the product limit.
  const rows = batches.flat();
  const out = [...rows.filter(row => !row.error).slice(0, safeLimit), ...rows.filter(row => row.error)];
  if (staleMeta && out.length && !out.some(r => r.error)) {
    out.stale = true;
    out.fetchedAt = staleMeta;
  }
  return out;
}

function newsletterPosts(response) {
  if (!response.ok || response.headers?.get('cf-mitigated') === 'challenge') return null;
  let data;
  try { data = JSON.parse(response.text); } catch { return null; }
  const posts = Array.isArray(data) ? data : data?.posts;
  if (!Array.isArray(data) && !completeRecord(data)) return null;
  if (!validPage(posts,data.total) || !validPage(posts,data.total_count)) return null;
  for (const post of posts) {
    if (!completeRecord(post) || !hasText(post.canonical_url)) return null;
    if ([post.comment_count,post.reaction_count].some(n=>n!=null && (!Number.isSafeInteger(n) || n<0))) return null;
    if ([post.title,post.subtitle,post.post_date].some(v=>v!=null && typeof v!=='string')) return null;
    try { articleUrl(post.canonical_url); } catch { return null; }
  }
  return posts;
}

/** 8. Validate each archive independently. Never count a failed publication as empty. */
export async function engineSubstack({ publications = ['https://www.lennysnewsletter.com'], limit = 10 }) {
  const safeLimit = clampInt(limit, 10, 1, 30);
  const list = typeof publications === 'string' ? publications.split(',') : publications;
  if (!Array.isArray(list) || !list.length || list.length > 3 ||
      list.some(pub => !hasText(pub) || pub.length > 2048 || hasAsciiControl(pub))) {
    throw invalidInput('Supply one to three nonempty publication URLs.');
  }
  const bases = list.map(pub => {
    const cleaned = pub.trim().split(/[?#]/,1)[0];
    if (!cleaned || /^[/\\]/.test(cleaned) || (/^[a-z][\w+.-]*:\/\//i.test(cleaned) && !/^https?:\/\//i.test(cleaned))) {
      throw invalidInput('Supply a public HTTP or HTTPS publication homepage.');
    }
    const base = /^https?:\/\//i.test(cleaned) ? cleaned : 'https://' + cleaned;
    try { return new URL(base).href.replace(/\/+$/, ''); }
    catch { throw invalidInput('Supply a valid publication homepage.'); }
  });
  const batches = await mapConcurrent([...new Set(bases)], 3, async base => {
    // Keep status and Retry-After available, even on a rejected response.
    const response = await safeFetchText(base + '/api/v1/archive?sort=new&limit=' + safeLimit,
      {headers:{accept:'application/json'}, maxBytes:1_000_000, requireFull200:true});
    const index = bases.indexOf(base);
    const label = response.blocked_ssrf ? 'publication[' + index + ']' : new URL(base).origin;
    const posts = newsletterPosts(response);
    if (posts) {
      return {label, rows:posts.slice(0, safeLimit).map(p => ({
        publication: label, title: p.title || '', subtitle: p.subtitle || '', post_date: p.post_date || '',
        canonical_url: p.canonical_url, reaction_count: p.reaction_count ?? null, comment_count: p.comment_count ?? null,
      }))};
    }
    // When Substack /api/v1/archive rate-limits or blocks edge IPs (without an explicit long Retry-After),
    // fall back cleanly to standard RSS /feed.
    const longRetryAfter = response.status === 429 && (parseRetryAfterMs(response.headers) ?? 0) > 2000;
    if (!response.blocked_ssrf && !longRetryAfter && [0, 403, 429, 502, 503, 504].includes(response.status)) {
      const rssRes = await safeFetchText(base + '/feed', {
        headers: { accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8' },
        maxBytes: 1_000_000,
        requireFull200: true,
      });
      const rssType = rssRes.headers?.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (rssRes.ok && !rssRes.blocked_ssrf && rssRes.headers?.get('cf-mitigated') !== 'challenge' &&
          (!rssType || /^(?:text\/(?:plain|xml)|application\/(?:xml|rss\+xml))$/.test(rssType))) {
        try {
          const items = readNewsItems(rssRes.text, safeLimit);
          return {
            label,
            rows: items.slice(0, safeLimit).map((it) => {
              const dt = it.pubDate ? Date.parse(it.pubDate) : NaN;
              return {
                publication: label,
                title: it.title || '',
                subtitle: '',
                post_date: Number.isFinite(dt) ? new Date(dt).toISOString() : '',
                canonical_url: it.link,
                reaction_count: null,
                comment_count: null,
              };
            }),
          };
        } catch { /* Preserve original archive failure when /feed is absent or malformed. */ }
      }
    }
    return {label, issue:sourceIssue('SUBSTACK',index,response)};
  });
  const checked = batches.filter(b => b.rows);
  const failed = batches.filter(b => b.issue);
  const issues = failed.map(b => b.issue);
  if (!checked.length) {
    // Preserve the existing blocked-input signal without reflecting user URLs.
    if (issues.every(issue => issue.reason === 'blocked_url')) {
      const rows = failed.map(({label,issue}) => ({publication:label, blocked_ssrf:true, error:issue.guidance}));
      rows.sourceIssues = issues;
      return rows;
    }
    throw new FeedUnavailable('SUBSTACK',issues[0].upstream_status,undefined,issues);
  }
  const out = [];
  // Round-robin keeps a busy publication from crowding out all other sources.
  for (let i=0; i<safeLimit && out.length<safeLimit; i++) {
    for (const {rows} of checked) {
      if (rows[i]) out.push(rows[i]);
      if (out.length === safeLimit) break;
    }
  }
  if (batches.length>1) out.coverage = {
    checked:checked.map(b=>b.label), unavailable:failed.map(b=>b.label),
  };
  if (issues.length) out.sourceIssues = issues;
  return out;
}

// Pace all EDGAR reads within one Worker isolate. Bound queueing during bursts.
let nextEdgarRequest = 0;
async function readEdgar(url, maxBytes, signal, decode = null) {
  if (signal?.stopped) throw new FeedUnavailable('SEC',0);
  const now = Date.now();
  const start = Math.max(now, nextEdgarRequest);
  if (start - now > 3000) throw new FeedUnavailable('SEC', 429);
  nextEdgarRequest = start + 150;
  if (start > now) await new Promise(resolve => setTimeout(resolve, start - now));
  if (signal?.stopped) throw new FeedUnavailable('SEC',0);
  // HTTP 200 is not evidence of a complete submission. Cache the validated
  // public observation only, never raw documents or access denials.
  const response = await fetchText(url, { maxBytes, decode, retries: 1, retryStatuses: [0, 502, 503, 504], requireFull200:true, redirect:'manual',
    headers:{'user-agent':`UltrathinkLabs/${release.version} (contact@eurocompliancestudio.com)`} });
  if (!response.ok) throw new FeedUnavailable('SEC', response.status);
  return response.text;
}

export function filingThreshold(value=10000) {
  if (!['string','number'].includes(typeof value) || !/^\d+(?:\.\d{1,2})?$/.test(String(value).trim()) ||
      Number(value)>100000000) throw invalidInput('Use a minimum between 0 and 100,000,000 USD with up to two decimal places.');
  return Number(value);
}

/** A bounded, newest-first scan of distinct Form 4 and 4/A filings. */
export async function scanPurchases(limit, signal) {
  const source = 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&count=100&output=atom';
  const atom = await readEdgar(source, 512_000,signal,decodeAtom);
  let page;
  try { page=filingWindow(atom); }
  catch { throw new FeedUnavailable('SEC',200); }
  const selected=page.filings.slice(0,limit);
  let checkedCount = 0;
  let failedCount = 0;
  let firstErr = null;
  const results = await mapConcurrent(selected, 3, async (item) => {
    try {
      const text = await readEdgar(item.url.replace(/-index\.html?$/, '.txt'), 512_000, signal);
      let row;
      try { row = purchaseFiling(text, item); }
      catch { throw new FeedUnavailable('SEC', 200); }
      checkedCount++;
      return row && { ...row, filing_url: item.url };
    } catch (err) {
      failedCount++;
      if (!firstErr) firstErr = err;
      return null;
    }
  });
  if (checkedCount === 0) throw firstErr || new FeedUnavailable('SEC', 503);
  const rows = results.filter(Boolean);
  const scan = {
    filings_requested: limit, filings_checked: checkedCount,
    ...(failedCount > 0 ? { filings_unavailable: failedCount } : {}),
    atom_entries: page.atom_entries, unique_filings: page.filings.length,
    amendments_checked: selected.filter(item => item.form === '4/A').length,
    with_purchases: rows.length, complete: checkedCount === limit && failedCount === 0,
    checked_at: new Date().toISOString(), newest_entry_at: page.newest_entry_at,
  };
  // A short window or an empty scan is never a reusable public success.
  return { rows, scan, partial: !scan.complete || !rows.length };
}

/** 10. Biotech Phase-3 industry clinical trial completion catalysts. */
const BIOTECH_FIELDS = 'NCTId,BriefTitle,LeadSponsorName,OverallStatus,PrimaryCompletionDate,Condition';
export async function engineBiotech({ condition = '', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const condQ = condition ? `&query.cond=${encodeURIComponent(condition)}` : '';
  const r = await fetchJson(`https://clinicaltrials.gov/api/v2/studies?filter.overallStatus=ACTIVE_NOT_RECRUITING,RECRUITING&query.term=AREA[Phase]PHASE3+AND+AREA[LeadSponsorClass]INDUSTRY${condQ}&pageSize=${safeLimit}&fields=${BIOTECH_FIELDS}`, { cfCacheTtl: 300 });
  const studies = r.data?.studies;
  if (!completeJson(r) || !validPage(studies, r.data.totalCount) || (!studies.length && r.data.nextPageToken) ||
      studies.some(study => {
        const id = study?.protocolSection?.identificationModule;
        return !completeRecord(study) || !hasText(id?.nctId) || !/^NCT\d{8}$/.test(id.nctId) || !hasText(id.briefTitle);
      })) {
    throw new FeedUnavailable('CLINICAL_TRIALS', r.status);
  }
  return studies.slice(0, safeLimit).map((s) => {
    const p = s.protocolSection;
    return {
      nct_id: p.identificationModule?.nctId || '', title: p.identificationModule?.briefTitle || '',
      sponsor: p.sponsorCollaboratorsModule?.leadSponsor?.name || '', status: p.statusModule?.overallStatus || '',
      primary_completion_date: p.statusModule?.primaryCompletionDateStruct?.date || '', conditions: p.conditionsModule?.conditions || [],
    };
  });
}
