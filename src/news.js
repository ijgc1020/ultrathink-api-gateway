/** Read the RSS subset returned by Google News. No DOM or external entity resolution. */
const malformed = () => { throw new Error('Invalid Google News RSS'); };
const fields = new Set(['title', 'link', 'source', 'pubDate']);
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

// Decode exactly once. CDATA is literal and never passed through this decoder.
function xmlText(value) {
  return value.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([0-9a-fA-F]+));|&/g, (_, name, dec, hex) => {
    if (name) return entities[name];
    const cp = dec ? Number(dec) : parseInt(hex, 16);
    if (!Number.isInteger(cp) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) ||
        cp === 0xfffe || cp === 0xffff || (cp < 32 && ![9, 10, 13].includes(cp))) malformed();
    return String.fromCodePoint(cp);
  });
}

function articleUrl(value) {
  if (!/^https?:\/\/[^\s\\]+$/i.test(value) || /[\u0000-\u001f<>]/.test(value)) malformed();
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

/** Validate all items, including records beyond the requested output limit. */
export function readNewsItems(xml, limit) {
  if (!xml || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/.test(xml)) malformed();
  const token = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)|[^<]+/y;
  const attr = /\s+([\w:.-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
  const end = /\s*(\/?)>/y;
  const stack = [], rows = [], seen = new Set();
  let root = false, channel = false, item, cursor = 0;
  const close = name => {
    const frame = stack.pop();
    if (!frame || frame.name !== name) malformed();
    if (frame.field) item[name] = frame.text.trim();
    if (name === 'item') {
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
      const cdata = raw.startsWith('<![CDATA[');
      const text = cdata ? raw.slice(9, -3) : xmlText(raw);
      if (parent?.field) parent.text += text;
      else if ((!parent || ['rss','channel','item'].includes(parent.name)) && text.trim()) malformed();
      continue;
    }
    if (parent?.field || stack.length >= 32) malformed();
    const attrs = Object.create(null);
    attr.lastIndex = cursor;
    for (let a; (a = attr.exec(xml));) {
      if (a[1] in attrs) malformed();
      attrs[a[1]] = xmlText(a[2] ?? a[3]);
      cursor = attr.lastIndex;
    }
    end.lastIndex = cursor;
    const finish = end.exec(xml);
    if (!finish) malformed();
    cursor = end.lastIndex;
    if (!parent) {
      if (root || name !== 'rss') malformed();
      root = true;
    } else if (name === 'rss' || (parent.name === 'rss' && name !== 'channel')) malformed();
    if (name === 'channel') {
      if (channel || parent?.name !== 'rss') malformed();
      channel = true;
    }
    if (/^(error|errors|fault|partial|incomplete|truncated)$/i.test(name)) malformed();
    if (name === 'item') {
      if (parent?.name !== 'channel') malformed();
      item = Object.create(null);
    }
    const field = parent?.name === 'item' && fields.has(name);
    if (field && name in item) malformed();
    if (field && name === 'source' && attrs.url !== undefined) item.sourceUrl = attrs.url.trim();
    stack.push({ name, field, text: '' });
    if (finish[1]) close(name);
  }
  if (!root || !channel || stack.length) malformed();
  return rows;
}
