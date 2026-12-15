<!--
  Minimal create: Italian title and slug, category, pricing mode, price.
  Everything else belongs in the full editor this redirects into — a
  twelve-section form before the product exists is how drafts never get made.

  Two exceptions, both because they cannot be deferred. The pricing mode is
  permanent, and this is the only place it can ever be chosen. And a rental's
  first PACKAGE is its price — a rental with none has none, and the CHECK on
  `products` refuses the row — so one is collected here and the rest later.
-->
<script lang="ts">
  import {
    durationLabel,
    perUnitLabel,
    pricingModeLabel,
    rentalUnitOptions,
    unitLabel,
  } from '@mia/i18n';
  import { P } from '@mia/permissions';
  import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
  import type { InferResponseType } from 'hono/client';
  import { toast } from 'svelte-sonner';

  import { goto } from '$app/navigation';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as RadioGroup from '#lib/components/ui/radio-group/index.js';
  import * as Select from '#lib/components/ui/select/index.js';
  import { api } from '#lib/api.ts';
  import InfoHint from '#lib/components/info-hint.svelte';
  import MoneyInput from '#lib/components/money-input.svelte';
  import PageHeader from '#lib/components/page-header.svelte';
  import { errorFields, errorMessage, unwrap } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { routes } from '#lib/routes.ts';
  import { session } from '#lib/session.svelte.ts';
  import { slugify } from '#lib/slug.ts';
  import BusyButton from '#lib/components/busy-button.svelte';
  import { uiLang } from '#lib/ui-lang.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';

  type Category = InferResponseType<typeof api.api.admin.categories.$get, 200>['data'][number];

  let title = $state('');
  let slug = $state('');
  let slugTouched = $state(false);
  let categoryId = $state('');
  let pricingMode = $state('fixed');
  let rentalUnit = $state('day');
  let basePrice = $state('0.00');
  let marketingRate = $state('');

  /**
   * A rental IS its packages, so the first one is collected HERE rather than on
   * the edit screen: without one the product has no price, and the CHECK on
   * `products` refuses the INSERT. More can be added afterwards on the pricing
   * tab, which is also where this one is renamed or re-priced.
   */
  let packageDuration = $state(1);
  let packagePrice = $state('0.00');

  let saving = $state(false);
  let error = $state<string | null>(null);
  let fields = $state<Record<string, string>>({});

  const categories = new Resource(
    () => null,
    async (_key, signal) =>
      unwrap<Category[]>(await api.api.admin.categories.$get(undefined, { init: { signal } })),
    { enabled: () => session.can(P.CATEGORY_READ) },
  );

  const categoryOptions = $derived(categories.data ?? []);
  const categoryLabel = $derived(
    categoryOptions.find((entry) => entry.id === categoryId)?.translations.it?.name ??
      t('products.newChoose'),
  );

  // The slug tracks the title until the operator edits it by hand, after which
  // it is theirs — a slug that keeps rewriting itself is unusable.
  $effect(() => {
    if (!slugTouched) slug = slugify(title);
  });

  async function save() {
    saving = true;
    error = null;
    fields = {};

    try {
      const created = await unwrap<{ id: string }>(
        await api.api.admin.products.$post({
          json: {
            categoryId,
            pricingMode: pricingMode as 'fixed',
            ...(pricingMode === 'rental'
              ? {
                  rentalUnit: rentalUnit as 'day',
                  ...(marketingRate.trim() ? { marketingRate } : {}),
                  rentalPackages: [
                    {
                      // Same shape the pricing tab derives: duration + unit.
                      code: `${packageDuration}-${rentalUnit}`,
                      name: { it: durationLabel(packageDuration, rentalUnit as 'day', 'it') },
                      price: packagePrice,
                      duration: packageDuration,
                      unit: rentalUnit as 'day',
                    },
                  ],
                }
              : { basePrice }),
            translations: { it: { title, slug } },
          },
        }),
      );
      toast.success(t('products.newCreated', { title }));
      await goto(routes.productDetail(created.id));
    } catch (err) {
      error = errorMessage(err);
      fields = errorFields(err);
      saving = false;
    }
  }
</script>

