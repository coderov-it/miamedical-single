/**
 * The `on_delivery` payment method against a real Postgres. Skipped unless
 * MIA_DB_TESTS=1 and needs the 0030 migration applied. Run against a throwaway or
 * local database, never a shared one:
 *
 *   MIA_DB_TESTS=1 node --test --experimental-strip-types \
 *     src/modules/orders/payment-method.integration.test.ts
 *
 * Every scenario runs inside a rolled-back transaction, like the manual-order tests.
 */

import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';

import { createDatabase, sql } from '@mia/db';
import type { Database } from '@mia/db';

import type { SessionUser } from '../../shared/http/context.ts';

try {
  process.loadEnvFile(new URL('../../../../../.env', import.meta.url));
} catch {
  /* DATABASE_URL may come from the shell instead. */
}

const enabled = process.env.MIA_DB_TESTS === '1' && Boolean(process.env.DATABASE_URL);
const db = enabled ? createDatabase({ max: 1 }) : undefined;

/* Loaded only when enabled: these modules read the whole server environment at import. */
const { findOverdueOrders } = enabled
  ? await import('../payments/attempt-repo.ts')
  : ({} as typeof import('../payments/attempt-repo.ts'));
const { isPayable } = enabled
  ? await import('../payments/start.ts')
  : ({} as typeof import('../payments/start.ts'));
const { recordPayment } = enabled
  ? await import('./manual/payment.ts')
  : ({} as typeof import('./manual/payment.ts'));

type Tx = Parameters<Parameters<NonNullable<typeof db>['transaction']>[0]>[0];
const ROLLBACK = Symbol('rollback');
const asDb = (tx: Tx) => tx as unknown as Database;

async function rolledBack(body: (tx: Tx) => Promise<void>): Promise<void> {
  assert.ok(db);
  try {
    await db.transaction(async (tx) => {
      await body(tx);
      throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
}

/** A complete checkout-placed order: online, private customer, due one hour ago unless `on_delivery`. */
async function checkoutOrder(tx: Tx, method: 'card' | 'on_delivery'): Promise<string> {
  const rows = await tx.execute<{ id: string }>(sql`
    INSERT INTO orders (number, email, source, customer_type, codice_fiscale, first_name,
      last_name, phone, subtotal, total, payment_method, payment_due_at, stock_taken)
    VALUES (${`TEST-${crypto.randomUUID()}`}, 'od-test@example.invalid', 'online', 'private',
      'RSSNNA80A41H501Z', 'Anna', 'Rossi', '+39 333 1234567', '180.00', '180.00', ${method},
      ${method === 'card' ? sql`now() - interval '1 hour'` : null}, true)
    RETURNING id`);
  return rows[0]!.id;
}

describe(
  'on_delivery orders (database)',
  { skip: !enabled && 'set MIA_DB_TESTS=1 and DATABASE_URL' },
  () => {
    after(async () => {
      await (db?.$client as { end?: () => Promise<void> } | undefined)?.end?.();
    });

    test('the payment method defaults to card and rejects unknown values', () =>
      rolledBack(async (tx) => {
        const rows = await tx.execute<{ payment_method: string }>(sql`
          INSERT INTO orders (number, email, subtotal, total)
          VALUES (${`TEST-${crypto.randomUUID()}`}, 'od-test@example.invalid', '1.00', '1.00')
          RETURNING payment_method`);
        assert.equal(rows[0]!.payment_method, 'card');
        await assert.rejects(
          tx.transaction(async () => {
            await tx.execute(sql`
              INSERT INTO orders (number, email, subtotal, total, payment_method)
              VALUES (${`TEST-${crypto.randomUUID()}`}, 'od-test@example.invalid', '1.00', '1.00', 'cheque')`);
          }),
        );
      }));

    test('the sweep ignores an on_delivery order and still finds the overdue card one', () =>
      rolledBack(async (tx) => {
        const card = await checkoutOrder(tx, 'card');
        const onDelivery = await checkoutOrder(tx, 'on_delivery');
        const overdue = (await findOverdueOrders(asDb(tx), new Date())).map((row) => row.id);
        assert.equal(overdue.includes(card), true);
        assert.equal(overdue.includes(onDelivery), false);
      }));

    test('an on_delivery order is never payable online', () => {
      const base = { status: 'pending', paymentStatus: 'unpaid', paymentDueAt: null };
      assert.equal(isPayable({ ...base, paymentMethod: 'on_delivery' }), false);
      assert.equal(isPayable({ ...base, paymentMethod: 'card' }), true);
    });

    test('staff can record the payment on a checkout-placed on_delivery order', () =>
      rolledBack(async (tx) => {
        const email = `od-${crypto.randomUUID()}@example.invalid`;
        const admin = await tx.execute<{ id: string }>(
          sql`INSERT INTO admin_users (email, is_superuser) VALUES (${email}, true) RETURNING id`,
        );
        const agent: SessionUser = {
          id: admin[0]!.id,
          email,
          fullName: 'Agent',
          isSuperuser: true,
          permissions: [],
        };
        const id = await checkoutOrder(tx, 'on_delivery');
        const paid = await recordPayment(asDb(tx), id, { method: 'cash' }, agent);
        assert.deepEqual([paid.status, paid.paymentStatus], ['paid', 'paid']);
      }));
  },
);
