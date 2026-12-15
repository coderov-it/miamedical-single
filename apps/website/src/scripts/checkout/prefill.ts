/**
 * A signed-in customer's checkout opens filled in: profile first, then their last
 * order (`GET /api/customer/order-prefill`). A help, never a gate: signed out, slow
 * or failing, the form stays as it was.
 *
 *   empty, untouched field        → filled
 *   typed in, or cleared by hand  → left alone
 *   identity chip already clicked → left alone
 *   answer lands after step 2     → ignored: the contract may be open on these answers
 *
 * Every field stays editable. The delivery METHOD is never chosen for them; the
 * address only waits inside the home-delivery panel.
 */
import type { InferResponseType } from 'hono/client';

import type { api } from '~/lib/api';
import type { CheckoutContext } from './context.ts';

type Prefill = InferResponseType<(typeof api.api.customer)['order-prefill']['$get'], 200>['data'];

const TIMEOUT_MS = 10_000;

async function load(apiBase: string): Promise<Prefill | null> {
  try {
    const response = await fetch(`${apiBase}/api/customer/order-prefill`, {
      credentials: 'include',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { data?: Prefill };
    return payload.data ?? null;
  } catch {
    return null;
  }
}

/** Which control each detail belongs to. A company's codice fiscale has its own. */
function fieldValues(prefill: Prefill): Record<string, string> {
  const company = prefill.customerType === 'company';
  return {
    firstName: prefill.firstName,
    lastName: prefill.lastName,
    email: prefill.email,
    phone: prefill.phone,
    codiceFiscale: company ? '' : prefill.codiceFiscale,
    companyCodiceFiscale: company ? prefill.codiceFiscale : '',
    partitaIva: prefill.partitaIva,
    /* An old order holds ONE string. It goes in the street field, on one line; the
       city, CAP and province are left for the customer, whose gates ask for them. */
    deliveryStreet: prefill.address.replace(/\s*\n\s*/g, ', '),
  };
}

export async function prefillCheckout(
  context: CheckoutContext,
  options: { selectType: (id: string) => void; onFilled: () => void },
): Promise<void> {
  const { root, state } = context;
  const touched = new Set<string>();
  let typeChosen = false;

  /* Listening before the request: whatever the customer does meanwhile wins. */
  root.addEventListener('input', (event) => {
    const { field } = (event.target as HTMLElement).dataset;
    if (field) touched.add(field);
  });
  for (const chip of context.typeChips) {
    chip.addEventListener('click', () => {
      typeChosen = true;
    });
  }

  const prefill = await load(context.apiBase);
  if (!prefill || state.step > 2 || state.placement !== 'idle') return;

  for (const [name, value] of Object.entries(fieldValues(prefill))) {
    const control = context.field(name);
    if (!control || !value || touched.has(name) || control.value !== '') continue;
    control.value = value;
  }
  if (prefill.customerType && !typeChosen && state.step === 1) {
    options.selectType(prefill.customerType);
  }
  options.onFilled();
}
