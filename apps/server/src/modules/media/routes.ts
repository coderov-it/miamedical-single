import { randomUUID } from 'node:crypto';

import { P } from '@mia/permissions';
import {
  isImageProfile,
  MAX_UPLOAD_SOURCE_BYTES,
  MEDIA_PROFILE_NAMES,
  MEDIA_PROFILES,
  MediaPathSchema,
  type MediaProfileName,
} from '@mia/validators';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import * as v from 'valibot';

import type { Database } from '@mia/db';
import { STAGING_PREFIX, UnreadableImageError, type FileUploader } from '@mia/media';

import { FEATURES } from '../../config/features.ts';
import { imageConverter, r2FileUploader } from '../../infra/media.ts';
import { reclaimFinalObjects } from './orphans.ts';
import { loadMediaReferences } from './references.ts';
import { requirePermission } from '../../shared/auth/guards.ts';
import type { AppEnv } from '../../shared/http/context.ts';
import { httpError } from '../../shared/http/errors.ts';
import { validate } from '../../shared/http/validate.ts';

/**
 * The upload endpoint and staging-object deletion — there is no media
 * library, no repo, no DB access at all. Files come through the server as
 * multipart bodies: images are decoded and re-encoded as WebP (sharp) to the
 * profile's geometry, video/PDF pass through after mime+size checks. Objects
 * become real when the entity referencing them is saved (`commitMedia` /
 * `commitIcon` move them out of `_staging/`); anything left behind is removed
 * by the periodic sweep in sweep.ts.
 */

const sanitizeFileName = (name: string): string =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9.-]+/g, '-')
    .replaceAll(/-{2,}/g, '-')
    .replaceAll(/^[.-]+|[.-]+$/g, '')
    .slice(0, 80) || 'file';

const invalidMedia = (message: string) => httpError(422, message, 'invalid_media');

const DeleteSchema = v.object({ path: MediaPathSchema });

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

/**
 * The orphan report as its own router so a test can drive it with a fake
 * bucket and fake references; the app mounts the default instance below,
 * ahead of the upload handlers whose text it leaves untouched.
 */
export function createMediaOrphanRoutes(deps: MediaOrphanDeps = defaultOrphanDeps) {
  return (
    new Hono<AppEnv>()
      /** --------------------------------------------------------------------------
    GET /api/media/orphans (media:read)
    Stored objects no row references, listed dry-run — this page never deletes.
    -------------------------------------------------------------------------- **/
      .get('/orphans', requirePermission(P.MEDIA_READ), async (c) => {
        const now = deps.now?.() ?? Date.now();
        let result: Awaited<ReturnType<typeof reclaimFinalObjects>>;
        try {
          result = await reclaimFinalObjects(
            deps.uploader,
            () => deps.loadReferences(c.get('db')),
            {
              dryRun: true,
              now,
            },
          );
        } catch (error) {
          // Unconfigured R2 in local dev throws in list(); name that, hide the rest.
          if (
            error instanceof Error &&
            error.message.startsWith('Object storage is not configured')
          ) {
            throw httpError(503, error.message, 'storage_unavailable');
          }
          throw httpError(503, 'Object storage is unavailable right now.', 'storage_unavailable');
        }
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
  );
}

export const mediaRoutes = new Hono<AppEnv>()
  .route('/', createMediaOrphanRoutes())
  /** --------------------------------------------------------------------------
  POST /api/media/upload (media:upload)
  Uploads one file to staging; images are re-encoded as WebP.
  -------------------------------------------------------------------------- **/
  .post(
    '/upload',
    requirePermission(P.MEDIA_UPLOAD),
    bodyLimit({
      maxSize: MAX_UPLOAD_SOURCE_BYTES + 1_048_576, // multipart framing overhead
      onError: () => {
        throw invalidMedia('File is too large.');
      },
    }),
    async (c) => {
      const body = await c.req.parseBody();
      const profileName = body['profile'];
      const file = body['file'];
      if (
        typeof profileName !== 'string' ||
        !(MEDIA_PROFILE_NAMES as string[]).includes(profileName)
      ) {
        throw invalidMedia('Unknown media profile.');
      }
      if (!(file instanceof File)) throw invalidMedia('No file in the "file" field.');

      const profile = MEDIA_PROFILES[profileName as MediaProfileName];
      if (!(profile.source.mime as readonly string[]).includes(file.type)) {
        throw invalidMedia(`This slot accepts: ${profile.source.mime.join(', ')}.`);
      }
      if (file.size > profile.source.maxBytes) {
        throw invalidMedia(
          `File is too large (max ${Math.round(profile.source.maxBytes / 1_048_576)} MB).`,
        );
      }

      const uuid = randomUUID();
      const source = new Uint8Array(await file.arrayBuffer());

      // SVG is stored byte-for-byte — a vector is already small and scales
      // losslessly, so converting or rasterizing it would only lose quality.
      // It must fit the profile's *final* budget, since nothing shrinks it.
      if (file.type === 'image/svg+xml') {
        if (source.byteLength > profile.maxBytes) {
          throw invalidMedia(`SVG is too large (max ${Math.round(profile.maxBytes / 1024)} KB).`);
        }
        const key = `${STAGING_PREFIX}${uuid}/${sanitizeFileName(file.name)}`;
        await r2FileUploader.upload(key, source, file.type);
        return c.json({
          data: { path: key, mimeType: file.type, sizeBytes: source.byteLength },
        });
      }

      if (isImageProfile(profileName as MediaProfileName)) {
        const target = profile as { square?: boolean; edge?: number; maxEdge?: number };
        let converted;
        try {
          converted = await imageConverter.toWebp(source, {
            square: target.square,
            edge: target.edge,
            maxEdge: target.maxEdge,
          });
        } catch (error) {
          if (error instanceof UnreadableImageError) throw invalidMedia(error.message);
          throw error;
        }
        if (converted.bytes.byteLength > profile.maxBytes) {
          throw invalidMedia('Image is too large even after conversion.');
        }
        const baseName = sanitizeFileName(file.name).replace(/\.[^.]+$/, '') || 'image';
        const key = `${STAGING_PREFIX}${uuid}/${baseName}.webp`;
        await r2FileUploader.upload(key, converted.bytes, converted.mimeType);
        return c.json({
          data: {
            path: key,
            mimeType: converted.mimeType,
            width: converted.width,
            height: converted.height,
            sizeBytes: converted.bytes.byteLength,
          },
        });
      }

      // Video and PDF pass through untouched — bounded, never converted.
      const key = `${STAGING_PREFIX}${uuid}/${sanitizeFileName(file.name)}`;
      await r2FileUploader.upload(key, source, file.type);
      return c.json({
        data: { path: key, mimeType: file.type, sizeBytes: source.byteLength },
      });
    },
  )

  /** --------------------------------------------------------------------------
  DELETE /api/media/object (media:delete)
  Deletes a staging object, for an upload the operator cancelled.
  -------------------------------------------------------------------------- **/
  .delete(
    '/object',
    requirePermission(P.MEDIA_DELETE),
    validate('json', DeleteSchema),
    async (c) => {
      const { path } = c.req.valid('json');
      // Committed objects are deleted by the save-diff of the entity that owns
      // them; a direct delete is only for cancelling an upload still in staging.
      if (!path.startsWith(STAGING_PREFIX)) {
        throw httpError(422, 'Only staging objects can be deleted directly.', 'invalid_media');
      }
      await r2FileUploader.delete(path);
      return c.json({ data: { deleted: true } });
    },
  );
