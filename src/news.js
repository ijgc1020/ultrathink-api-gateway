import { hasAsciiControl, hasXmlControlOrRepl } from './utils.js';

// Only forward explicit provider delays. Do not shorten long waits, guess
// reset times from response text or expose the raw header to the caller.
function retryDelay(value) {
  if (!value) return;
  let seconds;
  if (/^\d+$/.test(value)) seconds = Number(value);
  else {
    const date = Date.parse(value);
    if (!Number.isFinite(date) || new Date(date).toUTCString() !== value) return;
    seconds = Math.ceil((date - Date.now()) / 1000);
  }
  if (Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 86400) return seconds;
}

// Shared by archive JSON and RSS. Use explicit signals, never keywords from
// a post, a headline, an error page or a publication URL.
export function sourceIssue(source, index, response) {
  const {status, headers, blocked_ssrf} = response;
  const detail = {source, source_index:index, upstream_status:blocked_ssrf ? 0 : status};
  const issue = (reason, guidance) => ({...detail, reason, guidance});
  if (response.timedOut) return issue('timeout', 'The source exceeded the request deadline. Retry later.');
  if (blocked_ssrf) return issue('blocked_url', 'Use the public publication homepage without credentials.');
  if ([401,403,451].includes(status) || headers?.get('cf-mitigated') === 'challenge') {
    return issue('access_restricted', 'The source restricted access. Stop automatic retries.');
  }
  if (status === 429 || status === 503) {
    const delay = retryDelay(headers?.get('retry-after'));
    if (delay) detail.retry_after_seconds = delay;
    const wait = delay ? 'Wait at least ' + delay + ' seconds before retrying.' : 'Pause requests and retry later.';
    return status === 429 ? issue('rate_limited', 'The source rate-limited this request. ' + wait)
      : issue('unavailable', 'The source is unavailable. ' + wait);
  }
  if ([404,410].includes(status)) return issue('not_found', 'Check that this public feed exists.');
  if (status === 206 || headers?.has('content-range') || (status === 200 && !response.ok)) {
    return issue('incomplete', 'The source returned incomplete or oversized data. Retry later.');
  }
  if (status === 200) return issue('invalid_response', 'The source returned an unrecognized feed. Check the public source.');
  return issue('unavailable', 'The source did not return a usable feed. Retry later.');
}

/** Read the RSS subset returned by Google News. No DOM or external entity resolution. */
const malformed = () => { throw new Error('Invalid Google News RSS'); };
const fields = new Set(['title', 'link', 'source', 'pubDate']);
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

// Decode exactly once. CDATA is literal and never passed through this decoder.
function xmlText(value) {
  if (!value.includes('&')) return value;
  return value.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([0-9a-fA-F]+));|&/g, (_, name, dec, hex) => {
    if (name) return entities[name];
    const cp = dec ? Number(dec) : parseInt(hex, 16);
    if (!Number.isInteger(cp) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) ||
        cp === 0xfffe || cp === 0xffff || (cp < 32 && ![9, 10, 13].includes(cp))) malformed();
    return String.fromCodePoint(cp);
  });
}

// Zero-alloc XML entity syntax validator for discarded elements (e.g. <description>).
function validateXmlEntities(value) {
  let pos = 0;
  while ((pos = value.indexOf('&', pos)) !== -1) {
    const semi = value.indexOf(';', pos + 1);
    if (semi === -1) malformed();
    const c1 = value.charCodeAt(pos + 1);
    if (c1 === 35) { // '#'
      const c2 = value.charCodeAt(pos + 2);
      let cp = 0;
      if (c2 === 120) { // 'x'
        if (semi <= pos + 3) malformed();
        for (let i = pos + 3; i < semi; i++) {
          const ch = value.charCodeAt(i);
          const d = ch >= 48 && ch <= 57 ? ch - 48
            : ch >= 65 && ch <= 70 ? ch - 55
            : ch >= 97 && ch <= 102 ? ch - 87 : -1;
          if (d < 0) malformed();
          cp = cp * 16 + d;
          if (cp > 0x10ffff) malformed();
        }
      } else {
        if (semi <= pos + 2) malformed();
        for (let i = pos + 2; i < semi; i++) {
          const ch = value.charCodeAt(i);
          if (ch < 48 || ch > 57) malformed();
          cp = cp * 10 + (ch - 48);
          if (cp > 0x10ffff) malformed();
        }
      }
      if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) || cp === 0xfffe || cp === 0xffff ||
          (cp < 32 && cp !== 9 && cp !== 10 && cp !== 13)) malformed();
    } else {
      const len = semi - pos - 1;
      let ok = false;
      if (len === 2) {
        const c2 = value.charCodeAt(pos + 2);
        ok = (c1 === 108 || c1 === 103) && c2 === 116; // lt, gt
      } else if (len === 3) {
        ok = c1 === 97 && value.charCodeAt(pos + 2) === 109 && value.charCodeAt(pos + 3) === 112; // amp
      } else if (len === 4) {
        ok = (c1 === 113 && value.charCodeAt(pos + 2) === 117 && value.charCodeAt(pos + 3) === 111 && value.charCodeAt(pos + 4) === 116) // quot
          || (c1 === 97 && value.charCodeAt(pos + 2) === 112 && value.charCodeAt(pos + 3) === 111 && value.charCodeAt(pos + 4) === 115); // apos
      }
      if (!ok) malformed();
    }
    pos = semi + 1;
  }
}

