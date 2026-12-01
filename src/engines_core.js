/** Core v1.0 pure-HTTP intelligence engines (10 endpoints — SSRF-hardened & bounds-clamped). */

import { clampInt, fetchJson, fetchText, parseBlockedAiBots, safeFetchJson, safeFetchText, sanitizeToken, toStringArray } from './utils.js';

const TECH_SIGNATURES = [
  ['Cloudflare', /cloudflare/i],
  ['Stripe', /js\.stripe\.com|stripe\.com/i],
  ['Shopify', /cdn\.shopify\.com/i],
  ['Next.js', /_next\/static/i],
  ['React', /react-dom|__REACT/i],
  ['HubSpot', /hs-scripts\.com|hubspot/i],
  ['Klaviyo', /klaviyo/i],
  ['Intercom', /widget\.intercom\.io/i],
  ['Segment', /cdn\.segment\.com/i],
  ['Google Analytics', /googletagmanager\.com|gtag\(/i],
  ['PostHog', /posthog/i],
  ['Tailwind CSS', /tailwind/i],
  ['WordPress', /wp-content\//i],
  ['Webflow', /webflow/i],
  ['Sentry', /sentry\.io/i],
];

const SHOPIFY_APPS = ['Klaviyo', 'Recharge', 'Yotpo', 'Judge.me', 'Gorgias', 'Attentive', 'Loox'];

/** 1. Direct ATS open jobs (Greenhouse, Ashby, Lever). */
export async function engineAtsJobs({
  companies = ['greenhouse:stripe', 'ashby:linear'],
  keywords = [],
  remoteOnly = false,
  limit = 20,
}) {
  const out = [];
  const safeLimit = clampInt(limit, 20, 1, 100);
  const compList = toStringArray(companies, ['greenhouse:stripe', 'ashby:linear']).slice(0, 10);
  const kws = toStringArray(keywords, []).map((k) => k.toLowerCase()).filter(Boolean);
  for (const raw of compList) {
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
    out.push(...filtered.slice(0, safeLimit));
    if (out.length >= safeLimit) break;
  }
  return out.slice(0, safeLimit);
}

/** 2. Technical SEO & AI-Search (llms.txt / GEO) 0-100 auditor. */
export async function engineSeoGeo({ urls = ['https://apify.com'], checkAux = true }) {
  const out = [];
  for (const raw of toStringArray(urls, ['https://apify.com']).slice(0, 5)) {
    const t0 = Date.now();
    const page = await safeFetchText(raw);
    const ttfb = Date.now() - t0;
    if (page.blocked_ssrf) {
      out.push({ url: String(raw), http_status: 400, blocked_ssrf: true, error: page.error, seo_score: 0, ai_geo_score: 0, issues: [page.error] });
      continue;
    }
    const html = page.text || '';
    let origin = '';
    try {
      origin = new URL(page.url).origin;
    } catch {
      out.push({ url: String(raw), http_status: 400, error: 'Invalid URL', seo_score: 0, ai_geo_score: 0, issues: ['Invalid URL'] });
      continue;
    }
    const u = page.url;
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim();
    const metaDesc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] || '').trim();
    const canonical = (html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i)?.[1] || '').trim();
    const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    const ogTags = (html.match(/property=["']og:/gi) || []).length;
    const jsonLdTypes = [...new Set([...html.matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map((m) => m[1]))];
    let hasRobots = false;
    let hasSitemap = false;
    let hasLlms = false;
    let blockedAiBots = [];
    if (checkAux) {
      const [rob, llms] = await Promise.all([safeFetchText(`${origin}/robots.txt`), safeFetchText(`${origin}/llms.txt`)]);
      if (rob.ok && (/user-agent/i.test(rob.text) || /sitemap/i.test(rob.text))) {
        hasRobots = true;
        hasSitemap = /sitemap:/i.test(rob.text);
        blockedAiBots = parseBlockedAiBots(rob.text);
      }
      if (!hasSitemap) {
        const sm = await safeFetchText(`${origin}/sitemap.xml`);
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
    const geoBase = 40 + (hasLlms ? 25 : 0) + (jsonLdTypes.length ? 20 : 0) + (html.length > 4000 ? 15 : 0);
    const geo = geoBase - Math.min(30, blockedAiBots.length * 10);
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

/** 3. Google News RSS intelligence feed. */
export async function engineGoogleNews({ queries = ['NVIDIA'], when = '7d', country = 'US', lang = 'en', limit = 15 }) {
  const out = [];
  const safeLimit = clampInt(limit, 15, 1, 50);
  const cc = sanitizeToken(country, 'US', 4).toUpperCase();
  const lg = sanitizeToken(lang, 'en', 4).toLowerCase();
  const wh = sanitizeToken(when, '7d', 8);
  for (const q of toStringArray(queries, ['NVIDIA']).slice(0, 5)) {
    const qs = encodeURIComponent(wh ? `${q} when:${wh}` : q);
    const r = await fetchText(`https://news.google.com/rss/search?q=${qs}&hl=${lg}-${cc}&gl=${cc}&ceid=${cc}:${lg}`);
    if (!r.ok) continue;
    for (const m of [...r.text.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, safeLimit)) {
      const blk = m[1];
      const title = (blk.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
      const link = (blk.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '').trim();
      const pub = (blk.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '').trim();
      const src = (blk.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] || '').trim();
      const srcUrl = (blk.match(/<source[^>]+url="([^"]+)"/)?.[1] || '').trim();
      out.push({ query: q, title, source_name: src, source_url: srcUrl, published_utc: pub, google_news_url: link });
    }
  }
  return out.slice(0, safeLimit);
}

/** 4. B2B domain email, social, and tech-stack extractor (SSRF-safe). */
export async function engineEnrichDomain({ domains = ['apify.com'] }) {
  const out = [];
  for (const raw of toStringArray(domains, ['apify.com']).slice(0, 5)) {
    const dom = raw.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].trim();
    const r = await safeFetchText(`https://${dom}`);
    if (r.blocked_ssrf) {
      out.push({ domain: dom, url: r.url, status: 'blocked_ssrf', error: r.error, dns_resolves: false, emails: [], email_count: 0, linkedin: '', twitter_x: '', tech_stack: [] });
      continue;
    }
    const html = r.text || '';
    const emails = [
      ...new Set(
        (html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []).filter(
          (e) => !/\.(png|jpg|svg|webp|css|js)$/i.test(e),
        ),
      ),
    ].slice(0, 10);
    const linkedin = html.match(/https?:\/\/(?:www\.)?linkedin\.com\/company\/[A-Za-z0-9_-]+/i)?.[0] || '';
    const twitter = html.match(/https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/[A-Za-z0-9_]+/i)?.[0] || '';
    const tech = TECH_SIGNATURES.filter(([, re]) => re.test(html)).map(([name]) => name);
    out.push({
      domain: dom,
      url: r.url,
      status: r.ok ? 'ok' : `http_${r.status}`,
      dns_resolves: r.status > 0,
      emails,
      email_count: emails.length,
      linkedin,
      twitter_x: twitter,
      tech_stack: tech,
    });
  }
  return out;
}

/** 5. Live 2026 Apple App Store reviews extractor. */
export async function engineAppStore({ appIds = ['1232780281'], countries = ['us'] }) {
  const out = [];
  for (const id of toStringArray(appIds, ['1232780281']).slice(0, 3)) {
    const cleanId = id.replace(/\D/g, '');
    if (!cleanId) continue;
    for (const rawCc of toStringArray(countries, ['us']).slice(0, 2)) {
      const cc = sanitizeToken(rawCc, 'us', 4).toLowerCase();
      const r = await fetchText(`https://apps.apple.com/${cc}/app/id${encodeURIComponent(cleanId)}?see-all=reviews`);
      const m = r.text.match(/<script[^>]+id="serialized-server-data"[^>]*>([\s\S]*?)<\/script>/);
      if (!m) continue;
      try {
        const blob = JSON.stringify(JSON.parse(m[1]));
        for (const rev of [...blob.matchAll(/"rating":(\d),"title":"([^"]{1,120})","review":"([^"]{1,400})"/g)].slice(0, 20)) {
          const content = rev[3];
          const tags = [];
          if (/crash|bug|freeze|broken/i.test(content)) tags.push('bug_crash');
          if (/paywall|subscription|price|expensive/i.test(content)) tags.push('pricing_paywall');
          out.push({ app_id: cleanId, country: cc, rating: Number(rev[1]), title: rev[2], content, signal_tags: tags });
        }
      } catch {
        continue;
      }
    }
  }
  return out;
}

/** 6. Apple Podcasts host email & RSS extractor (SSRF-safe RSS fetch). */
export async function enginePodcasts({ keywords = ['SaaS founders'], limit = 6 }) {
  const out = [];
  const safeLimit = clampInt(limit, 6, 1, 15);
  for (const kw of toStringArray(keywords, ['SaaS founders']).slice(0, 3)) {
    const r = await fetchJson(`https://itunes.apple.com/search?media=podcast&limit=${safeLimit}&term=${encodeURIComponent(kw)}`);
    for (const p of (r.data?.results || []).slice(0, safeLimit)) {
      let hostEmail = '';
      if (p.feedUrl) {
        const rss = await safeFetchText(p.feedUrl, { timeoutMs: 5000 });
        if (rss.ok) hostEmail = (rss.text.match(/<itunes:email>([^<]+)<\/itunes:email>/i)?.[1] || '').trim();
      }
      out.push({
        keyword: kw,
        podcast_name: p.collectionName || '',
        host_name: p.artistName || '',
        host_email: hostEmail,
        feed_url: p.feedUrl || '',
        primary_genre: p.primaryGenreName || '',
      });
    }
  }
  return out.slice(0, safeLimit * 2);
}

/** 7. Shopify product catalog & installed app-stack detector (SSRF-safe). */
export async function engineShopify({ stores = ['colourpop.com'], limit = 20 }) {
  const out = [];
  const safeLimit = clampInt(limit, 20, 1, 50);
  for (const raw of toStringArray(stores, ['colourpop.com']).slice(0, 3)) {
    const dom = raw.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].trim();
    const [prod, home] = await Promise.all([
      safeFetchJson(`https://${dom}/products.json?limit=${safeLimit}`),
      safeFetchText(`https://${dom}`),
    ]);
    if (prod.blocked_ssrf || home.blocked_ssrf) {
      out.push({ store_domain: dom, blocked_ssrf: true, error: prod.error || home.error });
      continue;
    }
    const apps = SHOPIFY_APPS.filter((a) => new RegExp(a.replace('.', '\\.'), 'i').test(home.text || ''));
    for (const p of (prod.data?.products || []).slice(0, safeLimit)) {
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
  return out.slice(0, safeLimit);
}

/** 8. Substack newsletter archive extractor (SSRF-safe, strips fragments/query). */
export async function engineSubstack({ publications = ['https://www.lennysnewsletter.com'], limit = 10 }) {
  const out = [];
  const safeLimit = clampInt(limit, 10, 1, 30);
  for (const pub of toStringArray(publications, ['https://www.lennysnewsletter.com']).slice(0, 3)) {
    const cleaned = pub.split('#')[0].split('?')[0].replace(/\/+$/, '');
    const base = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    const r = await safeFetchJson(`${base}/api/v1/archive?sort=new&limit=${safeLimit}`);
    if (r.blocked_ssrf) {
      out.push({ publication: pub, blocked_ssrf: true, error: r.error });
      continue;
    }
    for (const p of (Array.isArray(r.data) ? r.data : []).slice(0, safeLimit)) {
      out.push({
        publication: base,
        title: p.title || '',
        subtitle: p.subtitle || '',
        post_date: p.post_date || '',
        canonical_url: p.canonical_url || '',
        reaction_count: p.reaction_count || 0,
        comment_count: p.comment_count || 0,
      });
    }
  }
  return out.slice(0, safeLimit);
}

/** 9. SEC EDGAR Form 4 Code-P executive open-market cash buys. */
export async function engineSecForm4({ limit = 20, minUsd = 10000 }) {
  const safeLimit = clampInt(limit, 20, 1, 40);
  const safeMinUsd = clampInt(minUsd, 10000, 0, 100_000_000);
  const atom = await fetchText(`https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&count=${safeLimit}&output=atom`);
  const links = [...atom.text.matchAll(/href="(https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/[^"]+-index\.htm)"/g)]
    .map((m) => m[1])
    .slice(0, 12);
  const out = [];
  for (const idxUrl of links) {
    const idx = await fetchText(idxUrl, { timeoutMs: 5000 });
    const xmlRel = idx.text.match(/href="(\/Archives\/edgar\/data\/[^"]+\.xml)"/i)?.[1];
    if (!xmlRel || xmlRel.includes('xslF345')) continue;
    const xml = (await fetchText(`https://www.sec.gov${xmlRel}`, { timeoutMs: 5000 })).text;
    if (!/<transactionCode>\s*P\s*<\/transactionCode>/i.test(xml)) continue;
    const ticker = (xml.match(/<issuerTradingSymbol>([^<]+)</)?.[1] || '').trim();
    const issuer = (xml.match(/<issuerName>([^<]+)</)?.[1] || '').trim();
    const insider = (xml.match(/<rptOwnerName>([^<]+)</)?.[1] || '').trim();
    const role = (xml.match(/<officerTitle>([^<]+)</)?.[1] || 'Director/Insider').trim();
    const shares = Number(xml.match(/<transactionShares>\s*<value>([^<]+)</)?.[1] || 0);
    const price = Number(xml.match(/<transactionPricePerShare>\s*<value>([^<]+)</)?.[1] || 0);
    const total = Math.round(shares * price * 100) / 100;
    if (total >= safeMinUsd) {
      out.push({
        ticker,
        issuer_name: issuer,
        insider_name: insider,
        insider_role: role,
        transaction_code: 'P',
        shares_bought: shares,
        price_per_share_usd: price,
        total_usd: total,
        filing_url: idxUrl,
      });
    }
  }
  return out;
}

/** 10. Biotech Phase-3 industry clinical trial completion catalysts. */
export async function engineBiotech({ condition = '', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const condQ = condition ? `&query.cond=${encodeURIComponent(condition)}` : '';
  const url = `https://clinicaltrials.gov/api/v2/studies?filter.overallStatus=ACTIVE_NOT_RECRUITING,RECRUITING&query.term=AREA[Phase]PHASE3+AND+AREA[LeadSponsorClass]INDUSTRY${condQ}&pageSize=${safeLimit}`;
  const r = await fetchJson(url);
  return (r.data?.studies || []).slice(0, safeLimit).map((s) => {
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
