/**
 * The rules the dropdowns (options.ts) and the operations themselves both read,
 * so a list never offers a row the operation would refuse.
 */

import { sql } from '@mia/db';
import { orders, orderStatusEvents } from '@mia/db/schema';

import type { OrderStatus } from '../orders/status.ts';

/** `current status → the statuses it may be put back to`. Nothing else is undone. */
export const UNDO_TARGETS: Partial<Record<OrderStatus, readonly OrderStatus[]>> = {
  out_for_delivery: ['paid', 'delivery_missed'],
  delivery_missed: ['out_for_delivery'],
  delivered: ['out_for_delivery'],
  out_for_pickup: ['delivered', 'pickup_missed'],
  pickup_missed: ['out_for_pickup'],
  received: ['delivered', 'out_for_pickup', 'pickup_missed'],
};

/** Payment statuses an order can still be marked paid from. */
export const UNPAID_PAYMENT_STATUSES = ['unpaid', 'authorized', 'failed'] as const;

/**
 * A column of the order's latest `status` event, as a correlated subquery. Use it
 * only where Drizzle qualifies `orders.id`: a WHERE, or the select list of a
 * query with a join. In a one-table select list it renders bare `"id"`, which
 * binds to the event's own id.
 */
function latestStatusEvent(column: 'fromValue' | 'toValue') {
  return sql<string | null>`(SELECT ${orderStatusEvents[column]} FROM ${orderStatusEvents}
    WHERE ${orderStatusEvents.orderId} = ${orders.id} AND ${orderStatusEvents.field} = 'status'
    ORDER BY ${orderStatusEvents.createdAt} DESC, ${orderStatusEvents.id} DESC LIMIT 1)`;
}

export const latestStatusFrom = () => latestStatusEvent('fromValue');
export const latestStatusTo = () => latestStatusEvent('toValue');
