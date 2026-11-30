'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { isLibName, validRows, parseAmount, isRequestId, clampInt, round, LIMITS } = require('../lib/validate');

test('isLibName only accepts the six known libraries', () => {
  assert.equal(isLibName('Meter Library'), true);
  assert.equal(isLibName('Account Library'), true);
  assert.equal(isLibName('meter library'), false);
  assert.equal(isLibName('users; DROP TABLE users'), false);
});

test('validRows trims cells and keeps row order', () => {
  const result = validRows([['CTS-00001', ' Tester ', ' China ']]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.rows, [['CTS-00001', 'Tester', 'China']]);
});

test('validRows rejects malformed payloads', () => {
  assert.equal(validRows('nope').ok, false);
  assert.equal(validRows([['ok'], 'not-a-row']).ok, false);
  assert.equal(validRows([[]]).ok, false);
  assert.equal(validRows([[{ nested: true }]]).ok, false);
  assert.equal(validRows([['x'.repeat(LIMITS.cellLength + 1)]]).ok, false);
});

test('validRows enforces the row limit', () => {
  const rows = Array.from({ length: LIMITS.rows + 1 }, (_, index) => [`row-${index}`]);
  assert.equal(validRows(rows).ok, false);
});

test('parseAmount accepts usable amounts only', () => {
  assert.equal(parseAmount(5), 5);
  assert.equal(parseAmount('12.345'), 12.35);
  assert.equal(parseAmount(0), null);
  assert.equal(parseAmount(-3), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount(undefined), null);
  assert.equal(parseAmount(LIMITS.amount + 1), null);
  assert.equal(parseAmount(LIMITS.amount), LIMITS.amount);
});

test('isRequestId accepts opaque client keys only', () => {
  assert.equal(isRequestId('8f2c1d4e-1234'), true);
  assert.equal(isRequestId('short'), false);
  assert.equal(isRequestId('has space here'), false);
  assert.equal(isRequestId(null), false);
});

test('clampInt keeps paging parameters inside range', () => {
  assert.equal(clampInt('50', 10, 1, 500), 50);
  assert.equal(clampInt('0', 10, 1, 500), 1);
  assert.equal(clampInt('9999', 10, 1, 500), 500);
  assert.equal(clampInt('abc', 10, 1, 500), 10);
  assert.equal(clampInt(null, 10, 1, 500), 10);
});

test('round avoids float drift', () => {
  assert.equal(round(1.005, 2), 1.01);
  assert.equal(round(0.1 + 0.2, 2), 0.3);
});
