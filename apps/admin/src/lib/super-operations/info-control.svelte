<!--
  The info icon button, which shows or hides the panel, and the drawer it opens
  when the page is too narrow for the inline panel.
-->
<script lang="ts">
  import InfoIcon from '@lucide/svelte/icons/info';
  import type { SuperOperationCode } from '@mia/validators';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Sheet from '#lib/components/ui/sheet/index.js';
  import { IsMobile } from '#lib/hooks/is-mobile.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';
  import { cn } from '#lib/utils.js';

  import ActionInfo from './action-info.svelte';
  import { ACTIONS } from './actions.ts';
  import InfoOffIcon from './info-off-icon.svelte';
  import type { InfoPanel } from './info-panel.svelte.ts';

  interface Props {
    panel: InfoPanel;
    operation: SuperOperationCode;
    /** False where there is nothing to explain (the History view). */
    available: boolean;
  }

  let { panel, operation, available }: Props = $props();

  const phone = new IsMobile();
  const drawerAllowed = $derived(available && !panel.inline);
  let button = $state<HTMLElement | null>(null);

  const label = $derived(
    panel.inline && panel.shown ? t('superOps.hideInfo') : t('superOps.showInfo'),
  );

  function press() {
    if (panel.inline) panel.toggleShown();
    else void panel.openDrawer();
  }

  /* The window grew while the drawer was open: drop it, and its history entry. */
  $effect(() => {
    if (!drawerAllowed && panel.drawerOpen) panel.closeDrawer();
  });

  $effect(() => {
    if (!panel.drawerOpen) panel.drawerClosed();
  });
</script>

{#if available}
  <Button
    bind:ref={button}
    variant="outline"
    size="icon"
    aria-label={label}
    title={label}
    aria-expanded={panel.inline ? panel.shown : panel.drawerOpen}
    aria-haspopup={panel.inline ? undefined : 'dialog'}
    onclick={press}
  >
    <!-- Crossed out only where the panel has been hidden; a drawer is simply closed. -->
    {#if panel.inline && !panel.shown}
      <InfoOffIcon class="size-5" />
    {:else}
      <InfoIcon class="size-5" />
    {/if}
  </Button>
{/if}

<Sheet.Root
  bind:open={
    () => drawerAllowed && panel.drawerOpen,
    (open) => {
      if (!open) panel.closeDrawer();
    }
  }
>
  <Sheet.Content
    side="left"
    class={cn(
      'gap-0 overflow-y-auto',
      phone.current && 'data-[side=left]:w-full data-[side=left]:sm:max-w-none',
    )}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      button?.focus();
    }}
  >
    <Sheet.Header class="pr-12">
      <Sheet.Title>{t(ACTIONS[operation].labelKey)}</Sheet.Title>
    </Sheet.Header>
    <div class="px-4 pb-6">
      <ActionInfo {operation} />
    </div>
  </Sheet.Content>
</Sheet.Root>
