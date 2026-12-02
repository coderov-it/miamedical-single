<!--
  The product editor shell.

  Three things it does that the old page did not:

  1. The open tab lives in `?tab=`, so a refresh, a Back, and a link shared with
     a colleague all land on the same panel.
  2. Panels stay mounted. Switching tabs no longer discards what you typed —
     which was a real data-loss bug, not a papercut.
  3. Each tab reports its own dirty state, shown as a dot on the strip and
     guarded on the way *out of the page* by <UnsavedChangesGuard>.

  Saves stay per-tab. The API is per-tab too (`PATCH /products/:id`, then a PUT
  per collection), so one "Save everything" button would be several requests
  pretending to be one transaction — and a partial failure would leave the
  screen lying about what got through.
-->
<script lang="ts">
  import { t, tn } from '~/lib/ui-text';
  import { P } from '@mia/permissions';
  import { perUnitLabel, productStatusLabel } from '@mia/i18n';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import WandSparklesIcon from '@lucide/svelte/icons/wand-sparkles';
  import { toast } from 'svelte-sonner';

  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { env } from '$env/dynamic/public';

  import * as AlertDialog from '$lib/components/ui/alert-dialog/index.js';
  import { Badge } from '$lib/components/ui/badge/index.js';
  import { Button, buttonVariants } from '$lib/components/ui/button/index.js';
  import { cn } from '$lib/utils.js';
  import { api } from '~/lib/api';
  import LanguageSwitcher from '~/lib/components/language-switcher.svelte';
  import PageHeader from '~/lib/components/page-header.svelte';
  import UnsavedChangesGuard from '~/lib/components/unsaved-changes-guard.svelte';
  import { provideContentLang } from '~/lib/content-lang.svelte';
  import { DirtyState } from '~/lib/dirty.svelte';
  import { formatMoney, relativeTime } from '~/lib/format';
  import { errorMessage, unwrap } from '~/lib/request';
  import { Resource } from '~/lib/resource.svelte';
  import { routes } from '~/lib/routes';
  import { session } from '~/lib/session.svelte';
  import { uiLang } from '~/lib/ui-lang.svelte';
  import TranslationProgress from '~/lib/components/translation-progress.svelte';
  import TranslateDialog from '~/lib/components/translate-dialog.svelte';
  import ResourceView from '~/lib/components/resource-view.svelte';
  import BusyLabel from '~/lib/components/busy-label.svelte';
  import ProductStatusControl from '~/lib/components/product-status-control.svelte';
  import {
    autoTranslate,
    type PlanField,
    progressFromStates,
    type TargetLanguageCode,
  } from '~/lib/i18n';
  import AddonsTab from './AddonsTab.svelte';
  import BasicsTab from './BasicsTab.svelte';
  import DescriptionTab from './DescriptionTab.svelte';
  import FaqsTab from './FaqsTab.svelte';
  import MediaTab from './MediaTab.svelte';
  import PricingTab from './PricingTab.svelte';
  import QuestionsTab from './QuestionsTab.svelte';
  import type { AdminCategory, AdminProduct } from './shared';
  import SpecsTab from './SpecsTab.svelte';
  import { PRODUCT_TABS, parseTab, tabLabel } from './tabs';
  import TermsTab from './TermsTab.svelte';
  import StockHistoryPanel from '~/lib/products/stock-history/stock-history-panel.svelte';
  import { buildPlanFields } from './translation-fields';
  import { saveTranslations } from './translation-save';

  const product = new Resource(
    () => page.params.id,
    async (id, signal) =>
      unwrap<AdminProduct>(
        await api.api.admin.products[':id'].$get({ param: { id: id! } }, { init: { signal } }),
      ),
    { enabled: () => session.can(P.PRODUCT_READ) },
  );

  const dirty = new DirtyState();

  // One editing language for the whole editor — every bilingual field on
  // every tab follows the IT/EN tabs on the strip below.
  const contentLang = provideContentLang();

  const activeTab = $derived(parseTab(page.url.searchParams.get('tab')));

  function openTab(key: string) {
    const params = new URLSearchParams(page.url.search);
    params.set('tab', key);
    // `replaceState` — ten tabs would otherwise bury the page you arrived from
    // under ten history entries on the way back out.
    void goto(`${page.url.pathname}?${params}`, {
      replaceState: true,
      noScroll: true,
      keepFocus: true,
    });
  }

  function onSaved(updated: AdminProduct) {
    product.set(updated);
  }

  /**
   * Bumped after a translation run is saved. Not decoration: every tab holds the
   * row it read when it mounted and never re-seeds, so the only honest way to
   * show the newly written languages is to remount the panels against the fresh
   * DTO. The run refuses to start while a tab is dirty (see `openTranslate`),
   * which is what makes remounting safe rather than a way to lose edits.
   */
  let productVersion = $state(0);
  let translateOpen = $state(false);

  /**
   * Spec labels live on the category, so the field list needs it. Loaded only
   * when the action is actually available — the tab that owns specs loads its
   * own copy, and a product page without a translation provider should not pay
   * for a request nothing reads.
   */
  const category = new Resource(
    () => product.data?.categoryId ?? null,
    async (id, signal) =>
      unwrap<AdminCategory>(
        await api.api.admin.categories[':id'].$get({ param: { id: id! } }, { init: { signal } }),
      ),
    { enabled: () => autoTranslate.available && session.can(P.CATEGORY_READ) },
  );

  /** Everything a run can fill — the translation row, chips, media alt, specs, add-ons, FAQs. */
  const translationFields = $derived.by((): PlanField[] => {
    const current = product.data;
    if (!current) return [];
    return buildPlanFields(current, category.data ?? null);
  });

  // Ask once whether this API has a provider configured; the action is absent
  // until it says yes, never rendered dead.
  $effect(() => {
    if (session.can(P.PRODUCT_UPDATE)) void autoTranslate.probe();
  });

  function openTranslate() {
    if (dirty.any) {
      toast.error(t('products.translateDirty'));
      return;
    }
    translateOpen = true;
  }

  async function applyTranslations(
    rows: Partial<Record<TargetLanguageCode, Record<string, string>>>,
  ) {
    const current = product.data;
    if (!current) return;

    // May be several requests (the row, chips and alt in one PATCH; specs,
    // add-ons and FAQs each their own PUT). `saveTranslations` re-reads the
    // product at the end, so this is the combined result, not the last body.
    const updated = await saveTranslations(current, rows);

    product.set(updated);
    productVersion += 1;
    const count = Object.keys(rows).length;
    toast.success(tn('products.translationsSaved', count));
  }

  let deleting = $state(false);
  let deleteBusy = $state(false);

  async function confirmDelete() {
    const current = product.data;
    if (!current) return;

    deleteBusy = true;
    try {
      await unwrap(await api.api.admin.products[':id'].$delete({ param: { id: current.id } }));
      // Clear first: the guard must not challenge a navigation away from a
      // product that no longer exists.
      dirty.clearAll();
      toast.success(
        t('products.deleted', {
          title: current.translations.it?.title ?? t('entities.productNoun'),
        }),
      );
      await goto(routes.products);
    } catch (err) {
      toast.error(errorMessage(err));
      deleteBusy = false;
    }
  }

  // Header title is *read* content — it follows the interface language.
  const title = $derived(
    product.data?.translations[uiLang.current]?.title ||
      product.data?.translations.it?.title ||
      t('products.fallbackTitle'),
  );

  /** Only offered once the product is actually reachable on the storefront. */
  const storefrontUrl = $derived.by(() => {
    const base = env.PUBLIC_SITE_URL;
    const slug = product.data?.translations.it?.slug;
    if (!base || !slug || product.data?.status !== 'active') return null;
    return `${base.replace(/\/$/, '')}/prodotto/${slug}/`;
  });
