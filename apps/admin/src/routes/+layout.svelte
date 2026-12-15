<script lang="ts">
  import { ModeWatcher } from 'mode-watcher';

  import '#src/styles/app.css';

  import { Toaster } from '#lib/components/ui/sonner/index.js';
  import NavigationProgress from '#lib/components/navigation-progress.svelte';
  import { session } from '#lib/session.svelte.ts';

  let { children } = $props();

  // One `/me` request for the life of the app. Everything below renders off
  // `session.loading` / `session.isAuthenticated` until it resolves.
  void session.ensureLoaded();
</script>

<!-- Owns the `.dark` class and its localStorage persistence, and injects the
     blocking script that applies the stored theme before first paint. -->
<ModeWatcher />
<NavigationProgress />

{@render children()}

<Toaster position="bottom-right" richColors closeButton />
