<!--
  A dropdown for a value that comes from the database: the trigger shows the
  choice, opening it shows a search box over rows `load` fetches. An empty search
  asks for the newest rows, so there is something to pick before typing.

  Keys: arrows / Home / End move, Enter picks, Escape or Tab close and return
  focus to the trigger. Focus stays in the search box; the highlighted row is
  announced through `aria-activedescendant`.
-->
<script lang="ts" generics="T">
  import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';
  import XIcon from '@lucide/svelte/icons/x';

  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import * as Popover from '#lib/components/ui/popover/index.js';
  import { Skeleton } from '#lib/components/ui/skeleton/index.js';
  import { Resource } from '#lib/resource.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';
  import { cn } from '#lib/utils.js';

  const SKELETON_WIDTHS = ['w-1/2', 'w-2/5', 'w-3/5'];

  interface Props {
    /** Lands on the trigger, so a `<label for>` and focus-first-issue reach it. */
    id: string;
    value: T | null;
    load: (q: string, signal: AbortSignal) => Promise<T[]>;
    getId: (option: T) => string;
    getLabel: (option: T) => string;
    getHint?: (option: T) => string;
    placeholder: string;
    invalid?: boolean;
    /** Id of the error text shown under the control. */
    describedBy?: string;
    onChange?: (value: T | null) => void;
  }

  let {
    id,
    value = $bindable(),
    load,
    getId,
    getLabel,
    getHint,
    placeholder,
    invalid = false,
    describedBy,
    onChange,
  }: Props = $props();

  let open = $state(false);
  let q = $state('');
  let active = $state(0);
  let trigger = $state<HTMLElement | null>(null);
  let list = $state<HTMLElement | null>(null);

  const results = new Resource(
    () => q.trim(),
    async (query, signal) => {
      const rows = await load(query, signal);
      active = 0;
      return { query, rows };
    },
    { enabled: () => open, debounce: 250 },
  );

  /* Rows on screen answer an older search until this is false; picking one then
     would choose something the operator never searched for. */
  const pending = $derived(results.loading || (!results.error && results.data?.query !== q.trim()));
  const rows = $derived(pending || results.error ? [] : (results.data?.rows ?? []));
  const listId = $derived(`${id}-list`);
  const activeId = $derived(rows[active] ? `${id}-option-${active}` : undefined);

  function setOpen(next: boolean) {
    open = next;
    if (!next) return;
    q = '';
    active = 0;
  }

  function choose(option: T | null) {
    value = option;
    open = false;
    onChange?.(option);
  }

  function clear() {
    choose(null);
    trigger?.focus();
  }

  function move(to: number) {
    active = Math.max(0, Math.min(rows.length - 1, to));
    list?.children[active]?.scrollIntoView({ block: 'nearest' });
  }

  function onSearchKey(event: KeyboardEvent) {
    const targets: Record<string, number> = {
      ArrowDown: active + 1,
      ArrowUp: active - 1,
      Home: 0,
      End: rows.length - 1,
    };
    const target = targets[event.key];
    if (target !== undefined) {
      event.preventDefault();
      move(target);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      open = false;
      return;
    }
    if (event.key !== 'Enter') return;
    // Enter must never submit the surrounding form from inside the search box.
    event.preventDefault();
    const option = rows[active];
    if (option) choose(option);
  }

  function onTriggerKey(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    setOpen(true);
  }
</script>

<div class="flex items-center gap-1">
  <Popover.Root bind:open={() => open, setOpen}>
    <Popover.Trigger>
      {#snippet child({ props })}
        <Button
          {...props}
          bind:ref={trigger}
          {id}
          variant="outline"
          class="h-auto min-h-10 min-w-0 flex-1 justify-between py-1.5 font-normal"
          aria-invalid={invalid ? 'true' : undefined}
          aria-describedby={cn(`${id}-value`, describedBy)}
          onkeydown={onTriggerKey}
        >
          <span id="{id}-value" class="min-w-0 text-left">
            {#if value}
              <span class="block truncate font-medium">{getLabel(value)}</span>
              {#if getHint}
                <span class="block truncate text-xs text-muted-foreground">{getHint(value)}</span>
              {/if}
            {:else}
              <span class="block truncate text-muted-foreground">{placeholder}</span>
            {/if}
          </span>
          <ChevronsUpDownIcon class="text-muted-foreground" />
        </Button>
      {/snippet}
    </Popover.Trigger>
    <Popover.Content align="start" class="w-(--bits-popover-anchor-width) gap-1.5 p-1.5">
      <Input
        bind:value={q}
        role="combobox"
        aria-label={t('common.search')}
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={activeId}
        aria-autocomplete="list"
        autocomplete="off"
        maxlength={120}
        placeholder={t('common.search')}
        onkeydown={onSearchKey}
      />
      <ul bind:this={list} id={listId} role="listbox" class="max-h-64 overflow-y-auto">
        {#each rows as option, index (getId(option))}
          <!-- Keys are handled by the combobox input, which keeps the focus. -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <li
            id="{id}-option-{index}"
            role="option"
            aria-selected={index === active}
            class={cn('cursor-pointer rounded-md px-2.5 py-1.5', index === active && 'bg-muted')}
            onpointermove={() => (active = index)}
            onclick={() => choose(option)}
          >
            <span class="block truncate font-medium">{getLabel(option)}</span>
            {#if getHint}
              <span class="block truncate text-xs text-muted-foreground">{getHint(option)}</span>
            {/if}
          </li>
        {/each}
      </ul>
      {#if results.error && !results.loading}
        <div class="flex items-center justify-between gap-2 px-2 py-1">
          <p class="text-destructive" role="alert">{results.error}</p>
          <Button variant="ghost" size="sm" onclick={() => results.refresh()}>
            {t('common.retry')}
          </Button>
        </div>
      {:else if pending}
        <!-- Same shape as the rows that replace it, so the list does not jump. -->
        <div role="status">
          <span class="sr-only">{t('common.loading')}</span>
          {#each SKELETON_WIDTHS as width, index (index)}
            <div class="grid gap-2 px-2.5 py-2" aria-hidden="true">
              <Skeleton
                class={cn('h-3.5 motion-reduce:animate-none', width)}
                style="animation-delay: {index * 150}ms"
              />
              {#if getHint}
                <Skeleton
                  class="h-2.5 w-3/4 motion-reduce:animate-none"
                  style="animation-delay: {index * 150}ms"
                />
              {/if}
            </div>
          {/each}
        </div>
      {:else if rows.length === 0}
        <p class="px-2 py-1 text-muted-foreground" role="status">{t('common.noResults')}</p>
      {/if}
    </Popover.Content>
  </Popover.Root>
  {#if value}
    <Button variant="ghost" size="icon" aria-label={t('common.remove')} onclick={clear}>
      <XIcon />
    </Button>
  {/if}
</div>
