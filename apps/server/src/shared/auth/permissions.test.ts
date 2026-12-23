/**
 * Every admin endpoint, checked against the permission its banner names:
 *
 *   GET /api/admin/analytics/sales (analytics:read)
 *   every code except analytics:read  → 403      no other permission opens it
 *   analytics:read alone (GET only)   → not 403  and nothing else is needed
 *
 * A banner saying `(superuser)` names no code: every code together → 403, only
 * `isSuperuser` opens it.
 *
 * The routers are read out of app.ts, so a new one is covered without touching this file.
 * There is no database: a request the guard lets through just fails past it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { PERMISSION_BUNDLES, PERMISSION_LIST, P } from '@mia/permissions';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';

import type { AppEnv, SessionUser } from '../http/context.ts';

process.env.DATABASE_URL ??= 'postgres://unused@127.0.0.1:1/unused';
process.env.AUTH_SECRET ??= 'unused-in-this-test-unused-in-this-test';

const SRC = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, SRC), 'utf8');
const ALL = PERMISSION_LIST.map((definition) => definition.code);
const CODE_BY_KEY = new Map(PERMISSION_LIST.map((p) => [p.key, p.code]));
const ID = '00000000-0000-4000-8000-000000000001';

/** Signed-in only: your own feed. Translation helps three editors and saves nothing itself. */
const NO_SINGLE_CODE = ['/api/admin/notifications', '/api/admin/translate'];

const appSource = read('app.ts');
const mounts = [...appSource.matchAll(/\.route\('(\/api\/admin\/[^']+)', (\w+)\)/g)].map(
  (match) => {
    const [, prefix = '', name = ''] = match;
    const file = appSource.match(new RegExp(`\\b${name}\\b[^;]*? from '\\./([^']+)'`))?.[1] ?? '';
    return { prefix, name, file };
  },
);

let acting: number[] = [];
let superuser = false;
const app = new Hono<AppEnv>().use(async (c, next) => {
  c.set('user', { id: ID, isSuperuser: superuser, permissions: acting } as unknown as SessionUser);
  await next();
});
for (const { prefix, name, file } of mounts) {
  if (NO_SINGLE_CODE.includes(prefix)) continue;
  const module = (await import(new URL(file, SRC).href)) as Record<string, Hono<AppEnv>>;
  app.route(prefix, module[name]!);
}
app.onError((error, c) => {
  const status = error instanceof HTTPException ? error.status : 500;
  return c.body(null, status as 500);
});

async function refused(codes: number[], method: string, path: string): Promise<boolean> {
  acting = codes;
  const url = path.replace(/:\w+/g, ID);
  const json = { 'content-type': 'application/json' };
  const response = await app.request(url, {
    method,
    ...(method === 'GET' ? {} : { headers: json, body: '{}' }),
  });
  return response.status === 403;
}

/** `METHOD /path` → the codes its banner names. */
const banners = new Map<string, number[]>();
/** `METHOD /path` whose banner says `(superuser)`. */
const superuserOnly = new Set<string>();
const files = new Set([...mounts.map((mount) => mount.file), 'modules/orders/manual/routes.ts']);
for (const file of files) {
  for (const match of read(file).matchAll(/^\s*(GET|POST|PUT|PATCH|DELETE) (\S+) \(([^)]+)\)/gm)) {
    const [, method = '', path = '', keys = ''] = match;
    const codes = keys.split(' + ').flatMap((key) => CODE_BY_KEY.get(key as never) ?? []);
    banners.set(`${method} ${path.replace(/\/$/, '')}`, codes);
    if (keys === 'superuser') superuserOnly.add(`${method} ${path.replace(/\/$/, '')}`);
  }
}

const endpoints = new Map(
  app.routes
    .filter((route) => route.method !== 'ALL')
    .map((route) => [`${route.method} ${route.path.replace(/\/$/, '')}`, route]),
);

test('app.ts mounts are all found', () => {
  assert.ok(mounts.length > 20);
  assert.ok(endpoints.size > 80);
});

for (const [key, { method, path }] of endpoints) {
  test(key, async () => {
    if (superuserOnly.has(key)) {
      assert.equal(await refused(ALL, method, path), true, 'opens with every code');
      superuser = true;
      const opened = !(await refused([], method, path));
      superuser = false;
      assert.equal(opened, true, 'refuses a superuser');
      return;
    }
    const codes = banners.get(key) ?? [];
    assert.ok(codes.length > 0, 'the banner names no known permission');
    for (const code of codes) {
      const others = ALL.filter((other) => other !== code);
      assert.equal(await refused(others, method, path), true, `opens without ${code}`);
    }
    if (method === 'GET') assert.equal(await refused(codes, method, path), false, 'needs more');
  });
}

const MOVES = [
  { to: 'out_for_delivery', extra: null },
  { to: 'paid', extra: P.PAYMENT_UPDATE },
  { to: 'refunded', extra: P.ORDER_REFUND },
  { to: 'fulfilled', extra: P.ORDER_FULFIL },
];
for (const { to, extra } of MOVES) {
  test(`moving an order to ${to}`, async () => {
    const move = async (codes: number[]) => {
      acting = codes;
      const response = await app.request(`/api/admin/orders/${ID}/status`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ to }),
      });
      return response.status;
    };
    const missing = ALL.filter((code) => code !== extra);
    const enough = extra === null ? [P.ORDER_UPDATE] : [P.ORDER_UPDATE, extra];
    assert.equal((await move(missing)) === 403, extra !== null);
    assert.notEqual(await move(enough), 403);
    assert.notEqual(await move(enough), 422);
  });
}

test('analytics is granted by hand: no set carries it', () => {
  for (const bundle of PERMISSION_BUNDLES)
    assert.equal(bundle.codes.includes(P.ANALYTICS_READ), false, bundle.key);
});
