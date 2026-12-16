<!-- Deleting stored files cannot be undone, so it states the count and size first. -->
<script lang="ts">
  import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';

  import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
  import { formatBytes } from '#lib/format.ts';
  import { t, tn } from '#lib/ui-text/index.ts';

  interface Props {
    open: boolean;
    count: number;
    bytes: number;
    /** The last listing hit the breaker, so confirming sends `force`. */
    breaker: boolean;
    onClose: () => void;
    onConfirm: () => void;
  }

  let { open, count, bytes, breaker, onClose, onConfirm }: Props = $props();
</script>

<AlertDialog.Root {open} onOpenChange={(next) => !next && onClose()}>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>{tn('media.confirmTitle', count)}</AlertDialog.Title>
      <AlertDialog.Description>
        {t('media.confirmDescription', { size: formatBytes(bytes) })}
      </AlertDialog.Description>
    </AlertDialog.Header>
    {#if breaker}
      <div class="flex items-start gap-3 rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
        <CircleAlertIcon class="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p class="text-sm">{t('media.skippedBreaker')} {t('media.confirmBreaker')}</p>
      </div>
    {/if}
    <AlertDialog.Footer>
      <AlertDialog.Cancel variant="outline">{t('common.cancel')}</AlertDialog.Cancel>
      <AlertDialog.Action variant="destructive" onclick={onConfirm}>
        {t('media.confirmAction')}
      </AlertDialog.Action>
    </AlertDialog.Footer>
  </AlertDialog.Content>
</AlertDialog.Root>
