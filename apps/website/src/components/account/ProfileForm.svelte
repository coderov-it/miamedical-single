<!--
  Name, phone and preferred language. Email is absent rather than disabled — changing it needs a
  re-verification round trip, and a greyed-out field only invites the question.

  This form had NO validation before: three `required` attributes on a form
  carrying `novalidate`, so an empty name went to the API and came back as a
  message in a box above the fields. It is now gated at the control.
-->
<script lang="ts">
  import ButtonIcon from './ButtonIcon.svelte';
  import { isPlausiblePhone } from '@mia/validators/contact';
  import { LANGUAGES } from '@mia/validators/language';

  import { accountContext, say } from '~/lib/account-context';
  import { errorMessage } from '~/lib/account-state.svelte';
  import { ApiError, updateProfile } from '~/lib/customer-session';
  import { formGate } from '~/lib/form-gate-action';
  import type { FieldGate, FormGate } from '~/lib/form-validation';
  import { pageLanguage } from '~/scripts/locale';

  import FieldError from './FieldError.svelte';
  import { FIELD_SELECT } from '~/styles/fields';
  import { PRIMARY } from './actions';
  import { ANNOUNCE, FIELD, LABEL } from './fields';

  const { copy, session } = accountContext();

  /* Seeded once. The customer is already loaded — `AccountApp` does not render
     a screen until the session settles — and re-seeding on every change would
     fight the person typing. */
  let firstName = $state(session.customer?.firstName ?? '');
  let lastName = $state(session.customer?.lastName ?? '');
  let phone = $state(session.customer?.phone ?? '');
  /* What emails are written in and what an emailed link opens in. Never told
     us yet → the page they are reading now, which is what saving would state. */
  let language = $state<string>(session.customer?.language ?? pageLanguage());

  let firstNameEl = $state<HTMLInputElement>();
  let lastNameEl = $state<HTMLInputElement>();
  let phoneEl = $state<HTMLInputElement>();
  let announceEl = $state<HTMLElement>();

  let feedback = $state<{ text: string; failed: boolean } | null>(null);

  let gate: FormGate | undefined;
  /** Re-entry guard. NOT a `disabled` on the button — see fields.ts. */
  let saving = false;

  /* Declaration order is visual order: `enforce()` focuses the first unmet
     gate in this list, and sending someone to the third field when the first
     is also empty is worse than not moving focus at all. */
  const gates = (): FieldGate[] => [
    {
      key: 'firstName',
      isSatisfied: () => firstName.trim() !== '' && firstName !== rejected.firstName,
      controls: () => [firstNameEl],
    },
    {
      key: 'lastName',
      isSatisfied: () => lastName.trim() !== '' && lastName !== rejected.lastName,
      controls: () => [lastNameEl],
    },
    /* The same rule the server's CustomerPhoneSchema applies — "abc" used to
       pass here and come back as "Invalid json." in the banner. */
    {
      key: 'phone',
      isSatisfied: () => isPlausiblePhone(phone) && phone !== rejected.phone,
      controls: () => [phoneEl],
    },
  ];

  /** Values the server refused, per field — unmet until that field is edited. */
  let rejected = $state<Record<string, string>>({});

  function submit(event: SubmitEvent) {
    event.preventDefault();
    /* This early return is not the banned one: `enforce()` has already
       revealed every unmet message, flagged its control, moved focus to the
       first and announced the count. The customer has been told. */
    if (!gate?.enforce()) return;
    void save();
  }

  async function save() {
    if (saving) return;
    saving = true;
    try {
      const updated = await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        language,
      });
      session.adopt(updated);
      feedback = { text: say(copy, 'account.profileSaved'), failed: false };
    } catch (error) {
      if (session.escalate(error)) return;
      /* A field the server refused is said at that field, through the gate. */
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        const values: Record<string, string> = { firstName, lastName, phone };
        rejected = Object.fromEntries(
          Object.keys(error.fields).map((key) => [key, values[key] ?? '']),
        );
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
  <div class="grid gap-4 sm:grid-cols-2">
    <label class="block" data-gate="firstName">
      <span class={LABEL}>{say(copy, 'firstName')}</span>
      <input
        class={FIELD}
        autocomplete="given-name"
        bind:this={firstNameEl}
        bind:value={firstName}
      />
      <FieldError key="firstName" message={say(copy, 'errorFirstName')} />
    </label>

    <label class="block" data-gate="lastName">
      <span class={LABEL}>{say(copy, 'lastName')}</span>
      <input
        class={FIELD}
        autocomplete="family-name"
        bind:this={lastNameEl}
        bind:value={lastName}
      />
      <FieldError key="lastName" message={say(copy, 'errorLastName')} />
    </label>
  </div>

  <label class="block" data-gate="phone">
    <span class={LABEL}>{say(copy, 'account.whatsappNumber')}</span>
    <input class={FIELD} type="tel" autocomplete="tel" bind:this={phoneEl} bind:value={phone} />
    <FieldError key="phone" message={say(copy, 'errorPhone')} />
  </label>

  <label class="block">
    <span class={LABEL}>{say(copy, 'account.preferredLanguage')}</span>
    <select class={FIELD_SELECT} bind:value={language}>
      {#each LANGUAGES as option (option.code)}
        <option value={option.code} lang={option.code}>{option.label}</option>
      {/each}
    </select>
  </label>

  <button class={PRIMARY} type="submit"><ButtonIcon name="check" />{say(copy, 'account.save')}</button>

  <p
    class={ANNOUNCE}
    role="status"
    aria-live="polite"
    bind:this={announceEl}
    data-message-one={say(copy, 'errorCountOne')}
    data-message-many={say(copy, 'errorCountMany')}
  ></p>
</form>
