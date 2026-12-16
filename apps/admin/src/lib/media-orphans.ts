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
