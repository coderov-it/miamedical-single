<script lang="ts">
  /**
   * The long description, on its own tab.
   *
   * It shares `product_translations` with the Basics tab, and the PATCH replaces
   * a language's whole translation row — so this tab sends the other five fields
   * back **as the server last returned them**, changing only `description`. Read
   * from `product` rather than from any local copy: the DTO is the freshest
   * truth, and a stale copy here would silently blank a title.
   */
  import { P } from '@mia/permissions';
  import { untrack } from 'svelte';
  import { toast } from 'svelte-sonner';

  import { api } from '#lib/api.ts';
  import TranslatedRichText from '#lib/components/translated-rich-text.svelte';
  import { useContentLang } from '#lib/content-lang.svelte.ts';
  import { errorFields, errorMessage, unwrap } from '#lib/request.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';
  import type { AdminProduct, Localized, TabProps } from './shared';
  import { sameAsSaved, translationError } from './shared';
  import TabPanel from './tab-panel.svelte';
  import {
    buildTranslations,
    type LanguageCode,
    languageOf,
    localizedFrom,
    SOURCE_LANGUAGE,
    textFor,
  } from '#lib/i18n/index.ts';

  let { product, onSaved, dirty }: TabProps = $props();

  const SECTION = 'description';

  const snapshot = (source: AdminProduct): Localized =>
    localizedFrom(source.translations, (t) => t.description);

  let form = $state(untrack(() => snapshot(product)));
  let saved = $state(untrack(() => snapshot(product)));

  let seededFor = $state(untrack(() => product.id));

  /** Back to what the server last returned — drops this tab's unsaved edits. */
  function discard() {
    form = snapshot(product);
    saved = snapshot(product);
  }

  $effect(() => {
    if (product.id === seededFor) return;
    seededFor = product.id;
    discard();
  });

  const isDirty = $derived(!sameAsSaved(form, saved));
  $effect(() => dirty.set(SECTION, isDirty));

  const contentLang = useContentLang();
  /**
   * The API cannot store a description in a target language without that
   * language's title and slug — `ProductTranslationsSchema` requires both. Say
   * so instead of accepting the text and dropping it on save.
   */
  const blockedLanguage = $derived.by(() => {
    const lang = contentLang.current;
    if (lang === SOURCE_LANGUAGE) return null;
    const row = product.translations[lang];
    return row?.title && row.slug ? null : languageOf(lang).label;
  });

  const canUpdate = $derived(session.can(P.PRODUCT_UPDATE));

  let saving = $state(false);
  let error = $state<string | null>(null);
  let fields = $state<Record<string, string>>({});

  /** The language's row as the server has it, with our field swapped in. */
  function translationFor(lang: LanguageCode) {
    const row = product.translations[lang];
    const description = textFor(form, lang).trim() || null;
    if (!row?.title || !row.slug) return null;
    return {
      title: row.title,
      slug: row.slug,
      shortDescription: row.shortDescription,
      description,
      metaTitle: row.metaTitle,
      metaDescription: row.metaDescription,
    };
  }

  async function save() {
    saving = true;
    error = null;
    fields = {};

    try {
      // Only languages that already have a title and slug can carry a
      // description; the rest are dropped, exactly as before.
      const translations = buildTranslations(translationFor, () => true);
      if (!translations) {
        throw new Error(
          t('products.descriptionNoSourceTitle', { language: languageOf(SOURCE_LANGUAGE).label }),
        );
      }
      const updated = await unwrap<AdminProduct>(
        await api.api.admin.products[':id'].$patch({
          param: { id: product.id },
          json: { translations },
        }),
      );

      saved = snapshot(updated);
      form = snapshot(updated);
      dirty.clear(SECTION);
      onSaved(updated);
      toast.success(t('products.descriptionSaved'));
    } catch (err) {
      error = errorMessage(err);
      fields = errorFields(err);
    } finally {
      saving = false;
    }
  }
</script>

<TabPanel
  title={t('products.tabDescription')}
  description={t('products.descriptionPanelHint')}
  dirty={isDirty}
  {saving}
  {error}
  onSave={save}
  onDiscard={discard}
  disabledReason={canUpdate ? undefined : t('products.needUpdatePermission')}
>
  <div class="space-y-3">
    {#if blockedLanguage}
      <p
        class="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-xs text-amber-700 dark:text-amber-400"
        role="status"
      >
        {t('products.descriptionBlocked', { language: blockedLanguage })}
      </p>
    {/if}

    <TranslatedRichText
      name={t('products.tabDescription')}
      bind:value={form}
      hint={t('products.descriptionHint')}
      error={translationError(fields, 'description')}
    />
  </div>
</TabPanel>
