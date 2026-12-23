/**
 * Database fixtures for the super-operations integration tests. Every scenario
 * runs inside a transaction that is rolled back; `run()` nests a savepoint in
 * it, so a refused operation rolls back exactly as it would on its own.
 */

import assert from 'node:assert/strict';

import { createDatabase, sql } from '@mia/db';
import type { Database } from '@mia/db';
import type { SuperOperationInput } from '@mia/validators';

import type { SessionUser } from '../../shared/http/context.ts';

try {
  process.loadEnvFile(new URL('../../../../../.env', import.meta.url));
} catch {
  /* DATABASE_URL may come from the shell instead. */
}

export const enabled = process.env.MIA_DB_TESTS === '1' && Boolean(process.env.DATABASE_URL);
export const skip = !enabled && 'set MIA_DB_TESTS=1 and DATABASE_URL';
export const db = enabled ? createDatabase({ max: 1 }) : undefined;

/* Loaded only when enabled: these modules read the whole server environment at import. */
export const service = enabled
  ? await import('./service.ts')
  : ({} as typeof import('./service.ts'));

export type Tx = Parameters<Parameters<NonNullable<typeof db>['transaction']>[0]>[0];
export const asDb = (tx: Tx) => tx as unknown as Database;
const ROLLBACK = Symbol('rollback');

