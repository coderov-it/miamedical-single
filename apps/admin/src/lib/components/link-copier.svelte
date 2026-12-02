<!-- A button that creates a link and becomes the box holding it. For a card or a page. -->
<script lang="ts">
  import CopyIcon from '@lucide/svelte/icons/copy';
  import { toast } from 'svelte-sonner';

  import BusyButton from '~/lib/components/busy-button.svelte';
  import CopyField from '~/lib/components/copy-field.svelte';
  import { errorMessage } from '~/lib/request';

  interface Props {
    /** The button, e.g. "Copy signing link". */
    action: string;
    /** The box, e.g. "Signing link". */
    label: string;
    create: () => Promise<string>;
  }

  let { action, label, create }: Props = $props();

  let url = $state<string | null>(null);
  let busy = $state(false);

  async function run() {
    busy = true;
    try {
      url = await create();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      busy = false;
    }
  }
</script>

{#if url}
  <CopyField value={url} {label} autoCopy />
{:else}
  <BusyButton variant="outline" size="sm" class="w-full" {busy} busyLabel={action} onclick={run}>
    <CopyIcon class="size-4" />
    {action}
  </BusyButton>
{/if}
