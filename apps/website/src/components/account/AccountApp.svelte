<!--
  The customer area, as one island.

  Mounted by the thin shims under pages/account/**, which each state the
  screen their URL names. It owns the session, the router and the order cache;
  the screens under it own only what they look like.

  `client:load`, not `client:only`: Astro server-renders the loading plate, so
  the first paint is the same real HTML the three separate pages produced. And
  not `client:visible` — the island IS the page, so waiting for an
  intersection would leave a customer looking at "Caricamento…" that never
  resolves.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { AccountCopy } from '~/lib/account-page';
  import { setAccountContext, say } from '~/lib/account-context';
  import { AccountRouter } from '~/lib/account-router.svelte';
  import { accountHref, type AccountScreen } from '~/lib/account-routes';
  import { AccountSession } from '~/lib/account-session.svelte';
  import { AccountStore } from '~/lib/account-state.svelte';
  import { NotificationStore } from '~/lib/notifications.svelte';
  import { RenewalLauncher } from '~/lib/renewal-launcher.svelte';
  import { wasSignedIn } from '~/lib/signed-in-hint';

  import AccountShell from './AccountShell.svelte';
  import AccountSkeleton from './AccountSkeleton.svelte';
  import NotificationsScreen from './NotificationsScreen.svelte';
  import OrderDetailScreen from './OrderDetailScreen.svelte';
  import OrdersScreen from './OrdersScreen.svelte';
  import ProfileScreen from './ProfileScreen.svelte';
  import RenewalDialog from './renewal/RenewalDialog.svelte';
  import { documentTitle } from './titles';

  interface Props {
    /** Server-resolved copy and routes for this request's locale. */
    copy: AccountCopy;
    /** Which screen this URL names. Stated by the shim, never parsed here. */
    initial: AccountScreen;
  }

  const { copy, initial }: Props = $props();

  /* The props are the server's, handed over once at hydration and never changed:
     the island is built from their first value on purpose. `untrack` says so. */
  const session = untrack(() => new AccountSession(copy.routes.login, copy.routes.home));
  const router = untrack(() => new AccountRouter(copy.routes, initial));
  const orders = new AccountStore(session);
  const notifications = new NotificationStore(session);
  const renewal = new RenewalLauncher();

  untrack(() => setAccountContext({ copy, router, session, orders, notifications, renewal }));

  let screenEl = $state<HTMLElement>();

  /* Which loading plate to show. The server cannot see the API's cookie, so it
     paints the plain spinner; the browser swaps in the account-shaped skeleton
     only for someone signed in here before. A visitor must never see a
     dashboard about to fill in — see lib/signed-in-hint.ts. */
  let expectSignedIn = $state(false);
  $effect(() => {
    expectSignedIn = wasSignedIn();
  });

  /* Read once into a local: `{@const}` is not legal as a child of a plain
     element, and narrowing `router.screen.name` inline across a getter does
     not give the `{:else}` arm its `number`. */
  const screen = $derived(router.screen);

  $effect(() => router.mount());

  $effect(() => {
    void session.ensureLoaded().then(() => {
      /* Signed out is the expected first state for anyone arriving from an
         email whose link has already been used, so send them to sign in
         rather than showing an error. */
      if (!session.isAuthenticated) session.redirectToLogin();
    });
  });

  /* The feed is opened by the ISLAND, not by its screen: the count sits in the
     navigation on all four screens, and a stream that only ran while the
     notifications screen was showing would be a live feed you had to already
     be looking at. Snapshot first so the badge is right before the stream has
     said anything. */
  $effect(() => {
    if (!session.isAuthenticated) return;
    void notifications.ensureLoaded();
    notifications.connect();
    return () => notifications.disconnect();
  });

  /* Restored from the back/forward cache, where no script re-runs. `no-store`
     on these routes already makes them bfcache-ineligible in Chrome and
     Firefox, so this is the belt to that braces — and it is the same
     `pageshow` pattern SiteHeader uses for the cart badge. */
  $effect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) void session.revalidate();
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  });

  /* A client-side navigation moves no document, so nothing updates the tab or
     the history entry's label unless we do. Only the shim set the first one.
     The three names live in `titles.ts`, beside the ones the shell paints. */
  $effect(() => {
    document.title = documentTitle(copy, router.screen);
  });

  /* The language switcher is server-rendered chrome, so after a client-side
     hop it still offers the screen the reader arrived on: switch to German
     from an order detail and you land on the German order LIST. Repoint it at
     the screen actually showing. `data-language` carries the registry code —
     the anchor's own `lang` is a BCP-47 tag, which is not the same key. */
  $effect(() => {
    const screen = router.screen;
    for (const anchor of document.querySelectorAll<HTMLAnchorElement>(
      '[data-language-switcher] a[data-language]',
    )) {
      const routes = copy.languageRoutes[anchor.dataset.language ?? ''];
      if (routes) anchor.href = accountHref(routes, screen);
    }
  });

  /* And nothing announces the new screen either: there is no load event for a
     screen reader to react to, and the clicked link has just been removed from
     the DOM, so focus would fall to <body>. Move it to the new screen — but
     never on the first render, which would steal focus on page load. */
  let settled = false;
  $effect(() => {
    const screen = router.screen;
    if (!settled) {
      settled = true;
      return;
    }
    void screen;
    screenEl?.focus();
  });
</script>

{#if session.loading && expectSignedIn}
  <AccountSkeleton label={say(copy, 'account.loading')} screen={screen.name} />
{:else if session.loading}
  <!-- The server-rendered first paint: nothing account-shaped until we know. -->
  <div class="bg-page flex min-h-[60vh] items-center justify-center">
    <p class="sr-only" role="status">{say(copy, 'account.loading')}</p>
    <div
      aria-hidden="true"
      class="border-hair border-t-ink size-8 animate-spin rounded-full border-[3px] motion-reduce:animate-none"
    ></div>
  </div>
{:else if session.customer}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div bind:this={screenEl} tabindex="-1" class="outline-none">
    <AccountShell>
      {#if screen.name === 'account'}
        <ProfileScreen />
      {:else if screen.name === 'notifications'}
        <NotificationsScreen />
      {:else if screen.name === 'orders'}
        <OrdersScreen />
      {:else}
        <OrderDetailScreen number={screen.number} />
      {/if}
    </AccountShell>
  </div>
  <!-- Outside the screen wrapper: one modal, opened from any screen. -->
  {#if renewal.orderNumber}
    <RenewalDialog number={renewal.orderNumber} />
  {/if}
{/if}
