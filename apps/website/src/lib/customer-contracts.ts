import type { InferResponseType } from 'hono/client';

import { API_BASE } from './api-base.ts';
import type { api } from './api.ts';
import { request } from './customer-session.ts';

/** One signed contract of the customer's — `GET /api/customer/contracts`. */
export type CustomerContract = InferResponseType<
  typeof api.api.customer.contracts.$get,
  200
>['data'][number];

export function listContracts(): Promise<CustomerContract[]> {
  return request<CustomerContract[]>('/api/customer/contracts');
}

/** A plain link: the browser shows the PDF and sends the session cookie itself. */
export function contractPdfUrl(number: string): string {
  return `${API_BASE}/api/customer/contracts/${encodeURIComponent(number)}/pdf`;
}
