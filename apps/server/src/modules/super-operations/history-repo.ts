/** The history table: one insert per operation, one paginated read. No update, no delete. */

import type { Database, Transaction } from '@mia/db';
import { count, desc } from '@mia/db';
import { superOperations } from '@mia/db/schema';
import type { Pagination } from '@mia/validators';

export async function insert(
  tx: Transaction,
  values: typeof superOperations.$inferInsert,
): Promise<string> {
  const [row] = await tx.insert(superOperations).values(values).returning({
    id: superOperations.id,
  });
  if (!row) throw new Error('super_operations insert returned no row');
  return row.id;
}

export async function findPage(db: Database, { page, perPage }: Pagination) {
  const [rows, totals] = await Promise.all([
    db
      .select({
        id: superOperations.id,
        operation: superOperations.operation,
        targetLabel: superOperations.targetLabel,
        orderId: superOperations.orderId,
        reason: superOperations.reason,
        before: superOperations.before,
        after: superOperations.after,
        actorEmail: superOperations.actorEmail,
        createdAt: superOperations.createdAt,
      })
      .from(superOperations)
      .orderBy(desc(superOperations.createdAt), desc(superOperations.id))
      .limit(perPage)
      .offset((page - 1) * perPage),
    db.select({ total: count() }).from(superOperations),
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}
