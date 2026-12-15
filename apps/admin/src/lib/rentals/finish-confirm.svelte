<!-- Finishing cannot be undone and emails the customer, so it says so first. -->
<script lang="ts">
  import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
  import { t } from '#lib/ui-text/index.ts';

  interface Props {
    orderNumber: string | null;
    onClose: () => void;
    onConfirm: () => void;
  }

  let { orderNumber, onClose, onConfirm }: Props = $props();
</script>

<AlertDialog.Root open={orderNumber !== null} onOpenChange={(next) => !next && onClose()}>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>
        {t('rentals.finishTitle', { number: orderNumber ?? '' })}
      </AlertDialog.Title>
      <AlertDialog.Description>{t('rentals.finishDescription')}</AlertDialog.Description>
    </AlertDialog.Header>
    <AlertDialog.Footer>
      <AlertDialog.Cancel variant="outline">{t('common.back')}</AlertDialog.Cancel>
      <AlertDialog.Action onclick={onConfirm}>{t('rentals.markFinished')}</AlertDialog.Action>
    </AlertDialog.Footer>
  </AlertDialog.Content>
</AlertDialog.Root>
