import { P } from '@mia/permissions';
import { RentalQuerySchema, UuidSchema } from '@mia/validators';
import { Hono } from 'hono';
import * as v from 'valibot';

import { currentUser, requirePermission } from '../../shared/auth/guards.ts';
import type { AppEnv } from '../../shared/http/context.ts';
import { validate } from '../../shared/http/validate.ts';
import { toPageMeta } from '../products/mapper.ts';
import { toRentalSummary } from './mapper.ts';
import * as service from './service.ts';

const IdParam = v.object({ id: UuidSchema });

export const rentalAdminRoutes = new Hono<AppEnv>()
  /** --------------------------------------------------------------------------
  GET /api/admin/rentals (rental:read)
  Paged list of active and past rentals.
  -------------------------------------------------------------------------- **/
  .get('/', requirePermission(P.RENTAL_READ), validate('query', RentalQuerySchema), async (c) => {
    const query = c.req.valid('query');
    const result = await service.list(c.get('db'), query);
    return c.json({
      data: result.rows.map((row) => toRentalSummary(row, result.openExtensions.get(row.orderId))),
      meta: toPageMeta(query.page, query.perPage, result.total),
    });
  })
  /** --------------------------------------------------------------------------
  POST /api/admin/rentals/:id/reminder (rental:update)
  Emails the customer a return reminder for this rental.
  -------------------------------------------------------------------------- **/
  .post(
    '/:id/reminder',
    requirePermission(P.RENTAL_UPDATE),
    validate('param', IdParam),
    async (c) => {
      await service.sendReminder(c.get('db'), c.req.valid('param').id);
      return c.json({ data: { success: true } });
    },
  )
  /** --------------------------------------------------------------------------
  POST /api/admin/rentals/:id/contract (rental:update + contract:update)
  Re-sends the rental's contract to the customer.
  -------------------------------------------------------------------------- **/
  .post(
    '/:id/contract',
    requirePermission(P.RENTAL_UPDATE, P.CONTRACT_UPDATE),
    validate('param', IdParam),
    async (c) => {
      await service.resendContract(c.get('db'), c.req.valid('param').id);
      return c.json({ data: { success: true } });
    },
  )
  /** --------------------------------------------------------------------------
  POST /api/admin/rentals/:id/return (rental:update)
  Selects the rental for return: the order goes out for pickup.
  -------------------------------------------------------------------------- **/
  .post(
    '/:id/return',
    requirePermission(P.RENTAL_UPDATE),
    validate('param', IdParam),
    async (c) => {
      await service.startReturn(c.get('db'), c.req.valid('param').id, currentUser(c));
      return c.json({ data: { success: true } });
    },
  )
  /** --------------------------------------------------------------------------
  POST /api/admin/rentals/:id/finish (rental:update)
  The equipment is back: units go to the return check, the customer is sent the end-of-rental document.
  -------------------------------------------------------------------------- **/
  .post(
    '/:id/finish',
    requirePermission(P.RENTAL_UPDATE),
    validate('param', IdParam),
    async (c) => {
      const user = currentUser(c);
      await service.finish(c.get('db'), c.req.valid('param').id, user);
      return c.json({ data: { success: true } });
    },
  );
