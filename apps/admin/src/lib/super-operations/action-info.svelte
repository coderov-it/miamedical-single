<!-- What the chosen action does and what to do; inline beside the form and in the drawer. -->
<script lang="ts">
  import type { SuperOperationCode } from '@mia/validators';

  import { t } from '#lib/ui-text/index.ts';

  import { ACTIONS } from './actions.ts';

  let { operation }: { operation: SuperOperationCode } = $props();

  const action = $derived(ACTIONS[operation]);
</script>

<div class="grid gap-4 text-sm break-words text-muted-foreground">
  <section class="grid gap-1">
    <h2 class="text-xs font-medium text-foreground">{t('superOps.infoWhat')}</h2>
    <p>{t(action.whatKey)}</p>
  </section>
  <section class="grid gap-1">
    <h2 class="text-xs font-medium text-foreground">{t('superOps.infoSteps')}</h2>
    <ol class="grid list-decimal gap-1.5 pl-4">
      {#each action.stepKeys as key (key)}
        <li>{t(key)}</li>
      {/each}
    </ol>
  </section>
</div>
