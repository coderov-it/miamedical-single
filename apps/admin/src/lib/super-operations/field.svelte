<!-- A label, a control, and the message at that control. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  import { Label } from '#lib/components/ui/label/index.js';

  import { fieldId, type FieldKey } from './form-values.ts';

  interface Props {
    name: FieldKey;
    label: string;
    error?: string;
    children: Snippet<[{ id: string; errorId: string | undefined }]>;
  }

  let { name, label, error, children }: Props = $props();

  const id = $derived(fieldId(name));
  const errorId = $derived(error ? `${id}-error` : undefined);
</script>

<div class="grid gap-1.5">
  <Label for={id}>{label}</Label>
  {@render children({ id, errorId })}
  {#if error}
    <p id={errorId} class="text-xs text-destructive" role="alert">{error}</p>
  {/if}
</div>
