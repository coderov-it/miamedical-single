<script lang="ts">
  import { P } from '@mia/permissions';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import TagsIcon from '@lucide/svelte/icons/tags';
  import type { InferResponseType } from 'hono/client';
  import { toast } from 'svelte-sonner';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import * as Empty from '#lib/components/ui/empty/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import { api } from '#lib/api.ts';
  import LanguageSwitcher from '#lib/components/language-switcher.svelte';
  import PageHeader from '#lib/components/page-header.svelte';
  import TranslatedInput from '#lib/components/translated-input.svelte';
  import { provideContentLang } from '#lib/content-lang.svelte.ts';
  import {
    cloneLocalized,
    type LocalizedValue,
    localizedOrNull,
    progressAcross,
    SOURCE_LANGUAGE,
    textFor,
  } from '#lib/i18n/index.ts';
  import { errorMessage } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { routes } from '#lib/routes.ts';
  import { session } from '#lib/session.svelte.ts';
  import { uiLang } from '#lib/ui-lang.svelte.ts';
  import { t, tn } from '#lib/ui-text/index.ts';
  import BusyButton from '#lib/components/busy-button.svelte';

  type CategoryList = InferResponseType<
    (typeof api.api.admin.blog)['categories']['$get'],
    200
  >['data'];

  const categories = new Resource(
    () => 'categories',
    async (_key, signal) => {
      const res = await api.api.admin.blog.categories.$get({}, { init: { signal } });
      const json = (await res.json()) as { data: CategoryList };
      return json.data;
    },
    { enabled: () => session.can(P.BLOG_CATEGORY_READ) },
  );

  const rows = $derived(categories.data ?? []);
  const canManage = $derived(session.can(P.BLOG_CATEGORY_MANAGE));

  // Editing language for the form below — one switcher, every registered
  // language. It replaced a hardcoded "Name (IT)" / "Name (EN)" input pair,
  // which could not express a third language however many were registered.
  const contentLang = provideContentLang();

  let showForm = $state(false);
  let editId = $state<string | null>(null);
  let code = $state('');
  let name = $state<LocalizedValue>({ [SOURCE_LANGUAGE]: '' });
  let slug = $state('');
  let position = $state(0);
  let busy = $state(false);

  const sourceName = $derived(textFor(name, SOURCE_LANGUAGE).trim());
  const progress = $derived(progressAcross([name]));

  function resetForm() {
    editId = null;
    code = '';
    name = { [SOURCE_LANGUAGE]: '' };
    slug = '';
    position = 0;
    showForm = false;
    contentLang.reset();
  }

  function startEdit(cat: CategoryList[number]) {
    editId = cat.id;
    code = cat.code;
    name = cloneLocalized(cat.name);
    slug = cat.slug;
    position = cat.position;
    showForm = true;
    contentLang.reset();
  }

  async function saveCategory() {
    if (!code.trim() || !sourceName || !slug.trim()) return;
    busy = true;
    try {
      const payload = {
        code: code.trim(),
        // Every language the operator filled in; blanks stay absent so the
        // storefront keeps falling back rather than serving an empty name.
        name: localizedOrNull(name)!,
        slug: slug.trim(),
        position,
      };

      if (editId) {
        await api.api.admin.blog.categories[':id'].$patch({
          param: { id: editId },
          json: payload,
        });
        toast.success(t('blog.catToastUpdated'));
      } else {
        await api.api.admin.blog.categories.$post({ json: payload });
        toast.success(t('blog.catToastCreated'));
      }

      resetForm();
      categories.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      busy = false;
    }
  }

  async function deleteCategory(id: string) {
    busy = true;
    try {
      await api.api.admin.blog.categories[':id'].$delete({ param: { id } });
      toast.success(t('blog.catToastDeleted'));
      categories.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      busy = false;
    }
  }
</script>

