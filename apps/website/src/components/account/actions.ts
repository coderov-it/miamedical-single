/**
 * The signed-in client area's buttons: the storefront variants at
 * BUTTON_COMPACT size, so an action sits in a row or card instead of
 * towering over it. The standalone account pages (sign-in, activation,
 * profile deletion) keep the full-size buttons from `./fields`.
 *
 * No `disabled:` variant — see the note on PRIMARY in `./fields`.
 */
import {
  BUTTON_COMPACT,
  BUTTON_DANGER,
  BUTTON_PRIMARY,
  BUTTON_QUIET,
  BUTTON_SECONDARY,
  BUTTON_SOFT,
} from '~/styles/buttons';

export const PRIMARY = `${BUTTON_PRIMARY} ${BUTTON_COMPACT}`;
export const SECONDARY = `${BUTTON_SECONDARY} ${BUTTON_COMPACT}`;
/** The quiet row action ("Apri PDF", "Dettagli") and "Try again" under a failed list. */
export const SOFT = `${BUTTON_SOFT} ${BUTTON_COMPACT}`;
export const QUIET = `${BUTTON_QUIET} ${BUTTON_COMPACT}`;
export const RETRY = SOFT;
/** An empty list's way onward — "Browse the catalogue". */
export const BROWSE = PRIMARY;
export const DANGER = `${BUTTON_DANGER} ${BUTTON_COMPACT}`;
