import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toOrderPrefill } from './order-prefill.ts';

const account = { email: 'ada@example.invalid', firstName: 'Ada', lastName: 'Rossi', phone: null };
const order = {
  firstName: 'Adele',
  lastName: 'Bianchi',
  phone: '+39 333 1234567',
  customerType: 'private' as const,
  codiceFiscale: 'RSSDAA80A41H501Z',
  partitaIva: null,
};

test('the profile wins, the last order fills what it lacks', () => {
  const address = { line1: 'Via Roma 12\nint. 3', postalCode: null, city: null };
  assert.deepEqual(toOrderPrefill(account, { order, address }), {
    firstName: 'Ada',
    lastName: 'Rossi',
    email: 'ada@example.invalid',
    phone: '+39 333 1234567',
    customerType: 'private',
    codiceFiscale: 'RSSDAA80A41H501Z',
    partitaIva: '',
    address: 'Via Roma 12\nint. 3',
  });
});

test('an older address keeps its CAP and city', () => {
  const address = { line1: 'Via Roma 12', postalCode: '00184', city: 'Roma' };
  assert.equal(toOrderPrefill(account, { order, address }).address, 'Via Roma 12, 00184 Roma');
});

test('a customer with no order gets the profile alone', () => {
  const prefill = toOrderPrefill(account, { order: undefined, address: null });
  assert.equal(prefill.customerType, null);
  assert.equal(prefill.codiceFiscale + prefill.phone + prefill.address, '');
});
