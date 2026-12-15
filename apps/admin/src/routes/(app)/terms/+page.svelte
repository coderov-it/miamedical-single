<script lang="ts">
  import { P } from '@mia/permissions';
  import FileTextIcon from '@lucide/svelte/icons/file-text';
  import MoreHorizontalIcon from '@lucide/svelte/icons/more-horizontal';
  import PencilIcon from '@lucide/svelte/icons/pencil';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import type { InferResponseType } from 'hono/client';
  import { toast } from 'svelte-sonner';

  import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
  import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
  import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
  import * as Empty from '#lib/components/ui/empty/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Sheet from '#lib/components/ui/sheet/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import { api } from '#lib/api.ts';
  import type { Localized } from '#lib/categories/spec-edit.ts';
  import LanguageSwitcher from '#lib/components/language-switcher.svelte';
  import ListCard from '#lib/components/list-card.svelte';
  import PageHeader from '#lib/components/page-header.svelte';
  import TranslatedInput from '#lib/components/translated-input.svelte';
  import TranslationProgress from '#lib/components/translation-progress.svelte';
  import { provideContentLang } from '#lib/content-lang.svelte.ts';
  import { formatDate, orDash } from '#lib/format.ts';
  import { errorFields, errorMessage, unwrap } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { session } from '#lib/session.svelte.ts';
  import { uiLang } from '#lib/ui-lang.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';
  import BusyButton from '#lib/components/busy-button.svelte';
  import BusyLabel from '#lib/components/busy-label.svelte';
  import {
    SOURCE_LANGUAGE,
    buildTranslations,
    localizedFrom,
    progressAcross,
    textFor,
  } from '#lib/i18n/index.ts';

  type Terms = InferResponseType<typeof api.api.admin.terms.$get, 200>['data'][number];

  interface TermsEdit {
    id?: string | undefined;
    code: string;
    title: Localized;
    body: Localized;
    slug: Localized;
  }

  const documents = new Resource(
    () => null,
    async (_key, signal) =>
      unwrap<Terms[]>(await api.api.admin.terms.$get(undefined, { init: { signal } })),
    { enabled: () => session.can(P.TERMS_READ) },
  );

  const rows = $derived(documents.data ?? []);

  // Editing language for the document sheet — the switcher under its header.
  const contentLang = provideContentLang();

  let editing = $state<TermsEdit | null>(null);
  let saving = $state(false);
  let error = $state<string | null>(null);
  let fields = $state<Record<string, string>>({});
  let deleting = $state<Terms | null>(null);
  let deleteBusy = $state(false);

  // List display follows the interface language, not any editing state.
  const titleOf = (doc: Terms) =>
    doc.translations[uiLang.current]?.title ?? doc.translations[SOURCE_LANGUAGE]?.title ?? doc.code;

  /**
   * The three translated fields of one document, pivoted from the DTO's
   * per-language rows into one localized value per field. Used both to seed the
   * editor and to score a row in the list, so the badge and the sheet's
   * switcher can never disagree about what is translated.
   */
  const localizedFields = (doc: Terms) => ({
    title: localizedFrom(doc.translations, (row) => row.title),
    body: localizedFrom(doc.translations, (row) => row.body),
    slug: localizedFrom(doc.translations, (row) => row.slug),
  });

  /** Per-language state for the list's progress cell. */
  function progressFor(doc: Terms) {
    const fields = localizedFields(doc);
    return progressAcross([fields.title, fields.body, fields.slug]);
  }

  /** A document counts as translated once title, body and slug all exist. */
  const progress = $derived(
    editing ? progressAcross([editing.title, editing.body, editing.slug]) : undefined,
  );

  function startEdit(doc?: Terms) {
    error = null;
    fields = {};
    contentLang.reset();
    editing = doc
      ? {
          id: doc.id,
          code: doc.code,
          ...localizedFields(doc),
        }
      : {
          code: '',
          title: { [SOURCE_LANGUAGE]: '' },
          body: { [SOURCE_LANGUAGE]: '' },
          slug: { [SOURCE_LANGUAGE]: '' },
        };
  }

  /**
   * A terms document is a legal text. A target language is only sent when
   * title, body and slug are all present — a document that is half translated
   * must fall back to the source language entirely rather than serve a mix of
   * the two.
   */
  function translationsPayload(edit: TermsEdit) {
    return buildTranslations(
      (lang) => ({
        title: textFor(edit.title, lang).trim(),
        body: textFor(edit.body, lang).trim(),
        slug: textFor(edit.slug, lang).trim(),
      }),
      (row) => Boolean(row.title && row.body && row.slug),
    )!; // never null: the builder always returns a row, and the form gate
    // already requires the source-language title before save is reachable.
  }

  async function save() {
    if (!editing) return;

    saving = true;
    error = null;
    fields = {};

    const payload = { code: editing.code, translations: translationsPayload(editing) };

    try {
      if (editing.id) {
        await unwrap(
          await api.api.admin.terms[':id'].$patch({ param: { id: editing.id }, json: payload }),
        );
      } else {
        await unwrap(await api.api.admin.terms.$post({ json: payload }));
      }
      toast.success(t('terms.toastSaved', { name: editing.title.it || editing.code }));
      editing = null;
      documents.refresh();
    } catch (err) {
      error = errorMessage(err);
      fields = errorFields(err);
      toast.error(error);
    } finally {
      saving = false;
    }
  }

  async function confirmDelete() {
    const target = deleting;
    if (!target) return;

    deleteBusy = true;
    try {
      await unwrap(await api.api.admin.terms[':id'].$delete({ param: { id: target.id } }));
      toast.success(t('terms.toastDeleted', { name: titleOf(target) }));
      deleting = null;
      documents.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      deleteBusy = false;
    }
  }
