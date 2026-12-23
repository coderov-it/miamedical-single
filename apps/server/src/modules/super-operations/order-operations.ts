/** Payment deadline, undoing a status, marking paid and moving an order to another account. */

import type { Transaction } from '@mia/db';
import { and, desc, eq, isNull, ne, sql } from '@mia/db';
import {
  customerAccounts,
  orders,
  orderStatusEvents,
  rentalExtensions,
  rentalTerminations,
  returnInspections,
} from '@mia/db/schema';

import { isRealDay } from '../../shared/day-range.ts';
import { conflict } from '../../shared/http/errors.ts';
import type { SessionUser } from '../../shared/http/context.ts';
import type { OrderStatus } from '../orders/status.ts';
import { applyTransitionInTx } from '../orders/transition-repo.ts';
import * as attempts from '../payments/attempt-repo.ts';
import * as terminations from '../rental-terminations/repo.ts';
import { UNDO_TARGETS, UNPAID_PAYMENT_STATUSES } from './rules.ts';
import {
  badField,
  lockCustomer,
  lockOrder,
  writeOrderEvent,
  type Input,
  type LockedOrder,
  type Outcome,
} from './shared.ts';

function outcome(order: LockedOrder, before: Outcome['before'], after: Outcome['after']): Outcome {
  return {
    targetLabel: order.number,
    customerAccountId: order.customerAccountId,
    orderId: order.id,
    before,
    after,
  };
}

/** The deadline as the operator reads it: `2026-12-24 23:59`, Rome time. */
async function payBefore(tx: Transaction, orderId: string): Promise<string | null> {
  const [row] = await tx
    .select({
      at: sql<
        string | null
      >`to_char(${orders.paymentDueAt} AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD HH24:MI')`,
    })
    .from(orders)
    .where(eq(orders.id, orderId));
  return row?.at ?? null;
}

export async function extendPayment(
  tx: Transaction,
  input: Input<'order.extend_payment'>,
  actor: SessionUser,
): Promise<Outcome> {
  if (!isRealDay(input.payBefore)) throw badField('payBefore', 'Not a real date.');
  const order = await lockOrder(tx, input.orderId);
  const waiting = order.status === 'pending' && order.paymentStatus === 'unpaid';
  if (order.source !== 'online' || !waiting || !order.paymentDueAt) {
    throw conflict('This order has no online payment deadline to move.');
  }

  /* The last millisecond of the chosen day in Italy; Postgres handles summer time. */
  const deadline = sql`(((${input.payBefore}::date + 1)::timestamp AT TIME ZONE 'Europe/Rome') - interval '1 millisecond')`;
  const [check] = await tx
    .select({
      future: sql<boolean>`${deadline} > now()`,
      later: sql<boolean>`${deadline} > ${orders.paymentDueAt}`,
    })
    .from(orders)
    .where(eq(orders.id, order.id));
  if (!check?.future) throw badField('payBefore', 'The new deadline must be in the future.');
  if (!check.later) throw badField('payBefore', 'Pick a day after the current deadline.');

  const before = await payBefore(tx, order.id);
  await tx.update(orders).set({ paymentDueAt: deadline }).where(eq(orders.id, order.id));
  const after = await payBefore(tx, order.id);
  await writeOrderEvent(tx, actor, {
    orderId: order.id,
    field: 'paymentDeadline',
    fromValue: before ?? '',
    toValue: after ?? '',
    note: input.reason,
  });
  return outcome(order, { payBefore: before }, { payBefore: after });
}

/** The status the latest move came from, when that move is one that may be undone. */
async function undoTarget(tx: Transaction, order: LockedOrder): Promise<OrderStatus> {
  const [last] = await tx
    .select({ from: orderStatusEvents.fromValue, to: orderStatusEvents.toValue })
    .from(orderStatusEvents)
    .where(and(eq(orderStatusEvents.orderId, order.id), eq(orderStatusEvents.field, 'status')))
    .orderBy(desc(orderStatusEvents.createdAt), desc(orderStatusEvents.id))
    .limit(1);
  const allowed = UNDO_TARGETS[order.status] ?? [];
  const target = allowed.find((status) => status === last?.from);
  if (!target || last?.to !== order.status) {
    throw conflict(`The last move to ${order.status} cannot be undone.`);
  }
  return target;
}

