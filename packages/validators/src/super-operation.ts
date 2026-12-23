import * as v from 'valibot';

import {
  DateOnlySchema,
  EmailSchema,
  FullNameSchema,
  PaginationSchema,
  PhoneSchema,
  UuidSchema,
} from './common.ts';

/**
 * Super operations: what only a superuser may do, each with a reason and a history
 * row holding the values before and after. Walk-through: docs/code/super-operations.md.
 *
 *   { operation: 'customer.ban', customerId, reason: 'Fake orders' }
 *   → history: before { active: true }, after { active: false }
 */
const reason = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(3, 'Write the reason.'),
  v.maxLength(500, 'Keep the reason under 500 characters.'),
);
const customer = { customerId: UuidSchema, reason };
const order = { orderId: UuidSchema, reason };

export const SuperOperationSchema = v.variant('operation', [
  v.object({
    operation: v.literal('customer.create'),
    firstName: FullNameSchema,
    lastName: FullNameSchema,
    email: EmailSchema,
    phone: v.optional(PhoneSchema),
    reason,
  }),
  v.object({ operation: v.literal('customer.ban'), ...customer }),
  v.object({ operation: v.literal('customer.unban'), ...customer }),
  v.object({ operation: v.literal('customer.change_email'), email: EmailSchema, ...customer }),
  v.object({ operation: v.literal('customer.remove_password'), ...customer }),
  v.object({ operation: v.literal('order.end'), restock: v.boolean(), ...order }),
  v.object({
    operation: v.literal('order.change_dates'),
    startDate: DateOnlySchema,
    endDate: DateOnlySchema,
    ...order,
  }),
  v.object({ operation: v.literal('order.extend_payment'), payBefore: DateOnlySchema, ...order }),
  v.object({ operation: v.literal('order.undo_status'), ...order }),
  v.object({ operation: v.literal('order.mark_paid'), ...order }),
  v.object({ operation: v.literal('order.assign_customer'), customerId: UuidSchema, ...order }),
]);
export type SuperOperationInput = v.InferOutput<typeof SuperOperationSchema>;
export type SuperOperationCode = SuperOperationInput['operation'];

/** Panel order: customers first, then orders. */
export const SUPER_OPERATIONS = [
  'customer.create',
  'customer.ban',
  'customer.unban',
  'customer.change_email',
  'customer.remove_password',
  'order.end',
  'order.change_dates',
  'order.extend_payment',
  'order.undo_status',
  'order.mark_paid',
  'order.assign_customer',
] as const satisfies readonly SuperOperationCode[];

/** The searchable dropdowns: an empty `q` lists the newest; `operation` keeps only rows it works on. */
export const SuperOperationOptionsSchema = v.object({
  q: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(120)), ''),
  operation: v.picklist(SUPER_OPERATIONS),
});

export const SuperOperationHistorySchema = PaginationSchema;

/** The keys `before` and `after` may hold; the panel has one label per key. */
export const SUPER_OPERATION_FIELDS = [
  'name',
  'email',
  'phone',
  'active',
  'hasPassword',
  'status',
  'paymentStatus',
  'startDate',
  'endDate',
  'payBefore',
  'customer',
  'stock',
] as const;
export type SuperOperationField = (typeof SUPER_OPERATION_FIELDS)[number];
export type SuperOperationValues = Partial<
  Record<SuperOperationField, string | number | boolean | null>
>;
