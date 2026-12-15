<!-- The end-of-rental document of an order that came back: where it stands, and the two ways to hand it over. -->
<script lang="ts">
  import { P } from '@mia/permissions';
  import type { InferResponseType } from 'hono/client';
  import { toast } from 'svelte-sonner';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import { api } from '#lib/api.ts';
  import BusyButton from '#lib/components/busy-button.svelte';
  import LinkCopier from '#lib/components/link-copier.svelte';
  import { formatDateTime } from '#lib/format.ts';
  import type { OrderDetail } from '#lib/orders/types.ts';
  import { sendTermination, terminationSigningLink } from '#lib/rentals/termination.ts';
  import { errorMessage, unwrap } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';

  interface Props {
    order: OrderDetail;
    /** The order's timeline gained an entry. */
    onChanged: () => void;
  }

  let { order, onChanged }: Props = $props();

  type Termination = InferResponseType<
    (typeof api.api.admin.rentals)[':id']['termination']['$get'],
    200
  >['data'];

  /* Keyed on the status too: the document appears with the move to `received`. */
  const document = new Resource(
    () => ({ id: order.id, status: order.status }),
    async ({ id }, signal) =>
      unwrap<Termination>(
        await api.api.admin.rentals[':id'].termination.$get(
          { param: { id } },
          { init: { signal } },
        ),
      ),
    { enabled: () => session.can(P.RENTAL_READ) },
  );

  const pdfUrl = $derived(
    api.api.admin.rentals[':id'].termination.pdf.$url({ param: { id: order.id } }).toString(),
  );
  const row = $derived(document.data ?? null);
  const stateLine = $derived.by(() => {
    if (row?.signedAt)
      return t('rentals.terminationSignedOn', { date: formatDateTime(row.signedAt) });
    if (row?.sentAt) return t('rentals.terminationSentOn', { date: formatDateTime(row.sentAt) });
    return t('rentals.terminationNotSent');
  });

  let sending = $state(false);

  async function send() {
    sending = true;
    try {
      await sendTermination(order.id);
      toast.success(t('rentals.toastTerminationSent', { number: order.number }));
      document.refresh();
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      sending = false;
    }
  }

  /** The first link of an order that came back before this existed also writes the document. */
  async function createLink() {
    const url = await terminationSigningLink(order.id);
    if (!row) document.refresh();
    return url;
  }
</script>

<Card.Root class="gap-0 py-0">
  <div class="border-b px-4 py-2.5 text-sm font-medium">{t('rentals.terminationTitle')}</div>
  <div class="space-y-2 p-4 text-sm">
    {#if document.loading && !document.data}
      <Skeleton class="h-5 w-40" />
    {:else if document.error}
      <p class="text-destructive" role="alert">{document.error}</p>
      <Button variant="outline" size="sm" onclick={() => document.refresh()}>
        {t('common.retry')}
      </Button>
    {:else}
      {#if row}
        <p class="font-mono text-xs text-muted-foreground">{row.number}</p>
      {/if}
      <p class={row?.signedAt ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-400'}>
        {stateLine}
      </p>
      {#if row}
        <Button href={pdfUrl} target="_blank" variant="outline" size="sm" class="w-full">
          {t('rentals.openTermination')}
        </Button>
      {/if}
      {#if !row?.signedAt && session.can(P.RENTAL_UPDATE)}
        <BusyButton
          variant="outline"
          size="sm"
          class="w-full"
          busy={sending}
          busyLabel={t('rentals.sendTermination')}
          onclick={send}
        >
          {t('rentals.sendTermination')}
        </BusyButton>
        {#key order.id}
          <LinkCopier
            action={t('rentals.copyTerminationLink')}
            label={t('rentals.terminationLink')}
            create={createLink}
          />
        {/key}
      {/if}
    {/if}
  </div>
</Card.Root>
