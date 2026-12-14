/** Cross-Nation & Foreign-Language Arbitrage Engines v3.1 (parallel recalls, cf.cacheTtl, injection-safe). */

import { clampInt, fetchJson, fetchText, parseOptionalNumber, parseRssItems, round, sanitizeOdsql, sanitizeToken, toStringArray } from './utils.js';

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

const SEC301_RE = /9903\.88|9903\.9|section 301/i;
const asArray = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const toNum = (v) => { const n = Number(String(v ?? '').replace(/,/g, '').trim()); return Number.isFinite(n) ? n : 0; };
const rocYmToIso = (s) => { const str = String(s || '').trim(); return str.length < 4 ? str : `${Number(str.slice(0, -2)) + 1911}-${str.slice(-2)}`; };

/** 11. Taiwan TWSE Monthly Revenue (edge-cached 1h). */
export async function engineTaiwanRevenue({ symbols = [], industry = '', minYoyPct = null, limit = 25 }) {
  const safeLimit = clampInt(limit, 25, 1, 100);
  const safeMinYoy = parseOptionalNumber(minYoyPct);
  const r = await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap05_L', { timeoutMs: 12000, maxBytes: 2_500_000, cfCacheTtl: 3600 });
  if (!r.ok || !Array.isArray(r.data)) return [];
  const symSet = new Set(toStringArray(symbols, []));
  const indLow = String(industry || '').toLowerCase().trim();
  const rows = [];
  for (const item of r.data) {
    const code = String(item['公司代號'] || '').trim();
    if (symSet.size && !symSet.has(code)) continue;
    const rawInd = String(item['產業別'] || '').trim();
    const indEn = TW_INDUSTRY_MAP[rawInd] || rawInd;
    if (indLow && !indEn.toLowerCase().includes(indLow) && !rawInd.includes(industry)) continue;
    const yoy = toNum(item['營業收入-去年同月增減(%)']);
    if (safeMinYoy !== null && yoy < safeMinYoy) continue;
    rows.push({
      ticker: `${code}.TW`, company_code: code, company_name_zh: item['公司名稱'] || '',
      company_name_en: TW_SYMBOL_EN[code] || item['公司名稱'] || '', industry_en: indEn, industry_zh: rawInd,
      period_iso: rocYmToIso(item['資料年月']),
      monthly_revenue_twd_thousands: toNum(item['營業收入-當月營收']),
      prior_month_twd_thousands: toNum(item['營業收入-上月營收']),
      prior_year_month_twd_thousands: toNum(item['營業收入-去年當月營收']),
      mom_change_pct: round(toNum(item['營業收入-上月比較增減(%)'])), yoy_change_pct: round(yoy),
      ytd_revenue_twd_thousands: toNum(item['累計營業收入-當月累計營收']),
      ytd_change_pct: round(toNum(item['累計營業收入-前期比較增減(%)'])), note_zh: item['備註'] || '',
    });
  }
  rows.sort((a, b) => b.monthly_revenue_twd_thousands - a.monthly_revenue_twd_thousands);
  return rows.slice(0, safeLimit);
}

export class TariffSourceUnavailable extends Error {
  constructor(status, source = 'USITC') {
    super(source + ' tariff data unavailable. Please retry later.');
    this.source = source;
    this.status = status;
  }
}

export class KybSourceUnavailable extends Error {
  constructor(status, source = 'KYB_REGISTRY') {
    super(`${source} lookup unavailable (HTTP ${status || 'error'})`);
    this.name = 'KybSourceUnavailable';
    this.source = source;
    this.status = status || 503;
    this.statusCode = 503;
  }
}

