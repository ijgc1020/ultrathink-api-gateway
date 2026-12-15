import assert from 'node:assert/strict';
import test from 'node:test';
import { buildEuGpsrBlock } from './src/wave2_gap_tools.js';
import { buildEuCbamReport, buildEuDppPassport, generateEn16931Invoice, validateGs1Gtin } from './src/wave3_gap_tools.js';
import { buildCpscCpc, calculateEuEprLucid } from './src/wave3_tier2_tools.js';

const item = { description: 'Time & materials', qty: 3, unitPrice: '1.005', unitCode: 'HUR' };
const invoice = {
  invoiceNumber: 'DA-001', issueDate: '2026-02-28', sellerName: 'Supplier', buyerName: 'Buyer',
  buyerReference: 'BR-001', vatRatePct: 19, items: [item],
};
function rejected(result) {
  assert.equal(result.__httpError, true, JSON.stringify(result).slice(0, 100));
  assert.equal(result.status, 400);
  assert.equal(result.code, 'INVALID_DOCUMENT_INPUT');
  assert.ok(result.error);
  for (const field of ['xml', 'epc_girocode_payload', 'invoice_review_csv', 'datev_extf_csv', 'totals', 'cbam_quarterly_xml', 'emissions']) {
    assert.ok(!(field in result));
  }
}

for (const format of ['xrechnung', 'factur-x']) {
  test(`${format} retains every declared line and reconciles price, tax and due amount`, () => {
    const ubl = format === 'xrechnung';
    for (const count of [1, 51, 100]) {
      const items = Array.from({ length: count }, (_, i) => ({ ...item, description: `Test & <row> ${i + 1}` }));
      const r = generateEn16931Invoice({ ...invoice, format, items });
      assert.equal(r.draft_checks_passed, true, r.error);
      assert.equal(r.self_validated_en16931, null);
      assert.ok(r.validation_warnings.some(line => line.includes('EN 16931')));
      assert.equal(r.line_count, count);
      const totals = [...r.xml.matchAll(ubl
        ? /<cac:InvoiceLine>.*?<cbc:LineExtensionAmount currencyID="EUR">([\d.]+)</g
        : /<ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>([\d.]+)</g)];
      assert.equal(totals.length, count);
      for (const match of totals) assert.equal(match[1], '3.02');
      const net = count * 302;
      const tax = Math.round(net * 19 / 100);
      assert.deepEqual(r.totals, { net: net / 100, tax: tax / 100, gross: (net + tax) / 100, currency: 'EUR', vat_rate_pct: 19 });
      assert.equal(r.xml.match(/>1\.005</g).length, count);
      assert.equal(r.xml.match(/unitCode="HUR">3</g).length, count);
      assert.ok(r.xml.includes(`Test &amp; &lt;row&gt; ${count}<`));
      assert.ok(r.xml.includes(`>${((net + tax) / 100).toFixed(2)}<`));
      assert.equal(r.datev_extf_csv, '');
      assert.doesNotMatch(r.invoice_review_csv, /EXTF|Buchungsstapel/);
      assert.ok(r.invoice_review_csv.endsWith(((net + tax) / 100).toFixed(2).replace('.', ',')));
      assert.equal(r.epc_girocode_payload, '');
      assert.doesNotMatch(r.xml, /IBANID|PayeeFinancialAccount|Muster Consulting|DE123456789/);
    }
  });

  test(`${format} rejects invalid invoices and line items without issuing any monetary output`, () => {
    for (const items of [undefined, null, {}, [], [null], ['a'], [false], [item, {}], new Array(2), Array(101).fill(item)]) {
      rejected(generateEn16931Invoice({ ...invoice, format, items }));
    }
    const malformed = [undefined, null, '', '  ', '3,2', '1e4', true, [], [1], {}, NaN, Infinity, -1, 0.0000001, 1e100];
    for (const key of ['qty', 'unitPrice']) {
      for (const value of malformed) rejected(generateEn16931Invoice({ ...invoice, format, items: [{ ...item, [key]: value }] }));
    }
    for (const change of [{ qty: 0 }, { qty: '0.000' }, { description: ' ' }, { unitCode: 'x?' }, { vatRatePct: 9 }, { qty: 1e10, unitPrice: 1e10 }]) {
      rejected(generateEn16931Invoice({ ...invoice, format, items: [{ ...item, ...change }] }));
    }
    for (const vatRatePct of [...malformed, 31, 0.009]) rejected(generateEn16931Invoice({ ...invoice, format, vatRatePct }));
  });
}