export async function rolledBack(body: (tx: Tx) => Promise<void>): Promise<void> {
  assert.ok(db);
  try {
    await db.transaction(async (tx) => {
      await body(tx);
      throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
}

export const close = async () => {
  await (db?.$client as { end?: () => Promise<void> } | undefined)?.end?.();
};

async function insertedId(tx: Tx, query: ReturnType<typeof sql>): Promise<string> {
  const rows = await tx.execute<{ id: string }>(query);
  return rows[0]!.id;
}

export async function superuser(tx: Tx): Promise<SessionUser> {
  const email = `su-${crypto.randomUUID()}@example.invalid`;
  const id = await insertedId(
    tx,
    sql`INSERT INTO admin_users (email, is_superuser) VALUES (${email}, true) RETURNING id`,
  );
  return { id, email, fullName: 'Root', isSuperuser: true, permissions: [] };
}

export async function customer(
  tx: Tx,
  patch: { active?: boolean; password?: string | null; firstName?: string } = {},
) {
  const email = `c-${crypto.randomUUID()}@example.invalid`;
  const id = await insertedId(
    tx,
    sql`INSERT INTO customer_accounts (email, first_name, last_name, is_active, password_hash)
        VALUES (${email}, ${patch.firstName ?? 'Anna'}, 'Rossi', ${patch.active ?? true},
          ${patch.password ?? null}) RETURNING id`,
  );
  return { id, email };
}

/** A session and a live magic link for the account. */
export async function signIn(tx: Tx, accountId: string): Promise<void> {
  await tx.execute(sql`INSERT INTO customer_sessions (id, customer_account_id, expires_at)
    VALUES (${crypto.randomUUID()}, ${accountId}, now() + interval '1 day')`);
  await tx.execute(sql`INSERT INTO customer_auth_tokens (id, customer_account_id, purpose, expires_at)
    VALUES (${crypto.randomUUID()}, ${accountId}, 'magic_link', now() + interval '1 day')`);
}

/** `[sessions, unspent sign-in tokens]` */
export async function access(tx: Tx, accountId: string): Promise<[number, number]> {
  const rows = await tx.execute<{ sessions: number; tokens: number }>(sql`
    SELECT (SELECT count(*)::int FROM customer_sessions WHERE customer_account_id = ${accountId}) AS sessions,
      (SELECT count(*)::int FROM customer_auth_tokens
        WHERE customer_account_id = ${accountId} AND consumed_at IS NULL) AS tokens`);
  return [rows[0]!.sessions, rows[0]!.tokens];
}

export async function product(tx: Tx, stock: number): Promise<{ id: string; slug: string }> {
  const slug = `t-${crypto.randomUUID()}`;
  const category = await insertedId(
    tx,
    sql`INSERT INTO categories (code) VALUES (${slug}) RETURNING id`,
  );
  const id = await insertedId(
    tx,
    sql`INSERT INTO products (category_id, status, pricing_mode, base_price, stock)
        VALUES (${category}, 'active', 'fixed', '10.00', ${stock}) RETURNING id`,
  );
  await tx.execute(sql`INSERT INTO product_translations (product_id, language_code, title, slug)
    VALUES (${id}, 'it', 'Wheelchair', ${slug})`);
  return { id, slug };
}

export interface OrderSeed {
  status?: string;
  payment?: string;
  accountId?: string | null;
  /** `payment_due_at` as an offset from now, e.g. `1 hour`. */
  due?: string | null;
  productId?: string | null;
  mode?: 'rental' | 'fixed';
  unit?: 'day' | 'hour';
  quantity?: number;
  taken?: boolean;
}

export async function order(tx: Tx, seed: OrderSeed = {}) {
  const number = `TEST-${crypto.randomUUID()}`;
  const id = await insertedId(
    tx,
    sql`INSERT INTO orders (number, email, first_name, last_name, subtotal, total, status,
          payment_status, customer_account_id, payment_due_at, stock_taken, customer_type,
          codice_fiscale)
        VALUES (${number}, 'o@example.invalid', 'Mario', 'Bianchi', '10.00', '10.00',
          ${seed.status ?? 'pending'}, ${seed.payment ?? 'unpaid'}, ${seed.accountId ?? null},
          ${seed.due ? sql`now() + ${seed.due}::interval` : null}, ${seed.taken ?? true},
          'private', 'RSSNNA80A41H501Z') RETURNING id`,
  );
  const mode = seed.mode ?? 'rental';
  const rental = {
    startDate: '2027-01-10',
    endDate: '2027-01-20',
    duration: 10,
    unit: seed.unit ?? 'day',
    packageCode: 'keep-me',
  };
  const configuration = { pricingMode: mode, ...(mode === 'rental' ? { rental } : {}) };
  await tx.execute(sql`INSERT INTO order_items
      (order_id, product_id, product_title, quantity, unit_price, total, configuration)
    VALUES (${id}, ${seed.productId ?? null}, 'Wheelchair', ${seed.quantity ?? 1}, '10.00', '10.00',
      ${JSON.stringify(configuration)}::text::jsonb)`);
  return { id, number };
}

/** A past status move, older than anything the operation itself writes. */
export async function moved(tx: Tx, orderId: string, from: string, to: string): Promise<void> {
  await tx.execute(sql`INSERT INTO order_status_events
      (order_id, field, from_value, to_value, created_at)
    VALUES (${orderId}, 'status', ${from}, ${to}, now() - interval '1 hour')`);
}

export async function stockOf(tx: Tx, productId: string): Promise<number> {
  const rows = await tx.execute<{ stock: number }>(
    sql`SELECT stock FROM products WHERE id = ${productId}`,
  );
  return rows[0]!.stock;
}

/** Runs one operation and returns its history row. */
export async function perform(
  tx: Tx,
  actor: SessionUser,
  input: Record<string, unknown>,
): Promise<{ before: unknown; after: unknown; target_label: string; actor_email: string }> {
  const body = { reason: 'Test reason', ...input } as SuperOperationInput;
  const id = await service.run(asDb(tx), body, actor);
  const rows = await tx.execute<{
    before: unknown;
    after: unknown;
    target_label: string;
    actor_email: string;
  }>(sql`SELECT before, after, target_label, actor_email FROM super_operations WHERE id = ${id}`);
  return rows[0]!;
}

/** The operation is refused with this status, and this field when it is a 422. */
export async function refused(
  work: Promise<unknown>,
  status: number,
  field?: string,
): Promise<void> {
  let caught: unknown;
  await work.catch((error: unknown) => (caught = error));
  const response = (caught as { getResponse?: () => Response } | undefined)?.getResponse?.();
  assert.equal(response?.status, status, String(caught));
  if (!field) return;
  const body = (await response!.json()) as { error: { fields: object } };
  assert.deepEqual(Object.keys(body.error.fields), [field]);
}
