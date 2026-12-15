<script lang="ts">
  import PlusIcon from '@lucide/svelte/icons/plus';
  import {
    durationLabel,
    perUnitLabel,
    pricingModeLabel,
    rentalUnitOptions,
    unitLabel,
  } from '@mia/i18n';
  import { P } from '@mia/permissions';
  import { untrack } from 'svelte';
  import { toast } from 'svelte-sonner';

  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Select from '#lib/components/ui/select/index.js';
  import { api } from '#lib/api.ts';
  import InfoHint from '#lib/components/info-hint.svelte';
  import MoneyInput from '#lib/components/money-input.svelte';
  import SortableList from '#lib/components/sortable-list.svelte';
  import TranslatedInput from '#lib/components/translated-input.svelte';
  import { errorFields, errorMessage, unwrap } from '#lib/request.ts';
  import { session } from '#lib/session.svelte.ts';
  import { SOURCE_LANGUAGE, textFor } from '#lib/i18n/index.ts';
  import { uiLang } from '#lib/ui-lang.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';
  import type { AdminProduct, Localized, TabProps } from './shared';
  import { localizedOf, localizedOrNull, sameAsSaved } from './shared';
  import DeliveryFeeField from './DeliveryFeeField.svelte';
  import TabPanel from './tab-panel.svelte';

  let { product, onSaved, dirty }: TabProps = $props();

  const SECTION = 'pricing';

  type RentalUnit = 'hour' | 'day';

  /**
   * `code` is carried but never edited: an order line records it, so renaming
   * or re-pricing a package must not rewrite what past orders point at. New
   * rows derive one from the package's own identity (duration + unit) and it
   * is frozen from then on.
   */
  interface PackageEdit {
    uid: string;
    code: string;
    name: Localized;
    price: string;
    /** A string, not a number: an empty field while typing is not 0. */
    duration: string;
    unit: RentalUnit;
  }

  const toEdit = (item: AdminProduct['rentalPackages'][number]): PackageEdit => ({
    uid: item.code,
    code: item.code,
    name: localizedOf(item.name),
    price: item.price,
    duration: String(item.duration),
    unit: item.unit,
  });

  const snapshot = (source: AdminProduct) => ({
    basePrice: source.basePrice ?? '0.00',
    marketingRate: source.marketingRate ?? '',
    deliveryFee: source.deliveryFee ?? '',
    rentalUnit: (source.rentalUnit ?? 'day') as RentalUnit,
  });

  /** `uid` is presentation-only, so it must not count towards dirtiness. */
  const comparable = (rows: PackageEdit[]) => rows.map(({ uid: _uid, ...rest }) => rest);

  let form = $state(untrack(() => snapshot(product)));
  let saved = $state(untrack(() => snapshot(product)));
  let packages = $state(untrack(() => product.rentalPackages.map(toEdit)));
  let savedPackages = $state(untrack(() => comparable(packages)));

  let seededFor = $state(untrack(() => product.id));

  /** Back to what the server last returned — drops this tab's unsaved edits. */
  function discard() {
    form = snapshot(product);
    saved = snapshot(product);
    packages = product.rentalPackages.map(toEdit);
    savedPackages = comparable(packages);
  }

  $effect(() => {
    if (product.id === seededFor) return;
    seededFor = product.id;
    discard();
  });

  const isRental = $derived(product.pricingMode === 'rental');
  const isDirty = $derived(
    !sameAsSaved(form, saved) || !sameAsSaved(comparable(packages), savedPackages),
  );
  $effect(() => dirty.set(SECTION, isDirty));

  const blocked = $derived.by(() => {
    if (!session.can(P.PRODUCT_UPDATE)) return t('products.needUpdatePermission');
    if (!session.can(P.PRODUCT_PRICE)) return t('products.needPricePermission');
    return undefined;
  });

  /** Matches `RentalPackagesSchema` — the server rejects a 16th, and a zeroth. */
  const MAX_PACKAGES = 15;
  const MIN_PACKAGES = 1;
  const unitOptions = $derived(rentalUnitOptions(uiLang.current));
  const perUnit = $derived(perUnitLabel(form.rentalUnit, uiLang.current));

  let saving = $state(false);
  let error = $state<string | null>(null);
  let fields = $state<Record<string, string>>({});

  /** `7-day`, `12-hour` — machine tokens, deduped against the rows in hand. */
  function deriveCode(duration: string, unit: RentalUnit): string {
    const base = `${Number(duration) || 1}-${unit}`;
    if (!packages.some((item) => item.code === base)) return base;
    for (let n = 2; ; n++) {
      const candidate = `${base}-${n}`;
      if (!packages.some((item) => item.code === candidate)) return candidate;
    }
  }

  function add() {
    const unit = form.rentalUnit;
    packages.push({
      uid: crypto.randomUUID(),
      code: deriveCode('1', unit),
      name: { [SOURCE_LANGUAGE]: '' },
      price: '0.00',
      duration: '1',
      unit,
    });
  }

  async function save() {
    saving = true;
    error = null;
    fields = {};

    try {
      const updated = await unwrap<AdminProduct>(
        await api.api.admin.products[':id'].$patch({
          param: { id: product.id },
          json: {
            deliveryFee: form.deliveryFee.trim() ? form.deliveryFee : null,
            /* Each mode sends only its own figure. The other is rejected by the
               service and by a CHECK — a rental has no rate, and a fixed product
               has nothing to advertise a rate for. */
            ...(isRental
              ? {
                  marketingRate: form.marketingRate.trim() ? form.marketingRate : null,
                  rentalUnit: form.rentalUnit,
                  rentalPackages: packages.map((item) => ({
                    code: item.code,
                    /* The source language is mandatory; fall back to the
                       composed duration label so an unnamed row saves as
                       "7 giorni" rather than failing validation on an empty
                       string. `localizedOrNull` carries every language the
                       operator filled in — writing the pair out here is what
                       dropped a French package name on every save. */
                    name: localizedOrNull(item.name) ?? {
                      [SOURCE_LANGUAGE]: durationLabel(
                        Number(item.duration) || 1,
                        item.unit,
                        SOURCE_LANGUAGE,
                      ),
                    },
                    price: item.price,
                    duration: Number(item.duration) || 1,
                    unit: item.unit,
                  })),
                }
              : { basePrice: form.basePrice }),
          },
        }),
      );
      saved = snapshot(updated);
      form = snapshot(updated);
      packages = updated.rentalPackages.map(toEdit);
      savedPackages = comparable(packages);
      dirty.clear(SECTION);
      onSaved(updated);
      toast.success(t('products.pricingSaved'));
    } catch (err) {
      error = errorMessage(err);
      fields = errorFields(err);
    } finally {
      saving = false;
    }
  }