</script>

<section class="admin-page">
  <PageHeader
    eyebrow={t('terms.pageEyebrow')}
    title={t('terms.pageTitle')}
    description={t('terms.pageDescription')}
  >
    {#snippet actions()}
      {#if session.can(P.TERMS_CREATE)}
        <Button onclick={() => startEdit()}>
          <PlusIcon />
          {t('terms.newDocument')}
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <ListCard
    countKey="entities.document"
    meta={documents.data
      ? { page: 1, perPage: rows.length || 1, total: rows.length, pageCount: 1 }
      : undefined}
    loading={documents.loading}
    error={documents.error}
    isEmpty={rows.length === 0}
    onPage={() => {}}
    onRetry={() => documents.refresh()}
    skeletonColumns={4}
  >
    {#snippet table()}
      <Table.Root>
        <Table.Header>
          <Table.Row>
            <Table.Head class="w-[45%]">{t('terms.colDocument')}</Table.Head>
            <Table.Head>{t('terms.colCode')}</Table.Head>
            <Table.Head>{t('terms.colEnglish')}</Table.Head>
            <Table.Head>{t('terms.colUpdated')}</Table.Head>
            <Table.Head class="w-10"></Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each rows as doc (doc.id)}
            <Table.Row>
              <Table.Cell>
                <button
                  type="button"
                  class="block text-left font-medium hover:underline"
                  onclick={() => startEdit(doc)}
                >
                  {titleOf(doc)}
                </button>
                <p class="text-xs text-muted-foreground">
                  {orDash(doc.translations[SOURCE_LANGUAGE]?.slug)}
                </p>
              </Table.Cell>
              <Table.Cell><code class="font-mono text-xs">{doc.code}</code></Table.Cell>
              <Table.Cell>
                <TranslationProgress progress={progressFor(doc)} />
              </Table.Cell>
              <Table.Cell class="text-muted-foreground">{formatDate(doc.updatedAt)}</Table.Cell>
              <Table.Cell>
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger
                    class={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                    aria-label={t('terms.rowActions')}
                  >
                    <MoreHorizontalIcon />
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Content align="end">
                    <DropdownMenu.Item onSelect={() => startEdit(doc)}>
                      <PencilIcon />
                      {t('common.edit')}
                    </DropdownMenu.Item>
                    {#if session.can(P.TERMS_DELETE)}
                      <DropdownMenu.Separator />
                      <DropdownMenu.Item variant="destructive" onSelect={() => (deleting = doc)}>
                        <Trash2Icon />
                        {t('common.delete')}
                      </DropdownMenu.Item>
                    {/if}
                  </DropdownMenu.Content>
                </DropdownMenu.Root>
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    {/snippet}

    {#snippet empty()}
      <Empty.Root class="border-0">
        <Empty.Header>
          <Empty.Media variant="icon"><FileTextIcon /></Empty.Media>
          <Empty.Title>{t('terms.emptyTitle')}</Empty.Title>
          <Empty.Description>{t('terms.emptyDescription')}</Empty.Description>
        </Empty.Header>
        {#if session.can(P.TERMS_CREATE)}
          <Empty.Content>
            <Button onclick={() => startEdit()}>
              <PlusIcon />
              {t('terms.newDocument')}
            </Button>
          </Empty.Content>
        {/if}
      </Empty.Root>
    {/snippet}
  </ListCard>
</section>

<Sheet.Root
  open={editing !== null}
  onOpenChange={(open) => {
    if (!open && !saving) editing = null;
  }}
>
  <Sheet.Content
    side="right"
    class="gap-0 p-0 data-[side=right]:sm:max-w-3xl"
    showCloseButton={false}
  >
    <Sheet.Header class="border-b bg-muted/50">
      <Sheet.Title>
        {editing?.id ? t('terms.sheetTitleEdit') : t('terms.sheetTitleNew')}
      </Sheet.Title>
      <Sheet.Description>{t('terms.sheetDescription')}</Sheet.Description>
    </Sheet.Header>

    <div class="flex border-b px-6">
      <LanguageSwitcher lang={contentLang} {progress} />
    </div>

    {#if editing}
      <div class="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
        {#if error}
          <p class="rounded-md bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
            {error}
          </p>
        {/if}

        <div class="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TranslatedInput
            label={t('terms.fieldTitle')}
            bind:value={editing.title}
            error={fields['translations.it.title']}
            placeholder="Condizioni di noleggio"
          />
          <div>
            <Label class="mb-1.5" for="terms-code">{t('terms.fieldCode')}</Label>
            <Input
              id="terms-code"
              bind:value={editing.code}
              placeholder="rental-terms"
              class="font-mono"
              aria-invalid={fields.code ? 'true' : undefined}
            />
            {#if fields.code}
              <p class="mt-1 text-xs text-destructive" role="alert">{fields.code}</p>
            {/if}
          </div>
        </div>

        <TranslatedInput
          label={t('terms.fieldSlug')}
          bind:value={editing.slug}
          error={fields['translations.it.slug']}
          placeholder="condizioni-di-noleggio"
          hint={t('terms.slugHint')}
        />

        <TranslatedInput
          label={t('terms.fieldBody')}
          bind:value={editing.body}
          error={fields['translations.it.body']}
          multiline
          rows={18}
          placeholder={t('terms.bodyPlaceholder')}
        />
      </div>
    {/if}

    <Sheet.Footer class="flex-row items-center justify-between border-t bg-muted/50">
      <Button variant="destructive" disabled={saving} onclick={() => (editing = null)}>
        {t('common.cancel')}
      </Button>
      <BusyButton busy={saving} busyLabel={t('common.saving')} onclick={save}>
        {editing?.id ? t('terms.saveChanges') : t('terms.createDocument')}
      </BusyButton>
    </Sheet.Footer>
  </Sheet.Content>
</Sheet.Root>

<AlertDialog.Root
  open={deleting !== null}
  onOpenChange={(open) => {
    if (!open) deleting = null;
  }}
>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>{t('terms.deleteTitle')}</AlertDialog.Title>
      <AlertDialog.Description>
        {t('terms.deleteDescription', { name: deleting ? titleOf(deleting) : '' })}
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
        <BusyLabel busy={deleteBusy} label={t('terms.deleting')}>
          {t('terms.deleteAction')}
        </BusyLabel>
      </AlertDialog.Action>
    </AlertDialog.Footer>
  </AlertDialog.Content>
</AlertDialog.Root>
