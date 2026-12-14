<!-- Password input and reveal control for the account island. -->
<script lang="ts">
  import { PASSWORD_EYE, PASSWORD_EYE_OFF } from '~/lib/password-icons';
  import { BUTTON_ICON } from '~/styles/buttons';
  import { FIELD } from '~/styles/fields';
  interface Props {
    id: string;
    name: string;
    autocomplete: 'current-password' | 'new-password';
    showLabel: string;
    hideLabel: string;
    value: string;
    input: HTMLInputElement | undefined;
  }
  let {
    id,
    name,
    autocomplete,
    showLabel,
    hideLabel,
    value = $bindable(),
    input = $bindable(),
  }: Props = $props();
  let shown = $state(false);
  function toggle() {
    shown = !shown;
    input?.focus();
  }
</script>

<div class="relative">
  <input
    class={`${FIELD} pr-12`}
    {id}
    {name}
    type={shown ? 'text' : 'password'}
    {autocomplete}
    bind:this={input}
    bind:value
  />
  <button
    class={`${BUTTON_ICON} absolute top-1/2 right-0 -translate-y-1/2`}
    type="button"
    aria-pressed={shown}
    aria-label={shown ? hideLabel : showLabel}
    onclick={toggle}
  >
    {@html shown ? PASSWORD_EYE_OFF : PASSWORD_EYE}
  </button>
</div>