<section class="admin-page">
  <PageHeader
    eyebrow={t('blog.blogEyebrow')}
    title={t('blog.catPageTitle')}
    description={t('blog.catPageDescription')}
  >
    {#snippet actions()}
      <div class="flex items-center gap-2">
        <Button href={routes.blog} variant="outline">{t('blog.backToPosts')}</Button>
        {#if canManage}
          <Button
            onclick={() => {
              resetForm();
              showForm = true;
            }}
          >
            <PlusIcon />
            {t('blog.catNew')}
          </Button>
        {/if}
      </div>
    {/snippet}
  </PageHeader>

  {#if showForm}
    <Card.Root class="mx-auto max-w-lg">
      <Card.Header>
        <Card.Title>{editId ? t('blog.catEdit') : t('blog.catNew')}</Card.Title>
      </Card.Header>
      <Card.Content>
        <form
          class="space-y-4"
          onsubmit={(event) => {
            event.preventDefault();
            void saveCategory();
          }}
        >
          <div>
            <label class="mb-1.5 block text-sm font-medium" for="cat-code">
              {t('blog.catCode')}
            </label>
            <Input id="cat-code" bind:value={code} placeholder={t('blog.catCodePlaceholder')} />
          </div>
          <LanguageSwitcher lang={contentLang} {progress} class="border-b pb-2" />
          <TranslatedInput
            id="cat-name"
            label={t('blog.catName')}
            bind:value={name}
            placeholder="Notizie"
          />
          <div>
            <label class="mb-1.5 block text-sm font-medium" for="cat-slug">
              {t('blog.catSlug')}
            </label>
            <Input id="cat-slug" bind:value={slug} placeholder="news" />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium" for="cat-pos">
              {t('blog.catPosition')}
            </label>
            <Input id="cat-pos" type="number" bind:value={position} />
          </div>
          <div class="flex gap-2">
            <BusyButton
              type="submit"
              class="flex-1"
              {busy}
              disabled={!code.trim() || !sourceName || !slug.trim()}
            >
              {editId ? t('blog.catUpdate') : t('common.create')}
            </BusyButton>
            <Button type="button" variant="destructive" onclick={resetForm}>
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      </Card.Content>
    </Card.Root>
  {/if}

  <Card.Root class="gap-0 overflow-hidden py-0">
    <div class="border-b px-4 py-3">
      <p class="text-sm font-medium">
        {tn('entities.category', rows.length)}
      </p>
    </div>

    {#if categories.loading && !categories.data}
      <div class="space-y-3 p-4">
        {#each { length: 4 } as _, row (row)}
          <Skeleton class="h-6 w-full" />
        {/each}
      </div>
    {:else if rows.length === 0}
      <Empty.Root class="border-0">
        <Empty.Header>
          <Empty.Media variant="icon"><TagsIcon /></Empty.Media>
          <Empty.Title>{t('blog.catEmptyTitle')}</Empty.Title>
          <Empty.Description>{t('blog.catEmptyDescription')}</Empty.Description>
        </Empty.Header>
      </Empty.Root>
    {:else}
      <Table.Root>
        <Table.Header>
          <Table.Row>
            <Table.Head>{t('blog.catCode')}</Table.Head>
            <Table.Head>{t('blog.catName')}</Table.Head>
            <Table.Head>{t('blog.catSlug')}</Table.Head>
            <Table.Head class="text-right">{t('blog.catPosition')}</Table.Head>
            {#if canManage}
              <Table.Head class="w-24"></Table.Head>
            {/if}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each rows as cat (cat.id)}
            <Table.Row>
              <Table.Cell class="font-mono text-sm">{cat.code}</Table.Cell>
              <Table.Cell>
                {textFor(cat.name, uiLang.current) || textFor(cat.name, SOURCE_LANGUAGE)}
              </Table.Cell>
              <Table.Cell class="text-muted-foreground">{cat.slug}</Table.Cell>
              <Table.Cell class="text-right tabular-nums">{cat.position}</Table.Cell>
              {#if canManage}
                <Table.Cell class="text-right">
                  <div class="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onclick={() => startEdit(cat)}>
                      {t('common.edit')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      class="text-destructive"
                      disabled={busy}
                      onclick={() => deleteCategory(cat.id)}
                    >
                      {t('common.delete')}
                    </Button>
                  </div>
                </Table.Cell>
              {/if}
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    {/if}
  </Card.Root>
</section>