</script>

<TabPanel
  title={t('products.tabPricing')}
  dirty={isDirty}
  {saving}
  {error}
  onSave={save}
  onDiscard={discard}
  disabledReason={blocked}
>
  <div class="space-y-6">
    <div class="max-w-md space-y-4">
      <!--
        Shown but never editable: the update schema omits the field and the repo
        never lists the column. Hiding it entirely would be worse — the mode is
        the single most consequential thing about a product's pricing, and it
        belongs on the pricing tab even when it cannot be changed.
      -->
      <div>
        <Label class="mb-1.5" for="pricing-mode">{t('products.pricingMode')}</Label>
        <Input
          id="pricing-mode"
          value={pricingModeLabel(isRental ? 'rental' : 'fixed', uiLang.current)}
          disabled
        />
        <p class="mt-1 text-xs text-muted-foreground">
          {t('products.pricingModeHint')}
        </p>
      </div>

      {#if isRental}
        <!--
          The unit is part of the marketing rate, not a billing choice: nothing
          is billed per day any more — the package the customer picks carries
          its own duration and unit. This still seeds the unit of a NEW package
          row and labels the storefront headline, which is why it stays a field
          rather than becoming a constant.
        -->
        <div>
          <div class="mb-1.5 flex items-center gap-2">
            <Label for="marketing-rate">{t('products.marketingRate')}</Label>
            <InfoHint label={t('products.marketingRateAbout')}>
              <p class="font-medium text-foreground">{t('products.marketingRateHintTitle')}</p>
              <p>
                {t('products.marketingRateHintBody', { per: perUnit })}
              </p>
            </InfoHint>
          </div>
          <div class="flex items-center gap-2">
            <MoneyInput
              id="marketing-rate"
              label={t('products.marketingRate')}
              hideLabel
              bind:value={form.marketingRate}
              error={fields.marketingRate}
              suffix={product.currency}
            />
            <span class="text-sm text-muted-foreground">{t('products.perWord')}</span>
            <Select.Root type="single" bind:value={form.rentalUnit}>
              <Select.Trigger class="w-28" aria-label={t('products.marketingUnitAria')}>
                {unitLabel(form.rentalUnit, uiLang.current, 'one')}
              </Select.Trigger>
              <Select.Content>
                {#each unitOptions as option (option.value)}
                  <Select.Item value={option.value}>{option.label}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
          </div>
          {#if fields.rentalUnit}
            <p class="mt-1 text-xs text-destructive" role="alert">{fields.rentalUnit}</p>
          {/if}
        </div>
      {:else}
        <MoneyInput
          label={t('products.basePrice')}
          bind:value={form.basePrice}
          error={fields.basePrice}
          suffix={product.currency}
        />
      {/if}

      <DeliveryFeeField
        bind:value={form.deliveryFee}
        error={fields.deliveryFee}
        currency={product.currency}
      />
    </div>

    <!--
      Nothing derives a package from anything: each is a duration sold at a
      total the operator typed. They are the ONLY way this product is priced, so
      the last one cannot be removed.
    -->
    {#if isRental}
      <div class="space-y-3 border-t pt-6">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <h3 class="text-sm font-medium">{t('products.packagesTitle')}</h3>
            <InfoHint label={t('products.packagesAbout')}>
              <p class="font-medium text-foreground">{t('products.packagesHintTitle')}</p>
              <p>
                {t('products.packagesHintBody')}
              </p>
            </InfoHint>
          </div>
          <Button
            variant="outline"
            size="sm"
            onclick={add}
            disabled={packages.length >= MAX_PACKAGES}
          >
            <PlusIcon />
            {t('products.addPackage')}
          </Button>
        </div>

        {#if fields.rentalPackages}
          <p class="text-xs text-destructive" role="alert">{fields.rentalPackages}</p>
        {/if}

        {#if packages.length === 0}
          <p
            class="rounded-lg border border-dashed border-destructive p-6 text-center text-sm text-destructive"
          >
            {t('products.packageNone')}
          </p>
        {/if}

        <SortableList
          bind:items={packages}
          label={t('products.packageLabel')}
          key={(item) => item.uid}
          describe={(item) => textFor(item.name, SOURCE_LANGUAGE) || t('products.packageFallback')}
          onRemove={(index) => {
            if (packages.length <= MIN_PACKAGES) {
              toast.error(t('products.packageMinError'));
              return;
            }
            packages.splice(index, 1);
          }}
        >
          {#snippet row(item)}
            <div class="grid flex-1 gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
              <TranslatedInput
                label={t('products.packageName')}
                bind:value={item.name}
                required={false}
                placeholder={durationLabel(Number(item.duration) || 1, item.unit, uiLang.current)}
              />

              <MoneyInput
                label={t('products.totalPrice')}
                bind:value={item.price}
                suffix={product.currency}
              />

              <div>
                <Label class="mb-1.5" for="pkg-duration-{item.uid}">{t('products.duration')}</Label>
                <Input
                  id="pkg-duration-{item.uid}"
                  type="number"
                  min="1"
                  max="3650"
                  bind:value={item.duration}
                  class="w-24 text-right tabular-nums"
                />
              </div>

              <div>
                <Label class="mb-1.5">{t('products.unit')}</Label>
                <Select.Root type="single" bind:value={item.unit}>
                  <Select.Trigger class="w-28">
                    {unitLabel(
                      item.unit,
                      uiLang.current,
                      Number(item.duration) === 1 ? 'one' : 'many',
                    )}
                  </Select.Trigger>
                  <Select.Content>
                    {#each unitOptions as option (option.value)}
                      <Select.Item value={option.value}>{option.label}</Select.Item>
                    {/each}
                  </Select.Content>
                </Select.Root>
              </div>
            </div>
          {/snippet}
        </SortableList>

        {#if packages.length >= MAX_PACKAGES}
          <p class="text-xs text-muted-foreground">
            {t('products.packagesMax', { max: MAX_PACKAGES })}
          </p>
        {/if}
      </div>
    {/if}
  </div>
</TabPanel>
