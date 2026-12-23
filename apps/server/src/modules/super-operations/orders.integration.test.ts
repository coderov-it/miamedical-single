/**
 * Order operations, their dropdown and the history read, against a real Postgres
 * with migration 0031. Throwaway or local database only:
 *
 *   MIA_DB_TESTS=1 node --test --experimental-strip-types \
 *     src/modules/super-operations/orders.integration.test.ts
 */

import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';

import { sql } from '@mia/db';
import type { SuperOperationCode } from '@mia/validators';
import { Hono } from 'hono';

import type { AppEnv } from '../../shared/http/context.ts';
import * as f from './test-fixtures.ts';

const { findOrders } = f.enabled
  ? await import('./order-options.ts')
  : ({} as typeof import('./order-options.ts'));
const { superOperationAdminRoutes } = f.enabled
  ? await import('./routes.ts')
  : ({} as typeof import('./routes.ts'));

const offered = async (tx: f.Tx, operation: SuperOperationCode, orderId: string, q: string) =>
  (await findOrders(f.asDb(tx), q, operation)).find((row) => row.id === orderId);

async function events(tx: f.Tx, orderId: string) {
  const rows = await tx.execute<{ field: string; to_value: string; note: string }>(sql`
    SELECT field, to_value, note FROM order_status_events
    WHERE order_id = ${orderId} AND note = 'Test reason' ORDER BY field`);
  return rows.map((row) => `${row.field}:${row.to_value}`);
}

async function column(tx: f.Tx, orderId: string, name: 'status' | 'customer_account_id') {
  const rows = await tx.execute<{ value: string }>(
    sql`SELECT ${sql.identifier(name)} AS value FROM orders WHERE id = ${orderId}`,
  );
  return rows[0]!.value;
}

