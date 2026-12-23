/**
 * Account operations, their dropdown and the blocked guest checkout, against a
 * real Postgres with migration 0031. Throwaway or local database only:
 *
 *   MIA_DB_TESTS=1 node --test --experimental-strip-types \
 *     src/modules/super-operations/customers.integration.test.ts
 */

import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';

import { sql } from '@mia/db';
import { PlaceOrderSchema } from '@mia/validators';
import * as v from 'valibot';

import * as f from './test-fixtures.ts';

const { findCustomers } = f.enabled
  ? await import('./customer-options.ts')
  : ({} as typeof import('./customer-options.ts'));
const { place } = f.enabled
  ? await import('../orders/placement.ts')
  : ({} as typeof import('../orders/placement.ts'));

describe('super operations on accounts (database)', { skip: f.skip }, () => {
  after(f.close);

  test('create: no password, not activated; a taken address is refused', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const email = `new-${crypto.randomUUID()}@example.invalid`;
      const input = { operation: 'customer.create', firstName: 'Luca', lastName: 'Verdi', email };
      const row = await f.perform(tx, admin, input);
      assert.deepEqual(row.before, {});
      assert.deepEqual(row.after, { name: 'Luca Verdi', email, phone: null });
      assert.deepEqual([row.target_label, row.actor_email], [email, admin.email]);
      const rows = await tx.execute<{ activated_at: unknown }>(
        sql`SELECT activated_at FROM customer_accounts WHERE email = ${email}`,
      );
      assert.equal(rows[0]!.activated_at, null);
      await f.refused(f.perform(tx, admin, input), 422, 'email');
    }));

  test('ban cuts access, unban restores it, and each refuses a repeat', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const account = await f.customer(tx);
      await f.signIn(tx, account.id);
      const target = { customerId: account.id };

      const ban = await f.perform(tx, admin, { operation: 'customer.ban', ...target });
      assert.deepEqual([ban.before, ban.after], [{ active: true }, { active: false }]);
      assert.deepEqual(await f.access(tx, account.id), [0, 0]);
      await f.refused(f.perform(tx, admin, { operation: 'customer.ban', ...target }), 409);

      const unban = await f.perform(tx, admin, { operation: 'customer.unban', ...target });
      assert.deepEqual([unban.before, unban.after], [{ active: false }, { active: true }]);
      await f.refused(f.perform(tx, admin, { operation: 'customer.unban', ...target }), 409);
    }));

  test('change email cuts access; same or taken addresses are field errors', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const account = await f.customer(tx);
      const other = await f.customer(tx);
      await f.signIn(tx, account.id);
      const change = (email: string) =>
        f.perform(tx, admin, {
          operation: 'customer.change_email',
          customerId: account.id,
          email,
        });

      await f.refused(change(account.email), 422, 'email');
      await f.refused(change(other.email), 422, 'email');
      assert.deepEqual(await f.access(tx, account.id), [1, 1], 'a refusal rolls back');

      const next = `moved-${crypto.randomUUID()}@example.invalid`;
      const row = await change(next);
      assert.deepEqual([row.before, row.after], [{ email: account.email }, { email: next }]);
      assert.deepEqual(await f.access(tx, account.id), [0, 0]);
    }));

  test('remove password records only whether there is one', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const account = await f.customer(tx, { password: '$argon2id$secret' });
      const input = { operation: 'customer.remove_password', customerId: account.id };
      const row = await f.perform(tx, admin, input);
      assert.deepEqual([row.before, row.after], [{ hasPassword: true }, { hasPassword: false }]);
      assert.equal(JSON.stringify(row).includes('argon2'), false);
      await f.refused(f.perform(tx, admin, input), 409);
    }));

  test('the dropdown offers only eligible accounts, and wildcards are text', () =>
    f.rolledBack(async (tx) => {
      const active = await f.customer(tx);
      const banned = await f.customer(tx, { active: false });
      const ids = async (operation: Parameters<typeof findCustomers>[2], q = '') =>
        (await findCustomers(f.asDb(tx), q, operation)).map((row) => row.id);

      assert.equal((await ids('customer.ban', active.email)).includes(active.id), true);
      assert.deepEqual(await ids('customer.ban', banned.email), []);
      assert.deepEqual(await ids('customer.unban', banned.email), [banned.id]);
      assert.deepEqual(await ids('customer.remove_password', active.email), []);
      assert.deepEqual(await ids('customer.create'), []);
      assert.deepEqual(await ids('order.end'), []);
      assert.deepEqual(await ids('customer.change_email', '%'), []);
      const [hit] = await findCustomers(f.asDb(tx), active.email, 'customer.ban');
      assert.deepEqual(hit, { id: active.id, label: active.email, hint: 'Anna Rossi' });
    }));

  test('a banned account cannot order as a guest, and nothing is written', () =>
    f.rolledBack(async (tx) => {
      const account = await f.customer(tx, { active: false, firstName: '' });
      const item = await f.product(tx, 3);
      const input = v.parse(PlaceOrderSchema, {
        items: [{ productSlug: item.slug, productId: item.id, quantity: 1 }],
        customer: {
          firstName: 'Anna',
          lastName: 'Rossi',
          email: account.email,
          phone: '+39 333 1234567',
          customerType: 'private',
          codiceFiscale: 'RSSNNA80A41H501Z',
        },
        delivery: { method: 'storePickup', pickupCity: 'Roma' },
        paymentMethod: 'on_delivery',
        language: 'it',
      });
      let caught: unknown;
      await place(f.asDb(tx), input, { session: null, ipAddress: null, userAgent: null }).catch(
        (error: unknown) => (caught = error),
      );
      const response = (caught as { getResponse: () => Response }).getResponse();
      const body = (await response.json()) as { error: { code: string } };
      assert.deepEqual([response.status, body.error.code], [403, 'account_blocked']);
      const rows = await tx.execute<{ first_name: string; language: string; orders: number }>(sql`
        SELECT first_name, language,
          (SELECT count(*)::int FROM orders WHERE email = ${account.email}) AS orders
        FROM customer_accounts WHERE id = ${account.id}`);
      assert.deepEqual({ ...rows[0] }, { first_name: '', language: null, orders: 0 });
      assert.equal(await f.stockOf(tx, item.id), 3);
    }));
});
