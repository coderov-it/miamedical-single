/**
 * Class strings the checkout's three step bodies share.
 *
 * They live here rather than in one of the components because a form control
 * that renders at a different size in step 1 than in step 2 is exactly the kind
 * of drift this page is copied from a reference design to avoid. Every value is
 * the reference design's own — see docs/code/storefront-checkout.md.
 */

/** A field row: one column on a phone, two-up from `mid`. */
export const FIELD_GRID = 'grid grid-cols-1 gap-4 mid:grid-cols-2';

/** The label owns the column and the gap; the control sits inside it. */
export const FIELD_LABEL = 'flex flex-col';

import { FIELD, FIELD_SELECT as SELECT, FIELD_TEXTAREA as TEXTAREA } from '~/styles/fields';

/**
 * The checkout's own controls: the site-wide field with a white face (the page
 * behind them is tinted, so the shared `bg-tint` would vanish). Done here and not
 * in `styles/fields`, which the account and sign-in pages share.
 */
export const FIELD_INPUT = FIELD.replace('bg-tint', 'bg-white');
export const FIELD_TEXTAREA = TEXTAREA.replace('bg-tint', 'bg-white');
export const FIELD_SELECT = SELECT;

/** The red `*` after a required field's label; the control carries `aria-required`. */
export const REQUIRED_MARK = 'text-danger ml-0.5';

/** The one help line under a field. */
export const HELP = 'text-ink-2 m-0 mt-1.5 text-[13.5px] leading-snug';

/** A conditional panel that opens under a delivery option. */
export const PANEL = 'mt-1 border-t border-hair px-4.5 pt-4 pb-4.5';

/**
 * The step's forward action.
 *
 * IT HAS NO UNREACHABLE STATE, and it used to. The script painted it
 * `aria-disabled` whenever the step was incomplete and then opened its click
 * handler with `if (aria-disabled) return` — a grey button that swallowed the
 * click and named none of the eleven fields that might have been the problem.
 *
 * It is one appearance now, always clickable, and the click runs the form gate:
 * either the step advances or every missing field is marked where it is. See
 * `scripts/checkout/gates.ts` and the "never block silently" rule in AGENTS.md.
 */
export { BUTTON_PRIMARY as CTA } from '~/styles/buttons';

/**
 * One of the three identity buttons: equal width, bordered, selected = accent
 * border and tint. The row stacks below 21rem (CheckoutDetails), so a label
 * only ever hyphenates, never splits mid-word.
 */
export const CHIP =
  'min-h-12 @min-[21rem]:min-h-14 min-w-0 w-full cursor-pointer rounded-field border-2 border-hair bg-white px-1 font-ui text-[13px] mid:text-[15px] font-bold text-ink hyphens-auto hover:border-hair-strong ' +
  'aria-pressed:border-accent aria-pressed:bg-accent-tint aria-pressed:text-accent aria-pressed:hover:border-accent';

/** The plain label above a block of a step that is not a field: "Come vuoi pagare". */
export const SECTION_LABEL = 'font-ui text-[15px] font-bold text-ink';

/** The uppercase micro-label above a review block and the overview. */
export const EYEBROW = 'text-[11.5px] font-bold tracking-[0.1em] text-ink-2 uppercase';

/** One line of an estimate: label left, amount right. */
export const LINE_ROW = 'flex justify-between gap-3';
export const LINE_LABEL = 'min-w-0 text-ink-2';
export const LINE_AMOUNT = 'font-semibold whitespace-nowrap tabular-nums';
