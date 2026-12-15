<!-- A native modal confirmation for account actions. -->
<script lang="ts">
  import ButtonIcon from './ButtonIcon.svelte';
  import { PRIMARY, QUIET } from './actions';

  interface Props {
    title: string;
    body?: string;
    confirmLabel: string;
    cancelLabel: string;
    confirmIcon: 'sign-out' | 'check' | 'trash';
    onconfirm: () => void;
  }

  const { title, body, confirmLabel, cancelLabel, confirmIcon, onconfirm }: Props = $props();
  const id = $props.id();
  let dialog: HTMLDialogElement;

  export function open() {
    dialog.showModal();
  }

  function confirm() {
    dialog.close();
    onconfirm();
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="{id}-title"
  class="border-hair text-ink rounded-card m-auto w-[min(100%-2rem,28rem)] border bg-white p-0 shadow-xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
>
  <div class="flex flex-col gap-3 p-6">
    <h2 class="m-0 text-[17px] font-bold" id="{id}-title">{title}</h2>
    {#if body}<p class="text-ink-2 m-0 text-[14.5px] leading-normal">{body}</p>{/if}
    <div class="mt-2 flex flex-wrap justify-end gap-2.5">
      <button class={QUIET} type="button" onclick={() => dialog.close()}>
        <ButtonIcon name="x" />{cancelLabel}
      </button>
      <button class={PRIMARY} type="button" onclick={confirm}>
        <ButtonIcon name={confirmIcon} />{confirmLabel}
      </button>
    </div>
  </div>
</dialog>
