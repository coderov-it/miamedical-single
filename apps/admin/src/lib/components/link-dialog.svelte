<!-- A link just created from a row's menu, shown to copy. Open while there is a `url`. -->
<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import CopyField from '~/lib/components/copy-field.svelte';

  interface Props {
    /** What the link belongs to: the contract's or the order's number. */
    number: string;
    label: string;
    url: string | null;
    onClose: () => void;
  }

  let { number, label, url, onClose }: Props = $props();
</script>

<Dialog.Root open={url !== null} onOpenChange={(next) => !next && onClose()}>
  <Dialog.Content class="sm:max-w-lg">
    <Dialog.Header>
      <Dialog.Title class="font-mono">{number}</Dialog.Title>
    </Dialog.Header>
    {#if url}
      <CopyField value={url} {label} autoCopy />
    {/if}
  </Dialog.Content>
</Dialog.Root>
