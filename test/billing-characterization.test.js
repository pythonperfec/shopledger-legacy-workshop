'use strict';

var assert = require('node:assert/strict');
var test = require('node:test');

var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

function orderFrom(items, coupon) {
  var totals = pricing.computeTotals(items, coupon || '');

  return {
    id: 3001,
    date: '2026-11-29',
    customer: 'Characterization customer',
    paymentMode: 'cash',
    status: 'completed',
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('pricing applies the HSN slab to the post-discount taxable amount', function () {
  var totals = pricing.computeTotals([
    { id: 1, name: 'Rice', hsn: '1006', price: 200, qty: 2 }
  ], 'WELCOME');

  assert.equal(totals.subtotal, 400);
  assert.equal(totals.discount, 20);
  assert.equal(totals.taxable, 380);
  assert.equal(totals.tax, 19);
  assert.equal(totals.cgst, 9.5);
  assert.equal(totals.sgst, 9.5);
  assert.equal(totals.total, 399);
  assert.deepEqual(totals.lines[0], {
    id: 1,
    name: 'Rice',
    hsn: '1006',
    gstPercent: 5,
    gross: 400,
    discount: 20,
    taxable: 380,
    tax: 19,
    net: 399
  });
});

test('invoice uses the same HSN slab and GST breakdown as the billed order', function () {
  var order = orderFrom([
    { id: 1, sku: 'RICE', name: 'Rice', hsn: '1006', price: 100, qty: 2 }
  ]);
  var figures = invoice.computeInvoiceFigures(order);
  var reconciliation = reports.getGstReconciliation({ orders: [order] });
  var html = invoice.render(order);

  assert.equal(order.tax, 10);
  assert.equal(order.total, 210);
  assert.equal(figures.tax, 10);
  assert.equal(figures.cgst, 5);
  assert.equal(figures.sgst, 5);
  assert.equal(figures.total, 210);

  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.equal(reconciliation.rows[0].matched, true);
  assert.equal(reconciliation.rows[0].delta, 0);
  assert.match(html, /<td class="r">5%<\/td><td class="r">₹10\.00<\/td>/);
  assert.match(html, /Invoice Total<\/td><td class="r">₹210\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('invoice applies SAVE10 and matches the billed post-discount GST total', function () {
  var order = orderFrom([
    { id: 2, sku: 'COFFEE', name: 'Coffee', hsn: '0901', price: 1000, qty: 3 }
  ], 'SAVE10');
  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.subtotal, 3000);
  assert.equal(order.discount, 150);
  assert.equal(order.tax, 513);
  assert.equal(order.total, 3363);

  assert.equal(figures.subtotal, 3000);
  assert.equal(figures.tax, 513);
  assert.equal(figures.discount, 150);
  assert.equal(figures.total, 3363);
});
