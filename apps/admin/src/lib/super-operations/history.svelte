<!-- What superusers did, newest first. Every entry starts closed; several may be open. -->
<script lang="ts">
  import { api } from '#lib/api.ts';
  import Pager from '#lib/components/pager.svelte';
  import * as Accordion from '#lib/components/ui/accordion/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import { formatDateTime, orDash } from '#lib/format.ts';
  import { unwrapFull } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { routes } from '#lib/routes.ts';
  import { t } from '#lib/ui-text/index.ts';

  import { ACTIONS } from './actions.ts';
  import HistoryTable from './history-table.svelte';
  import type { HistoryPage } from './types.ts';

  let page = $state(1);
  let openIds = $state<string[]>([]);

  const history = new Resource(
    () => page,
    async (current, signal) =>
      unwrapFull<HistoryPage>(
        await api.api.admin['super-operations'].history.$get(
          { query: { page: String(current), perPage: '20' } },
          { init: { signal } },
        ),
      ),
  );
</script>

<h1 class="px-5 pt-5 pb-2 text-xl font-semibold">{t('superOps.history')}</h1>

{#if history.error}
  <div class="flex flex-wrap items-center justify-between gap-2 px-5 pb-4">
    <p class="text-destructive" role="alert">{history.error}</p>
    <Button variant="outline" size="sm" onclick={() => history.refresh()}>
      {t('common.retry')}
    </Button>
  </div>
{/if}

{#if history.data}
  <Accordion.Root type="multiple" bind:value={openIds} class="border-t px-5">
    {#each history.data.data as entry (entry.id)}
      <Accordion.Item value={entry.id}>
        <Accordion.Trigger level={2}>
          <span class="min-w-0 flex-1">
            <span class="block break-words">
              {t(ACTIONS[entry.operation].labelKey)}: {entry.targetLabel}
            </span>
            <span class="block text-xs font-normal break-words text-muted-foreground">
              {orDash(entry.actorEmail)} · {formatDateTime(entry.createdAt)}
            </span>
          </span>
        </Accordion.Trigger>
        <Accordion.Content class="grid gap-3">
          <p class="break-words whitespace-pre-line">{entry.reason}</p>
          <HistoryTable before={entry.before} after={entry.after} />
          {#if entry.orderId}
            <a
              class="text-primary underline-offset-4 hover:underline"
              href={routes.orderDetail(entry.orderId)}
            >
              {t('superOps.openOrder')}
            </a>
          {/if}
        </Accordion.Content>
      </Accordion.Item>
    {/each}
  </Accordion.Root>
  <Pager meta={history.data.meta} onPage={(next) => (page = next)} busy={history.loading} />
{:else if history.loading}
  <div class="grid gap-2 px-5 pb-5" aria-label={t('common.loading')}>
    <Skeleton class="h-10" />
    <Skeleton class="h-10" />
    <Skeleton class="h-10" />
  </div>
{/if}
