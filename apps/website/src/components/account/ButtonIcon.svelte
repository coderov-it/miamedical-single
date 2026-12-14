<!--
  The client area's button icons: every button there carries one (owner,
  2026-12-14). One icon per meaning, so "retry" is the same arrow everywhere.
  Decorative: the button's text is its name.
-->
<script lang="ts">
  type IconName =
    | 'arrow-right'
    | 'calendar-plus'
    | 'card'
    | 'catalog'
    | 'check'
    | 'chevron-down'
    | 'document'
    | 'pencil'
    | 'refresh'
    | 'sign-out'
    | 'trash'
    | 'x';

  const paths: Record<IconName, string> = {
    'arrow-right': 'M5 12h14m-6-6 6 6-6 6',
    'calendar-plus':
      'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7 9v6m-3-3h6',
    card: 'M3 8h18M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 10h3',
    catalog: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    check: 'm4.5 12.75 6 6 9-13.5',
    'chevron-down': 'm6 9 6 6 6-6',
    document:
      'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M8 13h8m-8 4h8',
    pencil: 'm16 4 4 4M4 20l4-.8L20 7a2.8 2.8 0 0 0-4-4L4.8 15.2 4 20Z',
    refresh: 'M20 7v5h-5M4 17v-5h5M5.6 9a7 7 0 0 1 12-2L20 12M4 12l2.4 5a7 7 0 0 0 12-2',
    'sign-out':
      'M15 5V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-1M10 12h11m-4-4 4 4-4 4',
    trash: 'M4 7h16M10 11v6m4-6v6M5 7l1 13h12l1-13M9 7V4h6v3',
    x: 'M6 6l12 12M18 6 6 18',
  };

  const { name, class: className = '' }: { name: IconName; class?: string } = $props();
</script>

<svg
  class="size-4 flex-none {className}"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d={paths[name]} />
</svg>
