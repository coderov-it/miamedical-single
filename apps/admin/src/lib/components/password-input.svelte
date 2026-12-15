<script lang="ts">
  import EyeIcon from '@lucide/svelte/icons/eye';
  import EyeOffIcon from '@lucide/svelte/icons/eye-off';
  import type { ComponentProps } from 'svelte';
  import * as InputGroup from '#lib/components/ui/input-group/index.js';
  import { t } from '#lib/ui-text/index.ts';

  /** A password input with an accessible, independent visibility toggle. */
  let {
    ref = $bindable(null),
    value = $bindable(),
    ...props
  }: Omit<ComponentProps<typeof InputGroup.Input>, 'type' | 'files'> = $props();

  let visible = $state(false);
  const toggleLabel = $derived.by(() => {
    if (visible) return t('auth.hidePassword');
    return t('auth.showPassword');
  });
</script>

<InputGroup.Root class="h-10">
  <InputGroup.Input bind:ref bind:value type={visible ? 'text' : 'password'} {...props} />
  <InputGroup.Addon align="inline-end">
    <InputGroup.Button
      type="button"
      size="icon-sm"
      aria-label={toggleLabel}
      aria-pressed={visible}
      onclick={() => (visible = !visible)}
    >
      {#if visible}
        <EyeOffIcon />
      {:else}
        <EyeIcon />
      {/if}
    </InputGroup.Button>
  </InputGroup.Addon>
</InputGroup.Root>
