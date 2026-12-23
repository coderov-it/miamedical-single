/** The searchable account dropdown: only accounts the chosen operation can work on. */

import type { Database, SQL } from '@mia/db';
import { and, desc, eq, ilike, isNotNull, isNull, or, sql } from '@mia/db';
import { customerAccounts } from '@mia/db/schema';
import type { SuperOperationCode } from '@mia/validators';

import { likeTerm } from '../../shared/like.ts';

export const MAX_OPTIONS = 20;

/** An operation absent here takes no account, so it lists none. */
const ELIGIBLE: Partial<Record<SuperOperationCode, SQL | undefined>> = {
  'customer.ban': eq(customerAccounts.isActive, true),
  'customer.unban': eq(customerAccounts.isActive, false),
  'customer.change_email': sql`true`,
  'customer.remove_password': isNotNull(customerAccounts.passwordHash),
  'order.assign_customer': eq(customerAccounts.isActive, true),
};

export async function findCustomers(db: Database, q: string, operation: SuperOperationCode) {
  const eligible = ELIGIBLE[operation];
  if (!eligible) return [];
  const term = likeTerm(q);
  const matches = or(
    ilike(customerAccounts.email, term),
    ilike(customerAccounts.phone, term),
    sql`(${customerAccounts.firstName} || ' ' || ${customerAccounts.lastName}) ILIKE ${term}`,
  );
  const rows = await db
    .select()
    .from(customerAccounts)
    .where(and(isNull(customerAccounts.deletedAt), eligible, q ? matches : undefined))
    .orderBy(desc(customerAccounts.createdAt))
    .limit(MAX_OPTIONS);

  return rows.map((row) => ({
    id: row.id,
    label: row.email,
    hint: [`${row.firstName} ${row.lastName}`.trim(), row.phone].filter(Boolean).join(', '),
  }));
}
