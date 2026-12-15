# Deploying with shipdeck

Two deploys, `production` and `dev`, each one release holding three apps:

```
apps/api      Hono bundle + prod node_modules   PM2 mia-<env>-api   health /health/ready
apps/website  Astro dist + hono                 PM2 mia-<env>-web   health /robots.txt
apps/admin    static SPA (dist)                 no process
```

| deploy     | server dir            | API  | website | PM2 names                      |
| ---------- | --------------------- | ---- | ------- | ------------------------------ |
| production | `/opt/miamedical`     | 8787 | 4287    | `mia-prod-api`, `mia-prod-web` |
| dev        | `/opt/miamedical-dev` | 8788 | 4289    | `mia-dev-api`, `mia-dev-web`   |

Ports equal the nginx upstreams of each environment. nginx is not managed by
shipdeck: it keeps serving static files and proxying; only its roots change.

## Where things come from

```
server address   DEPLOY_HOST in deploy/.env.<env>, passed with -E (or export it)
build-time PUBLIC_*   same file, loaded by `node deploy/build.mjs <env>` (shipdeck's build step)
runtime app .env      on the server, in shipdeck's shared area (never in the repo)
```

`deploy/.env.<env>` is gitignored (`deploy/.env.example` is the template).

The build runs on your PC, but the admin and the website bake every `PUBLIC_*` value
into their code, so it must bake the target's values, never your local ones:

```
your .env              PUBLIC_API_URL=http://localhost:8787   PUBLIC_ADMIN_URL=http://localhost:5173
deploy/.env.production PUBLIC_API_URL=https://api...          PUBLIC_ADMIN_URL=https://admin...

node deploy/build.mjs production
1. deploy/.env.production overrides the shell     → process env holds the production values
2. Vite/Astro: process env beats the root .env    → https://api... baked in
3. a PUBLIC_* in the root .env (or .env.local, .env.production[.local]) or exported in the
   shell, but missing from deploy/.env.production → build stops, naming the key
```

A missing env file or an empty `PUBLIC_*` value stops the build too. turbo keys its
cache on `PUBLIC_*`, so a different value set rebuilds. Server secrets are never baked
in: the API and the website read them from the server's `.env` at runtime. Deploy one
environment per run, since both write `apps/*/dist`.

## First time

```
1. cp deploy/.env.example deploy/.env.production      # fill DEPLOY_HOST + PUBLIC_*
2. on the server (shared area is created by the first deploy, so make it now):
     mkdir -p /opt/miamedical/shared/apps/api/env /opt/miamedical/shared/apps/website/env
     cp /root/miamedical-single/.env /opt/miamedical/shared/apps/api/env/.env
     ln -s ../../api/env/.env /opt/miamedical/shared/apps/website/env/.env
   dev: the same with /opt/miamedical-dev and /root/miamedical-single-dev/.env
3. shipdeck tree production -E deploy/.env.production     # look before sending
4. shipdeck deploy production -E deploy/.env.production
```

The website and the API read the same `.env` (`API_PORT`, `WEB_PORT`, `WEB_HOST`,
`DATABASE_URL`, ...); the link keeps one copy. If shipdeck turns out to create the
`env` shared folders itself, step 2 only needs the `cp` and `ln`.

## Cutover from the old checkout

The old PM2 apps hold the same ports, and a new app that cannot bind would let the
health check pass against the old process. So stop the old ones first:

```
1. pm2 stop miamedical_prod-api miamedical_prod-web          (old apps off: downtime starts)
2. shipdeck deploy production -E deploy/.env.production
3. nginx: website root -> /opt/miamedical/current/apps/website/dist/client
          admin root   -> /opt/miamedical/current/apps/admin/dist
   nginx -t && systemctl reload nginx                         (downtime ends)
4. later: pm2 delete the old apps, `pm2 save`
```

Back out before step 4: `pm2 start` the old apps, point the roots back.

## Day to day

```
pnpm deploy:dev                                   # = shipdeck deploy dev -E deploy/.env.dev
pnpm deploy:prod                                  # = shipdeck deploy production -E deploy/.env.production
shipdeck releases dev -E deploy/.env.dev          # list
shipdeck rollback dev <release> -E deploy/.env.dev
```

A deploy whose content is identical exits with code 6 (`--allow-unchanged` to force).
A failed health check rolls back on its own (`release.steps.rollback.mode`).

## The build

`node deploy/build.mjs <production|dev>` (no shell commands, no dependencies, so it
runs the same on Linux and macOS) is shipdeck's `build.local` step:

```
1. load deploy/.env.<env>, fail on a missing file or empty PUBLIC_*
2. turbo run build                      admin, website, API bundle
3. deploy/.build/server                 pnpm deploy --prod --legacy output + drizzle/
4. deploy/.build/website                dist/ + node_modules/hono
```

Native modules (`sharp`, argon2) come from this machine's `node_modules`, so the
build must run on linux x86_64 like the server (a macOS build would ship darwin binaries).

## Migrations

The API app's `steps.setup.server` runs `node dist/migrate.js` on the server, in
`releases/<id>/apps/api` with `env/.env` loaded (so `DATABASE_URL` is there), before
the switch to the new release:

```
deploy 42                                 result
1. build + assemble, upload               artifact holds dist/migrate.js + drizzle/ (SQL + meta)
2. setup: node dist/migrate.js            [migrate] applied 1: 0012_add_x
   (old release still serves)             drizzle.__drizzle_migrations gets the row
3. switch current -> 42, restart, health  new code runs on the migrated schema

deploy 43 (nothing new)                   [migrate] 0 pending migrations, database is up to date.
deploy 44 (0013 has a SQL error)          exit 1 -> step fails, nothing switches, old release stays live
```

- Source: `apps/server/src/migrate.ts` (CLI, reads only `DATABASE_URL`) calling
  `runMigrations` in `packages/db/src/migrate.ts`. It finds the SQL at `../drizzle`
  relative to `dist/migrate.js`, which `deploy:assemble` copies from `packages/db/drizzle`.
- Same bookkeeping table as `pnpm db:migrate` (`drizzle.__drizzle_migrations`), so a
  database migrated by hand has nothing pending here. All pending migrations of a run
  apply in one transaction: a failure leaves none of them applied.
- The old release keeps serving during setup, so a migration must be backward-compatible
  with it: expand first (add columns/tables, nullable or defaulted), ship the code that
  uses them, and drop or tighten in a later deploy. A rollback does not undo migrations.
- Migrations stay repeat-safe (project rule), so a re-run after a failed deploy is fine.

## Notes

- `deploy/build.mjs` writes `deploy/.build/` (gitignored); see "The build" above: the API
  via `pnpm deploy --prod --legacy` (see the README on `--legacy`) and the website's
  `dist` plus `hono`, the only package its bundle still imports.
- Database migrations run in the API's `setup` step; see the next section.
- shipdeck 0.10 rejects `{ path, to }` for an app file outside its `source`, which is
  why the website app is assembled under `deploy/.build/website` and named `website`
  (its folder `apps/website` is what `scripts/start-web.mjs` imports).
- Health uses `/health/ready` (runs `select 1`, so a bad `DATABASE_URL` fails the
  deploy) and `/robots.txt` (a server-rendered page that does not call the API).
