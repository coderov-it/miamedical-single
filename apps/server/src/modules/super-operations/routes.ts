/** HTTP edge only: validate, delegate. Superuser only, every route. */

import {
  SuperOperationHistorySchema,
  SuperOperationOptionsSchema,
  SuperOperationSchema,
} from '@mia/validators';
import { Hono } from 'hono';

import { currentUser, requireSuperuser } from '../../shared/auth/guards.ts';
import type { AppEnv } from '../../shared/http/context.ts';
import { validate } from '../../shared/http/validate.ts';
import { toPageMeta } from '../products/mapper.ts';
import { findCustomers } from './customer-options.ts';
import * as history from './history-repo.ts';
import { findOrders } from './order-options.ts';
import * as service from './service.ts';

export const superOperationAdminRoutes = new Hono<AppEnv>()
  /** --------------------------------------------------------------------------
  GET /api/admin/super-operations/customers (superuser)
  Accounts the chosen operation can work on, newest first, at most 20.
  -------------------------------------------------------------------------- **/
  .get(
    '/customers',
    requireSuperuser,
    validate('query', SuperOperationOptionsSchema),
    async (c) => {
      const { q, operation } = c.req.valid('query');
      return c.json({ data: await findCustomers(c.get('db'), q, operation) });
    },
  )
  /** --------------------------------------------------------------------------
  GET /api/admin/super-operations/orders (superuser)
  Orders the chosen operation can work on, newest first, at most 20.
  -------------------------------------------------------------------------- **/
  .get('/orders', requireSuperuser, validate('query', SuperOperationOptionsSchema), async (c) => {
    const { q, operation } = c.req.valid('query');
    return c.json({ data: await findOrders(c.get('db'), q, operation) });
  })
  /** --------------------------------------------------------------------------
  POST /api/admin/super-operations (superuser)
  Runs one operation and records it. Returns the history row's id.
  -------------------------------------------------------------------------- **/
  .post('/', requireSuperuser, validate('json', SuperOperationSchema), async (c) => {
    const id = await service.run(c.get('db'), c.req.valid('json'), currentUser(c));
    return c.json({ data: { id } });
  })
  /** --------------------------------------------------------------------------
  GET /api/admin/super-operations/history (superuser)
  Every operation run, newest first, with the values before and after.
  -------------------------------------------------------------------------- **/
  .get('/history', requireSuperuser, validate('query', SuperOperationHistorySchema), async (c) => {
    const query = c.req.valid('query');
    const { rows, total } = await history.findPage(c.get('db'), query);
    const data = rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
    return c.json({ data, meta: toPageMeta(query.page, query.perPage, total) });
  });
