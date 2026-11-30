'use strict';

/**
 * Shared input validation for the vending API.
 * Pure functions only - no database access - so they can be unit tested.
 */

const LIBS = [
  'Meter Library',
  'Price Library',
  'Customer Library',
  'District Library',
  'Sales Station Library',
  'Account Library',
];

const LIMITS = {
  rows: 5000, // rows accepted per library save
  cells: 12, // cells per row
  cellLength: 200, // characters per cell
  bodyBytes: 4 * 1024 * 1024, // Vercel caps request bodies at ~4.5 MB
  amount: 100000, // largest single transaction
  amountMin: 0.01,
};

const isLibName = name => LIBS.includes(name);

/** Trims a value and returns '' for null/undefined. */
function text(value) {
  return String(value === null || value === undefined ? '' : value).trim();
}

/**
 * Validates a whole library payload.
 * @returns {{ok: true, rows: string[][]} | {ok: false, error: string}}
 */
function validRows(rows) {
  if (!Array.isArray(rows)) return { ok: false, error: 'Rows must be an array.' };
  if (rows.length > LIMITS.rows) return { ok: false, error: `Too many rows (limit ${LIMITS.rows}).` };
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) return { ok: false, error: `Row ${i + 1} is not an array.` };
    if (row.length === 0 || row.length > LIMITS.cells) return { ok: false, error: `Row ${i + 1} has an invalid number of columns.` };
    for (const cell of row) {
      if (typeof cell !== 'string' && typeof cell !== 'number') return { ok: false, error: `Row ${i + 1} contains a non-text value.` };
      if (String(cell).length > LIMITS.cellLength) return { ok: false, error: `Row ${i + 1} contains text longer than ${LIMITS.cellLength} characters.` };
    }
    out.push(row.map(cell => text(cell)));
  }
  return { ok: true, rows: out };
}

/**
 * Parses a money/unit quantity. Returns null when the value is not a usable number.
 */
function parseAmount(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 100) / 100;
  if (rounded < LIMITS.amountMin || rounded > LIMITS.amount) return null;
  return rounded;
}

/** Idempotency keys are short, opaque and client generated. */
function isRequestId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(value);
}

/** Clamps an integer query parameter into range. */
function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

/** Rounds to a fixed number of decimals without float drift. */
function round(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

module.exports = { LIBS, LIMITS, isLibName, validRows, parseAmount, isRequestId, clampInt, round, text };
