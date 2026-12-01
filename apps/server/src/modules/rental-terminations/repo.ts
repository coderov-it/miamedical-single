import type { Database, DatabaseWriter, Transaction } from '@mia/db';
import { and, asc, eq, isNull, sql } from '@mia/db';
import { contracts, orderItems, orders, rentalTerminations } from '@mia/db/schema';
import type { TerminationLink } from '@mia/db/schema';

export type TerminationRow = typeof rentalTerminations.$inferSelect;

/** What the document is written from. Null when there is no such order. */
export async function findSource(tx: DatabaseWriter, orderId: string) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return null;
  const [items, signed] = await Promise.all([
    tx.select().from(orderItems).where(eq(orderItems.orderId, orderId)),
    tx
      .select({ number: contracts.number })
      .from(contracts)
      .where(and(eq(contracts.orderId, orderId), eq(contracts.status, 'signed')))
      .orderBy(asc(contracts.createdAt)),
  ]);
  return { order, items, contractNumbers: signed.map((row) => row.number) };
}

export async function findByOrderId(
  db: DatabaseWriter,
  orderId: string,
): Promise<TerminationRow | undefined> {
  const [row] = await db
    .select()
    .from(rentalTerminations)
    .where(eq(rentalTerminations.orderId, orderId))
    .limit(1);
  return row;
}

/** One per order: a second insert changes nothing, and the caller reads the first. */
export async function insertOnce(
  tx: DatabaseWriter,
  values: typeof rentalTerminations.$inferInsert,
): Promise<void> {
  await tx
    .insert(rentalTerminations)
    .values(values)
    .onConflictDoNothing({ target: rentalTerminations.orderId });
}

/** Appended in one statement, so two links minted at once both survive. */
export async function addLink(
  db: DatabaseWriter,
  id: string,
  link: TerminationLink,
): Promise<void> {
  await db
    .update(rentalTerminations)
    .set({
      signingLinks: sql`${rentalTerminations.signingLinks} || ${JSON.stringify([link])}::text::jsonb`,
    })
    .where(eq(rentalTerminations.id, id));
}

export async function findByLink(
  db: DatabaseWriter,
  hash: string,
): Promise<TerminationRow | undefined> {
  const [row] = await db
    .select()
    .from(rentalTerminations)
    .where(sql`${rentalTerminations.signingLinks} @> ${JSON.stringify([{ hash }])}::text::jsonb`)
    .limit(1);
  return row;
}

export async function markSent(db: Database, id: string): Promise<void> {
  await db
    .update(rentalTerminations)
    .set({ sentAt: new Date() })
    .where(eq(rentalTerminations.id, id));
}

export async function markViewed(db: Database, id: string): Promise<void> {
  await db
    .update(rentalTerminations)
    .set({ viewedAt: new Date() })
    .where(and(eq(rentalTerminations.id, id), isNull(rentalTerminations.viewedAt)));
}

/** Signs once. False: another request's signature got there first. */
export async function signOnce(
  tx: Transaction,
  id: string,
  signature: { signedAt: Date; signatureData: Record<string, unknown> },
): Promise<boolean> {
  const rows = await tx
    .update(rentalTerminations)
    .set(signature)
    .where(and(eq(rentalTerminations.id, id), isNull(rentalTerminations.signedAt)))
    .returning({ id: rentalTerminations.id });
  return rows.length > 0;
}
