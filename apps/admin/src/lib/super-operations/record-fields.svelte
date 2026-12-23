<!--
  Everything picked from the database: the order, the customer, and what the
  picked order says now.
-->
<script lang="ts">
  import type { SuperOperationCode } from '@mia/validators';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';

  import { api } from '#lib/api.ts';
  import SearchSelect from '#lib/components/search-select.svelte';
  import StatusBadge from '#lib/components/status-badge.svelte';
  import { formatDateTime, orDash } from '#lib/format.ts';
  import { unwrap } from '#lib/request.ts';
  import { t } from '#lib/ui-text/index.ts';

  import { ACTIONS } from './actions.ts';
  import Field from './field.svelte';
  import { withOrder, type FieldKey, type FormValues } from './form-values.ts';
  import type { CustomerOption, OrderOption } from './types.ts';

  interface Props {
    operation: SuperOperationCode;
    values: FormValues;
    errors: Record<string, string>;
    onClear: (key: FieldKey) => void;
  }

  let { operation, values = $bindable(), errors, onClear }: Props = $props();

  const record = $derived(ACTIONS[operation].record);
  const needsCustomer = $derived(record === 'customer' || operation === 'order.assign_customer');

  const loadOrders = async (q: string, signal: AbortSignal) =>
    unwrap<OrderOption[]>(
      await api.api.admin['super-operations'].orders.$get(
        { query: { q, operation } },
        { init: { signal } },
      ),
    );

  const loadCustomers = async (q: string, signal: AbortSignal) =>
    unwrap<CustomerOption[]>(
      await api.api.admin['super-operations'].customers.$get(
        { query: { q, operation } },
        { init: { signal } },
      ),
    );

  function pickOrder(order: OrderOption | null) {
    values = withOrder(values, order);
    onClear('orderId');
    onClear('startDate');
    onClear('endDate');
  }
</script>

{#if record === 'order'}
  <Field name="orderId" label={t('superOps.order')} error={errors.orderId}>
    {#snippet children({ id, errorId })}
      <SearchSelect
        {id}
        value={values.order}
        load={loadOrders}
        getId={(order) => order.id}
        getLabel={(order) => order.label}
        getHint={(order) => order.hint}
        placeholder={t('superOps.chooseOrder')}
        invalid={Boolean(errors.orderId)}
        describedBy={errorId}
        onChange={pickOrder}
      />
    {/snippet}
  </Field>

  {#if values.order && operation === 'order.undo_status' && values.order.undoTo}
    <p class="flex items-center gap-2 rounded-lg bg-muted px-3 py-2.5">
      <StatusBadge status={values.order.status} />
      <ArrowRightIcon class="size-4 text-muted-foreground" aria-label={t('superOps.becomes')} />
      <StatusBadge status={values.order.undoTo} />
    </p>
  {:else if values.order && operation === 'order.extend_payment'}
    <p class="rounded-lg bg-muted px-3 py-2.5">
      {t('superOps.currentDeadline', { date: formatDateTime(values.order.paymentDueAt) })}
    </p>
  {:else if values.order && operation === 'order.assign_customer'}
    <p class="rounded-lg bg-muted px-3 py-2.5 break-all">
      {t('superOps.currentCustomer', { email: orDash(values.order.customerEmail) })}
    </p>
  {/if}
{/if}

{#if needsCustomer}
  <Field name="customerId" label={t('superOps.customer')} error={errors.customerId}>
    {#snippet children({ id, errorId })}
      <SearchSelect
        {id}
        value={values.customer}
        load={loadCustomers}
        getId={(customer) => customer.id}
        getLabel={(customer) => customer.label}
        getHint={(customer) => customer.hint}
        placeholder={t('superOps.chooseCustomer')}
        invalid={Boolean(errors.customerId)}
        describedBy={errorId}
        onChange={(customer) => {
          values.customer = customer;
          onClear('customerId');
        }}
      />
    {/snippet}
  </Field>
{/if}
