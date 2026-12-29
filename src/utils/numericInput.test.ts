import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClampedNumber, sanitizeNumericDraft } from './numericInput';

test('sanitizeNumericDraft keeps integer digits and allows empty string', () => {
  assert.equal(sanitizeNumericDraft(''), '');
  assert.equal(sanitizeNumericDraft('1'), '1');
  assert.equal(sanitizeNumericDraft('12'), '12');
  assert.equal(sanitizeNumericDraft('12a-3'), '123');
  assert.equal(sanitizeNumericDraft('3.5'), '35');
});

test('sanitizeNumericDraft allows a single decimal point when enabled', () => {
  assert.equal(sanitizeNumericDraft('', true), '');
  assert.equal(sanitizeNumericDraft('.', true), '.');
  assert.equal(sanitizeNumericDraft('3.14', true), '3.14');
  assert.equal(sanitizeNumericDraft('3.1.4', true), '3.14');
  assert.equal(sanitizeNumericDraft('ab12.5h', true), '12.5');
});

test('parseClampedNumber clamps integer drafts only at commit time', () => {
  const bounds = { min: 3, max: 20, fallback: 5 };
  assert.equal(parseClampedNumber('', bounds), 5);
  assert.equal(parseClampedNumber('1', bounds), 3);
  assert.equal(parseClampedNumber('12', bounds), 12);
  assert.equal(parseClampedNumber('99', bounds), 20);
  assert.equal(parseClampedNumber('abc', bounds), 5);
});

test('parseClampedNumber handles decimals cleanly', () => {
  const bounds = { min: 0.5, max: 16, fallback: 5, allowDecimal: true };
  assert.equal(parseClampedNumber('', bounds), 5);
  assert.equal(parseClampedNumber('.', bounds), 5);
  assert.equal(parseClampedNumber('0.2', bounds), 0.5);
  assert.equal(parseClampedNumber('4.5', bounds), 4.5);
  assert.equal(parseClampedNumber('20.5', bounds), 16);
});
