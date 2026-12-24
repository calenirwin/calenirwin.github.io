import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageAdjective } from '../public/portfolio/age.js';

test('Jasper’s age is a whole-year adjective and rolls over in July in Ontario', () => {
  const age = at => ageAdjective('2024-07', new Date(at));
  assert.equal(age('2024-07-21T12:00Z'), '');
  assert.equal(age('2025-07-01T12:00Z'), 'one-year-old');
  assert.equal(age('2026-12-24T12:00Z'), 'two-year-old');
  assert.equal(age('2027-07-01T03:59Z'), 'two-year-old');
  assert.equal(age('2027-07-01T04:00Z'), 'three-year-old');
});
