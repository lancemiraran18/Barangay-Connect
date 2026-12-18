const test = require('node:test');
const assert = require('node:assert/strict');
const { ordinal, age, issuedLine } = require('../src/services/certificates');
const { normalizeMobile } = require('../src/lib/validate');

test('ordinal handles the teens and 21-23', () => {
  const got = [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30].map(ordinal);
  assert.deepEqual(got, ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '30th']);
});

test('age counts a birthday only once it has arrived', () => {
  const now = new Date('2026-12-18T00:00:00Z');
  assert.equal(age('1990-12-19', now), 35);
  assert.equal(age('1990-12-18', now), 36);
});

test('normalizeMobile accepts local and +63 forms, rejects the rest', () => {
  assert.equal(normalizeMobile('0917 123 4567'), '09171234567');
  assert.equal(normalizeMobile('+639171234567'), '09171234567');
  assert.equal(normalizeMobile('639171234567'), '09171234567');
  assert.equal(normalizeMobile('0817123456'), null);
  assert.equal(normalizeMobile(''), null);
});

test('issuedLine uses the Manila calendar date, not UTC', () => {
  const b = { name: 'Barangay A', municipality: 'Municipality of B', province: 'Province of C' };
  // 17:00 UTC on Dec 18 is already 01:00 on Dec 19 in Manila.
  assert.match(issuedLine('2026-12-18T17:00:00Z', b), /^Issued this 19th day of December 2026 at Barangay A/);
});
