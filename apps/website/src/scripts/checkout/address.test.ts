import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isPostalCode, joinAddress } from './address.ts';

const base = { street: 'Via Roma 10', unit: '', city: 'Roma', postalCode: '00100', province: 'RM' };

test('joins street, CAP, city and province over two lines', () => {
  assert.equal(joinAddress(base), 'Via Roma 10\n00100 Roma (RM)');
});

test('puts the unit on the first line after a comma', () => {
  const joined = joinAddress({ ...base, unit: 'Scala B, piano 2' });
  assert.equal(joined, 'Via Roma 10, Scala B, piano 2\n00100 Roma (RM)');
});

test('is stable: stray whitespace does not change the result', () => {
  const messy = { ...base, street: '  Via   Roma 10 ', city: ' Roma\n' };
  assert.equal(joinAddress(messy), joinAddress(base));
});

test('a free-text province goes in the brackets as typed', () => {
  assert.equal(joinAddress({ ...base, province: 'NA' }), 'Via Roma 10\n00100 Roma (NA)');
});

test('the CAP is exactly five digits', () => {
  assert.equal(isPostalCode('00100'), true);
  assert.equal(isPostalCode('0010'), false);
  assert.equal(isPostalCode('001000'), false);
  assert.equal(isPostalCode('00a00'), false);
});
