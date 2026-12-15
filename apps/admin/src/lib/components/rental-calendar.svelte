<script lang="ts">
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';

  import { Button } from '#lib/components/ui/button/index.js';
  import * as Popover from '#lib/components/ui/popover/index.js';
  import StatusBadge from '#lib/components/status-badge.svelte';
  import { formatDate } from '#lib/format.ts';
  import { routes } from '#lib/routes.ts';
  import { uiLang } from '#lib/ui-lang.svelte.ts';
  import { type MessageKey, t } from '#lib/ui-text/index.ts';

  interface CalendarEvent {
    orderId: string;
    orderNumber: string;
    orderStatus: string;
    type: 'order-placed' | 'rental-start' | 'rental-end';
    date: string;
    productTitle: string | null;
  }

  let {
    events = [],
    month,
    year,
    onNavigate,
    onDayFilter,
  }: {
    events: CalendarEvent[];
    month: number;
    year: number;
    onNavigate: (year: number, month: number) => void;
    onDayFilter?: (date: string) => void;
  } = $props();

  /** 2024-01-01 is a Monday, so index 0 is Monday. Names come from Intl in the interface language. */
  const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const weekdays = $derived(
    Array.from({ length: 7 }, (_, index) =>
      capitalize(
        new Intl.DateTimeFormat(uiLang.current, { weekday: 'short' }).format(
          new Date(2024, 0, 1 + index),
        ),
      ),
    ),
  );
  const monthName = $derived(
    capitalize(
      new Intl.DateTimeFormat(uiLang.current, { month: 'long' }).format(new Date(2024, month, 1)),
    ),
  );

  const EVENT_COLORS: Record<CalendarEvent['type'], string> = {
    'order-placed': 'bg-amber-500',
    'rental-start': 'bg-blue-500',
    'rental-end': 'bg-emerald-500',
  };

  const EVENT_LABELS: Record<CalendarEvent['type'], MessageKey> = {
    'order-placed': 'components.calendarEventPlaced',
    'rental-start': 'components.calendarEventRentalStart',
    'rental-end': 'components.calendarEventRentalEnd',
  };

  const todayString = $derived(new Date().toISOString().slice(0, 10));

  interface DayCell {
    date: number;
    dateString: string;
    isCurrentMonth: boolean;
    isToday: boolean;
    events: CalendarEvent[];
  }

  const grid = $derived.by(() => {
    const firstOfMonth = new Date(year, month, 1);
    const startDow = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const prevMonth = month === 0 ? 11 : month - 1;
    const prevYear = month === 0 ? year - 1 : year;
    const daysInPrevMonth = new Date(prevYear, prevMonth + 1, 0).getDate();

    const eventsByDate = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const list = eventsByDate.get(event.date);
      if (list) list.push(event);
      else eventsByDate.set(event.date, [event]);
    }

    const cells: DayCell[] = [];

    for (let i = startDow - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const ds = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        date: d,
        dateString: ds,
        isCurrentMonth: false,
        isToday: ds === todayString,
        events: eventsByDate.get(ds) ?? [],
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        date: d,
        dateString: ds,
        isCurrentMonth: true,
        isToday: ds === todayString,
        events: eventsByDate.get(ds) ?? [],
      });
    }

    const remaining = 7 - (cells.length % 7);
    if (remaining < 7) {
      const nextMonth = month === 11 ? 0 : month + 1;
      const nextYear = month === 11 ? year + 1 : year;
      for (let d = 1; d <= remaining; d++) {
        const ds = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        cells.push({
          date: d,
          dateString: ds,
          isCurrentMonth: false,
          isToday: ds === todayString,
          events: eventsByDate.get(ds) ?? [],
        });
      }
    }

    const rows: DayCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  });

  function prevMonth() {
    if (month === 0) onNavigate(year - 1, 11);
    else onNavigate(year, month - 1);
  }

  function nextMonth() {
    if (month === 11) onNavigate(year + 1, 0);
    else onNavigate(year, month + 1);
  }

  function goToday() {
    const now = new Date();
    onNavigate(now.getFullYear(), now.getMonth());
  }
</script>