async function assertNoExtension(tx: Transaction, orderId: string): Promise<void> {
  const [extension] = await tx
    .select({ id: rentalExtensions.id })
    .from(rentalExtensions)
    .where(and(eq(rentalExtensions.orderId, orderId), ne(rentalExtensions.status, 'cancelled')))
    .limit(1);
  if (extension) throw conflict('This rental has been extended, so the delivery stays.');
}

/** An inspection or a signature is a fact; an unsigned document is re-issued on the next return. */
async function dropReturn(tx: Transaction, orderId: string): Promise<void> {
  const [inspected] = await tx
    .select({ id: returnInspections.id })
    .from(returnInspections)
    .where(eq(returnInspections.orderId, orderId))
    .limit(1);
  if (inspected) throw conflict('A returned unit was already inspected.');
  await tx
    .delete(rentalTerminations)
    .where(and(eq(rentalTerminations.orderId, orderId), isNull(rentalTerminations.signedAt)));
  if (await terminations.findByOrderId(tx, orderId)) {
    throw conflict('The end-of-rental document is already signed.');
  }
}

/**
 * Writes the column directly, not through `applyTransitionInTx`: putting a status
 * back moves no stock and tells the customer nothing.
 */
export async function undoStatus(
  tx: Transaction,
  input: Input<'order.undo_status'>,
  actor: SessionUser,
): Promise<Outcome> {
  const order = await lockOrder(tx, input.orderId);
  const target = await undoTarget(tx, order);
  if (order.status === 'delivered') await assertNoExtension(tx, order.id);
  if (order.status === 'received') await dropReturn(tx, order.id);

  await tx.update(orders).set({ status: target }).where(eq(orders.id, order.id));
  const after = await lockOrder(tx, order.id);
  await writeOrderEvent(tx, actor, {
    orderId: order.id,
    field: 'status',
    fromValue: order.status,
    toValue: after.status,
    note: input.reason,
  });
  return outcome(order, { status: order.status }, { status: after.status });
}

/** Deliberately skips the signed-contract check: the superuser vouches for the order. */
export async function markPaid(
  tx: Transaction,
  input: Input<'order.mark_paid'>,
  actor: SessionUser,
): Promise<Outcome> {
  const order = await lockOrder(tx, input.orderId);
  if (order.status !== 'pending') throw conflict(`This order is ${order.status}, not pending.`);
  if (!(UNPAID_PAYMENT_STATUSES as readonly string[]).includes(order.paymentStatus)) {
    throw conflict(`This payment is already ${order.paymentStatus}.`);
  }
  if (await attempts.hasPending(tx, order.id)) {
    throw conflict('A card payment is in progress. Wait for the gateway to answer.');
  }

  const move = { orderId: order.id, note: input.reason, actorAdminUserId: actor.id };
  await applyTransitionInTx(tx, {
    ...move,
    field: 'status',
    fromValue: order.status,
    toValue: 'paid',
  });
  await applyTransitionInTx(tx, {
    ...move,
    field: 'paymentStatus',
    fromValue: order.paymentStatus,
    toValue: 'paid',
  });

  const after = await lockOrder(tx, order.id);
  return outcome(
    order,
    { status: order.status, paymentStatus: order.paymentStatus },
    { status: after.status, paymentStatus: after.paymentStatus },
  );
}

async function accountEmail(tx: Transaction, id: string | null): Promise<string | null> {
  if (!id) return null;
  const [row] = await tx
    .select({ email: customerAccounts.email })
    .from(customerAccounts)
    .where(eq(customerAccounts.id, id));
  return row?.email ?? null;
}

export async function assignCustomer(
  tx: Transaction,
  input: Input<'order.assign_customer'>,
  actor: SessionUser,
): Promise<Outcome> {
  const order = await lockOrder(tx, input.orderId);
  const account = await lockCustomer(tx, input.customerId);
  if (!account.isActive) throw conflict('This account is banned.');
  if (order.customerAccountId === account.id) {
    throw conflict('This order already belongs to that account.');
  }

  const before = await accountEmail(tx, order.customerAccountId);
  await tx
    .update(orders)
    .set({ customerAccountId: account.id, customerLinkStatus: 'confirmed' })
    .where(eq(orders.id, order.id));
  const updated = await lockOrder(tx, order.id);
  await writeOrderEvent(tx, actor, {
    orderId: order.id,
    field: 'customerLink',
    fromValue: order.customerLinkStatus,
    toValue: updated.customerLinkStatus,
    note: input.reason,
  });
  return outcome(
    updated,
    { customer: before },
    { customer: await accountEmail(tx, updated.customerAccountId) },
  );
}
