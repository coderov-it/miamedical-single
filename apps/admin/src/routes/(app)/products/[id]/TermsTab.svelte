<script lang="ts">
  import { termsStatusLabel } from '@mia/i18n';
  import { P } from '@mia/permissions';
  import { untrack } from 'svelte';
  import { toast } from 'svelte-sonner';

  import { Badge } from '#lib/components/ui/badge/index.js';
  import { Checkbox } from '#lib/components/ui/checkbox/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import { cn } from '#lib/utils.js';
  import { api } from '#lib/api.ts';
  import { errorMessage, unwrap } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { routes } from '#lib/routes.ts';
  import { session } from '#lib/session.svelte.ts';
  import { uiLang } from '#lib/ui-lang.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';
  import type { AdminProduct, AdminTerms, TabProps } from './shared';
  import { sameAsSaved } from './shared';
  import TabPanel from './tab-panel.svelte';

  let { product, onSaved, dirty }: TabProps = $props();

  const SECTION = 'terms';

  let selected = $state<string[]>(untrack(() => [...product.termsIds]));
  let saved = $state<string[]>(untrack(() => [...product.termsIds]));

  let seededFor = $state(untrack(() => product.id));

  /** Back to what the server last returned — drops this tab's unsaved edits. */
  function discard() {
    selected = [...product.termsIds];
    saved = [...product.termsIds];
  }

  $effect(() => {
    if (product.id === seededFor) return;
    seededFor = product.id;
    discard();
  });

  const isDirty = $derived(!sameAsSaved(selected, saved));
  $effect(() => dirty.set(SECTION, isDirty));

  const documents = new Resource(
    () => null,
    async (_key, signal) =>
      unwrap<AdminTerms[]>(await api.api.admin.terms.$get(undefined, { init: { signal } })),
    { enabled: () => session.can(P.TERMS_READ) },
  );

  const canUpdate = $derived(session.can(P.PRODUCT_UPDATE));

  let saving = $state(false);
  let error = $state<string | null>(null);

  function toggle(id: string) {
    // Append rather than splice-in-place: selection order *is* display order,
    // so a newly ticked document belongs at the end.
    selected = selected.includes(id) ? selected.filter((entry) => entry !== id) : [...selected, id];
  }

  async function save() {
    saving = true;
    error = null;

    try {
      const updated = await unwrap<AdminProduct>(
        await api.api.admin.products[':id'].terms.$put({
          param: { id: product.id },
          json: selected.map((termsId, position) => ({ termsId, position })),
        }),
      );
      selected = [...updated.termsIds];
      saved = [...updated.termsIds];
      dirty.clear(SECTION);
      onSaved(updated);
      toast.success(t('products.termsSaved'));
    } catch (err) {
      error = errorMessage(err);
    } finally {
      saving = false;
    }
  }
</script>

<TabPanel
  title={t('products.termsTitle')}
  description={t('products.termsDescription')}
  dirty={isDirty}
  {saving}
  error={error ?? documents.error}
  onSave={save}
  onDiscard={discard}
  disabledReason={canUpdate ? undefined : t('products.needUpdatePermission')}
>
  <div class="max-w-2xl space-y-2">
    {#if !documents.data}
      {#each { length: 3 } as _, row (row)}
        <Skeleton class="h-14 w-full" />
      {/each}
    {:else if documents.data.length === 0}
      <p class="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        {t('products.termsEmpty')}
        <a href={routes.terms} class="underline underline-offset-4">
          {t('products.termsEmptyLink')}
        </a>
      </p>
    {:else}
      {#each documents.data as doc (doc.id)}
        {@const checked = selected.includes(doc.id)}
        <Label
          class={cn(
            'flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors',
            checked ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
          )}
        >
          <Checkbox {checked} onCheckedChange={() => toggle(doc.id)} disabled={!canUpdate} />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium">
              {doc.translations.it?.title ?? doc.code}
            </span>
            <span class="text-xs text-muted-foreground">
              {t('products.termsVersion', {
                version: doc.version,
                status: termsStatusLabel(doc.status, uiLang.current),
              })}
            </span>
          </span>
          {#if doc.status !== 'published'}
            <!-- Linkable, but flagged: a draft document is not something a
                 customer can be asked to accept at checkout. -->
            <Badge variant="outline" class="border-amber-500/40 text-amber-600 dark:text-amber-400">
              {t('products.termsNotPublished')}
            </Badge>
          {/if}
        </Label>
      {/each}
    {/if}
  </div>
</TabPanel>
