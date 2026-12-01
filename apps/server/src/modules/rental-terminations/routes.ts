import { P } from '@mia/permissions';
import { SigningTokenQuerySchema, SignContractSchema, UuidSchema } from '@mia/validators';
import { Hono } from 'hono';
import * as v from 'valibot';

import { currentUser, requirePermission } from '../../shared/auth/guards.ts';
import type { AppEnv } from '../../shared/http/context.ts';
import { notFound } from '../../shared/http/errors.ts';
import { clientIp } from '../../shared/http/rate-limit.ts';
import { validate } from '../../shared/http/validate.ts';
import { contractPdf } from '../contracts/pdf.ts';
import { renderTermination } from './document.ts';
import { toTermination } from './mapper.ts';
import * as service from './service.ts';
import * as signing from './signing.ts';

/** `:id` is the order's. */
const IdParam = v.object({ id: UuidSchema });

export const terminationAdminRoutes = new Hono<AppEnv>()
  /** --------------------------------------------------------------------------
  GET /api/admin/rentals/:id/termination (rental:read)
  The order's end-of-rental document, or null before the rental is finished.
  -------------------------------------------------------------------------- **/
  .get(
    '/:id/termination',
    requirePermission(P.RENTAL_READ),
    validate('param', IdParam),
    async (c) => {
      const row = await service.findByOrder(c.get('db'), c.req.valid('param').id);
      return c.json({ data: row ? toTermination(row) : null });
    },
  )
  /** --------------------------------------------------------------------------
  GET /api/admin/rentals/:id/termination/pdf (rental:read)
  The end-of-rental document as a PDF, signed or not.
  -------------------------------------------------------------------------- **/
  .get(
    '/:id/termination/pdf',
    requirePermission(P.RENTAL_READ),
    validate('param', IdParam),
    async (c) => {
      const row = await service.findByOrder(c.get('db'), c.req.valid('param').id);
      if (!row) throw notFound('End-of-rental document');
      const pdf = await contractPdf(renderTermination(row));
      return c.body(new Uint8Array(pdf), 200, {
        'content-type': 'application/pdf',
        'content-disposition': `inline; filename="${row.number}.pdf"`,
        'cache-control': 'private, no-store',
      });
    },
  )
  /** --------------------------------------------------------------------------
  POST /api/admin/rentals/:id/termination/send (rental:update)
  Emails the customer the end-of-rental document to sign.
  -------------------------------------------------------------------------- **/
  .post(
    '/:id/termination/send',
    requirePermission(P.RENTAL_UPDATE),
    validate('param', IdParam),
    async (c) => {
      await service.send(c.get('db'), c.req.valid('param').id, currentUser(c).id);
      return c.json({ data: { success: true } });
    },
  )
  /** --------------------------------------------------------------------------
  POST /api/admin/rentals/:id/termination/signing-link (rental:update)
  A signing link to hand over by any channel; earlier links keep working.
  -------------------------------------------------------------------------- **/
  .post(
    '/:id/termination/signing-link',
    requirePermission(P.RENTAL_UPDATE),
    validate('param', IdParam),
    async (c) => {
      const url = await service.signingLink(c.get('db'), c.req.valid('param').id);
      return c.json({ data: { url } });
    },
  );

export const terminationPublicRoutes = new Hono<AppEnv>()
  /** --------------------------------------------------------------------------
  GET /api/rental-terminations/sign (public, signing token)
  The end-of-rental document behind a signing link; marks it viewed, spends nothing.
  -------------------------------------------------------------------------- **/
  .get('/sign', validate('query', SigningTokenQuerySchema), async (c) => {
    const { row, html } = await signing.load(c.get('db'), c.req.valid('query').token);
    const { orderNumber } = row.documentData as { orderNumber: string };
    return c.json({ data: { contract: { number: row.number, orderNumber }, html } });
  })

  /** --------------------------------------------------------------------------
  POST /api/rental-terminations/sign (public, signing token)
  Signs the end-of-rental document once and emails the signed PDF.
  -------------------------------------------------------------------------- **/
  .post(
    '/sign',
    validate('query', SigningTokenQuerySchema),
    validate('json', SignContractSchema),
    async (c) => {
      const row = await signing.sign(c.get('db'), c.req.valid('query').token, {
        imageDataUrl: c.req.valid('json').signatureDataUrl,
        ipAddress: clientIp(c) ?? 'unknown',
        userAgent: c.req.header('user-agent') ?? 'unknown',
      });
      return c.json({ data: toTermination(row) });
    },
  );
