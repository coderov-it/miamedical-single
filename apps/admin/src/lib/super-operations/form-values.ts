/**
 * The form's values, and their check against the schema the server runs. Pure, so
 * the component only has to turn a failed field into words.
 */
import { SuperOperationSchema, type SuperOperationCode } from '@mia/validators';
import * as v from 'valibot';

import type { CustomerOption, OrderOption } from './types.ts';

export interface FormValues {
  customer: CustomerOption | null;
  order: OrderOption | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  startDate: string;
  endDate: string;
  payBefore: string;
  restock: boolean;
  reason: string;
}

/** In screen order: the first failing one takes focus. */
export const FIELD_KEYS = [
  'orderId',
  'customerId',
  'firstName',
  'lastName',
  'email',
  'phone',
  'startDate',
  'endDate',
  'payBefore',
  'reason',
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export const fieldId = (key: FieldKey): string => `super-op-${key}`;

export function emptyValues(): FormValues {
  return {
    customer: null,
    order: null,
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    startDate: '',
    endDate: '',
    payBefore: '',
    restock: true,
    reason: '',
  };
}

/** Picking an order starts the dates from what it has now. */
export function withOrder(values: FormValues, order: OrderOption | null): FormValues {
  return {
    ...values,
    order,
    startDate: order?.rental?.startDate.slice(0, 10) ?? '',
    endDate: order?.rental?.endDate.slice(0, 10) ?? '',
    restock: true,
  };
}

/** The schema drops what an operation does not take, so every value can be offered. */
export function checkValues(operation: SuperOperationCode, values: FormValues) {
  const phone = values.phone.trim();
  const result = v.safeParse(SuperOperationSchema, {
    operation,
    customerId: values.customer?.id ?? '',
    orderId: values.order?.id ?? '',
    firstName: values.firstName,
    lastName: values.lastName,
    email: values.email,
    ...(phone ? { phone } : {}),
    startDate: values.startDate,
    endDate: values.endDate,
    payBefore: values.payBefore,
    restock: Boolean(values.order?.rental) && values.restock,
    reason: values.reason,
  });

  const failed = new Set<string>();
  for (const issue of result.issues ?? []) {
    const path = v.getDotPath(issue);
    if (path) failed.add(path);
  }

  const { startDate, endDate } = values;
  const endBeforeStart =
    operation === 'order.change_dates' &&
    startDate !== '' &&
    endDate !== '' &&
    endDate <= startDate;
  if (endBeforeStart) failed.add('endDate');

  const currentEmail = values.order?.customerEmail?.toLowerCase();
  const sameCustomer =
    operation === 'order.assign_customer' &&
    currentEmail !== undefined &&
    values.customer?.label.toLowerCase() === currentEmail;
  if (sameCustomer) failed.add('customerId');

  const input = result.success && !endBeforeStart && !sameCustomer ? result.output : null;
  return {
    input,
    failed: FIELD_KEYS.filter((key) => failed.has(key)),
    endBeforeStart,
    sameCustomer,
  };
}
