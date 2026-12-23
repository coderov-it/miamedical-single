/**
 * One operation, one transaction: the handler locks its row, re-checks the
 * rules and writes; the history row commits with it or nothing does.
 */

import type { Database, Transaction } from '@mia/db';
import type { SuperOperationInput } from '@mia/validators';

import type { SessionUser } from '../../shared/http/context.ts';
import * as customers from './customer-operations.ts';
import * as history from './history-repo.ts';
import * as orderOps from './order-operations.ts';
import * as rentals from './order-rental-operations.ts';
import type { Outcome } from './shared.ts';

function apply(tx: Transaction, input: SuperOperationInput, actor: SessionUser): Promise<Outcome> {
  switch (input.operation) {
    case 'customer.create':
      return customers.create(tx, input);
    case 'customer.ban':
    case 'customer.unban':
      return customers.setActive(tx, input);
    case 'customer.change_email':
      return customers.changeEmail(tx, input);
    case 'customer.remove_password':
      return customers.removePassword(tx, input);
    case 'order.end':
      return rentals.end(tx, input, actor);
    case 'order.change_dates':
      return rentals.changeDates(tx, input, actor);
    case 'order.extend_payment':
      return orderOps.extendPayment(tx, input, actor);
    case 'order.undo_status':
      return orderOps.undoStatus(tx, input, actor);
    case 'order.mark_paid':
      return orderOps.markPaid(tx, input, actor);
    case 'order.assign_customer':
      return orderOps.assignCustomer(tx, input, actor);
  }
}

/** Returns the id of the history row. */
export function run(db: Database, input: SuperOperationInput, actor: SessionUser): Promise<string> {
  return db.transaction(async (tx) => {
    const result = await apply(tx, input, actor);
    return history.insert(tx, {
      ...result,
      operation: input.operation,
      reason: input.reason,
      actorAdminUserId: actor.id,
      actorEmail: actor.email,
    });
  });
}