const USITC_HEADERS = {
  accept: 'application/json',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

/** 12. 10-Digit USITC HTS + UK HMRC Trade Tariff Lookup. */
export async function engineTariffLookup({ keyword = 'laptop', country = 'US', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const cc = String(country || 'US').toUpperCase();
  if (cc === 'UK' || cc === 'GB') {
    const r = await fetchJson(`https://www.trade-tariff.service.gov.uk/api/v2/search?q=${encodeURIComponent(keyword)}`, { cfCacheTtl: 3600 });
    const attrs = r.data?.data?.attributes;
    if (!r.ok || !attrs || typeof attrs !== 'object' || Array.isArray(attrs)) {
      throw new TariffSourceUnavailable(r.status, 'HMRC');
    }
    const results = (attrs.goods_nomenclature_match?.commodities || []).slice(0, safeLimit).map((c) => ({
      jurisdiction: 'UK_HMRC', hts_code: c._source?.goods_nomenclature_item_id || '',
      description: c._source?.description || '', declarable: Boolean(c._source?.declarable),
    }));
    return results.length ? results : attrs.entry ? [{ jurisdiction: 'UK_HMRC', code: attrs.entry.id, endpoint: attrs.entry.endpoint, match_type: attrs.type, keyword }] : [];
  }
  // Cache only successful gateway responses. An upstream denial must never
  // become a successful empty search or a zero-rate duty calculation.
  const r = await fetchJson(`https://hts.usitc.gov/reststop/search?keyword=${encodeURIComponent(keyword)}`, { headers: USITC_HEADERS });
  if (!r.ok || !Array.isArray(r.data) || r.data.some(row =>
    !row || (typeof row.htsno !== 'string' && typeof row.description !== 'string'))) {
    throw new TariffSourceUnavailable(r.status);
  }
  return r.data.slice(0, safeLimit).map((row) => {
    const fns = Array.isArray(row.footnotes) ? row.footnotes : [];
    return {
      jurisdiction: 'US_USITC', hts_code: row.htsno || '', description: row.description || '',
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
  const validCountries = toStringArray(countries, []).map((c) => sanitizeToken(c, '', 3).toUpperCase()).filter((c) => /^[A-Z]{3}$/.test(c));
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
  const pickText = (obj) => {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    const p = Array.isArray(obj) ? obj[0] : (obj.eng || obj.deu || obj.fra || obj.spa || Object.values(obj)[0]);
    return Array.isArray(p) ? String(p[0] || '') : String(p || '');
  };
  return (r.data?.notices || []).map((n) => ({
    publication_number: n['publication-number'] || '', publication_date: n['publication-date'] || '',
    deadline_date: pickText(n['deadline-receipt-tender-date-lot']), buyer_country: pickText(n['buyer-country']),
    buyer_name: pickText(n['buyer-name']), title: pickText(n['notice-title']),
    xml_url: n.links?.xml?.MUL || `https://ted.europa.eu/en/notice/${n['publication-number']}/xml`,
    notice_url: `https://ted.europa.eu/en/notice/-/detail/${n['publication-number']}`,
  }));
}

/** 14. Pan-EU + LATAM + Global KYB Registry & Live EU VIES VAT Validator. */
const mapGleifRows = (data) => (data?.data || []).map((rec) => {
  const e = rec.attributes?.entity || {};
  return {
    registry: 'GLEIF_GLOBAL_LEI',
    lei: rec.id,
    legal_name: e.legalName?.name || '',
    jurisdiction: e.jurisdiction || '',
    status: e.status || '',
    city: e.headquartersAddress?.city || '',
    country: e.headquartersAddress?.country || e.legalAddress?.country || '',
    registration_status: rec.attributes?.registration?.status || '',
  };
});

const KYB_HANDLERS = {
  PL: async (query) => {
    const nip = query.replace(/\D/g, '');
    if (nip.length !== 10) return [{ registry: 'PL_BIALA_LISTA', error: 'Provide a 10-digit Polish NIP' }];
    const r = await fetchJson(`https://wl-api.mf.gov.pl/api/search/nip/${nip}?date=${new Date().toISOString().slice(0, 10)}`, { cfCacheTtl: 600 });
    if (!r.ok) {
      if (r.status === 404) return [];
      throw new KybSourceUnavailable(r.status, 'PL_BIALA_LISTA');
    }
    const s = r.data?.result?.subject;
    return s ? [{ registry: 'PL_BIALA_LISTA_VAT_IBAN', nip: s.nip, legal_name: s.name || '', vat_status: s.statusVat || '', regon: s.regon || '', krs: s.krs || '', address: s.workingAddress || s.residenceAddress || '', verified_bank_ibans: s.accountNumbers || [], request_id: r.data?.result?.requestId || '' }] : [];
  },
  CZ: async (query) => {
    const ico = query.replace(/\D/g, '');
    if (ico.length !== 8) return [{ registry: 'CZ_ARES', error: 'Provide an 8-digit Czech ICO' }];
    const r = await fetchJson(`https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/${ico}`, { cfCacheTtl: 600 });
    if (!r.ok) {
      if (r.status === 404) return [];
      throw new KybSourceUnavailable(r.status, 'CZ_ARES');
    }
    const d = r.data;
    return d ? [{ registry: 'CZ_ARES', ico: d.ico || ico, dic_vat: d.dic || '', legal_name: d.obchodniJmeno || '', created_date: d.datumVzniku || '', address: d.sidlo?.textovaAdresa || '', nace_codes: (d.czNace || []).slice(0, 8) }] : [];
  },
  NO: async (query, lim) => {
    const r = await fetchJson(`https://data.brreg.no/enhetsregisteret/api/enheter?navn=${encodeURIComponent(query)}&size=${Math.min(15, lim)}`, { cfCacheTtl: 600 });
    if (!r.ok) throw new KybSourceUnavailable(r.status, 'NO_BRREG');
    return (r.data?._embedded?.enheter || []).map((e) => ({ registry: 'NO_BRREG', org_number: e.organisasjonsnummer || '', legal_name: e.navn || '', org_form: e.organisasjonsform?.beskrivelse || '', employees: e.antallAnsatte || 0, registered_vat: Boolean(e.registrertIMvaregisteret), bankrupt: Boolean(e.konkurs), city: e.forretningsadresse?.poststed || '' }));
  },
  BR: async (query) => {
    const cnpj = query.replace(/\D/g, '');
    if (cnpj.length !== 14) return [{ registry: 'BR_CNPJ', error: 'Provide a 14-digit Brazilian CNPJ' }];
    const r = await fetchJson(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { cfCacheTtl: 600 });
    if (!r.ok) {
      if (r.status === 404) return [];
      throw new KybSourceUnavailable(r.status, 'BR_BRASILAPI_CNPJ');
    }
    const d = r.data;
    return d ? [{ registry: 'BR_BRASILAPI_CNPJ', cnpj: d.cnpj, legal_name: d.razao_social || '', trade_name: d.nome_fantasia || '', status: d.descricao_situacao_cadastral || '', activity: d.cnae_fiscal_descricao || '', state: d.uf || '', city: d.municipio || '', share_capital_brl: d.capital_social || 0, partners: (d.qsa || []).map((p) => ({ name: p.nome_socio, role: p.qualificacao_socio })).slice(0, 10) }] : [];
  },
  GLOBAL: async (query, lim) => {
    const r = await fetchJson(`https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(query)}&page[size]=${lim}`, { cfCacheTtl: 600, headers: { accept: 'application/vnd.api+json' } });
    if (!r.ok) throw new KybSourceUnavailable(r.status, 'GLEIF_GLOBAL_LEI');
    return mapGleifRows(r.data);
  },
  FR: async (query, lim) => {
    const qClean = String(query || '').trim();
    const r = await fetchJson(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(qClean)}&per_page=${lim}`, { cfCacheTtl: 600, retries: 1, headers: { accept: 'application/json' } });
    if (r.ok && Array.isArray(r.data?.results)) {
      return r.data.results.map((c) => ({ registry: 'FR_INSEE_DINUM', siren: c.siren || '', legal_name: c.nom_complet || c.nom_raison_sociale || '', naf_code: c.activite_principale || '', category: c.categorie_entreprise || '', created_date: c.date_creation || '', open_establishments: c.nombre_etablissements_ouverts || 0, city: c.siege?.libelle_commune || '', postal_code: c.siege?.code_postal || '', directors: (c.dirigeants || []).map((d) => `${d.prenoms || ''} ${d.nom || d.denomination || ''}`.trim()).slice(0, 6) }));
    }
    // Primary FR INSEE failed (e.g. 429/503 on shared egress IP) — fall back to GLEIF FR before failing closed with 503
    const fb = await fetchJson(`https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(qClean)}&filter[entity.legalAddress.country]=FR&page[size]=${lim}`, { cfCacheTtl: 600, retries: 0, headers: { accept: 'application/vnd.api+json' } });
    if (fb.ok && Array.isArray(fb.data?.data)) {
      return mapGleifRows(fb.data);
    }
    throw new KybSourceUnavailable(r.status || fb.status || 503, 'FR_INSEE_DINUM');
  },
};

export async function engineEuLatamKyb({ query = 'mistral', country = 'FR', vatCountry = '', vatNumber = '', limit = 10 }) {
  const safeLimit = clampInt(limit, 10, 1, 20);
  if (vatCountry && vatNumber) {
    const vcc = sanitizeToken(vatCountry, '', 2).toUpperCase();
    let cleanVat = vatNumber.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (vcc && cleanVat.startsWith(vcc)) cleanVat = cleanVat.slice(vcc.length);
    const r = await fetchJson('https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number', { method: 'POST', jsonBody: { countryCode: vcc, vatNumber: cleanVat } });
    if (!r.ok || !r.data) throw new KybSourceUnavailable(r.status || 503, 'EU_VIES_VAT');
    return [{ registry: 'EU_VIES_VAT', ...r.data }];
  }
  const cc = String(country || 'FR').toUpperCase();
  const fn = KYB_HANDLERS[cc === 'LEI' ? 'GLOBAL' : cc] || KYB_HANDLERS.FR;
  return fn(String(query || ''), safeLimit);
}

/** 15. France BODACC Real-Time Corporate Insolvency, M&A & Deregistration Events. */
export async function engineFranceBodacc({ query = '', family = '', department = '', limit = 15 }) {
  const parts = [`limit=${clampInt(limit, 15, 1, 50)}`, 'order_by=dateparution%20desc'];
  const where = [
    sanitizeOdsql(family) && `familleavis="${sanitizeOdsql(family)}"`,
    sanitizeOdsql(department) && `numerodepartement="${sanitizeOdsql(department)}"`,
    sanitizeOdsql(query) && `search(commercant,"${sanitizeOdsql(query)}")`,
  ].filter(Boolean);
  if (where.length) parts.push(`where=${encodeURIComponent(where.join(' AND '))}`);
  const r = await fetchJson(`https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?${parts.join('&')}`, { cfCacheTtl: 300 });
  if (!r.ok || !Array.isArray(r.data?.results)) {
    throw new KybSourceUnavailable(r.status || 503, 'FR_BODACC');
  }
  return r.data.results.map((rec) => ({
    id: rec.id || '', published_date: rec.dateparution || '', family_code: rec.familleavis || '', family_label: rec.familleavis_lib || '',
    notice_type: rec.typeavis_lib || '', company_name: rec.commercant || '', city: rec.ville || '', department: rec.departement_nom_officiel || '',
    court: rec.tribunal || '', siren: Array.isArray(rec.registre) ? rec.registre[0] || '' : String(rec.registre || ''), official_url: rec.url_complete || '',
  }));
}

/** 16. Spain BOE Gazette — parallel 2-day probe + edge cache. */
export async function engineSpainBoe({ dateYmd = '', keyword = '', limit = 25 }) {
  const safeLimit = clampInt(limit, 25, 1, 50);
  const cleanReq = String(dateYmd || '').replace(/\D/g, '');
  const dates = [];
  if (cleanReq.length === 8) dates.push(cleanReq);
  else {
    const now = Date.now();
    for (let step = 0; step < 5; step++) {
      const cur = new Date(now - step * 86_400_000);
      if (cur.getUTCDay() !== 0) dates.push(cur.toISOString().slice(0, 10).replace(/-/g, ''));
    }
  }
  const kwLow = String(keyword || '').toLowerCase().trim();
  const extractBoe = (ymd, data) => {
    const out = [];
    for (const diario of asArray(data?.data?.sumario?.diario)) {
      for (const sec of asArray(diario?.seccion)) {
        for (const dep of asArray(sec?.departamento)) {
          for (const ep of asArray(dep?.epigrafe)) {
            for (const it of asArray(ep?.item)) {
              const title = String(it?.titulo || '');
              if (kwLow && !title.toLowerCase().includes(kwLow) && !String(dep?.nombre || '').toLowerCase().includes(kwLow)) continue;
              out.push({ date: ymd, boe_id: it?.identificador || '', section: sec?.nombre || '', department: dep?.nombre || '', title, html_url: it?.url_html || '', pdf_url: it?.url_pdf?.texto || '' });
              if (out.length >= safeLimit) return out;
            }
          }
        }
      }
    }
    return out;
  };
  const firstTwo = await Promise.all(dates.slice(0, 2).map(async (ymd) => [ymd, await fetchJson(`https://www.boe.es/datosabiertos/api/boe/sumario/${ymd}`, { cfCacheTtl: 3600 })]));
  for (const [ymd, r] of firstTwo) { const rows = extractBoe(ymd, r.data); if (rows.length) return rows; }
  for (const ymd of dates.slice(2)) {
    const r = await fetchJson(`https://www.boe.es/datosabiertos/api/boe/sumario/${ymd}`, { cfCacheTtl: 86400 });
    const rows = extractBoe(ymd, r.data);
    if (rows.length) return rows;
  }
  return [];
}

/** 17. China ModelScope Open-Weights AI Model Radar. */
export async function engineChinaModelScope({ query = '', sortBy = 'GmtModified', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 40);
  const body = { PageSize: safeLimit, PageNumber: 1, SortBy: sanitizeToken(sortBy, 'GmtModified', 24) };
  if (query) body.Name = String(query).slice(0, 120);
  const r = await fetchJson('https://modelscope.cn/api/v1/dolphin/models', { method: 'PUT', jsonBody: body });
  return (r.data?.Data?.Model?.Models || []).slice(0, safeLimit).map((m) => ({
    repo_id: `${m.Path || ''}/${m.Name || ''}`, org: m.Path || '', name: m.Name || '', chinese_name: m.ChineseName || '',
    license: m.License || '', downloads: m.Downloads || 0, stars: m.Stars || 0,
    tasks: (m.Tasks || []).map((t) => t.Name).filter(Boolean).slice(0, 4),
    updated_unix: m.LastUpdatedTime || m.GmtModified || 0, model_url: `https://modelscope.cn/models/${m.Path || ''}/${m.Name || ''}`,
  }));
}

/** 18. EU CTIS Clinical Trials Radar. */
export async function engineEuCtisTrials({ keyword = 'oncology', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 30);
  const r = await fetchJson('https://euclinicaltrials.eu/ctis-public-api/search', {
    method: 'POST', jsonBody: { pagination: { page: 1, size: safeLimit }, searchCriteria: { containAll: String(keyword || '').slice(0, 120) } }, timeoutMs: 12000,
  });
  return (r.data?.data || []).slice(0, safeLimit).map((t) => ({
    source: 'EU_CTIS', ct_number: t.ctNumber || '', title: t.ctTitle || t.shortTitle || '', sponsor: t.sponsor || '',
    status_code: t.ctStatus ?? '', conditions: t.conditions || '', countries: t.eudraCtInfo?.memberStates || t.decisionDateOverall || '',
    product: t.product || '', start_date: t.startDateEU || t.decisionDate || '',
    portal_url: `https://euclinicaltrials.eu/search-for-clinical-trials/?lang=en&EUCT=${encodeURIComponent(t.ctNumber || '')}`,
  }));
}

/** 19. Global Product Recall & GTIN/EAN Safety Feed — PARALLEL across FR + US + EU (~3x faster). */
export async function engineGlobalProductRecalls({ query = '', gtin = '', source = 'ALL', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const src = String(source || 'ALL').toUpperCase();
  const barcode = String(gtin || '').trim();
  const empty = error => Object.assign([], { coverage: { checked: [], unavailable: [], error } });
  if (barcode && !/^(?:\d{8}|\d{12,14})$/.test(barcode)) return empty('Use an 8, 12, 13 or 14 digit GTIN.');
  if (barcode && !['ALL','FR','RAPPELCONSO'].includes(src)) return empty('Barcode search is available for RappelConso (FR) only.');
  const tasks = [], feeds = [];

  if (src === 'ALL' || src === 'FR' || src === 'RAPPELCONSO') {
    tasks.push((async () => {
      const parts = [`limit=${Math.min(25, safeLimit)}`, 'order_by=date_publication%20desc'];
      feeds.push('FR_RAPPELCONSO');
      const cleanQ = sanitizeOdsql(query);
      if (barcode) parts.push('where=' + encodeURIComponent('search(identification_produits,"' + barcode + '")'));
      else if (cleanQ) parts.push(`where=${encodeURIComponent(`search(libelle,"${cleanQ}")`)}`);
      const r = await fetchJson(`https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/records?${parts.join('&')}`, { cfCacheTtl: 600 });
      if (!r.ok || !Array.isArray(r.data?.results)) throw new Error('FR feed unavailable');
      return r.data.results.flatMap(rec => {
        const rows = rec.identification_produits;
        const codes = [...new Set((Array.isArray(rows) ? rows : [rows || rec.gtin])
          .map(row => String(row || '').split('$')[0].trim()).filter(t => /^(?:\d{8}|\d{12,14})$/.test(t)))];
        if (barcode && !codes.includes(barcode)) return [];
        return [{
        source: 'FR_RAPPELCONSO', reference: rec.numero_fiche || '', published_date: rec.date_publication || '',
        brand: rec.marque_produit || '', product: rec.libelle || rec.modeles_ou_references || '', gtin: barcode || codes[0] || '', gtins: codes,
        category: rec.categorie_produit || '', risks: rec.risques_encourus || '', official_url: rec.lien_vers_la_fiche_rappel || '',
        }];
      });
    })());
  }
  if (!barcode && (src === 'ALL' || src === 'US' || src === 'CPSC')) {
    feeds.push('US_CPSC');
    tasks.push((async () => {
      const sinceIso = new Date(Date.now() - 180 * 86_400_000).toISOString().slice(0, 10);
      const qParam = query ? `&RecallDescription=${encodeURIComponent(query)}` : '';
      const r = await fetchJson(`https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=${sinceIso}${qParam}`, { cfCacheTtl: 600 });
      if (!r.ok || !Array.isArray(r.data)) throw new Error('US feed unavailable');
      return r.data.slice(0, Math.min(15, safeLimit)).map((rec) => ({
        source: 'US_CPSC', reference: String(rec.RecallNumber || rec.RecallID || ''), published_date: rec.RecallDate || '',
        brand: rec.Manufacturers?.[0]?.Name || '', product: rec.Title || rec.Products?.[0]?.Name || '', gtin: '',
        category: rec.Products?.[0]?.Type || '', risks: rec.Hazards?.[0]?.Name || '', official_url: rec.URL || '',
      }));
    })());
  }
  if ((src === 'ALL' || src === 'EU' || src === 'RASFF') && !barcode) {
    feeds.push('EU_RASFF');
    tasks.push((async () => {
      const r = await fetchText('https://webgate.ec.europa.eu/rasff-window/backend/public/consumer/rss/all/', { timeoutMs: 7000, maxBytes: 512_000, cfCacheTtl: 600 });
      if (!r.ok || !/<(?:rss|feed|rdf:RDF)\b/i.test(r.text)) throw new Error('EU feed unavailable');
      const qLow = String(query || '').toLowerCase();
      return parseRssItems(r.text, safeLimit * 2)
        .filter((it) => !qLow || it.title.toLowerCase().includes(qLow))
        .slice(0, safeLimit)
        .map((it) => ({
          source: 'EU_RASFF', reference: it.link.split('/').pop() || '', published_date: it.pubDate,
          brand: '', product: it.title, gtin: '', category: 'Food/Feed/FCM', risks: 'EU RASFF Safety Notification', official_url: it.link,
        }));
    })());
  }
  if (!tasks.length) return empty('Unknown recall source.');
  const results = await Promise.allSettled(tasks);
  const checked = feeds.filter((_, i) => results[i].status === 'fulfilled');
  const unavailable = feeds.filter((_, i) => results[i].status === 'rejected');
  const data = results.flatMap(r => r.status === 'fulfilled' ? r.value : [])
    .sort((a,b) => (Date.parse(b.published_date) || 0) - (Date.parse(a.published_date) || 0))
    .slice(0, safeLimit);
  return Object.assign(data, { coverage: { checked, unavailable } });
}
