<!--
  The admin's navigation rail.

  Sections come from `nav.ts` already filtered by ROUTE_ACCESS, so anything
  rendered here is something the visitor can actually open. Sign-out is behind
  an AlertDialog rather than a bare button — it is a one-click way to lose an
  unsaved product edit.

  The footer identity is the way to your own account, and it is a link rather
  than a nav entry on purpose: your name and password are not a section of the
  back office, so `nav.ts` says nothing about them. Clicking who you are is
  where every operator looks for their own details, including the ones holding
  no permission at all — for whom this is the only page they can open.
-->
<script lang="ts">
  import HeartPulseIcon from '@lucide/svelte/icons/heart-pulse';
  import LogOutIcon from '@lucide/svelte/icons/log-out';

  import { goto } from '$app/navigation';
  import { page } from '$app/state';

  import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
  import * as Sidebar from '#lib/components/ui/sidebar/index.js';
  import { isNavItemActive, visibleNavigation } from '#lib/nav.ts';
  import { routes } from '#lib/routes.ts';
  import { session } from '#lib/session.svelte.ts';
  import { t, tn } from '#lib/ui-text/index.ts';

  const sections = $derived(
    visibleNavigation((code) => session.can(code), session.user?.isSuperuser),
  );

  const identity = $derived(session.user?.fullName ?? session.user?.email ?? '');
  /**
   * There are no roles to show. A superuser is worth naming because it means
   * unrestricted access; everyone else is described by how much they can reach,
   * which is the only thing access is made of.
   */
  const access = $derived(
    session.user?.isSuperuser
      ? t('shell.superuser')
      : session.user
        ? tn('shell.permissionCount', session.user.permissions.length)
        : '',
  );
  const initials = $derived(
    (session.user?.fullName ?? session.user?.email ?? '?').slice(0, 2).toUpperCase(),
  );

  async function signOut() {
    await session.logout();
    await goto(routes.login);
  }
</script>

<Sidebar.Root collapsible="icon">
  <Sidebar.Header>
    <div class="flex items-center gap-2 px-1 py-1.5">
      <div
        class="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"
      >
        <HeartPulseIcon class="size-4" />
      </div>
      <div class="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
        <span class="truncate text-sm font-semibold">Mia Medical</span>
        <span class="truncate text-xs text-muted-foreground">{t('shell.backOffice')}</span>
      </div>
    </div>
  </Sidebar.Header>

  <!-- `viewport` fetches every section's page code as soon as the sidebar is on
       screen, so a click lands on a route that is already downloaded. Hover
       (the body-wide default) starts too late: the chunk is still in flight
       when the click arrives, and the old page sits there looking stuck. -->
  <Sidebar.Content data-sveltekit-preload-code="viewport">
    {#each sections as section (section.titleKey)}
      <Sidebar.Group>
        <Sidebar.GroupLabel>{t(section.titleKey)}</Sidebar.GroupLabel>
        <Sidebar.GroupContent>
          <Sidebar.Menu>
            {#each section.items as item (item.url)}
              {@const Icon = item.icon}
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  isActive={isNavItemActive(page.url.pathname, item.url)}
                  tooltipContent={t(item.titleKey)}
                >
                  {#snippet child({ props })}
                    <a href={item.url} {...props}>
                      <Icon />
                      <span>{t(item.titleKey)}</span>
                    </a>
                  {/snippet}
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
            {/each}
          </Sidebar.Menu>
        </Sidebar.GroupContent>
      </Sidebar.Group>
    {/each}
  </Sidebar.Content>

  <!--
    A hairline, not a filled block. The footer is an identity strip that happens
    to be clickable, so it separates itself from the nav with a border and takes
    highlight only on hover — a persistent `isActive` fill here reads as a grey
    slab across the bottom of a light sidebar, and competes with the nav item
    that is actually marking where you are.
  -->
  <Sidebar.Footer class="border-t border-sidebar-border">
    <Sidebar.Menu>
      <!--
        `MenuButton size="lg"` and `MenuAction` rather than hand-rolled markup:
        the row inherits the nav's hover treatment and metrics, and the sign-out
        sits *inside* the row — the button reserves the space for it (`pr-8`
        when a menu-action is present) and MenuAction positions itself against
        the item. Collapsed to icons, the row becomes the avatar alone.
      -->
      <Sidebar.MenuItem>
        <Sidebar.MenuButton size="lg" tooltipContent={t('shell.yourAccount')}>
          {#snippet child({ props })}
            <a href={routes.profile} {...props}>
              <span
                class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground text-xs font-semibold text-background"
              >
                {initials}
              </span>
              <span class="grid flex-1 leading-tight">
                <span class="truncate text-sm font-medium">{identity}</span>
                <span class="truncate text-xs text-muted-foreground">{access}</span>
              </span>
            </a>
          {/snippet}
        </Sidebar.MenuButton>

        <AlertDialog.Root>
          <AlertDialog.Trigger>
            {#snippet child({ props })}
              <Sidebar.MenuAction
                {...props}
                title={t('auth.signOut')}
                aria-label={t('auth.signOut')}
              >
                <LogOutIcon />
              </Sidebar.MenuAction>
            {/snippet}
          </AlertDialog.Trigger>
          <AlertDialog.Content>
            <AlertDialog.Header>
              <AlertDialog.Title>{t('auth.signOutTitle')}</AlertDialog.Title>
              <AlertDialog.Description>
                {t('auth.signOutWarning')}
              </AlertDialog.Description>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <AlertDialog.Cancel>{t('common.cancel')}</AlertDialog.Cancel>
              <AlertDialog.Action onclick={signOut}>{t('auth.signOut')}</AlertDialog.Action>
            </AlertDialog.Footer>
          </AlertDialog.Content>
        </AlertDialog.Root>
      </Sidebar.MenuItem>
    </Sidebar.Menu>
  </Sidebar.Footer>

  <Sidebar.Rail />
</Sidebar.Root>
