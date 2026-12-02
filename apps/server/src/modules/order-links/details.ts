/**
 * The customer completing their own details from the link. Docs: docs/code/manual-orders.md.
 *
 * ```
 * private, codice fiscale typed          → saved, missingFields []
 * company without partita IVA            → 422 partitaIva (same rule as the checkout)
 * contract signed, nothing missing       → 409, the contract states these details and is frozen
 * contract signed, phone + type missing  → only those two are saved; what was filled stays
 * ```
 * Only the fields the checkout's customer block has; the delivery stays what the agent set.
 */

import type { Database } from '@mia/db';
import { eq } from '@mia/db';
import { orders } from '@mia/db/schema';
import type { OrderLinkDetailsInput } from '@mia/validators';

import { forbidden, httpError, notFound } from '../../shared/http/errors.ts';
import { assertStartable, missingCustomerFields } from '../orders/manual/readiness.ts';
import type { OrderRow } from '../orders/types.ts';
import * as contractsRepo from '../contracts/repo.ts';
import * as ordersRepo from '../orders/repo.ts';
import { readSummary } from './read.ts';
import { redeem } from './redeem.ts';
import type { OrderLinkSummaryDto } from './summary.ts';

/** The values to store: a fiscal field the customer type does not use is cleared, not kept stale. */
export function detailsPatch(input: OrderLinkDetailsInput) {
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone,
    customerType: input.customerType,
    codiceFiscale: input.customerType === 'tourist' ? null : (input.codiceFiscale ?? null),
    partitaIva: input.customerType === 'company' ? (input.partitaIva ?? null) : null,
  };
}

type Details = ReturnType<typeof detailsPatch>;

/**
 * Signed before the details were complete: the contract cannot change, but the order still
 * needs what is blank before it can be paid. A field that has a value keeps it.
 */
export function fillBlanks(order: Pick<OrderRow, keyof Details>, input: Details): Details {
  const customerType = order.customerType ?? input.customerType;
  return {
    firstName: order.firstName?.trim() ? order.firstName : input.firstName,
    lastName: order.lastName?.trim() ? order.lastName : input.lastName,
    phone: order.phone?.trim() ? order.phone : input.phone,
    customerType,
    codiceFiscale: order.codiceFiscale?.trim() ? order.codiceFiscale : input.codiceFiscale,
    partitaIva: order.partitaIva?.trim() ? order.partitaIva : input.partitaIva,
  } as Details;
}

export async function saveDetails(
  db: Database,
  rawToken: string,
  input: OrderLinkDetailsInput,
): Promise<OrderLinkSummaryDto> {
  const link = await redeem(db, rawToken);
  if (!link.token.includeDetails) throw forbidden('This link does not include the details form.');

  await db.transaction(async (tx) => {
    await contractsRepo.lockOrder(tx, link.order.id);
    const contract = await contractsRepo.findLatestActiveByOrderId(tx, link.order.id);
    if (contract?.status !== 'signed') {
      await ordersRepo.update(tx, link.order.id, detailsPatch(input));
      return;
    }

    /* Read under the lock: the blanks are the ones committed now. */
    const order = await tx.query.orders.findFirst({ where: eq(orders.id, link.order.id) });
    if (!order) throw notFound('Order');
    if (missingCustomerFields(order).length === 0) {
      throw httpError(
        409,
        'The contract is signed, so the details can no longer change.',
        'conflict',
      );
    }
    const filled = fillBlanks(order, detailsPatch(input));
    assertStartable(filled);
    await ordersRepo.update(tx, link.order.id, filled);
  });

  return readSummary(db, rawToken);
}
