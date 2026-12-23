import assert from 'node:assert/strict';
import { test } from 'node:test';

import { P } from '@mia/permissions';

import { canVisit } from './route-access.ts';
import { routes } from './routes.ts';

const everyCode = (code: number) => Object.values(P).includes(code as never);

test('every permission code does not open a superuser page', () => {
  assert.equal(canVisit(routes.superOperation, everyCode), false);
  assert.equal(canVisit(routes.superOperation, everyCode, false), false);
});

test('a superuser opens it', () => {
  assert.equal(canVisit(routes.superOperation, everyCode, true), true);
});

test('being superuser leaves permission pages to the permission check', () => {
  assert.equal(
    canVisit(routes.orders, () => false),
    false,
  );
  assert.equal(
    canVisit(routes.profile, () => false),
    true,
  );
});
