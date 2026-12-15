/**
 * What the page says back: the order overview's delivery row, total and
 * pay-now (or pay-on-delivery) line, the confirm step's review, and the per-item accordion.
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
   * The total and what is paid now are ALWAYS the goods alone; only the row differs:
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

  /** Whichever fiscal identifier the chosen identity carries, if any. */
  function fiscalValue(): string {
    if (state.type === 'private') return value('codiceFiscale');
    if (state.type === 'company') return value('partitaIva');
    return '';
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
    const typeLabel = context.customerTypeLabel(state.type);
    const fiscal = fiscalValue();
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
    fill('type', fiscal ? `${typeLabel} · ${fiscal}` : typeLabel);
    fill('delivery', context.deliveryName(state.delivery));
    fill(
      'deliveryDetail',
      returnDetail ? `${detail} · ${label('returnStage')}: ${returnDetail}` : detail,
    );
  }

  // --- line-item accordion ---------------------------------------------------

  for (const toggle of overview.querySelectorAll<HTMLButtonElement>('[data-item-toggle]')) {
    toggle.addEventListener('click', () => {
      const panel = overview.querySelector<HTMLElement>(
        `[data-item-panel="${toggle.dataset.itemToggle}"]`,
      );
      if (!panel) return;
      const open = panel.hidden;
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

  return { paintTotal, paintReview };
}
