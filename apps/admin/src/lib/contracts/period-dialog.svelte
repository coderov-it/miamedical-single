<!-- A new rental period for an unsigned contract, which is then sent again. Mounted only while open. -->
<script lang="ts">
  import { toast } from 'svelte-sonner';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Dialog from '#lib/components/ui/dialog/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { api } from '#lib/api.ts';
  import BusyButton from '#lib/components/busy-button.svelte';
  import { errorMessage, unwrap } from '#lib/request.ts';
  import { t } from '#lib/ui-text/index.ts';

  interface Props {
    contract: { id: string; number: string };
    onClose: () => void;
    onDone: () => void;
  }

  let { contract, onClose, onDone }: Props = $props();

  let from = $state('');
  let to = $state('');
  let busy = $state(false);

  async function submit() {
    busy = true;
    try {
      await unwrap(
        await api.api.admin.contracts[':id']['update-period'].$post({
          param: { id: contract.id },
          json: { from, to },
        }),
      );
      toast.success(t('contracts.toastPeriodUpdated', { number: contract.number }));
      onClose();
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      busy = false;
    }
  }
</script>

<Dialog.Root open onOpenChange={(next) => !next && onClose()}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{t('contracts.periodTitle')}</Dialog.Title>
      <Dialog.Description>
        {t('contracts.periodDescription', { number: contract.number })}
      </Dialog.Description>
    </Dialog.Header>
    <form
      class="grid gap-4 py-2"
      onsubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div class="grid gap-1.5">
        <label for="period-from" class="text-sm font-medium">{t('contracts.periodFrom')}</label>
        <Input id="period-from" type="date" bind:value={from} required />
      </div>
      <div class="grid gap-1.5">
        <label for="period-to" class="text-sm font-medium">{t('contracts.periodTo')}</label>
        <Input id="period-to" type="date" bind:value={to} required />
      </div>
      <Dialog.Footer>
        <Button type="button" variant="destructive" onclick={onClose}>
          {t('common.cancel')}
        </Button>
        <BusyButton type="submit" {busy} busyLabel={t('contracts.periodSending')}>
          {t('contracts.periodSubmit')}
        </BusyButton>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
