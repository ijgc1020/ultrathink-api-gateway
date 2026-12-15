// A single input contract for OpenAPI and MCP. The generator is the final validator.
const fields = names => Object.fromEntries(names.split(' ').map(key => [key, { type: 'string' }]));
const amount = (scale, positive = false) => ({
  anyOf: [{ type: 'number', ...(positive ? { exclusiveMinimum: 0 } : { minimum: 0 }) },
    { type: 'string', pattern: '^[0-9]+([.][0-9]{1,' + scale + '})?$' }],
});
const invoice = {
  type: 'object',
  required: ['invoiceNumber', 'issueDate', 'sellerName', 'buyerName', 'items'],
  description: 'Supply buyerReference for XRechnung. Provide vatRatePct for standard VAT, zero or omit for exempt invoices. Reject unsupported data instead of truncating it.',
  properties: {
    ...fields('invoiceNumber sellerName sellerVat sellerIban buyerName buyerReference currency'),
    issueDate: { type: 'string', format: 'date' },
    format: { type: 'string', enum: ['xrechnung', 'factur-x'] },
    taxScheme: { type: 'string', enum: ['standard', 'kleinunternehmer_de', 'franchise_tva_fr'] },
    vatRatePct: { ...amount(2), maximum: 30 },
    items: { type: 'array', minItems: 1, maxItems: 100, items: {
      type: 'object', additionalProperties: false, required: ['description', 'qty', 'unitPrice'],
      properties: { ...fields('description unitCode'), qty: amount(6, true), unitPrice: amount(6) },
    } },
  },
};
const cpc = {
  type: 'object', description: 'Draft only. Include all applicable evidence to enable a tracking label. Laboratory status is not verified.',
  properties: {
    ...fields('productName sku ageRange batchCode importerName importerAddress importerPhoneEmail recordsCustodian mfgDateLocation testDateLocation laboratoryName laboratoryAddress laboratoryContact'),
    citations: { type: 'array', items: { type: 'string' } },
  },
};
const cbam = {
  type: 'object', required: ['cnCode', 'originCountry', 'massTonnes'],
  properties: {
    ...fields('cnCode originCountry importerName importerEori reportingQuarter'),
    massTonnes: amount(4, true), directSeeOverride: amount(6), indirectSeeOverride: amount(6),
    carbonPricePaidEurPerT: amount(2), euEtsPriceEurPerT: amount(2),
  },
};
const gpsr = {
  type: 'object', properties: fields('productName sku gtin manufacturerName manufacturerAddress manufacturerEmail euRpName euRpAddress euRpEmail warnings ageGrade'),
};
const passport = {
  type: 'object', required: ['gtin'],
  properties: {
    ...fields('productName brand gtin serial domain category countryOfOrigin'),
    carbonFootprintKg: amount(6), recycledContentPct: amount(4), repairabilityScore: amount(4), sparePartsYears: { type: 'integer', minimum: 0 },
  },
};
export const documents = new Map([
  ['/v1/einvoice-generate', invoice], ['/v1/cpsc-cpc', cpc], ['/v1/cbam-validate', cbam],
  ['/v1/gpsr-generator', gpsr], ['/v1/dpp-generate', passport],
]);
