// A single input contract for OpenAPI and MCP. The generator is the final validator.
const FIELD_DOCS = {
  invoiceNumber: 'Invoice identifier.',
  sellerName: 'Seller legal entity name.',
  sellerVat: 'Seller VAT ID (e.g. DE123456789).',
  sellerIban: 'Seller IBAN for EPC GiroCode.',
  buyerName: 'Buyer legal entity name.',
  buyerReference: 'Buyer Leitweg-ID or order reference.',
  currency: 'ISO 4217 currency code (e.g. EUR).',
  description: 'Line item description.',
  unitCode: 'UN/ECE Rec 20 unit code (e.g. HUR, C62).',
  productName: 'Product name.',
  sku: 'Product SKU or model code.',
  ageRange: 'Intended child age range.',
  batchCode: 'Manufacturing batch or lot code.',
  importerName: 'Importer or domestic manufacturer name.',
  importerAddress: 'Importer mailing address.',
  importerPhoneEmail: 'Importer phone and email contact.',
  recordsCustodian: 'Test-record custodian contact details.',
  mfgDateLocation: 'Manufacture month/year and city/country.',
  testDateLocation: 'Third-party test date and location.',
  laboratoryName: 'CPSC-accepted testing laboratory name.',
  laboratoryAddress: 'Testing laboratory street address.',
  laboratoryContact: 'Testing laboratory phone or email.',
  cnCode: '8-digit EU Combined Nomenclature (CN) code.',
  originCountry: 'ISO 3166-1 alpha-2 country of origin.',
  importerEori: 'EU EORI importer number.',
  reportingQuarter: 'CBAM reporting quarter (e.g. 2026-Q3).',
  gtin: '8, 12, 13, or 14-digit GS1 GTIN/EAN barcode.',
  manufacturerName: 'Manufacturer legal name.',
  manufacturerAddress: 'Manufacturer postal address.',
  manufacturerEmail: 'Manufacturer electronic contact.',
  euRpName: 'EU Responsible Person name.',
  euRpAddress: 'EU Responsible Person postal address.',
  euRpEmail: 'EU Responsible Person contact email.',
  warnings: 'Product safety warnings and instructions.',
  ageGrade: 'Minimum recommended age grade.',
  brand: 'Product brand name.',
  serial: 'Item serial or batch identifier.',
  domain: 'Merchant public domain for GS1 Digital Link.',
  category: 'Product category label.',
  countryOfOrigin: 'ISO 3166-1 alpha-2 origin country.',
};
const fields = names => Object.fromEntries(names.split(' ').map(key => [key, { type: 'string', description: FIELD_DOCS[key] || key }]));
const amount = (scale, positive = false, description = '') => ({
  anyOf: [{ type: 'number', ...(positive ? { exclusiveMinimum: 0 } : { minimum: 0 }) },
    { type: 'string', pattern: '^[0-9]+([.][0-9]{1,' + scale + '})?$' }],
  ...(description ? { description } : {}),
});
const invoice = {
  type: 'object',
  additionalProperties: false,
  required: ['invoiceNumber', 'issueDate', 'sellerName', 'buyerName', 'items'],
  description: 'Supply buyerReference for XRechnung. Provide vatRatePct for standard VAT, zero or omit for exempt invoices. Reject unsupported data instead of truncating it.',
  properties: {
    ...fields('invoiceNumber sellerName sellerVat sellerIban buyerName buyerReference currency'),
    issueDate: { type: 'string', format: 'date', description: 'Invoice issue date (YYYY-MM-DD).' },
    format: { type: 'string', enum: ['xrechnung', 'factur-x'], description: 'Target EN 16931 profile format.' },
    taxScheme: { type: 'string', enum: ['standard', 'kleinunternehmer_de', 'franchise_tva_fr'], description: 'VAT or small-business exemption scheme.' },
    vatRatePct: {
      anyOf: [
        { type: 'number', minimum: 0, maximum: 30 },
        { type: 'string', pattern: '^[0-9]+([.][0-9]{1,2})?$' },
      ],
      description: 'VAT percentage rate (0-30).',
    },
    items: { type: 'array', minItems: 1, maxItems: 100, description: 'Invoice line items (1-100).', items: {
      type: 'object', additionalProperties: false, required: ['description', 'qty', 'unitPrice'],
      properties: { ...fields('description unitCode'), qty: amount(6, true, 'Positive line quantity.'), unitPrice: amount(6, false, 'Net unit price.') },
    } },
  },
};
const cpc = {
  type: 'object', additionalProperties: false, description: 'Draft only. Include all applicable evidence to enable a tracking label. Laboratory status is not verified.',
  properties: {
    ...fields('productName sku ageRange batchCode importerName importerAddress importerPhoneEmail recordsCustodian mfgDateLocation testDateLocation laboratoryName laboratoryAddress laboratoryContact'),
    citations: { type: 'array', items: { type: 'string' }, description: 'Applicable CPSC safety rule citations.' },
  },
};
const cbam = {
  type: 'object', additionalProperties: false, required: ['cnCode', 'originCountry', 'massTonnes'],
  properties: {
    ...fields('cnCode originCountry importerName importerEori reportingQuarter'),
    massTonnes: amount(4, true, 'Net imported mass in metric tonnes.'),
    directSeeOverride: amount(6, false, 'Optional verified direct specific embedded emissions (tCO2e/t).'),
    indirectSeeOverride: amount(6, false, 'Optional verified indirect specific embedded emissions (tCO2e/t).'),
    carbonPricePaidEurPerT: amount(2, false, 'Carbon price effectively paid in origin country (EUR/tCO2e).'),
    euEtsPriceEurPerT: amount(2, false, 'EU ETS reference price per tCO2e in EUR.'),
  },
};
const gpsr = {
  type: 'object', additionalProperties: false, properties: fields('productName sku gtin manufacturerName manufacturerAddress manufacturerEmail euRpName euRpAddress euRpEmail warnings ageGrade'),
};
const passport = {
  type: 'object', additionalProperties: false, required: ['gtin'],
  properties: {
    ...fields('productName brand gtin serial domain category countryOfOrigin'),
    carbonFootprintKg: amount(6, false, 'Lifecycle carbon footprint in kg CO2e.'),
    recycledContentPct: amount(4, false, 'Recycled material share percentage (0-100).'),
    repairabilityScore: amount(4, false, 'Repairability score (0-10).'),
    sparePartsYears: { type: 'integer', minimum: 0, description: 'Guaranteed spare-parts availability in years.' },
  },
};
export const documents = new Map([
  ['/v1/einvoice-generate', invoice], ['/v1/cpsc-cpc', cpc], ['/v1/cbam-validate', cbam],
  ['/v1/gpsr-generator', gpsr], ['/v1/dpp-generate', passport],
]);
