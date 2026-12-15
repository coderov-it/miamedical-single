/**
 * The step flow — three steps, or four when a rental adds the contract: which one
 * is open, the step row and the "Indietro" link that follow it, and the identity
 * chips that change what step 1 asks for.
 *
 * `data-state` on the `<section>` is the SINGLE switch — `todo`, `active`,
 * `done` — and the step row's items carry the same value. Only the open section is
 * shown: this module sets `hidden` on the others. What each state looks like is
 * declared by Tailwind data variants in CheckoutStep / CheckoutProgress, never
 * written as style strings here.
 */
import type { CheckoutContext, StepIndex } from './context.ts';

export interface Stepper {
  goTo: (step: StepIndex) => void;
  /** Repaints the steps and the step row from the current state, without moving. */
  paint: () => void;
  /** Repaints the chips and whichever fiscal block the chosen identity implies. */
  selectType: (id: string) => void;
}

export interface StepperOptions {
  /**
   * Runs before a forward move. Returning false cancels it — the gate has
   * already marked the fields and moved focus, so nothing else is needed here.
   */
  canLeave: (step: StepIndex) => boolean;
  /** Called whenever a step opens — the contract step loads its preview here. */
  onOpen: (step: StepIndex) => void;
  /** Called after the identity changes, since it changes what step 1 requires. */
  onTypeChange: () => void;
}

export function createStepper(context: CheckoutContext, options: StepperOptions): Stepper {
  const { root, state } = context;
  const sections = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  const progress = [...root.querySelectorAll<HTMLElement>('[data-progress-step]')];
  const frameTop = root.querySelector<HTMLElement>('[data-checkout-top]');

  function stateOf(index: StepIndex): 'todo' | 'active' | 'done' {
    if (state.step === index) return 'active';
    if (state.done[index] === true) return 'done';
    return 'todo';
  }

  function paintSteps(): void {
    for (const section of sections) {
      const index = Number(section.dataset.step) as StepIndex;
      section.dataset.state = stateOf(index);
      section.hidden = state.step !== index;
    }
    for (const item of progress) {
      const index = Number(item.dataset.progressStep) as StepIndex;
      const itemState = stateOf(index);
      const button = item.querySelector<HTMLElement>('[data-progress-go]');
      const plain = item.querySelector<HTMLElement>('[data-progress-plain]');
      item.dataset.state = itemState;
      /* Only a done step is a control; the others are plain text. */
      if (button) button.hidden = itemState !== 'done';
      if (plain) plain.hidden = itemState === 'done';
      if (itemState === 'active') plain?.setAttribute('aria-current', 'step');
      else plain?.removeAttribute('aria-current');
    }
  }

  function goTo(step: StepIndex): void {
    state.step = step;
    paintSteps();
    options.onOpen(step);
    frameTop?.scrollIntoView({ block: 'start' });
  }

  /**
   * A step change the customer asked for. The button they pressed is now inside
   * a hidden step, so focus would fall to <body>; the opened step's heading takes
   * it instead. Server-driven moves (a 422, an adopted placement) call `goTo`
   * alone — the reveal focuses a field, and a page load must not steal focus.
   */
  function open(step: StepIndex): void {
    goTo(step);
    sections
      .find((section) => Number(section.dataset.step) === step)
      ?.querySelector<HTMLElement>('[data-step-heading]')
      ?.focus({ preventScroll: true });
  }

  /*
   * Going BACK is never gated. "Modifica" on the review is how a customer fixes
   * what the gate just complained about, so refusing it while the form is
   * incomplete would lock them out of the only thing that could help.
   */
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-step-edit]')) {
    button.addEventListener('click', () => open(Number(button.dataset.stepEdit) as StepIndex));
  }

  /* "Indietro": the previous step, and on the first step the link's own href. */
  root.querySelector('[data-checkout-back]')?.addEventListener('click', (event) => {
    if (state.step === 1) return;
    event.preventDefault();
    open((state.step - 1) as StepIndex);
  });

  /*
   * A done step in the row (the only one that is a button): back is free; a done step AHEAD of this one is only
   * reached through this step's gate, like the "Continua" it stands in for.
   */
  for (const button of root.querySelectorAll<HTMLElement>('[data-progress-go]')) {
    button.addEventListener('click', () => {
      const target = Number(button.dataset.progressGo) as StepIndex;
      if (target > state.step && !options.canLeave(state.step)) return;
      open(target);
    });
  }

  /*
   * Going FORWARD always runs the gate. The button carries no disabled state of
   * any kind any more — see `gates.ts` for what that used to cost the customer.
   */
  for (const cta of root.querySelectorAll<HTMLButtonElement>('[data-step-continue]')) {
    cta.addEventListener('click', () => {
      const from = Number(cta.dataset.stepContinue) as StepIndex;
      if (!options.canLeave(from)) return;
      state.done[from] = true;
      open((from + 1) as StepIndex);
    });
  }

  /**
   * The identity chips. The two conditional fiscal blocks are server-rendered in
   * the state that matches the default chip, so the form is already correct
   * before this runs.
   */
  function selectType(id: string): void {
    state.type = id;
    for (const chip of context.typeChips) {
      const on = chip.dataset.customerType === id;
      chip.setAttribute('aria-checked', String(on));
      chip.setAttribute('aria-pressed', String(on));
    }
    for (const block of root.querySelectorAll<HTMLElement>('[data-when-type]')) {
      block.hidden = block.dataset.whenType !== id;
    }
    options.onTypeChange();
  }

  for (const chip of context.typeChips) {
    chip.addEventListener('click', () => selectType(chip.dataset.customerType ?? 'private'));
  }

  return { goTo, paint: paintSteps, selectType };
}
