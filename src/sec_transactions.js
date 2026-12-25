import { hasXmlControlOrRepl } from './utils.js';

// Ownership XML is capped by the caller. Parse this subset in one pass without
// fetching schemas, resolving DTDs or interpreting markup inside comments/text.
const SCALE = 10n ** 12n;
const CENT = SCALE * SCALE / 100n;
const ENTITIES = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'" };
function invalid() { throw new Error('SEC filing data unavailable or incomplete.'); }

function decoded(text) {
  return text.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([a-f\d]+));|&/gi, (_, name, dec, hex) => {
    if (name && Object.hasOwn(ENTITIES, name)) return ENTITIES[name];
    const cp = dec ? Number(dec) : parseInt(hex, 16);
    if (!Number.isInteger(cp) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)
        || cp === 0xfffe || cp === 0xffff || (cp < 32 && ![9,10,13].includes(cp))) invalid();
    return String.fromCodePoint(cp);
  });
}

export function parseXml(xml, attributes = false) {
  if (typeof xml !== 'string' || hasXmlControlOrRepl(xml)) invalid();
  const root = { name:'', children:[], text:'' };
  if (attributes) root.attrs = Object.create(null);
  const stack = [root];
  const tag = /<(\/?)([A-Za-z_][\w.-]*)/y;
  const attr = /\s+([:\w.-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
  let i = 0;
  while (i < xml.length) {
    const parent = stack.at(-1);
    if (xml[i] !== '<') {
      const next = xml.indexOf('<', i);
      const end = next < 0 ? xml.length : next;
      const text = xml.slice(i, end);
      if (text.includes(']]>')) invalid();
      parent.text += decoded(text);
      i = end;
      continue;
    }
    if (xml.startsWith('<!--', i) || xml.startsWith('<![CDATA[', i) || xml.startsWith('<?', i)) {
      const cdata = xml.startsWith('<![CDATA[', i);
      const comment = xml.startsWith('<!--', i);
      const close = cdata ? ']]>' : comment ? '-->' : '?>';
      const start = i + (cdata ? 9 : comment ? 4 : 2);
      const end = xml.indexOf(close, start);
      if (end < 0 || (comment && xml.slice(start, end).includes('--'))) invalid();
      if (cdata) parent.text += xml.slice(start, end);
      i = end + close.length;
      continue;
    }
    tag.lastIndex = i;
    const match = tag.exec(xml);
    if (!match) invalid();
    const [,closing,name] = match;
    i = tag.lastIndex;
    const attrs = closing ? null : Object.create(null);
    if (!closing) {
      for (;;) {
        attr.lastIndex = i;
        const pair = attr.exec(xml);
        if (!pair) break;
        if (Object.hasOwn(attrs, pair[1])) invalid();
        attrs[pair[1]] = decoded(pair[2] ?? pair[3]);
        i = attr.lastIndex;
      }
    }
    while (i < xml.length && /\s/.test(xml[i])) i++;
    const empty = !closing && xml[i] === '/';
    if (empty) i++;
    if (xml[i++] !== '>') invalid();
    if (closing) {
      if (parent.name !== name) invalid();
      stack.pop();
    } else {
      if (stack.length > 64) invalid();
      const node = { name, children:[], text:'' };
      if (attributes) node.attrs = attrs;
      parent.children.push(node);
      if (!empty) stack.push(node);
    }
  }
  if (stack.length !== 1 || root.text.trim() || !root.children.length) invalid();
  return root;
}

// Refuse duplicate fields and never search through arbitrary nested text for
// an issuer, reporting owner or price. Keep support for unwrapped fields.
const children = (node, name) => node.children.filter(c => c.name === name);
function child(node, name) {
  const fields = children(node, name);
  if (fields.length > 1) invalid();
  return fields[0];
}
function grouped(node, group, name) {
  const flat = child(node, name);
  const section = child(node, group);
  if (flat && section) invalid();
  return flat || (section && child(section, name));
}
function text(node) {
  if (!node) return null;
  if (node.children.length) invalid();
  return node.text.trim() || null;
}
function value(node) {
  if (!node) return null;
  if (node.text.trim() || node.children.some(c => !['value','footnoteId'].includes(c.name))) invalid();
  return text(child(node, 'value'));
}

function decimal(raw, optional = false) {
  if (raw === null && optional) return null;
  if (raw === null || !/^(?:\d{1,15}(?:\.\d{0,12})?|\.\d{1,12})$/.test(raw)) invalid();
  const [whole, fraction = ''] = raw.split('.');
  return BigInt(whole + fraction.padEnd(12,'0'));
}
export function dollars(amount) {
  const cents = (amount + CENT / 2n) / CENT;
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) invalid();
  return Number(cents) / 100;
}
export const units = amount => amount === null ? null : Number(String(amount) + 'e-12');

function parseTrade(row, table, requireDate) {
  if (row.text.trim()) invalid();
  const code = text(grouped(row, 'transactionCoding', 'transactionCode'))?.toUpperCase();
  if (!code || !/^[A-Z]$/.test(code)) invalid();
  const date = value(child(row, 'transactionDate'));
  if (!date && (requireDate || child(row, 'transactionDate'))) invalid();
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10) !== date)) invalid();
  const amounts = name => value(grouped(row, 'transactionAmounts', name));
  const sideField = grouped(row, 'transactionAmounts', 'transactionAcquiredDisposedCode');
  const side = value(sideField);
  if (sideField && !side) invalid();
  if (side !== null && (!['A','D'].includes(side) || (code === 'P' && side !== 'A') || (code === 'S' && side !== 'D'))) invalid();
  const quantity = decimal(amounts('transactionShares'));
  const price = decimal(amounts('transactionPricePerShare'), true);
  if (!quantity || (table === 'non_derivative' && ['P','S'].includes(code) && !price)) invalid();
  const after = decimal(value(grouped(row, 'postTransactionAmounts', 'sharesOwnedFollowingTransaction')), true);
  return { code, table, date, side, quantity, price, after, securityTitle:value(child(row, 'securityTitle')),
    amount:price === null ? null : quantity * price };
}

