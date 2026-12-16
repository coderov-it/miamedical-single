import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { P } from '@mia/permissions';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';

import type { FileUploader, StoredObject } from '@mia/media';

import type { AppEnv, SessionUser } from '../../shared/http/context.ts';
import { FINAL_GRACE_MS } from './orphans.ts';

// Same env-before-import pattern as routes.test.ts.
process.env.DATABASE_URL ??= 'postgres://unused@127.0.0.1:1/unused';
process.env.AUTH_SECRET ??= 'unused-in-this-test-unused-in-this-test';

const { createMediaOrphanRoutes } = await import('./orphan-routes.ts');
const { mediaRoutes } = await import('./routes.ts');

const NOW = Date.parse('2026-10-02T12:00:00Z');
const OLD = new Date(NOW - FINAL_GRACE_MS - 60_000);

class FakeBucket implements FileUploader {
  readonly deleted: string[] = [];
  readonly objects: StoredObject[];
  readonly failOn: string[];
  constructor(objects: StoredObject[], failOn: string[] = []) {
    this.objects = objects;
    this.failOn = failOn;
  }
  async list(prefix: string): Promise<StoredObject[]> {
    return this.objects.filter((object) => object.key.startsWith(prefix));
  }
  async delete(key: string): Promise<void> {
    if (this.failOn.includes(key)) throw new Error('boom');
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

const object = (key: string, size = 1): StoredObject => ({ key, size, lastModified: OLD });

let acting: number[] = [P.MEDIA_DELETE];

function mount(routes: Hono<AppEnv>) {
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

const routesFor = (bucket: FakeBucket, references: string[]) =>
  mount(
    createMediaOrphanRoutes({
      uploader: bucket,
      loadReferences: async () => references,
      mode: 'report',
      now: () => NOW,
    }) as unknown as Hono<AppEnv>,
  );

const post = (app: Hono<AppEnv>, body: unknown) =>
  app.request('/api/media/orphans/delete', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const LIVE = 'products/p1/aaaaaaaa-live.webp';
const refs = [LIVE];

/** 25 objects, 24 unreferenced: more than half of a non-trivial bucket trips the breaker. */
const breakerBucket = () => {
  const objects = [object(LIVE)];
  for (let i = 0; i < 24; i += 1) objects.push(object(`products/p1/o${i}.webp`));
  return new FakeBucket(objects);
};

describe('POST /api/media/orphans/delete', () => {
  it('deletes requested orphans and keeps the ones that are referenced again', async () => {
    const bucket = new FakeBucket([object(LIVE), object('products/p1/gone.webp')]);
    const res = await post(routesFor(bucket, refs), {
      keys: ['products/p1/gone.webp', LIVE, 'products/p1/never-existed.webp'],
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      data: {
        deleted: ['products/p1/gone.webp'],
        kept: [LIVE, 'products/p1/never-existed.webp'],
        failed: [],
      },
    });
    assert.deepEqual(bucket.deleted, ['products/p1/gone.webp']);
  });

  it('refuses with 409 no_references and deletes nothing', async () => {
    const bucket = new FakeBucket([object('products/p1/a.webp')]);
    const res = await post(routesFor(bucket, []), { keys: ['products/p1/a.webp'], force: true });
    assert.equal(res.status, 409);
    const body = (await res.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'no_references');
    assert.deepEqual(bucket.deleted, []);
  });

  it('refuses a tripped breaker without force, deletes with force', async () => {
    const bucket = breakerBucket();
    const app = routesFor(bucket, refs);
    const refused = await post(app, { keys: ['products/p1/o0.webp'] });
    assert.equal(refused.status, 409);
    const body = (await refused.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'breaker');
    assert.deepEqual(bucket.deleted, []);

    const forced = await post(app, { keys: ['products/p1/o0.webp'], force: true });
    assert.equal(forced.status, 200);
    assert.deepEqual(bucket.deleted, ['products/p1/o0.webp']);
  });

  it('lists a throwing delete under failed and carries on', async () => {
    const bucket = new FakeBucket(
      [object(LIVE), object('products/p1/a.webp'), object('products/p1/b.webp')],
      ['products/p1/a.webp'],
    );
    const res = await post(routesFor(bucket, refs), {
      keys: ['products/p1/a.webp', 'products/p1/b.webp'],
    });
    assert.deepEqual(await res.json(), {
      data: { deleted: ['products/p1/b.webp'], kept: [], failed: ['products/p1/a.webp'] },
    });
  });

  it('needs media:delete', async () => {
    acting = [P.MEDIA_READ];
    const bucket = new FakeBucket([object('products/p1/a.webp')]);
    const res = await post(routesFor(bucket, refs), { keys: ['products/p1/a.webp'] });
    acting = [P.MEDIA_DELETE];
    assert.equal(res.status, 403);
    assert.deepEqual(bucket.deleted, []);
  });

  it('rejects an empty key list', async () => {
    const res = await post(routesFor(new FakeBucket([]), refs), { keys: [] });
    assert.equal(res.status, 422);
  });
});

describe('mediaRoutes mounting', () => {
  it('serves GET /api/media/orphans through the real router', async () => {
    acting = [];
    const res = await mount(mediaRoutes as unknown as Hono<AppEnv>).request('/api/media/orphans');
    // Unmounted would be 404; a mounted route fails on permission before any storage call.
    assert.equal(res.status, 403);
    acting = [P.MEDIA_DELETE];
  });
});
