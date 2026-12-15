/**
 * Step 2's controls: the two delivery cards and the panel each opens below them,
 * the branch picker, the province's "other" field, and the return leg.
 *
 * The cards are `role="radio"` rather than real radios because each is a whole
 * card with an icon and a price inside it, which an `<input>` cannot be. That is also why the
 * chosen method lives in `state.delivery` and not in the DOM's own checked state
 * — and why the gate for it reads that variable rather than looking for a
 * control.
 */
import type { CheckoutContext } from './context.ts';

export interface DeliveryOptions {
  /** Anything downstream of a step-2 answer: the totals, the gate messages. */
  onChange: () => void;
}

export function wireDelivery(context: CheckoutContext, options: DeliveryOptions): void {
  const { root, state, returnSame, returnSameLabel, returnAddressField } = context;

  // --- the two methods -------------------------------------------------------

  function selectDelivery(id: string): void {
    state.delivery = id;

    for (const card of context.deliveryCards) {
      const on = card.dataset.deliveryCard === id;
      card.toggleAttribute('data-selected', on);
      card.querySelector('[data-delivery-select]')?.setAttribute('aria-checked', String(on));
    }
    for (const panel of root.querySelectorAll<HTMLElement>('[data-delivery-panel]')) {
      panel.hidden = panel.dataset.deliveryPanel !== id;
    }

    /* The return question is the same for both methods; only the noun changes.
       An address gets collected from, a sede gets brought back to. */
    if (returnSameLabel) {
      const wording =
        id === 'storePickup'
          ? returnSameLabel.dataset.labelPickup
          : returnSameLabel.dataset.labelHome;
      if (wording) returnSameLabel.textContent = wording;
    }

    options.onChange();
  }

  for (const card of context.deliveryCards) {
    card
      .querySelector('[data-delivery-select]')
      ?.addEventListener('click', () => selectDelivery(card.dataset.deliveryCard ?? ''));
  }

  // --- the province ----------------------------------------------------------

  /** "Altra provincia" reveals the typed one; leaving it clears what was typed. */
  const province = context.field('deliveryProvince');
  const provinceOther = root.querySelector<HTMLElement>('[data-province-other]');
  province?.addEventListener('change', () => {
    if (!provinceOther) return;
    const other = province.value === 'other';
    provinceOther.hidden = !other;
    if (!other) {
      const typed = context.field('deliveryProvinceOther');
      if (typed) typed.value = '';
    }
  });

  // --- which branch ----------------------------------------------------------

  const pickupCards = [...root.querySelectorAll<HTMLButtonElement>('[data-pickup-card]')];

  function selectPickup(city: string): void {
    state.pickup = city;
    for (const card of pickupCards) {
      card.setAttribute('aria-checked', String(card.dataset.pickupCard === city));
    }
    options.onChange();
  }

  for (const card of pickupCards) {
    card.addEventListener('click', () => selectPickup(card.dataset.pickupCard ?? ''));
  }

  /* The first branch is server-rendered `aria-checked`, so the state has to agree
     with the markup from the start or the gate would ask for a choice the page is
     already showing as made. */
  const preselected = pickupCards.find((card) => card.getAttribute('aria-checked') === 'true');
  if (preselected) state.pickup = preselected.dataset.pickupCard ?? '';

  // --- the return leg --------------------------------------------------------

  /**
   * Unticking is the deliberate act, so it is what reveals the field. Ticking it
   * again CLEARS what was typed rather than remembering it: a stale address
   * hidden behind a ticked box is a fact nobody can see and the server would have
   * refused anyway.
   */
  function paintReturn(): void {
    if (!returnSame) return;
    const elsewhere = !returnSame.checked;
    if (returnAddressField) returnAddressField.hidden = !elsewhere;
    if (!elsewhere) {
      const input = context.field('returnAddress');
      if (input) input.value = '';
    }
    options.onChange();
  }

  returnSame?.addEventListener('change', paintReturn);
}
