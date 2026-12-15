/**
 * The payment choice on the last step: card now, or at delivery / collection.
 *
 * Owns `state.paymentMethod` and everything that has to read the same as it —
 * the selected card, the on-delivery detail line (it depends on how the order is
 * delivered), the button label and the terms notice lead. The summary's footnote
 * reads the state too (`summary.ts`). Flow: docs/code/storefront-checkout.md.
 *
 *   home delivery  + on_delivery → "pay the courier at the door, cash or card"
 *   store pickup   + on_delivery → "pay at the shop when you collect"
 */
import type { CheckoutContext, PaymentMethod } from './context.ts';

export interface PaymentMethodWiring {
  /** The words and selected look for the current choice. Safe to call any time. */
  paint: () => void;
}

export function wirePaymentMethod(
  context: CheckoutContext,
  options: { onChange: () => void },
): PaymentMethodWiring {
  const { root, state, label } = context;
  const cards = [...root.querySelectorAll<HTMLElement>('[data-payment-option]')];

  function paint(): void {
    const onDelivery = state.paymentMethod === 'on_delivery';
    for (const option of cards) {
      const on = option.dataset.paymentOption === state.paymentMethod;
      option.toggleAttribute('data-selected', on);
      option.querySelector('[data-payment-select]')?.setAttribute('aria-checked', String(on));
    }

    /* "What happens next": the list that matches the choice. */
    for (const list of root.querySelectorAll<HTMLElement>('[data-next-steps]')) {
      list.hidden = list.dataset.nextSteps !== state.paymentMethod;
    }

    const detail = root.querySelector('[data-on-delivery-detail]');
    if (detail) {
      const pickup = state.delivery === 'storePickup';
      detail.textContent = label(pickup ? 'onDeliveryDetailPickup' : 'onDeliveryDetailHome');
    }

    /* Only an idle button: a sending one says "Sending…", a placed one is hidden. */
    const cta = root.querySelector<HTMLElement>('[data-place-order]');
    if (cta && state.placement === 'idle')
      cta.textContent = label(onDelivery ? 'confirmOrder' : 'payAndConfirm');
    const lead = root.querySelector('[data-terms-lead]');
    if (lead) lead.textContent = label(onDelivery ? 'termsNoticeConfirm' : 'termsNoticePay');
  }

  function select(method: PaymentMethod): void {
    state.paymentMethod = method;
    paint();
    options.onChange();
  }

  for (const option of cards) {
    option.querySelector('[data-payment-select]')?.addEventListener('click', () => {
      select(option.dataset.paymentOption === 'on_delivery' ? 'on_delivery' : 'card');
    });
  }

  return { paint };
}
