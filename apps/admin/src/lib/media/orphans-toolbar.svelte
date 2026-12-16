<!-- Selection actions for the unused-media list: select all/none, the live count, delete. -->
<script lang="ts">
  import Trash2Icon from '@lucide/svelte/icons/trash-2';

  import BusyButton from '#lib/components/busy-button.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { formatBytes } from '#lib/format.ts';
  import { t, tn } from '#lib/ui-text/index.ts';

  interface Props {
    count: number;
    bytes: number;
    busy: boolean;
    /** Inline message next to the delete button, e.g. "select at least one file". */
    hint: string | null;
    onSelectAll: () => void;
    onSelectNone: () => void;
    onDelete: () => void;
  }

  let { count, bytes, busy, hint, onSelectAll, onSelectNone, onDelete }: Props = $props();
</script>

<div class="flex flex-wrap items-center gap-2">
  <Button variant="outline" size="sm" onclick={onSelectAll}>{t('media.selectAll')}</Button>
  <Button variant="outline" size="sm" onclick={onSelectNone}>{t('media.selectNone')}</Button>
  <p class="px-1 text-sm text-muted-foreground" aria-live="polite">
    {tn('media.selectedCount', count, { size: formatBytes(bytes) })}
  </p>
  <div class="ml-auto flex flex-wrap items-center gap-3">
    {#if hint}
      <p class="text-sm text-destructive" role="alert">{hint}</p>
    {/if}
    <BusyButton
      variant="destructive"
      size="sm"
      {busy}
      busyLabel={t('media.deleting')}
      onclick={onDelete}
    >
      <Trash2Icon />
      {t('media.deleteSelected')}
    </BusyButton>
  </div>
</div>
