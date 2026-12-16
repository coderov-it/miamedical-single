import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { P } from '@mia/permissions';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';

import type { FileUploader, StoredObject } from '@mia/media';

import type { AppEnv, SessionUser } from '../../shared/http/context.ts';
import { FINAL_GRACE_MS } from './orphans.ts';

/*
  orphan-routes.ts wires the real R2 uploader and reads env at import, so the env the
  test runner does not provide is set first and the module imported after —
  the same pattern as shared/auth/permissions.test.ts.
*/
process.env.DATABASE_URL ??= 'postgres://unused@127.0.0.1:1/unused';
process.env.AUTH_SECRET ??= 'unused-in-this-test-unused-in-this-test';

const { createMediaOrphanRoutes } = await import('./orphan-routes.ts');

const NOW = Date.parse('2026-10-02T12:00:00Z');
const OLD = new Date(NOW - FINAL_GRACE_MS - 60_000);

class FakeBucket implements FileUploader {
  readonly deleted: string[] = [];
  // Plain fields, not parameter properties: node --test strips types only.
  readonly objects: StoredObject[];
  readonly listError: Error | undefined;
  constructor(objects: StoredObject[], listError?: Error) {
    this.objects = objects;
    this.listError = listError;
  }

  async list(prefix: string): Promise<StoredObject[]> {
    if (this.listError) throw this.listError;
    return this.objects.filter((object) => object.key.startsWith(prefix));
  }
  async delete(key: string): Promise<void> {
    this.deleted.push(key);
  }
  async upload(): Promise<void> {}
  async head(): Promise<null> {
    return null;
  }
  async probeImage(): Promise<null> {
    return null;
  }
  async move(): Promise<void> {}
}

const object = (key: string, size: number): StoredObject => ({ key, size, lastModified: OLD });

let acting: number[] = [P.MEDIA_READ];

function mount(routes: ReturnType<typeof createMediaOrphanRoutes>) {
  const app = new Hono<AppEnv>()
    .use(async (c, next) => {
      c.set('db', {} as never);
      c.set('user', {
        id: '00000000-0000-4000-8000-000000000001',
        email: 'op@example.com',
        fullName: null,
        isSuperuser: false,
        permissions: acting,
      } as SessionUser);
      await next();
    })
    .route('/api/media', routes);
  app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    return c.body(null, 500);
  });
  return app;
}

const report = (bucket: FakeBucket, references: string[]) =>
  createMediaOrphanRoutes({
    uploader: bucket,
    loadReferences: async () => references,
    mode: 'report',
    now: () => NOW,
  });

describe('GET /api/media/orphans', () => {
  it('reports orphans with age and size, and deletes nothing', async () => {
    acting = [P.MEDIA_READ];
    const bucket = new FakeBucket([
      object('products/p1/aaaaaaaa-live.webp', 10),
      object('products/p1/bbbbbbbb-replaced.webp', 42),
    ]);
    const res = await mount(report(bucket, ['products/p1/aaaaaaaa-live.webp'])).request(
      '/api/media/orphans',
    );
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      data: {
        mode: 'report',
        scanned: 2,
        skipped: null,
        orphans: [
          {
            key: 'products/p1/bbbbbbbb-replaced.webp',
            lastModified: OLD.toISOString(),
            size: 42,
          },
        ],
        checkedAt: new Date(NOW).toISOString(),
      },
    });
    assert.deepEqual(bucket.deleted, []);
  });

  it('needs media:read', async () => {
    acting = [];
    const bucket = new FakeBucket([object('products/p1/a.webp', 1)]);
    const res = await mount(report(bucket, [])).request('/api/media/orphans');
    assert.equal(res.status, 403);
  });

  it('passes a no_references skip through and still deletes nothing', async () => {
    acting = [P.MEDIA_READ];
    const bucket = new FakeBucket([object('products/p1/a.webp', 1)]);
    const res = await mount(report(bucket, [])).request('/api/media/orphans');
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: { skipped: string; orphans: unknown[] } };
    assert.equal(body.data.skipped, 'no_references');
    assert.equal(body.data.orphans.length, 1);
    assert.deepEqual(bucket.deleted, []);
  });

  it('turns unconfigured storage into a clean 503, not a stack', async () => {
    acting = [P.MEDIA_READ];
    const message =
      'Object storage is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET.';
    const bucket = new FakeBucket([], new Error(message));
    const res = await mount(report(bucket, [])).request('/api/media/orphans');
    assert.equal(res.status, 503);
    const body = (await res.json()) as { error: { code: string; message: string } };
    assert.equal(body.error.code, 'storage_unavailable');
    assert.equal(body.error.message, message);
  });
});
