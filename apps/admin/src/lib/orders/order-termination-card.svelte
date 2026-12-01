<!-- The end-of-rental document of an order that came back: where it stands, and the two ways to hand it over. -->
<script lang="ts">
  import { P } from '@mia/permissions';
  import type { InferResponseType } from 'hono/client';
  import { toast } from 'svelte-sonner';

  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import { api } from '~/lib/api';
  import BusyButton from '~/lib/components/busy-button.svelte';
  import { formatDateTime } from '~/lib/format';
  import type { OrderDetail } from '~/lib/orders/types';
  import { copyTerminationLink, sendTermination } from '~/lib/rentals/termination';
  import { errorMessage, unwrap } from '~/lib/request';
  import { Resource } from '~/lib/resource.svelte';
  import { session } from '~/lib/session.svelte';
  import { t } from '~/lib/ui-text';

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

  let busy = $state<'send' | 'copy' | null>(null);

  async function act(kind: 'send' | 'copy', work: () => Promise<void>, done: string) {
    busy = kind;
    try {
      await work();
      toast.success(done);
      document.refresh();
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      busy = null;
    }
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
          busy={busy === 'send'}
          busyLabel={t('rentals.sendTermination')}
          onclick={() =>
            act(
              'send',
              () => sendTermination(order.id),
              t('rentals.toastTerminationSent', { number: order.number }),
            )}
        >
          {t('rentals.sendTermination')}
        </BusyButton>
        <BusyButton
          variant="outline"
          size="sm"
          class="w-full"
          busy={busy === 'copy'}
          busyLabel={t('rentals.copyTerminationLink')}
          onclick={() =>
            act('copy', () => copyTerminationLink(order.id), t('rentals.toastLinkCopied'))}
        >
          {t('rentals.copyTerminationLink')}
        </BusyButton>
      {/if}
    {/if}
  </div>
</Card.Root>
