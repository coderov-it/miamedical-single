import assert from 'node:assert/strict';
import { test } from 'node:test';

import { timelineSteps } from './timeline.ts';

test('a card order shows payment and ends by the delivery method', () => {
  const start = ['received', 'payment', 'contact'];
  assert.deepEqual(timelineSteps('card', 'homeDelivery'), [...start, 'delivery']);
  assert.deepEqual(timelineSteps('card', 'storePickup'), [...start, 'pickup']);
});

test('an on_delivery order is paid at the last step', () => {
  const start = ['received', 'contact'];
  assert.deepEqual(timelineSteps('on_delivery', 'homeDelivery'), [...start, 'deliveryPay']);
  assert.deepEqual(timelineSteps('on_delivery', 'storePickup'), [...start, 'pickupPay']);
});

test('an unknown delivery method ends neutrally', () => {
  assert.deepEqual(timelineSteps('card', null), ['received', 'payment', 'contact', 'either']);
  assert.deepEqual(timelineSteps('on_delivery', null), ['received', 'contact', 'either']);
});
