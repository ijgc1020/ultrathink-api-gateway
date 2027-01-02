import { runEdgeCached } from './edge_cache.js';
import { lookupPublished } from './hts.js';
/** Cross-Nation & Foreign-Language Arbitrage Engines v3.1 (parallel recalls, cf.cacheTtl, injection-safe). */

import { FeedUnavailable } from './engines_core.js';
import { clampInt, completeJson, completeRecord, fetchJson, fetchText, hasAsciiControl, hasText, parseOptionalNumber, parseRssItems, round, sanitizeOdsql, sanitizeToken, toStringArray, validPage } from './utils.js';
export { completeJson, completeRecord };

const TW_INDUSTRY_MAP = {
  半導體業: 'Semiconductor', 電腦及週邊設備業: 'Computers & Peripherals', 電子零組件業: 'Electronic Components',
  通信網路業: 'Communications & Networking', 光電業: 'Optoelectronics', 其他電子業: 'Other Electronics',
  電子通路業: 'Electronic Products Distribution', 資訊服務業: 'Information Services', 金融保險業: 'Financial & Insurance',
  航運業: 'Shipping & Transportation', 生技醫療業: 'Biotech & Medical', 電機機械: 'Electric Machinery',
  建材營造: 'Building Materials & Construction', 鋼鐵工業: 'Iron & Steel', 水泥工業: 'Cement', 貿易百貨: 'Trading & Consumer',
};

const TW_SYMBOL_EN = {
  '2330': 'TSMC (Taiwan Semiconductor Manufacturing)', '2317': 'Hon Hai Precision (Foxconn)', '2454': 'MediaTek',
  '2382': 'Quanta Computer', '6669': 'Wiwynn Corporation', '2308': 'Delta Electronics', '3711': 'ASE Technology Holding',
  '2303': 'UMC (United Microelectronics)', '3231': 'Wistron Corporation', '2376': 'Gigabyte Technology', '2357': 'ASUSTeK Computer',
};

const SEC301_RE = /\b99\d\d\.|chapter 99|section 301/i;
const asArray = (v) => (Array.isArray(v) ? v : v ? [v] : []);
function sourceNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value.trim())) return null;
  return parseOptionalNumber(value.replaceAll(',', ''));
}

const percent = value => sourceNumber(value) == null ? null : round(sourceNumber(value));

function feedError(source, status) {
  return Object.assign(new FeedUnavailable(source, status || 503), { statusCode: 503 });
}

function inputError(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

// These feeds request the first page only. Uses shared validPage(rows, total) from utils.js.

// The same TWSE endpoint serves a JSON array or a UTF-8 CSV file. Parse
// complete records, including embedded newlines, before filtering by symbol.
function decodeTwse(text) {
  const invalid = () => feedError('TWSE', 200);
  if (!text || text.includes('\0') || text.includes('\ufffd')) throw invalid();
  if (text.trimStart().startsWith('[')) {
    try { return JSON.parse(text); } catch { throw invalid(); }
  }
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n?|\n|$)/y;
  let keys, cells = [];
  const rows = [];
  while (field.lastIndex < text.length) {
    const m = field.exec(text);
    if (!m || cells.length >= 64) throw invalid();
    cells.push(m[1] === undefined ? m[2] : m[1].replaceAll('""', '"'));
    if (m[3] === ',') {
      if (field.lastIndex < text.length) continue;
      cells.push(''); // optional final field, no trailing line break
    }
    if (!keys) {
      keys = cells.map(k => k.trim());
      if (keys.includes('') || new Set(keys).size !== keys.length ||
          !['公司代號','公司名稱','資料年月','營業收入-當月營收'].every(k => keys.includes(k))) throw invalid();
    } else {
      if (cells.length !== keys.length || rows.length >= 10000) throw invalid();
      rows.push(Object.fromEntries(keys.map((key,i) => [key,cells[i]])));
    }
    cells = [];
  }
  if (cells.length) throw invalid();
  return rows;
}

/** 11. Taiwan TWSE Monthly Revenue (edge-cached 1h). */
export async function engineTaiwanRevenue({ symbols = [], industry = '', minYoyPct = null, limit = 25 }) {
  const safeLimit = clampInt(limit, 25, 1, 100);
  const safeMinYoy = parseOptionalNumber(minYoyPct);
  const r = await fetchText('https://openapi.twse.com.tw/v1/opendata/t187ap05_L', {
    headers: { accept: 'application/json, text/csv' }, timeoutMs: 12000, maxBytes: 2_500_000, requireComplete: true, cfCacheTtl: 3600,
  });
  if (!r.ok || r.status !== 200 || r.headers?.has('content-range')) throw feedError('TWSE', r.status);
  const data = decodeTwse(r.text);
  if (!Array.isArray(data) || !data.length) throw feedError('TWSE', r.status);
  const seen = new Set();
  const symSet = new Set(toStringArray(symbols, []));
  const indLow = String(industry || '').toLowerCase().trim();
  const rows = [];
  for (const item of data) {
    const code = item?.['公司代號'];
    const period = item?.['資料年月'];
    const revenue = sourceNumber(item?.['營業收入-當月營收']);
    if (!completeRecord(item) || typeof code !== 'string' || !/^\d{4,6}[A-Za-z]?$/.test(code) ||
        !hasText(item['公司名稱']) || !hasText(period) || Math.abs(revenue) > Number.MAX_SAFE_INTEGER
      || !/^\d{3}(?:0[1-9]|1[0-2])$/.test(period) || revenue == null) throw feedError('TWSE', r.status);
    if (seen.has(code)) throw feedError('TWSE', r.status);
    seen.add(code);
    if (symSet.size && !symSet.has(code)) continue;
    const rawInd = String(item['產業別'] || '').trim();
    const indEn = TW_INDUSTRY_MAP[rawInd] || rawInd;
    if (indLow && !indEn.toLowerCase().includes(indLow) && !rawInd.includes(industry)) continue;
    const yoy = sourceNumber(item['營業收入-去年同月增減(%)']);
    if (safeMinYoy !== null && (yoy == null || yoy < safeMinYoy)) continue;
    rows.push({
      ticker: `${code}.TW`, company_code: code, company_name_zh: item['公司名稱'] || '',
      company_name_en: TW_SYMBOL_EN[code] || item['公司名稱'] || '', industry_en: indEn, industry_zh: rawInd,
      period_iso: `${Number(period.slice(0, 3)) + 1911}-${period.slice(3)}`,
      monthly_revenue_twd_thousands: revenue,
      prior_month_twd_thousands: sourceNumber(item['營業收入-上月營收']),
      prior_year_month_twd_thousands: sourceNumber(item['營業收入-去年當月營收']),
      mom_change_pct: percent(item['營業收入-上月比較增減(%)']), yoy_change_pct: percent(yoy),
      ytd_revenue_twd_thousands: sourceNumber(item['累計營業收入-當月累計營收']),
      ytd_change_pct: percent(item['累計營業收入-前期比較增減(%)']), note_zh: item['備註'] || '',
    });
  }
  rows.sort((a, b) => b.monthly_revenue_twd_thousands - a.monthly_revenue_twd_thousands);
  return rows.slice(0, safeLimit);
}

