/** HTTP edge only: validate, delegate to a service, map records to DTOs. */

import { can, orderMovePermissions, P } from '@mia/permissions';
import { CheckoutDraftSchema, DEFAULT_LANGUAGE, PlaceOrderSchema } from '@mia/validators';
import { Hono } from 'hono';

import { assertPermissions, requirePermission } from '../../shared/auth/guards.ts';
import type { AppEnv } from '../../shared/http/context.ts';
import { clientIp, rateLimit } from '../../shared/http/rate-limit.ts';
import { validate } from '../../shared/http/validate.ts';
import { startForOrder } from '../payments/start.ts';
import { toPageMeta } from '../products/mapper.ts';
import {
  toCalendarEvent,
  toCartDetail,
  toCartSummary,
  toOrderDetail,
  toOrderSummary,
  toPlacedOrder,
} from './mapper.ts';
import { manualOrderRoutes } from './manual/routes.ts';
import { startsGatewayPayment } from './payment-method.ts';
import * as service from './service.ts';
import {
  AdminCartQuerySchema,
  AdminOrderQuerySchema,
  AdminUpdateOrderSchema,
  CalendarQuerySchema,
  CartIdParamSchema,
  CustomerSearchQuerySchema,
  OrderIdParamSchema,
  OrderStatusTransitionSchema,
  PaymentStatusTransitionSchema,
} from './validators.ts';

/**
 * The one public write in this API, so it is throttled before validation.
 *
 * Generous on purpose: a hotel or a clinic behind one NAT address is exactly the
 * customer this shop wants, and locking them out to stop a script nobody has seen
 * yet would be the wrong trade. Successes count too — unlike the login limiter,
 * where only failures are interesting — because the thing being bounded here is
 * how many rows one address can write.
 */
const placementRateLimit = rateLimit({ limit: 30, windowMs: 60 * 60 * 1000 });
const previewRateLimit = rateLimit({ limit: 120, windowMs: 60 * 60 * 1000 });

/** ----------------------------------------------------------------------------
POST /api/orders (public)
Places an order from the storefront; a card order also starts its online payment.
---------------------------------------------------------------------------- **/
/**
 * Placing an order needs no account: the storefront takes rentals from people who
 * have never signed in, which is why the customer's contact block travels in the
 * body. It carries no money — every amount is rebuilt from the catalogue in
 * `resolve.ts` — so the worst a crafted request can do is order the wrong thing
 * at the right price.
 *
 * 201 with the order number and where to pay: the storefront sends the browser
 * to `payment.redirectUrl`, the gateway's page. A `paymentMethod: 'on_delivery'`
 * order answers `payment: null` and never opens the gateway.
 */
export const orderPublicRoutes = new Hono<AppEnv>()
  .post('/', placementRateLimit, validate('json', PlaceOrderSchema), async (c) => {
    /*
      `withCustomerSession` has already run on /api/*, so a signed-in customer is
      simply available here. When one is present the order links to their account
      as `confirmed`; otherwise placement resolves an account from the email and
      marks the link `unverified`.
    */
    const input = c.req.valid('json');
    const placed = await service.place(c.get('db'), input, {
      session: c.get('customer'),
      ipAddress: clientIp(c),
      userAgent: c.req.header('user-agent') ?? null,
    });
    /* The order is committed; the gateway comes after. If it cannot be reached,
       the answer still carries a result-page token that offers the retry. */
    if (!startsGatewayPayment(placed.paymentMethod)) {
      return c.json({ data: toPlacedOrder(placed, null) }, 201);
    }
    const payment = await startForOrder(c.get('db'), placed.id, input.language ?? DEFAULT_LANGUAGE);
    return c.json({ data: toPlacedOrder(placed, payment) }, 201);
  })

  /** --------------------------------------------------------------------------
  POST /api/orders/contract-preview (public)
  The rental contract this checkout would sign, rendered as HTML; writes nothing.
  -------------------------------------------------------------------------- **/
  .post(
    '/contract-preview',
    /* Writes nothing, but resolves and renders on every call, and the step
       re-asks after each edit to steps 1–2 — so looser than placement. */
    previewRateLimit,
    validate('json', CheckoutDraftSchema),
    async (c) => {
      const preview = await service.previewContract(c.get('db'), c.req.valid('json'));
      return c.json({ data: preview });
    },
  );

