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
build-time PUBLIC_*   same file, loaded by `node --env-file` in the deploy:build:<env> script
runtime app .env      on the server, in shipdeck's shared area (never in the repo)
```

`deploy/.env.<env>` is gitignored (`deploy/.env.example` is the template). The
admin and the website bake `PUBLIC_API_URL`, `PUBLIC_SITE_URL` and
`PUBLIC_MEDIA_BASE_URL` into the build, so each deploy builds with its own values:
`node --env-file` puts them in the process environment, which beats the repo-root
`.env` in Vite, Astro and SvelteKit, and turbo lists them as build env, so the cache
is per value set. A missing env file stops the build; an empty value is not checked.
Deploy one environment per run, since both write `apps/*/dist`.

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
just deploy dev                                   # = shipdeck deploy dev -E deploy/.env.dev
shipdeck releases dev -E deploy/.env.dev          # list
shipdeck rollback dev <release> -E deploy/.env.dev
```

A deploy whose content is identical exits with code 6 (`--allow-unchanged` to force).
A failed health check rolls back on its own (`release.steps.rollback.mode`).

## Notes

- `pnpm deploy:assemble` builds `deploy/.build/` (gitignored): the API via
  `pnpm deploy --prod --legacy` (see the README on `--legacy`) and the website's
  `dist` plus `hono`, the only package its bundle still imports. Native modules
  (`sharp`, argon2) are built on this PC, so it must be linux x86_64 like the server.
- Database migrations are not run by the deploy: `drizzle-kit` is a dev dependency
  and is not in the API artifact. Run `pnpm db:migrate` from a checkout before
  deploying a release that adds one.
- shipdeck 0.10 rejects `{ path, to }` for an app file outside its `source`, which is
  why the website app is assembled under `deploy/.build/website` and named `website`
  (its folder `apps/website` is what `scripts/start-web.mjs` imports).
- Health uses `/health/ready` (runs `select 1`, so a bad `DATABASE_URL` fails the
  deploy) and `/robots.txt` (a server-rendered page that does not call the API).