<div class="flex flex-col gap-2">
  <div class="flex items-center justify-between">
    <h3 class="text-sm font-medium">
      {monthName}
      {year}
    </h3>
    <div class="flex items-center gap-1">
      <Button variant="ghost" size="sm" onclick={goToday}>{t('components.calendarToday')}</Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('components.calendarPreviousMonth')}
        onclick={prevMonth}
      >
        <ChevronLeftIcon class="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('components.calendarNextMonth')}
        onclick={nextMonth}
      >
        <ChevronRightIcon class="size-4" />
      </Button>
    </div>
  </div>

  <div class="flex gap-4 text-xs text-muted-foreground">
    <span class="flex items-center gap-1.5">
      <span class="size-2 rounded-full bg-blue-500"></span>
      {t('components.calendarLegendStart')}
    </span>
    <span class="flex items-center gap-1.5">
      <span class="size-2 rounded-full bg-emerald-500"></span>
      {t('components.calendarLegendEnd')}
    </span>
    <span class="flex items-center gap-1.5">
      <span class="size-2 rounded-full bg-amber-500"></span>
      {t('components.calendarEventPlaced')}
    </span>
  </div>

  <div class="overflow-x-auto rounded-md border">
    <table class="w-full table-fixed border-collapse text-sm">
      <thead>
        <tr>
          {#each weekdays as day (day)}
            <th class="border-b px-1 py-1.5 text-center text-xs font-medium text-muted-foreground">
              {day}
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each grid as row, rowIndex (rowIndex)}
          <tr>
            {#each row as cell (cell.dateString)}
              <td
                class="h-20 border-r border-b p-1 align-top last:border-r-0 {cell.isCurrentMonth
                  ? ''
                  : 'bg-muted/30'}"
              >
                <Popover.Root>
                  <Popover.Trigger
                    class="flex size-full cursor-pointer flex-col items-stretch gap-0.5 overflow-hidden rounded-sm text-left hover:bg-muted/60"
                  >
                    <span
                      class="self-start text-xs tabular-nums {cell.isToday
                        ? 'flex size-5 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground'
                        : cell.isCurrentMonth
                          ? 'text-foreground'
                          : 'text-muted-foreground'}"
                    >
                      {cell.date}
                    </span>
                    {#each cell.events.slice(0, 2) as event, eventIndex (`${event.orderNumber}-${event.type}-${eventIndex}`)}
                      <span
                        class="flex min-w-0 items-center gap-1 rounded-sm bg-muted px-1 py-px"
                        title="{event.orderNumber} — {t(EVENT_LABELS[event.type])}"
                      >
                        <span class="size-1.5 shrink-0 rounded-full {EVENT_COLORS[event.type]}"
                        ></span>
                        <span class="truncate font-mono text-[10px] leading-tight">
                          {event.orderNumber}
                        </span>
                      </span>
                    {/each}
                    {#if cell.events.length > 2}
                      <span class="px-1 text-[10px] leading-tight text-muted-foreground">
                        {t('components.calendarMore', { count: cell.events.length - 2 })}
                      </span>
                    {/if}
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content class="max-h-64 w-72 overflow-y-auto">
                      <Popover.Header>
                        <Popover.Title>{formatDate(cell.dateString)}</Popover.Title>
                      </Popover.Header>
                      {#if cell.events.length > 0}
                        <div class="flex flex-col gap-2 py-2">
                          {#each cell.events as event, eventIndex (`${event.orderNumber}-${event.type}-${eventIndex}`)}
                            <div class="flex items-start gap-2 text-sm">
                              <span
                                class="mt-1.5 size-2 shrink-0 rounded-full {EVENT_COLORS[
                                  event.type
                                ]}"
                              ></span>
                              <div class="min-w-0 flex-1">
                                <a
                                  href={routes.orderDetail(event.orderId)}
                                  class="font-mono text-xs font-medium hover:underline"
                                >
                                  {event.orderNumber}
                                </a>
                                <span class="ml-1 text-xs text-muted-foreground">
                                  {t(EVENT_LABELS[event.type])}
                                </span>
                                {#if event.productTitle}
                                  <p class="truncate text-xs text-muted-foreground">
                                    {event.productTitle}
                                  </p>
                                {/if}
                              </div>
                              <StatusBadge status={event.orderStatus} class="shrink-0" />
                            </div>
                          {/each}
                        </div>
                      {:else}
                        <p class="py-2 text-sm text-muted-foreground">
                          {t('components.calendarEmptyDay')}
                        </p>
                      {/if}
                      {#if onDayFilter}
                        <div class="border-t pt-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            class="w-full"
                            onclick={() => onDayFilter?.(cell.dateString)}
                          >
                            {t('components.calendarFilterDay')}
                          </Button>
                        </div>
                      {/if}
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>
