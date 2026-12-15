// drizzle-kit config for `pnpm run migrate` in a release (shipped to its root).
// Applies the SQL in ./drizzle (packages/db/drizzle) to DATABASE_URL from ./.env.
process.loadEnvFile('.env');

export default {
  dialect: 'postgresql',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL },
};
