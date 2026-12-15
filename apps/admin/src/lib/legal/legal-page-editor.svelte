<!--
  One legal page — the privacy notice today — in every language, on its own
  screen rather than in a list.

  It is a dedicated page and not a row in a sheet because that is what the thing
  is: there is exactly one privacy notice, it is never created and never deleted,
  and the operator arrives here to rewrite a document rather than to pick one.
  So there is no "New", no delete, and the first visit opens an empty editor
  instead of an empty list (`exists: false` from the API).

  The component is generic over `code` so a cookie notice is a route file and a
  line in `nav.ts`, never a second copy of this form.

  Storage, sanitisation and the split from the product terms pool:
  docs/code/legal-pages.md.
-->
<script lang="ts">
  import { P } from '@mia/permissions';
  import type { LegalPageCode } from '@mia/validators';
  import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
  import WandSparklesIcon from '@lucide/svelte/icons/wand-sparkles';
  import type { InferResponseType } from 'hono/client';
  import { toast } from 'svelte-sonner';

  import { PUBLIC_SITE_URL } from '$app/env/public';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import { api } from '#lib/api.ts';
  import LanguageSwitcher from '#lib/components/language-switcher.svelte';
  import PageHeader from '#lib/components/page-header.svelte';
  import TranslateDialog from '#lib/components/translate-dialog.svelte';
  import TranslatedInput from '#lib/components/translated-input.svelte';
  import TranslatedRichText from '#lib/components/translated-rich-text.svelte';
  import TranslationProgress from '#lib/components/translation-progress.svelte';
  import UnsavedChangesGuard from '#lib/components/unsaved-changes-guard.svelte';
  import { provideContentLang } from '#lib/content-lang.svelte.ts';
  import { DirtyState } from '#lib/dirty.svelte.ts';
  import { formatDateTime } from '#lib/format.ts';
  import {
    autoTranslate,
    type LocalizedValue,
    type PlanField,
    progressAcross,
    type TargetLanguageCode,
  } from '#lib/i18n/index.ts';
  import { errorFields, errorMessage, unwrap } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';
  import BusyButton from '#lib/components/busy-button.svelte';

  import { type Draft, draftFrom, isSameDraft, toPayload } from './draft.ts';

  type LegalPage = InferResponseType<(typeof api.api.admin.legal)[':code']['$get'], 200>['data'];

  interface Props {
    /** A `LEGAL_PAGE_CODES` entry — the API's param type is that same union. */
    code: LegalPageCode;
    title: string;
    description: string;
    /**
     * Where it lives on the storefront, for the "View" button. Italian path
     * only — the other languages are prefixed rewrites of it.
     *
     * ⚠️ The storefront owns this URL in `apps/website/src/lib/routes.ts`; this
     * app cannot import from it. Changing the path there means changing the
     * route file that passes this prop.
     */
    publicPath: string;
  }

  let { code, title, description, publicPath }: Props = $props();

  const page = new Resource(
    () => code,
    async (current, signal) =>
      unwrap<LegalPage>(
        await api.api.admin.legal[':code'].$get({ param: { code: current } }, { init: { signal } }),
      ),
    { enabled: () => session.can(P.LEGAL_PAGE_READ) },
  );

  const canEdit = $derived(session.can(P.LEGAL_PAGE_UPDATE));
  const contentLang = provideContentLang();
  const dirty = new DirtyState();

  let draft = $state<Draft | null>(null);
  /** The last saved state, to compare the draft against. Never edited. */
  let saved = $state<Draft | null>(null);
  let saving = $state(false);
  let fields = $state<Record<string, string>>({});
  let translateOpen = $state(false);

  // Seed the form from the server, and re-seed after every save. Keyed on the
  // payload identity (`Resource` replaces it wholesale), so typing never
  // re-runs this and resets the form under the operator's hands.
  $effect(() => {
    const data = page.data;
    if (!data) return;
    draft = draftFrom(data);
    saved = draftFrom(data);
  });

  $effect(() => {
    dirty.set('page', draft !== null && saved !== null && !isSameDraft(draft, saved));
  });

  $effect(() => {
    if (canEdit) void autoTranslate.probe();
  });

  /**
   * One group for the whole page, so a run either produces a complete
   * translation of the document or leaves it alone.
   *
   * That is stricter than the product editor, and deliberately: half a privacy
   * notice in French with the rest falling back to Italian is a document nobody
   * can rely on, and the storefront's own rule (`availableLocales`) hides a
   * language until both the title and the body exist in it.
   */
  const translationFields = $derived.by((): PlanField[] => {
    const current = saved;
    if (!current) return [];
    const base = { section: title, group: code, groupLabel: title };
    return [
      {
        ...base,
        key: 'title',
        label: t('legal.fieldTitle'),
        format: 'text',
        createsRow: true,
        values: current.title,
      },
      { ...base, key: 'body', label: t('legal.fieldText'), format: 'html', values: current.body },
      {
        ...base,
        key: 'metaTitle',
        label: t('legal.metaTitle'),
        format: 'text',
        deriveFrom: 'title',
        values: current.metaTitle,
      },
      {
        ...base,
        key: 'metaDescription',
        label: t('legal.metaDescription'),
        format: 'text',
        values: current.metaDescription,
      },
    ];
  });

  const progress = $derived(draft ? progressAcross([draft.title, draft.body]) : progressAcross([]));

  const storefrontUrl = $derived.by(() => {
    const base = PUBLIC_SITE_URL;
    if (!base || !page.data?.exists) return null;
    return `${base.replace(/\/$/, '')}${publicPath}`;
  });

  function openTranslate() {
    if (dirty.any) {
      toast.error(t('legal.toastSaveFirst'));
      return;
    }
    translateOpen = true;
  }

  async function save(): Promise<void> {
    const current = draft;
    if (!current) return;

    saving = true;
    fields = {};
    try {
      const updated = await unwrap<LegalPage>(
        await api.api.admin.legal[':code'].$put({ param: { code }, json: toPayload(current) }),
      );
      page.set(updated);
      toast.success(t('legal.toastSaved'));
    } catch (error) {
      fields = errorFields(error);
      toast.error(errorMessage(error));
    } finally {
      saving = false;
    }
  }

  /** The dialog hands back `{ fr: { title: …, body: … } }`; write it and save. */
  async function applyTranslations(
    rows: Partial<Record<TargetLanguageCode, Record<string, string>>>,
  ): Promise<void> {
    const current = draft;
    if (!current) return;

    for (const [lang, values] of Object.entries(rows) as [
      TargetLanguageCode,
      Record<string, string>,
    ][]) {
      for (const [key, text] of Object.entries(values)) {
        const field = current[key as keyof Draft];
        if (typeof field === 'string') continue;
        (field as LocalizedValue)[lang] = text || undefined;
      }
    }

    await save();
  }
