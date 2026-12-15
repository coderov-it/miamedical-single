<!--
  A link to hand over: the whole address in a read-only box, beside a Copy button. A
  click or right-click selects it all, so the mouse works where the clipboard is refused.
  Every link an operator copies goes through this; never call the clipboard directly.
-->
<script lang="ts">
  import CheckIcon from '@lucide/svelte/icons/check';
  import CopyIcon from '@lucide/svelte/icons/copy';
  import LinkIcon from '@lucide/svelte/icons/link';
  import { onMount } from 'svelte';

  import * as InputGroup from '#lib/components/ui/input-group/index.js';
  import { cn } from '#lib/utils.js';
  import { copyField } from '#lib/clipboard.ts';
  import { t } from '#lib/ui-text/index.ts';

  interface Props {
    value: string;
    label: string;
    /** Copy as soon as it appears: the operator's click already asked for it. */
    autoCopy?: boolean;
  }

  let { value, label, autoCopy = false }: Props = $props();

  const id = $props.id();
  let input = $state<HTMLInputElement | null>(null);
  let result = $state<'copied' | 'refused' | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function copy() {
    if (!input) return;
    clearTimeout(timer);
    const copied = await copyField(input);
    result = copied ? 'copied' : 'refused';
    if (copied) timer = setTimeout(() => (result = null), 2500);
  }

  /* A drag across part of the link keeps that part. */
  function selectAll(event: { currentTarget: HTMLInputElement }) {
    const field = event.currentTarget;
    if (field.selectionStart === field.selectionEnd) field.select();
  }

  onMount(() => {
    if (autoCopy) void copy();
    return () => clearTimeout(timer);
  });
</script>

<div class="space-y-1.5">
  <label for={id} class="block text-xs font-medium text-muted-foreground">{label}</label>
  <InputGroup.Root class="h-10">
    <InputGroup.Addon><LinkIcon class="size-4" /></InputGroup.Addon>
    <InputGroup.Input
      bind:ref={input}
      {id}
      readonly
      {value}
      class="min-w-0 font-mono text-xs"
      onfocus={(event) => event.currentTarget.select()}
      onclick={selectAll}
      oncontextmenu={(event) => event.currentTarget.select()}
    />
    <InputGroup.Addon align="inline-end">
      <InputGroup.Button
        variant="secondary"
        class={cn('h-7 px-2.5', result === 'copied' && 'text-emerald-600 dark:text-emerald-400')}
        onclick={() => void copy()}
      >
        {#if result === 'copied'}
          <CheckIcon />
          {t('common.copied')}
        {:else}
          <CopyIcon />
          {t('common.copy')}
        {/if}
      </InputGroup.Button>
    </InputGroup.Addon>
  </InputGroup.Root>
  <p class="text-xs text-amber-600 empty:hidden dark:text-amber-400" aria-live="polite">
    {#if result === 'refused'}{t('common.copyRefused')}{/if}
  </p>
</div>
