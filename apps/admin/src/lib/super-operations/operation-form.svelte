<!--
  The form of one action. The parent keys it by operation, so choosing another
  action starts clean; a success clears it in place.
-->
<script lang="ts">
  import type { SuperOperationCode, SuperOperationInput } from '@mia/validators';
  import { tick } from 'svelte';
  import { toast } from 'svelte-sonner';

  import { api } from '#lib/api.ts';
  import BusyButton from '#lib/components/busy-button.svelte';
  import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
  import { Textarea } from '#lib/components/ui/textarea/index.js';
  import { focusFirstIssue } from '#lib/form-gate.ts';
  import { errorFields, errorMessage, unwrap } from '#lib/request.ts';
  import { t, type MessageKey } from '#lib/ui-text/index.ts';

  import { ACTIONS } from './actions.ts';
  import Field from './field.svelte';
  import { checkValues, emptyValues, FIELD_KEYS, fieldId, type FieldKey } from './form-values.ts';
  import RecordFields from './record-fields.svelte';
  import ValueFields from './value-fields.svelte';

  let { operation }: { operation: SuperOperationCode } = $props();

  const action = $derived(ACTIONS[operation]);
  const variant = $derived(action.destructive ? 'destructive' : 'default');

  let values = $state(emptyValues());
  let errors = $state<Record<string, string>>({});
  let busy = $state(false);
  let resets = $state(0);
  /** The checked input waiting for the confirm dialog. */
  let waiting = $state.raw<SuperOperationInput | null>(null);

  const MESSAGE_KEYS: Record<FieldKey, MessageKey> = {
    orderId: 'superOps.chooseOrder',
    customerId: 'superOps.chooseCustomer',
    firstName: 'superOps.errorName',
    lastName: 'superOps.errorName',
    email: 'superOps.errorEmail',
    phone: 'superOps.errorPhone',
    startDate: 'superOps.errorDate',
    endDate: 'superOps.errorDate',
    payBefore: 'superOps.errorDate',
    reason: 'superOps.errorReason',
  };

  const target = $derived(values.order?.label ?? values.customer?.label ?? '');

  function clear(key: FieldKey) {
    delete errors[key];
  }

  function focusErrors() {
    focusFirstIssue(
      errors,
      FIELD_KEYS.map((key) => ({ key, id: fieldId(key) })),
    );
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;

    const { input, failed, endBeforeStart, sameCustomer } = checkValues(operation, values);
    errors = Object.fromEntries(failed.map((key) => [key, t(MESSAGE_KEYS[key])]));
    if (endBeforeStart) errors.endDate = t('superOps.errorEndDate');
    if (sameCustomer) errors.customerId = t('superOps.errorSameCustomer');

    if (!input) {
      await tick();
      focusErrors();
      return;
    }
    if (action.confirm) {
      waiting = input;
      return;
    }
    await send(input);
  }

  function confirm() {
    const input = waiting;
    waiting = null;
    if (input) void send(input);
  }

  async function send(input: SuperOperationInput) {
    busy = true;
    try {
      await unwrap<{ id: string }>(await api.api.admin['super-operations'].$post({ json: input }));
      toast.success(t('superOps.done', { action: t(action.labelKey) }));
      values = emptyValues();
      errors = {};
      resets += 1;
    } catch (error) {
      const fields = errorFields(error);
      const shown = FIELD_KEYS.filter(
        (key) => fields[key] && document.getElementById(fieldId(key)),
      );
      errors = Object.fromEntries(shown.map((key) => [key, fields[key] ?? '']));
      if (shown.length === 0) {
        toast.error(errorMessage(error));
        return;
      }
      await tick();
      focusErrors();
    } finally {
      busy = false;
    }
  }
</script>

<form class="grid gap-4" novalidate onsubmit={submit}>
  <div>
    <h1 class="text-xl font-semibold">{t(action.labelKey)}</h1>
    {#if action.noteKey}
      <p class="text-muted-foreground">{t(action.noteKey)}</p>
    {/if}
  </div>

  {#key resets}
    <RecordFields {operation} bind:values {errors} onClear={clear} />
    <ValueFields {operation} bind:values {errors} onClear={clear} />
  {/key}

  <Field name="reason" label={t('superOps.reason')} error={errors.reason}>
    {#snippet children({ id, errorId })}
      <Textarea
        {id}
        rows={3}
        maxlength={500}
        bind:value={values.reason}
        aria-invalid={errors.reason ? 'true' : undefined}
        aria-describedby={errorId}
        oninput={() => clear('reason')}
      />
    {/snippet}
  </Field>

  <BusyButton type="submit" class="justify-self-start" {variant} {busy}>
    {t(action.labelKey)}
  </BusyButton>
</form>

<AlertDialog.Root open={waiting !== null} onOpenChange={(open) => !open && (waiting = null)}>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>{t(action.labelKey)}: {target}</AlertDialog.Title>
      {#if action.noteKey}
        <AlertDialog.Description>{t(action.noteKey)}</AlertDialog.Description>
      {/if}
    </AlertDialog.Header>
    <AlertDialog.Footer>
      <AlertDialog.Cancel variant="outline">{t('common.cancel')}</AlertDialog.Cancel>
      <AlertDialog.Action {variant} onclick={confirm}>{t(action.labelKey)}</AlertDialog.Action>
    </AlertDialog.Footer>
  </AlertDialog.Content>
</AlertDialog.Root>
