import type { TerminationData } from '@mia/templates';
import { rentalTermination } from '@mia/templates';

import { romeToday } from '../../shared/day-range.ts';
import { addressLine, rentalItems } from '../contracts/draft.ts';
import { asContractLanguage } from '../contracts/render.ts';
import { resolveVariant } from '../contracts/variant.ts';
import type { TerminationRow } from './repo.ts';
import type { findSource } from './repo.ts';

type Source = NonNullable<Awaited<ReturnType<typeof findSource>>>;

/** The row written when an order comes back. Pure: what it says is tested. */
export function draftTermination(source: Source, returnedOn: string) {
  const { order } = source;
  /* Orders that predate the customer-type question read as tourist, as contracts do. */
  const customerType = order.customerType ?? 'tourist';
  const number = `FIN-${order.number}`;
  const data: TerminationData = {
    number,
    orderNumber: order.number,
    contractNumbers: source.contractNumbers,
    customer: {
      fullName: `${order.firstName ?? ''} ${order.lastName ?? ''}`.trim(),
      email: order.email,
      phone: order.phone ?? '',
      address: addressLine(order.shippingAddress),
      codiceFiscale: order.codiceFiscale,
      partitaIva: order.partitaIva,
      codiceUnivoco: null,
      customerType,
    },
    items: rentalItems(source.items).map(({ productTitle, quantity, startDate, endDate }) => ({
      productTitle,
      quantity,
      startDate,
      endDate,
    })),
    returnedOn,
  };
  return { number, language: resolveVariant(customerType, false).language, data };
}

/** The document, with the drawn signature and its Rome date once it is signed. */
export function renderTermination(
  row: Pick<TerminationRow, 'language' | 'documentData' | 'signedAt' | 'signatureData'>,
): string {
  const data = row.documentData as unknown as TerminationData;
  const { imageDataUrl } = (row.signatureData ?? {}) as { imageDataUrl?: string };
  const language = asContractLanguage(row.language);
  if (!row.signedAt || !imageDataUrl) return rentalTermination(language, data);
  const signature = { imageDataUrl, signedAt: romeToday(row.signedAt) };
  return rentalTermination(language, { ...data, signature });
}
