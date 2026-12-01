import type { Database } from '@mia/db';
import { and, desc, eq, isNotNull } from '@mia/db';
import { orders } from '@mia/db/schema';

import { addressLine } from '../contracts/draft.ts';
import type { CustomerAccountRow } from '../customer-auth/types.ts';
import type { OrderPrefillDto } from './dto.ts';

/**
 * What the checkout fills in for a signed-in customer.
 *
 *   profile            name, email, phone
 *   last order         customer type and its fiscal identifiers; name and phone
 *                      where the profile has none
 *   last delivery      address, as the one free-text block the checkout asks for
 *
 * CONFIRMED orders only. An unverified one was matched by email alone, so it may
 * hold a stranger's codice fiscale, which must never land in this customer's order.
 */
type LastOrder = Pick<
  typeof orders.$inferSelect,
  'firstName' | 'lastName' | 'phone' | 'customerType' | 'codiceFiscale' | 'partitaIva'
>;

export async function findLastDetails(
  db: Database,
  customerAccountId: string,
): Promise<{ order: LastOrder | undefined; address: Record<string, unknown> | null }> {
  const own = and(
    eq(orders.customerAccountId, customerAccountId),
    eq(orders.customerLinkStatus, 'confirmed'),
  );
  const newest = [desc(orders.placedAt), desc(orders.id)];

  const [details, delivered] = await Promise.all([
    db
      .select({
        firstName: orders.firstName,
        lastName: orders.lastName,
        phone: orders.phone,
        customerType: orders.customerType,
        codiceFiscale: orders.codiceFiscale,
        partitaIva: orders.partitaIva,
      })
      .from(orders)
      .where(and(own, isNotNull(orders.customerType)))
      .orderBy(...newest)
      .limit(1),
    db
      .select({ address: orders.shippingAddress })
      .from(orders)
      .where(and(own, isNotNull(orders.shippingAddress)))
      .orderBy(...newest)
      .limit(1),
  ]);

  const address = (delivered[0]?.address ?? null) as Record<string, unknown> | null;
  return { order: details[0], address };
}

export function toOrderPrefill(
  account: Pick<CustomerAccountRow, 'email' | 'firstName' | 'lastName' | 'phone'>,
  last: Awaited<ReturnType<typeof findLastDetails>>,
): OrderPrefillDto {
  const { order } = last;
  return {
    firstName: account.firstName || order?.firstName || '',
    lastName: account.lastName || order?.lastName || '',
    email: account.email,
    phone: account.phone || order?.phone || '',
    customerType: order?.customerType ?? null,
    codiceFiscale: order?.codiceFiscale ?? '',
    partitaIva: order?.partitaIva ?? '',
    address: addressLine(last.address),
  };
}
