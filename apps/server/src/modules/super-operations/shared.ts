/** What every operation needs: its result shape, row locks and refusals. */

import type { Transaction } from '@mia/db';
import { eq } from '@mia/db';
import { customerAccounts, orders, orderStatusEvents } from '@mia/db/schema';
import type { SuperOperationInput, SuperOperationValues } from '@mia/validators';

import type { SessionUser } from '../../shared/http/context.ts';
import { conflict, httpError, notFound } from '../../shared/http/errors.ts';

/** What the history row records beyond the request itself. */
export interface Outcome {
  targetLabel: string;
  customerAccountId: string | null;
  orderId: string | null;
  before: SuperOperationValues;
  after: SuperOperationValues;
}

/** The request of one operation, narrowed by its code. */
export type Input<Code extends SuperOperationInput['operation']> = Extract<
  SuperOperationInput,
  { operation: Code }
>;

export function badField(field: string, message: string) {
  return httpError(422, message, 'validation_failed', { fields: { [field]: message } });
}

/** The account, locked until the transaction ends. A deleted one is refused. */
export async function lockCustomer(tx: Transaction, id: string) {
  const [account] = await tx
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, id))
    .for('update')
    .limit(1);
  if (!account) throw notFound('Customer account');
  if (account.deletedAt) throw conflict('This account was deleted.');
  return account;
}

/** The order, locked until the transaction ends. */
export async function lockOrder(tx: Transaction, id: string) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update').limit(1);
  if (!order) throw notFound('Order');
  return order;
}

export type LockedOrder = Awaited<ReturnType<typeof lockOrder>>;

/** A line on the order timeline, with the admin as actor and the reason as note. */
export async function writeOrderEvent(
  tx: Transaction,
  actor: SessionUser,
  event: { orderId: string; field: string; fromValue: string; toValue: string; note: string },
): Promise<void> {
  await tx.insert(orderStatusEvents).values({ ...event, actorAdminUserId: actor.id });
}
