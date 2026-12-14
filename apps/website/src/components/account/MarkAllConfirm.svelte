<!-- An anchored confirmation for the notification list's bulk action. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { accountContext, say } from '~/lib/account-context';
  import { fill } from '~/scripts/account/copy';
  import ButtonIcon from './ButtonIcon.svelte';
  import { PRIMARY, QUIET } from './actions';

  const { count }: { count: number } = $props();
  const { copy, notifications } = accountContext();
  const id = $props.id();
  let open = $state(false);
  let trigger: HTMLButtonElement;
  let panel = $state<HTMLDivElement>();
  let cancel = $state<HTMLButtonElement>();
  let top = $state(0);
  let left = $state(0);
  const title = $derived(
    fill(
      say(
        copy,
        count === 1
          ? 'account.notifications.markAllConfirm.one'
          : 'account.notifications.markAllConfirm.many',
      ),
      { count },
    ),
  );

  function position() {
    if (!open) return;
    const rect = trigger.getBoundingClientRect();
    top = rect.bottom + 8;
    left = Math.max(8, Math.min(rect.right - 256, window.innerWidth - 264));
  }

  async function show() {
    open = true;
    position();
    await tick();
    cancel?.focus();
  }

  function close() {
    open = false;
    trigger?.focus();
  }

  function outside(event: PointerEvent) {
    if (open && !panel?.contains(event.target as Node) && !trigger.contains(event.target as Node))
      close();
  }

  function keydown(event: KeyboardEvent) {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }

  function confirm() {
    close();
    void notifications.markAllRead();
  }
</script>

<svelte:window
  onpointerdown={outside}
  onkeydown={keydown}
  onresize={position}
  onscroll={position}
/>
<button
  bind:this={trigger}
  class={QUIET}
  type="button"
  aria-haspopup="dialog"
  aria-expanded={open}
  onclick={show}
>
  <ButtonIcon name="check" />{say(copy, 'account.notifications.markAllRead')}
</button>
{#if open}
  <div
    bind:this={panel}
    role="dialog"
    aria-labelledby="{id}-title"
    class="border-hair rounded-card fixed z-50 w-64 max-w-[calc(100vw-1rem)] border bg-white p-4 shadow-card"
    style:top="{top}px"
    style:left="{left}px"
  >
    <p id="{id}-title" class="m-0 text-[15px] font-bold">{title}</p>
    <div class="mt-4 flex flex-wrap justify-end gap-2">
      <button bind:this={cancel} class={QUIET} type="button" onclick={close}>
        <ButtonIcon name="x" />{say(copy, 'account.notifications.markAllConfirm.cancel')}
      </button>
      <button class={PRIMARY} type="button" onclick={confirm}>
        <ButtonIcon name="check" />{say(copy, 'account.notifications.markAllConfirm.confirm')}
      </button>
    </div>
  </div>
{/if}
