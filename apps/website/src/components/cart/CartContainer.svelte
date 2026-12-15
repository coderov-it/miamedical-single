<!--
  The cart island's root: the page's two columns, and the wiring between the state
  and the pieces that draw it.

  This file holds no cart logic and no card markup. It creates one `CartState`
  (`lib/cart-state.svelte.ts`), mounts it, and hands each component exactly what it
  needs — already formatted, already interpolated. Which means the page reads as the
  state machine it is: loading, or empty, or rows.

    CartContainer          ← this file: form, layout, notices, state wiring
    ├── CartLoadingCard    ← the first paint, until storage has been read
    ├── CartEmptyState     ← nothing in the cart
    ├── CartCard × n       ← one line each, flat: nothing opens, nothing hides
    │   └── CartQuantityStepper
    └── CartOverview       ← the totals and the way to the checkout

  Layout, the deliberate deviations and the no-JavaScript path:
  docs/code/storefront-cart.md
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { CartCopy, CartView } from '~/lib/cart';
  import { CartState } from '~/lib/cart-state.svelte';
  import type { CartLine } from '~/lib/cart-store';
  import CartCard from './CartCard.svelte';
  import CartEmptyState from './CartEmptyState.svelte';
  import CartLoadingCard from './CartLoadingCard.svelte';
  import CartOverview from './CartOverview.svelte';

  interface Props {
    /**
     * The cart as the SERVER rendered it — resolved from whatever the URL carried.
     * Empty on a normal visit, one line when the product page handed one over with
     * JavaScript off. It is what the page shows before this script runs, so the
     * markup Astro sends and the markup that hydrates agree.
     */
    initial: CartView;
    /**
     * Those same URL-borne lines in storage shape, so they can be merged into the
     * store on mount. See `CartState.mount()`.
     */
    urlLines: CartLine[];
    copy: CartCopy;
    /** Where the confirm button posts, and where "keep browsing" goes. */
    checkoutPath: string;
    catalogPath: string;
    /** Matches `formatMoney()`'s default in `lib/api.ts`. */
    locale?: string;
    /** The site language (`it`, `en`, …) the server reads each line in. */
    siteLocale?: string;
  }

  const {
    initial,
    urlLines,
    copy,
    checkoutPath,
    catalogPath,
    locale = 'it-IT',
    siteLocale = 'it',
  }: Props = $props();

  /* Server props, read once: the state is built from their first value on purpose. */
  const cart = untrack(() => new CartState({ initial, urlLines, copy, locale, siteLocale }));

  let form: HTMLFormElement;

  /**
   * The checkout button is never disabled: a press with a stale rental shows the
   * alert at the button and takes the customer to the first line to fix.
   */
  function onSubmit(event: SubmitEvent): void {
    if (cart.enforceGate()) return;
    event.preventDefault();
    const field = form.querySelector<HTMLInputElement>('[data-past-start] input');
    field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    field?.focus({ preventScroll: true });
  }

  $effect(() => {
    cart.mount();
  });

  /** "Il tuo noleggio" unless the cart is known to hold only sale items. While
      booting it keeps the rental heading, the common case, so it does not flip. */
  const heading = $derived(
    cart.booting || cart.empty || cart.view.hasRental ? copy.heading : copy.saleHeading,
  );
</script>

<!--
  One form around BOTH columns, exactly as the product page wraps its two, so the
  confirm button in the summary submits the rows rendered in the other column.

  No `display: contents` on the form: it would drop the element from the
  accessibility tree in several browsers, and it buys nothing here — the flex layout
  lives on the inner div, so a plain block form wraps it without affecting the
  columns.
-->
<form method="post" action={checkoutPath} bind:this={form} onsubmit={onSubmit}>
  {#each cart.wireFields as field (field.name + field.value)}
    <input type="hidden" name={field.name} value={field.value} />
  {/each}

  <!-- Matches miamedicalitalia.it’s cart, 2026-12-14. -->
  <header class="mid:pt-9 flex flex-col gap-1 pt-6">
    <h1 class="mid:text-[34px]/[1.1] m-0 text-[26px]/[1.15] font-extrabold">{heading}</h1>
    <!-- "Controlla gli ausili e vai avanti" is an instruction, and an empty cart
         has nothing to check and nowhere to go. It holds while `booting`, when the
         page does not yet know which of the two states it is in. -->
    {#if cart.booting || !cart.empty}
      <p class="text-ink-2 mid:text-lead m-0">{copy.lead}</p>
    {/if}
  </header>

  <div class="wide:gap-7 wide:flex-nowrap flex flex-wrap items-start gap-6 pt-6">
    <!-- ------------------------------------------------------ the rows -->
    <main class="flex min-w-0 flex-[1_1_34rem] flex-col gap-4">
      <!-- The count is announced, not printed: the rows themselves are the count. -->
      {#if !cart.empty}
        <span class="sr-only" aria-live="polite">{cart.countLabel}</span>
      {/if}

      <!-- Both notices are fills, not bordered plates (the control rule). -->
      {#if cart.unavailableNotice}
        <p class="bg-danger/8 text-ink rounded-field m-0 px-4.5 py-3.5 text-[16px]" role="status">
          {cart.unavailableNotice}
        </p>
      {/if}

      {#if cart.stale}
        <p class="text-ink-2 rounded-field bg-tint m-0 px-4.5 py-3.5 text-[16px]" role="status">
          {copy.offline}
        </p>
      {/if}

      {#if cart.booting}
        <CartLoadingCard label={copy.booting} />
      {:else if cart.empty}
        <CartEmptyState {copy} {catalogPath} />
      {:else}
        <ul class="m-0 flex list-none flex-col gap-3 p-0">
          {#each cart.rows as row (row.line.id)}
            <CartCard
              view={row.view}
              quantity={row.line.quantity}
              amount={cart.rowAmount(row)}
              durationLabel={copy.duration}
              rangeFrom={copy.rangeFrom}
              rangeTo={copy.rangeTo}
              {locale}
              labels={cart.rowLabels(row.view)}
              removeText={copy.remove}
              pastStart={cart.pastStartIds.includes(row.line.id)}
              today={cart.view.today}
              startPassedText={copy.startPassed}
              newStartDateText={copy.newStartDate}
              onQuantityChange={(quantity) => cart.setQuantity(row.line.id, quantity)}
              onStartDateChange={(startDate) => cart.setStartDate(row.line.id, startDate)}
              onRemove={() => cart.remove(row.line.id)}
            />
          {/each}
        </ul>

        <a
          class="border-accent-border rounded-card font-ui hover:bg-accent-tint flex min-h-14 w-full items-center justify-center border-2 border-dashed bg-white px-4 text-center font-bold text-accent no-underline"
          href={catalogPath}
        >
          + {copy.continueBrowsing}
        </a>
      {/if}
    </main>

    <!-- --------------------------------------------------- the summary -->
    {#if !cart.empty && !cart.booting}
      <CartOverview
        {copy}
        total={cart.money(cart.optimisticTotal)}
        dueToday={cart.money(0)}
        noPackage={cart.view.noPackage}
        hasRental={cart.view.hasRental}
        alert={cart.gateAlert}
        deliveryFee={cart.view.homeDeliveryFeeLabel}
      />
    {/if}
  </div>

  <!--
    The stepper and Rimuovi change numbers elsewhere on the page, which a
    screen-reader user would otherwise not be told about. `aria-live` on the total
    alone would announce a bare figure; this says what happened and then the figure.
  -->
  <p class="sr-only" role="status" aria-live="polite">
    {#if cart.pricing}{copy.loading}{:else}{cart.announcement}{/if}
  </p>
</form>
