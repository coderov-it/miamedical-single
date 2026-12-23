<!-- One line per changed field: what it was, what it is now. -->
<script lang="ts">
  import type { SuperOperationField, SuperOperationValues } from '@mia/validators';

  import { EM_DASH, orDash } from '#lib/format.ts';
  import { dateEventValue, formatDays } from '#lib/orders/date-events.ts';
  import { orderStatusMeta, paymentStatusMeta } from '#lib/orders/status.ts';
  import { t, type MessageKey } from '#lib/ui-text/index.ts';

  import { changedFields, type FieldChange } from './history-changes.ts';

  interface Props {
    before: SuperOperationValues | null;
    after: SuperOperationValues | null;
  }

  let { before, after }: Props = $props();

  const changes = $derived(changedFields(before, after));

  const LABEL_KEYS: Record<SuperOperationField, MessageKey> = {
    name: 'superOps.fieldName',
    email: 'superOps.email',
    phone: 'superOps.phone',
    active: 'superOps.fieldActive',
    hasPassword: 'superOps.fieldHasPassword',
    status: 'superOps.fieldStatus',
    paymentStatus: 'superOps.fieldPaymentStatus',
    startDate: 'superOps.startDate',
    endDate: 'superOps.endDate',
    payBefore: 'superOps.payBefore',
    customer: 'superOps.customer',
    stock: 'superOps.fieldStock',
  };

  function show(field: SuperOperationField, value: FieldChange['before']): string {
    if (value === null || value === '') return EM_DASH;
    if (typeof value === 'boolean') return t(value ? 'common.yes' : 'common.no');
    const text = String(value);
    if (field === 'status') return orderStatusMeta(text).label;
    if (field === 'paymentStatus') return paymentStatusMeta(text).label;
    if (field === 'startDate' || field === 'endDate') return formatDays(text);
    if (field === 'payBefore') return dateEventValue('paymentDeadline', text);
    return orDash(text);
  }
</script>

{#if changes.length > 0}
  <div class="overflow-x-auto">
    <table class="w-full text-left">
      <thead class="text-xs text-muted-foreground">
        <tr class="border-b">
          <th scope="col" class="py-1.5 pr-3 font-medium">{t('superOps.columnField')}</th>
          <th scope="col" class="py-1.5 pr-3 font-medium">{t('superOps.columnBefore')}</th>
          <th scope="col" class="py-1.5 font-medium">{t('superOps.columnNow')}</th>
        </tr>
      </thead>
      <tbody>
        {#each changes as change (change.field)}
          <tr class="border-b last:border-0">
            <th scope="row" class="py-1.5 pr-3 font-normal text-muted-foreground">
              {t(LABEL_KEYS[change.field])}
            </th>
            <td class="py-1.5 pr-3 break-all">{show(change.field, change.before)}</td>
            <td class="py-1.5 font-medium break-all">{show(change.field, change.after)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
