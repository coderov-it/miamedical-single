/**
 * The delivery address, joined from its five controls into the ONE free-text
 * string the API takes (`CheckoutAddressSchema`, `line1`):
 *
 *   street "Via Roma 10", unit "Scala B, piano 2", CAP "00100", city "Roma", RM
 *   →  "Via Roma 10, Scala B, piano 2\n00100 Roma (RM)"
 *
 * Pure and deterministic: the same input always gives the same string, so the
 * contract preview (keyed on the draft body) is not invalidated by re-joining.
 * Nothing is imported, so it is safe in the browser bundle.
 */

export interface AddressParts {
  street: string;
  unit: string;
  city: string;
  postalCode: string;
  /** A province code ("RM"), or the free text typed for "Altra provincia". */
  province: string;
}

/** Collapses runs of whitespace — a pasted address keeps no stray tabs or newlines. */
function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function joinAddress(parts: AddressParts): string {
  const street = clean(parts.street);
  const unit = clean(parts.unit);
  const first = unit ? `${street}, ${unit}` : street;
  const place = [clean(parts.postalCode), clean(parts.city)].filter(Boolean).join(' ');
  const province = clean(parts.province);
  const second = province ? `${place} (${province})`.trim() : place;
  return [first, second].filter(Boolean).join('\n');
}

/** Exactly five digits — the Italian CAP. */
export function isPostalCode(text: string): boolean {
  return /^\d{5}$/.test(text.trim());
}
