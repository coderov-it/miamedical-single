/** One stored object no row references, as `GET /api/media/orphans` returns it. */
export interface MediaOrphan {
  key: string;
  /** ISO timestamp of when the object was stored. */
  lastModified: string;
  size?: number;
}

/** The orphan report: one dry-run listing of the final-object prefixes. */
export interface MediaOrphanReport {
  /** What the hourly sweep does on this server: count only, or delete. */
  mode: 'report' | 'delete';
  /** Objects listed under the final prefixes, young and old. */
  scanned: number;
  /** Why the sweep would keep everything although orphans exist; `null` when it runs. */
  skipped: 'no_references' | 'breaker' | null;
  orphans: MediaOrphan[];
  /** ISO timestamp of when this listing ran. */
  checkedAt: string;
}

const IMAGE_EXTENSIONS = [
  '.avif',
  '.bmp',
  '.gif',
  '.ico',
  '.jpeg',
  '.jpg',
  '.png',
  '.svg',
  '.webp',
] as const;

/** Whether a key names an image, so the page can show a thumbnail for it. */
export function isImageKey(key: string): boolean {
  const lower = key.toLowerCase();
  return IMAGE_EXTENSIONS.some((extension) => lower.endsWith(extension));
}

/** What `POST /api/media/orphans/delete` answers. */
export interface MediaOrphanDeleteResult {
  deleted: string[];
  /** Requested but no longer orphans: referenced again, too young, or out of scope. */
  kept: string[];
  /** The storage delete threw. */
  failed: string[];
}

/** The server accepts at most this many keys per request. */
export const MAX_DELETE_KEYS = 1000;

export type SelectionState = 'none' | 'some' | 'all';

/** A new set with `key` flipped; the old set is never mutated, so runes see the change. */
export function toggleKey(selected: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(selected);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

export function selectAllKeys(orphans: readonly MediaOrphan[]): Set<string> {
  return new Set(orphans.map((orphan) => orphan.key));
}

/** Drops keys that are no longer listed, e.g. after a refresh. Returns the same set when nothing changed. */
export function pruneSelection(
  selected: ReadonlySet<string>,
  orphans: readonly MediaOrphan[],
): ReadonlySet<string> {
  const listed = new Set(orphans.map((orphan) => orphan.key));
  const kept = [...selected].filter((key) => listed.has(key));
  return kept.length === selected.size ? selected : new Set(kept);
}

export function selectionState(
  selected: ReadonlySet<string>,
  orphans: readonly MediaOrphan[],
): SelectionState {
  const count = orphans.filter((orphan) => selected.has(orphan.key)).length;
  if (count === 0) return 'none';
  return count === orphans.length ? 'all' : 'some';
}

/** Total bytes of the selected, listed orphans; a missing size counts as 0. */
export function selectedBytes(
  selected: ReadonlySet<string>,
  orphans: readonly MediaOrphan[],
): number {
  let total = 0;
  for (const orphan of orphans) if (selected.has(orphan.key)) total += orphan.size ?? 0;
  return total;
}

/** Request bodies for the selection, split to the server's per-request cap. `force` only when set. */
export function buildDeleteRequests(
  selected: ReadonlySet<string>,
  force: boolean,
): { keys: string[]; force?: true }[] {
  const keys = [...selected];
  const requests: { keys: string[]; force?: true }[] = [];
  for (let start = 0; start < keys.length; start += MAX_DELETE_KEYS) {
    const chunk = keys.slice(start, start + MAX_DELETE_KEYS);
    requests.push(force ? { keys: chunk, force: true } : { keys: chunk });
  }
  return requests;
}

export function mergeDeleteResults(
  results: readonly MediaOrphanDeleteResult[],
): MediaOrphanDeleteResult {
  return {
    deleted: results.flatMap((result) => result.deleted),
    kept: results.flatMap((result) => result.kept),
    failed: results.flatMap((result) => result.failed),
  };
}
