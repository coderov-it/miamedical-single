import type { Database } from '@mia/db';
import { and, desc, eq, ne } from '@mia/db';
import { contracts, orders } from '@mia/db/schema';

import type { ContractRow } from './repo.ts';

/**
 * A customer's OWN signed contracts, scoped through the order's account in the
 * WHERE clause, the same rule `customer-account/repo.ts` reads orders by. Unsigned
 * and voided contracts are not theirs to keep, and an order they rejected is gone.
 */
const ownSigned = (customerAccountId: string) =>
  and(
    eq(orders.customerAccountId, customerAccountId),
    ne(orders.customerLinkStatus, 'rejected'),
    eq(contracts.status, 'signed'),
  );

export interface OwnContractRow {
  number: string;
  orderNumber: string;
  signedAt: Date | null;
}

/** Newest first. The snapshot and the signature stay in the database. */
export function listOwnSigned(db: Database, customerAccountId: string): Promise<OwnContractRow[]> {
  return db
    .select({
      number: contracts.number,
      orderNumber: orders.number,
      signedAt: contracts.signedAt,
    })
    .from(contracts)
    .innerJoin(orders, eq(contracts.orderId, orders.id))
    .where(ownSigned(customerAccountId))
    .orderBy(desc(contracts.signedAt), desc(contracts.id));
}

export async function findOwnSigned(
  db: Database,
  customerAccountId: string,
  number: string,
): Promise<ContractRow | undefined> {
  const [row] = await db
    .select({ contract: contracts })
    .from(contracts)
    .innerJoin(orders, eq(contracts.orderId, orders.id))
    .where(and(eq(contracts.number, number), ownSigned(customerAccountId)))
    .limit(1);
  return row?.contract;
}
