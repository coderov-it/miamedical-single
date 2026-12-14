<!--
  The customer's signed contracts, each opening its PDF. On the account home it
  lists all of them; given an order number, only that order's (its own and its
  renewals'). Nothing signed, nothing shown: a sale has no contract to miss.
-->
<script lang="ts">
  import ButtonIcon from './ButtonIcon.svelte';
  import { accountContext, say } from '~/lib/account-context';
  import { errorMessage } from '~/lib/account-state.svelte';
  import { type CustomerContract, contractPdfUrl, listContracts } from '~/lib/customer-contracts';
  import { formatDate } from '~/lib/customer-session';
  import { fill } from '~/scripts/account/copy';

  import AccountSection from './AccountSection.svelte';
  import { RETRY } from './actions';

  interface Props {
    orderNumber?: string;
  }

  const { orderNumber }: Props = $props();

  const { copy, session, renewal } = accountContext();

  let all = $state.raw<CustomerContract[]>([]);
  let failure = $state.raw<unknown>(null);

  const rows = $derived(
    orderNumber ? all.filter((contract) => contract.orderNumber === orderNumber) : all,
  );

  async function load() {
    try {
      all = await listContracts();
      failure = null;
    } catch (error) {
      if (session.escalate(error)) return;
      failure = error;
    }
  }

  /* Again after each renewal, which signs a new contract. */
  $effect(() => {
    void renewal.placed;
    void load();
  });

  function caption(contract: CustomerContract): string {
    const signed = contract.signedAt
      ? fill(say(copy, 'account.contracts.signedOn'), { date: formatDate(contract.signedAt) })
      : '';
    return [orderNumber ? '' : contract.orderNumber, signed].filter(Boolean).join(' · ');
  }
</script>

{#if failure}
  <AccountSection class="mt-6" title={say(copy, 'account.contracts.title')}>
    <p class="text-danger text-sm" role="status">
      {errorMessage(failure, say(copy, 'account.retry'))}
    </p>
    <button class="{RETRY} mt-3" type="button" onclick={() => void load()}>
      <ButtonIcon name="refresh" />
      {say(copy, 'retry')}
    </button>
  </AccountSection>
{:else if rows.length > 0}
  <AccountSection class="mt-6" title={say(copy, 'account.contracts.title')} flush>
    <ul class="divide-hair divide-y">
      {#each rows as contract (contract.number)}
        <li class="mid:px-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-5 py-4">
          <div class="min-w-0">
            <span class="block font-bold whitespace-nowrap">{contract.number}</span>
            <span class="text-ink-2 mt-0.5 block text-[14px]">{caption(contract)}</span>
          </div>
          <a
            class="{RETRY} no-underline"
            href={contractPdfUrl(contract.number)}
            target="_blank"
            rel="noopener"
            data-astro-prefetch="false"
            aria-label="{say(copy, 'account.contracts.openPdf')} {contract.number}"
          >
            <ButtonIcon name="document" />
            {say(copy, 'account.contracts.openPdf')}
          </a>
        </li>
      {/each}
    </ul>
  </AccountSection>
{/if}
