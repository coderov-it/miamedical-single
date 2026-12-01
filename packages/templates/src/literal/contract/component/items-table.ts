import { escapeHtml } from './escape.ts';
import type { ContractRentalItem } from './types.ts';

/** The order-level discount of a manual order; no row at all when there is none. */
function discountRow(label: string, discount: string | undefined): string {
  if (!discount || Number(discount) === 0) return '';
  return `
    <tr><td colspan="5">${label}</td><td class="num">−€${escapeHtml(discount)}</td></tr>`;
}

/**
 * Delivery in the totals. A fee paid at the door goes UNDER the total, because it is
 * not in it; a charged one keeps its row above.
 */
function chargedRow(label: string, shipping: string, feeOnDelivery: string | undefined): string {
  if (feeOnDelivery) return '';
  return `
    <tr><td colspan="5">${label}</td><td class="num">€${escapeHtml(shipping)}</td></tr>`;
}

function atDoorRow(label: string, from: string, feeOnDelivery: string | undefined): string {
  if (!feeOnDelivery) return '';
  return `
    <tr><td colspan="5">${label}</td><td class="num">${from} €${escapeHtml(feeOnDelivery)}</td></tr>`;
}

export function itemsTableIt(
  items: ContractRentalItem[],
  subtotal: string,
  shippingTotal: string,
  total: string,
  discount?: string,
  feeOnDelivery?: string,
): string {
  const rows = items
    .map(
      (item) => `<tr>
  <td>${escapeHtml(item.productTitle)}</td>
  <td class="num">${item.quantity}</td>
  <td>${escapeHtml(item.startDate)}${item.endDate ? ` – ${escapeHtml(item.endDate)}` : ''}</td>
  <td class="num">${item.duration}${item.durationUnit === 'hour' ? 'h' : 'g'}</td>
  <td class="num">€${escapeHtml(item.unitPrice)}</td>
  <td class="num">€${escapeHtml(item.total)}</td>
</tr>`,
    )
    .join('\n');

  return `<h2>Articoli Noleggiati</h2>
<table class="items">
  <thead><tr>
    <th>Prodotto</th><th>Qtà</th><th>Periodo</th><th>Durata</th><th>Prezzo/u</th><th>Totale</th>
  </tr></thead>
  <tbody>${rows}</tbody>
  <tfoot>
    <tr><td colspan="5">Subtotale</td><td class="num">€${escapeHtml(subtotal)}</td></tr>${chargedRow('Spedizione', shippingTotal, feeOnDelivery)}${discountRow('Sconto', discount)}
    <tr><td colspan="5">Totale</td><td class="num">€${escapeHtml(total)}</td></tr>${atDoorRow('Consegna e ritiro, da pagare alla consegna', 'da', feeOnDelivery)}
  </tfoot>
</table>`;
}

export function itemsTableEn(
  items: ContractRentalItem[],
  subtotal: string,
  shippingTotal: string,
  total: string,
  discount?: string,
  feeOnDelivery?: string,
): string {
  const rows = items
    .map(
      (item) => `<tr>
  <td>${escapeHtml(item.productTitle)}</td>
  <td class="num">${item.quantity}</td>
  <td>${escapeHtml(item.startDate)}${item.endDate ? ` – ${escapeHtml(item.endDate)}` : ''}</td>
  <td class="num">${item.duration}${item.durationUnit === 'hour' ? 'h' : 'd'}</td>
  <td class="num">€${escapeHtml(item.unitPrice)}</td>
  <td class="num">€${escapeHtml(item.total)}</td>
</tr>`,
    )
    .join('\n');

  return `<h2>Rented Items</h2>
<table class="items">
  <thead><tr>
    <th>Product</th><th>Qty</th><th>Period</th><th>Duration</th><th>Unit Price</th><th>Total</th>
  </tr></thead>
  <tbody>${rows}</tbody>
  <tfoot>
    <tr><td colspan="5">Subtotal</td><td class="num">€${escapeHtml(subtotal)}</td></tr>${chargedRow('Shipping', shippingTotal, feeOnDelivery)}${discountRow('Discount', discount)}
    <tr><td colspan="5">Total</td><td class="num">€${escapeHtml(total)}</td></tr>${atDoorRow('Delivery and collection, paid on delivery', 'from', feeOnDelivery)}
  </tfoot>
</table>`;
}
