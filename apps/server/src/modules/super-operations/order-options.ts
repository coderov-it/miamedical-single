/** The searchable order dropdown: only orders the chosen operation can work on. */

import type { Database, SQL } from '@mia/db';
import { and, asc, desc, eq, ilike, inArray, isNotNull, or, sql } from '@mia/db';
import {
  customerAccounts,
  orderItems,
  orders,
  paymentAttempts,
  rentalExtensions,
  rentalTerminations,
  returnInspections,
} from '@mia/db/schema';
import type { SuperOperationCode } from '@mia/validators';

import { likeTerm } from '../../shared/like.ts';
import { isRentalLine, RENTAL_RUNNING_STATUSES } from '../../shared/rental-calendar.ts';
import { OPEN_STATUSES } from '../rental-extensions/repo.ts';
import type { OrderStatus } from '../orders/status.ts';
import { MAX_OPTIONS } from './customer-options.ts';
import {
  latestStatusFrom,
  latestStatusTo,
  UNDO_TARGETS,
  UNPAID_PAYMENT_STATUSES,
} from './rules.ts';

const hasLine = (condition: SQL) =>
  sql`EXISTS (SELECT 1 FROM ${orderItems} WHERE ${orderItems.orderId} = ${orders.id} AND ${condition})`;

const noOpenExtension = () =>
  sql`NOT EXISTS (SELECT 1 FROM ${rentalExtensions} WHERE ${rentalExtensions.orderId} = ${orders.id}
    AND ${inArray(rentalExtensions.status, OPEN_STATUSES)})`;

/** Out with the customer, and no extension half-way through. */
const running = () => and(inArray(orders.status, [...RENTAL_RUNNING_STATUSES]), noOpenExtension());

/** What blocks undoing out of this status, beyond the move itself. */
function undoBlocker(status: OrderStatus): SQL | undefined {
  if (status === 'delivered') {
    return sql`NOT EXISTS (SELECT 1 FROM ${rentalExtensions}
      WHERE ${rentalExtensions.orderId} = ${orders.id} AND ${rentalExtensions.status} <> 'cancelled')`;
  }
  if (status === 'received') {
    return sql`NOT EXISTS (SELECT 1 FROM ${returnInspections}
        WHERE ${returnInspections.orderId} = ${orders.id})
      AND NOT EXISTS (SELECT 1 FROM ${rentalTerminations}
        WHERE ${rentalTerminations.orderId} = ${orders.id} AND ${rentalTerminations.signedAt} IS NOT NULL)`;
  }
  return undefined;
}

function undoable() {
  const pairs = Object.entries(UNDO_TARGETS) as Array<[OrderStatus, readonly OrderStatus[]]>;
  return or(
    ...pairs.map(([status, targets]) =>
      and(
        eq(orders.status, status),
        sql`${latestStatusTo()} = ${status}`,
        inArray(latestStatusFrom(), [...targets]),
        undoBlocker(status),
      ),
    ),
  );
}

/** Built per call. An operation absent here takes no order, so it lists none. */
const ELIGIBLE: Partial<Record<SuperOperationCode, () => SQL | undefined>> = {
  'order.end': running,
  'order.change_dates': () =>
    and(
      running(),
      hasLine(isRentalLine),
      sql`NOT ${hasLine(sql`${isRentalLine} AND ${orderItems.configuration}->'rental'->>'unit' = 'hour'`)}`,
    ),
  'order.extend_payment': () =>
    and(
      eq(orders.source, 'online'),
      eq(orders.status, 'pending'),
      eq(orders.paymentStatus, 'unpaid'),
      isNotNull(orders.paymentDueAt),
    ),
  'order.undo_status': undoable,
  'order.mark_paid': () =>
    and(
      eq(orders.status, 'pending'),
      inArray(orders.paymentStatus, [...UNPAID_PAYMENT_STATUSES]),
      sql`NOT EXISTS (SELECT 1 FROM ${paymentAttempts}
        WHERE ${paymentAttempts.orderId} = ${orders.id} AND ${paymentAttempts.status} = 'pending')`,
    ),
  'order.assign_customer': () => sql`true`,
};

function matching(q: string): SQL | undefined {
  if (!q) return undefined;
  const term = likeTerm(q);
  return or(
    ilike(orders.number, term),
    ilike(orders.email, term),
    sql`concat_ws(' ', ${orders.firstName}, ${orders.lastName}) ILIKE ${term}`,
    hasLine(ilike(orderItems.productTitle, term)),
  );
}

function findLines(db: Database, orderIds: string[]) {
  return db
    .select({
      orderId: orderItems.orderId,
      productTitle: orderItems.productTitle,
      configuration: orderItems.configuration,
    })
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds))
    .orderBy(asc(orderItems.id));
}

function rentalPeriod(lines: Awaited<ReturnType<typeof findLines>>) {
  const line = lines.find((item) => item.configuration?.pricingMode === 'rental');
  const rental = line?.configuration?.rental as Record<string, unknown> | undefined;
  const { startDate, endDate } = rental ?? {};
  if (typeof startDate !== 'string' || typeof endDate !== 'string') return null;
  return { startDate, endDate };
}

export async function findOrders(db: Database, q: string, operation: SuperOperationCode) {
  const eligible = ELIGIBLE[operation];
  if (!eligible) return [];
  const undo = operation === 'order.undo_status';
  const rows = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      firstName: orders.firstName,
      lastName: orders.lastName,
      paymentDueAt: orders.paymentDueAt,
      lastFrom: latestStatusFrom(),
      customerEmail: customerAccounts.email,
    })
    .from(orders)
    .leftJoin(customerAccounts, eq(orders.customerAccountId, customerAccounts.id))
    .where(and(eligible(), matching(q)))
    .orderBy(desc(orders.placedAt))
    .limit(MAX_OPTIONS);
  if (rows.length === 0) return [];
  const lines = await findLines(
    db,
    rows.map((row) => row.id),
  );

  return rows.map((row) => {
    const own = lines.filter((line) => line.orderId === row.id);
    const name = [row.firstName, row.lastName].filter(Boolean).join(' ');
    return {
      id: row.id,
      label: row.number,
      hint: [name, own[0]?.productTitle].filter(Boolean).join(', '),
      status: row.status,
      rental: rentalPeriod(own),
      paymentDueAt: row.paymentDueAt?.toISOString() ?? null,
      undoTo: undo ? row.lastFrom : null,
      /* The account the order is linked to, not the contact address on the order. */
      customerEmail: row.customerEmail,
    };
  });
}
