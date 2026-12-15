<script lang="ts">
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import { toast } from 'svelte-sonner';

  import { goto } from '$app/navigation';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Textarea } from '#lib/components/ui/textarea/index.js';
  import { api } from '#lib/api.ts';
  import PageHeader from '#lib/components/page-header.svelte';
  import { errorMessage } from '#lib/request.ts';
  import { routes } from '#lib/routes.ts';
  import { t } from '#lib/ui-text/index.ts';
  import BusyButton from '#lib/components/busy-button.svelte';

  let title = $state('');
  let body = $state('');
  let busy = $state(false);

  function slugify(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 100);
  }

  async function create() {
    if (!title.trim() || !body.trim()) return;
    busy = true;
    try {
      const res = await api.api.admin.blog.$post({
        json: {
          translations: {
            it: {
              title: title.trim(),
              slug: slugify(title.trim()),
              body: body.trim(),
            },
          },
        },
      });
      const json = (await res.json()) as { data: { id: string } };
      toast.success(t('blog.toastCreated'));
      void goto(routes.blogDetail(json.data.id));
    } catch (err) {
      toast.error(errorMessage(err));
      busy = false;
    }
  }
</script>

<section class="admin-page">
  <PageHeader
    eyebrow={t('blog.blogEyebrow')}
    title={t('blog.newTitle')}
    description={t('blog.newDescription')}
  >
    {#snippet actions()}
      <Button href={routes.blog} variant="outline">
        <ArrowLeftIcon />
        {t('blog.backToPosts')}
      </Button>
    {/snippet}
  </PageHeader>

  <Card.Root class="mx-auto max-w-2xl">
    <Card.Header>
      <Card.Title>{t('blog.createCardTitle')}</Card.Title>
      <Card.Description>{t('blog.createCardDescription')}</Card.Description>
    </Card.Header>
    <Card.Content>
      <form
        class="space-y-4"
        onsubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <div>
          <label class="mb-1.5 block text-sm font-medium" for="title">
            {t('blog.titleSource')}
          </label>
          <Input id="title" bind:value={title} placeholder="Titolo dell'articolo" required />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium" for="body">{t('blog.bodySource')}</label>
          <Textarea id="body" bind:value={body} rows={12} placeholder="Contenuto…" required />
        </div>
        <BusyButton type="submit" class="w-full" {busy} disabled={!title.trim() || !body.trim()}>
          {t('blog.createPost')}
        </BusyButton>
      </form>
    </Card.Content>
  </Card.Root>
</section>
