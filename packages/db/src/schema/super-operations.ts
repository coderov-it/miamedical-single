import { desc } from 'drizzle-orm';
import { foreignKey, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import type { SuperOperationCode, SuperOperationValues } from '@mia/validators';

import { adminUsers } from './admin-users.ts';
import { customerAccounts } from './customers.ts';
import { orders } from './orders.ts';

/**
 * History of superuser operations: who did what, why, and the values before and
 * after. Append-only by convention: the app never updates or deletes a row.
 * Walk-through: docs/code/super-operations.md.
 */
export const superOperations = pgTable(
  'super_operations',
  {
    id: uuid().primaryKey().defaultRandom(),
    operation: text().$type<SuperOperationCode>().notNull(),
    /** Email or order number: readable after the row it names is deleted. */
    targetLabel: text().notNull(),
    customerAccountId: uuid(),
    orderId: uuid().references(() => orders.id, { onDelete: 'set null' }),
    reason: text().notNull(),
    before: jsonb().$type<SuperOperationValues>().notNull(),
    after: jsonb().$type<SuperOperationValues>().notNull(),
    actorAdminUserId: uuid(),
    actorEmail: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('super_operations_created_idx').on(desc(t.createdAt)),
    /* Named explicitly, to stay under the 63-byte identifier limit. */
    foreignKey({
      columns: [t.customerAccountId],
      foreignColumns: [customerAccounts.id],
      name: 'super_operations_customer_fk',
    }).onDelete('set null'),
    foreignKey({
      columns: [t.actorAdminUserId],
      foreignColumns: [adminUsers.id],
      name: 'super_operations_actor_fk',
    }).onDelete('set null'),
  ],
);
