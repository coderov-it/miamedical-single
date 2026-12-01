import { relations, sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { orders } from './orders.ts';

/** One emailed or copied signing link: the token's SHA-256 and when it stops working. */
export interface TerminationLink {
  hash: string;
  expiresAt: string;
}

/**
 * The end-of-rental document of an order, written when the order is `received` and
 * signed by the customer. Not a row of `contracts`: those gate payment and renewals,
 * and "the newest live contract" must never be the one that ended the rental.
 * Lifecycle: docs/code/rental-terminations.md.
 */
export const rentalTerminations = pgTable(
  'rental_terminations',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** `FIN-` and the order's number: an order ends once. */
    number: text().notNull(),
    orderId: uuid()
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),
    language: text().notNull(),
    /** The document as issued: customer, aids, return day. Never rewritten. */
    documentData: jsonb().$type<Record<string, unknown>>().notNull(),
    /** Every live link. A copied link must not kill the emailed one. */
    signingLinks: jsonb().$type<TerminationLink[]>().notNull().default([]),
    sentAt: timestamp({ withTimezone: true }),
    viewedAt: timestamp({ withTimezone: true }),
    signedAt: timestamp({ withTimezone: true }),
    signatureData: jsonb().$type<Record<string, unknown>>(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('rental_terminations_number_key').on(t.number),
    uniqueIndex('rental_terminations_order_key').on(t.orderId),
    index('rental_terminations_links_idx').using('gin', t.signingLinks),
    check(
      'rental_terminations_signed_check',
      sql`(${t.signedAt} IS NULL) = (${t.signatureData} IS NULL)`,
    ),
  ],
);

export const rentalTerminationsRelations = relations(rentalTerminations, ({ one }) => ({
  order: one(orders, { fields: [rentalTerminations.orderId], references: [orders.id] }),
}));
