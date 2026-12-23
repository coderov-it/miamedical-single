import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkValues, emptyValues, withOrder } from './form-values.ts';
import { changedFields } from './history-changes.ts';
import type { OrderOption } from './types.ts';

const ID = '0b9f7a52-3c1e-4f0a-9d8e-2a6b1c4d5e6f';
const order: OrderOption = {
  id: ID,
  label: 'MIA-1',
  hint: '',
  status: 'delivered',
  rental: { startDate: '2026-12-10', endDate: '2026-12-17' },
  paymentDueAt: null,
  undoTo: null,
  customerEmail: null,
};

test('an empty form names every field, in screen order', () => {
  const { input, failed } = checkValues('customer.create', emptyValues());
  assert.equal(input, null);
  assert.deepEqual(failed, ['firstName', 'lastName', 'email', 'reason']);
});

test('restock is only sent for a rental', () => {
  const values = { ...withOrder(emptyValues(), order), reason: 'Agreed' };
  assert.deepEqual(checkValues('order.end', values).input, {
    operation: 'order.end',
    orderId: ID,
    restock: true,
    reason: 'Agreed',
  });
  values.order = { ...order, rental: null };
  assert.equal((checkValues('order.end', values).input as { restock: boolean }).restock, false);
});

test('the end date must be after the start', () => {
  const values = { ...withOrder(emptyValues(), order), reason: 'Agreed' };
  assert.equal(values.startDate, '2026-12-10');
  values.endDate = '2026-12-10';
  const result = checkValues('order.change_dates', values);
  assert.equal(result.input, null);
  assert.deepEqual(result.failed, ['endDate']);
});

test('an order cannot be given to the customer it already has', () => {
  const values = { ...withOrder(emptyValues(), order), reason: 'Agreed' };
  values.order = { ...order, customerEmail: 'mario@example.com' };
  values.customer = { id: ID, label: 'mario@example.com', hint: '' };
  const result = checkValues('order.assign_customer', values);
  assert.equal(result.input, null);
  assert.deepEqual(result.failed, ['customerId']);
});

test('history keeps only the fields that differ', () => {
  assert.deepEqual(changedFields({ active: true, name: 'A' }, { active: false, name: 'A' }), [
    { field: 'active', before: true, after: false },
  ]);
});
