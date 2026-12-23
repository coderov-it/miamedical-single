<script lang="ts">
  import { Accordion as AccordionPrimitive } from 'bits-ui';
  import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';

  import { cn, type WithoutChild } from '#lib/utils.js';

  let {
    ref = $bindable(null),
    class: className,
    level = 3,
    children,
    ...restProps
  }: WithoutChild<AccordionPrimitive.TriggerProps> & {
    level?: AccordionPrimitive.HeaderProps['level'];
  } = $props();
</script>

<AccordionPrimitive.Header {level} class="flex">
  <AccordionPrimitive.Trigger
    bind:ref
    data-slot="accordion-trigger"
    class={cn(
      'group/accordion-trigger flex flex-1 items-center justify-between gap-3 rounded-lg py-3 text-left text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
      className,
    )}
    {...restProps}
  >
    {@render children?.()}
    <ChevronDownIcon
      class="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/accordion-trigger:rotate-180"
    />
  </AccordionPrimitive.Trigger>
</AccordionPrimitive.Header>