// Preserve source order. Unsupported or misplaced transaction markup cannot
// silently become a parsed, empty filing. A real holdings-only filing is valid.
function tradeRows(doc, requireDate) {
  const rows = [];
  let holdings = 0;
  const recognized = new Set();
  function visit(container, prefix = '') {
    if (container.text.trim()) invalid();
    for (const node of container.children) {
      if (!prefix && ['nonDerivativeTable','derivativeTable'].includes(node.name)) {
        visit(node, node.name.slice(0,-5));
      } else if (['nonDerivativeTransaction','derivativeTransaction'].includes(node.name)) {
        if (prefix && node.name !== prefix + 'Transaction') invalid();
        recognized.add(node);
        rows.push(parseTrade(node, node.name === 'derivativeTransaction' ? 'derivative' : 'non_derivative', requireDate));
      } else if (['nonDerivativeHolding','derivativeHolding'].includes(node.name)) {
        if ((prefix && node.name !== prefix + 'Holding') || !value(child(node, 'securityTitle'))) invalid();
        holdings++;
      } else if (prefix) invalid();
    }
  }
  visit(doc);
  let codes = 0;
  function validate(node) {
    if (/^(?:non)?derivativeTransaction$/i.test(node.name) && !recognized.has(node)) invalid();
    if (node.name === 'transactionCode') codes++;
    for (const c of node.children) validate(c);
  }
  validate(doc);
  if (codes !== rows.length || (requireDate && !rows.length && !holdings)) invalid();
  return rows;
}

function ownerDetails(doc) {
  const groups = children(doc, 'reportingOwner');
  const bare = children(doc, 'rptOwnerName');
  if (groups.length && bare.length) invalid();
  const names = groups.length
    ? groups.map(owner => text(grouped(owner, 'reportingOwnerId', 'rptOwnerName')))
    : bare.map(text);
  if (!names.length || names.some(name => !name)) invalid();
  const owner = groups[0] || doc;
  const role = key => text(grouped(owner, 'reportingOwnerRelationship', key));
  const active = key => /^(1|true)$/i.test(role(key));
  const title = names.length > 1 ? 'Joint filing' : role('officerTitle') ||
    (active('isDirector') ? 'Director' : active('isTenPercentOwner') ? '10% Owner' : 'Insider');
  return { names, title };
}

// For a full submission the SGML header supplies a second, independent list
// of reporting parties. A bare ownership XML read has no such header.
export function ownershipFiling(xml, cik, form, ownerCiks) {
  const root = parseXml(xml);
  const doc = child(root, 'ownershipDocument');
  if (!doc || root.children.length !== 1 || doc.text.trim()) invalid();
  const issuer = text(grouped(doc, 'issuer', 'issuerCik'));
  const ticker = text(grouped(doc, 'issuer', 'issuerTradingSymbol'));
  if (!issuer || !/^\d{1,10}$/.test(issuer) || issuer.padStart(10, '0') !== cik ||
      !ticker || text(child(doc, 'documentType'))?.toUpperCase() !== form) invalid();
  const result = { ticker:ticker.toUpperCase(), ...ownerDetails(doc), rows:tradeRows(doc, true) };
  if (ownerCiks) {
    const issuerName = text(grouped(doc, 'issuer', 'issuerName'));
    const ids = children(doc, 'reportingOwner').map(owner => {
      const id = text(grouped(owner, 'reportingOwnerId', 'rptOwnerCik'));
      if (!id || !/^\d{1,10}$/.test(id) || !Number(id)) invalid();
      return id.padStart(10, '0');
    });
    if (!issuerName || !ids.length || new Set(ids).size !== ids.length ||
        ids.sort().join(',') !== [...ownerCiks].sort().join(',')) invalid();
    result.issuerName = issuerName;
  }
  return result;
}

export function transactionTotals(xml) {
  const root = parseXml(xml);
  const doc = child(root, 'ownershipDocument');
  if (doc && root.children.length !== 1) invalid();
  return purchaseTotals(tradeRows(doc || root, false));
}

export function purchaseTotals(rows) {
  let shares=0n, amount=0n, dated=true;
  const dates = new Set();
  for (const trade of rows) {
    if (trade.table !== 'non_derivative' || trade.code !== 'P') continue;
    shares += trade.quantity;
    amount += trade.amount;
    if (trade.date) dates.add(trade.date);
    else dated = false;
  }
  if (!shares) return null;
  if (shares > BigInt(Number.MAX_SAFE_INTEGER)*SCALE) invalid();
  const divisor = shares*SCALE;
  const priceCents = (amount*100n+divisor/2n)/divisor;
  if (priceCents > BigInt(Number.MAX_SAFE_INTEGER)) invalid();
  return { transaction_date:dated && dates.size===1 ? [...dates][0] : '', transaction_dates:[...dates].sort(),
    transaction_code:'P', shares_bought:units(shares), total_usd:dollars(amount),
    price_per_share_usd:Number(priceCents)/100 };
}
