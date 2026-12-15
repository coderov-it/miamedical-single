import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runMigrations } from '@mia/db/migrate';

/**
 * Migration CLI: `node dist/migrate.js`. Applies pending migrations and exits.
 * Used by the shipdeck `setup` step (docs/code/deploy.md); it never boots the app.
 *
 * Reads only DATABASE_URL, deliberately not `config/env.ts`, which validates every
 * server variable and would make a migration fail over an unrelated one.
 * The SQL folder is `./drizzle` next to this file, i.e. `dist/drizzle` (shipdeck places
 * packages/db/drizzle there, see deploy/<env>.yaml), so it does not depend on the cwd.
 *
 * Exit 0: applied or nothing to do. Exit 1: anything else.
 */
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('[migrate] DATABASE_URL is not set; nothing was migrated.');
  process.exit(1);
}

const folder = join(dirname(fileURLToPath(import.meta.url)), 'drizzle');

try {
  const { applied } = await runMigrations(url, folder);
  if (applied.length === 0) {
    console.log('[migrate] 0 pending migrations, database is up to date.');
  } else {
    console.log(`[migrate] applied ${applied.length}: ${applied.join(', ')}`);
  }
} catch (error) {
  console.error('[migrate] failed, no migration from this run was applied:', error);
  process.exit(1);
}
