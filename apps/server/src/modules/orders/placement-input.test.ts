import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toDelivery } from './mapper.ts';
import { deliverySnapshot } from './placement-input.ts';

const home = {
  method: 'homeDelivery' as const,
  address: { line1: 'Via Roma 12' },
  returnToSameAddress: true,
};

test('a home delivery records the fee the courier collects', () => {
  assert.equal(toDelivery(deliverySnapshot(home, '30.00').block)?.feeOnDelivery, '30.00');
});

test('no fee, or zero, is "to be agreed"; a collection never has one', () => {
  assert.equal(toDelivery(deliverySnapshot(home, null).block)?.feeOnDelivery, null);
  assert.equal(toDelivery(deliverySnapshot(home, '0.00').block)?.feeOnDelivery, null);
  const pickup = {
    method: 'storePickup' as const,
    pickupCity: 'Roma' as const,
    returnToSameAddress: true,
  };
  assert.equal(toDelivery(deliverySnapshot(pickup, '30.00').block)?.feeOnDelivery, null);
});

test('an order placed before this rule reads as having none', () => {
  assert.equal(toDelivery({ method: 'homeDelivery' })?.feeOnDelivery, null);
});
