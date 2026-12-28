/**
 * Fills the server-rendered confirmation view and shows it — the checkout's
 * "pay on delivery" outcome and the payment page's "paid" one. Markup:
 * `components/checkout/OrderConfirmation.astro`. Values go in with `textContent`;
 * a row with nothing to say stays hidden.
 */
import type { OrderSnapshot } from './snapshot.ts';
import { timelineSteps } from './timeline.ts';

export interface Confirmation {
  method: OrderSnapshot['paymentMethod'];
  /** Null when the order exists but its body could not be read. */
  number: string | null;
  /** Null in another tab or browser than the one that placed the order. */
  snapshot: OrderSnapshot | null;
  /** Paid (card) or owed (on_delivery), already formatted. */
  amount: string | null;
  accountInvite: 'activate' | null;
}

function find(root: ParentNode, name: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-done-${name}]`);
}

/** Writes `text` into `[data-done-<name>]`. */
function write(root: ParentNode, name: string, text: string): void {
  const node = find(root, name);
  if (node) node.textContent = text;
}

function reveal(root: ParentNode, name: string, visible: boolean): void {
  const node = find(root, name);
  if (node) node.hidden = !visible;
}

function payLabel(data: Confirmation): string {
  if (data.method === 'card') return 'paid';
  if (data.snapshot?.deliveryMethod === 'storePickup') return 'pickup';
  if (data.snapshot?.deliveryMethod === 'homeDelivery') return 'delivery';
  return 'either';
}

function paintLines(root: HTMLElement, snapshot: OrderSnapshot): void {
  const list = find(root, 'lines');
  const template = root.querySelector<HTMLTemplateElement>('template[data-done-line]');
  if (!list || !template) return;
  const rows = snapshot.lines.map((line) => {
    const row = template.content.cloneNode(true) as DocumentFragment;
    write(row, 'line-name', line.name);
    write(row, 'line-detail', [line.detail, `×${line.quantity}`].filter(Boolean).join(' · '));
    write(row, 'line-total', line.total);
    return row;
  });
  list.replaceChildren(...rows);
  list.hidden = rows.length === 0;
}

function paintSummary(root: HTMLElement, data: Confirmation): void {
  const { snapshot, amount } = data;
  reveal(root, 'summary', snapshot !== null || amount !== null);
  reveal(root, 'pay', amount !== null);
  write(root, 'pay-amount', amount ?? '');
  const wanted = payLabel(data);
  for (const node of root.querySelectorAll<HTMLElement>('[data-done-pay-label]')) {
    node.hidden = node.dataset.donePayLabel !== wanted;
  }
  if (!snapshot) return;

  paintLines(root, snapshot);
  write(root, 'total', snapshot.total);
  reveal(root, 'total-row', true);
  write(root, 'transport-label', snapshot.transport?.label ?? '');
  write(root, 'transport', snapshot.transport?.amount ?? '');
  reveal(root, 'transport-row', snapshot.transport !== null);

  write(root, 'address', snapshot.address ?? '');
  reveal(root, 'address-row', Boolean(snapshot.address));
  let branchShown = false;
  for (const node of root.querySelectorAll<HTMLElement>('[data-done-branch]')) {
    node.hidden = node.dataset.doneBranch !== snapshot.branch;
    if (!node.hidden) branchShown = true;
  }
  reveal(root, 'destination', branchShown || Boolean(snapshot.address));
}

function paintContact(root: HTMLElement, data: Confirmation): void {
  const phone = data.snapshot?.phone ?? '';
  write(root, 'phone', phone);
  reveal(root, 'call-phone', phone !== '');
  reveal(root, 'call-plain', phone === '');

  const link = find(root, 'whatsapp');
  if (!link) return;
  if (data.number === null) {
    link.setAttribute('href', link.dataset.plainHref ?? '');
    return;
  }
  const template = link.dataset.numberHref ?? '';
  link.setAttribute('href', template.replace('%7Bnumber%7D', encodeURIComponent(data.number)));
}

export function showConfirmation(root: HTMLElement, data: Confirmation): void {
  const title = find(root, 'title');
  const heading = data.method === 'card' ? title?.dataset.paid : title?.dataset.received;
  if (title) title.textContent = heading ?? '';

  write(root, 'number', data.number ?? '');
  reveal(root, 'number-row', data.number !== null);

  const steps = timelineSteps(data.method, data.snapshot?.deliveryMethod ?? null);
  for (const step of root.querySelectorAll<HTMLElement>('[data-done-step]')) {
    step.hidden = !steps.some((id) => id === step.dataset.doneStep);
  }

  paintSummary(root, data);
  paintContact(root, data);
  reveal(root, 'account', data.accountInvite === 'activate');

  root.hidden = false;
  document.title = root.dataset.documentTitle ?? document.title;
  window.scrollTo(0, 0);
  title?.focus({ preventScroll: true });
}
