import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidEmail,
  isValidIndianPhone,
  normalizePhone,
  isValidPnr,
  isValidTrainNumber,
  isValidStationCode,
  isValidIsoDate,
  parsePositiveInt,
  parseNonNegativeNumber,
} from '../services/shared/validate.js';

test('email validation accepts valid and rejects invalid addresses', () => {
  assert.equal(isValidEmail('traveler@railmate.in'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(isValidEmail(''), false);
});

test('Indian phone normalization and validation', () => {
  assert.equal(normalizePhone('+91 98765 43210'), '9876543210');
  assert.equal(isValidIndianPhone('+91 98765 43210'), true);
  assert.equal(isValidIndianPhone('1234567890'), false);
  assert.equal(isValidIndianPhone('98765'), false);
});

test('PNR, train number, station code, and ISO date validators', () => {
  assert.equal(isValidPnr('2849102941'), true);
  assert.equal(isValidPnr('12345'), false);
  assert.equal(isValidTrainNumber('12952'), true);
  assert.equal(isValidTrainNumber('AB12'), false);
  assert.equal(isValidStationCode('NDLS'), true);
  assert.equal(isValidStationCode('NDLS-EXTRA'), false);
  assert.equal(isValidIsoDate('2026-12-29'), true);
  assert.equal(isValidIsoDate('29-12-2026'), false);
});

test('numeric parsers clamp safely to bounds', () => {
  assert.equal(parsePositiveInt('500', 10, { min: 1, max: 100 }), 100);
  assert.equal(parsePositiveInt('abc', 10, { min: 1, max: 100 }), 10);
  assert.equal(parseNonNegativeNumber(-5, 0, { min: 0, max: 100 }), 0);
  assert.equal(parseNonNegativeNumber('42.5', 0), 42.5);
});
