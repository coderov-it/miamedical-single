/** The two ways an operator hands the end-of-rental document over. Shared by the rental row and the order card. */
import { api } from '~/lib/api';
import { unwrap } from '~/lib/request';

export async function sendTermination(orderId: string): Promise<void> {
  await unwrap(
    await api.api.admin.rentals[':id'].termination.send.$post({ param: { id: orderId } }),
  );
}

export async function copyTerminationLink(orderId: string): Promise<void> {
  const { url } = await unwrap<{ url: string }>(
    await api.api.admin.rentals[':id'].termination['signing-link'].$post({
      param: { id: orderId },
    }),
  );
  await navigator.clipboard.writeText(url);
}
