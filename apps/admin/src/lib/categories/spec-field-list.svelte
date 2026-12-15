<!--
  The spec fields on a category — the thing that actually makes the storefront
  filterable and comparable, and the densest editor in the admin.

  Rows are collapsed by default and shaded one step down from the sheet body
  (`bg-muted/30`), with their contents back on `bg-card`. That two-step nesting
  is what keeps twenty rows legible; a flat list of twenty open forms is not.

  A row with no label shows a red dot rather than an empty heading. "Untitled"
  reads like a name; the dot reads like unfinished work, which is what it is.
-->
<script lang="ts">
  import { optionsOf, VALUE_TYPE } from '@mia/i18n';
  import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
  import ChevronUpIcon from '@lucide/svelte/icons/chevron-up';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import { flip } from 'svelte/animate';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as ButtonGroup from '#lib/components/ui/button-group/index.js';
  import * as Collapsible from '#lib/components/ui/collapsible/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Select from '#lib/components/ui/select/index.js';
  import { Switch } from '#lib/components/ui/switch/index.js';
  import { cn } from '#lib/utils.js';
  import IconPicker from '#lib/components/icon-picker.svelte';
  import TranslatedInput from '#lib/components/translated-input.svelte';
  import { useContentLang } from '#lib/content-lang.svelte.ts';
  import { Reorder } from '#lib/reorder.svelte.ts';
  import { SOURCE_LANGUAGE, textFor } from '#lib/i18n/index.ts';
  import { uiLang } from '#lib/ui-lang.svelte.ts';
  import { type MessageKey, t } from '#lib/ui-text/index.ts';
  import OptionListEditor from './option-list-editor.svelte';
  import { isSelectType, type SpecEdit } from './spec-edit';

  interface Props {
    specs: SpecEdit[];
    disabled?: boolean;
  }

  let { specs = $bindable(), disabled = false }: Props = $props();

  // The sheet's IT/EN tabs — row titles follow what is being edited.
  const contentLang = useContentLang();

  /**
   * Open state is keyed by the row's stable `uid`, not its index — splicing a
   * row out of the middle would otherwise leave the wrong row expanded.
   */
  let open = $state<Record<string, boolean>>({});

  function add() {
    const spec: SpecEdit = {
      uid: crypto.randomUUID(),
      key: '',
      label: { it: '' },
      helpText: { it: '' },
      valueType: 'single_select',
      unit: '',
      isRequired: false,
      isFilterable: true,
      isComparable: true,
      icon: null,
      tips: '',
      options: [],
    };
    specs.push(spec);
    open[spec.uid] = true;
  }

  function remove(index: number) {
    const [removed] = specs.splice(index, 1);
    if (removed) delete open[removed.uid];
  }

  const reorder = new Reorder();

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= specs.length) return;
    const [row] = specs.splice(index, 1);
    if (!row) return;
    specs.splice(target, 0, row);
    reorder.mark(row.uid);
  }

  /* Falls back to the source language: a row heading must never be blank while
     the form sits on a language this spec has not been translated into. */
  const title = (spec: SpecEdit) =>
    textFor(spec.label, contentLang.current) || textFor(spec.label, SOURCE_LANGUAGE);

  /** Labels and hints are keys — `t()` runs in the markup, so a language switch re-renders. */
  const TOGGLES: {
    key: 'isFilterable' | 'isComparable' | 'isRequired';
    label: MessageKey;
    hint: MessageKey;
  }[] = [
    {
      key: 'isFilterable',
      label: 'categories.toggleFilterLabel',
      hint: 'categories.toggleFilterHint',
    },
    {
      key: 'isComparable',
      label: 'categories.toggleComparableLabel',
      hint: 'categories.toggleComparableHint',
    },
    {
      key: 'isRequired',
      label: 'categories.toggleRequiredLabel',
      hint: 'categories.toggleRequiredHint',
    },
  ];

  const valueTypes = $derived(optionsOf(VALUE_TYPE, uiLang.current));
  const valueTypeName = (value: string) =>
    valueTypes.find((type) => type.value === value)?.label ?? value;
</script>

