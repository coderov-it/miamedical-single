import { fileURLToPath } from 'node:url';

import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    sveltekit({
      // The admin is a static SPA: no server rendering, no server routes, no Node
      // process at runtime. `ssr = false` lives in `src/routes/+layout.ts`; this
      // configuration only decides what the build emits.
      preprocess: vitePreprocess(),
      // `fallback` is what makes it an SPA — every unmatched path is served
      // index.html and the client router takes over. `dist` rather than the
      // default `build` keeps turbo.json's "outputs": ["dist/**"] accurate.
      adapter: adapter({ pages: 'dist', assets: 'dist', fallback: 'index.html' }),
      // No `alias`: Kit 3 deprecates it. `#lib/*` and `#src/*` are Node subpath
      // imports in package.json, which Vite, TypeScript and `node --test` all
      // resolve natively.
      // The one `.env` lives at the monorepo root; this app has none of its own.
      // Kit reads env through this option (default `process.cwd()`) and ignores
      // Vite's `envDir` entirely.
      // Without it `$app/env/public` (src/env.ts) is empty, `mediaUrl()` falls back to a
      // same-origin path, and every uploaded image 404s.
      env: { dir: fileURLToPath(new URL('../../', import.meta.url)) },
    }),
    tailwindcss(),
  ],

  // No dev proxy. The admin builds to a static folder that has to run from any
  // host, so `API_BASE` in src/lib/api.ts is absolute and dev calls the API the
  // same way the deployed build does — nothing here to diverge from.
  server: {
    port: 5173,
  },

  build: {
    sourcemap: true,
    rolldownOptions: {
      // The plugin-timing table prints at warning level on every build, and it
      // always names svelte compile: noise that buries real warnings. Flip it
      // back on when profiling a slow build.
      checks: { bundlerTimings: false },
    },
  },
});
