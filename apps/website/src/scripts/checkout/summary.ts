/**
 * What the page says back: the order overview's delivery row, "to pay today" and
 * footnote, the last step's review cards, and the overview's open/close below `wide`.
 *
 * All display, no decisions. Money here is the SERVER'S figure — the items total
 * arrives in `data-items-total` and a priced home delivery's fee in
 * `data-home-delivery-fee`, both resolved by `@mia/pricing` over the same inputs
 * the order will be written from. Nothing is summed here: delivery is paid at the door.
 */
import { requestCopyKey } from '~/lib/product-mode-copy';

import type { CheckoutContext } from './context.ts';

export interface Summary {
  paintTotal: () => void;
  paintReview: () => void;
}

export function createSummary(context: CheckoutContext): Summary {
  const { root, overview, state, value, label, money } = context;

  /**
   * The overview's delivery row, running total and what is paid now.
   *
   * The total and what is paid now are ALWAYS the goods alone — except that an order
   * paid on delivery owes nothing today. Only the transport row differs:
   *   - home delivery, PRICED   → "from" its fee, paid to the carrier on the doorstep.
   *   - home delivery, UNPRICED → paid to the carrier, amount confirmed by phone.
   *   - collection / nothing chosen → free.
   */
  function paintTotal(): void {
    const home = state.delivery === 'homeDelivery';
    const fee = home ? context.homeDeliveryFee : null;
    const payNow = context.itemsTotal;

    const row = overview.querySelector<HTMLElement>('[data-overview-delivery]');
    if (row) {
      row.hidden = !state.delivery;
      const rowLabel = row.querySelector('[data-overview-delivery-label]');
      const amount = row.querySelector('[data-overview-delivery-fee]');
      if (rowLabel)
        rowLabel.textContent = context.deliveryShort(state.delivery) || label('delivery');
      if (amount) amount.textContent = deliveryAmountText(home, fee);
    }

    const total = overview.querySelector('[data-overview-total]');
    if (total) total.textContent = money.format(payNow);

    const today = overview.querySelector('[data-overview-pay-now]');
    if (today) {
      const nothing = state.paymentMethod === 'on_delivery';
      today.textContent = money.format(nothing ? 0 : payNow);
    }

    const footnote = overview.querySelector('[data-overview-footnote]');
    if (footnote) {
      footnote.textContent = label(footnoteKey(home)).replace('{amount}', money.format(payNow));
    }
  }

  /** The footnote for the payment choice: card now, or at the door / in the shop. */
  function footnoteKey(home: boolean): string {
    if (state.paymentMethod === 'on_delivery') {
      if (home) return 'onDeliveryFootnoteCarrier';
      return 'onDeliveryFootnote';
    }
    if (home) return 'payNowFootnoteCarrier';
    return 'payNowFootnote';
  }

  /** The delivery row's right-hand text for the three cases above. */
  function deliveryAmountText(home: boolean, fee: number | null): string {
    if (!home) return label('free');
    if (fee === null) return label('deliveryPaidToCarrier');
    return label('deliveryFrom').replace('{amount}', money.format(fee));
  }

  /** The delivery in one line — a home address flattened, or the branch. */
  function deliveryDetail(): string {
    if (state.delivery === 'homeDelivery') {
      /* Newlines become separators: the review line is one line. */
      return value('address')
        .split('\n')
        .map((part) => part.trim())
        .filter(Boolean)
        .join(' · ');
    }
    if (state.delivery === 'storePickup') {
      /* The return block exists only when a line is rented; without one nothing
         comes back, so the branch line says collection alone (CART-014). */
      const key = requestCopyKey('collectedAtBranch', context.returnSame !== null);
      return label(key).replace('{city}', state.pickup);
    }
    return '';
  }

  function paintReview(): void {
    const detail = deliveryDetail();

    /* Only when it differs. "Collected from the delivery address" is what the
       review already says by not saying anything. */
    const returnDetail =
      context.returnSame && !context.returnSame.checked ? value('returnAddress') : '';

    const fill = (key: string, text: string) => {
      const node = root.querySelector(`[data-review="${key}"]`);
      if (node) node.textContent = text || '—';
    };

    fill('name', `${value('firstName')} ${value('lastName')}`.trim());
    fill('email', value('email'));
    fill('phone', value('phone'));
    fill('delivery', context.deliveryName(state.delivery));
    /* The summary row's icon follows the method: a truck, or the shop. */
    for (const icon of root.querySelectorAll<HTMLElement>('[data-review-icon]')) {
      icon.toggleAttribute(
        'hidden',
        icon.dataset.reviewIcon !== (state.delivery || 'homeDelivery'),
      );
    }
    fill(
      'deliveryDetail',
      returnDetail ? `${detail} · ${label('returnStage')}: ${returnDetail}` : detail,
    );
  }

  // --- the bar below `wide` ---------------------------------------------------

  /* The inline script in checkout.astro collapses the overview and reveals this
     button before first paint; here it only has to flip the one attribute. */
  const toggle = overview.querySelector<HTMLButtonElement>('[data-overview-toggle]');
  toggle?.addEventListener('click', () => {
    const open = overview.hasAttribute('data-collapsed');
    overview.toggleAttribute('data-collapsed', !open);
    toggle.setAttribute('aria-expanded', String(open));
  });

  return { paintTotal, paintReview };
}
