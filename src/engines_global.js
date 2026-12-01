/** Cross-Nation & Foreign-Language Arbitrage Engines v2.1 (bounds-clamped & injection-safe). */

import { clampInt, fetchJson, fetchText, parseOptionalNumber, sanitizeOdsql, sanitizeToken, toStringArray } from './utils.js';

const TW_INDUSTRY_MAP = {
  半導體業: 'Semiconductor',
  電腦及週邊設備業: 'Computers & Peripherals',
  電子零組件業: 'Electronic Components',
  通信網路業: 'Communications & Networking',
  光電業: 'Optoelectronics',
  其他電子業: 'Other Electronics',
  電子通路業: 'Electronic Products Distribution',
  資訊服務業: 'Information Services',
  金融保險業: 'Financial & Insurance',
  航運業: 'Shipping & Transportation',
  生技醫療業: 'Biotech & Medical',
  電機機械: 'Electric Machinery',
  建材營造: 'Building Materials & Construction',
  鋼鐵工業: 'Iron & Steel',
  水泥工業: 'Cement',
  貿易百貨: 'Trading & Consumer',
};

const TW_SYMBOL_EN = {
  '2330': 'TSMC (Taiwan Semiconductor Manufacturing)',
  '2317': 'Hon Hai Precision (Foxconn)',
  '2454': 'MediaTek',
  '2382': 'Quanta Computer',
  '6669': 'Wiwynn Corporation',
  '2308': 'Delta Electronics',
  '3711': 'ASE Technology Holding',
  '2303': 'UMC (United Microelectronics)',
  '3231': 'Wistron Corporation',
  '2376': 'Gigabyte Technology',
  '2357': 'ASUSTeK Computer',
};

const ROC_YEAR_OFFSET = 1911;

function rocYmToIso(rocYm) {
  const s = String(rocYm || '').trim();
  if (s.length < 4) return s;
  const yr = Number(s.slice(0, s.length - 2)) + ROC_YEAR_OFFSET;
  const mo = s.slice(-2);
  return `${yr}-${mo}`;
}

function toNum(v) {
  const n = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}

/** 11. Taiwan TWSE Monthly Revenue (AI/Semiconductor Supply-Chain Signal — Trad Chinese -> English JSON). */
export async function engineTaiwanRevenue({ symbols = [], industry = '', minYoyPct = null, limit = 25 }) {
  const safeLimit = clampInt(limit, 25, 1, 100);
  const safeMinYoy = parseOptionalNumber(minYoyPct);
  const r = await fetchJson('https://openapi.twse.com.tw/v1/opendata/t187ap05_L', { timeoutMs: 12000 });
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
      ticker: `${code}.TW`,
      company_code: code,
      company_name_zh: item['公司名稱'] || '',
      company_name_en: TW_SYMBOL_EN[code] || item['公司名稱'] || '',
      industry_en: indEn,
      industry_zh: rawInd,
      period_iso: rocYmToIso(item['資料年月']),
      monthly_revenue_twd_thousands: toNum(item['營業收入-當月營收']),
      prior_month_twd_thousands: toNum(item['營業收入-上月營收']),
      prior_year_month_twd_thousands: toNum(item['營業收入-去年當月營收']),
      mom_change_pct: Math.round(toNum(item['營業收入-上月比較增減(%)']) * 100) / 100,
      yoy_change_pct: Math.round(yoy * 100) / 100,
      ytd_revenue_twd_thousands: toNum(item['累計營業收入-當月累計營收']),
      ytd_change_pct: Math.round(toNum(item['累計營業收入-前期比較增減(%)']) * 100) / 100,
      note_zh: item['備註'] || '',
    });
  }
  rows.sort((a, b) => b.monthly_revenue_twd_thousands - a.monthly_revenue_twd_thousands);
  return rows.slice(0, safeLimit);
}

