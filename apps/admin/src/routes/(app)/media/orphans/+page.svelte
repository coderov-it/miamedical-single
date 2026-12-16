<!--
  Stored media no row references any more: one dry-run check per load or
  Refresh click. Listing the bucket and loading every reference is the
  expensive part, so there is no polling here. With media:delete the rows can
  be selected and deleted; the server re-checks every key before removing it.
-->
<script lang="ts">
  import { P } from '@mia/permissions';
  import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
  import ImageOffIcon from '@lucide/svelte/icons/image-off';
  import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Empty from '#lib/components/ui/empty/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import { api } from '#lib/api.ts';
  import PageHeader from '#lib/components/page-header.svelte';
  import { formatDateTime } from '#lib/format.ts';
  import OrphansDeleteConfirm from '#lib/media/orphans-delete-confirm.svelte';
  import OrphansTable from '#lib/media/orphans-table.svelte';
  import OrphansToolbar from '#lib/media/orphans-toolbar.svelte';
  import {
    buildDeleteRequests,
    mergeDeleteResults,
    pruneSelection,
    selectAllKeys,
    selectedBytes,
    selectionState,
    toggleKey,
    type MediaOrphanDeleteResult,
    type MediaOrphanReport,
  } from '#lib/media-orphans.ts';
  import { ApiError, errorMessage, unwrap } from '#lib/request.ts';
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
  const canDelete = $derived(session.can(P.MEDIA_DELETE));
  const orphans = $derived(data?.orphans ?? []);

  let chosen = $state<ReadonlySet<string>>(new Set());
  // A refresh drops keys that are no longer listed.
  const selected = $derived(pruneSelection(chosen, orphans));
  let hint = $state<string | null>(null);
  let confirming = $state(false);
  let deleting = $state(false);
  let result = $state<MediaOrphanDeleteResult | null>(null);
  let deleteError = $state<string | null>(null);

  const selection = $derived(selectionState(selected, orphans));
  const bytes = $derived(selectedBytes(selected, orphans));

  /** Any selection change clears the "select at least one file" hint. */
  function choose(next: ReadonlySet<string>) {
    chosen = next;
    hint = null;
  }

  function toggleAll() {
    choose(selection === 'all' ? new Set() : selectAllKeys(orphans));
  }

  function askDelete() {
    result = null;
    deleteError = null;
    if (selected.size === 0) {
      hint = t('media.selectFirst');
      return;
    }
    if (data?.skipped === 'no_references') {
      hint = t('media.skippedNoReferences');
      return;
    }
    hint = null;
    confirming = true;
  }

  function deleteErrorText(error: unknown): string {
    if (error instanceof ApiError && error.code === 'no_references')
      return t('media.errNoReferences');
    if (error instanceof ApiError && error.code === 'breaker') return t('media.errBreaker');
    if (error instanceof ApiError && error.status === 503) return t('media.errStorage');
    return errorMessage(error) || t('media.deleteFailed');
  }

  async function runDelete() {
    confirming = false;
    deleting = true;
    const force = data?.skipped === 'breaker';
    try {
      const parts: MediaOrphanDeleteResult[] = [];
      for (const json of buildDeleteRequests(selected, force)) {
        parts.push(
          await unwrap<MediaOrphanDeleteResult>(await api.api.media.orphans.delete.$post({ json })),
        );
      }
      result = mergeDeleteResults(parts);
    } catch (error) {
      deleteError = deleteErrorText(error);
    } finally {
      deleting = false;
      report.refresh();
    }
  }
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

      {#if canDelete && orphans.length > 0}
        <OrphansToolbar
          count={selected.size}
          {bytes}
          busy={deleting}
          {hint}
          onSelectAll={() => choose(selectAllKeys(orphans))}
          onSelectNone={() => choose(new Set())}
          onDelete={askDelete}
        />
      {/if}

      {#if result}
        <div class="rounded-md border bg-card p-3 text-sm" role="status">
          <p class="font-medium">
            {t('media.resultSummary', {
              deleted: result.deleted.length,
              kept: result.kept.length,
              failed: result.failed.length,
            })}
          </p>
          {#if result.kept.length > 0}
            <p class="mt-1 text-muted-foreground">{t('media.resultKept')}</p>
          {/if}
        </div>
      {/if}
      {#if deleteError}
        <p class="text-sm text-destructive" role="alert">{deleteError}</p>
      {/if}

      {#if orphans.length === 0}
        <Empty.Root class="border bg-card">
          <Empty.Header>
            <Empty.Media variant="icon"><ImageOffIcon /></Empty.Media>
            <Empty.Title>{t('media.emptyTitle')}</Empty.Title>
            <Empty.Description>{t('media.emptyDescription')}</Empty.Description>
          </Empty.Header>
        </Empty.Root>
      {:else}
        <OrphansTable
          {orphans}
          selected={canDelete ? selected : null}
          {selection}
          onToggle={(key) => choose(toggleKey(selected, key))}
          onToggleAll={toggleAll}
        />
      {/if}
    </div>
  {/if}
</section>

<OrphansDeleteConfirm
  open={confirming}
  count={selected.size}
  {bytes}
  breaker={data?.skipped === 'breaker'}
  onClose={() => (confirming = false)}
  onConfirm={runDelete}
/>
