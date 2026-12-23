<!-- The second column: every action, grouped. Narrow, it turns into one horizontal scroller. -->
<script lang="ts">
  import { SUPER_OPERATIONS, type SuperOperationCode } from '@mia/validators';

  import { t } from '#lib/ui-text/index.ts';
  import { cn } from '#lib/utils.js';

  import { ACTIONS } from './actions.ts';

  interface Props {
    current: SuperOperationCode;
    onSelect: (operation: SuperOperationCode) => void;
  }

  let { current, onSelect }: Props = $props();

  const groups = [
    { labelKey: 'superOps.groupCustomers', prefix: 'customer.' },
    { labelKey: 'superOps.groupOrders', prefix: 'order.' },
  ] as const;
</script>

<nav
  aria-label={t('superOps.actionsLabel')}
  class="flex min-w-0 gap-1 overflow-x-auto border-b bg-card p-2 @2xl:flex-col @2xl:overflow-visible @2xl:border-r @2xl:border-b-0 @2xl:px-2.5 @2xl:py-4"
>
  {#each groups as group (group.prefix)}
    <p class="hidden px-2.5 pt-3 pb-1 text-xs text-muted-foreground first:pt-0 @2xl:block">
      {t(group.labelKey)}
    </p>
    {#each SUPER_OPERATIONS.filter((code) => code.startsWith(group.prefix)) as code (code)}
      <button
        type="button"
        aria-current={code === current ? 'true' : undefined}
        class={cn(
          'shrink-0 rounded-lg px-2.5 py-1.5 text-left text-sm whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 @2xl:whitespace-normal',
          code === current && 'bg-muted font-medium',
        )}
        onclick={() => onSelect(code)}
      >
        {t(ACTIONS[code].labelKey)}
      </button>
    {/each}
  {/each}
</nav>
