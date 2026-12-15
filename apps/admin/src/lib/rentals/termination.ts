/** The two ways an operator hands the end-of-rental document over. Shared by the rental row and the order card. */
import { api } from '#lib/api.ts';
import { unwrap } from '#lib/request.ts';

export async function sendTermination(orderId: string): Promise<void> {
  await unwrap(
    await api.api.admin.rentals[':id'].termination.send.$post({ param: { id: orderId } }),
  );
}

export async function terminationSigningLink(orderId: string): Promise<string> {
  const { url } = await unwrap<{ url: string }>(
    await api.api.admin.rentals[':id'].termination['signing-link'].$post({
      param: { id: orderId },
    }),
  );
  return url;
}