export class TariffSourceUnavailable extends Error {
  constructor(status, source = 'USITC') {
    super(source + ' tariff data unavailable. Retry later or check the official tariff service.');
    this.statusCode = 503;
    this.officialUrl = source === 'HMRC' ? 'https://www.trade-tariff.service.gov.uk/' : 'https://hts.usitc.gov/';
    this.source = source;
    this.status = status;
  }
}

export class KybSourceUnavailable extends Error {
  constructor(status, source = 'KYB_REGISTRY') {
    super(status === 200 ? `${source} returned incomplete or inconsistent data.` : `${source} lookup unavailable (HTTP ${status || 'error'})`);
    this.name = 'KybSourceUnavailable';
    this.source = source;
    this.status = status || 503;
    this.statusCode = 503;
  }
}

function validTariffRecord(row) {
  return completeRecord(row) && (hasText(row.htsno) || hasText(row.description)) &&
    (row.htsno == null || (typeof row.htsno === 'string' && /^[\d. ]*$/.test(row.htsno))) &&
    ['description','general','other','special'].every(k => row[k] == null || typeof row[k] === 'string') &&
    (row.units == null || (Array.isArray(row.units) && row.units.every(x=>typeof x==='string'))) &&
    (row.footnotes == null || (Array.isArray(row.footnotes) && row.footnotes.every(x=>hasText(x?.value))));
}

/** 12. 10-Digit USITC HTS + UK HMRC Trade Tariff Lookup. */
export async function engineTariffLookup({ keyword = 'laptop', country = 'US', limit = 15 }, source, assets, ctx = null) {
  if (typeof country !== 'string' || !hasText(keyword) || keyword.length>120 || hasAsciiControl(keyword))
    throw inputError('Enter a commodity code or a short search phrase.');
  keyword = keyword.trim();
  const safeLimit = clampInt(limit, 15, 1, 50);
  const cc = country.trim().toUpperCase();
  if (!['US', 'UK', 'GB'].includes(cc)) {
    const error = new Error('Select the US or UK tariff schedule.');
    error.statusCode = 400;
    throw error;
  }
  if (cc === 'UK' || cc === 'GB') {
    const r = await fetchJson(`https://www.trade-tariff.service.gov.uk/api/v2/search?q=${encodeURIComponent(keyword)}`, { cfCacheTtl: 3600 });
    const attrs = r.data?.data?.attributes;
    if (!completeJson(r) || !completeRecord(attrs)) {
      throw new TariffSourceUnavailable(r.status, 'HMRC');
    }
    if (attrs.type === 'exact_match') {
      if (!hasText(attrs.entry?.id) || !hasText(attrs.entry.endpoint)) throw new TariffSourceUnavailable(r.status,'HMRC');
      return [{ jurisdiction: 'UK_HMRC', code: attrs.entry.id, endpoint: attrs.entry.endpoint, match_type: attrs.type, keyword }];
    }
    const items = attrs.goods_nomenclature_match?.commodities;
    if (!Array.isArray(items) || items.some(c => !completeRecord(c?._source) ||
        !hasText(c._source.goods_nomenclature_item_id) || !hasText(c._source.description) ||
        typeof c._source.declarable !== 'boolean')) {
      throw new TariffSourceUnavailable(r.status, 'HMRC');
    }
    return items.slice(0, safeLimit).map((c) => ({
      jurisdiction: 'UK_HMRC', hts_code: c._source?.goods_nomenclature_item_id || '',
      description: c._source?.description || '', declarable: c._source.declarable,
    }));
  }
  if (source === 'published') {
    try {
      return await lookupPublished(keyword, safeLimit, assets, ctx);
    } catch (err) {
      if (err instanceof TypeError) throw err;
      throw new TariffSourceUnavailable(err?.statusCode || 503, 'USITC');
    }
  }
  const r = await fetchJson('https://hts.usitc.gov/reststop/search?keyword='+encodeURIComponent(keyword), { requireFull200:true });
  if (!completeJson(r) || !Array.isArray(r.data) || !r.data.every(validTariffRecord)) {
    throw new TariffSourceUnavailable(r.status);
  }
  // Match the entire result set before applying the display limit.
  const digits = keyword.replace(/[. ]/g,'');
  if (/^\d{10}$/.test(digits)) {
    const exact = r.data.filter(row => row.htsno?.replace(/[. ]/g,'')===digits);
    if (exact.length>1) throw new TariffSourceUnavailable(r.status);
    if (exact.length) {
      const row = exact[0];
      if (!row.general?.trim() && digits.slice(0,2)<'98') {
        const parents = r.data.filter(item => item.htsno?.replace(/[. ]/g,'')===digits.slice(0,8));
        if (parents.length===1 && parents[0].general?.trim()) {
          const parent = parents[0];
          row.general = parent.general;
          row.other = parent.other;
          row.special = parent.special;
          row.rate_provision = parent.htsno;
          row.footnotes = [...(parent.footnotes||[]),...(row.footnotes||[])];
        }
      }
      r.data = [row,...r.data.filter(x=>x!==row)];
    }
  }
  return r.data.slice(0, safeLimit).map((row) => {
    const fns = Array.isArray(row.footnotes) ? row.footnotes : [];
    return {
      jurisdiction: 'US_USITC', hts_code: row.htsno || '', description: row.description || '',
      ...(row.rate_provision ? {rate_provision:row.rate_provision} : {}),
      general_duty: row.general || '', special_duty: row.special || '', column2_duty: row.other || '', units: row.units || [],
      has_section_301_ch99_note: fns.some((f) => SEC301_RE.test(f?.value || '')),
      footnotes: fns.map((f) => f?.value).filter(Boolean).slice(0, 3),
    };
  });
}

