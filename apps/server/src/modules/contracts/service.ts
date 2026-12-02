import type { Database, DatabaseWriter } from '@mia/db';
import { eq } from '@mia/db';
import { orders } from '@mia/db/schema';
import type { ContractData } from '@mia/templates';
import type { ManualContractInput } from '@mia/validators';

import { conflict, httpError, notFound } from '../../shared/http/errors.ts';
import { missingCustomerFields } from '../orders/manual/readiness.ts';
import {
  type ContractLine,
  type ContractTerms,
  addressLine,
  contractTotals,
  fromCents,
  rentalItems,
  toCents,
} from './draft.ts';
import { issueContract } from './issue.ts';
import type { IssueHook } from './issue.ts';
import * as lifecycle from './lifecycle.ts';
import { renderSigned, TEMPLATE_MAP } from './render.ts';
import * as repo from './repo.ts';
import type { ContractDetailRow, ContractListFilters, ContractSummaryRow } from './repo.ts';

/**
 * The contracts module's front door. Issuing lives in `issue.ts`, operator
 * actions on an open contract in `lifecycle.ts`, the customer's signature in
 * `signing.ts`; this file reads, builds a contract from an order or a form,
 * and re-exports the rest so callers import one module.
 */

export { getSigningLink, resend, voidUnpaidRenewalWithin, voidWithin } from './lifecycle.ts';
export { loadForSigning, sign } from './signing.ts';

export async function list(
  db: Database,
  filters: ContractListFilters,
): Promise<{ rows: ContractSummaryRow[]; total: number }> {
  return repo.findMany(db, filters);
}

export async function getById(db: Database, id: string): Promise<ContractDetailRow> {
  const row = await repo.findById(db, id);
  if (!row) throw notFound('Contract');
  return row;
}

export async function listByOrderId(db: Database, orderId: string): Promise<ContractSummaryRow[]> {
  return repo.findAllByOrderId(db, orderId);
}

/**
 * The contract as HTML, with the customer's drawn signature composited in once
 * it exists. The stored `contractData` stays as generated — the signature lives
 * in its own column — so the injection happens at render time, here.
 */
export async function renderPreview(db: Database, id: string): Promise<string> {
  const contract = await getById(db, id);
  const render = TEMPLATE_MAP[contract.variant];
  const data = contract.contractData as unknown as ContractData;

  const imageDataUrl =
    contract.status === 'signed' && contract.signatureData
      ? (contract.signatureData as { imageDataUrl?: string }).imageDataUrl
      : undefined;

  if (!imageDataUrl || !contract.signedAt) return render(data);
  return renderSigned(contract.variant, data, imageDataUrl, contract.signedAt);
}

export async function updatePeriodAndResend(
  db: Database,
  id: string,
  from: string,
  to: string,
): Promise<ContractDetailRow> {
  await lifecycle.updatePeriodAndResend(db, id, from, to);
  return getById(db, id);
}

export async function voidContract(
  db: Database,
  id: string,
  reason: string,
  adminUserId: string,
): Promise<ContractDetailRow> {
  await lifecycle.voidContract(db, id, reason, adminUserId);
  return getById(db, id);
}

/**
 * A renewal contract covers the extension alone: its span, and the amounts
 * frozen on the extension row per order item id. Without it, every line is
 * quoted for the period and price it carries.
 */
export interface RenewalSpan {
  fromDate: string;
  toDate: string;
  days: number;
  lineAmounts: Record<string, { unitPrice: string; total: string }>;
}

export interface GenerateFromOrderOptions {
  kind?: 'initial' | 'renewal';
  actorAdminUserId?: string | null;
  extension?: RenewalSpan;
  /** Runs inside the issuing transaction — a renewal links its extension here. */
  onIssued?: IssueHook;
}

/**
 * What the contract an order owes says, read from the order itself: the
 * customer block, the rental lines, and — through the catalogue — whether any
 * line is from a deposit category (which selects the scooter variants). Shared
 * by `generateFromOrder` and the account's renewal modal
 * (`rental-extensions/renewal.ts`), so the contract a customer reads before
 * signing is the one stored.
 */
