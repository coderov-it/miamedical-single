/**
 * What an order's payment method decides at placement. Docs:
 * docs/code/orders-placement.md § Payment method, docs/code/online-payments.md.
 *
 * ```
 * card, guest, gateway on          →  due in 60 min, gateway opened
 * card, signed in, gateway on      →  due in 24 h,   gateway opened
 * card, gateway off (development)  →  no deadline,   no gateway
 * on_delivery, anyone              →  no deadline,   no gateway — staff record the payment
 * ```
 */

import type { OrderPaymentMethod } from '@mia/validators';

/**
 * How long an unpaid card order holds its stock: an hour for a guest, who can only
 * pay from the page they are on, a day for a signed-in customer, who can come
 * back to "Pay now" in their account.
 */
const GUEST_PAYMENT_WINDOW_MS = 60 * 60_000;
const ACCOUNT_PAYMENT_WINDOW_MS = 24 * 60 * 60_000;

/**
 * The instant an unpaid order gives up its stock, or null for no deadline. An
 * `on_delivery` order never has one, so the expiry sweep (payments/sweep.ts) —
 * which only reads `payment_due_at < now` — can never cancel it.
 */
export function paymentDeadline(
  method: OrderPaymentMethod,
  input: { signedIn: boolean; gatewayEnabled: boolean; now?: number },
): Date | null {
  if (method === 'on_delivery' || !input.gatewayEnabled) return null;
  const windowMs = input.signedIn ? ACCOUNT_PAYMENT_WINDOW_MS : GUEST_PAYMENT_WINDOW_MS;
  return new Date((input.now ?? Date.now()) + windowMs);
}

/** Only a card order opens the payment gateway. */
export function startsGatewayPayment(method: OrderPaymentMethod): boolean {
  return method === 'card';
}
