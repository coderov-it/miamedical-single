<!--
  "Pay now" on an unpaid order in the customer area, until its deadline.

    order MIA-2026-001042, pending, unpaid, payBy 13 Nov 10:00
    → "Your order is waiting for payment" · "Pay by 13/11/26, 10:00…" · [Pay now]
    → POST /api/customer/payments/orders/MIA-2026-001042 → the gateway's page

  Shown only while `payBy` is set: the server clears it once the order is paid,
  cancelled, or past its deadline. Flow: docs/code/online-payments.md.

  An `on_delivery` order never has a `payBy` and no "Pay now": while it is unpaid
  the panel says "Pay on delivery" instead, and the order shows paid once staff
  record the money.
-->
<script lang="ts">
  import ButtonIcon from './ButtonIcon.svelte';
  import { accountContext, say } from '~/lib/account-context';
  import { API_BASE } from '~/lib/api-base';
  import type { CustomerOrderDetail } from '~/lib/customer-session';
  import { fill } from '~/scripts/account/copy';
  import { documentLocale } from '~/scripts/locale';
  import { goToPayment, payOrder } from '~/scripts/payment/client';

  import { PRIMARY } from './actions';
  import { NOTICE_ERROR, SPINNER } from './fields';

  interface Props {
    order: CustomerOrderDetail;
  }

  const { order }: Props = $props();
  const { copy } = accountContext();

  let busy = $state(false);
  let failed = $state(false);

  function formatDue(iso: string | null): string {
    if (!iso) return '';
    const format = new Intl.DateTimeFormat(documentLocale(), {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    return format.format(new Date(iso));
  }

  const due = $derived(formatDue(order.payBy));
  const owedOnDelivery = $derived(
    order.paymentMethod === 'on_delivery' &&
      order.paymentStatus === 'unpaid' &&
      order.status !== 'cancelled',
  );
  const payLabel = $derived(busy ? 'openingPayment' : 'payNow');

  async function pay() {
    /* Re-entry guard, NOT a `disabled` — see fields.ts. */
    if (busy) return;
    busy = true;
    failed = false;
    try {
      goToPayment(await payOrder(API_BASE, order.number), copy.routes.paymentResult);
    } catch {
      failed = true;
      busy = false;
    }
  }
</script>

{#if owedOnDelivery}
  <div
    class="bg-tint border-hair mt-5 flex flex-col items-start gap-1.5 rounded-xl border px-5 py-4"
  >
    <strong class="text-[16px]">{say(copy, 'onDeliveryTitle')}</strong>
    <p class="text-ink-2 text-[15px]">{say(copy, 'account.order.onDeliveryDetail')}</p>
  </div>
{:else if order.payBy}
  <div
    class="bg-tint mt-5 flex flex-col items-start gap-3 rounded-xl border-2 border-accent px-5 py-4"
  >
    <strong class="text-[16px]">{say(copy, 'orderAwaitingPayment')}</strong>
    <p class="text-ink-2 text-[15px]">{fill(say(copy, 'account.order.payBy'), { time: due })}</p>
    {#if failed}
      <p class={NOTICE_ERROR} role="alert">{say(copy, 'payment.openFailed')}</p>
    {/if}
    <button class={PRIMARY + ' group'} type="button" aria-busy={busy} onclick={pay}>
      <span class={SPINNER} aria-hidden="true"></span>
      <ButtonIcon name="card" class="group-aria-busy:hidden" />
      {say(copy, payLabel)}
    </button>
  </div>
{/if}