/** 13. Official EU TED v3 Multi-Country Procurement Tenders API. */
export async function engineEuTedTenders({ countries = [], keyword = '', daysBack = 14, limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const since = new Date(Date.now() - clampInt(daysBack, 14, 1, 90) * 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');
  const clauses = [`publication-date >= ${since}`];
  const validCountries = toStringArray(countries).map(c => c.toUpperCase());
  if (validCountries.some(c => !/^[A-Z]{3}$/.test(c))) throw inputError('Use three-letter country codes such as DEU or FRA.');
  if (validCountries.length) clauses.push(`buyer-country IN (${validCountries.join(' ')})`);
  const cleanKw = sanitizeOdsql(keyword);
  if (cleanKw) clauses.push(`FT~"${cleanKw}"`);
  const r = await fetchJson('https://api.ted.europa.eu/v3/notices/search', {
    method: 'POST',
    jsonBody: {
      query: clauses.join(' AND '),
      fields: ['publication-number', 'notice-title', 'buyer-name', 'buyer-country', 'publication-date', 'deadline-receipt-tender-date-lot'],
      page: 1, limit: safeLimit,
    },
  });
  const payload = r.data;
  if (!completeJson(r) || payload.timedOut !== false || !validPage(payload.notices, payload.totalNoticeCount)) {
    throw feedError('EU_TED', r.status);
  }
  const pickText = (obj) => {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    const p = Array.isArray(obj) ? obj[0] : (obj.eng || obj.deu || obj.fra || obj.spa || Object.values(obj)[0]);
    const value = Array.isArray(p) ? p[0] : p;
    return hasText(value) ? value : '';
  };
  if (payload.notices.some(n => !completeRecord(n) || !hasText(n['publication-number']) ||
    !hasText(n['publication-date']) || !pickText(n['notice-title']))) throw feedError('EU_TED', r.status);
  return payload.notices.slice(0, safeLimit).map((n) => ({
    publication_number: n['publication-number'] || '', publication_date: n['publication-date'] || '',
    deadline_date: pickText(n['deadline-receipt-tender-date-lot']), buyer_country: pickText(n['buyer-country']),
    buyer_name: pickText(n['buyer-name']), title: pickText(n['notice-title']),
    xml_url: n.links?.xml?.MUL || `https://ted.europa.eu/en/notice/${n['publication-number']}/xml`,
    notice_url: `https://ted.europa.eu/en/notice/-/detail/${n['publication-number']}`,
  }));
}

/** 14. Registry search and EU VAT checks. Validation failures are distinct from no match. */
export class KybInvalidInput extends Error {
  constructor(message) {
    super(message);
    this.name = 'KybInvalidInput';
    this.statusCode = 400;
  }
}

const rowObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

function requirePayload(ok, source) {
  if (!ok) throw new KybSourceUnavailable(200, source + '_INVALID_RESPONSE');
}

// A 206 payload, explicit partial flag or error object is never complete evidence.
// completeRecord and completeJson are imported and re-exported from ./utils.js.

function validResultSet(payload, total) {
  if (!completeRecord(payload) || !Array.isArray(payload.results)) return false;
  return total == null || (Number.isInteger(total) && total >= payload.results.length
    && (total === 0 || payload.results.length > 0));
}

const registryIds = new Map([
  ['PL', [10, 'Provide a 10-digit Polish NIP.']],
  ['CZ', [8, 'Provide an 8-digit Czech ICO.']],
  ['BR', [14, 'Provide a 14-digit Brazilian CNPJ.']],
]);
export function registryTarget(country, query) {
  const rule = registryIds.get(country);
  if (!rule) return query;
  const [digits,message] = rule;
  const value = query.replace(/[ ./-]/g, '');
  if (!/^\d+$/.test(value) || value.length !== digits || /^0+$/.test(value)) throw new KybInvalidInput(message);
  return value;
}

function normalizeSiren(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return '';
  const id = String(value).trim().replace(/\s/g, '');
  return /^\d{9}$/.test(id) && id !== '000000000' ? id : '';
}

const FR_REGISTER_AUTHORITIES = new Set(['RA000189', 'RA000192']); // SIRENE and RCS
function mapGleifRows(data) {
  requirePayload(completeRecord(data) && Array.isArray(data.data), 'GLEIF_GLOBAL_LEI');
  if (data.meta?.pagination?.total != null) {
    requirePayload(validPage(data.data, data.meta.pagination.total), 'GLEIF_GLOBAL_LEI');
  }
  return data.data.map((rec) => {
    const e = rec?.attributes?.entity;
    requirePayload(completeRecord(rec) && completeRecord(e) && hasText(rec.id) && hasText(e?.legalName?.name), 'GLEIF_GLOBAL_LEI');
    const authority = e.registeredAt?.id || '';
    const country = e.legalAddress?.country || e.headquartersAddress?.country || '';
    const french = country === 'FR' && (!e.jurisdiction || e.jurisdiction === 'FR');
    const siren = french && FR_REGISTER_AUTHORITIES.has(authority) ? normalizeSiren(e.registeredAs) : '';
    return {
      registry: 'GLEIF_GLOBAL_LEI', lei: rec.id, legal_name: e.legalName.name,
      jurisdiction: e.jurisdiction || '', status: e.status || '', city: e.headquartersAddress?.city || '',
      country, registration_status: rec.attributes.registration?.status || '',
      registration_authority: authority, registered_as: e.registeredAs || '', siren,
    };
  });
}

const KYB_HANDLERS = {
  PL: async (query) => {
    const nip = registryTarget('PL', query);
    const r = await fetchJson(`https://wl-api.mf.gov.pl/api/search/nip/${nip}?date=${new Date().toISOString().slice(0, 10)}`, { cfCacheTtl: 600 });
    if (!completeJson(r)) {
      throw new KybSourceUnavailable(r.status, 'PL_BIALA_LISTA');
    }
    const s = r.data?.result?.subject;
    requirePayload(completeRecord(r.data?.result), 'PL_BIALA_LISTA');
    if (s === null) return [];
    requirePayload(completeRecord(s) && hasText(s.name) && s.nip === nip, 'PL_BIALA_LISTA');
    return [{ registry: 'PL_BIALA_LISTA_VAT_IBAN', nip, legal_name: s.name, vat_status: s.statusVat || '', regon: s.regon || '', krs: s.krs || '', address: s.workingAddress || s.residenceAddress || '', verified_bank_ibans: s.accountNumbers || [], request_id: r.data.result.requestId || '' }];
  },
  CZ: async (query) => {
    const ico = registryTarget('CZ', query);
    const r = await fetchJson(`https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/${ico}`, { cfCacheTtl: 600 });
    if (!completeJson(r)) {
      throw new KybSourceUnavailable(r.status, 'CZ_ARES');
    }
    const d = r.data;
    requirePayload(hasText(d?.obchodniJmeno) && d.ico === ico, 'CZ_ARES');
    return [{ registry: 'CZ_ARES', ico, dic_vat: d.dic || '', legal_name: d.obchodniJmeno, created_date: d.datumVzniku || '', address: d.sidlo?.textovaAdresa || '', nace_codes: Array.isArray(d.czNace) ? d.czNace.slice(0, 8) : [] }];
  },
  NO: async (query, lim) => {
    const r = await fetchJson(`https://data.brreg.no/enhetsregisteret/api/enheter?navn=${encodeURIComponent(query)}&size=${Math.min(15, lim)}`, { cfCacheTtl: 600 });
    if (!completeJson(r)) throw new KybSourceUnavailable(r.status, 'NO_BRREG');
    const rows = r.data?._embedded?.enheter;
    requirePayload(!r.data?._embedded || completeRecord(r.data._embedded), 'NO_BRREG');
    if (rows == null && r.data?.page?.totalElements === 0) return [];
    requirePayload((r.data?.page?.totalElements == null || validPage(rows, r.data.page.totalElements))
      && Array.isArray(rows) && rows.every(e => completeRecord(e) && hasText(e.navn) && hasText(e.organisasjonsnummer) && /^\d{9}$/.test(e.organisasjonsnummer)), 'NO_BRREG');
    return rows.map((e) => ({ registry: 'NO_BRREG', org_number: e.organisasjonsnummer, legal_name: e.navn, org_form: e.organisasjonsform?.beskrivelse || '', employees: e.antallAnsatte || 0, registered_vat: Boolean(e.registrertIMvaregisteret), bankrupt: Boolean(e.konkurs), city: e.forretningsadresse?.poststed || '' }));
  },
  BR: async (query) => {
    const cnpj = registryTarget('BR', query);
    const r = await fetchJson(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { cfCacheTtl: 600 });
    if (!completeJson(r)) {
      throw new KybSourceUnavailable(r.status, 'BR_BRASILAPI_CNPJ');
    }
    const d = r.data;
    requirePayload(hasText(d?.razao_social) && d.cnpj === cnpj, 'BR_BRASILAPI_CNPJ');
    return [{ registry: 'BR_BRASILAPI_CNPJ', cnpj, legal_name: d.razao_social, trade_name: d.nome_fantasia || '', status: d.descricao_situacao_cadastral || '', activity: d.cnae_fiscal_descricao || '', state: d.uf || '', city: d.municipio || '', share_capital_brl: d.capital_social || 0, partners: Array.isArray(d.qsa) ? d.qsa.slice(0, 10) : [] }];
  },
  GLOBAL: async (query, lim) => {
    const r = await fetchJson(`https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(query)}&page[size]=${lim}`, { cfCacheTtl: 600, headers: { accept: 'application/vnd.api+json' } });
    if (!completeJson(r)) throw new KybSourceUnavailable(r.status, 'GLEIF_GLOBAL_LEI');
    return mapGleifRows(r.data);
  },
  FR: async (query, lim) => {
    const r = await fetchJson(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(query)}&per_page=${lim}`, { cfCacheTtl: 600, retries: 1, headers: { accept: 'application/json' } });
    if (r.ok && Array.isArray(r.data?.results)) {
      requirePayload(completeJson(r) && validResultSet(r.data, r.data.total_results), 'FR_INSEE_DINUM');
      return r.data.results.map((c) => {
        const siren = normalizeSiren(c?.siren);
        const name = c?.nom_complet || c?.nom_raison_sociale;
        requirePayload(completeRecord(c) && siren && hasText(name), 'FR_INSEE_DINUM');
        return {
          registry: 'FR_INSEE_DINUM', siren, legal_name: name, status: c.etat_administratif || '',
          naf_code: c.activite_principale || '', category: c.categorie_entreprise || '', created_date: c.date_creation || '',
          open_establishments: c.nombre_etablissements_ouverts || 0, city: c.siege?.libelle_commune || '', postal_code: c.siege?.code_postal || '',
          directors: Array.isArray(c.dirigeants) ? c.dirigeants.filter(rowObject).map((d) => `${d.prenoms || ''} ${d.nom || d.denomination || ''}`.trim()).slice(0, 6) : [],
        };
      });
    }
    // An LEI search covers a subset of French companies. Empty fallback results cannot prove absence.
    const fb = await fetchJson(`https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(query)}&filter[entity.legalAddress.country]=FR&page[size]=${lim}`, { cfCacheTtl: 600, retries: 0, headers: { accept: 'application/vnd.api+json' } });
    if (completeJson(fb) && Array.isArray(fb.data?.data) && fb.data.data.length) return mapGleifRows(fb.data);
    throw new KybSourceUnavailable(r.status || fb.status || 503, 'FR_INSEE_DINUM');
  },
};

const VIES_COUNTRIES = new Set('AT BE BG CY CZ DE DK EE EL ES FI FR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK XI'.split(' '));
const vatCode = value => value === 'GR' ? 'EL' : value;

export function normalizeVat({ country = '', vatCountry = '', vatNumber = '' }) {
  const explicit = vatCode(String(vatCountry || '').trim().toUpperCase());
  let number = String(vatNumber || '').trim().toUpperCase().replace(/[ .-]/g, '');
  if (!explicit && !String(vatNumber || '').trim()) return null;
  const prefix = vatCode(number.slice(0, 2));
  const prefixed = VIES_COUNTRIES.has(prefix);
  const cc = explicit || (prefixed ? prefix : vatCode(String(country || '').trim().toUpperCase()));
  if (!VIES_COUNTRIES.has(cc) || (prefixed && cc !== prefix)) throw new KybInvalidInput('Provide a matching VIES vat_country and vat_number.');
  if (prefixed) number = number.slice(2);
  if (!/^[A-Z0-9]{2,12}$/.test(number) || !/\d/.test(number) || /^0+$/.test(number) || (cc === 'DE' && !/^\d{9}$/.test(number))) {
    throw new KybInvalidInput('Provide a valid VAT number for the issuing country.');
  }
  return { countryCode: cc, vatNumber: number };
}

async function lookupVat(input) {
  const r = await fetchJson('https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number', { method: 'POST', jsonBody: input, requireFull200:true, retries:0 });
  if (!completeJson(r)) throw new KybSourceUnavailable(r.status, 'EU_VIES_VAT');
  const d = r.data;
  const valid = d?.valid ?? d?.isValid;
  const errors = d?.errorWrappers;
  requirePayload(typeof valid === 'boolean' && (d.valid == null || d.isValid == null || d.valid === d.isValid)
    && d.error == null && (errors == null || (Array.isArray(errors) && !errors.length))
    && (d.status == null || ['ok','success',200].includes(d.status))
    && (d.userError == null || d.userError === (valid ? 'VALID' : 'INVALID'))
    && (d.countryCode === undefined || d.countryCode === input.countryCode)
    && (d.vatNumber === undefined || (hasText(d.vatNumber) && d.vatNumber.toUpperCase() === input.vatNumber)), 'EU_VIES_VAT');
  return [{ ...d, registry: 'EU_VIES_VAT', valid }];
}

export async function engineEuLatamKyb({ query = 'mistral', country = '', vatCountry = '', vatNumber = '', limit = 10 }) {
  const vat = normalizeVat({ country, vatCountry, vatNumber });
  if (vat) return lookupVat(vat);
  const cc = String(country || 'FR').trim().toUpperCase();
  const fn = KYB_HANDLERS[cc === 'LEI' ? 'GLOBAL' : cc];
  if (!fn) throw new KybInvalidInput('Choose FR, PL, CZ, NO, BR or GLOBAL (GLEIF), or use a VIES VAT number.');
  const name = String(query || '').trim();
  if (!name) throw new KybInvalidInput('Provide a company name or registration number.');
  return fn(name, clampInt(limit, 10, 1, 20));
}

/** France BODACC. Company dossiers query exact registration IDs, never the first page of a name search. */
export async function engineFranceBodacc({ query = '', family = '', department = '', limit = 15, sirens = null }) {
  const parts = [`limit=${clampInt(limit, 15, 1, 50)}`, 'order_by=dateparution%20desc'];
  const ids = sirens === null ? null : [...new Set(sirens.map(normalizeSiren))];
  if (ids && (!ids.length || ids.length > 8 || ids.includes(''))) throw new KybInvalidInput('Provide 1 to 8 French SIRENs.');
  const where = [
    sanitizeOdsql(family) && `familleavis="${sanitizeOdsql(family)}"`,
    sanitizeOdsql(department) && `numerodepartement="${sanitizeOdsql(department)}"`,
    ids ? '(' + ids.map(id => `registre="${id}"`).join(' OR ') + ')'
      : sanitizeOdsql(query) && `search(commercant,"${sanitizeOdsql(query)}")`,
  ].filter(Boolean);
  if (where.length) parts.push(`where=${encodeURIComponent(where.join(' AND '))}`);
  const r = await fetchJson(`https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?${parts.join('&')}`, { cfCacheTtl: 300 });
  if (!completeJson(r) || !Array.isArray(r.data?.results)) throw new KybSourceUnavailable(r.status, 'FR_BODACC');
  const results = r.data.results;
  requirePayload(validResultSet(r.data, r.data.total_count)
    && (!ids || r.data.total_count == null || r.data.total_count === results.length), 'FR_BODACC');
  return results.map((rec) => {
    requirePayload(completeRecord(rec), 'FR_BODACC');
    const numbers = asArray(rec.registre).map(normalizeSiren).filter(Boolean);
    const siren = ids ? numbers.find(n => ids.includes(n)) : numbers[0];
    if (ids) requirePayload(siren && (!rec.familleavis || rec.familleavis === family), 'FR_BODACC');
    return {
      id: rec.id || '', published_date: rec.dateparution || '', family_code: rec.familleavis || '', family_label: rec.familleavis_lib || '',
      notice_type: rec.typeavis_lib || '', company_name: rec.commercant || '', city: rec.ville || '', department: rec.departement_nom_officiel || '',
      court: rec.tribunal || '', siren: siren || '', official_url: rec.url_complete || '',
    };
  });
}


/** 16. Spain BOE Gazette — parallel 2-day probe + edge cache. */
export async function engineSpainBoe({ dateYmd = '', keyword = '', limit = 25 }) {
  const safeLimit = clampInt(limit, 25, 1, 50);
  const dateText = String(dateYmd || '').trim();
  const dates = [];
  if (dateText) {
    const compact = dateText.replaceAll('-', '');
    const parsed = new Date(compact.slice(0, 4) + '-' + compact.slice(4, 6) + '-' + compact.slice(6));
    if (!/^(?:\d{8}|\d{4}-\d{2}-\d{2})$/.test(dateText) || !Number.isFinite(+parsed)
      || parsed.toISOString().slice(0, 10).replaceAll('-', '') !== compact) throw inputError('Use a calendar date in YYYYMMDD or YYYY-MM-DD format.');
    dates.push(compact);
  }
  else {
    const now = Date.now();
    for (let step = 0; step < 5; step++) {
      const cur = new Date(now - step * 86_400_000);
      if (cur.getUTCDay() !== 0) dates.push(cur.toISOString().slice(0, 10).replace(/-/g, ''));
    }
  }
  const kwLow = String(keyword || '').toLowerCase().trim();
  async function readIssue(ymd) {
    const response = await fetchJson(`https://www.boe.es/datosabiertos/api/boe/sumario/${ymd}`, { cfCacheTtl: 3600 });
    return { ymd, response };
  }
  let checked = false;
  // The newest issue may not yet be published. Only a 404 permits an automatic date fallback.
  const first = await Promise.all(dates.slice(0, 2).map(readIssue));
  for (let i = 0; i < dates.length; i++) {
    const { ymd, response: r } = first[i] || await readIssue(dates[i]);
    if (r.status === 404 && !dateText) continue;
    const summary = r.data?.data?.sumario;
    if (!completeJson(r) || String(r.data.status?.code) !== '200' || !completeRecord(summary)
      || summary.metadatos?.fecha_publicacion !== ymd) throw feedError('ES_BOE', r.status);
    const out = [];
    let itemCount = 0;
    for (const diario of asArray(summary.diario)) {
      if (!completeRecord(diario)) throw feedError('ES_BOE', r.status);
      for (const sec of asArray(diario.seccion)) {
        if (!completeRecord(sec)) throw feedError('ES_BOE', r.status);
        for (const dep of asArray(sec.departamento)) {
          if (!completeRecord(dep)) throw feedError('ES_BOE', r.status);
          // BOE reports some entries directly under departments and others under epigraphs.
          const items = asArray(dep.item).slice();
          for (const ep of asArray(dep.epigrafe)) {
            if (!completeRecord(ep)) throw feedError('ES_BOE', r.status);
            items.push(...asArray(ep.item));
          }
          for (const it of items) {
            if (!completeRecord(it) || !hasText(it.titulo) || !hasText(it.identificador)) throw feedError('ES_BOE', r.status);
            itemCount++;
            const title = it.titulo;
            if (out.length >= safeLimit || (kwLow && !title.toLowerCase().includes(kwLow)
              && !String(dep.nombre || '').toLowerCase().includes(kwLow))) continue;
            out.push({ date: ymd, boe_id: it.identificador, section: sec.nombre || '', department: dep.nombre || '',
              title, html_url: it.url_html || '', pdf_url: it.url_pdf?.texto || '' });
          }
        }
      }
    }
    if (!itemCount) throw feedError('ES_BOE', r.status);
    checked = true;
    if (out.length) return out;
  }
  if (!checked) throw feedError('ES_BOE', 404);
  return [];
}

/** 17. China ModelScope Open-Weights AI Model Radar. */
export async function engineChinaModelScope({ query = '', sortBy = 'GmtModified', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 40);
  const body = { PageSize: safeLimit, PageNumber: 1, SortBy: sanitizeToken(sortBy, 'GmtModified', 24) };
  if (query) body.Name = String(query).slice(0, 120);
  const r = await fetchJson('https://modelscope.cn/api/v1/dolphin/models', { method: 'PUT', jsonBody: body });
  const model = r.data?.Data?.Model;
  if (!completeJson(r) || r.data.Success !== true || r.data.Code !== 200 || !completeRecord(model)
    || !validPage(model.Models, model.TotalCount) || model.Models.some(m => !completeRecord(m)
      || !hasText(m.Path) || !hasText(m.Name) || (m.Tasks != null && !Array.isArray(m.Tasks)))) {
    throw feedError('MODELSCOPE', r.status);
  }
  return model.Models.slice(0, safeLimit).map((m) => ({
    repo_id: `${m.Path || ''}/${m.Name || ''}`, org: m.Path || '', name: m.Name || '', chinese_name: m.ChineseName || '',
    license: m.License || '', downloads: sourceNumber(m.Downloads), stars: sourceNumber(m.Stars),
    tasks: (m.Tasks || []).map((t) => t?.Name).filter(hasText).slice(0, 4),
    updated_unix: m.LastUpdatedTime ?? m.GmtModified ?? null, model_url: `https://modelscope.cn/models/${m.Path || ''}/${m.Name || ''}`,
  }));
}

/** 18. EU CTIS Clinical Trials Radar. */
export async function engineEuCtisTrials({ keyword = 'oncology', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 30);
  const r = await fetchJson('https://euclinicaltrials.eu/ctis-public-api/search', {
    method: 'POST', jsonBody: { pagination: { page: 1, size: safeLimit }, searchCriteria: { containAll: String(keyword || '').slice(0, 120) } }, timeoutMs: 12000,
  });
  const rows = r.data?.data;
  if (!completeJson(r) || r.data.showWarning || !validPage(rows, r.data.pagination?.totalRecords)
    || rows.some(t => !completeRecord(t) || !hasText(t.ctNumber) || !hasText(t.ctTitle || t.shortTitle))) {
    throw feedError('EU_CTIS', r.status);
  }
  return rows.slice(0, safeLimit).map((t) => ({
    source: 'EU_CTIS', ct_number: t.ctNumber || '', title: t.ctTitle || t.shortTitle || '', sponsor: t.sponsor || '',
    status_code: t.ctStatus ?? '', conditions: t.conditions || '', countries: asArray(t.trialCountries ?? t.eudraCtInfo?.memberStates).filter(hasText).join(', '),
    product: t.product || '', start_date: t.startDateEU || null, decision_date: t.decisionDateOverall || t.decisionDate || null,
    portal_url: `https://euclinicaltrials.eu/search-for-clinical-trials/?lang=en&EUCT=${encodeURIComponent(t.ctNumber || '')}`,
  }));
}

/** 19. Global Product Recall & GTIN/EAN Safety Feed — FR, US and EU with independent per-source caching & coverage. */
export async function engineGlobalProductRecalls({ query = '', gtin = '', source = 'ALL', limit = 15, shared = false, ctx = null }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const src = String(source || 'ALL').toUpperCase();
  const barcode = String(gtin || '').trim();
  const empty = error => Object.assign([], { coverage: { checked: [], unavailable: [], error } });
  if (barcode && !/^(?:\d{8}|\d{12,14})$/.test(barcode)) return empty('Use an 8, 12, 13 or 14 digit GTIN.');
  if (barcode && !['ALL','FR','RAPPELCONSO'].includes(src)) return empty('Barcode search is available for RappelConso (FR) only.');
  const tasks = [], feeds = [];
  let anyStale = false;
  let earliestStaleAt = '';
  const loadFeed = async (cacheKeyParts, loadFn, allowStale = false) => {
    if (!shared) return loadFn();
    const res = await runEdgeCached(
      JSON.stringify(['recall-v1', ...cacheKeyParts]),
      600,
      async () => ({ rows: await loadFn(), fetched: new Date().toISOString() }),
      ctx,
      null,
      { staleIfErrorSec: allowStale ? 86400 : 0, clone: false },
    );
    if (res.stale || res.cacheStatus === 'STALE-IF-ERROR') {
      anyStale = true;
      const stamp = res.fetchedAt || res.data?.fetched_at || res.data?.fetched || new Date().toISOString();
      if (!earliestStaleAt || Date.parse(stamp) < Date.parse(earliestStaleAt)) earliestStaleAt = stamp;
    }
    return res.data.rows;
  };

  if (src === 'ALL' || src === 'FR' || src === 'RAPPELCONSO') {
    feeds.push('FR_RAPPELCONSO');
    const cleanQ = sanitizeOdsql(query);
    tasks.push((async () => {
      const rows = await loadFeed(['FR', cleanQ.toLowerCase(), barcode], async () => {
        const RAPPELCONSO_SELECT = 'identification_produits,numero_fiche,date_publication,marque_produit,libelle,modeles_ou_references,categorie_produit,risques_encourus,lien_vers_la_fiche_rappel';
        const parts = ['limit=25', 'order_by=date_publication%20desc'];
        if (barcode) parts.push('where=' + encodeURIComponent('search(identification_produits,"' + barcode + '")'));
        else if (cleanQ) parts.push(`where=${encodeURIComponent(`search(libelle,"${cleanQ}")`)}`);
        const baseUrl = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/records';
        let r = await fetchJson(`${baseUrl}?${[...parts, `select=${RAPPELCONSO_SELECT}`].join('&')}`, { cfCacheTtl: 600 });
        if (r.status === 400) {
          // Blood deterministic self-healing: retry once without projection if upstream ODSQL schema drifts.
          r = await fetchJson(`${baseUrl}?${parts.join('&')}`, { cfCacheTtl: 600 });
        }
        if (!completeJson(r) || !Array.isArray(r.data?.results) ||
          r.data.results.some(rec => !completeRecord(rec) || !(rec.numero_fiche || rec.identification_produits || rec.gtin))) {
          throw new Error('FR feed unavailable');
        }
        return r.data.results.flatMap(rec => {
          const items = rec.identification_produits;
          const codes = [...new Set((Array.isArray(items) ? items : [items || rec.gtin])
            .map(row => String(row || '').split('$')[0].trim()).filter(t => /^(?:\d{8}|\d{12,14})$/.test(t)))];
          if (barcode && !codes.includes(barcode)) return [];
          return [{
            source: 'FR_RAPPELCONSO', reference: rec.numero_fiche || '', published_date: rec.date_publication || '',
            brand: rec.marque_produit || '', product: rec.libelle || rec.modeles_ou_references || '', gtin: barcode || codes[0] || '', gtins: codes,
            category: rec.categorie_produit || '', risks: rec.risques_encourus || '', official_url: rec.lien_vers_la_fiche_rappel || '',
          }];
        });
      }, !cleanQ && !barcode);
      return rows.slice(0, Math.min(25, safeLimit));
    })());
  }
  if (!barcode && (src === 'ALL' || src === 'US' || src === 'CPSC')) {
    feeds.push('US_CPSC');
    const qKey = String(query || '').trim().toLowerCase();
    tasks.push((async () => {
      const rows = await loadFeed(['US', qKey], async () => {
        // Open-ended CPSC requests can return a provider error in a 200 response.
        const now = Date.now();
        const sinceIso = new Date(now - 180 * 86_400_000).toISOString().slice(0, 10);
        const untilIso = new Date(now).toISOString().slice(0, 10);
        const qParam = query ? `&RecallDescription=${encodeURIComponent(query)}` : '';
        const r = await fetchJson(`https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=${sinceIso}&RecallDateEnd=${untilIso}${qParam}`, { cfCacheTtl: 600 });
        // CPSC may return an error as an array element even with HTTP 200.
        if (!completeJson(r) || !Array.isArray(r.data)) throw new Error('US feed unavailable');
        const firstDay = Date.parse(sinceIso), afterLastDay = Date.parse(untilIso) + 86_400_000;
        const inWindow = [];
        for (let i = 0; i < r.data.length; i++) {
          const rec = r.data[i];
          const ts = Date.parse(rec?.RecallDate);
          if (!completeRecord(rec) ||
            !/^[1-9]\d*$/.test(String(rec.RecallID || rec.RecallNumber || '')) ||
            !Number.isFinite(ts) || !(rec.Title || rec.Products?.[0]?.Name) ||
            /error retrieving recalls/i.test(String(rec.Title || rec.Description || ''))) {
            throw new Error('US feed unavailable');
          }
          if (ts >= firstDay && ts < afterLastDay) inWindow.push({ rec, ts });
        }
        inWindow.sort((a, b) => b.ts - a.ts);
        return inWindow.slice(0, 25).map(({ rec }) => ({
          source: 'US_CPSC', reference: String(rec.RecallNumber || rec.RecallID || ''), published_date: rec.RecallDate || '',
          brand: rec.Manufacturers?.[0]?.Name || '', product: rec.Title || rec.Products?.[0]?.Name || '', gtin: '',
          category: rec.Products?.[0]?.Type || '', risks: rec.Hazards?.[0]?.Name || '', official_url: rec.URL || '',
        }));
      }, !qKey && !barcode);
      return rows.slice(0, Math.min(15, safeLimit));
    })());
  }
  if ((src === 'ALL' || src === 'EU' || src === 'RASFF') && !barcode) {
    feeds.push('EU_RASFF');
    tasks.push((async () => {
      const allNotices = await loadFeed(['EU'], async () => {
        const r = await fetchText('https://webgate.ec.europa.eu/rasff-window/backend/public/consumer/rss/all/', { timeoutMs: 7000, maxBytes: 512_000, cfCacheTtl: 600 });
        if (r.status !== 200 || !/<(?:rss|rdf:RDF)\b/i.test(r.text) ||
          !/<\/(?:rss|rdf:RDF)>/i.test(r.text)) throw new Error('EU feed unavailable');
        const notices = parseRssItems(r.text, 100);
        if ((!notices.length && /<item\b/i.test(r.text)) || notices.some(it => !it.title || !it.link)) {
          throw new Error('EU feed unavailable');
        }
        return notices.map((it) => ({
          source: 'EU_RASFF', reference: it.link.split('/').pop() || '', published_date: it.pubDate,
          brand: '', product: it.title, gtin: '', category: 'Food/Feed/FCM', risks: 'EU RASFF Safety Notification', official_url: it.link,
        }));
      }, !query.trim() && !barcode);
      const qLow = String(query || '').toLowerCase();
      return allNotices
        .filter((it) => !qLow || it.product.toLowerCase().includes(qLow))
        .slice(0, safeLimit);
    })());
  }
  if (!tasks.length) return empty('Unknown recall source.');
  const results = await Promise.allSettled(tasks);
  const checked = feeds.filter((_, i) => results[i].status === 'fulfilled');
  const unavailable = feeds.filter((_, i) => results[i].status === 'rejected');
  const merged = results.flatMap(r => r.status === 'fulfilled' ? r.value : [])
    .map(row => ({ row, ts: Date.parse(row.published_date) || 0 }));
  merged.sort((a, b) => b.ts - a.ts);
  const data = merged.slice(0, safeLimit).map(x => x.row);
  const out = Object.assign(data, { coverage: { checked, unavailable } });
  if (anyStale) {
    out.stale = true;
    out.fetchedAt = earliestStaleAt || new Date().toISOString();
  }
  return out;
}
