import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

/**
 * Apply pending migrations from a drizzle folder (`NNNN_*.sql` + `meta/_journal.json`).
 *
 * The runtime counterpart of `drizzle-kit migrate`, for places where drizzle-kit
 * (a dev dependency) is not installed, i.e. the deployed API artifact.
 *
 * Same bookkeeping as drizzle-kit: both go through drizzle-orm's pg dialect, whose
 * defaults are the `drizzle.__drizzle_migrations` table, and `drizzle.config.ts` sets
 * no override. So a database migrated by `pnpm db:migrate` has zero pending here and
 * the reverse. A migration is pending when its journal `when` is newer than the latest
 * `created_at` in that table. Each run is one transaction: a failure applies nothing.
 *
 * Opens one connection and always closes it, so a CLI can exit cleanly.
 */
export interface MigrateResult {
  /** Journal tags (file names without `.sql`) that this run applied, oldest first. */
  applied: string[];
}

interface JournalEntry {
  tag: string;
  when: number;
}

export async function runMigrations(url: string, migrationsFolder: string): Promise<MigrateResult> {
  const journal = JSON.parse(readFileSync(join(migrationsFolder, 'meta', '_journal.json'), 'utf8'));
  const entries = journal.entries as JournalEntry[];

  const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    /* The table does not exist on a fresh database: nothing is applied yet. */
    const [exists] = await client`select to_regclass('drizzle.__drizzle_migrations') as name`;
    let lastApplied = 0;
    if (exists?.name) {
      const [last] = await client`
        select created_at from drizzle.__drizzle_migrations order by created_at desc limit 1`;
      lastApplied = last ? Number(last.created_at) : 0;
    }
    const pending = entries.filter((entry) => entry.when > lastApplied).map((e) => e.tag);

    if (pending.length > 0) {
      await migrate(drizzle(client), { migrationsFolder });
    }
    return { applied: pending };
  } finally {
    await client.end({ timeout: 5 });
  }
}
