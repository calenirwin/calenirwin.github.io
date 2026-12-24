import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageInWords } from '../public/portfolio/age.js';

test('Jasper’s age changes with the month in Ontario', () => {
  const age = at => ageInWords('2024-07', new Date(at));
  assert.equal(age('2024-07-21T12:00Z'), '');
  assert.equal(age('2024-08-01T12:00Z'), '1 month old');
  assert.equal(age('2024-09-12T12:00Z'), '2 months old');
  assert.equal(age('2025-07-01T12:00Z'), '1 year old');
  assert.equal(age('2025-08-15T12:00Z'), '1 year, 1 month old');
  assert.equal(age('2026-12-24T12:00Z'), '2 years, 5 months old');
  assert.equal(age('2027-07-01T03:59Z'), '2 years, 11 months old');
  assert.equal(age('2027-07-01T04:00Z'), '3 years old');
});