<section class="admin-page mx-auto max-w-2xl">
  <PageHeader
    eyebrow={t('nav.catalog')}
    title={t('products.newProduct')}
    description={t('products.newDescription')}
  />

  <form
    onsubmit={(event) => {
      event.preventDefault();
      void save();
    }}
  >
    <Card.Root class="gap-0 py-0">
      <div class="space-y-4 p-5">
        <div>
          <Label class="mb-1.5" for="new-title">{t('products.newTitleLabel')}</Label>
          <Input
            id="new-title"
            bind:value={title}
            required
            aria-invalid={fields['translations.it.title'] ? 'true' : undefined}
          />
          {#if fields['translations.it.title']}
            <p class="mt-1 text-xs text-destructive" role="alert">
              {fields['translations.it.title']}
            </p>
          {/if}
        </div>

        <div>
          <Label class="mb-1.5" for="new-slug">{t('products.newSlugLabel')}</Label>
          <Input
            id="new-slug"
            bind:value={slug}
            oninput={() => (slugTouched = true)}
            required
            class="font-mono"
            aria-invalid={fields['translations.it.slug'] ? 'true' : undefined}
          />
          {#if fields['translations.it.slug']}
            <p class="mt-1 text-xs text-destructive" role="alert">
              {fields['translations.it.slug']}
            </p>
          {/if}
        </div>

        <div>
          <Label class="mb-1.5">{t('products.fieldCategory')}</Label>
          <Select.Root type="single" bind:value={categoryId}>
            <Select.Trigger class="w-full">{categoryLabel}</Select.Trigger>
            <Select.Content>
              {#each categoryOptions as category (category.id)}
                <Select.Item value={category.id}>
                  {category.translations.it?.name ?? category.code}
                </Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
          {#if fields.categoryId}
            <p class="mt-1 text-xs text-destructive" role="alert">{fields.categoryId}</p>
          {/if}
        </div>
      </div>

      <!-- Visually set apart because it is the one irreversible choice here. -->
      <div class="space-y-4 border-y border-amber-500/30 bg-amber-500/5 p-5">
        <div class="flex items-start gap-2">
          <TriangleAlertIcon class="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <Label class="text-sm font-medium">{t('products.pricingMode')}</Label>
            <p class="mt-0.5 text-xs text-muted-foreground">
              {t('products.newModeWarning')}
            </p>
          </div>
        </div>

        <RadioGroup.Root bind:value={pricingMode} class="flex gap-6">
          <div class="flex items-center gap-2">
            <RadioGroup.Item value="fixed" id="mode-fixed" />
            <Label for="mode-fixed" class="font-normal">
              {pricingModeLabel('fixed', uiLang.current)}
            </Label>
          </div>
          <div class="flex items-center gap-2">
            <RadioGroup.Item value="rental" id="mode-rental" />
            <Label for="mode-rental" class="font-normal">
              {pricingModeLabel('rental', uiLang.current)}
            </Label>
          </div>
        </RadioGroup.Root>

        {#if pricingMode === 'rental'}
          <div class="flex flex-wrap items-end gap-4">
            <div>
              <Label class="mb-1.5">{t('products.newBilledPer')}</Label>
              <Select.Root type="single" bind:value={rentalUnit}>
                <Select.Trigger class="w-32">
                  {unitLabel(rentalUnit as 'day', uiLang.current)}
                </Select.Trigger>
                <Select.Content>
                  {#each rentalUnitOptions(uiLang.current) as option (option.value)}
                    <Select.Item value={option.value}>{option.label}</Select.Item>
                  {/each}
                </Select.Content>
              </Select.Root>
            </div>

            <MoneyInput
              label={t('products.newMarketingRate', {
                per: perUnitLabel(rentalUnit as 'day', uiLang.current),
              })}
              bind:value={marketingRate}
              error={fields.marketingRate}
              suffix="EUR"
            />
          </div>

          <div class="space-y-2 rounded-lg border border-dashed p-4">
            <div class="flex items-center gap-2">
              <Label class="text-sm font-medium">{t('products.newFirstPackage')}</Label>
              <InfoHint label={t('products.newFirstPackageAbout')}>
                <p class="font-medium text-foreground">{t('products.newFirstPackageHintTitle')}</p>
                <p>{t('products.newFirstPackageHintBody')}</p>
              </InfoHint>
            </div>
            <div class="flex flex-wrap items-end gap-4">
              <div>
                <Label class="mb-1.5" for="pkg-duration">{t('products.duration')}</Label>
                <Input
                  id="pkg-duration"
                  type="number"
                  min="1"
                  max="3650"
                  class="w-28"
                  bind:value={packageDuration}
                />
              </div>
              <span class="pb-2 text-sm text-muted-foreground">
                {unitLabel(
                  rentalUnit as 'day',
                  uiLang.current,
                  packageDuration === 1 ? 'one' : 'many',
                )}
              </span>
              <MoneyInput
                label={t('products.totalPrice')}
                bind:value={packagePrice}
                error={fields.rentalPackages}
                suffix="EUR"
              />
            </div>
          </div>
        {:else}
          <MoneyInput
            label={t('products.price')}
            bind:value={basePrice}
            error={fields.basePrice}
            suffix="EUR"
          />
        {/if}
      </div>

      {#if error}
        <p class="bg-destructive/5 px-5 py-3 text-sm text-destructive" role="alert">{error}</p>
      {/if}

      <div class="flex items-center justify-between gap-3 bg-muted/40 px-5 py-3">
        <Button href={routes.products} variant="destructive">{t('common.cancel')}</Button>
        <BusyButton type="submit" busy={saving} busyLabel={t('products.newCreating')}>
          {t('products.newCreate')}
        </BusyButton>
      </div>
    </Card.Root>
  </form>
</section>
