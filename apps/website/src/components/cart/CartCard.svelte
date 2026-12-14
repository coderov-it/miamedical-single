<!-- Flat cart line; visual layout matches miamedicalitalia.it's cart, 2026-12-14.
     The stale-date field remains beside the line so its validation stays actionable. -->
<script lang="ts">
  import { FIELD, LABEL, FIELD_ERROR } from '~/styles/fields';
  import type { CartLineView } from '~/lib/cart';
  import type { CartRowLabels } from '~/lib/cart-state.svelte';
  import CartQuantityStepper from './CartQuantityStepper.svelte';

  interface Props {
    view: CartLineView;
    quantity: number;
    /** Formatted: the row's amount (unit rate × quantity) with its suffix. */
    amount: string;
    durationLabel: string;
    rangeFrom: string;
    rangeTo: string;
    locale: string;
    labels: CartRowLabels;
    removeText: string;
    /**
     * A rental whose start date has gone by. The card says so and offers a date
     * field right here: editing on the product page would add a second line.
     */
    pastStart: boolean;
    /** Today in Rome, ISO — the earliest date the field offers. */
    today: string;
    startPassedText: string;
    newStartDateText: string;
    onQuantityChange: (quantity: number) => void;
    onStartDateChange: (startDate: string) => void;
    onRemove: () => void;
  }

  const {
    view,
    quantity,
    amount,
    durationLabel,
    rangeFrom,
    rangeTo,
    locale,
    labels,
    removeText,
    pastStart,
    today,
    startPassedText,
    newStartDateText,
    onQuantityChange,
    onStartDateChange,
    onRemove,
  }: Props = $props();

  /* `id` is stable per row, so these stay unique when the cart holds several. */
  const startFieldId = $derived(`cart-start-${view.id}`);
  const startErrorId = $derived(`cart-start-error-${view.id}`);
  const border = $derived(pastStart ? 'border-danger border-2' : 'border-hair');

  /* Server dates remain the checkout's numeric values; only their cart display changes. */
  function displayDate(value: string): string {
    const match = value.match(/^(\d{2})[/.](\d{2})[/.](\d{4})(.*)$/);
    if (!match) return value;
    const date = new Date(Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1])));
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date) + match[4];
  }

  const DETAIL = 'text-ink-2 m-0 text-[15px] leading-[1.4]';
</script>

<li
  class="rounded-card mid:gap-x-4.5 mid:p-4.5 flex flex-wrap items-center gap-x-4 gap-y-4 border bg-white p-4 {border}"
>
  <!--
    100px on the desktop, 80 on a phone — the reference site's own figure, and
    roughly double what this card used to show (owner, 2026-08-31: "cart image is
    too small"). `object-contain` inside its own padding, never `cover`: a product
    photo is not allowed to crop.
  -->
  {#if view.thumbnail}
    <img
      class="bg-tint border-hair rounded-field mid:size-25 size-20 flex-none border object-contain p-2"
      src={view.thumbnail}
      alt={view.thumbnailAlt}
      loading="lazy"
    />
  {:else}
    <span class="bg-tint rounded-field mid:size-25 size-20 flex-none" aria-hidden="true"></span>
  {/if}

  <div class="flex min-w-40 flex-1 flex-col gap-0">
    <a
      class="font-display mid:text-[18px] text-[17px]/[1.3] font-bold no-underline hover:underline"
      href={view.href}>{view.title}</a
    >

    {#if view.period}
      <p class={DETAIL}>{rangeFrom} {displayDate(view.period.from)} {rangeTo} {displayDate(view.period.to)}</p>
    {/if}
    {#each view.facts as fact (fact.label)}
      <p class={DETAIL}>{fact.label} {fact.value}</p>
    {/each}

    <!-- The fix sits beside the fault. `min` stops the picker offering a past
         day; a typed one is stored, re-checked, and still marked. -->
    {#if pastStart}
      <div class="flex flex-col gap-1.5" data-past-start>
        <p class={FIELD_ERROR} id={startErrorId}>
          {startPassedText}
        </p>
        <label class={LABEL} for={startFieldId}>
          {newStartDateText}
        </label>
        <input
          class={FIELD + ' max-w-60 tabular-nums'}
          id={startFieldId}
          type="date"
          min={today}
          aria-invalid="true"
          aria-describedby={startErrorId}
          onchange={(event) => onStartDateChange(event.currentTarget.value)}
        />
      </div>
    {/if}

    {#if view.summary}
      <p class={DETAIL}>{#if view.rental}{durationLabel.replace('{duration}', view.summary)}{:else}{view.summary}{/if}</p>
    {/if}

    <!-- A breakdown only when there is something to break down. With one priced
         line the row's own amount already says it. -->
    {#if view.lines.length > 1}
      <ul class="m-0 flex list-none flex-col gap-1 p-0">
        {#each view.lines as line (line.label)}
          <li class="{DETAIL} flex justify-between gap-4">
            <span class="min-w-0">{line.label}</span>
            <span class="font-semibold text-ink whitespace-nowrap tabular-nums">{line.amount}</span>
          </li>
        {/each}
      </ul>
    {/if}

    <button class="text-danger target-48 mt-1 w-fit text-left font-ui font-bold hover:underline" type="button" aria-label={labels.remove} onclick={onRemove}>{removeText}</button>
  </div>

  <!-- `w-full` on a phone, so the pair drops to its own row rather than squeezing
       the title into two words per line. -->
  <div class="mid:w-auto mid:justify-end flex w-full items-center justify-between gap-3">
    <CartQuantityStepper
      {quantity}
      decreaseLabel={labels.decrease}
      increaseLabel={labels.increase}
      valueLabel={labels.quantity}
      capMessage={labels.quantityCap}
      onChange={onQuantityChange}
    />

    <strong
      class="font-ui mid:min-w-24 mid:text-[21px] flex-none text-right text-[20px]/[1.2] tabular-nums"
    >
      {amount}
    </strong>
  </div>
</li>
