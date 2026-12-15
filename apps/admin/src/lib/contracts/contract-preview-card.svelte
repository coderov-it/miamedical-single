<!-- The contract as the customer sees it, with open in a new tab and print. -->
<script lang="ts">
  import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
  import PrinterIcon from '@lucide/svelte/icons/printer';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import { apiUrl } from '#lib/api.ts';
  import { t } from '#lib/ui-text/index.ts';

  /** The whole contract, not its id: an action replaces it, and the preview follows. */
  let { contract }: { contract: { id: string } } = $props();

  let previewHtml = $state<string | null>(null);
  let previewError = $state<string | null>(null);
  let previewFrame = $state<HTMLIFrameElement | null>(null);

  /*
    The preview is fetched with credentials and rendered via `srcdoc` rather than
    pointing the iframe at the API: a bare iframe `src` carries no error handling
    and, depending on cookie SameSite, sometimes no session either. Fetching also
    hands us the HTML for "open in new tab" and printing. Re-runs whenever the
    contract is replaced by an action, so a fresh signature shows up in it.
  */
  $effect(() => {
    const { id } = contract;
    const controller = new AbortController();
    previewError = null;
    fetch(apiUrl(`/api/admin/contracts/${id}/preview`), {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(t('contracts.previewLoadFailedStatus', { status: r.status }));
        previewHtml = await r.text();
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        previewError = err instanceof Error ? err.message : t('contracts.previewLoadFailed');
      });
    return () => controller.abort();
  });

  function openPreviewTab() {
    if (!previewHtml) return;
    const url = URL.createObjectURL(new Blob([previewHtml], { type: 'text/html' }));
    window.open(url, '_blank', 'noopener');
    // The new tab has the document by now; the URL itself can go.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  /** The browser's print dialog on the contract alone — "Save as PDF" lives there. */
  function printContract() {
    previewFrame?.contentWindow?.print();
  }
</script>

<Card.Root class="gap-0 overflow-hidden py-0">
  <div class="flex items-center justify-between gap-2 border-b px-4 py-2.5">
    <span class="text-sm font-medium">{t('contracts.previewTitle')}</span>
    <div class="flex items-center gap-1">
      <Button variant="ghost" size="sm" disabled={!previewHtml} onclick={openPreviewTab}>
        <ExternalLinkIcon class="size-4" />
        {t('contracts.openInNewTab')}
      </Button>
      <Button variant="ghost" size="sm" disabled={!previewHtml} onclick={printContract}>
        <PrinterIcon class="size-4" />
        {t('contracts.printPdf')}
      </Button>
    </div>
  </div>
  {#if previewHtml}
    <iframe
      bind:this={previewFrame}
      srcdoc={previewHtml}
      title={t('contracts.previewTitle')}
      class="h-[600px] w-full border-0 bg-white"
    ></iframe>
  {:else if previewError}
    <div class="flex h-40 items-center justify-center p-4 text-sm text-muted-foreground">
      {previewError}
    </div>
  {:else}
    <div class="p-4"><Skeleton class="h-[600px] w-full" /></div>
  {/if}
</Card.Root>
