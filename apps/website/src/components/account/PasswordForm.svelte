<!--
  Set a password, or change one.

  The current-password field is rendered only when there IS one. An account
  created by checkout has never had a password — that is the normal arrival —
  and it cannot be asked to prove one. Absent, not disabled, for the same
  reason the email field is absent from the profile form.

  This is where the old page broke the never-block rule outright:

    if (next.length < 12) { say(passwordFeedback, '…'); return; }

  which put the message in a box above the form, left `#newPassword` unflagged,
  and never moved focus. The gate now says it at the field.
-->
<script lang="ts">
  import ButtonIcon from './ButtonIcon.svelte';
  import { CUSTOMER_PASSWORD_MIN_LENGTH } from '@mia/validators/password-policy';

  import { accountContext, say } from '~/lib/account-context';
  import { errorMessage } from '~/lib/account-state.svelte';
  import { ApiError, setPassword } from '~/lib/customer-session';
  import { formGate } from '~/lib/form-gate-action';
  import type { FieldGate, FormGate } from '~/lib/form-validation';

  import AccountSection from './AccountSection.svelte';
  import FieldError from './FieldError.svelte';
  import PasswordInput from './PasswordInput.svelte';
  import { PRIMARY } from './actions';
  import { ANNOUNCE, LABEL } from './fields';

  const { copy, session } = accountContext();

  /** The same number SetCustomerPasswordSchema gates on, imported, not retyped. */
  const MIN_PASSWORD_LENGTH = CUSTOMER_PASSWORD_MIN_LENGTH;

  const hasPassword = $derived(session.customer?.hasPassword ?? false);

  let current = $state('');
  let next = $state('');

  let currentEl = $state<HTMLInputElement>();
  let nextEl = $state<HTMLInputElement>();
  let announceEl = $state<HTMLElement>();

  let feedback = $state<{ text: string; failed: boolean } | null>(null);
  /** The current password the server just refused — unmet until it is edited. */
  let rejectedCurrent = $state<string | null>(null);

  const currentPasswordMessage = $derived.by(() => {
    if (current !== '' && current === rejectedCurrent) {
      return say(copy, 'account.wrongCurrentPassword');
    }
    return say(copy, 'account.errorCurrentPassword');
  });

  let gate: FormGate | undefined;
  let saving = false;

  const gates = (): FieldGate[] => [
    {
      /* Inert when the field is not rendered: satisfied, no control to flag,
         no message element to reveal. A gate that cannot be met by a customer
         who cannot see it would be a silent block. */
      key: 'currentPassword',
      isSatisfied: () => !hasPassword || (current !== '' && current !== rejectedCurrent),
      controls: () => [currentEl],
    },
    {
      key: 'newPassword',
      isSatisfied: () => next.length >= MIN_PASSWORD_LENGTH,
      controls: () => [nextEl],
    },
  ];

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!gate?.enforce()) return;
    void save();
  }

  async function save() {
    if (saving) return;
    saving = true;
    try {
      await setPassword({
        ...(current ? { currentPassword: current } : {}),
        newPassword: next,
      });
      feedback = { text: say(copy, 'account.passwordSaved'), failed: false };
      current = '';
      next = '';
      /* The session deliberately survives a password change — it revokes every
         OTHER session, not this one — so there is nothing to redirect to. Only
         `hasPassword` has moved, and the heading above depends on it. */
      await session.revalidate();
    } catch (error) {
      if (session.escalate(error)) return;
      /* A wrong current password is said at that field, through the same gate
         an empty one uses, not in the banner. */
      if (error instanceof ApiError && error.fields.currentPassword) {
        rejectedCurrent = current;
        feedback = null;
        gate?.enforce();
        return;
      }
      feedback = { text: errorMessage(error, say(copy, 'account.genericError')), failed: true };
    } finally {
      saving = false;
    }
  }
</script>

<AccountSection title={say(copy, hasPassword ? 'account.changePassword' : 'account.setPassword')}>
  <p class="text-ink-2 text-[14.5px]">
    {say(copy, hasPassword ? 'account.changePasswordNote' : 'account.setPasswordNote')}
  </p>

  {#if feedback}
    <div
      class="rounded-field mt-4 px-4 py-3 text-sm {feedback.failed
        ? 'bg-danger-tint text-danger'
        : 'bg-tint text-ink'}"
      role="status"
    >
      {feedback.text}
    </div>
  {/if}

  <form
    class="mt-5 space-y-4"
    onsubmit={submit}
    use:formGate={{ gates, announce: () => announceEl ?? null, ready: (g) => (gate = g) }}
  >
    {#if hasPassword}
      <div data-gate="currentPassword">
        <label class={LABEL} for="currentPassword">{say(copy, 'account.currentPassword')}</label>
        <PasswordInput id="currentPassword" name="currentPassword" autocomplete="current-password" showLabel={say(copy, 'account.signIn.showPassword')} hideLabel={say(copy, 'account.signIn.hidePassword')} bind:input={currentEl} bind:value={current} />
        <FieldError key="currentPassword" message={currentPasswordMessage} />
      </div>
    {/if}

    <div data-gate="newPassword">
      <label class={LABEL} for="newPassword">{say(copy, 'account.newPassword')}</label>
      <PasswordInput id="newPassword" name="newPassword" autocomplete="new-password" showLabel={say(copy, 'account.signIn.showPassword')} hideLabel={say(copy, 'account.signIn.hidePassword')} bind:input={nextEl} bind:value={next} />
      <p class="text-ink-2 mt-1.5 text-xs">{say(copy, 'account.minChars')}</p>
      <FieldError key="newPassword" message={say(copy, 'account.passwordTooShort')} />
    </div>

    <button class={PRIMARY} type="submit"><ButtonIcon name="check" />{say(copy, 'account.savePassword')}</button>

    <p
      class={ANNOUNCE}
      role="status"
      aria-live="polite"
      bind:this={announceEl}
      data-message-one={say(copy, 'errorCountOne')}
      data-message-many={say(copy, 'errorCountMany')}
    ></p>
  </form>
</AccountSection>
