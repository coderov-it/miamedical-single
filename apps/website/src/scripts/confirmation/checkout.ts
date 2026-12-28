/**
 * The checkout's side of the confirmation view: remembers the order being
 * placed (snapshot.ts) and, on delivery payment, replaces the whole checkout
 * with the view. Every word and amount is read from what the server rendered.
 */
import { moneyFormatter } from '../../lib/money.ts';
import type { CheckoutContext } from '../checkout/context.ts';
import type { PlacedOrder } from '../checkout/submit-order.ts';
import { documentLocale } from '../locale.ts';
import { type OrderSnapshot, readSnapshot, saveSnapshot, type SnapshotLine } from './snapshot.ts';
import { showConfirmation } from './view.ts';

export interface CheckoutConfirmation {
  /** Call once, when the API accepts the order and before leaving the page. */
  remember: (order: PlacedOrder | null) => void;
  /** The "received" outcome of an on_delivery order, also after a reload. */
  show: (order: PlacedOrder | null) => void;
}

function textOf(node: ParentNode, selector: string): string {
  return node.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function readLines(overview: HTMLElement): SnapshotLine[] {
  return [...overview.querySelectorAll<HTMLElement>('[data-line]')].map((row) => ({
    name: textOf(row, '[data-line-name]'),
    detail: [textOf(row, '[data-line-lead]'), textOf(row, '[data-line-addons]')]
      .filter(Boolean)
      .join(' · '),
    quantity: Number(row.dataset.lineQuantity ?? '1'),
    total: textOf(row, '[data-line-total]'),
  }));
}

function capture(context: CheckoutContext, order: PlacedOrder | null): OrderSnapshot | null {
  const { overview, state, value } = context;
  if (state.delivery !== 'homeDelivery' && state.delivery !== 'storePickup') return null;
  const home = state.delivery === 'homeDelivery';
  const amount = textOf(overview, '[data-overview-delivery-fee]');

  return {
    lines: readLines(overview),
    total: textOf(overview, '[data-overview-total]'),
    currency: overview.dataset.currency || 'EUR',
    transport: amount
      ? { label: textOf(overview, '[data-overview-delivery-label]'), amount }
      : null,
    deliveryMethod: state.delivery,
    address: home ? value('address').split('\n').join(' · ') : null,
    branch: home ? null : state.pickup,
    phone: value('phone') || null,
    accountInvite: order?.accountInvite ?? null,
    paymentMethod: state.paymentMethod,
  };
}

function owed(snapshot: OrderSnapshot | null, order: PlacedOrder | null): string | null {
  if (snapshot) return snapshot.total;
  if (!order) return null;
  const money = moneyFormatter(documentLocale(), order.totals.currency);
  return money.format(Number(order.totals.total));
}

export function createCheckoutConfirmation(context: CheckoutContext): CheckoutConfirmation {
  const view = context.root.querySelector<HTMLElement>('[data-order-done]');
  const checkout = context.root.querySelector<HTMLElement>('[data-checkout-grid]');
  /* For an order whose body could not be read: it has no number to store under. */
  let inMemory: OrderSnapshot | null = null;

  return {
    remember: (order) => {
      inMemory = capture(context, order);
      if (order && inMemory) saveSnapshot(order.number, inMemory);
    },
    show: (order) => {
      if (!view) return;
      const stored = order ? readSnapshot(order.number) : null;
      const snapshot = stored ?? inMemory;
      if (checkout) checkout.hidden = true;
      showConfirmation(view, {
        method: 'on_delivery',
        number: order?.number ?? null,
        snapshot,
        amount: owed(snapshot, order),
        accountInvite: order?.accountInvite ?? snapshot?.accountInvite ?? null,
      });
    },
  };
}
