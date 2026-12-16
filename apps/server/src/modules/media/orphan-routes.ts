import { P } from '@mia/permissions';
import { Hono } from 'hono';
import * as v from 'valibot';

import type { Database } from '@mia/db';
import type { FileUploader } from '@mia/media';

import { FEATURES } from '../../config/features.ts';
import { r2FileUploader } from '../../infra/media.ts';
import { reclaimFinalObjects, type ReclaimResult } from './orphans.ts';
import { loadMediaReferences } from './references.ts';
import { requirePermission } from '../../shared/auth/guards.ts';
import type { AppEnv } from '../../shared/http/context.ts';
import { httpError } from '../../shared/http/errors.ts';
import { validate } from '../../shared/http/validate.ts';

/**
 * The orphan report and the operator-driven delete, as their own router so a
 * test can drive them with a fake bucket and fake references. The delete never
 * trusts the client's list: it re-runs the dry-run check and removes only keys
 * that are still orphans. Walkthrough: docs/code/media-lifecycle.md.
 */

export interface MediaOrphanDeps {
  uploader: FileUploader;
  loadReferences: (db: Database) => Promise<string[]>;
  /** What the hourly sweep does on this server — reported, never acted on here. */
  mode: 'report' | 'delete';
  now?: () => number;
}

const defaultOrphanDeps: MediaOrphanDeps = {
  uploader: r2FileUploader,
  loadReferences: (db) => loadMediaReferences(db),
  mode: FEATURES.mediaReclaim ? 'delete' : 'report',
};

const MAX_DELETE_KEYS = 1000;

const DeleteOrphansSchema = v.object({
  keys: v.pipe(
    v.array(v.pipe(v.string(), v.minLength(1))),
    v.minLength(1),
    v.maxLength(MAX_DELETE_KEYS),
  ),
  force: v.optional(v.boolean()),
});

/** The dry-run check; storage trouble becomes a clean 503. */
async function checkOrphans(
  deps: MediaOrphanDeps,
  db: Database,
  now: number,
): Promise<ReclaimResult> {
  try {
    return await reclaimFinalObjects(deps.uploader, () => deps.loadReferences(db), {
      dryRun: true,
      now,
    });
  } catch (error) {
    // Unconfigured R2 in local dev throws in list(); name that, hide the rest.
    if (error instanceof Error && error.message.startsWith('Object storage is not configured')) {
      throw httpError(503, error.message, 'storage_unavailable');
    }
    throw httpError(503, 'Object storage is unavailable right now.', 'storage_unavailable');
  }
}

export function createMediaOrphanRoutes(deps: MediaOrphanDeps = defaultOrphanDeps) {
  return (
    new Hono<AppEnv>()
      /** --------------------------------------------------------------------------
    GET /api/media/orphans (media:read)
    Stored objects no row references, listed dry-run — this page never deletes.
    -------------------------------------------------------------------------- **/
      .get('/orphans', requirePermission(P.MEDIA_READ), async (c) => {
        const now = deps.now?.() ?? Date.now();
        const result = await checkOrphans(deps, c.get('db'), now);
        return c.json({
          data: {
            mode: deps.mode,
            scanned: result.scanned,
            skipped: result.skipped,
            orphans: result.orphanObjects.map((object) => ({
              key: object.key,
              lastModified: object.lastModified.toISOString(),
              size: object.size,
            })),
            checkedAt: new Date(now).toISOString(),
          },
        });
      })

      /** --------------------------------------------------------------------------
    POST /api/media/orphans/delete (media:delete)
    Deletes the requested keys that are still orphans after a fresh dry-run check.
    -------------------------------------------------------------------------- **/
      .post(
        '/orphans/delete',
        requirePermission(P.MEDIA_DELETE),
        validate('json', DeleteOrphansSchema),
        async (c) => {
          const { keys, force } = c.req.valid('json');
          const result = await checkOrphans(deps, c.get('db'), deps.now?.() ?? Date.now());
          if (result.skipped === 'no_references') {
            throw httpError(
              409,
              'The database returned no media references, so nothing can be told apart as unused.',
              'no_references',
            );
          }
          if (result.skipped === 'breaker' && force !== true) {
            throw httpError(
              409,
              'Too many objects look unused; this server may be reading the wrong database.',
              'breaker',
            );
          }

          const orphans = new Set(result.orphans);
          const requested = [...new Set(keys)];
          const kept = requested.filter((key) => !orphans.has(key));
          const deleted: string[] = [];
          const failed: string[] = [];
          for (const key of requested.filter((candidate) => orphans.has(candidate))) {
            try {
              await deps.uploader.delete(key);
              deleted.push(key);
            } catch {
              failed.push(key);
            }
          }
          return c.json({ data: { deleted, kept, failed } });
        },
      )
  );
}