<!-- No tooltip: on a row this dense it lands on top of the field it belongs to.
     `aria-label` is what actually has to carry the meaning. -->
{#snippet moveButton(index: number, up: boolean, name: string)}
  <Button
    variant="outline"
    size="icon-sm"
    disabled={disabled || (up ? index === 0 : index === specs.length - 1)}
    onclick={() => move(index, up ? -1 : 1)}
    aria-label={t(up ? 'components.moveUp' : 'components.moveDown', {
      name: name || t('categories.specFieldFallback'),
    })}
  >
    {#if up}
      <ChevronUpIcon />
    {:else}
      <ChevronDownIcon />
    {/if}
  </Button>
{/snippet}

<div class="space-y-2">
  {#each specs as spec, index (spec.uid)}
    {@const label = title(spec)}
    <!-- `animate:flip` has to sit on an element and `Collapsible.Root` is a
         component, so the row gets a wrapper to carry the slide and the ring. -->
    <div
      animate:flip={reorder.flip}
      class={cn('rounded-lg transition-shadow duration-500', reorder.ring(spec.uid))}
    >
      <Collapsible.Root
        bind:open={() => open[spec.uid] ?? false, (value: boolean) => (open[spec.uid] = value)}
        class="overflow-hidden rounded-lg border bg-muted/30"
      >
        <div class="flex items-center gap-2 px-2 py-1.5">
          <Collapsible.Trigger
            class="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-muted"
          >
            <ChevronRightIcon
              class={cn(
                'size-4 shrink-0 text-muted-foreground transition-transform',
                open[spec.uid] && 'rotate-90',
              )}
            />
            {#if label}
              <span class="truncate text-sm font-medium">{label}</span>
            {:else}
              <span class="flex items-center gap-1.5 text-sm text-muted-foreground">
                <span class="size-1.5 rounded-full bg-destructive"></span>
                {t('categories.specNoName')}
              </span>
            {/if}
            {#if spec.key}
              <code class="truncate font-mono text-xs text-muted-foreground">{spec.key}</code>
            {/if}
            <span class="ml-auto shrink-0 text-xs text-muted-foreground">
              {valueTypeName(spec.valueType)}
            </span>
          </Collapsible.Trigger>

          <div class="flex shrink-0 items-center gap-1.5">
            <!-- Buttons rather than drag: reordering twenty rows by keyboard has
               to work, and it is the only reorder that works on touch too. A
               rotated grip icon used to stand in for "up", with no "down" at
               all — an attached pair says which way each one goes. -->
            {#if specs.length > 1}
              <ButtonGroup.Root>
                {@render moveButton(index, true, label)}
                {@render moveButton(index, false, label)}
              </ButtonGroup.Root>
            {/if}
            <Button
              variant="ghost"
              size="icon-sm"
              class="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              {disabled}
              onclick={() => remove(index)}
              aria-label={t('components.removeNamed', {
                name: label || t('categories.specFieldFallback'),
              })}
            >
              <Trash2Icon />
            </Button>
          </div>
        </div>

        <Collapsible.Content>
          <div class="space-y-4 border-t bg-card p-4">
            <div class="grid gap-4 sm:grid-cols-2">
              <TranslatedInput
                label={t('categories.specLabel')}
                bind:value={spec.label}
                placeholder="Larghezza seduta"
              />
              <div>
                <Label class="mb-1.5" for="spec-key-{spec.uid}">{t('categories.specKey')}</Label>
                <Input
                  id="spec-key-{spec.uid}"
                  bind:value={spec.key}
                  placeholder="larghezza_seduta"
                  class="font-mono"
                />
                <p class="mt-1 text-xs text-muted-foreground">
                  {t('categories.specKeyHint')}
                </p>
              </div>
            </div>

            <div class="grid gap-4 sm:grid-cols-[1fr_auto]">
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label class="mb-1.5">{t('categories.specValueType')}</Label>
                  <Select.Root type="single" bind:value={spec.valueType}>
                    <Select.Trigger class="w-full">
                      {valueTypes.find((type) => type.value === spec.valueType)?.label ??
                        t('categories.specChooseType')}
                    </Select.Trigger>
                    <Select.Content>
                      {#each valueTypes as type (type.value)}
                        <Select.Item value={type.value}>{type.label}</Select.Item>
                      {/each}
                    </Select.Content>
                  </Select.Root>
                </div>

                <!-- Only numbers carry a unit, so the field appears with them. -->
                {#if spec.valueType === 'number' || spec.valueType === 'number_range'}
                  <div>
                    <Label class="mb-1.5" for="spec-unit-{spec.uid}">
                      {t('categories.specUnit')}
                    </Label>
                    <Input id="spec-unit-{spec.uid}" bind:value={spec.unit} placeholder="cm" />
                  </div>
                {/if}
              </div>

              <IconPicker label={t('categories.fieldIcon')} bind:value={spec.icon} compact />
            </div>

            <TranslatedInput
              label={t('categories.specHelpText')}
              bind:value={spec.helpText}
              required={false}
              multiline
              rows={2}
              placeholder={t('categories.specHelpPlaceholder')}
            />

            {#if isSelectType(spec.valueType)}
              <OptionListEditor bind:options={spec.options} {disabled} />
            {/if}

            <div class="grid gap-3 rounded-lg border bg-muted/40 p-3 sm:grid-cols-3">
              {#each TOGGLES as toggle (toggle.key)}
                <div class="flex items-start gap-2.5">
                  <Switch
                    id="{toggle.key}-{spec.uid}"
                    checked={spec[toggle.key]}
                    onCheckedChange={(checked) => (spec[toggle.key] = checked)}
                    {disabled}
                  />
                  <div class="min-w-0">
                    <Label for="{toggle.key}-{spec.uid}" class="text-sm">{t(toggle.label)}</Label>
                    <p class="mt-0.5 text-xs leading-snug text-muted-foreground">
                      {t(toggle.hint)}
                    </p>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        </Collapsible.Content>
      </Collapsible.Root>
    </div>
  {:else}
    <div class="rounded-lg border border-dashed p-6 text-center">
      <p class="text-sm text-muted-foreground">{t('categories.specEmpty')}</p>
    </div>
  {/each}

  <Button type="button" variant="outline" size="sm" {disabled} onclick={add}>
    <PlusIcon />
    {t('categories.specAdd')}
  </Button>
</div>
