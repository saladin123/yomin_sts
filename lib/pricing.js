'use strict';
const { round } = require('./validate');

const DEFAULT_RATE = 0.5; // fallback price per kWh when a price row is unusable

/**
 * Reads the price row for a category.
 * Row shape: [id, category, price, vatPercent, currency].
 */
function priceFor(priceRows, category) {
  const row = (priceRows || []).find(item => item[1] === category) || [];
  const rate = Number(row[2]) > 0 ? Number(row[2]) : DEFAULT_RATE;
  const vatPct = Number(row[3]) > 0 ? Math.min(Number(row[3]), 100) : 0;
  return { rate, vatPct, currency: row[4] || 'USD', tariff: row[0] || '' };
}

/**
 * Converts a sale into energy and money.
 * Prices are VAT inclusive: the customer pays `amount`, `vat` is the portion
 * already contained in it, and `net` is the amount before VAT.
 *
 * @param {'money'|'unit'} mode "money" = the customer paid an amount, "unit" = the customer bought kWh
 */
function quote(mode, quantity, rate, vatPct) {
  const safeRate = Number(rate) > 0 ? Number(rate) : DEFAULT_RATE;
  const kwh = round(mode === 'unit' ? quantity : quantity / safeRate, 2);
  const amount = round(mode === 'unit' ? quantity * safeRate : quantity, 2);
  const net = round(amount / (1 + vatPct / 100), 2);
  return { kwh, amount, net, vat: round(amount - net, 2) };
}

module.exports = { DEFAULT_RATE, priceFor, quote };
