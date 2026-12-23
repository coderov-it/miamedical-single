<!-- Everything typed or ticked, except the reason. -->
<script lang="ts">
  import type { SuperOperationCode } from '@mia/validators';

  import DateField from '#lib/components/date-field.svelte';
  import { Checkbox } from '#lib/components/ui/checkbox/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import { t, type MessageKey } from '#lib/ui-text/index.ts';

  import Field from './field.svelte';
  import type { FieldKey, FormValues } from './form-values.ts';

  interface Props {
    operation: SuperOperationCode;
    values: FormValues;
    errors: Record<string, string>;
    onClear: (key: FieldKey) => void;
  }

  let { operation, values = $bindable(), errors, onClear }: Props = $props();

  type TextKey = 'firstName' | 'lastName' | 'email' | 'phone';
  interface TextInput {
    name: TextKey;
    labelKey: MessageKey;
    type: string;
    maxlength: number;
  }

  const CREATE: TextInput[] = [
    { name: 'firstName', labelKey: 'superOps.firstName', type: 'text', maxlength: 120 },
    { name: 'lastName', labelKey: 'superOps.lastName', type: 'text', maxlength: 120 },
    { name: 'email', labelKey: 'superOps.email', type: 'email', maxlength: 254 },
    { name: 'phone', labelKey: 'superOps.phone', type: 'tel', maxlength: 40 },
  ];
  const NEW_EMAIL: TextInput[] = [
    { name: 'email', labelKey: 'superOps.newEmail', type: 'email', maxlength: 254 },
  ];

  const texts = $derived.by(() => {
    if (operation === 'customer.create') return CREATE;
    if (operation === 'customer.change_email') return NEW_EMAIL;
    return [];
  });

  type DateKey = 'startDate' | 'endDate' | 'payBefore';
  const DATES: Partial<Record<SuperOperationCode, { name: DateKey; labelKey: MessageKey }[]>> = {
    'order.change_dates': [
      { name: 'startDate', labelKey: 'superOps.startDate' },
      { name: 'endDate', labelKey: 'superOps.endDate' },
    ],
    'order.extend_payment': [{ name: 'payBefore', labelKey: 'superOps.payBefore' }],
  };
</script>

{#each texts as text (text.name)}
  <Field name={text.name} label={t(text.labelKey)} error={errors[text.name]}>
    {#snippet children({ id, errorId })}
      <Input
        {id}
        type={text.type}
        maxlength={text.maxlength}
        autocomplete="off"
        bind:value={values[text.name]}
        aria-invalid={errors[text.name] ? 'true' : undefined}
        aria-describedby={errorId}
        oninput={() => onClear(text.name)}
      />
    {/snippet}
  </Field>
{/each}

{#each DATES[operation] ?? [] as date (date.name)}
  <Field name={date.name} label={t(date.labelKey)} error={errors[date.name]}>
    {#snippet children({ id })}
      <!-- Keyed: the field reads its text once, and picking an order refills the value. -->
      {#key values.order?.id}
        <DateField
          {id}
          bind:value={values[date.name]}
          invalid={Boolean(errors[date.name])}
          onChange={() => onClear(date.name)}
        />
      {/key}
    {/snippet}
  </Field>
{/each}

{#if operation === 'order.end' && values.order?.rental}
  <div class="flex items-center gap-2">
    <Checkbox id="super-op-restock" bind:checked={values.restock} />
    <Label for="super-op-restock" class="font-normal">{t('superOps.restock')}</Label>
  </div>
{/if}