export function articleUrl(value) {
  if (!/^https?:\/\/[^\s\\]+$/i.test(value) || hasAsciiControl(value) || value.includes('<') || value.includes('>')) malformed();
  const result = new URL(value);
  if (!result.hostname || result.username || result.password) malformed();
  return value;
}

function article(item) {
  if (!item.title || !item.link) malformed();
  const date = item.pubDate || '';
  if (date && (!/\d{4}/.test(date) || !Number.isFinite(Date.parse(date)))) malformed();
  return {
    title: item.title, link: articleUrl(item.link), pubDate: date,
    source: item.source || '', sourceUrl: item.sourceUrl ? articleUrl(item.sourceUrl) : '',
  };
}

// Check the identity and shape before promoting a regional snapshot to L1.
export function validNewsWindow(hit, query, ttl, maxAgeSec = null) {
  if (!hit || typeof hit !== 'object') return false;
  try {
    const age = Date.now() - Date.parse(hit.fetched);
    const maxMs = maxAgeSec != null ? maxAgeSec * 1000 : Math.min(ttl, 180) * 1000;
    if (!(age >= -60_000 && age < maxMs) || hit.sourceIssues || !Array.isArray(hit.rows) ||
        !hit.rows.length || hit.rows.length>50) return false;
    const seen = new Set();
    for (const row of hit.rows) {
      if (row?.query!==query || row.error || row.partial || seen.has(row.google_news_url) ||
          ['title','google_news_url','source_name','source_url','published_utc'].some(k=>typeof row[k]!=='string')) return false;
      article({title:row.title.trim(), link:row.google_news_url, pubDate:row.published_utc,
        source:row.source_name, sourceUrl:row.source_url});
      seen.add(row.google_news_url);
    }
    return true;
  } catch {
    return false;
  }
}

// Only direct feed metadata can assert completion. A story about an
// outage, embedded markup or a publisher title is not a status signal.
const stateField = /^(?:status|ok|success|complete|partial|incomplete|truncated|errors?|fault|failed)$/i;
function checkState(key, raw) {
  const value = raw.trim();
  const good = /^status$/i.test(key) ? /^(?:ok|success|complete|200)$/i :
    /^(?:ok|success|complete)$/i.test(key) ? /^(?:true|1)$/i : /^(?:false|0)$/i;
  if (!good.test(value)) malformed();
}

/** Validate all items, including records beyond the requested output limit. */
export function readNewsItems(xml, limit) {
  return readFeed(xml,limit);
}

// A bounded podcast read covers channel metadata, never episode contacts.
// Only allow a capped prefix after parsing the start of an actual episode.
export function readPodcastContact(xml, capped = false) {
  const header = Object.create(null);
  readFeed(xml,0,header,capped);
  if (!header.title) malformed();
  const email = header['itunes:email'] || '';
  return email.length <= 254 && /^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(email) ? email : '';
}

