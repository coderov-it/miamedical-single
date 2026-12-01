import type { Database, DatabaseWriter } from '@mia/db';
import type { TerminationData } from '@mia/templates';

import { romeToday } from '../../shared/day-range.ts';
import { conflict, httpError, notFound } from '../../shared/http/errors.ts';
import { asContractLanguage } from '../contracts/render.ts';
import { generateToken, tokenExpiry } from '../contracts/token.ts';
import * as links from '../notifications/links.ts';
import * as notifications from '../notifications/mail.ts';
import { insertContractEvent } from '../orders/repo.ts';
import { draftTermination } from './document.ts';
import * as repo from './repo.ts';
import type { TerminationRow } from './repo.ts';

/**
 * The operator's side of the end-of-rental document: issued when the order is
 * received, sent, or handed over as a link. Signing is in `signing.ts`; the whole
 * walk is docs/code/rental-terminations.md.
 */

/** The statuses in which the aids are back, so there is something to sign for. */
const RETURNED = ['received', 'fulfilled'];

/** Inside the transaction that moves the order to `received`. */
export async function issueInTx(tx: DatabaseWriter, orderId: string): Promise<void> {
  const source = await repo.findSource(tx, orderId);
  if (!source) throw notFound('Order');
  const draft = draftTermination(source, romeToday());
  await repo.insertOnce(tx, {
    orderId,
    number: draft.number,
    language: draft.language,
    documentData: draft.data as unknown as Record<string, unknown>,
  });
}

/** The order's document; written now for an order that came back before this existed. */
async function open(db: Database, orderId: string): Promise<TerminationRow> {
  const existing = await repo.findByOrderId(db, orderId);
  if (existing?.signedAt) throw conflict('The end-of-rental document is already signed.');
  if (existing) return existing;

  const source = await repo.findSource(db, orderId);
  if (!source) throw notFound('Order');
  if (!RETURNED.includes(source.order.status)) {
    throw conflict(`Mark the rental as finished first. This order is ${source.order.status}.`);
  }
  await issueInTx(db, orderId);
  const created = await repo.findByOrderId(db, orderId);
  if (!created) throw notFound('End-of-rental document');
  return created;
}

async function mintLink(db: Database, id: string): Promise<string> {
  const token = generateToken();
  await repo.addLink(db, id, { hash: token.hash, expiresAt: tokenExpiry().toISOString() });
  return token.raw;
}

async function email(db: Database, row: TerminationRow, actorAdminUserId: string | null) {
  const data = row.documentData as unknown as TerminationData;
  const mail = await notifications.sendTerminationReady(
    {
      email: data.customer.email,
      customerName: data.customer.fullName,
      orderNumber: data.orderNumber,
      signingToken: await mintLink(db, row.id),
      language: asContractLanguage(row.language),
    },
    { db, orderId: row.orderId },
  );
  if (!mail.sent) return mail;
  await repo.markSent(db, row.id);
  await insertContractEvent(db, {
    orderId: row.orderId,
    fromValue: null,
    toValue: 'sent',
    note: `End-of-rental document ${row.number} sent to ${data.customer.email} for signing.`,
    actorAdminUserId,
  });
  return mail;
}

/**
 * After the move to `received` committed. Never throws: the return is a fact, and a
 * failed email is on the timeline for the operator to resend.
 */
export async function sendAfterReturn(
  db: Database,
  orderId: string,
  actorAdminUserId: string | null,
): Promise<void> {
  try {
    const row = await repo.findByOrderId(db, orderId);
    if (row && !row.signedAt) await email(db, row, actorAdminUserId);
  } catch (error) {
    console.error(`[rental-terminations] email for order ${orderId} failed:`, error);
  }
}

/** The operator asked for exactly this, so a failed send is their answer. */
export async function send(db: Database, orderId: string, actorId: string): Promise<void> {
  const mail = await email(db, await open(db, orderId), actorId);
  if (mail.sent) return;
  throw httpError(502, `The email could not be sent: ${mail.error}`, 'mail_failed');
}

export async function signingLink(db: Database, orderId: string): Promise<string> {
  const row = await open(db, orderId);
  return links.terminationSigningUrl(await mintLink(db, row.id), asContractLanguage(row.language));
}

export function findByOrder(db: Database, orderId: string): Promise<TerminationRow | undefined> {
  return repo.findByOrderId(db, orderId);
}