test('invoice scheme, dates, identity and payment information must be explicit and consistent', () => {
  for (const change of [
    { taxScheme: 'custom' }, { taxScheme: 'franchise_tva_fr' }, { taxScheme: null }, { format: 'pdf' },
    { invoiceNumber: '' }, { sellerName: ' ' }, { buyerName: '\u0000' }, { buyerReference: ' ' },
    { issueDate: '2026-02-29' }, { issueDate: '2026-15-11' }, { currency: 'XYZ' }, { currency: 'EURO' },
    { sellerIban: 'DE00370400440532013000' }, { sellerIban: 'abc' },
  ]) rejected(generateEn16931Invoice({ ...invoice, ...change }));
  for (const [taxScheme, format] of [['franchise_tva_fr', 'factur-x'], ['kleinunternehmer_de', 'xrechnung']]) {
    const r = generateEn16931Invoice({ ...invoice, format, taxScheme, vatRatePct: undefined, sellerIban: 'DE89370400440532013000' });
    assert.equal(r.totals.tax, 0);
    assert.equal(r.totals.gross, 3.02);
    assert.match(r.epc_girocode_payload, /EUR3\.02/);
  }
});

test('explicit zero amount, sub-unit quantity and half-cent tax boundaries are preserved', () => {
  const r = generateEn16931Invoice({ ...invoice, vatRatePct: '10.00', items: [
    { ...item, qty: '0.005', unitPrice: 10 }, { ...item, qty: 7, unitPrice: 0 },
  ] });
  assert.deepEqual(r.totals, { net: 0.05, tax: 0.01, gross: 0.06, currency: 'EUR', vat_rate_pct: 10 });
  assert.match(r.xml, />0\.005</);
});

const cbam = {
  cnCode: '72085120', massTonnes: 40, originCountry: 'TR', importerName: 'Vendor & Co',
  importerEori: 'DE123456789012345', reportingQuarter: '2026-Q3', euEtsPriceEurPerT: 75,
};
test('CBAM draft preserves actual mass and prices, flags missing importer data and unmatched sectors', () => {
  const r = buildEuCbamReport(cbam);
  assert.equal(r.emissions.total_embedded_emissions_tco2e, 84);
  assert.equal(r.emissions.estimated_cbam_certificate_cost_eur, 6300);
  assert.match(r.cbam_quarterly_xml, /<cbam:NetMassTonnes>40</);
  assert.match(r.cbam_quarterly_xml, /Vendor &amp; Co/);
  assert.equal(buildEuCbamReport({ ...cbam, massTonnes: '0.0001' }).emissions.mass_tonnes, 0.0001);
  assert.equal(buildEuCbamReport({ ...cbam, euEtsPriceEurPerT: 0 }).emissions.estimated_cbam_certificate_cost_eur, 0);
  for (const key of ['importerEori', 'reportingQuarter', 'importerName', 'euEtsPriceEurPerT']) {
    const incomplete = buildEuCbamReport({ ...cbam, [key]: undefined });
    assert.equal(incomplete.cbam_quarterly_xml, null);
    assert.ok(incomplete.warnings.length);
  }
  const unknown = buildEuCbamReport({ ...cbam, cnCode: '99999999' });
  assert.equal(unknown.emissions.total_embedded_emissions_tco2e, null);
  assert.equal(unknown.cbam_quarterly_xml, null);
});

test('CBAM rejects invalid mass, decimal prices, input shape and incompatible units', () => {
  for (const massTonnes of [undefined, null, ' ', true, [], 0, -4, 0.00001, Infinity, NaN, '1t', '1,5', '9e50']) {
    rejected(buildEuCbamReport({ ...cbam, massTonnes }));
  }
  for (const change of [{ cnCode: '7208' }, { cnCode: '27160000' }, { originCountry: 'TUR' }, { reportingQuarter: 'bad' },
    { directSeeOverride: -4 }, { euEtsPriceEurPerT: '' }, { carbonPricePaidEurPerT: -1 }]) rejected(buildEuCbamReport({ ...cbam, ...change }));
});

test('invalid or missing GTIN produces diagnostics without any publishable artifacts', () => {
  for (const gtin of [null, undefined, '', '00000000', '4006381333939', 'a4006381333931', '4006381333931-z', [4006381333931]]) {
    const r = buildEuDppPassport({ gtin, domain: 'shop.example', serial: 'S-1' });
    assert.equal(r.gtin_validation.valid, false);
    for (const k of ['gs1_digital_link_uri', 'qr_preview_url', 'passport_json_ld', 'shopify_metafield_json', 'embed_script_tag']) {
      assert.equal(r[k], null);
    }
  }
  assert.equal(validateGs1Gtin('4006381333939').expected_check_digit, 1);
});

test('DPP only contains supplied attributes and retains supplied serial exactly', () => {
  const d = { gtin: '4006381333931', domain: 'shop.example', serial: 'SN-1', productName: '</script>' };
  const r = buildEuDppPassport(d);
  assert.equal(r.gs1_digital_link_uri, 'https://shop.example/01/04006381333931/21/SN-1');
  assert.equal(r.passport_json_ld.sustainability, undefined);
  assert.match(r.embed_script_tag, /\\u003c/);
  assert.equal(buildEuDppPassport({ gtin: d.gtin }).gs1_digital_link_uri, null);
  for (const change of [{ domain: 'shop.example/a' }, { serial: '..' }, { recycledContentPct: 101 }, { repairabilityScore: -1 }, { carbonFootprintKg: '' }]) {
    rejected(buildEuDppPassport({ ...d, ...change }));
  }
});

