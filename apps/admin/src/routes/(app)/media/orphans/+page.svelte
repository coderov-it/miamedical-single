<!--
  Stored media no row references any more, read-only: one dry-run check per
  load or Refresh click. Listing the bucket and loading every reference is
  the expensive part, so there is no polling here — deleting stays the
  hourly sweep's job on the server that owns the bucket.
-->
<script lang="ts">
  import { P } from '@mia/permissions';
  import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
  import FileIcon from '@lucide/svelte/icons/file';
  import ImageOffIcon from '@lucide/svelte/icons/image-off';
  import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import * as Empty from '#lib/components/ui/empty/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import { api, mediaUrl } from '#lib/api.ts';
  import PageHeader from '#lib/components/page-header.svelte';
  import { formatBytes, formatDateTime, relativeTime } from '#lib/format.ts';
  import { isImageKey, type MediaOrphanReport } from '#lib/media-orphans.ts';
  import { unwrap } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t, tn } from '#lib/ui-text/index.ts';

  const report = new Resource(
    () => null,
    async (_key, signal) =>
      unwrap<MediaOrphanReport>(await api.api.media.orphans.$get(undefined, { init: { signal } })),
    { enabled: () => session.can(P.MEDIA_READ) },
  );

  const data = $derived(report.data);
  const modeText = $derived(
    data?.mode === 'delete' ? t('media.modeDelete') : t('media.modeReport'),
  );
  const checkedAt = $derived.by(() => {
    if (!data) return '';
    return t('media.checkedAt', { when: formatDateTime(data.checkedAt) });
  });
</script>

<section class="admin-page">
  <PageHeader
    eyebrow={t('nav.settings')}
    title={t('media.title')}
    description={t('media.description')}
  >
    {#snippet actions()}
      <Button variant="outline" size="sm" onclick={() => report.refresh()}>
        <RefreshCwIcon />
        {t('media.refresh')}
      </Button>
    {/snippet}
  </PageHeader>

  {#if report.error && !report.hasData}
    <div
      class="flex flex-col items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-4"
    >
      <p class="text-sm text-destructive">{report.error}</p>
      <Button variant="outline" size="sm" onclick={() => report.refresh()}>
        {t('common.retry')}
      </Button>
    </div>
  {:else if data === undefined}
    <Skeleton class="h-64 w-full" />
  {:else}
    <div class="relative space-y-4">
      <div class="h-0.5">
        {#if report.loading}<div class="admin-loading-bar"></div>{/if}
      </div>

      <div>
        <p class="text-sm font-medium">
          {tn('media.orphanCount', data.orphans.length)} ·
          {tn('media.scannedCount', data.scanned)}
        </p>
        <p class="mt-1 text-sm text-muted-foreground">{checkedAt} · {modeText}</p>
      </div>

      {#if data.skipped === 'breaker'}
        <div
          class="flex items-start gap-3 rounded-md border border-amber-500/30 bg-amber-500/5 p-4"
        >
          <CircleAlertIcon class="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p class="text-sm">{t('media.skippedBreaker')}</p>
        </div>
      {:else if data.skipped === 'no_references'}
        <div
          class="flex items-start gap-3 rounded-md border border-amber-500/30 bg-amber-500/5 p-4"
        >
          <CircleAlertIcon class="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p class="text-sm">{t('media.skippedNoReferences')}</p>
        </div>
      {/if}

      {#if data.orphans.length === 0}
        <Empty.Root class="border bg-card">
          <Empty.Header>
            <Empty.Media variant="icon"><ImageOffIcon /></Empty.Media>
            <Empty.Title>{t('media.emptyTitle')}</Empty.Title>
            <Empty.Description>{t('media.emptyDescription')}</Empty.Description>
          </Empty.Header>
        </Empty.Root>
      {:else}
        <Card.Root class="gap-0 overflow-hidden py-0">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>{t('media.colFile')}</Table.Head>
                <Table.Head>{t('media.colModified')}</Table.Head>
                <Table.Head>{t('media.colSize')}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each data.orphans as orphan (orphan.key)}
                <Table.Row>
                  <Table.Cell>
                    <div class="flex min-w-0 items-center gap-3">
                      <div
                        class="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted"
                      >
                        {#if isImageKey(orphan.key)}
                          <img
                            src={mediaUrl(orphan.key)}
                            alt=""
                            loading="lazy"
                            class="size-full object-cover"
                          />
                        {:else}
                          <FileIcon class="size-5 text-muted-foreground" />
                        {/if}
                      </div>
                      <span class="min-w-0 font-mono text-xs break-all">{orphan.key}</span>
                    </div>
                  </Table.Cell>
                  <Table.Cell class="whitespace-nowrap">
                    <span>{relativeTime(orphan.lastModified)}</span>
                    <span class="block text-xs text-muted-foreground">
                      {formatDateTime(orphan.lastModified)}
                    </span>
                  </Table.Cell>
                  <Table.Cell class="whitespace-nowrap">{formatBytes(orphan.size)}</Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </Card.Root>
      {/if}
    </div>
  {/if}
</section>
