/**
 * The display-only memory of an order just placed: what the confirmation view
 * shows that the API does not send back. Written by the checkout before it
 * leaves (or shows "received"), read by order number. Nothing is priced or sent
 * from here — every amount is the string the server rendered on the checkout.
 *
 * `sessionStorage`, not `localStorage`: it holds an address and a phone, so it
 * ends with the tab. Every access is wrapped, as in placement-lock.ts.
 */
export interface SnapshotLine {
  name: string;
  /** Dates or configuration, and any add-ons. May be empty. */
  detail: string;
  quantity: number;
  total: string;
}

export interface OrderSnapshot {
  lines: SnapshotLine[];
  total: string;
  currency: string;
  /** The overview's delivery row: what the transport costs, in its own words. */
  transport: { label: string; amount: string } | null;
  deliveryMethod: 'homeDelivery' | 'storePickup';
  /** Home delivery only. */
  address: string | null;
  /** Collection only: the branch's city. */
  branch: string | null;
  phone: string | null;
  accountInvite: 'activate' | null;
  paymentMethod: 'card' | 'on_delivery';
}

const KEY_PREFIX = 'mia.checkout.confirmation.v1.';

type Unknown = Record<string, unknown>;

function isObject(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null;
}

function isText(value: unknown): value is string {
  return typeof value === 'string';
}

function isOptionalText(value: unknown): boolean {
  return value === null || isText(value);
}

function isLine(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (!isText(value.name) || !isText(value.detail) || !isText(value.total)) return false;
  return typeof value.quantity === 'number';
}

function isTransport(value: unknown): boolean {
  if (value === null) return true;
  return isObject(value) && isText(value.label) && isText(value.amount);
}

function isSnapshot(value: unknown): value is OrderSnapshot {
  if (!isObject(value)) return false;
  const { lines, deliveryMethod, paymentMethod, accountInvite } = value;
  if (!Array.isArray(lines) || !lines.every(isLine)) return false;
  if (!isText(value.total) || !isText(value.currency)) return false;
  if (deliveryMethod !== 'homeDelivery' && deliveryMethod !== 'storePickup') return false;
  if (paymentMethod !== 'card' && paymentMethod !== 'on_delivery') return false;
  if (accountInvite !== null && accountInvite !== 'activate') return false;
  if (!isTransport(value.transport)) return false;
  return [value.address, value.branch, value.phone].every(isOptionalText);
}

/** The stored string as a snapshot, or null when it is anything else. */
export function parseSnapshot(raw: string | null): OrderSnapshot | null {
  try {
    const parsed: unknown = JSON.parse(raw ?? 'null');
    return isSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSnapshot(orderNumber: string, snapshot: OrderSnapshot): void {
  try {
    window.sessionStorage.setItem(KEY_PREFIX + orderNumber, JSON.stringify(snapshot));
  } catch {
    /* Storage refused: the confirmation shows without the details. */
  }
}

export function readSnapshot(orderNumber: string): OrderSnapshot | null {
  try {
    return parseSnapshot(window.sessionStorage.getItem(KEY_PREFIX + orderNumber));
  } catch {
    return null;
  }
}
