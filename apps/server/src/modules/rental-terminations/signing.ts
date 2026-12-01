import type { Database } from '@mia/db';
import type { TerminationData } from '@mia/templates';

import { conflict, httpError, notFound } from '../../shared/http/errors.ts';
import { accountForOrder } from '../contracts/issue.ts';
import { contractPdf } from '../contracts/pdf.ts';
import { asContractLanguage } from '../contracts/render.ts';
import { hashToken, signingRefusal } from '../contracts/token.ts';
import * as notifications from '../notifications/mail.ts';
import { emit, emitToAdmins } from '../notifications/write.ts';
import { insertContractEvent } from '../orders/repo.ts';
import { renderTermination } from './document.ts';
import * as repo from './repo.ts';
import type { TerminationRow } from './repo.ts';

/**
 * The customer's side. Opening the link never spends it; the signature is written
 * once (`signed_at IS NULL`), so a second link, tab or click gets 409.
 */

async function findUsable(db: Database, rawToken: string): Promise<TerminationRow> {
  const hash = hashToken(rawToken);
  const row = await repo.findByLink(db, hash);
  const link = row?.signingLinks.find((candidate) => candidate.hash === hash);
  if (!row || !link) throw notFound('Signing token');
  const refusal = signingRefusal(
    { consumedAt: null, expiresAt: new Date(link.expiresAt) },
    row.signedAt ? 'signed' : 'sent',
    new Date(),
  );
  if (refusal === 'signed') throw conflict('The end-of-rental document is already signed.');
  if (refusal) throw httpError(410, 'This signing link has expired.');
  return row;
}

export async function load(
  db: Database,
  rawToken: string,
): Promise<{ row: TerminationRow; html: string }> {
  const row = await findUsable(db, rawToken);
  await repo.markViewed(db, row.id);
  return { row, html: renderTermination(row) };
}

export async function sign(
  db: Database,
  rawToken: string,
  signature: { imageDataUrl: string; ipAddress: string; userAgent: string },
): Promise<TerminationRow> {
  const row = await findUsable(db, rawToken);
  const data = row.documentData as unknown as TerminationData;
  const accountId = await accountForOrder(db, row.orderId);
  const signedAt = new Date();

  await db.transaction(async (tx) => {
    const signed = await repo.signOnce(tx, row.id, { signedAt, signatureData: { ...signature } });
    if (!signed) throw conflict('The end-of-rental document is already signed.');

    const payload = {
      contractNumber: row.number,
      orderNumber: data.orderNumber,
      customerName: data.customer.fullName,
    };
    const { orderId } = row;
    await emitToAdmins(tx, { type: 'contract.signed', orderId, data: payload });
    if (accountId) {
      await emit(tx, {
        audience: 'customer',
        customerAccountId: accountId,
        type: 'contract.signed',
        orderId,
        data: payload,
      });
    }
    await insertContractEvent(tx, {
      orderId,
      fromValue: 'sent',
      toValue: 'signed',
      note: `End-of-rental document ${row.number} signed by the customer.`,
    });
  });

  const signedRow = { ...row, signedAt, signatureData: { ...signature } };
  await sendReceipt(db, signedRow, data);
  return signedRow;
}

/** After commit, and a failure never unsigns: no PDF means the email goes without one. */
async function sendReceipt(db: Database, row: TerminationRow, data: TerminationData) {
  const content = await contractPdf(renderTermination(row)).catch((error: unknown) => {
    console.error(`[rental-terminations] PDF of ${row.number} failed:`, error);
    return null;
  });
  const pdf = content && {
    filename: `${row.number}.pdf`,
    contentType: 'application/pdf',
    content,
  };
  await notifications.sendTerminationSigned(
    {
      email: data.customer.email,
      customerName: data.customer.fullName,
      orderNumber: data.orderNumber,
      language: asContractLanguage(row.language),
      pdf,
    },
    { db, orderId: row.orderId },
  );
}
