/** A new link to sign the contract; links sent before it keep working. */
import { api } from '#lib/api.ts';
import { unwrap } from '#lib/request.ts';

export async function contractSigningLink(id: string): Promise<string> {
  const { url } = await unwrap<{ url: string }>(
    await api.api.admin.contracts[':id']['signing-link'].$post({ param: { id } }),
  );
  return url;
}