export async function termsFromOrder(
  db: DatabaseWriter,
  orderId: string,
  extension?: RenewalSpan,
): Promise<ContractTerms> {
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: { items: true },
  });
  if (!order) throw notFound('Order');

  const items = extension
    ? order.items.flatMap((item) => renewalRows(item, extension))
    : rentalItems(order.items);

  /* Rental contracts cover rentals. An outright sale has nothing to sign, and
     issuing one anyway would put a rental agreement in a customer's inbox for
     goods they own. */
  if (items.length === 0) {
    throw conflict('This order has no rental lines, so there is no rental contract to issue.');
  }

  /* An extension moves no goods, so it owes no delivery. */
  const shippingTotal = extension ? '0.00' : order.shippingTotal;
  const fee = extension ? null : order.delivery?.feeOnDelivery;
  const feeOnDelivery = typeof fee === 'string' && fee ? fee : null;
  const discountTotal = extension ? '0.00' : order.discountTotal;

  return {
    orderNumber: order.number,
    /* Orders that predate the customer-type question default to tourist, the
       variant whose contract is at least readable to anyone. */
    customerType: (order.customerType ?? 'tourist') as 'private' | 'company' | 'tourist',
    customerName: `${order.firstName ?? ''} ${order.lastName ?? ''}`.trim(),
    email: order.email,
    phone: order.phone ?? '',
    address: addressLine(order.shippingAddress as Record<string, unknown> | null),
    codiceFiscale: order.codiceFiscale,
    partitaIva: order.partitaIva,
    items,
    ...contractTotals(items, shippingTotal, discountTotal),
    shippingTotal,
    ...(feeOnDelivery ? { feeOnDelivery } : {}),
    ...(discountTotal === '0.00' ? {} : { discountTotal }),
    currency: order.currency,
    hasDepositProduct: await repo.orderRequiresDeposit(db, orderId),
  };
}

/**
 * Issues the contract an order owes, built by `termsFromOrder`. Serves the
 * admin's "Generate contract" and operator-raised renewals, which then go out
 * by email for signing. Checkout placement and the account's renewal modal
 * sign on the page instead (`contracts/checkout.ts`); all of them build through
 * `draft.ts`, so none can disagree about what a contract says.
 */
/**
 * A phone order may hold only an email. A contract written from that would miss the
 * customer's fiscal identity and take the wrong language, since both follow the type.
 * The order link collects the details and signs in one go.
 */
async function assertCustomerKnown(db: Database, orderId: string): Promise<void> {
  const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!order || order.source !== 'manual') return;
  const missing = missingCustomerFields(order);
  if (missing.length === 0) return;
  const fields = Object.fromEntries(missing.map((key) => [key, 'Required.']));
  throw httpError(
    409,
    'The customer details are incomplete. Use "Send link" with the details form: the customer fills them in and signs there.',
    'conflict',
    { fields },
  );
}

export async function generateFromOrder(
  db: Database,
  orderId: string,
  options: GenerateFromOrderOptions = {},
): Promise<{ id: string; number: string }> {
  if (!options.extension) await assertCustomerKnown(db, orderId);
  const terms = await termsFromOrder(db, orderId, options.extension);
  return issueContract(db, {
    ...terms,
    orderId,
    kind: options.kind ?? 'initial',
    actorAdminUserId: options.actorAdminUserId ?? null,
    ...(options.onIssued ? { onIssued: options.onIssued } : {}),
  });
}

/**
 * A renewal quotes the extension alone: its span, and the amounts frozen on the
 * extension row for this order item.
 */
function renewalRows(
  item: ContractLine & { id: string },
  extension: RenewalSpan,
): ContractData['items'] {
  const amounts = extension.lineAmounts[item.id] ?? { unitPrice: '0.00', total: '0.00' };
  return rentalItems([item]).map((row) => ({
    ...row,
    ...amounts,
    startDate: extension.fromDate,
    endDate: extension.toDate,
    duration: extension.days,
    durationUnit: 'day',
  }));
}

/**
 * A contract typed in by an admin — walk-in and phone rentals, or a fresh
 * contract for a returning customer. Totals are computed here from the line
 * items rather than trusted from the form.
 */
export async function createManual(
  db: Database,
  input: ManualContractInput,
): Promise<{ id: string; number: string }> {
  const items: ContractData['items'] = input.items.map((item) => ({
    productTitle: item.productTitle,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    total: item.total,
    startDate: item.startDate,
    endDate: item.endDate ?? null,
    duration: item.duration,
    durationUnit: item.durationUnit,
  }));

  const subtotalCents = input.items.reduce((sum, item) => sum + toCents(item.total), 0);
  const totalCents = subtotalCents + toCents(input.shippingTotal);

  return issueContract(db, {
    orderId: null,
    orderNumber: null,
    customerType: input.customerType,
    customerName: input.fullName,
    email: input.email,
    phone: input.phone,
    address: input.address,
    codiceFiscale: input.codiceFiscale ?? null,
    partitaIva: input.partitaIva ?? null,
    codiceUnivoco: input.codiceUnivoco ?? null,
    items,
    subtotal: fromCents(subtotalCents),
    shippingTotal: input.shippingTotal,
    total: fromCents(totalCents),
    currency: 'EUR',
    hasDepositProduct: input.hasDepositProduct,
  });
}
