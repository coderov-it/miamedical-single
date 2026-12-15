<script lang="ts">
  import { P } from '@mia/permissions';
  import CalendarIcon from '@lucide/svelte/icons/calendar';
  import ClipboardIcon from '@lucide/svelte/icons/clipboard';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
  import FileSignatureIcon from '@lucide/svelte/icons/file-signature';
  import MailIcon from '@lucide/svelte/icons/mail';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import SearchIcon from '@lucide/svelte/icons/search';
  import type { InferResponseType } from 'hono/client';
  import { toast } from 'svelte-sonner';

  import { Badge } from '#lib/components/ui/badge/index.js';
  import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
  import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
  import * as Empty from '#lib/components/ui/empty/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import { cn } from '#lib/utils.js';
  import { api } from '#lib/api.ts';
  import LinkDialog from '#lib/components/link-dialog.svelte';
  import ListCard from '#lib/components/list-card.svelte';
  import PageHeader from '#lib/components/page-header.svelte';
  import PeriodDialog from '#lib/contracts/period-dialog.svelte';
  import { contractSigningLink } from '#lib/contracts/signing-link.ts';
  import {
    CONTRACT_STATUS_ORDER,
    contractStatusMeta,
    variantLabel,
  } from '#lib/contracts/status.ts';
  import { formatDate, relativeTime } from '#lib/format.ts';
  import { QueryDraft, QueryState } from '#lib/query-state.svelte.ts';
  import { errorMessage, unwrap, unwrapFull } from '#lib/request.ts';
  import { Resource } from '#lib/resource.svelte.ts';
  import { routes } from '#lib/routes.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';

  type ListResponse = InferResponseType<typeof api.api.admin.contracts.$get, 200>;

  const ANY = '__any';

  const query = new QueryState({ q: '', status: ANY, page: 1 });
  const draft = new QueryDraft(query);

  const contracts = new Resource(
    () => query.current,
    async (current, signal) =>
      unwrapFull<ListResponse>(
        await api.api.admin.contracts.$get(
          {
            query: {
              page: String(current.page),
              ...(current.q ? { q: current.q } : {}),
              ...(current.status !== ANY ? { status: current.status } : {}),
            },
          },
          { init: { signal } },
        ),
      ),
    { enabled: () => session.can(P.CONTRACT_READ) },
  );

  const rows = $derived(contracts.data?.data ?? []);

  let periodTarget = $state<{ id: string; number: string } | null>(null);

  async function resendContract(contractId: string, contractNumber: string) {
    try {
      await unwrap(await api.api.admin.contracts[':id'].send.$post({ param: { id: contractId } }));
      toast.success(t('contracts.toastResent', { number: contractNumber }));
      contracts.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  let link = $state<{ url: string; number: string } | null>(null);

  async function showSigningLink(id: string, number: string) {
    try {
      link = { url: await contractSigningLink(id), number };
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
</script>

<section class="admin-page">
  <PageHeader
    eyebrow={t('contracts.eyebrowSales')}
    title={t('contracts.listTitle')}
    description={t('contracts.listDescription')}
  >
    {#snippet actions()}
      {#if session.can(P.CONTRACT_CREATE)}
        <Button href={routes.contractNew}>
          <PlusIcon />
          {t('contracts.newContract')}
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <div class="flex flex-wrap items-center gap-1 rounded-lg border bg-card p-1">
    {#each [ANY, ...CONTRACT_STATUS_ORDER] as value (value)}
      {@const active = query.current.status === value}
      <button
        type="button"
        onclick={() => query.set({ status: value })}
        aria-pressed={active}
        class={cn(
          'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium transition-colors',
          active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
        )}
      >
        {#if value !== ANY}
          <span class={cn('size-1.5 rounded-full', contractStatusMeta(value).dot)}></span>
        {/if}
        {value === ANY ? t('contracts.filterAll') : contractStatusMeta(value).label}
      </button>
    {/each}
  </div>

  <ListCard
    countKey="entities.contract"
    meta={contracts.data?.meta}
    loading={contracts.loading}
    error={contracts.error}
    isEmpty={rows.length === 0}
    onPage={(next) => query.set({ page: next })}
    onRetry={() => contracts.refresh()}
    skeletonColumns={8}
  >
    {#snippet filters()}
      <form
        class="flex items-center gap-2"
        onsubmit={(event) => {
          event.preventDefault();
          draft.apply();
        }}
      >
        <div class="relative">
          <SearchIcon
            class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            bind:value={draft.values.q}
            placeholder={t('contracts.searchPlaceholder')}
            aria-label={t('contracts.searchLabel')}
            class="h-8 w-72 pl-8"
          />
        </div>
        <Button type="submit" variant="secondary">{t('contracts.apply')}</Button>
        {#if query.isFiltered}
          <Button type="button" variant="ghost" onclick={() => draft.clear()}>
            {t('contracts.clear')}
          </Button>
        {/if}
      </form>
    {/snippet}

    {#snippet table()}
      <Table.Root>
        <Table.Header>
          <Table.Row>
            <Table.Head>{t('contracts.colContract')}</Table.Head>
            <Table.Head>{t('contracts.colCustomer')}</Table.Head>
            <Table.Head>{t('contracts.colOrder')}</Table.Head>
            <Table.Head>{t('contracts.colStatus')}</Table.Head>
            <Table.Head>{t('contracts.colVariant')}</Table.Head>
            <Table.Head>{t('status.contractSent')}</Table.Head>
            <Table.Head>{t('status.contractSigned')}</Table.Head>
            <Table.Head class="w-10"></Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each rows as contract (contract.id)}
            {@const meta = contractStatusMeta(contract.status)}
            <Table.Row>
              <Table.Cell>
                <a
                  href={routes.contractDetail(contract.id)}
                  class="font-mono font-medium hover:underline"
                >
                  {contract.number}
                </a>
              </Table.Cell>
              <Table.Cell>
                {#if contract.customerName || contract.customerEmail}
                  <div class="min-w-0">
                    <p class="truncate font-medium">{contract.customerName ?? '—'}</p>
                    {#if contract.customerEmail}
                      <p class="truncate text-xs text-muted-foreground">{contract.customerEmail}</p>
                    {/if}
                  </div>
                {:else}
                  <span class="text-muted-foreground">—</span>
                {/if}
              </Table.Cell>
              <Table.Cell>
                {#if contract.orderId}
                  <a
                    href={routes.orderDetail(contract.orderId)}
                    class="font-mono text-muted-foreground hover:underline"
                  >
                    {contract.orderNumber}
                  </a>
                {:else}
                  <span class="text-muted-foreground">{t('contracts.manual')}</span>
                {/if}
              </Table.Cell>
              <Table.Cell>
                <Badge variant="outline" class={meta.tone}>
                  <span class={cn('size-1.5 rounded-full', meta.dot)}></span>
                  {meta.label}
                </Badge>
              </Table.Cell>
              <Table.Cell class="text-muted-foreground">
                {variantLabel(contract.variant)}
              </Table.Cell>
              <Table.Cell class="text-muted-foreground">
                {#if contract.sentAt}
                  <span title={formatDate(contract.sentAt)}>{relativeTime(contract.sentAt)}</span>
                {:else}
                  —
                {/if}
              </Table.Cell>
              <Table.Cell class="text-muted-foreground">
                {#if contract.signedAt}
                  <span title={formatDate(contract.signedAt)}>
                    {relativeTime(contract.signedAt)}
                  </span>
                {:else}
                  —
                {/if}
              </Table.Cell>
              <Table.Cell>
                {#if session.can(P.CONTRACT_UPDATE) && contract.status !== 'signed' && contract.status !== 'voided'}
                  <DropdownMenu.Root>
                    <DropdownMenu.Trigger
                      class={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                      aria-label={t('contracts.rowActions')}
                    >
                      <EllipsisVerticalIcon class="size-4" />
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Content align="end">
                      <DropdownMenu.Item
                        onSelect={() => resendContract(contract.id, contract.number)}
                      >
                        <MailIcon class="size-4" />
                        {t('contracts.sendSigningLink')}
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onSelect={() => showSigningLink(contract.id, contract.number)}
                      >
                        <ClipboardIcon class="size-4" />
                        {t('contracts.copySigningLink')}
                      </DropdownMenu.Item>
                      <DropdownMenu.Separator />
                      <DropdownMenu.Item
                        onSelect={() =>
                          (periodTarget = { id: contract.id, number: contract.number })}
                      >
                        <CalendarIcon class="size-4" />
                        {t('contracts.sendUpdated')}
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Root>
                {/if}
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    {/snippet}

    {#snippet empty()}
      <Empty.Root class="border-0">
        <Empty.Header>
          <Empty.Media variant="icon"><FileSignatureIcon /></Empty.Media>
          <Empty.Title>
            {query.isFiltered ? t('contracts.emptyFilteredTitle') : t('contracts.emptyTitle')}
          </Empty.Title>
          <Empty.Description>
            {query.isFiltered ? t('contracts.emptyFilteredHint') : t('contracts.emptyHint')}
          </Empty.Description>
        </Empty.Header>
        {#if query.isFiltered}
          <Empty.Content>
            <Button variant="outline" onclick={() => query.reset()}>
              {t('contracts.clearFilters')}
            </Button>
          </Empty.Content>
        {/if}
      </Empty.Root>
    {/snippet}
  </ListCard>

  <LinkDialog
    number={link?.number ?? ''}
    label={t('contracts.signingLink')}
    url={link?.url ?? null}
    onClose={() => (link = null)}
  />

  {#if periodTarget}
    <PeriodDialog
      contract={periodTarget}
      onClose={() => (periodTarget = null)}
      onDone={() => contracts.refresh()}
    />
  {/if}
</section>
