import type { Database } from '@mia/db';
import type { ContractData } from '@mia/templates';

import type { MailAttachment } from '../../infra/mail/index.ts';
import * as notifications from '../notifications/mail.ts';
import { insertContractEvent } from '../orders/repo.ts';
import { signedContractPdf } from './pdf.ts';
import { asContractLanguage } from './render.ts';
import * as repo from './repo.ts';
import type { ContractDetailRow } from './repo.ts';

/**
 * The customer's receipt for a signature, with the signed contract as a PDF. Every
 * way of signing calls this after its transaction commits. It reads the stored row,
 * so the attachment is what was saved. Never throws: nothing here can unsign.
 *
 *   normal     row → HTML → PDF → email + CTR-2026-001025.pdf
 *   PDF fails  row → email without attachment, timeline note
 */
export async function sendSignedReceipt(db: Database, contractId: string): Promise<void> {
  try {
    const contract = await repo.findById(db, contractId);
    if (!contract) return;
    const data = contract.contractData as unknown as ContractData;
    const pdf = await signedPdf(db, contract);
    await notifications.sendContractSigned(
      {
        email: data.customer.email,
        customerName: data.customer.fullName,
        contractNumber: contract.number,
        orderNumber: contract.orderNumber,
        language: asContractLanguage(contract.language),
        pdf,
      },
      { db, orderId: contract.orderId },
    );
  } catch (error) {
    console.error(`[contracts] receipt for contract ${contractId} failed:`, error);
  }
}

async function signedPdf(
  db: Database,
  contract: ContractDetailRow,
): Promise<MailAttachment | null> {
  try {
    const content = await signedContractPdf(contract);
    return { filename: `${contract.number}.pdf`, contentType: 'application/pdf', content };
  } catch (error) {
    console.error(`[contracts] PDF of ${contract.number} failed:`, error);
    if (contract.orderId) {
      await insertContractEvent(db, {
        orderId: contract.orderId,
        fromValue: null,
        toValue: 'signed',
        note: `The PDF of ${contract.number} could not be created: the confirmation email has no attachment.`,
      }).catch((cause: unknown) => console.error('[contracts] PDF failure not recorded:', cause));
    }
    return null;
  }
}
