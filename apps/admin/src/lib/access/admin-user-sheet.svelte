<!--
  The operator editor, as a right-side sheet.

  `open` is three-valued and load-bearing, the same way the category sheet's is:
    undefined → closed
    null      → create
    AdminUser → edit

  Profile and access are saved by two separate calls because they answer to two
  separate permissions — an operator holding only `admin:update` can fix a name
  here and never touch a grant. Access goes first: its refusals (the last
  superuser, granting past your own reach) are the ones worth hitting before
  anything at all has changed.
-->
<script lang="ts">
  import { P } from '@mia/permissions';
  import { untrack } from 'svelte';
  import { toast } from 'svelte-sonner';

  import PasswordInput from '#lib/components/password-input.svelte';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Sheet from '#lib/components/ui/sheet/index.js';
  import { Switch } from '#lib/components/ui/switch/index.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import { api } from '#lib/api.ts';
  import { focusFirstIssue, type GateField } from '#lib/form-gate.ts';
  import { errorFields, errorMessage, unwrap } from '#lib/request.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t } from '#lib/ui-text/index.ts';
  import BusyButton from '#lib/components/busy-button.svelte';
  import type { AdminUser } from './access';
  import PermissionPicker from './permission-picker.svelte';

  interface Props {
    /** `undefined` closed · `null` create · an operator to edit. */
    open: AdminUser | null | undefined;
    onClose: () => void;
    onSaved: () => void;
  }

  let { open, onClose, onSaved }: Props = $props();

  let email = $state('');
  let fullName = $state('');
  let phone = $state('');
  let password = $state('');
  let isActive = $state(true);
  let isSuperuser = $state(false);
  let codes = $state<number[]>([]);

  let saving = $state(false);
  let error = $state<string | null>(null);
  let fields = $state<Record<string, string>>({});

  const isEdit = $derived(open !== null && open !== undefined);
  const isSelf = $derived(open != null && open.id === session.user?.id);
  const canAssign = $derived(session.can(P.ADMIN_PERMISSION_ASSIGN));
  /** Creating implies editing what you are creating; `admin:update` governs the rest. */
  const canEditProfile = $derived(!isEdit || session.can(P.ADMIN_UPDATE));
  /**
   * Nothing here is editable — an `admin:read` holder opening a row to see what
   * it holds. The sheet stays the way they look at it, so the footer offers a
   * Close rather than a Save that could only fail.
   */
  const readOnlyAll = $derived(!canEditProfile && (isSelf || !canAssign));

  const pickerReason = $derived.by(() => {
    if (isSelf) return t('access.selfAccessLocked');
    if (!canAssign) {
      return t('access.assignNeeded', { permission: 'admin:permission_assign' });
    }
    return undefined;
  });

  // Re-seed only when the sheet is pointed at a different subject, so a list
  // refresh handing back an equal-but-new object cannot wipe work in progress.
  let seededFor = $state<string | null | undefined>(undefined);

  $effect(() => {
    const subject = open === undefined ? undefined : (open?.id ?? null);
    if (subject === seededFor) return;
    seededFor = subject;

    error = null;
    fields = {};
    password = '';

    if (open === undefined) return;

    email = open?.email ?? '';
    fullName = open?.fullName ?? '';
    phone = open?.phone ?? '';
    isActive = open?.isActive ?? true;
    isSuperuser = open?.isSuperuser ?? false;
    codes = [...(open?.permissions ?? [])];
  });

  const sameCodes = (a: readonly number[], b: readonly number[]) =>
    a.length === b.length && a.every((code, i) => code === b[i]);

  /**
   * Checked on click rather than gating the button: Save stays clickable and
   * says what is missing, at the field that is missing it. Keys match the
   * server's own `error.fields` paths so both render through one code path.
   */
  const GATE: readonly GateField[] = [
    { key: 'fullName', id: 'operator-name' },
    { key: 'email', id: 'operator-email' },
    { key: 'password', id: 'operator-password' },
  ];

  function localIssues(): Record<string, string> {
    const issues: Record<string, string> = {};
    if (fullName.trim().length < 2) issues.fullName = t('access.nameInvalid');
    if (!email.trim()) issues.email = t('access.emailRequired');
    if (!isEdit && password.length < 12) issues.password = t('access.passwordMin');
    return issues;
  }

  /**
   * Forgiving live: a message that has been revealed disappears the moment its
   * field is right. Only ever hides — nothing is revealed before the operator
   * asks to save, so nobody is scolded for a field they have not reached.
   *
   * `fields` is read inside `untrack` because writing it is this effect's own
   * output; tracking it would make the effect its own trigger.
   */
  $effect(() => {
    const issues = localIssues();
    untrack(() => {
      const stale = Object.keys(fields).filter(
        (key) => GATE.some((field) => field.key === key) && !issues[key],
      );
      if (stale.length === 0) return;
      const next = { ...fields };
      for (const key of stale) delete next[key];
      fields = next;
    });
  });

  async function save() {
    const issues = localIssues();
    if (Object.keys(issues).length > 0) {
      fields = issues;
      error = null;
      focusFirstIssue(issues, GATE);
      return;
    }

    saving = true;
    error = null;
    fields = {};

    try {
      if (open) await saveExisting(open);
      else await createNew();

      toast.success(t(open ? 'access.toastSaved' : 'access.toastCreated', { email }));
      onSaved();
      onClose();
    } catch (err) {
      error = errorMessage(err);
      fields = errorFields(err);
      toast.error(error);
    } finally {
      saving = false;
    }
  }

  async function createNew() {
    await unwrap(
      await api.api.admin.users.$post({
        json: {
          email: email.trim(),
          fullName: fullName.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          password,
          isSuperuser,
          permissions: codes,
        },
      }),
    );
  }

  async function saveExisting(target: AdminUser) {
    const accessChanged =
      canAssign &&
      !isSelf &&
      (isSuperuser !== target.isSuperuser || !sameCodes(codes, target.permissions));

    if (accessChanged) {
      await unwrap(
        await api.api.admin.users[':id'].permissions.$put({
          param: { id: target.id },
          json: { isSuperuser, permissions: codes },
        }),
      );
    }

    const profile = {
      ...(email.trim() !== target.email ? { email: email.trim() } : {}),
      ...(fullName.trim() !== (target.fullName ?? '') ? { fullName: fullName.trim() } : {}),
      ...(phone.trim() !== (target.phone ?? '') ? { phone: phone.trim() } : {}),
      ...(isActive !== target.isActive ? { isActive } : {}),
    };

    if (Object.keys(profile).length > 0) {
      await unwrap(
        await api.api.admin.users[':id'].$patch({ param: { id: target.id }, json: profile }),
      );
    }
  }