const gpsr = {
  productName: 'Example mug', manufacturerName: 'Example', manufacturerAddress: 'Austin', manufacturerEmail: 'a@b.c',
  euRpName: 'Example rep', euRpAddress: 'Madrid', euRpEmail: 'b@a.c', warnings: 'Hot liquids',
};
test('GPSR requires real input and withholds incomplete or invalid snippets', () => {
  for (const input of [null, {}, { productName: 'Item' }, { ...gpsr, manufacturerEmail: 'bad' }, { ...gpsr, warnings: true },
    { ...gpsr, gtin: '4006381333939' }, { ...gpsr, warnings: 'x'.repeat(601) }]) {
    const r = buildEuGpsrBlock(input);
    assert.equal(r.compliant_checklist, false);
    assert.ok(r.missing_fields.length);
    assert.equal(r.snippet_html + r.snippet_shopify_liquid + r.snippet_markdown, '');
    assert.doesNotMatch(JSON.stringify(r), /CE marked|Austin, TX|EU Authorized Rep GmbH/);
  }
  const r = buildEuGpsrBlock({ ...gpsr, warnings: '<img> {{ composition }} {% test %}' });
  assert.equal(r.compliant_checklist, true);
  assert.doesNotMatch(r.snippet_shopify_liquid, /<img>|{{ composition }}|{% test %}/);
  assert.doesNotMatch(r.snippet_markdown, /<img>/);
});

const cpc = {
  productName: 'Wooden blocks', sku: 'A1', batchCode: 'B1', importerName: 'Example importer', importerAddress: 'Austin',
  importerPhoneEmail: '+1 202 555 0123', recordsCustodian: 'Staff, Austin, +1 202 555 0123, support@demo.example',
  mfgDateLocation: '2026-01 Austin', testDateLocation: '2026-02 Austin', citations: ['Rule supplied by caller'],
  laboratoryName: 'Demo & Co', laboratoryAddress: 'Austin', laboratoryContact: '+1 202 555 0141',
};
test('CPC requires explicit citations, laboratory and contact information and never claims verification', () => {
  for (const input of [null, {}, { productName: 'Sample' }, ...['laboratoryName', 'laboratoryAddress', 'laboratoryContact',
    'recordsCustodian', 'citations', 'importerPhoneEmail', 'importerAddress', 'testDateLocation', 'mfgDateLocation'].map(key => ({ ...cpc, [key]: undefined }))]) {
    const r = buildCpscCpc(input);
    assert.equal(r.compliant_7_elements, false);
    assert.ok(r.missing_elements.length);
    assert.match(r.cpc_html, /Incomplete draft/);
    assert.equal(r.tracking_label_text, '');
    assert.doesNotMatch(r.cpc_html, /Verified per|retain lab report|BrightPlay|ID #1024|Issued pursuant/);
  }
  const r = buildCpscCpc(cpc);
  assert.equal(r.compliant_7_elements, true);
  assert.equal(r.laboratory_verified, false);
  assert.ok(r.draft);
  assert.match(r.cpc_html, /Demo &amp; Co/);
  assert.ok(r.tracking_label_text.includes('B1'));
});

test('EPR never upgrades zero orders or zero packaging to a charge', () => {
  for (const input of [{ annualOrders: 0, paperCardboardGrams: 150 }, { annualOrders: 100, paperCardboardGrams: 0 }, { annualOrders: 0 }]) {
    const r = calculateEuEprLucid({ ...input, shipsToGermany: true });
    assert.equal(r.annual_orders, input.annualOrders);
    assert.equal(r.total_packaging_mass_kg, 0);
    assert.equal(r.estimated_de_dual_system_fee_eur_yr, 0);
    assert.deepEqual(r.obligations_checklist, []);
  }
  const demo = calculateEuEprLucid({ annualOrders: '4000', paperCardboardGrams: '200', plasticGrams: 25, shipsToGermany: true });
  assert.equal(demo.total_packaging_mass_kg, 900);
  assert.equal(demo.estimated_de_dual_system_fee_eur_yr, 321);
  assert.equal(calculateEuEprLucid({ annualOrders: 1, plasticGrams: 1 }).total_packaging_mass_kg, 0.001);
  for (const annualOrders of [null, undefined, false, [], -1, 2.5, '', '100?', NaN, Infinity]) rejected(calculateEuEprLucid({ annualOrders }));
  for (const change of [{ glassGrams: -1 }, { plasticGrams: '1g' }, { woodGrams: false }, { shipsToGermany: 'false' }]) {
    rejected(calculateEuEprLucid({ annualOrders: 12, ...change }));
  }
});
