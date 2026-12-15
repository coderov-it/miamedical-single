import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * The admin's environment, declared the SvelteKit 3 way: a variable that is not
 * declared here does not exist in `$app/env/public` — `import { PUBLIC_API_URL }`
 * would build, warn, and be `undefined` at runtime.
 *
 * All three are `static`: the admin is a static SPA (adapter-static, no server
 * at runtime), so the value can only come from the build. turbo.json lists them
 * as build env, and vite.config.ts points Kit at the monorepo root `.env`.
 * All three are optional — an unset or empty value is `undefined`, and each
 * reader keeps its own fallback (`lib/api.ts`, the "view on site" links).
 */
const optional = (value: string | undefined) => value || undefined;

export const variables = defineEnvVars({
  PUBLIC_API_URL: {
    public: true,
    static: true,
    schema: optional,
    description: 'API origin the admin calls, without a trailing slash.',
  },
  PUBLIC_MEDIA_BASE_URL: {
    public: true,
    static: true,
    schema: optional,
    description: 'CDN origin for stored media, without a trailing slash.',
  },
  PUBLIC_SITE_URL: {
    public: true,
    static: true,
    schema: optional,
    description: 'Storefront origin, for "view on site" links.',
  },
});
