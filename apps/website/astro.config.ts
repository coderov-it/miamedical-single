import { fileURLToPath } from 'node:url';

import node from '@astrojs/node';
import svelte from '@astrojs/svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, envField } from 'astro/config';

const site = process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321';

/**
 * The one `.env` lives at the monorepo root; this app has none of its own.
 * Without this, `import.meta.env.PUBLIC_*` is empty and `mediaUrl()` silently
 * falls back to a same-origin path, so every stored image 404s.
 */
const envDir = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig({
  site,

  /**
   * Every locale is rendered on the server. The strict English route map
   * rewrites only the route declaration, while its locale and public path stay
   * in middleware locals for the page render.
   */
  output: 'server',
  adapter: node({ mode: 'standalone' }),

  /**
   * nginx terminates TLS and forwards `Host` + `X-Forwarded-Proto: https`.
   * Since Astro 7.3.6 those headers are ignored unless the host is listed here,
   * and the request URL falls back to `http://localhost:<port>` — which fails
   * Astro's origin check on the checkout form POST (403 for browsers that do
   * not send `Sec-Fetch-Site`) and puts localhost into `Astro.url.origin`.
   * Only the storefront's own hostname is trusted, whatever the protocol.
   */
  security: {
    allowedDomains: [{ hostname: new URL(site).hostname }],
  },

  /**
   * Svelte is here for the islands. Two of them: the cart
   * (`components/cart/`, docs/code/storefront-cart.md) and the customer area
   * (`components/account/`, docs/code/storefront-account-island.md). Every
   * other page is server-rendered HTML plus small inline scripts.
   *
   * No `@astrojs/sitemap` either: it can only list routes it sees at build
   * time, and every page here is `prerender = false` — so it emitted nothing,
   * and could never have found `/en/*` or `/fr/*`, which exist as middleware
   * rewrites rather than as page files. `pages/sitemap.xml.ts` replaces it.
   */
  integrations: [svelte()],

  /**
   * Server secrets read at RUNTIME through `astro:env/server` — never inlined
   * into the build, unlike a bare `import.meta.env.X`.
   *
   * PLAYGROUND_TOKEN unset is the playground switched off: every
   * `/playground/*` URL 404s. See `src/lib/playground.ts`.
   */
  env: {
    schema: {
      PLAYGROUND_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },

  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },

  image: {
    // Product media is served from object storage / CDN.
    domains: [],
    remotePatterns: [{ protocol: 'https' }],
  },

  // No dev proxy: `api.ts` calls PUBLIC_API_URL absolutely, in the browser
  // and during SSR alike, so dev and production resolve the API identically.
  vite: {
    envDir,

    /**
     * Tailwind v4 has no config file: the whole design system lives in
     * `src/styles/app.css` as `@theme` tokens. See
     * docs/code/storefront-design-system.md.
     */
    plugins: [tailwindcss()],

    /**
     * Dev only. Vite marks `.vite/deps` files immutable for a year, and
     * `astro check` or an install can rewrite them under a running dev server.
     * A browser holding the old copy then asks for a chunk that is gone (504),
     * and the account island stays on its spinner until the cache is cleared.
     */
    server: { headers: { 'Cache-Control': 'no-store' } },
  },

  server: {
    port: parseInt((process.env.WEB_PORT as string) || '4321'),
    host: (process.env.WEB_HOST as string) || '0.0.0.0',
  },
});
