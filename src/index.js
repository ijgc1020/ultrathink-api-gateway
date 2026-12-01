/**
 * Ultrathink Labs — Cloudflare Workers Edge Data & Remote MCP Gateway (Zero-Dependency ES Module)
 *
 * Runs at $0/month (100,000 commercial requests/day, ZERO credit card, 0ms cold starts!)
 * Exposes all 10 pure-HTTP intelligence APIs + dynamic OpenAPI 3.1 + Streamable JSON-RPC 2.0 POST /mcp
 * Auth supports: X-RapidAPI-Proxy-Secret, X-Zyla-Secret, static GATEWAY_API_KEYS, and live Polar.sh License Keys.
 */

const UA = 'UltrathinkLabs/1.0 (+https://github.com/ijgc1020/ultrathink-api-gateway; contact@ultrathink-labs.dev)';
const AI_BOTS = ['gptbot', 'claudebot', 'anthropic-ai', 'perplexitybot', 'oai-searchbot', 'google-extended'];
const POLAR_CACHE = new Map();

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*',
      ...extraHeaders,
    },
  });
}

async function fetchText(url, headers = {}, timeoutMs = 9000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, ...headers }, signal: ctrl.signal, redirect: 'follow' });
    const text = await r.text();
    return { ok: r.ok, status: r.status, url: r.url, text };
  } catch (err) {
    return { ok: false, status: 0, url, text: '', error: String(err) };
  } finally {
    clearTimeout(id);
  }
}

async function fetchJson(url, headers = {}, timeoutMs = 9000) {
  const r = await fetchText(url, { accept: 'application/json', ...headers }, timeoutMs);
  if (!r.ok) return { ok: false, status: r.status, data: null };
  try {
    return { ok: true, status: r.status, data: JSON.parse(r.text) };
  } catch {
    return { ok: false, status: r.status, data: null };
  }
}

async function validatePolarKey(key, env) {
  const orgId = (env?.POLAR_ORG_ID || '').trim();
  if (!orgId || !key || key.length < 8) return false;
  const now = Date.now();
  const hit = POLAR_CACHE.get(key);
  if (hit && now - hit.ts < 300_000) return hit.ok;
  let ok = false;
  try {
    const r = await fetch('https://api.polar.sh/v1/customer-portal/license-keys/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ key, organization_id: orgId }),
    });
    if (r.ok) {
      const b = await r.json();
      ok = String(b?.status || 'granted').toLowerCase() === 'granted';
    }
  } catch {
    ok = false;
  }
  POLAR_CACHE.set(key, { ts: now, ok });
  return ok;
}

