# Deploying with shipdeck

Two deploys, `production` and `dev`. Everything is built on your PC; the server only
installs dependencies and runs migrations. Every release looks like this:

```
/opt/miamedical/current/                  (dev: /opt/miamedical-dev/current/)
  .env             deploy/.env.<env>      the complete runtime env of this environment
  package.json     deploy/package.json    13 runtime dependencies, versions pinned exactly
  node_modules/                           made by `pnpm install --prod` on the server, not shipped
  apps/
    server/dist/   apps/server/dist       API bundle, migrate.js and drizzle/ (the SQL)
    website/       dist/ + start.mjs      Astro server (dist/server) and static files (dist/client)
    admin/dist/    apps/admin/dist        static SPA
```

| deploy     | server dir            | API  | website | PM2 names                      |
| ---------- | --------------------- | ---- | ------- | ------------------------------ |
| production | `/opt/miamedical`     | 8787 | 4287    | `mia-prod-api`, `mia-prod-web` |
| dev        | `/opt/miamedical-dev` | 8788 | 4289    | `mia-dev-api`, `mia-dev-web`   |

Ports come from `API_PORT` / `WEB_PORT` in the env file and must match the health URLs
in `deploy/<env>.yaml`. nginx is not managed by shipdeck: it serves
`current/apps/website/dist/client` and `current/apps/admin/dist` and proxies to those ports.

## Where each value comes from

```
server address        DEPLOY_HOST in deploy/.env.<env>            (passed with -E)
PUBLIC_* for builds   same file, loaded by the website and admin builds (node --env-file)
runtime env           same file, shipped as the release .env      (0600)
dependencies          deploy/package.json, installed on the server
```

`deploy/.env.<env>` is gitignored; `deploy/.env.example` lists every key (the repo-root
`.env.example` explains them). It holds secrets: never commit it, never paste it.
Native modules (`sharp`, argon2) are installed on the server so they match its OS, not the
OS of the PC that built, so a build on macOS is fine.

## What a deploy does

```
pnpm deploy:dev                                   deploy/dev.yaml
1. build (local)   per app, in its folder:
                     server   pnpm run build
                     website  node --env-file=../../deploy/.env.dev node_modules/astro/bin/astro.mjs build
                     admin    node --env-file=../../deploy/.env.dev node_modules/vite/bin/vite.js build
2. upload          node deploy/dep_check.mjs     deploy/package.json == what the bundles import?
                   apps/*/dist, .env, package.json, packages/db/drizzle -> apps/server/dist/drizzle
3. setup (server)  pnpm install --prod            fails -> nothing switches, old release serves
                   pnpm run migrate               [migrate] applied 1: 0031_x
                                                  or: 0 pending migrations, database is up to date.
4. switch + restart  PM2 runs `pnpm run start:server` / `start:website` from apps/<app>;
                     pnpm finds the release package.json, whose scripts load ../../.env
5. health          /health/ready (select 1, so a bad DATABASE_URL fails) and /robots.txt
                   a failed check rolls back on its own
```

`deploy/package.json` is what the server installs. `dep_check.mjs` stops the deploy before
anything is uploaded when it no longer matches the bundles; fix it by editing that file:

```
✖ deploy/package.json is out of step:
  nanoid: imported by the server bundle, missing (workspace 5.1.6)
  valibot: pinned 1.6.1, workspace 1.6.0
  left-pad: pinned, imported by no bundle
```

## Migrations

`pnpm run migrate` runs `apps/server/dist/migrate.js` (`packages/db/src/migrate.ts`): it
reads only `DATABASE_URL`, finds the SQL at `dist/drizzle`, and uses the same table as
`pnpm db:migrate` (`drizzle.__drizzle_migrations`), so a database migrated by hand has
nothing pending. The pending migrations of one run apply in a single transaction.

The old release keeps serving during setup, so every migration must work with it:
expand first (add columns or tables, nullable or defaulted), ship the code that uses them,
drop or tighten in a later deploy. A rollback does not undo migrations. Migrations stay
repeat-safe (project rule).

## First deploy and cutover from the old checkout

The old PM2 apps hold the same ports, and a new app that cannot bind would let the health
check pass against the old process. So stop the old ones first.

```
1. cp deploy/.env.example deploy/.env.production      # fill every key; the server needs nothing by hand
2. shipdeck tree production -E deploy/.env.production  # look before sending
3. pm2 stop miamedical_prod-api miamedical_prod-web    # old apps off: downtime starts
4. pnpm deploy:prod
5. nginx: website root -> /opt/miamedical/current/apps/website/dist/client
          admin root   -> /opt/miamedical/current/apps/admin/dist
   nginx -t && systemctl reload nginx                  # downtime ends
6. later: pm2 delete the old apps, `pm2 save`
```

Back out before step 6: `pm2 start` the old apps, point the roots back.

## Day to day

```
pnpm deploy:dev                                   # shipdeck deploy dev -E deploy/.env.dev
pnpm deploy:prod                                  # shipdeck deploy production -E deploy/.env.production
shipdeck releases dev -E deploy/.env.dev          # list
shipdeck rollback dev <release> -E deploy/.env.dev
```

A deploy whose content is identical exits with code 6 (`--allow-unchanged` to force).
Deploy one environment per run: both build into `apps/*/dist`, with that environment's
`PUBLIC_*` baked in. Only one env's build output exists at a time, so build and deploy
together (the deploy file's build step does).