</script>

<Sheet.Root
  open={open !== undefined}
  onOpenChange={(next) => {
    if (!next && !saving) onClose();
  }}
>
  <Sheet.Content
    side="right"
    class="gap-0 p-0 data-[side=right]:sm:max-w-4xl"
    showCloseButton={false}
  >
    <Sheet.Header class="border-b bg-muted/50">
      <Sheet.Title>{isEdit ? t('access.sheetEditTitle') : t('access.newOperator')}</Sheet.Title>
      <Sheet.Description>
        {t('access.sheetDescription')}
      </Sheet.Description>
    </Sheet.Header>

    <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
      {#if error}
        <p class="rounded-md bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      {/if}

      {#if open && !open.hasPassword}
        <p class="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
          {t('access.noPasswordNotice')}
        </p>
      {/if}

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <Label class="mb-1.5" for="operator-name">{t('access.fullNameLabel')}</Label>
          <Input
            id="operator-name"
            disabled={!canEditProfile}
            bind:value={fullName}
            placeholder="Giulia Rossi"
            aria-invalid={fields.fullName ? 'true' : undefined}
          />
          {#if fields.fullName}
            <p class="mt-1 text-xs text-destructive" role="alert">{fields.fullName}</p>
          {/if}
        </div>

        <div>
          <Label class="mb-1.5" for="operator-email">{t('auth.email')}</Label>
          <Input
            id="operator-email"
            disabled={!canEditProfile}
            type="email"
            bind:value={email}
            placeholder="giulia@miamedical.it"
            aria-invalid={fields.email ? 'true' : undefined}
          />
          {#if fields.email}
            <p class="mt-1 text-xs text-destructive" role="alert">{fields.email}</p>
          {/if}
        </div>

        <div>
          <Label class="mb-1.5" for="operator-phone">{t('access.phoneLabel')}</Label>
          <Input
            id="operator-phone"
            disabled={!canEditProfile}
            bind:value={phone}
            placeholder={t('common.optional')}
          />
        </div>

        {#if isEdit}
          <div>
            <Label class="mb-1.5" for="operator-active">{t('access.accountLabel')}</Label>
            <div class="flex h-9 items-center gap-2">
              <Switch
                id="operator-active"
                checked={isActive}
                disabled={isSelf || !canEditProfile}
                onCheckedChange={(checked) => (isActive = checked)}
              />
              <span class="text-sm text-muted-foreground">
                {#if isSelf}
                  {t('access.cannotDisableSelf')}
                {:else}
                  {isActive ? t('access.canSignIn') : t('access.disabledSignedOut')}
                {/if}
              </span>
            </div>
          </div>
        {:else}
          <div>
            <Label class="mb-1.5" for="operator-password">{t('auth.password')}</Label>
            <PasswordInput
              id="operator-password"
              bind:value={password}
              autocomplete="new-password"
              placeholder={t('access.passwordPlaceholder')}
              aria-invalid={fields.password ? 'true' : undefined}
            />
            {#if fields.password}
              <p class="mt-1 text-xs text-destructive" role="alert">{fields.password}</p>
            {/if}
          </div>
        {/if}
      </div>

      <div class="border-t pt-5">
        <PermissionPicker
          bind:codes
          bind:isSuperuser
          readOnly={isSelf || !canAssign}
          readOnlyReason={pickerReason}
          grantable={(code) => session.can(code)}
          canGrantSuperuser={session.user?.isSuperuser === true}
        />
      </div>
    </div>

    <Sheet.Footer class="flex-row items-center justify-between border-t bg-muted/50">
      {#if readOnlyAll}
        <Button variant="destructive" class="ml-auto" onclick={onClose}>
          {t('common.close')}
        </Button>
      {:else}
        <Button variant="destructive" disabled={saving} onclick={onClose}>
          {t('common.cancel')}
        </Button>
        <BusyButton busy={saving} busyLabel={t('common.saving')} onclick={save}>
          {isEdit ? t('access.saveChanges') : t('access.createOperator')}
        </BusyButton>
      {/if}
    </Sheet.Footer>
  </Sheet.Content>
</Sheet.Root>
