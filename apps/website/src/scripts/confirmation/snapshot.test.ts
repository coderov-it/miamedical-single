import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type OrderSnapshot, parseSnapshot, readSnapshot, saveSnapshot } from './snapshot.ts';

const snapshot: OrderSnapshot = {
  lines: [{ name: 'Carrozzina', detail: 'Dal 1 al 8 marzo', quantity: 1, total: '€80,00' }],
  total: '€80,00',
  currency: 'EUR',
  transport: { label: 'Consegna a domicilio', amount: 'Al corriere' },
  deliveryMethod: 'homeDelivery',
  address: 'Via Test 1 · 00100 Roma (RM)',
  branch: null,
  phone: '333 0000000',
  accountInvite: null,
  paymentMethod: 'card',
};

test('reads back what was written', () => {
  assert.deepEqual(parseSnapshot(JSON.stringify(snapshot)), snapshot);
});

test('rejects nothing, broken JSON and other shapes', () => {
  for (const raw of [null, '', '{', 'null', '[]', '"text"', '{}']) {
    assert.equal(parseSnapshot(raw), null);
  }
});

test('rejects a snapshot with one bad field', () => {
  const bad = [
    { lines: [{ name: 'x' }] },
    { total: 80 },
    { deliveryMethod: 'drone' },
    { paymentMethod: 'cash' },
    { transport: { label: 'x' } },
    { phone: 3 },
    { accountInvite: 'yes' },
  ];
  for (const change of bad) {
    assert.equal(parseSnapshot(JSON.stringify({ ...snapshot, ...change })), null);
  }
});

test('is kept per order number, and storage that refuses is not an error', () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  Object.assign(globalThis, { window: { sessionStorage: storage } });
  saveSnapshot('MIA-1', snapshot);
  assert.deepEqual(readSnapshot('MIA-1'), snapshot);
  assert.equal(readSnapshot('MIA-2'), null);

  Object.assign(globalThis, { window: {} });
  assert.doesNotThrow(() => saveSnapshot('MIA-1', snapshot));
  assert.equal(readSnapshot('MIA-1'), null);
});