export const orderAdminRoutes = new Hono<AppEnv>()
  /** --------------------------------------------------------------------------
  GET /api/admin/orders (order:read)
  Paged order list with the awaiting count and the page's value. Filters: q, status,
  stage (pending|paid|delivery|return|fulfilled|closed; combines with status), paymentStatus, type, from, to.
  -------------------------------------------------------------------------- **/
  .get(
    '/',
    requirePermission(P.ORDER_READ),
    validate('query', AdminOrderQuerySchema),
    async (c) => {
      const query = c.req.valid('query');
      const result = await service.list(c.get('db'), query);

      return c.json({
        data: result.rows.map(toOrderSummary),
        meta: toPageMeta(query.page, query.perPage, result.total),
        stats: {
          awaitingCount: result.stats.awaitingCount,
          pageValue: result.stats.pageValue,
          // Single-currency shop today. Reading it off the first row rather than
          // hardcoding means a mixed-currency future surfaces here, not silently.
          currency: result.rows[0]?.currency ?? 'EUR',
        },
      });
    },
  )

  /** --------------------------------------------------------------------------
  GET /api/admin/orders/stats (order:read)
  Order counts over the last 30 days; `revenue` is null without analytics:read.
  -------------------------------------------------------------------------- **/
  /**
   * Registered before `/:id` so the literal segment is never swallowed by the
   * parameter route.
   */
  .get('/stats', requirePermission(P.ORDER_READ), async (c) => {
    const stats = await service.windowStats(c.get('db'), 30);
    const revenue = can(c.get('user'), P.ANALYTICS_READ) ? stats.revenue : null;
    return c.json({ data: { ...stats, revenue } });
  })

  /** --------------------------------------------------------------------------
  GET /api/admin/orders/calendar (order:read)
  Rental events between two dates, for the calendar view.
  -------------------------------------------------------------------------- **/
  .get(
    '/calendar',
    requirePermission(P.ORDER_READ),
    validate('query', CalendarQuerySchema),
    async (c) => {
      const { from, to } = c.req.valid('query');
      const entries = await service.calendarEntries(c.get('db'), from, to);
      return c.json({ data: entries.map(toCalendarEvent) });
    },
  )

  /** --------------------------------------------------------------------------
  GET /api/admin/orders/customers (order:read)
  Contact and billing details of past customers matching a search term.
  -------------------------------------------------------------------------- **/
  .get(
    '/customers',
    requirePermission(P.ORDER_READ),
    validate('query', CustomerSearchQuerySchema),
    async (c) => {
      const rows = await service.searchCustomers(c.get('db'), c.req.valid('query').q);
      const data = rows.map((row) => {
        const address = row.shippingAddress;
        const addressText = address
          ? `${address.line1 ?? ''}, ${address.postalCode ?? ''} ${address.city ?? ''}`
          : '';
        return {
          email: row.email,
          fullName: `${row.firstName ?? ''} ${row.lastName ?? ''}`.trim(),
          phone: row.phone,
          customerType: row.customerType,
          codiceFiscale: row.codiceFiscale,
          partitaIva: row.partitaIva,
          address: addressText,
        };
      });
      return c.json({ data });
    },
  )

  /* Manual-order endpoints: /customer-accounts must precede `/:id`. */
  .route('/', manualOrderRoutes)

  /** --------------------------------------------------------------------------
  GET /api/admin/orders/:id (order:read)
  One order with its items, addresses, totals and event timeline.
  -------------------------------------------------------------------------- **/
  .get(
    '/:id',
    requirePermission(P.ORDER_READ),
    validate('param', OrderIdParamSchema),
    async (c) => {
      const order = await service.getById(c.get('db'), c.req.valid('param').id);
      return c.json({ data: toOrderDetail(order) });
    },
  )

  /** --------------------------------------------------------------------------
  PATCH /api/admin/orders/:id (order:update)
  Edits the order's customer, addresses and notes.
  -------------------------------------------------------------------------- **/
  .patch(
    '/:id',
    requirePermission(P.ORDER_UPDATE),
    validate('param', OrderIdParamSchema),
    validate('json', AdminUpdateOrderSchema),
    async (c) => {
      const order = await service.update(c.get('db'), c.req.valid('param').id, c.req.valid('json'));
      return c.json({ data: toOrderDetail(order) });
    },
  )

  /** --------------------------------------------------------------------------
  POST /api/admin/orders/:id/status (order:update)
  Moves the order to a new status, with an optional note. Body `{ to, note?, deliveredOn? }`:
  `deliveredOn` (YYYY-MM-DD) only with to=delivered; a missed status needs a note.
  paid also needs payment:update, refunded order:refund, fulfilled order:fulfil.
  -------------------------------------------------------------------------- **/
  /**
   * Every mutation returns the whole refreshed detail, so the client's cache
   * story stays `order = updated` — no second GET, no partial merge, and the
   * newly written timeline entry arrives with the change that caused it.
   */
  .post(
    '/:id/status',
    requirePermission(P.ORDER_UPDATE),
    validate('param', OrderIdParamSchema),
    validate('json', OrderStatusTransitionSchema),
    async (c) => {
      const { to, note, deliveredOn } = c.req.valid('json');
      assertPermissions(c, orderMovePermissions(to));
      const order = await service.moveStatus(
        c.get('db'),
        c.req.valid('param').id,
        to,
        note ?? null,
        c.get('user'),
        { deliveredOn },
      );
      return c.json({ data: toOrderDetail(order) });
    },
  )

  /** --------------------------------------------------------------------------
  POST /api/admin/orders/:id/payment (payment:update)
  Moves the payment to a new status, with an optional note. Returns its number and payment status only.
  -------------------------------------------------------------------------- **/
  .post(
    '/:id/payment',
    requirePermission(P.PAYMENT_UPDATE),
    validate('param', OrderIdParamSchema),
    validate('json', PaymentStatusTransitionSchema),
    async (c) => {
      const { to, note } = c.req.valid('json');
      const order = await service.movePaymentStatus(
        c.get('db'),
        c.req.valid('param').id,
        to,
        note ?? null,
        c.get('user'),
      );
      return c.json({ data: { number: order.number, paymentStatus: order.paymentStatus } });
    },
  );

/** Read-only: there is nothing to authorise beyond looking. */
export const cartAdminRoutes = new Hono<AppEnv>()
  /** --------------------------------------------------------------------------
  GET /api/admin/carts (order:cart:read)
  Paged list of customer carts.
  -------------------------------------------------------------------------- **/
  .get(
    '/',
    requirePermission(P.ORDER_CART_READ),
    validate('query', AdminCartQuerySchema),
    async (c) => {
      const query = c.req.valid('query');
      const result = await service.listCarts(c.get('db'), query);
      const now = new Date();

      return c.json({
        data: result.rows.map((row) => toCartSummary(row, now)),
        meta: toPageMeta(query.page, query.perPage, result.total),
      });
    },
  )

  /** --------------------------------------------------------------------------
  GET /api/admin/carts/:id (order:cart:read)
  One cart with its items.
  -------------------------------------------------------------------------- **/
  .get(
    '/:id',
    requirePermission(P.ORDER_CART_READ),
    validate('param', CartIdParamSchema),
    async (c) => {
      const cart = await service.getCartById(c.get('db'), c.req.valid('param').id);
      return c.json({ data: toCartDetail(cart) });
    },
  );
