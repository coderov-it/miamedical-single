/** Ending a rental by hand and moving its dates. */

import type { Transaction } from '@mia/db';
import { and, asc, eq, inArray, sql } from '@mia/db';
import { orderItems, products } from '@mia/db/schema';

import { isRealDay, rentalDays } from '../../shared/day-range.ts';
import { conflict } from '../../shared/http/errors.ts';
import type { SessionUser } from '../../shared/http/context.ts';
import { isRentalLine, RENTAL_RUNNING_STATUSES } from '../../shared/rental-calendar.ts';
import { setStockContext } from '../../shared/stock-context.ts';
import { applyTransitionInTx } from '../orders/transition-repo.ts';
import * as extensions from '../rental-extensions/repo.ts';
import {
  badField,
  lockOrder,
  writeOrderEvent,
  type Input,
  type LockedOrder,
  type Outcome,
} from './shared.ts';

type Units = Map<string, { quantity: number; title: string }>;

/** Out with the customer, and no extension half-way through. */
async function assertRunning(tx: Transaction, order: LockedOrder): Promise<void> {
  if (!(RENTAL_RUNNING_STATUSES as readonly string[]).includes(order.status)) {
    throw conflict(`This order is ${order.status}, not out with the customer.`);
  }
  if (await extensions.hasOpen(tx, order.id)) {
    throw conflict('This order has an open extension. Finish or cancel it first.');
  }
}

function findRentalLines(tx: Transaction, orderId: string) {
  return tx
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.orderId, orderId), isRentalLine))
    .orderBy(asc(orderItems.id));
}

/** Units per product across the rental lines; a deleted product has nowhere to go back to. */
async function rentedUnits(tx: Transaction, orderId: string): Promise<Units> {
  const units: Units = new Map();
  for (const line of await findRentalLines(tx, orderId)) {
    if (!line.productId) continue;
    const entry = units.get(line.productId) ?? { quantity: 0, title: line.productTitle };
    entry.quantity += line.quantity;
    units.set(line.productId, entry);
  }
  return units;
}

/** `Wheelchair: 3, Scooter: 1`, read under a row lock; null when nothing goes back. */
async function stockLevels(tx: Transaction, units: Units): Promise<string | null> {
  if (units.size === 0) return null;
  const rows = await tx
    .select({ id: products.id, stock: products.stock })
    .from(products)
    .where(inArray(products.id, [...units.keys()]))
    .orderBy(asc(products.id))
    .for('update');
  return rows.map((row) => `${units.get(row.id)?.title}: ${row.stock}`).join(', ');
}

/** One stock write per product: the stock-history trigger consumes the context each time. */
async function restock(
  tx: Transaction,
  units: Units,
  who: { orderId: string; actorAdminUserId: string },
): Promise<void> {
  for (const [productId, { quantity }] of units) {
    await setStockContext(tx, { reason: 'rental_returned', ...who });
    await tx
      .update(products)
      .set({ stock: sql`${products.stock} + ${quantity}` })
      .where(eq(products.id, productId));
  }
}

export async function end(
  tx: Transaction,
  input: Input<'order.end'>,
  actor: SessionUser,
): Promise<Outcome> {
  const order = await lockOrder(tx, input.orderId);
  await assertRunning(tx, order);

  const units: Units = input.restock ? await rentedUnits(tx, order.id) : new Map();
  const stockBefore = await stockLevels(tx, units);

  await applyTransitionInTx(tx, {
    orderId: order.id,
    field: 'status',
    fromValue: order.status,
    toValue: 'fulfilled',
    note: input.reason,
    actorAdminUserId: actor.id,
  });
  await restock(tx, units, { orderId: order.id, actorAdminUserId: actor.id });

  const after = await lockOrder(tx, order.id);
  const stockAfter = await stockLevels(tx, units);
  return {
    targetLabel: order.number,
    customerAccountId: order.customerAccountId,
    orderId: order.id,
    before: { status: order.status, ...(stockBefore ? { stock: stockBefore } : {}) },
    after: { status: after.status, ...(stockAfter ? { stock: stockAfter } : {}) },
  };
}

type Lines = Awaited<ReturnType<typeof findRentalLines>>;

const rentalOf = (line: Lines[number]) =>
  (line.configuration?.rental ?? {}) as Record<string, unknown>;

/** The one value the lines share, or each distinct one, comma separated. */
function lineDates(lines: Lines, key: 'startDate' | 'endDate'): string | null {
  const days = lines.map((line) => rentalOf(line)[key]).filter((day) => typeof day === 'string');
  return [...new Set(days)].join(', ') || null;
}

const period = (lines: Lines) => ({
  startDate: lineDates(lines, 'startDate'),
  endDate: lineDates(lines, 'endDate'),
});

const periodText = (dates: ReturnType<typeof period>) =>
  `${dates.startDate ?? '?'} → ${dates.endDate ?? '?'}`;

export async function changeDates(
  tx: Transaction,
  input: Input<'order.change_dates'>,
  actor: SessionUser,
): Promise<Outcome> {
  const { startDate, endDate } = input;
  if (!isRealDay(startDate)) throw badField('startDate', 'Not a real date.');
  if (!isRealDay(endDate)) throw badField('endDate', 'Not a real date.');
  if (endDate <= startDate) throw badField('endDate', 'The end must be after the start.');

  const order = await lockOrder(tx, input.orderId);
  await assertRunning(tx, order);
  const lines = await findRentalLines(tx, order.id);
  if (lines.length === 0) throw conflict('Nothing in this order is rented.');
  if (lines.some((line) => rentalOf(line).unit === 'hour')) {
    throw conflict('An hourly rental has no dates to change.');
  }

  const duration = rentalDays(startDate, endDate);
  for (const line of lines) {
    const rental = { ...rentalOf(line), startDate, endDate, duration };
    await tx
      .update(orderItems)
      .set({ configuration: { ...line.configuration, rental } })
      .where(eq(orderItems.id, line.id));
  }

  const before = period(lines);
  const after = period(await findRentalLines(tx, order.id));
  await writeOrderEvent(tx, actor, {
    orderId: order.id,
    field: 'rentalDates',
    fromValue: periodText(before),
    toValue: periodText(after),
    note: input.reason,
  });
  return {
    targetLabel: order.number,
    customerAccountId: order.customerAccountId,
    orderId: order.id,
    before,
    after,
  };
}