</script>

<UnsavedChangesGuard {dirty} />

<section class="admin-page">
  <PageHeader eyebrow={t('legal.eyebrow')} {title} {description}>
    {#snippet actions()}
      {#if autoTranslate.available && canEdit && page.data}
        <Button variant="outline" onclick={openTranslate}>
          <WandSparklesIcon />
          {t('legal.translate')}
        </Button>
      {/if}
      {#if storefrontUrl}
        <Button href={storefrontUrl} target="_blank" rel="noreferrer" variant="outline">
          <ExternalLinkIcon />
          {t('legal.view')}
        </Button>
      {/if}
      {#if canEdit}
        <BusyButton busy={saving} busyLabel={t('common.saving')} disabled={!draft} onclick={save}>
          {t('common.save')}
        </BusyButton>
      {/if}
    {/snippet}
  </PageHeader>

  {#if page.error}
    <p class="text-sm text-destructive" role="alert">{page.error}</p>
  {:else if !draft}
    <div class="space-y-3">
      <Skeleton class="h-10 w-full" />
      <Skeleton class="h-64 w-full" />
    </div>
  {:else}
    <Card.Root class="gap-0 py-0">
      <div class="flex items-center justify-between gap-4 border-b px-5">
        <LanguageSwitcher lang={contentLang} {progress} />
        <TranslationProgress {progress} class="max-sm:hidden" />
      </div>

      <div class="space-y-5 p-5">
        <TranslatedInput
          label={t('legal.fieldTitle')}
          bind:value={draft.title}
          error={fields['title.it']}
          placeholder="Informativa sulla privacy"
          hint={t('legal.titleHint')}
        />

        <TranslatedRichText
          label={t('legal.fieldText')}
          name={t('legal.textName')}
          bind:value={draft.body}
          error={fields['body.it']}
        />
      </div>
    </Card.Root>

    <Card.Root class="mt-5 gap-0 py-0">
      <div class="border-b px-5 py-3">
        <h2 class="text-sm font-semibold">{t('legal.searchHeading')}</h2>
        <p class="text-xs text-muted-foreground">
          {t('legal.searchHint')}
        </p>
      </div>

      <div class="space-y-5 p-5">
        <TranslatedInput
          label={t('legal.metaTitle')}
          bind:value={draft.metaTitle}
          required={false}
          error={fields['metaTitle.it']}
          hint={t('legal.metaTitleHint')}
        />

        <TranslatedInput
          label={t('legal.metaDescription')}
          bind:value={draft.metaDescription}
          required={false}
          error={fields['metaDescription.it']}
          multiline
          rows={3}
          hint={t('legal.metaDescriptionHint')}
        />

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <Label class="mb-1.5" for="legal-effective-at">{t('legal.effectiveFrom')}</Label>
            <Input id="legal-effective-at" type="date" bind:value={draft.effectiveAt} />
            <p class="mt-1 text-xs text-muted-foreground">
              {t('legal.effectiveHint')}
            </p>
          </div>

          {#if page.data?.exists}
            <div class="text-sm">
              <span class="text-muted-foreground">{t('legal.lastEdited')}</span>
              <p>{formatDateTime(page.data.updatedAt)}</p>
            </div>
          {/if}
        </div>
      </div>
    </Card.Root>
  {/if}
</section>

<TranslateDialog bind:open={translateOpen} fields={translationFields} onApply={applyTranslations} />