</script>

<UnsavedChangesGuard {dirty} label={tabLabel} />

<section class="admin-page">
  <PageHeader eyebrow={t('nav.catalog')} title={product.data ? title : t('products.fallbackTitle')}>
    {#snippet actions()}
      {#if autoTranslate.available && product.data}
        <Button size="sm" variant="outline" onclick={openTranslate}>
          <WandSparklesIcon />
          {t('products.translateButton')}
        </Button>
      {/if}
      {#if storefrontUrl}
        <Button size="sm" href={storefrontUrl} target="_blank" rel="noreferrer" variant="outline">
          <ExternalLinkIcon />
          {t('products.viewOnSite')}
        </Button>
      {/if}
      <Button size="sm" href={routes.products} variant="outline">
        <ArrowLeftIcon />
        {t('nav.products')}
      </Button>
      {#if session.can(P.PRODUCT_UPDATE) && session.can(P.PRODUCT_PUBLISH) && product.data}
        <ProductStatusControl
          productId={product.data.id}
          status={product.data.status}
          mode="button"
          canStart={() => {
            if (!dirty.any) return true;
            toast.error(t('products.publishDirty'));
            return false;
          }}
          onChanged={(updated) => {
            product.set(updated as AdminProduct);
            // Tabs keep the row they read at mount; remount so Basics shows the new status.
            productVersion += 1;
          }}
        />
      {/if}
      {#if session.can(P.PRODUCT_DELETE) && product.data}
        <Button size="sm" variant="destructive" onclick={() => (deleting = true)}>
          <Trash2Icon />
          {t('common.delete')}
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <ResourceView resource={product} noun={t('entities.productNoun')}>
    {#snippet children(current)}
      <!--
        Status on the left, the editor-wide content language on the right; the
        section strip on its own row below, so neither crushes the other.

        Only the language and the section strip stick under the top bar (h-14);
        the status badges scroll away. All of it is one flex container with the
        panels inside, so each sticky item travels the whole page. Wide, the
        language parks over the right end of the stuck strip — one slim bar.
        Narrower than @6xl it would cover tabs, so it takes its own full-width
        row and the strip sticks just below it. Both bleed into the layout's
        side padding so content can't peek past them.
      -->
      <div class="@container flex flex-wrap items-center gap-x-6 gap-y-3">
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant={current.status === 'active' ? 'default' : 'secondary'}>
            {productStatusLabel(current.status, uiLang.current)}
          </Badge>
          <Badge variant="outline">
            {current.pricingMode === 'rental'
              ? t('products.badgeRental', { per: perUnitLabel(current.rentalUnit, uiLang.current) })
              : t('products.badgeFixedPrice')}
          </Badge>
          <Badge variant="outline">
            {formatMoney(current.basePrice, current.currency)}
          </Badge>
          <Badge variant="outline" class="gap-1.5 font-normal">
            <TranslationProgress
              progress={progressFromStates(current.translationStatus.languages)}
            />
          </Badge>
          <span class="text-muted-foreground">
            {t('products.updatedAgo', { when: relativeTime(current.updatedAt) })}
          </span>
        </div>
        <div
          class="sticky top-14 z-6 ml-auto flex justify-end bg-background @max-6xl:-mx-4 @max-6xl:grow @max-6xl:basis-full @max-6xl:px-4 @max-6xl:pt-2 @max-6xl:sm:-mx-6 @max-6xl:sm:px-6 @max-6xl:lg:-mx-8 @max-6xl:lg:px-8 @6xl:top-[4.25rem]"
        >
          <LanguageSwitcher
            lang={contentLang}
            progress={progressFromStates(current.translationStatus.languages)}
            variant="segmented"
          />
        </div>

        <!--
          A plain button strip rather than the Tabs primitive: the panels below are
          all mounted at once, which is the opposite of what a tablist implies to
          a screen reader. `aria-current` describes what is actually true here.
        -->
        <div
          class="sticky top-14 z-5 -mx-4 min-w-0 grow basis-full border-b bg-background px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 @max-6xl:top-[5.75rem] @6xl:pt-2"
        >
          <div class="[scrollbar-width:none] overflow-x-auto">
            <div class="flex min-w-max gap-1">
              {#each PRODUCT_TABS as tab (tab.key)}
                {@const active = activeTab === tab.key}
                <button
                  type="button"
                  onclick={() => openTab(tab.key)}
                  aria-current={active ? 'page' : undefined}
                  class={cn(
                    'flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors',
                    active
                      ? 'border-primary font-medium text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tabLabel(tab.key)}
                  {#if dirty.has(tab.key)}
                    <span
                      class="size-1.5 rounded-full bg-primary"
                      title={t('products.tabUnsavedTitle', { tab: tabLabel(tab.key) })}
                    ></span>
                  {/if}
                </button>
              {/each}
            </div>
          </div>
        </div>

        <!-- Every panel mounted; only the active one is shown. Keyed on the
             translation version so a saved generation run remounts them against the
             row the server returned — a tab keeps the copy it read at mount. -->
        {#key productVersion}
          <div class="mt-2 w-full max-w-5xl min-w-0">
            {#each PRODUCT_TABS as tab (tab.key)}
              <div hidden={activeTab !== tab.key}>
                {#if tab.key === 'basics'}
                  <BasicsTab product={current} {onSaved} {dirty} />
                {:else if tab.key === 'description'}
                  <DescriptionTab product={current} {onSaved} {dirty} />
                {:else if tab.key === 'pricing'}
                  <PricingTab product={current} {onSaved} {dirty} />
                {:else if tab.key === 'specs'}
                  <SpecsTab product={current} {onSaved} {dirty} />
                {:else if tab.key === 'media'}
                  <MediaTab product={current} {onSaved} {dirty} />
                {:else if tab.key === 'addons'}
                  <AddonsTab product={current} {onSaved} {dirty} />
                {:else if tab.key === 'faqs'}
                  <FaqsTab product={current} {onSaved} {dirty} />
                {:else if tab.key === 'questions'}
                  <QuestionsTab product={current} {onSaved} {dirty} />
                {:else if tab.key === 'stock'}
                  <StockHistoryPanel productId={current.id} active={activeTab === 'stock'} />
                {:else}
                  <TermsTab product={current} {onSaved} {dirty} />
                {/if}
              </div>
            {/each}
          </div>
        {/key}
      </div>
    {/snippet}
  </ResourceView>
</section>

<TranslateDialog bind:open={translateOpen} fields={translationFields} onApply={applyTranslations} />

<AlertDialog.Root
  open={deleting}
  onOpenChange={(open) => {
    if (!open) deleting = false;
  }}
>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>{t('products.deleteTitle')}</AlertDialog.Title>
      <AlertDialog.Description>
        {t('products.deleteDescription', { title })}
      </AlertDialog.Description>
    </AlertDialog.Header>
    <AlertDialog.Footer>
      <AlertDialog.Cancel disabled={deleteBusy}>{t('common.cancel')}</AlertDialog.Cancel>
      <AlertDialog.Action
        disabled={deleteBusy}
        class={buttonVariants({ variant: 'destructive' })}
        onclick={(event) => {
          event.preventDefault();
          void confirmDelete();
        }}
      >
        <BusyLabel busy={deleteBusy} label={t('products.deleting')}
          >{t('products.deleteAction')}</BusyLabel
        >
      </AlertDialog.Action>
    </AlertDialog.Footer>
  </AlertDialog.Content>
</AlertDialog.Root>
