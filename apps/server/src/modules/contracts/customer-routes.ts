import { Hono } from 'hono';
import * as v from 'valibot';

import { currentCustomer, requireCustomer } from '../../shared/auth/guards.ts';
import type { AppEnv } from '../../shared/http/context.ts';
import { notFound } from '../../shared/http/errors.ts';
import { validate } from '../../shared/http/validate.ts';
import * as repo from './customer-repo.ts';
import { toCustomerContract } from './mapper.ts';
import { signedContractPdf } from './pdf.ts';

const NumberParamSchema = v.object({ number: v.pipe(v.string(), v.regex(/^CTR-\d{4}-\d{6,}$/)) });

export const contractCustomerRoutes = new Hono<AppEnv>()
  /** --------------------------------------------------------------------------
  GET /api/customer/contracts (customer)
  The customer's own signed contracts, newest first.
  -------------------------------------------------------------------------- **/
  .get('/', requireCustomer, async (c) => {
    const rows = await repo.listOwnSigned(c.get('db'), currentCustomer(c).id);
    return c.json({ data: rows.map(toCustomerContract) });
  })

  /** --------------------------------------------------------------------------
  GET /api/customer/contracts/:number/pdf (customer)
  One of the customer's own signed contracts as a PDF; 404 for anyone else's.
  -------------------------------------------------------------------------- **/
  .get('/:number/pdf', requireCustomer, validate('param', NumberParamSchema), async (c) => {
    const { number } = c.req.valid('param');
    const contract = await repo.findOwnSigned(c.get('db'), currentCustomer(c).id, number);
    if (!contract) throw notFound('Contract');

    const pdf = await signedContractPdf(contract);
    return c.body(new Uint8Array(pdf), 200, {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename="${contract.number}.pdf"`,
      'cache-control': 'private, no-store',
    });
  });