describe('super operations on orders (database)', { skip: f.skip }, () => {
  after(f.close);

  test('end with restock closes the rental and puts the units back', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const item = await f.product(tx, 1);
      const order = await f.order(tx, {
        status: 'delivered',
        payment: 'paid',
        productId: item.id,
        quantity: 2,
      });
      assert.ok(await offered(tx, 'order.end', order.id, order.number));
      const input = { operation: 'order.end', orderId: order.id, restock: true };
      const row = await f.perform(tx, admin, input);
      assert.deepEqual(row.before, { status: 'delivered', stock: 'Wheelchair: 1' });
      assert.deepEqual(row.after, { status: 'fulfilled', stock: 'Wheelchair: 3' });
      assert.equal(row.target_label, order.number);
      assert.equal(await f.stockOf(tx, item.id), 3);
      assert.deepEqual(await events(tx, order.id), ['status:fulfilled']);
      const moves = await tx.execute<{ reason: string }>(
        sql`SELECT reason FROM stock_movements WHERE order_id = ${order.id}`,
      );
      assert.deepEqual(
        moves.map((move) => move.reason),
        ['rental_returned'],
      );
      await f.refused(f.perform(tx, admin, input), 409);
      assert.equal(await f.stockOf(tx, item.id), 3);
    }));

  test('end without restock, on a sale, and refused while an extension is open', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const item = await f.product(tx, 1);
      const sale = await f.order(tx, { status: 'delivered', mode: 'fixed', productId: item.id });
      const row = await f.perform(tx, admin, {
        operation: 'order.end',
        orderId: sale.id,
        restock: true,
      });
      assert.deepEqual([row.before, row.after], [{ status: 'delivered' }, { status: 'fulfilled' }]);
      assert.equal(await f.stockOf(tx, item.id), 1);

      const open = await f.order(tx, { status: 'delivered' });
      await tx.execute(sql`INSERT INTO rental_extensions
          (order_id, from_date, to_date, days, amount, line_amounts)
        VALUES (${open.id}, '2027-01-20', '2027-01-25', 5, '10.00', '{}')`);
      assert.equal(await offered(tx, 'order.end', open.id, open.number), undefined);
      const end = { operation: 'order.end', orderId: open.id, restock: false };
      await f.refused(f.perform(tx, admin, end), 409);
    }));

  test('change dates rewrites the period and keeps the other keys', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const order = await f.order(tx, { status: 'out_for_pickup' });
      assert.ok(await offered(tx, 'order.change_dates', order.id, order.number));
      const change = (startDate: string, endDate: string) =>
        f.perform(tx, admin, {
          operation: 'order.change_dates',
          orderId: order.id,
          startDate,
          endDate,
        });
      await f.refused(change('2027-02-30', '2027-03-05'), 422, 'startDate');
      await f.refused(change('2027-02-05', '2027-02-05'), 422, 'endDate');

      const row = await change('2027-02-01', '2027-02-04');
      assert.deepEqual(row.before, { startDate: '2027-01-10', endDate: '2027-01-20' });
      assert.deepEqual(row.after, { startDate: '2027-02-01', endDate: '2027-02-04' });
      const items = await tx.execute<{ rental: Record<string, unknown> }>(
        sql`SELECT configuration->'rental' AS rental FROM order_items WHERE order_id = ${order.id}`,
      );
      assert.deepEqual(items[0]!.rental, {
        startDate: '2027-02-01',
        endDate: '2027-02-04',
        duration: 3,
        unit: 'day',
        packageCode: 'keep-me',
      });
      assert.equal((await events(tx, order.id)).length, 1);

      const hourly = await f.order(tx, { status: 'delivered', unit: 'hour' });
      assert.equal(await offered(tx, 'order.change_dates', hourly.id, hourly.number), undefined);
      const onHourly = { operation: 'order.change_dates', orderId: hourly.id };
      await f.refused(
        f.perform(tx, admin, { ...onHourly, startDate: '2027-02-01', endDate: '2027-02-04' }),
        409,
      );
    }));

  test('extend payment moves the deadline to the end of a Rome day', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const order = await f.order(tx, { due: '1 hour' });
      const extend = (payBefore: string) =>
        f.perform(tx, admin, {
          operation: 'order.extend_payment',
          orderId: order.id,
          payBefore,
        });
      await f.refused(extend('2020-01-01'), 422, 'payBefore');
      const row = await extend('2099-07-15');
      assert.deepEqual(row.after, { payBefore: '2099-07-15 23:59' });
      assert.match((row.before as { payBefore: string }).payBefore, /^\d{4}-\d\d-\d\d \d\d:\d\d$/);
      const due = await offered(tx, 'order.extend_payment', order.id, order.number);
      /* Summer time: Rome is UTC+2. */
      assert.equal(due?.paymentDueAt, '2099-07-15T21:59:59.999Z');
      await f.refused(extend('2099-07-14'), 422, 'payBefore');

      const none = await f.order(tx);
      const onNone = { operation: 'order.extend_payment', orderId: none.id };
      await f.refused(f.perform(tx, admin, { ...onNone, payBefore: '2099-01-01' }), 409);
    }));

  test('undo puts the previous status back, without touching stock', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const order = await f.order(tx, { status: 'delivered' });
      await f.moved(tx, order.id, 'out_for_delivery', 'delivered');
      const listed = await offered(tx, 'order.undo_status', order.id, order.number);
      assert.equal(listed?.undoTo, 'out_for_delivery');
      const input = { operation: 'order.undo_status', orderId: order.id };
      const row = await f.perform(tx, admin, input);
      assert.deepEqual(
        [row.before, row.after],
        [{ status: 'delivered' }, { status: 'out_for_delivery' }],
      );
      assert.deepEqual(await events(tx, order.id), ['status:out_for_delivery']);

      const bare = await f.order(tx, { status: 'delivered' });
      assert.equal(await offered(tx, 'order.undo_status', bare.id, bare.number), undefined);
      await f.refused(f.perform(tx, admin, { ...input, orderId: bare.id }), 409);
    }));

  test('undo from received drops an unsigned termination, not a signed one', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const terminations = async (orderId: string, signed: boolean) => {
        await tx.execute(sql`INSERT INTO rental_terminations
            (number, order_id, language, document_data, signed_at, signature_data)
          VALUES (${`FIN-${crypto.randomUUID()}`}, ${orderId}, 'it', '{}',
            ${signed ? sql`now()` : null}, ${signed ? sql`'{}'::jsonb` : null})`);
      };
      const open = await f.order(tx, { status: 'received' });
      await f.moved(tx, open.id, 'out_for_pickup', 'received');
      await terminations(open.id, false);
      const input = { operation: 'order.undo_status', orderId: open.id };
      const row = await f.perform(tx, admin, input);
      assert.deepEqual(row.after, { status: 'out_for_pickup' });
      const left = await tx.execute(
        sql`SELECT 1 FROM rental_terminations WHERE order_id = ${open.id}`,
      );
      assert.equal(left.length, 0);

      const signed = await f.order(tx, { status: 'received' });
      await f.moved(tx, signed.id, 'delivered', 'received');
      await terminations(signed.id, true);
      assert.equal(await offered(tx, 'order.undo_status', signed.id, signed.number), undefined);
      await f.refused(f.perform(tx, admin, { ...input, orderId: signed.id }), 409);
      assert.equal(await column(tx, signed.id, 'status'), 'received');
    }));

  test('mark paid moves both statuses; a failed one rolls back whole', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const order = await f.order(tx);
      const row = await f.perform(tx, admin, { operation: 'order.mark_paid', orderId: order.id });
      assert.deepEqual(row.before, { status: 'pending', paymentStatus: 'unpaid' });
      assert.deepEqual(row.after, { status: 'paid', paymentStatus: 'paid' });
      assert.deepEqual(await events(tx, order.id), ['paymentStatus:paid', 'status:paid']);

      /* Stock not yet held and none on the shelf: the take refuses after the writes began. */
      const item = await f.product(tx, 0);
      const short = await f.order(tx, { productId: item.id, taken: false });
      const input = { operation: 'order.mark_paid', orderId: short.id };
      await f.refused(f.perform(tx, admin, input), 409);
      assert.equal(await column(tx, short.id, 'status'), 'pending');
      assert.deepEqual(await events(tx, short.id), []);
      const history = await tx.execute(
        sql`SELECT 1 FROM super_operations WHERE order_id = ${short.id}`,
      );
      assert.equal(history.length, 0);

      const paying = await f.order(tx);
      await tx.execute(sql`INSERT INTO payment_attempts
          (order_id, provider, provider_reference, access_token, amount)
        VALUES (${paying.id}, 'nexi', ${crypto.randomUUID()}, ${crypto.randomUUID()}, '10.00')`);
      assert.equal(await offered(tx, 'order.mark_paid', paying.id, paying.number), undefined);
      await f.refused(f.perform(tx, admin, { ...input, orderId: paying.id }), 409);
    }));

  test('assign customer links and confirms; banned and repeat are refused', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const account = await f.customer(tx);
      const banned = await f.customer(tx, { active: false });
      const order = await f.order(tx);
      const assign = (customerId: string) =>
        f.perform(tx, admin, {
          operation: 'order.assign_customer',
          orderId: order.id,
          customerId,
        });
      await f.refused(assign(banned.id), 409);
      const row = await assign(account.id);
      assert.deepEqual([row.before, row.after], [{ customer: null }, { customer: account.email }]);
      assert.equal(await column(tx, order.id, 'customer_account_id'), account.id);
      assert.deepEqual(await events(tx, order.id), ['customerLink:confirmed']);
      await f.refused(assign(account.id), 409);
    }));

  test('over HTTP: options by product title, a run, and its history', () =>
    f.rolledBack(async (tx) => {
      const admin = await f.superuser(tx);
      const order = await f.order(tx);
      const app = new Hono<AppEnv>()
        .use(async (c, next) => {
          c.set('db', f.asDb(tx));
          c.set('user', admin);
          await next();
        })
        .route('/', superOperationAdminRoutes);
      const get = async (path: string) => (await (await app.request(path)).json()) as never;

      const options: { data: unknown[] } = await get('/orders?operation=order.mark_paid&q=wheelch');
      assert.deepEqual(options.data[0], {
        id: order.id,
        label: order.number,
        hint: 'Mario Bianchi, Wheelchair',
        status: 'pending',
        rental: { startDate: '2027-01-10', endDate: '2027-01-20' },
        paymentDueAt: null,
        undoTo: null,
        customerEmail: null,
      });
      const posted = await app.request('/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ operation: 'order.mark_paid', orderId: order.id, reason: 'Cash' }),
      });
      const { data } = (await posted.json()) as { data: { id: string } };
      const history: { data: Array<Record<string, unknown>>; meta: { total: number } } =
        await get('/history?perPage=100');
      const entry = history.data.find((row) => row.id === data.id);
      assert.deepEqual(
        [entry?.operation, entry?.orderId, entry?.reason],
        ['order.mark_paid', order.id, 'Cash'],
      );
      assert.ok(history.meta.total >= 1);
    }));
});
