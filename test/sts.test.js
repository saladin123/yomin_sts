'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateToken, describeEngine, normalizeMeter } = require('../lib/sts');

test('demo tokens are 20 digits in five groups', () => {
  const result = generateToken({ meterNo: '58100096823', kwh: 10, amount: 5, time: new Date().toISOString() });
  assert.match(result.token, /^\d{4} \d{4} \d{4} \d{4} \d{4}$/);
  assert.equal(result.token.replace(/\s/g, '').length, 20);
  assert.equal(result.demo, true);
  assert.equal(result.engine, 'demo');
});

test('tokens are unique per call', () => {
  const tokens = new Set(Array.from({ length: 20 }, () => generateToken({ meterNo: '58100096823' }).token));
  assert.ok(tokens.size > 15, 'expected distinct demo tokens');
});

test('normalizeMeter strips separators and validates digits', () => {
  assert.equal(normalizeMeter(' 581 000 96823 '), '58100096823');
  assert.equal(normalizeMeter('581000-96823'), '58100096823');
  assert.throws(() => normalizeMeter('abc123'));
  assert.throws(() => normalizeMeter('123'));
  assert.throws(() => normalizeMeter(''));
});

test('generateToken refuses unusable meter numbers', () => {
  assert.throws(() => generateToken({ meterNo: 'n/a' }));
});

test('describeEngine reports demo mode', () => {
  assert.deepEqual(describeEngine(), { engine: 'demo', demo: true });
});
