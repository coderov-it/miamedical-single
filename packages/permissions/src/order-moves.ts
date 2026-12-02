import { P } from './catalog.ts';

/**
 * What a hand-made order move needs beside `order:update`. Shared so the admin offers
 * exactly the buttons the server accepts.
 *
 *   → delivered   order:update
 *   → paid        order:update + payment:update
 *   → refunded    order:update + order:refund
 *   → fulfilled   order:update + order:fulfil
 */
const EXTRA: Readonly<Record<string, number>> = {
  paid: P.PAYMENT_UPDATE,
  refunded: P.ORDER_REFUND,
  fulfilled: P.ORDER_FULFIL,
};

export function orderMovePermissions(to: string): number[] {
  const extra = EXTRA[to];
  return extra === undefined ? [P.ORDER_UPDATE] : [P.ORDER_UPDATE, extra];
}