function readFeed(xml, limit, podcast = null, capped = false) {
  if (capped) xml=xml.replace(/\ufffd$/,'');
  if (!xml || hasXmlControlOrRepl(xml)) malformed();
  const token = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)|[^<]+/y;
  const attr = /\s+([\w:.-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
  const end = /\s*(\/?)>/y;
  const stack = [], rows = [], seen = new Set();
  let root = false, channel = false, item, cursor = 0;
  let hasPresentation = false;
  const close = name => {
    const frame = stack.pop();
    if (!frame || frame.name !== name) malformed();
    if (frame.state) checkState(name,frame.text);
    else if (frame.field) frame.field[name] = frame.text.trim();
    if (!podcast && name === 'item') {
      const row = article(item);
      if (rows.length < limit && !seen.has(row.link)) { rows.push(row); seen.add(row.link); }
      item = null;
    }
  };
  while (cursor < xml.length) {
    token.lastIndex = cursor;
    const match = token.exec(xml);
    if (!match) malformed();
    cursor = token.lastIndex;
    const [raw, closing, name] = match;
    if (closing) { close(closing); continue; }
    if (raw.startsWith('<!--') || raw.startsWith('<?')) continue;
    const parent = stack.at(-1);
    if (!name) {
      if (parent?.field || parent?.state) {
        parent.text += raw.startsWith('<![CDATA[') ? raw.slice(9, -3) : xmlText(raw);
      } else if (!parent || parent.name === 'rss' || parent.name === 'channel' || parent.name === 'item') {
        const text = raw.startsWith('<![CDATA[') ? raw.slice(9, -3) : xmlText(raw);
        if (text.trim()) malformed();
      } else if (!raw.startsWith('<![CDATA[') && raw.includes('&')) {
        validateXmlEntities(raw);
      }
      continue;
    }
    if (parent?.field || parent?.state || stack.length >= 32) malformed();
    let attrs = null;
    let selfClosing = false;
    if (xml.charCodeAt(cursor) === 62) {
      cursor++;
    } else {
      attrs = Object.create(null);
      attr.lastIndex = cursor;
      for (let a; (a = attr.exec(xml));) {
        if (a[1] in attrs) malformed();
        attrs[a[1]] = xmlText(a[2] ?? a[3]);
        cursor = attr.lastIndex;
      }
      end.lastIndex = cursor;
      const finish = end.exec(xml);
      if (!finish) malformed();
      selfClosing = Boolean(finish[1]);
      cursor = end.lastIndex;
    }
    if (!parent) {
      if (root || !(name==='rss' || (podcast && name==='feed'))) malformed();
      if (name==='feed') channel=true;
      root = true;
    } else if (podcast && parent.name==='rss' && name==='script' && !channel && !hasPresentation &&
        attrs?.xmlns==='http://www.w3.org/1999/xhtml' && /^https:\/\/[^\s]+$/.test(attrs.src || '')) {
      // Some podcast hosts insert an empty XHTML element for web readers.
      // Consume just that element. Never request its source or interpret markup.
      if (!selfClosing) {
        const emptyClose = /\s*<\/script\s*>/y;
        emptyClose.lastIndex = cursor;
        if (!emptyClose.test(xml)) malformed();
        cursor = emptyClose.lastIndex;
      }
      hasPresentation = true;
      continue;
    } else if (name === 'rss' || (parent.name === 'rss' && name !== 'channel')) malformed();
    if (name === 'channel') {
      if (channel || parent?.name !== 'rss') malformed();
      channel = true;
    }
    const commonTag = name === 'item' || name === 'title' || name === 'link' || name === 'pubDate' ||
      name === 'description' || name === 'guid' || name === 'source' || name === 'channel' || name === 'rss';
    if (!commonTag && /^(?:[\w.-]+:)?(?:errors?|fault|partial|incomplete|truncated)$/i.test(name)) malformed();
    const header = parent?.name==='channel' || (parent?.name==='feed' && stack.length===1);
    if (!podcast) {
      if (!commonTag && /^(?:[\w.-]+:)?(?:entry|feed)$/i.test(name)) malformed();
      if (attrs && (name==='rss' || name==='channel' || name==='item')) {
        for (const key in attrs) if (stateField.test(key)) checkState(key,attrs[key]);
      }
    }
    if (name==='item' && parent?.name!=='channel') malformed();
    if (podcast && capped && header && (name==='item' || name==='entry')) return;
    if (!podcast && name==='item') item=Object.create(null);
    let field = !podcast && parent?.name==='item' && fields.has(name) ? item : null;
    if (podcast) {
      const owner = parent?.name==='itunes:owner' &&
        (stack.at(-2)?.name==='channel' || (stack.at(-2)?.name==='feed' && stack.length===2));
      if ((header && name==='title') || ((header || owner) && name==='itunes:email')) field = podcast;
    }
    if (field && name in field) malformed();
    if (field && name === 'source' && attrs?.url !== undefined) item.sourceUrl = attrs.url.trim();
    const state = !podcast && !commonTag && (header || parent?.name==='item') && stateField.test(name);
    stack.push({ name, field, state, text: '' });
    if (selfClosing) close(name);
  }
  if (!root || !channel || stack.length) malformed();
  return rows;
}
