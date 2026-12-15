<!--
  How a checkout order is paid, and — for an on-delivery order still unpaid — the
  way to record the money once the courier or the shop has it. Card orders are paid
  by the gateway, so they only show the method. Docs: docs/code/online-payments.md.
-->
<script lang="ts">
  import { P } from '@mia/permissions';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Card from '#lib/components/ui/card/index.js';
  import OrderPaymentDialog from '#lib/orders/order-payment-dialog.svelte';
  import type { OrderDetail } from '#lib/orders/types.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';

  interface Props {
    order: OrderDetail;
    onUpdated: (order: OrderDetail) => void;
  }

  let { order, onUpdated }: Props = $props();

  let paymentOpen = $state(false);

  const onDelivery = $derived(order.paymentMethod === 'on_delivery');
  const owed = $derived(
    onDelivery && order.status === 'pending' && order.paymentStatus === 'unpaid',
  );
</script>

<Card.Root class="gap-0 py-0">
  <div class="border-b px-4 py-2.5 text-sm font-medium">{t('orders.paymentMethodTitle')}</div>
  <div class="space-y-3 p-4 text-sm">
    <p class="font-medium">
      {t(onDelivery ? 'orders.paymentMethodOnDelivery' : 'orders.paymentMethodCard')}
    </p>
    {#if owed}
      <p class="text-muted-foreground">{t('orders.paymentOnDeliveryHint')}</p>
      {#if session.can(P.PAYMENT_UPDATE)}
        <Button size="sm" variant="outline" onclick={() => (paymentOpen = true)}>
          {t('newOrder.recordPayment')}
        </Button>
      {/if}
    {/if}
  </div>
</Card.Root>

{#if paymentOpen}
  <OrderPaymentDialog {order} open onClose={() => (paymentOpen = false)} {onUpdated} />
{/if}