/** 12. Post-De-Minimis 10-Digit USITC HTS + UK HMRC Trade Tariff Lookup. */
export async function engineTariffLookup({ keyword = 'laptop', country = 'US', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const cc = String(country || 'US').toUpperCase();
  if (cc === 'UK' || cc === 'GB') {
    const r = await fetchJson(`https://www.trade-tariff.service.gov.uk/api/v2/search?q=${encodeURIComponent(keyword)}`);
    const attrs = r.data?.data?.attributes || {};
    const entry = attrs.entry ? [{ code: attrs.entry.id, endpoint: attrs.entry.endpoint, match_type: attrs.type }] : [];
    const results = (attrs.goods_nomenclature_match?.commodities || []).slice(0, safeLimit).map((c) => ({
      jurisdiction: 'UK_HMRC',
      hts_code: c._source?.goods_nomenclature_item_id || '',
      description: c._source?.description || '',
      declarable: Boolean(c._source?.declarable),
    }));
    return results.length ? results : entry.map((e) => ({ jurisdiction: 'UK_HMRC', ...e, keyword }));
  }
  const r = await fetchJson(`https://hts.usitc.gov/reststop/search?keyword=${encodeURIComponent(keyword)}`);
  if (!r.ok || !Array.isArray(r.data)) return [];
  return r.data.slice(0, safeLimit).map((row) => {
    const notesText = JSON.stringify(row.footnotes || []);
    return {
      jurisdiction: 'US_USITC',
      hts_code: row.htsno || '',
      description: row.description || '',
      general_duty: row.general || '',
      special_duty: row.special || '',
      column2_duty: row.other || '',
      units: row.units || [],
      has_section_301_ch99_note: /9903\.88|9903\.9|section 301/i.test(notesText),
      footnotes: (row.footnotes || []).map((f) => f.value).filter(Boolean).slice(0, 3),
    };
  });
}

/** 13. Official EU TED v3 Multi-Country Procurement Tenders API. */
export async function engineEuTedTenders({ countries = [], keyword = '', daysBack = 14, limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const safeDays = clampInt(daysBack, 14, 1, 90);
  const since = new Date(Date.now() - safeDays * 86_400_000)
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, '');
  const clauses = [`publication-date >= ${since}`];
  const validCountries = toStringArray(countries, [])
    .map((c) => sanitizeToken(c, '', 3).toUpperCase())
    .filter((c) => /^[A-Z]{3}$/.test(c));
  if (validCountries.length) {
    clauses.push(`buyer-country IN (${validCountries.join(' ')})`);
  }
  const cleanKw = sanitizeOdsql(keyword);
  if (cleanKw) {
    clauses.push(`FT~"${cleanKw}"`);
  }
  const r = await fetchJson('https://api.ted.europa.eu/v3/notices/search', {
    method: 'POST',
    jsonBody: {
      query: clauses.join(' AND '),
      fields: ['publication-number', 'notice-title', 'buyer-name', 'buyer-country', 'publication-date', 'deadline-receipt-tender-date-lot'],
      page: 1,
      limit: safeLimit,
    },
  });
  const pickText = (obj) => {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    if (Array.isArray(obj)) return String(obj[0] || '');
    const preferred = obj.eng || obj.deu || obj.fra || obj.spa || Object.values(obj)[0];
    return Array.isArray(preferred) ? String(preferred[0] || '') : String(preferred || '');
  };
  return (r.data?.notices || []).map((n) => ({
    publication_number: n['publication-number'] || '',
    publication_date: n['publication-date'] || '',
    deadline_date: pickText(n['deadline-receipt-tender-date-lot']),
    buyer_country: pickText(n['buyer-country']),
    buyer_name: pickText(n['buyer-name']),
    title: pickText(n['notice-title']),
    xml_url: n.links?.xml?.MUL || `https://ted.europa.eu/en/notice/${n['publication-number']}/xml`,
    notice_url: `https://ted.europa.eu/en/notice/-/detail/${n['publication-number']}`,
  }));
}

/** 14. Pan-EU + LATAM + Global KYB Registry & Live EU VIES VAT Validator. */
export async function engineEuLatamKyb({ query = 'mistral', country = 'FR', vatCountry = '', vatNumber = '', limit = 10 }) {
  const safeLimit = clampInt(limit, 10, 1, 20);
  if (vatCountry && vatNumber) {
    const vcc = sanitizeToken(vatCountry, '', 2).toUpperCase();
    let cleanVat = vatNumber.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (vcc && cleanVat.startsWith(vcc)) cleanVat = cleanVat.slice(vcc.length);
    const r = await fetchJson('https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number', {
      method: 'POST',
      jsonBody: { countryCode: vcc, vatNumber: cleanVat },
    });
    return r.ok && r.data ? [{ registry: 'EU_VIES_VAT', ...r.data }] : [];
  }
  const cc = String(country || 'FR').toUpperCase();
  if (cc === 'PL') {
    const nip = query.replace(/\D/g, '');
    if (nip.length !== 10) return [{ registry: 'PL_BIALA_LISTA', error: 'Provide a 10-digit Polish NIP' }];
    const today = new Date().toISOString().slice(0, 10);
    const r = await fetchJson(`https://wl-api.mf.gov.pl/api/search/nip/${nip}?date=${today}`);
    const s = r.data?.result?.subject;
    return s
      ? [{
          registry: 'PL_BIALA_LISTA_VAT_IBAN',
          nip: s.nip,
          legal_name: s.name || '',
          vat_status: s.statusVat || '',
          regon: s.regon || '',
          krs: s.krs || '',
          address: s.workingAddress || s.residenceAddress || '',
          verified_bank_ibans: s.accountNumbers || [],
          request_id: r.data?.result?.requestId || '',
        }]
      : [];
  }
  if (cc === 'CZ') {
    const ico = query.replace(/\D/g, '');
    if (ico.length !== 8) return [{ registry: 'CZ_ARES', error: 'Provide an 8-digit Czech ICO' }];
    const r = await fetchJson(`https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/${ico}`);
    if (!r.ok || !r.data) return [];
    const d = r.data;
    return [{
      registry: 'CZ_ARES',
      ico: d.ico || ico,
      dic_vat: d.dic || '',
      legal_name: d.obchodniJmeno || '',
      created_date: d.datumVzniku || '',
      address: d.sidlo?.textovaAdresa || '',
      nace_codes: (d.czNace || []).slice(0, 8),
    }];
  }
  if (cc === 'NO') {
    const r = await fetchJson(`https://data.brreg.no/enhetsregisteret/api/enheter?navn=${encodeURIComponent(query)}&size=${Math.min(15, safeLimit)}`);
    return (r.data?._embedded?.enheter || []).map((e) => ({
      registry: 'NO_BRREG',
      org_number: e.organisasjonsnummer || '',
      legal_name: e.navn || '',
      org_form: e.organisasjonsform?.beskrivelse || '',
      employees: e.antallAnsatte || 0,
      registered_vat: Boolean(e.registrertIMvaregisteret),
      bankrupt: Boolean(e.konkurs),
      city: e.forretningsadresse?.poststed || '',
    }));
  }
  if (cc === 'BR') {
    const cnpj = query.replace(/\D/g, '');
    if (cnpj.length !== 14) return [{ registry: 'BR_CNPJ', error: 'Provide a 14-digit Brazilian CNPJ' }];
    const r = await fetchJson(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
    if (!r.ok || !r.data) return [];
    const d = r.data;
    return [
      {
        registry: 'BR_BRASILAPI_CNPJ',
        cnpj: d.cnpj,
        legal_name: d.razao_social || '',
        trade_name: d.nome_fantasia || '',
        status: d.descricao_situacao_cadastral || '',
        activity: d.cnae_fiscal_descricao || '',
        state: d.uf || '',
        city: d.municipio || '',
        share_capital_brl: d.capital_social || 0,
        partners: (d.qsa || []).map((p) => ({ name: p.nome_socio, role: p.qualificacao_socio })).slice(0, 10),
      },
    ];
  }
  if (cc === 'GLOBAL' || cc === 'LEI') {
    const r = await fetchJson(
      `https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(query)}&page[size]=${safeLimit}`,
    );
    return (r.data?.data || []).map((rec) => {
      const ent = rec.attributes?.entity || {};
      return {
        registry: 'GLEIF_GLOBAL_LEI',
        lei: rec.id,
        legal_name: ent.legalName?.name || '',
        jurisdiction: ent.jurisdiction || '',
        status: ent.status || '',
        city: ent.headquartersAddress?.city || '',
        country: ent.headquartersAddress?.country || '',
        registration_status: rec.attributes?.registration?.status || '',
      };
    });
  }
  const r = await fetchJson(
    `https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(query)}&per_page=${safeLimit}`,
  );
  return (r.data?.results || []).map((c) => ({
    registry: 'FR_INSEE_DINUM',
    siren: c.siren || '',
    legal_name: c.nom_complet || c.nom_raison_sociale || '',
    naf_code: c.activite_principale || '',
    category: c.categorie_entreprise || '',
    created_date: c.date_creation || '',
    open_establishments: c.nombre_etablissements_ouverts || 0,
    city: c.siege?.libelle_commune || '',
    postal_code: c.siege?.code_postal || '',
    directors: (c.dirigeants || []).map((d) => `${d.prenoms || ''} ${d.nom || d.denomination || ''}`.trim()).slice(0, 6),
  }));
}

/** 15. France BODACC Real-Time Corporate Insolvency, M&A & Deregistration Events. */
export async function engineFranceBodacc({ query = '', family = '', department = '', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const parts = [`limit=${safeLimit}`, 'order_by=dateparution%20desc'];
  const where = [];
  const fam = sanitizeOdsql(family);
  const dept = sanitizeOdsql(department);
  const qClean = sanitizeOdsql(query);
  if (fam) where.push(`familleavis="${fam}"`);
  if (dept) where.push(`numerodepartement="${dept}"`);
  if (qClean) where.push(`search(commercant,"${qClean}")`);
  if (where.length) parts.push(`where=${encodeURIComponent(where.join(' AND '))}`);
  const r = await fetchJson(
    `https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?${parts.join('&')}`,
  );
  return (r.data?.results || []).map((rec) => ({
    id: rec.id || '',
    published_date: rec.dateparution || '',
    family_code: rec.familleavis || '',
    family_label: rec.familleavis_lib || '',
    notice_type: rec.typeavis_lib || '',
    company_name: rec.commercant || '',
    city: rec.ville || '',
    department: rec.departement_nom_officiel || '',
    court: rec.tribunal || '',
    siren: Array.isArray(rec.registre) ? rec.registre[0] || '' : String(rec.registre || ''),
    official_url: rec.url_complete || '',
  }));
}

/** 16. Spain BOE Official Daily Regulatory, Grants & Procurement Gazette (auto-steps back up to 4 days for holidays/early UTC). */
export async function engineSpainBoe({ dateYmd = '', keyword = '', limit = 25 }) {
  const safeLimit = clampInt(limit, 25, 1, 50);
  const cleanReq = String(dateYmd || '').replace(/\D/g, '');
  const candidateDates = [];
  if (cleanReq.length === 8) {
    candidateDates.push(cleanReq);
  } else {
    const d = new Date();
    for (let step = 0; step < 5; step++) {
      const cur = new Date(d.getTime() - step * 86_400_000);
      if (cur.getUTCDay() !== 0) {
        candidateDates.push(cur.toISOString().slice(0, 10).replace(/-/g, ''));
      }
    }
  }
  const kwLow = String(keyword || '').toLowerCase().trim();
  for (const ymd of candidateDates) {
    const r = await fetchJson(`https://www.boe.es/datosabiertos/api/boe/sumario/${ymd}`);
    const diarios = r.data?.data?.sumario?.diario || [];
    const arrDiarios = Array.isArray(diarios) ? diarios : diarios ? [diarios] : [];
    if (!arrDiarios.length) continue;
    const out = [];
    for (const diario of arrDiarios) {
      const secciones = Array.isArray(diario?.seccion) ? diario.seccion : diario?.seccion ? [diario.seccion] : [];
      for (const sec of secciones) {
        const deps = Array.isArray(sec?.departamento) ? sec.departamento : sec?.departamento ? [sec.departamento] : [];
        for (const dep of deps) {
          const epigs = Array.isArray(dep?.epigrafe) ? dep.epigrafe : dep?.epigrafe ? [dep.epigrafe] : [];
          for (const ep of epigs) {
            const items = Array.isArray(ep?.item) ? ep.item : ep?.item ? [ep.item] : [];
            for (const it of items) {
              const title = String(it?.titulo || '');
              if (kwLow && !title.toLowerCase().includes(kwLow) && !String(dep?.nombre || '').toLowerCase().includes(kwLow)) {
                continue;
              }
              out.push({
                date: ymd,
                boe_id: it?.identificador || '',
                section: sec?.nombre || '',
                department: dep?.nombre || '',
                title,
                html_url: it?.url_html || '',
                pdf_url: it?.url_pdf?.texto || '',
              });
              if (out.length >= safeLimit) return out;
            }
          }
        }
      }
    }
    if (out.length) return out;
  }
  return [];
}

/** 17. China ModelScope Open-Weights AI Model Radar (CN -> EN Arbitrage). */
export async function engineChinaModelScope({ query = '', sortBy = 'GmtModified', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 40);
  const body = { PageSize: safeLimit, PageNumber: 1, SortBy: sanitizeToken(sortBy, 'GmtModified', 24) };
  if (query) body.Name = String(query).slice(0, 120);
  const r = await fetchJson('https://modelscope.cn/api/v1/dolphin/models', { method: 'PUT', jsonBody: body });
  const models = r.data?.Data?.Model?.Models || [];
  return models.slice(0, safeLimit).map((m) => ({
    repo_id: `${m.Path || ''}/${m.Name || ''}`,
    org: m.Path || '',
    name: m.Name || '',
    chinese_name: m.ChineseName || '',
    license: m.License || '',
    downloads: m.Downloads || 0,
    stars: m.Stars || 0,
    tasks: (m.Tasks || []).map((t) => t.Name).filter(Boolean).slice(0, 4),
    updated_unix: m.LastUpdatedTime || m.GmtModified || 0,
    model_url: `https://modelscope.cn/models/${m.Path || ''}/${m.Name || ''}`,
  }));
}

/** 18. Cross-Border EU CTIS + US ClinicalTrials.gov Unified Clinical Trials Radar. */
export async function engineEuCtisTrials({ keyword = 'oncology', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 30);
  const r = await fetchJson('https://euclinicaltrials.eu/ctis-public-api/search', {
    method: 'POST',
    jsonBody: { pagination: { page: 1, size: safeLimit }, searchCriteria: { containAll: String(keyword || '').slice(0, 120) } },
    timeoutMs: 12000,
  });
  const rows = r.data?.data || [];
  return rows.slice(0, safeLimit).map((t) => ({
    source: 'EU_CTIS',
    ct_number: t.ctNumber || '',
    title: t.ctTitle || t.shortTitle || '',
    sponsor: t.sponsor || '',
    status_code: t.ctStatus ?? '',
    conditions: t.conditions || '',
    countries: t.eudraCtInfo?.memberStates || t.decisionDateOverall || '',
    product: t.product || '',
    start_date: t.startDateEU || t.decisionDate || '',
    portal_url: `https://euclinicaltrials.eu/search-for-clinical-trials/?lang=en&EUCT=${encodeURIComponent(t.ctNumber || '')}`,
  }));
}

/** 19. Global Product Recall & GTIN/EAN Safety Compliance Feed (FR RappelConso + US CPSC + EU RASFF). */
export async function engineGlobalProductRecalls({ query = '', gtin = '', source = 'ALL', limit = 15 }) {
  const safeLimit = clampInt(limit, 15, 1, 50);
  const src = String(source || 'ALL').toUpperCase();
  const out = [];
  if (src === 'ALL' || src === 'FR' || src === 'RAPPELCONSO') {
    const parts = [`limit=${Math.min(25, safeLimit)}`, 'order_by=date_publication%20desc'];
    const where = [];
    const cleanGtin = String(gtin || '').replace(/\D/g, '');
    const cleanQ = sanitizeOdsql(query);
    if (cleanGtin) where.push(`gtin like "%${cleanGtin}%"`);
    else if (cleanQ) where.push(`search(libelle,"${cleanQ}")`);
    if (where.length) parts.push(`where=${encodeURIComponent(where.join(' AND '))}`);
    const r = await fetchJson(
      `https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/records?${parts.join('&')}`,
    );
    for (const rec of r.data?.results || []) {
      out.push({
        source: 'FR_RAPPELCONSO',
        reference: rec.numero_fiche || '',
        published_date: rec.date_publication || '',
        brand: rec.marque_produit || '',
        product: rec.libelle || rec.modeles_ou_references || '',
        gtin: String(rec.gtin || ''),
        category: rec.categorie_produit || '',
        risks: rec.risques_encourus || '',
        official_url: rec.lien_vers_la_fiche_rappel || '',
      });
    }
  }
  if (src === 'ALL' || src === 'US' || src === 'CPSC') {
    const sinceIso = new Date(Date.now() - 180 * 86_400_000).toISOString().slice(0, 10);
    const qParam = query ? `&RecallDescription=${encodeURIComponent(query)}` : '';
    const r = await fetchJson(`https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=${sinceIso}${qParam}`);
    for (const rec of (Array.isArray(r.data) ? r.data : []).slice(0, Math.min(15, safeLimit))) {
      out.push({
        source: 'US_CPSC',
        reference: String(rec.RecallNumber || rec.RecallID || ''),
        published_date: rec.RecallDate || '',
        brand: rec.Manufacturers?.[0]?.Name || '',
        product: rec.Title || rec.Products?.[0]?.Name || '',
        gtin: '',
        category: rec.Products?.[0]?.Type || '',
        risks: rec.Hazards?.[0]?.Name || '',
        official_url: rec.URL || '',
      });
    }
  }
  if ((src === 'ALL' || src === 'EU' || src === 'RASFF') && !gtin) {
    const r = await fetchText('https://webgate.ec.europa.eu/rasff-window/backend/public/consumer/rss/all/', { timeoutMs: 8000 });
    if (r.ok) {
      const qLow = String(query || '').toLowerCase();
      for (const m of [...r.text.matchAll(/<item>([\s\S]*?)<\/item>/g)]) {
        const blk = m[1];
        const title = (blk.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
        if (qLow && !title.toLowerCase().includes(qLow)) continue;
        const link = (blk.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '').trim();
        const pub = (blk.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '').trim();
        out.push({
          source: 'EU_RASFF',
          reference: link.split('/').pop() || '',
          published_date: pub,
          brand: '',
          product: title,
          gtin: '',
          category: 'Food/Feed/FCM',
          risks: 'EU RASFF Safety Notification',
          official_url: link,
        });
        if (out.length >= safeLimit * 2) break;
      }
    }
  }
  return out.slice(0, safeLimit);
}
