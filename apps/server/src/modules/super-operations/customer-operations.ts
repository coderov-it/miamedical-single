/**
 * The five operations on a storefront account. Each runs inside the service's
 * transaction and returns the values it READ before and after its write.
 */

import type { Transaction } from '@mia/db';
import { eq } from '@mia/db';
import { customerAccounts } from '@mia/db/schema';

import { conflict } from '../../shared/http/errors.ts';
import * as accounts from '../customer-auth/repo.ts';
import { badField, lockCustomer, type Input, type Outcome } from './shared.ts';

const EMAIL_TAKEN = 'Another account already uses this address.';

async function read(tx: Transaction, id: string) {
  const [row] = await tx
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, id))
    .limit(1);
  if (!row) throw new Error(`customer account ${id} disappeared inside its own transaction`);
  return row;
}

function outcome(
  account: { id: string; email: string },
  before: Outcome['before'],
  after: Outcome['after'],
): Outcome {
  return {
    targetLabel: account.email,
    customerAccountId: account.id,
    orderId: null,
    before,
    after,
  };
}

/** No email is sent and the account stays unactivated: the customer claims it by signing in. */
export async function create(tx: Transaction, input: Input<'customer.create'>): Promise<Outcome> {
  const [inserted] = await tx
    .insert(customerAccounts)
    .values({
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone || null,
    })
    .onConflictDoNothing({ target: customerAccounts.email })
    .returning({ id: customerAccounts.id });
  if (!inserted) throw badField('email', EMAIL_TAKEN);

  const row = await read(tx, inserted.id);
  const name = `${row.firstName} ${row.lastName}`;
  return outcome(row, {}, { name, email: row.email, phone: row.phone });
}

/** Signs the customer out everywhere and spends the links that could sign them back in. */
async function cutAccess(tx: Transaction, id: string): Promise<void> {
  await accounts.deleteSessionsForAccount(tx, id);
  await accounts.consumeSignInTokensForAccount(tx, id);
}

export async function setActive(
  tx: Transaction,
  input: Input<'customer.ban'> | Input<'customer.unban'>,
): Promise<Outcome> {
  const active = input.operation === 'customer.unban';
  const account = await lockCustomer(tx, input.customerId);
  if (account.isActive === active) {
    throw conflict(active ? 'This account is not banned.' : 'This account is already banned.');
  }

  await tx
    .update(customerAccounts)
    .set({ isActive: active })
    .where(eq(customerAccounts.id, account.id));
  if (!active) await cutAccess(tx, account.id);

  const row = await read(tx, account.id);
  return outcome(row, { active: account.isActive }, { active: row.isActive });
}

/** The old inbox must not get in afterwards. Old orders keep the address they were placed with. */
export async function changeEmail(
  tx: Transaction,
  input: Input<'customer.change_email'>,
): Promise<Outcome> {
  const account = await lockCustomer(tx, input.customerId);
  if (account.email === input.email) throw badField('email', 'This is already the address.');
  const [taken] = await tx
    .select({ id: customerAccounts.id })
    .from(customerAccounts)
    .where(eq(customerAccounts.email, input.email))
    .limit(1);
  if (taken) throw badField('email', EMAIL_TAKEN);

  await tx
    .update(customerAccounts)
    .set({ email: input.email })
    .where(eq(customerAccounts.id, account.id));
  await cutAccess(tx, account.id);

  const row = await read(tx, account.id);
  /* Labelled by the address the operator picked: the one they will search for. */
  return outcome(account, { email: account.email }, { email: row.email });
}

export async function removePassword(
  tx: Transaction,
  input: Input<'customer.remove_password'>,
): Promise<Outcome> {
  const account = await lockCustomer(tx, input.customerId);
  if (account.passwordHash === null) throw conflict('This account has no password.');

  await tx
    .update(customerAccounts)
    .set({ passwordHash: null })
    .where(eq(customerAccounts.id, account.id));
  await accounts.deleteSessionsForAccount(tx, account.id);

  /* Only whether there is one: a hash never goes into history. */
  const row = await read(tx, account.id);
  return outcome(row, { hasPassword: true }, { hasPassword: row.passwordHash !== null });
}
