import assert from 'node:assert/strict';
import { test } from 'node:test';

import { P } from '@mia/permissions';
import type { AddonInput, CreateProductInput, UpdateProductInput } from '@mia/validators';

import { addonPermissions, createPermissions, updatePermissions } from './field-permissions.ts';

const PACKAGE = { code: '7-day', price: '30.00', duration: 7, unit: 'day' };
const stored = {
  status: 'active',
  stock: 4,
  basePrice: null,
  marketingRate: '9.00',
  deliveryFee: null,
  currency: 'EUR',
  rentalUnit: 'day',
  rentalPackages: [PACKAGE],
};
const update = (input: object) => updatePermissions(stored, input as UpdateProductInput);

test('sending the stored values back asks for nothing', () => {
  const same = { ...stored, marketingRate: '9', basePrice: undefined };
  assert.deepEqual(update(same), []);
  assert.deepEqual(update({ rentalPackages: [{ ...PACKAGE, name: { it: 'Nuovo' } }] }), []);
  assert.deepEqual(update({ isFeatured: true, brand: 'X' }), []);
});

test('each guarded field asks for its own code', () => {
  assert.deepEqual(update({ status: 'draft' }), [P.PRODUCT_PUBLISH]);
  assert.deepEqual(update({ stock: 5 }), [P.PRODUCT_STOCK]);
  for (const input of [
    { marketingRate: '10.00' },
    { marketingRate: null },
    { deliveryFee: '0.00' },
    { currency: 'USD' },
    { rentalUnit: 'hour' },
    { rentalPackages: [{ ...PACKAGE, price: '31.00' }] },
    { rentalPackages: [{ ...PACKAGE, duration: 8 }] },
    { rentalPackages: [PACKAGE, { ...PACKAGE, code: '1-day' }] },
  ])
    assert.deepEqual(update(input), [P.PRODUCT_PRICE], JSON.stringify(input));
});

test('creating: a draft without stock asks for nothing more', () => {
  const create = (input: object) => createPermissions(input as CreateProductInput);
  assert.deepEqual(create({ status: 'draft', stock: 0, basePrice: '5.00' }), []);
  assert.deepEqual(create({ status: 'active', stock: 2 }), [P.PRODUCT_PUBLISH, P.PRODUCT_STOCK]);
});

test('add-ons: only a price is guarded', () => {
  const addon = { id: 'a', price: '5.00', currency: 'EUR', pricingMode: 'fixed', rentalUnit: null };
  const put = (...input: object[]) => addonPermissions([addon], input as AddonInput[]);
  assert.deepEqual(put({ ...addon, price: '5', name: { it: 'Nuovo' } }), []);
  assert.deepEqual(put(), []);
  assert.deepEqual(put(addon, { ...addon, id: undefined, price: '0.00' }), []);
  assert.deepEqual(put({ ...addon, price: '6.00' }), [P.PRODUCT_PRICE]);
  assert.deepEqual(put({ ...addon, pricingMode: 'rental', rentalUnit: 'day' }), [P.PRODUCT_PRICE]);
  assert.deepEqual(put(addon, { ...addon, id: undefined }), [P.PRODUCT_PRICE]);
});
