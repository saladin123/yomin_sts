'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { priceFor, quote, DEFAULT_RATE } = require('../lib/pricing');

test('priceFor reads the matching category row', () => {
  const prices = [['PC-0001', 'Home', '0.50', '15', 'USD'], ['PC-0002', 'Industry', '0.80', '0', 'EUR']];
  assert.deepEqual(priceFor(prices, 'Industry'), { rate: 0.8, vatPct: 0, currency: 'EUR', tariff: 'PC-0002' });
});

test('priceFor falls back safely when the category is missing or broken', () => {
  assert.equal(priceFor([], 'Home').rate, DEFAULT_RATE);
  assert.equal(priceFor([['PC-9', 'Home', '0', '0', '']], 'Home').rate, DEFAULT_RATE);
  assert.equal(priceFor([['PC-9', 'Home', '0.5', '0', '']], 'Home').currency, 'USD');
  assert.equal(priceFor([['PC-9', 'Home', '0.5', '250', '']], 'Home').vatPct, 100);
});

test('money mode converts a payment into kWh', () => {
  assert.deepEqual(quote('money', 5, 0.5, 0), { kwh: 10, amount: 5, net: 5, vat: 0 });
});

test('unit mode converts kWh into money', () => {
  assert.deepEqual(quote('unit', 10, 0.5, 0), { kwh: 10, amount: 5, net: 5, vat: 0 });
});

test('VAT is the portion already included in the amount paid', () => {
  const sale = quote('money', 115, 0.5, 15);
  assert.equal(sale.amount, 115);
  assert.equal(sale.net, 100);
  assert.equal(sale.vat, 15);
  assert.equal(sale.net + sale.vat, sale.amount);
});

test('values are rounded to two decimals', () => {
  const sale = quote('money', 10, 0.3, 0);
  assert.equal(sale.kwh, 33.33);
  assert.equal(sale.amount, 10);
});
