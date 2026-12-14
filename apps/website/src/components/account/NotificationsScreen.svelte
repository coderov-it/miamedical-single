<!--
  Everything the shop has told this customer, newest first.

  No heading and no breadcrumb of its own — the shell paints both from the
  screen the URL names, the same arrangement the other three screens use.

  No category rail here, unlike the back office. An operator filters because
  they are reading everybody's events; a customer has their own orders and a
  handful of rows, and a filter would be three controls in front of a list you
  can already see the end of.
-->
<script lang="ts">
  import ButtonIcon from './ButtonIcon.svelte';
  import { accountContext, say } from '~/lib/account-context';
  import { errorMessage } from '~/lib/account-state.svelte';
  import { fill } from '~/scripts/account/copy';

  import AccountSection from './AccountSection.svelte';
  import NotificationItem from './NotificationItem.svelte';
  import MarkAllConfirm from './MarkAllConfirm.svelte';
  import NotificationPreferences from './NotificationPreferences.svelte';
  import { RETRY } from './actions';
  import LoadingState from '../primitives/LoadingState.svelte';

  const { copy, notifications } = accountContext();

  $effect(() => {
    void notifications.ensureLoaded();
  });

  const rows = $derived(notifications.rows);
  const unread = $derived(notifications.unread);

  const unreadLabel = $derived(
    fill(
      say(
        copy,
        unread === 1 ? 'account.notifications.unreadOne' : 'account.notifications.unreadMany',
      ),
      { count: unread },
    ),
  );
</script>

<NotificationPreferences />

<AccountSection title={say(copy, 'account.notifications.title')} flush={rows.length > 0}>
  <!--
    The title row carries the count and the one action that applies to the list
    as a whole. Mark-all is ABSENT with nothing unread, never present-and-
    disabled: a greyed control invites a click and then says nothing, which is
    the failure AGENTS.md § "Never block a customer" is about. An action with
    nothing to act on is not a blocked action — it is one that does not apply,
    and the count beside it already says why.
  -->
  {#snippet action()}
    {#if unread > 0}
      <!-- The count is spoken, not printed: the sidebar badge and the "Nuova"
           tags already show it, and a grey count beside the button read as stray
           text (owner, 2026-12-14). -->
      <span class="sr-only" aria-live="polite">{unreadLabel}</span>
      <MarkAllConfirm count={unread} />
    {/if}
  {/snippet}

  {#if rows.length === 0 && notifications.loading}
    <LoadingState variant="inline" label={say(copy, 'account.notifications.loading')} />
  {:else if rows.length === 0 && notifications.error}
    <div role="status">
      <p class="text-danger text-sm">
        {errorMessage(notifications.error, say(copy, 'account.retry'))}
      </p>
      <button class={RETRY + ' mt-4'} type="button" onclick={() => void notifications.refresh()}>
        <ButtonIcon name="refresh" />
        {say(copy, 'retry')}
      </button>
    </div>
  {:else if rows.length === 0}
    <div class="text-center">
      <p class="text-[15px] font-semibold">{say(copy, 'account.notifications.empty')}</p>
      <p class="text-ink-2 mx-auto mt-1.5 max-w-sm text-[14.5px] leading-6">
        {say(copy, 'account.notifications.emptyHint')}
      </p>
    </div>
  {:else}
    <ul class="divide-hair divide-y">
      {#each rows as row (row.id)}
        <NotificationItem {row} />
      {/each}
    </ul>

    {#if notifications.hasMore}
      <div class="border-hair border-t p-3 text-center">
        <button class={RETRY} type="button" onclick={() => void notifications.loadMore()}>
          <ButtonIcon name="chevron-down" />
          {say(copy, 'account.notifications.loadMore')}
        </button>
      </div>
    {/if}
  {/if}
</AccountSection>
