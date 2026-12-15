import assert from 'node:assert/strict';
import { test } from 'node:test';

import { paymentDeadline, startsGatewayPayment } from './payment-method.ts';

const NOW = Date.UTC(2026, 0, 1, 10, 0, 0);

test('a card order is due in an hour for a guest and a day when signed in', () => {
  const guest = paymentDeadline('card', { signedIn: false, gatewayEnabled: true, now: NOW });
  const member = paymentDeadline('card', { signedIn: true, gatewayEnabled: true, now: NOW });
  assert.equal(guest?.toISOString(), '2026-01-01T11:00:00.000Z');
  assert.equal(member?.toISOString(), '2026-01-02T10:00:00.000Z');
});

test('a card order has no deadline when no gateway is configured', () => {
  assert.equal(paymentDeadline('card', { signedIn: false, gatewayEnabled: false, now: NOW }), null);
});

test('an on_delivery order never has a deadline, guest or signed in', () => {
  for (const signedIn of [false, true]) {
    assert.equal(
      paymentDeadline('on_delivery', { signedIn, gatewayEnabled: true, now: NOW }),
      null,
    );
  }
});

test('only a card order opens the gateway', () => {
  assert.equal(startsGatewayPayment('card'), true);
  assert.equal(startsGatewayPayment('on_delivery'), false);
});
