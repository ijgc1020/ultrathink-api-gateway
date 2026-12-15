#!/usr/bin/env node
// Run the actual Worker routes locally using only a fictional invoice.
import assert from 'node:assert/strict';
import gateway from '../src/index.js';

async function post(path, body, type) {
  const request = new Request('https://example.invalid' + path, {
    method: 'POST', headers: { 'content-type': type }, body,
  });
  const response = await gateway.fetch(request, {}, {});
  const payload = await response.json();
  assert.equal(response.status, 200, payload.error);
  assert.equal(payload.data.length, 1);
  return payload.data[0];
}

const input = {
  format: 'xrechnung',
  invoiceNumber: 'DEMO-01',
  issueDate: '2026-01-15',
  sellerName: 'Example Supplier',
  buyerName: 'Example Customer',
  buyerReference: 'DEMO-ORDER-01',
  vatRatePct: 19,
  items: [{ description: 'Sample service', unitCode: 'HUR', qty: 2, unitPrice: '25.00' }],
};
const draft = await post('/v1/einvoice-generate', JSON.stringify(input), 'application/json');
assert.equal(draft.draft_checks_passed, true);
assert.equal(draft.self_validated_en16931, null);
assert.equal(draft.line_count, input.items.length);
assert.equal(draft.totals.gross, 59.50);
const review = await post('/v1/compliance-validate?mode=einvoice', draft.xml, 'application/xml');
assert.equal(review.valid, true);
assert.equal(review.datev_extf_csv, '');
assert.ok(review.invoice_review_csv);
console.log('Draft passed the selected checks. Full standards validation is still required.');
console.log(review.invoice_review_csv);
