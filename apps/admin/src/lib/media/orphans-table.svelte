<!-- One row per unused object; the checkbox column exists only for operators who may delete. -->
<script lang="ts">
  import FileIcon from '@lucide/svelte/icons/file';

  import * as Card from '#lib/components/ui/card/index.js';
  import { Checkbox } from '#lib/components/ui/checkbox/index.js';
  import * as Table from '#lib/components/ui/table/index.js';
  import { mediaUrl } from '#lib/api.ts';
  import { formatBytes, formatDateTime, relativeTime } from '#lib/format.ts';
  import { isImageKey, type MediaOrphan, type SelectionState } from '#lib/media-orphans.ts';
  import { t } from '#lib/ui-text/index.ts';

  interface Props {
    orphans: MediaOrphan[];
    /** `null` when the user may not delete: no checkboxes at all. */
    selected: ReadonlySet<string> | null;
    selection: SelectionState;
    onToggle: (key: string) => void;
    onToggleAll: () => void;
  }

  let { orphans, selected, selection, onToggle, onToggleAll }: Props = $props();
</script>

<Card.Root class="gap-0 overflow-hidden py-0">
  <Table.Root>
    <Table.Header>
      <Table.Row>
        {#if selected}
          <Table.Head class="w-10">
            <Checkbox
              aria-label={t('media.selectAllRows')}
              checked={selection === 'all'}
              indeterminate={selection === 'some'}
              onCheckedChange={onToggleAll}
            />
          </Table.Head>
        {/if}
        <Table.Head>{t('media.colFile')}</Table.Head>
        <Table.Head>{t('media.colModified')}</Table.Head>
        <Table.Head>{t('media.colSize')}</Table.Head>
      </Table.Row>
    </Table.Header>
    <Table.Body>
      {#each orphans as orphan (orphan.key)}
        <Table.Row data-state={selected?.has(orphan.key) ? 'selected' : undefined}>
          {#if selected}
            <Table.Cell>
              <Checkbox
                aria-label={t('media.selectRow', { file: orphan.key })}
                checked={selected.has(orphan.key)}
                onCheckedChange={() => onToggle(orphan.key)}
              />
            </Table.Cell>
          {/if}
          <Table.Cell>
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted"
              >
                {#if isImageKey(orphan.key)}
                  <img
                    src={mediaUrl(orphan.key)}
                    alt=""
                    loading="lazy"
                    class="size-full object-cover"
                  />
                {:else}
                  <FileIcon class="size-5 text-muted-foreground" />
                {/if}
              </div>
              <span class="min-w-0 font-mono text-xs break-all">{orphan.key}</span>
            </div>
          </Table.Cell>
          <Table.Cell class="whitespace-nowrap">
            <span>{relativeTime(orphan.lastModified)}</span>
            <span class="block text-xs text-muted-foreground">
              {formatDateTime(orphan.lastModified)}
            </span>
          </Table.Cell>
          <Table.Cell class="whitespace-nowrap">{formatBytes(orphan.size)}</Table.Cell>
        </Table.Row>
      {/each}
    </Table.Body>
  </Table.Root>
</Card.Root>