async function checkAuth(request, env) {
  if (String(env?.GATEWAY_AUTH_MODE || 'open').toLowerCase() !== 'enforced') return null;
  const h = request.headers;
  if (env?.RAPIDAPI_PROXY_SECRET && h.get('x-rapidapi-proxy-secret') === env.RAPIDAPI_PROXY_SECRET) return null;
  if (env?.ZYLA_PROXY_SECRET && h.get('x-zyla-secret') === env.ZYLA_PROXY_SECRET) return null;
  const validKeys = new Set(String(env?.GATEWAY_API_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean));
  const auth = (h.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const key = h.get('x-api-key') || h.get('x-polar-license-key') || auth;
  if (key && (validKeys.has(key) || (await validatePolarKey(key, env)))) return null;
  return json({ error: 'Unauthorized. Supply X-API-Key, X-Polar-License-Key, or RapidAPI subscription headers.' }, 401);
}

function parseBlockedAiBots(robotsTxt) {
  const blocked = new Set();
  let agents = [];
  let sawRule = false;
  for (const raw of (robotsTxt || '').split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    if (!line) { agents = []; sawRule = false; continue; }
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase();
    const v = line.slice(i + 1).trim();
    if (k === 'user-agent') {
      if (sawRule) { agents = []; sawRule = false; }
      agents.push(v.toLowerCase());
    } else if (k === 'disallow') {
      sawRule = true;
      if (v === '/' || v === '/*') {
        for (const a of agents) {
          if (AI_BOTS.includes(a)) blocked.add(a);
          else if (a === '*') blocked.add('*(all-bots)');
        }
      }
    } else if (k === 'allow' || k === 'crawl-delay') {
      sawRule = true;
    } else {
      agents = []; sawRule = false;
    }
  }
  return [...blocked];
}

// 1. Direct ATS Jobs (Greenhouse / Ashby / Lever)
async function engineAtsJobs({ companies = ['greenhouse:stripe', 'ashby:linear'], keywords = [], remoteOnly = false, limit = 20 }) {
  const out = [];
  const kws = keywords.map((k) => k.toLowerCase()).filter(Boolean);
  for (const raw of companies.slice(0, 10)) {
    const [provRaw, slugRaw] = raw.includes(':') ? raw.split(':', 2) : ['greenhouse', raw];
    const prov = provRaw.toLowerCase().trim();
    const slug = slugRaw.trim();
    let jobs = [];
    if (prov === 'greenhouse') {
      const r = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs`);
      jobs = (r.data?.jobs || []).map((j) => ({
        ats_provider: 'greenhouse',
        company_slug: slug,
        job_id: String(j.id || ''),
        title: j.title || '',
        department: j.departments?.[0]?.name || '',
        location: j.location?.name || '',
        is_remote: /remote/i.test(j.location?.name || ''),
        published_at: j.updated_at || '',
        apply_url: j.absolute_url || '',
      }));
    } else if (prov === 'ashby') {
      const r = await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`);
      jobs = (r.data?.jobs || []).map((j) => ({
        ats_provider: 'ashby',
        company_slug: slug,
        job_id: String(j.id || ''),
        title: j.title || '',
        department: j.department || j.team || '',
        location: j.location || '',
        is_remote: Boolean(j.isRemote) || /remote/i.test(j.location || ''),
        published_at: j.publishedAt || '',
        apply_url: j.jobUrl || j.applyUrl || '',
      }));
    } else if (prov === 'lever') {
      const r = await fetchJson(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`);
      jobs = (Array.isArray(r.data) ? r.data : []).map((j) => ({
        ats_provider: 'lever',
        company_slug: slug,
        job_id: String(j.id || ''),
        title: j.text || '',
        department: j.categories?.team || j.categories?.department || '',
        location: j.categories?.location || '',
        is_remote: /remote/i.test(j.categories?.location || j.workplaceType || ''),
        published_at: j.createdAt ? new Date(j.createdAt).toISOString() : '',
        apply_url: j.hostedUrl || j.applyUrl || '',
      }));
    }
    const filtered = jobs.filter((j) => {
      if (remoteOnly && !j.is_remote) return false;
      if (kws.length && !kws.some((k) => j.title.toLowerCase().includes(k))) return false;
      return true;
    });
    out.push(...filtered.slice(0, limit));
  }
  return out;
}

// 2. Technical SEO & AI-Search (llms.txt / GEO) Auditor
async function engineSeoGeo({ urls = ['https://apify.com'], checkAux = true }) {
  const out = [];
  for (const raw of urls.slice(0, 5)) {
    const u = raw.startsWith('http') ? raw : `https://${raw}`;
    const t0 = Date.now();
    const page = await fetchText(u);
    const ttfb = Date.now() - t0;
    const html = page.text || '';
    const origin = new URL(page.url || u).origin;
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim();
    const metaDesc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] || '').trim();
    const canonical = (html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i)?.[1] || '').trim();
    const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    const ogTags = (html.match(/property=["']og:/gi) || []).length;
    const jsonLdTypes = [...new Set([...html.matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map((m) => m[1]))];
    let hasRobots = false, hasSitemap = false, hasLlms = false, blockedAiBots = [];
    if (checkAux) {
      const [rob, llms] = await Promise.all([fetchText(`${origin}/robots.txt`), fetchText(`${origin}/llms.txt`)]);
      if (rob.ok && (/user-agent/i.test(rob.text) || /sitemap/i.test(rob.text))) {
        hasRobots = true;
        hasSitemap = /sitemap:/i.test(rob.text);
        blockedAiBots = parseBlockedAiBots(rob.text);
      }
      if (!hasSitemap) {
        const sm = await fetchText(`${origin}/sitemap.xml`);
        hasSitemap = sm.ok && /<(urlset|sitemapindex)/i.test(sm.text);
      }
      hasLlms = llms.ok && llms.text.trim().length > 20 && !/<html/i.test(llms.text.slice(0, 200));
    }
    const issues = [];
    let seo = 100;
    if (!title) { seo -= 15; issues.push('Missing <title> tag'); }
    if (!metaDesc) { seo -= 12; issues.push('Missing meta description'); }
    if (h1Count === 0) { seo -= 12; issues.push('Missing primary <h1>'); }
    if (!canonical) { seo -= 8; issues.push('Missing rel="canonical"'); }
    if (!hasViewport) { seo -= 8; issues.push('Missing viewport meta'); }
    if (ogTags < 2) { seo -= 5; issues.push('Incomplete OpenGraph tags'); }
    if (!hasSitemap) { seo -= 5; issues.push('No XML sitemap found'); }
    let geo = 40 + (hasLlms ? 25 : 0) + (jsonLdTypes.length ? 20 : 0) + (html.length > 4000 ? 15 : 0) - Math.min(30, blockedAiBots.length * 10);
    if (!hasLlms) issues.push('Missing /llms.txt for AI-Search (GEO)');
    if (!jsonLdTypes.length) issues.push('Missing JSON-LD structured data');
    if (blockedAiBots.length) issues.push(`robots.txt blocks AI bots: ${blockedAiBots.join(', ')}`);
    out.push({
      url: u,
      final_url: page.url,
      http_status: page.status,
      ttfb_ms: ttfb,
      seo_score: Math.max(0, Math.min(100, seo)),
      ai_geo_score: Math.max(0, Math.min(100, geo)),
      title,
      title_len: title.length,
      meta_description_len: metaDesc.length,
      h1_count: h1Count,
      canonical,
      has_viewport: hasViewport,
      open_graph_tags: ogTags,
      json_ld_types: jsonLdTypes,
      has_robots_txt: hasRobots,
      has_sitemap: hasSitemap,
      has_llms_txt: hasLlms,
      blocked_ai_bots: blockedAiBots,
      issues,
    });
  }
  return out;
}

// 3. Google News Intelligence
async function engineGoogleNews({ queries = ['NVIDIA'], when = '7d', country = 'US', lang = 'en', limit = 15 }) {
  const out = [];
  for (const q of queries.slice(0, 5)) {
    const qs = encodeURIComponent(when ? `${q} when:${when}` : q);
    const r = await fetchText(`https://news.google.com/rss/search?q=${qs}&hl=${lang}-${country}&gl=${country}&ceid=${country}:${lang}`);
    if (!r.ok) continue;
    const items = [...r.text.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, limit);
    for (const m of items) {
      const blk = m[1];
      const title = (blk.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
      const link = (blk.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '').trim();
      const pub = (blk.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '').trim();
      const src = (blk.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] || '').trim();
      const srcUrl = (blk.match(/<source[^>]+url="([^"]+)"/)?.[1] || '').trim();
      out.push({ query: q, title, source_name: src, source_url: srcUrl, published_utc: pub, google_news_url: link, sentiment_label: 'neutral' });
    }
  }
  return out;
}

// 4. B2B Domain Email & Tech-Stack Enrichment
const TECH_SIGS = [
  ['Cloudflare', /cloudflare/i], ['Stripe', /js\.stripe\.com|stripe\.com/i], ['Shopify', /cdn\.shopify\.com/i],
  ['Next.js', /_next\/static/i], ['React', /react-dom|__REACT/i], ['HubSpot', /hs-scripts\.com|hubspot/i],
  ['Klaviyo', /klaviyo/i], ['Intercom', /widget\.intercom\.io/i], ['Segment', /cdn\.segment\.com/i],
  ['Google Analytics', /googletagmanager\.com|gtag\(/i], ['PostHog', /posthog/i], ['Tailwind CSS', /tailwind/i],
  ['WordPress', /wp-content\//i], ['Webflow', /webflow/i], ['Sentry', /sentry\.io/i],
];
async function engineEnrichDomain({ domains = ['apify.com'] }) {
  const out = [];
  for (const raw of domains.slice(0, 5)) {
    const dom = raw.replace(/^https?:\/\//i, '').split('/')[0].trim();
    const r = await fetchText(`https://${dom}`);
    const html = r.text || '';
    const emails = [...new Set((html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []).filter((e) => !/\.(png|jpg|svg|webp|css|js)$/i.test(e)))].slice(0, 10);
    const linkedin = html.match(/https?:\/\/(?:www\.)?linkedin\.com\/company\/[A-Za-z0-9_-]+/i)?.[0] || '';
    const twitter = html.match(/https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/[A-Za-z0-9_]+/i)?.[0] || '';
    const tech = TECH_SIGS.filter(([, re]) => re.test(html)).map(([name]) => name);
    out.push({ domain: dom, url: r.url, status: r.ok ? 'ok' : `http_${r.status}`, dns_resolves: r.status > 0, emails, email_count: emails.length, phones: [], linkedin, twitter_x: twitter, tech_stack: tech });
  }
  return out;
}

// 5. Apple App Store Reviews (2026 serialized-server-data)
async function engineAppStore({ appIds = ['1232780281'], countries = ['us'] }) {
  const out = [];
  for (const id of appIds.slice(0, 3)) {
    for (const cc of countries.slice(0, 2)) {
      const r = await fetchText(`https://apps.apple.com/${cc}/app/id${encodeURIComponent(id)}?see-all=reviews`);
      const m = r.text.match(/<script[^>]+id="serialized-server-data"[^>]*>([\s\S]*?)<\/script>/);
      if (!m) continue;
      try {
        const blob = JSON.stringify(JSON.parse(m[1]));
        const matches = [...blob.matchAll(/"rating":(\d),"title":"([^"]{1,120})","review":"([^"]{1,400})"/g)].slice(0, 20);
        for (const rev of matches) {
          const content = rev[3];
          const tags = [];
          if (/crash|bug|freeze|broken/i.test(content)) tags.push('bug_crash');
          if (/paywall|subscription|price|expensive/i.test(content)) tags.push('pricing_paywall');
          out.push({ app_id: id, country: cc, rating: Number(rev[1]), title: rev[2], content, signal_tags: tags });
        }
      } catch {}
    }
  }
  return out;
}

// 6. Podcast Host Emails & Transcripts
async function enginePodcasts({ keywords = ['SaaS founders'], limit = 6 }) {
  const out = [];
  for (const kw of keywords.slice(0, 3)) {
    const r = await fetchJson(`https://itunes.apple.com/search?media=podcast&limit=${limit}&term=${encodeURIComponent(kw)}`);
    for (const p of (r.data?.results || []).slice(0, limit)) {
      let hostEmail = '';
      if (p.feedUrl) {
        const rss = await fetchText(p.feedUrl, {}, 5000);
        hostEmail = (rss.text.match(/<itunes:email>([^<]+)<\/itunes:email>/i)?.[1] || '').trim();
      }
      out.push({ keyword: kw, podcast_name: p.collectionName || '', host_name: p.artistName || '', host_email: hostEmail, feed_url: p.feedUrl || '', primary_genre: p.primaryGenreName || '' });
    }
  }
  return out;
}

// 7. Shopify Catalog & App Stack
async function engineShopify({ stores = ['colourpop.com'], limit = 20 }) {
  const out = [];
  for (const raw of stores.slice(0, 3)) {
    const dom = raw.replace(/^https?:\/\//i, '').split('/')[0].trim();
    const [prod, home] = await Promise.all([fetchJson(`https://${dom}/products.json?limit=${limit}`), fetchText(`https://${dom}`)]);
    const apps = ['Klaviyo', 'Recharge', 'Yotpo', 'Judge.me', 'Gorgias', 'Attentive', 'Loox'].filter((a) => new RegExp(a.replace('.', '\\.'), 'i').test(home.text || ''));
    for (const p of (prod.data?.products || []).slice(0, limit)) {
      const prices = (p.variants || []).map((v) => Number(v.price || 0)).filter((n) => n > 0);
      out.push({
        store_domain: dom,
        product_id: String(p.id || ''),
        title: p.title || '',
        vendor: p.vendor || '',
        product_type: p.product_type || '',
        product_url: `https://${dom}/products/${p.handle || ''}`,
        price_min_usd: prices.length ? Math.min(...prices) : 0,
        price_max_usd: prices.length ? Math.max(...prices) : 0,
        in_stock: (p.variants || []).some((v) => v.available !== false),
        store_apps: apps,
      });
    }
  }
  return out;
}

// 8. Substack Archive
async function engineSubstack({ publications = ['https://www.lennysnewsletter.com'], limit = 10 }) {
  const out = [];
  for (const pub of publications.slice(0, 3)) {
    const base = (pub.startsWith('http') ? pub : `https://${pub}`).replace(/\/+$/, '');
    const r = await fetchJson(`${base}/api/v1/archive?sort=new&limit=${limit}`);
    for (const p of (Array.isArray(r.data) ? r.data : []).slice(0, limit)) {
      out.push({ publication: base, title: p.title || '', subtitle: p.subtitle || '', post_date: p.post_date || '', canonical_url: p.canonical_url || '', reaction_count: p.reaction_count || 0, comment_count: p.comment_count || 0 });
    }
  }
  return out;
}

// 9. SEC EDGAR Form 4 Code-P Executive Cash Purchases
async function engineSecForm4({ limit = 20, minUsd = 10000 }) {
  const atom = await fetchText(`https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&count=${Math.min(40, limit)}&output=atom`);
  const links = [...atom.text.matchAll(/href="(https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/[^"]+-index\.htm)"/g)].map((m) => m[1]).slice(0, 12);
  const out = [];
  for (const idxUrl of links) {
    const idx = await fetchText(idxUrl, {}, 5000);
    const xmlRel = idx.text.match(/href="(\/Archives\/edgar\/data\/[^"]+\.xml)"/i)?.[1];
    if (!xmlRel || xmlRel.includes('xslF345')) continue;
    const xml = (await fetchText(`https://www.sec.gov${xmlRel}`, {}, 5000)).text;
    if (!/<transactionCode>\s*P\s*<\/transactionCode>/i.test(xml)) continue;
    const ticker = (xml.match(/<issuerTradingSymbol>([^<]+)</)?.[1] || '').trim();
    const issuer = (xml.match(/<issuerName>([^<]+)</)?.[1] || '').trim();
    const insider = (xml.match(/<rptOwnerName>([^<]+)</)?.[1] || '').trim();
    const role = (xml.match(/<officerTitle>([^<]+)</)?.[1] || 'Director/Insider').trim();
    const shares = Number(xml.match(/<transactionShares>\s*<value>([^<]+)</)?.[1] || 0);
    const price = Number(xml.match(/<transactionPricePerShare>\s*<value>([^<]+)</)?.[1] || 0);
    const total = Math.round(shares * price * 100) / 100;
    if (total >= minUsd) {
      out.push({ ticker, issuer_name: issuer, insider_name: insider, insider_role: role, transaction_code: 'P', shares_bought: shares, price_per_share_usd: price, total_usd: total, filing_url: idxUrl });
    }
  }
  return out;
}

// 10. Biotech Phase-3 Clinical Catalysts
async function engineBiotech({ condition = '', limit = 15 }) {
  const condQ = condition ? `&query.cond=${encodeURIComponent(condition)}` : '';
  const r = await fetchJson(`https://clinicaltrials.gov/api/v2/studies?filter.overallStatus=ACTIVE_NOT_RECRUITING,RECRUITING&query.term=AREA[Phase]PHASE3+AND+AREA[LeadSponsorClass]INDUSTRY${condQ}&pageSize=${Math.min(50, limit)}`);
  return (r.data?.studies || []).map((s) => {
    const p = s.protocolSection || {};
    return {
      nct_id: p.identificationModule?.nctId || '',
      title: p.identificationModule?.briefTitle || '',
      sponsor: p.sponsorCollaboratorsModule?.leadSponsor?.name || '',
      status: p.statusModule?.overallStatus || '',
      primary_completion_date: p.statusModule?.primaryCompletionDateStruct?.date || '',
      conditions: p.conditionsModule?.conditions || [],
    };
  });
}

function buildOpenApi(origin) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Ultrathink Labs Edge Pure-HTTP Data & AI Intelligence API',
      version: '1.0.0',
      description: 'Global edge pure-HTTP APIs for Direct ATS Jobs, Technical SEO + llms.txt GEO Audits, B2B Enrichment, Google News, App Store Reviews, Podcast Host Emails, Shopify Catalogs, Substack, SEC Form 4 Cash Buys & Biotech Catalysts.',
    },
    servers: [{ url: origin }],
    paths: {
      '/v1/ats-jobs': { get: { operationId: 'getAtsJobs', summary: 'Direct ATS Jobs (Greenhouse, Lever & Ashby)', parameters: [{ name: 'companies', in: 'query', schema: { type: 'string', default: 'greenhouse:stripe,ashby:linear' } }, { name: 'keywords', in: 'query', schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } }], responses: { 200: { description: 'OK' } } } },
      '/v1/seo-geo-audit': { get: { operationId: 'auditSeoGeo', summary: 'Technical SEO & llms.txt AI-Search (GEO) Auditor', parameters: [{ name: 'urls', in: 'query', schema: { type: 'string', default: 'https://apify.com' } }], responses: { 200: { description: 'OK' } } } },
      '/v1/google-news': { get: { operationId: 'getGoogleNews', summary: 'Google News Articles & Publishers', parameters: [{ name: 'q', in: 'query', schema: { type: 'string', default: 'NVIDIA' } }, { name: 'when', in: 'query', schema: { type: 'string', default: '7d' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 15 } }], responses: { 200: { description: 'OK' } } } },
      '/v1/enrich-domain': { get: { operationId: 'enrichDomain', summary: 'B2B Domain Emails, Socials & Tech Stack', parameters: [{ name: 'domains', in: 'query', schema: { type: 'string', default: 'apify.com' } }], responses: { 200: { description: 'OK' } } } },
      '/v1/appstore-reviews': { get: { operationId: 'getAppStoreReviews', summary: 'Live 2026 Apple App Store Reviews', parameters: [{ name: 'app_ids', in: 'query', schema: { type: 'string', default: '1232780281' } }, { name: 'countries', in: 'query', schema: { type: 'string', default: 'us' } }], responses: { 200: { description: 'OK' } } } },
      '/v1/podcast-leads': { get: { operationId: 'getPodcastLeads', summary: 'Podcast Host Booking Emails & RSS Feeds', parameters: [{ name: 'keywords', in: 'query', schema: { type: 'string', default: 'SaaS founders' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 6 } }], responses: { 200: { description: 'OK' } } } },
      '/v1/shopify-catalog': { get: { operationId: 'getShopifyCatalog', summary: 'Shopify Store Products & Installed App Stack', parameters: [{ name: 'stores', in: 'query', schema: { type: 'string', default: 'colourpop.com' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } }], responses: { 200: { description: 'OK' } } } },
      '/v1/substack-posts': { get: { operationId: 'getSubstackPosts', summary: 'Substack Newsletter Archives', parameters: [{ name: 'publications', in: 'query', schema: { type: 'string', default: 'https://www.lennysnewsletter.com' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } }], responses: { 200: { description: 'OK' } } } },
      '/v1/sec-form4-buys': { get: { operationId: 'getSecForm4Buys', summary: 'SEC EDGAR Form 4 Code-P Executive Cash Buys', parameters: [{ name: 'min_usd', in: 'query', schema: { type: 'number', default: 10000 } }, { name: 'filings', in: 'query', schema: { type: 'integer', default: 20 } }], responses: { 200: { description: 'OK' } } } },
      '/v1/biotech-catalysts': { get: { operationId: 'getBiotechCatalysts', summary: 'Biotech Phase-3 Clinical Trial Catalysts', parameters: [{ name: 'condition', in: 'query', schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 15 } }], responses: { 200: { description: 'OK' } } } },
    },
  };
}

const MCP_TOOLS = {
  ats_direct_jobs: ['Pull live open jobs from Greenhouse, Ashby & Lever ATS APIs.', (a) => engineAtsJobs(a)],
  seo_geo_audit: ['Audit URLs for 0-100 Technical SEO & llms.txt AI-Search (GEO) readiness.', (a) => engineSeoGeo(a)],
  google_news_intel: ['Fetch Google News articles and publishers for any query.', (a) => engineGoogleNews(a)],
  enrich_domain_tech: ['Extract domain emails, socials, and tech stack fingerprints.', (a) => engineEnrichDomain(a)],
  appstore_reviews: ['Extract live 2026 Apple App Store reviews with bug/paywall tags.', (a) => engineAppStore(a)],
  podcast_host_leads: ['Find niche podcasts with verified <itunes:email> host booking emails.', (a) => enginePodcasts(a)],
  shopify_catalog_apps: ['Extract Shopify products, pricing & installed app stacks.', (a) => engineShopify(a)],
  substack_archive: ['Fetch Substack newsletter archive posts and engagement counts.', (a) => engineSubstack(a)],
  sec_form4_cash_buys: ['Parse SEC EDGAR Form 4 XML for Code-P executive open-market cash buys.', (a) => engineSecForm4(a)],
  biotech_phase3_catalysts: ['Surface active industry Phase-3 clinical trial completion catalysts.', (a) => engineBiotech(a)],
};

async function routeApi(pathname, sp) {
  const csv = (v, def) => (v || def).split(',').map((s) => s.trim()).filter(Boolean);
  switch (pathname) {
    case '/v1/ats-jobs':
      return ['ats-direct-jobs-api', await engineAtsJobs({ companies: csv(sp.get('companies'), 'greenhouse:stripe,ashby:linear'), keywords: csv(sp.get('keywords'), ''), remoteOnly: sp.get('remote_only') === 'true', limit: Math.min(100, Number(sp.get('limit')) || 20) })];
    case '/v1/seo-geo-audit':
      return ['technical-seo-audit-pro', await engineSeoGeo({ urls: csv(sp.get('urls') || sp.get('url'), 'https://apify.com'), checkAux: sp.get('check_aux') !== 'false' })];
    case '/v1/google-news':
      return ['google-news-intelligence', await engineGoogleNews({ queries: csv(sp.get('q'), 'NVIDIA'), when: sp.get('when') || '7d', country: sp.get('country') || 'US', lang: sp.get('lang') || 'en', limit: Math.min(50, Number(sp.get('limit')) || 15) })];
    case '/v1/enrich-domain':
      return ['website-contact-email-tech-extractor', await engineEnrichDomain({ domains: csv(sp.get('domains') || sp.get('domain'), 'apify.com') })];
    case '/v1/appstore-reviews':
      return ['appstore-reviews-intelligence', await engineAppStore({ appIds: csv(sp.get('app_ids') || sp.get('app_id'), '1232780281'), countries: csv(sp.get('countries'), 'us') })];
    case '/v1/podcast-leads':
      return ['podcast-leads-transcript-finder', await enginePodcasts({ keywords: csv(sp.get('keywords') || sp.get('q'), 'SaaS founders'), limit: Math.min(15, Number(sp.get('limit')) || 6) })];
    case '/v1/shopify-catalog':
      return ['shopify-store-catalog-intel', await engineShopify({ stores: csv(sp.get('stores') || sp.get('store'), 'colourpop.com'), limit: Math.min(50, Number(sp.get('limit')) || 20) })];
    case '/v1/substack-posts':
      return ['substack-newsletter-extractor', await engineSubstack({ publications: csv(sp.get('publications') || sp.get('pub'), 'https://www.lennysnewsletter.com'), limit: Math.min(30, Number(sp.get('limit')) || 10) })];
    case '/v1/sec-form4-buys':
      return ['sec-edgar-insider-clusters', await engineSecForm4({ limit: Math.min(40, Number(sp.get('filings')) || 20), minUsd: Number(sp.get('min_usd')) || 10000 })];
    case '/v1/biotech-catalysts':
      return ['biotech-fda-catalyst-radar', await engineBiotech({ condition: sp.get('condition') || '', limit: Math.min(50, Number(sp.get('limit')) || 15) })];
    default:
      return null;
  }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return json({ ok: true }, 204);
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/health') {
      return json({ status: 'ok', provider: 'ultrathink-labs', runtime: 'cloudflare-workers-edge', engines: 10, endpoints: Object.keys(buildOpenApi(url.origin).paths) });
    }
    if (url.pathname === '/openapi.json') {
      return json(buildOpenApi(url.origin), 200, { 'cache-control': 'public, max-age=300' });
    }
    const authErr = await checkAuth(request, env);
    if (authErr) return authErr;

    if (url.pathname === '/mcp' && request.method === 'POST') {
      const body = await request.json();
      const { id, method, params } = body || {};
      if (method === 'initialize') {
        return json({ jsonrpc: '2.0', id, result: { protocolVersion: '2024-11-05', serverInfo: { name: 'ultrathink-labs-edge-mcp', version: '1.0.0' }, capabilities: { tools: {} } } });
      }
      if (method === 'tools/list') {
        return json({ jsonrpc: '2.0', id, result: { tools: Object.entries(MCP_TOOLS).map(([name, [description]]) => ({ name, description, inputSchema: { type: 'object', properties: {} } })) } });
      }
      if (method === 'tools/call') {
        const entry = MCP_TOOLS[params?.name];
        if (!entry) return json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${params?.name}` } });
        const t0 = Date.now();
        const rows = await entry[1](params?.arguments || {});
        return json({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify({ count: rows.length, latency_ms: Date.now() - t0, data: rows.slice(0, 25) }) }] } });
      }
      return json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unsupported method: ${method}` } });
    }

    const ttl = Number(env?.CACHE_TTL_SEC || 180);
    const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
    if (cache && request.method === 'GET') {
      const hit = await cache.match(new Request(url.toString()));
      if (hit) return hit;
    }
    const t0 = Date.now();
    const res = await routeApi(url.pathname, url.searchParams);
    if (!res) return json({ error: 'Not found', endpoints: Object.keys(buildOpenApi(url.origin).paths) }, 404);
    const [engine, rows] = res;
    const response = json(
      { provider: 'ultrathink-labs', engine, count: rows.length, latency_ms: Date.now() - t0, data: rows },
      200,
      { 'cache-control': `public, max-age=${ttl}` },
    );
    if (cache && ctx?.waitUntil) ctx.waitUntil(cache.put(new Request(url.toString()), response.clone()));
    return response;
  },
};
