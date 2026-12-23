/** What the panel shows for each operation. The order comes from `SUPER_OPERATIONS`. */
import type { SuperOperationCode } from '@mia/validators';

import type { MessageKey } from '#lib/ui-text/index.ts';

export interface ActionMeta {
  labelKey: MessageKey;
  /** Only where the result is not obvious from the name. */
  noteKey?: MessageKey;
  /** The info panel: what the action does, then what to do, in order. */
  whatKey: MessageKey;
  stepKeys: MessageKey[];
  /** The existing record it works on, picked from the database. */
  record?: 'customer' | 'order';
  destructive?: boolean;
  confirm?: boolean;
}

export const ACTIONS: Record<SuperOperationCode, ActionMeta> = {
  'customer.create': {
    labelKey: 'superOps.createCustomer',
    whatKey: 'superOps.createCustomerWhat',
    stepKeys: ['superOps.createCustomerStep1', 'superOps.createCustomerStep2'],
  },
  'customer.ban': {
    labelKey: 'superOps.banCustomer',
    whatKey: 'superOps.banCustomerWhat',
    stepKeys: ['superOps.banCustomerStep1', 'superOps.banCustomerStep2'],
    noteKey: 'superOps.banNote',
    record: 'customer',
    destructive: true,
    confirm: true,
  },
  'customer.unban': {
    labelKey: 'superOps.unbanCustomer',
    record: 'customer',
    whatKey: 'superOps.unbanCustomerWhat',
    stepKeys: ['superOps.unbanCustomerStep1', 'superOps.unbanCustomerStep2'],
  },
  'customer.change_email': {
    labelKey: 'superOps.changeEmail',
    record: 'customer',
    whatKey: 'superOps.changeEmailWhat',
    stepKeys: ['superOps.changeEmailStep1', 'superOps.changeEmailStep2'],
  },
  'customer.remove_password': {
    labelKey: 'superOps.removePassword',
    whatKey: 'superOps.removePasswordWhat',
    stepKeys: ['superOps.removePasswordStep1', 'superOps.removePasswordStep2'],
    noteKey: 'superOps.removePasswordNote',
    record: 'customer',
  },
  'order.end': {
    labelKey: 'superOps.endOrder',
    whatKey: 'superOps.endOrderWhat',
    stepKeys: ['superOps.endOrderStep1', 'superOps.endOrderStep2'],
    noteKey: 'superOps.endOrderNote',
    record: 'order',
    destructive: true,
    confirm: true,
  },
  'order.change_dates': {
    labelKey: 'superOps.changeDates',
    whatKey: 'superOps.changeDatesWhat',
    stepKeys: ['superOps.changeDatesStep1', 'superOps.changeDatesStep2'],
    noteKey: 'superOps.changeDatesNote',
    record: 'order',
  },
  'order.extend_payment': {
    labelKey: 'superOps.extendPayment',
    record: 'order',
    whatKey: 'superOps.extendPaymentWhat',
    stepKeys: [
      'superOps.extendPaymentStep1',
      'superOps.extendPaymentStep2',
      'superOps.extendPaymentStep3',
    ],
  },
  'order.undo_status': {
    labelKey: 'superOps.undoStatus',
    record: 'order',
    whatKey: 'superOps.undoStatusWhat',
    stepKeys: ['superOps.undoStatusStep1', 'superOps.undoStatusStep2', 'superOps.undoStatusStep3'],
  },
  'order.mark_paid': {
    labelKey: 'superOps.markPaid',
    whatKey: 'superOps.markPaidWhat',
    stepKeys: ['superOps.markPaidStep1', 'superOps.markPaidStep2', 'superOps.markPaidStep3'],
    noteKey: 'superOps.markPaidNote',
    record: 'order',
    confirm: true,
  },
  'order.assign_customer': {
    labelKey: 'superOps.assignCustomer',
    record: 'order',
    whatKey: 'superOps.assignCustomerWhat',
    stepKeys: ['superOps.assignCustomerStep1', 'superOps.assignCustomerStep2'],
  },
};
