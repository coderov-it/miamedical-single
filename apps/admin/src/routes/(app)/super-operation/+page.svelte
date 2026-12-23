<!--
  Superuser only (see ROUTE_ACCESS). Actions down the left, the chosen action's
  form beside them; History swaps the form out and keeps what was typed. The
  info panel sits right of the form, or in a drawer when there is no room.
-->
<script lang="ts">
  import type { SuperOperationCode } from '@mia/validators';

  import { Button } from '#lib/components/ui/button/index.js';
  import ActionInfo from '#lib/super-operations/action-info.svelte';
  import ActionList from '#lib/super-operations/action-list.svelte';
  import History from '#lib/super-operations/history.svelte';
  import InfoControl from '#lib/super-operations/info-control.svelte';
  import { InfoPanel } from '#lib/super-operations/info-panel.svelte.ts';
  import OperationForm from '#lib/super-operations/operation-form.svelte';
  import { t } from '#lib/ui-text/index.ts';

  let operation = $state<SuperOperationCode>('customer.create');
  let showHistory = $state(false);
  const info = new InfoPanel();

  function select(next: SuperOperationCode) {
    operation = next;
    showHistory = false;
  }
</script>

<!-- Pulled out of the shell's padding so the action column sits flush beside the sidebar. -->
<div class="@container -mx-4 -my-6 sm:-mx-6 lg:-mx-8" bind:clientWidth={info.width}>
  <div
    class="grid min-h-[calc(100svh-3.5rem)] grid-cols-[minmax(0,1fr)] content-start @2xl:grid-cols-[14rem_minmax(0,1fr)] @2xl:content-stretch"
  >
    <ActionList current={operation} onSelect={select} />

    <div class="flex min-w-0 items-start">
      <div class="w-xl max-w-full shrink-0 p-4 @2xl:p-6">
        <div class="mb-3 flex flex-wrap justify-end gap-2">
          <InfoControl panel={info} {operation} available={!showHistory} />
          <Button
            variant="outline"
            aria-pressed={showHistory}
            onclick={() => (showHistory = !showHistory)}
          >
            {showHistory ? t('superOps.backToForm') : t('superOps.history')}
          </Button>
        </div>

        <div class="rounded-xl border bg-card p-5 shadow-md" hidden={showHistory}>
          {#key operation}
            <OperationForm {operation} />
          {/key}
        </div>
        {#if showHistory}
          <div class="overflow-hidden rounded-xl border bg-card">
            <History />
          </div>
        {/if}
      </div>

      {#if !showHistory && info.inline && info.shown}
        <!-- Top padding lines it up with the form card, under the button row. -->
        <aside class="max-w-sm min-w-0 flex-1 pt-18 pr-6 pb-6" aria-label={t('superOps.infoLabel')}>
          <ActionInfo {operation} />
        </aside>
      {/if}
    </div>
  </div>
</div>
