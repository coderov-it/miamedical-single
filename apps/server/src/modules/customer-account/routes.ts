import { PaginationSchema, UpdateCustomerProfileSchema } from '@mia/validators';
import { Hono } from 'hono';
import * as v from 'valibot';

import { currentCustomer, requireCustomer } from '../../shared/auth/guards.ts';
import type { AppEnv } from '../../shared/http/context.ts';
import { notFound } from '../../shared/http/errors.ts';
import { validate } from '../../shared/http/validate.ts';
import { toCustomer } from '../customer-auth/mapper.ts';
import * as customerAuthRepo from '../customer-auth/repo.ts';
import { toCustomerOrderDetail, toCustomerOrderSummary } from './mapper.ts';
import * as orderLinks from './order-links.ts';
import { findLastDetails, toOrderPrefill } from './order-prefill.ts';
import * as repo from './repo.ts';

/**
 * A customer's own account, mounted at /api/customer. Everything behind
 * `requireCustomer`.
 *
 * There is no permission dimension: the only rule is "your own rows", which every
 * query enforces in its WHERE clause. An order number that is not theirs 404s
 * rather than 403s — per the rule in AGENTS.md, a hidden resource must not confirm
 * its own existence.
 */

const OrderNumberParamSchema = v.object({
  number: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(40)),
});

export const customerAccountRoutes = new Hono<AppEnv>()
  /** --------------------------------------------------------------------------
  GET /api/customer/order-prefill (customer)
  The customer's details for the checkout form, from their profile and past orders.
  -------------------------------------------------------------------------- **/
  .get('/order-prefill', requireCustomer, async (c) => {
    const db = c.get('db');
    const { id } = currentCustomer(c);
    const [account, last] = await Promise.all([
      customerAuthRepo.findById(db, id),
      findLastDetails(db, id),
    ]);
    if (!account) throw notFound('Account');

    c.header('cache-control', 'private, no-store');
    return c.json({ data: toOrderPrefill(account, last) });
  })

  /** --------------------------------------------------------------------------
  GET /api/customer/orders (customer)
  Paged list of the customer's own orders.
  -------------------------------------------------------------------------- **/
  .get('/orders', requireCustomer, validate('query', PaginationSchema), async (c) => {
    const { page, perPage } = c.req.valid('query');
    const { rows, total } = await repo.listOrders(
      c.get('db'),
      currentCustomer(c).id,
      page,
      perPage,
    );

    return c.json({
      data: rows.map(toCustomerOrderSummary),
      meta: { page, perPage, total },
    });
  })

  /** --------------------------------------------------------------------------
  GET /api/customer/orders/:number (customer)
  One of the customer's own orders; 404 for anyone else's.
  -------------------------------------------------------------------------- **/
  .get('/orders/:number', requireCustomer, validate('param', OrderNumberParamSchema), async (c) => {
    const order = await repo.findOrderByNumber(
      c.get('db'),
      currentCustomer(c).id,
      c.req.valid('param').number,
    );
    if (!order) throw notFound('Order');

    return c.json({ data: toCustomerOrderDetail(order) });
  })

  /** --------------------------------------------------------------------------
  POST /api/customer/orders/:number/confirm (customer)
  Confirms the order belongs to this account.
  -------------------------------------------------------------------------- **/
  /** "Yes, this was me." Idempotent — confirming twice is not an error. */
  .post(
    '/orders/:number/confirm',
    requireCustomer,
    validate('param', OrderNumberParamSchema),
    async (c) => {
      const db = c.get('db');
      const customerId = currentCustomer(c).id;
      const orderId = await repo.findOrderIdByNumber(db, customerId, c.req.valid('param').number);
      if (!orderId) throw notFound('Order');

      await orderLinks.confirmLink(db, orderId, customerId);

      return c.json({ data: { ok: true } });
    },
  )

  /** --------------------------------------------------------------------------
  POST /api/customer/orders/:number/reject (customer)
  Unlinks the order from this account, leaving the order itself alone.
  -------------------------------------------------------------------------- **/
  /**
   * "This is not my order." Unlinks it and leaves the order itself alone.
   *
   * The order does not disappear from the shop — it is a real order somebody
   * placed. What goes away is the claim that it belongs to this account, which is
   * also why it stops appearing in this list.
   */
  .post(
    '/orders/:number/reject',
    requireCustomer,
    validate('param', OrderNumberParamSchema),
    async (c) => {
      const db = c.get('db');
      const customerId = currentCustomer(c).id;
      const orderId = await repo.findOrderIdByNumber(db, customerId, c.req.valid('param').number);
      if (!orderId) throw notFound('Order');

      await orderLinks.rejectLink(db, orderId, customerId);

      return c.json({ data: { ok: true } });
    },
  )

  /** --------------------------------------------------------------------------
  PATCH /api/customer/profile (customer)
  Edits the customer's own name, phone and email language; never their email.
  -------------------------------------------------------------------------- **/
  /**
   * Name, phone and language only. Email is absent from the schema, not merely ignored:
   * accepting a new address without re-verifying it would hand over every future
   * magic link to whoever typed it.
   */
  .patch('/profile', requireCustomer, validate('json', UpdateCustomerProfileSchema), async (c) => {
    const db = c.get('db');
    const customerId = currentCustomer(c).id;

    await customerAuthRepo.updateProfile(db, customerId, c.req.valid('json'));

    const row = await customerAuthRepo.findById(db, customerId);
    if (!row) throw notFound('Account');

    return c.json({ data: toCustomer(row) });
  });
