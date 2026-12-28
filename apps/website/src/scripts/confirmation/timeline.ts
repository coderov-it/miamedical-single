/**
 * Which steps the confirmation's timeline shows. The ids name the `<li>`s of
 * `components/checkout/OrderConfirmation.astro`, where each one's words and
 * done/to-do state live.
 *
 *   card                        received, payment, contact, delivery | pickup
 *   on_delivery, home delivery  received, contact, deliveryPay
 *   on_delivery, collection     received, contact, pickupPay
 *   delivery method unknown     …ends in `either`
 */
import type { OrderSnapshot } from './snapshot.ts';

export type TimelineStep =
  | 'received'
  | 'payment'
  | 'contact'
  | 'delivery'
  | 'pickup'
  | 'deliveryPay'
  | 'pickupPay'
  | 'either';

function lastStep(
  method: OrderSnapshot['paymentMethod'],
  delivery: OrderSnapshot['deliveryMethod'] | null,
): TimelineStep {
  if (delivery === null) return 'either';
  if (delivery === 'homeDelivery') return method === 'card' ? 'delivery' : 'deliveryPay';
  return method === 'card' ? 'pickup' : 'pickupPay';
}

export function timelineSteps(
  method: OrderSnapshot['paymentMethod'],
  delivery: OrderSnapshot['deliveryMethod'] | null,
): TimelineStep[] {
  const last = lastStep(method, delivery);
  if (method === 'card') return ['received', 'payment', 'contact', last];
  return ['received', 'contact', last];
}
