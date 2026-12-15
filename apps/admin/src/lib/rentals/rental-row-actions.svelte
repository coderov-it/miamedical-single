<!--
  One rental row's menu. What it offers follows the order:

    delivered, pickup missed   start return · mark as finished
    out for pickup             mark as finished
    received, fulfilled        send / copy the end-of-rental document until it is signed
    any open rental            extend · reminder · unsigned contract
-->
<script lang="ts">
  import { P } from '@mia/permissions';
  import CalendarPlusIcon from '@lucide/svelte/icons/calendar-plus';
  import CheckCircleIcon from '@lucide/svelte/icons/check-circle';
  import ClipboardCheckIcon from '@lucide/svelte/icons/clipboard-check';
  import ClipboardIcon from '@lucide/svelte/icons/clipboard';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
  import FileSignatureIcon from '@lucide/svelte/icons/file-signature';
  import MailIcon from '@lucide/svelte/icons/mail';
  import TruckIcon from '@lucide/svelte/icons/truck';
  import type { InferResponseType } from 'hono/client';
  import { toast } from 'svelte-sonner';

  import { goto } from '$app/navigation';

  import { buttonVariants } from '#lib/components/ui/button/index.js';
  import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
  import { api } from '#lib/api.ts';
  import LinkDialog from '#lib/components/link-dialog.svelte';
  import { contractSigningLink } from '#lib/contracts/signing-link.ts';
  import FinishConfirm from '#lib/rentals/finish-confirm.svelte';
  import { sendTermination, terminationSigningLink } from '#lib/rentals/termination.ts';
  import { errorMessage, unwrap } from '#lib/request.ts';
  import { canVisit } from '#lib/route-access.ts';
  import { routes } from '#lib/routes.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';

  type Rental = InferResponseType<typeof api.api.admin.rentals.$get, 200>['data'][number];

  interface Props {
    rental: Rental;
    onExtend: (target: { orderId: string; orderNumber: string }) => void;
    onChanged: () => void;
  }

  let { rental, onExtend, onChanged }: Props = $props();

  const client = api.api.admin.rentals[':id'];
  const param = $derived({ id: rental.orderId });
  const number = $derived(rental.orderNumber);

  const open = $derived(rental.status !== 'completed');
  const canStartReturn = $derived(['delivered', 'pickup_missed'].includes(rental.orderStatus));
  const canFinish = $derived(canStartReturn || rental.orderStatus === 'out_for_pickup');
  const returned = $derived(['received', 'fulfilled'].includes(rental.orderStatus));
  const canSignEnd = $derived(returned && !rental.termination?.signedAt);
  const contractUnsigned = $derived(
    open &&
      rental.contractId !== null &&
      rental.contractStatus !== 'signed' &&
      session.can(P.CONTRACT_UPDATE),
  );
  const canOpenCheck = $derived(
    rental.orderStatus === 'received' && canVisit(routes.returns, (code) => session.can(code)),
  );
  const hasMenu = $derived(open || canSignEnd || canOpenCheck);

  let acting = $state(false);
  let confirming = $state(false);
  let link = $state<{ url: string; label: string } | null>(null);

  /** Runs one request; a failure is shown verbatim, a success refreshes when it changed the row. */
  async function act(work: () => Promise<unknown>, done: string | null, changes = false) {
    acting = true;
    try {
      await work();
      if (done) toast.success(done);
      if (changes) onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      acting = false;
    }
  }

  const remind = () =>
    act(
      async () => unwrap(await client.reminder.$post({ param })),
      t('rentals.toastReminderSent', { number }),
    );
  const resendContract = () =>
    act(
      async () => unwrap(await client.contract.$post({ param })),
      t('rentals.toastContractResent', { number }),
    );
  const showContractLink = (contractId: string) =>
    act(async () => {
      const url = await contractSigningLink(contractId);
      link = { url, label: t('contracts.signingLink') };
    }, null);
  const startReturn = () =>
    act(
      async () => unwrap(await client.return.$post({ param })),
      t('rentals.toastReturnStarted', { number }),
      true,
    );
  const finish = () => {
    confirming = false;
    return act(
      async () => unwrap(await client.finish.$post({ param })),
      t('rentals.toastFinished', { number }),
      true,
    );
  };
  const sendEnd = () =>
    act(() => sendTermination(rental.orderId), t('rentals.toastTerminationSent', { number }), true);
  const showEndLink = () =>
    act(async () => {
      const url = await terminationSigningLink(rental.orderId);
      link = { url, label: t('rentals.terminationLink') };
    }, null);

  /** The first link may have written the document; reloading earlier would remove the dialog. */
  function closeLink() {
    link = null;
    if (returned && !rental.termination) onChanged();
  }
</script>

{#if hasMenu}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger
      class={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
      aria-label={t('rentals.rowActions')}
      disabled={acting}
    >
      <EllipsisVerticalIcon class="size-4" />
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end">
      {#if canStartReturn}
        <DropdownMenu.Item onSelect={() => void startReturn()}>
          <TruckIcon class="size-4" />
          {t('rentals.startReturn')}
        </DropdownMenu.Item>
      {/if}
      {#if canFinish}
        <DropdownMenu.Item onSelect={() => (confirming = true)}>
          <CheckCircleIcon class="size-4" />
          {t('rentals.markFinished')}
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
      {/if}
      {#if canSignEnd}
        <DropdownMenu.Item onSelect={() => void sendEnd()}>
          <FileSignatureIcon class="size-4" />
          {t('rentals.sendTermination')}
        </DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => void showEndLink()}>
          <ClipboardIcon class="size-4" />
          {t('rentals.copyTerminationLink')}
        </DropdownMenu.Item>
      {/if}
      {#if canOpenCheck}
        <DropdownMenu.Item onSelect={() => void goto(routes.returns)}>
          <ClipboardCheckIcon class="size-4" />
          {t('rentals.openReturnCheck')}
        </DropdownMenu.Item>
      {/if}
      {#if open}
        {#if rental.openExtensionStatus}
          <DropdownMenu.Item onSelect={() => void goto(routes.orderDetail(rental.orderId))}>
            <CalendarPlusIcon class="size-4" />
            {t('rentals.openExtension')}
          </DropdownMenu.Item>
        {:else}
          <DropdownMenu.Item
            onSelect={() => onExtend({ orderId: rental.orderId, orderNumber: number })}
          >
            <CalendarPlusIcon class="size-4" />
            {t('rentals.extendRental')}
          </DropdownMenu.Item>
        {/if}
        <DropdownMenu.Item onSelect={() => void remind()}>
          <MailIcon class="size-4" />
          {t('rentals.sendReminder')}
        </DropdownMenu.Item>
      {/if}
      {#if contractUnsigned}
        <DropdownMenu.Separator />
        <DropdownMenu.Item onSelect={() => void resendContract()}>
          <FileSignatureIcon class="size-4" />
          {t('rentals.resendContract')}
        </DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => void showContractLink(rental.contractId!)}>
          <ClipboardIcon class="size-4" />
          {t('rentals.copySigningLink')}
        </DropdownMenu.Item>
      {/if}
    </DropdownMenu.Content>
  </DropdownMenu.Root>

  <FinishConfirm
    orderNumber={confirming ? number : null}
    onClose={() => (confirming = false)}
    onConfirm={() => void finish()}
  />
  <LinkDialog {number} label={link?.label ?? ''} url={link?.url ?? null} onClose={closeLink} />
{/if}
