// Build everything shipdeck uploads. Docs: docs/code/deploy.md
//
//   node deploy/build.mjs <production|dev>
//
// Called by `release.steps.build.local` in deploy/<env>.yaml. Plain Node, no shell
// commands and no dependencies, so it runs the same on Linux and macOS.
//
// 1. loads deploy/.env.<env> and guards its PUBLIC_* values
// 2. turbo builds apps/server, apps/website and apps/admin in place
// 3. copies the SQL migrations next to the server bundle (apps/server/dist/drizzle)
// 4. checks deploy/package.json against what the bundles import (drift guard)
//
// shipdeck then uploads apps/*/dist plus deploy/package.json and deploy/.env.<env>;
// the server installs deploy/package.json's dependencies (native ones included).

import { spawn } from 'node:child_process';
import { cp, lstat, readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv, styleText } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_VARS = ['PUBLIC_API_URL', 'PUBLIC_SITE_URL', 'PUBLIC_MEDIA_BASE_URL'];
const ENVIRONMENTS = ['production', 'dev'];
/** Repo-root env files Vite and Astro read in a production build (astro.config.ts envDir). */
const LOCAL_ENV_FILES = ['.env', '.env.local', '.env.production', '.env.production.local'];

const say = (text) => console.log(text);
const dim = (text) => styleText('dim', text);
const seconds = (since) => `${((Date.now() - since) / 1000).toFixed(1)}s`;

function fail(message) {
  console.error(styleText(['red', 'bold'], `\n✖ ${message}`));
  process.exit(1);
}

/** Runs one named step and prints its header and duration. */
async function step(title, work) {
  say(styleText(['cyan', 'bold'], `\n▶ ${title}`));
  const started = Date.now();
  const result = await work();
  say(styleText('green', `✔ ${title}`) + dim(` (${seconds(started)})`));
  return result;
}

/** Spawns a command with inherited stdio; a non-zero exit stops the whole script. */
function run(command, args, cwd = root) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      stdio: 'inherit',
      // pnpm is a .cmd shim on Windows; everywhere else no shell is involved.
      shell: process.platform === 'win32' && command === 'pnpm',
    });
    child.on('error', (error) => fail(`Could not start ${command}: ${error.message}`));
    child.on('close', (code) => {
      if (code !== 0) {
        console.error(styleText('red', `\n✖ ${command} ${args.join(' ')} exited with ${code}`));
        process.exit(code ?? 1);
      }
      resolve();
    });
  });
}

async function sizeOf(path) {
  const info = await lstat(path);
  if (!info.isDirectory()) return info.size;
  const names = await readdir(path);
  const sizes = await Promise.all(names.map((name) => sizeOf(join(path, name))));
  return sizes.reduce((sum, size) => sum + size, info.size);
}

const human = (bytes) =>
  bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;

/** Every file under `dir` whose name ends with one of `extensions`. */
async function filesUnder(dir, extensions) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await filesUnder(path, extensions)));
    else if (extensions.some((extension) => entry.name.endsWith(extension))) found.push(path);
  }
  return found;
}

/**
 * The bare package names a built bundle imports, `hono/cookie` counting as `hono`.
 * Comments go first: bundled libraries carry JSDoc such as `import('svelte')`.
 * `require(...)` counts too: the server bundle loads pdfmake through `createRequire`.
 */
async function bareImports(dir, extensions) {
  const pattern =
    /^\s*(?:import|export)\b[^'"\n;]*?\bfrom\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']|\b(?:import|require(?:\.resolve)?)\(\s*["']([^"']+)["']\s*\)/gm;
  const names = new Set();
  for (const file of await filesUnder(dir, extensions)) {
    const code = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of code.matchAll(pattern)) {
      const specifier = match[1] ?? match[2] ?? match[3];
      if (/^(\.|\/|node:)/.test(specifier)) continue;
      const [scope, name] = specifier.split('/');
      names.add(specifier.startsWith('@') ? `${scope}/${name}` : scope);
    }
  }
  return names;
}

/** The version the workspace installed for `name`, as seen from `app`. */
async function workspaceVersion(app, name) {
  const path = join(root, 'apps', app, 'node_modules', name, 'package.json');
  return JSON.parse(await readFile(path, 'utf8')).version;
}

/**
 * Drift guard: deploy/package.json is what the server installs, so it must list exactly
 * the packages the built bundles import, at the versions this workspace built against.
 * Anything else means production runs code that was not tested here.
 */
async function checkDependencies() {
  const manifest = JSON.parse(await readFile(join(root, 'deploy/package.json'), 'utf8'));
  const pinned = manifest.dependencies;
  const bundles = [
    ['server', join(root, 'apps/server/dist'), ['.js']],
    ['website', join(root, 'apps/website/dist/server'), ['.mjs']],
  ];
  const problems = [];
  const used = new Set();
  for (const [app, dir, extensions] of bundles) {
    for (const name of await bareImports(dir, extensions)) {
      used.add(name);
      const version = await workspaceVersion(app, name);
      if (!(name in pinned)) {
        problems.push(
          `${name}: imported by the ${app} bundle, missing from deploy/package.json (workspace ${version})`,
        );
      } else if (pinned[name] !== version) {
        problems.push(
          `${name}: deploy/package.json pins ${pinned[name]}, the workspace resolves ${version}`,
        );
      }
    }
  }
  for (const name of Object.keys(pinned)) {
    if (!used.has(name)) problems.push(`${name}: in deploy/package.json, imported by no bundle`);
  }
  if (problems.length > 0) fail(`deploy/package.json is out of step:\n  ${problems.join('\n  ')}`);
  say(dim(`  ${used.size} packages: ${[...used].sort().join(', ')}`));
}

const isPublic = (key) => key.startsWith('PUBLIC_');

/** A parsed env file, or null when it does not exist. */
async function readEnvFile(path) {
  try {
    return parseEnv(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

const environment = process.argv[2];
if (!ENVIRONMENTS.includes(environment) || process.argv.length > 3) {
  fail(`Usage: node deploy/build.mjs <${ENVIRONMENTS.join('|')}>`);
}
const startedAt = Date.now();
say(styleText('bold', `Building ${environment}`));

/**
 * The build runs on a developer's PC, but what it bakes in must be this environment's.
 * Vite and Astro bake every PUBLIC_* they see: the process env first, then the repo-root
 * env files. So the deploy file overrides the shell, and any PUBLIC_* that would come
 * from the shell or a root env file instead of the deploy file stops the build.
 */
await step(`Load deploy/.env.${environment}`, async () => {
  const file = `deploy/.env.${environment}`;
  const values = await readEnvFile(join(root, file));
  if (!values) fail(`${file} is missing. Copy deploy/.env.example and fill it in.`);

  const fromShell = Object.keys(process.env).filter((key) => isPublic(key) && !(key in values));
  if (fromShell.length > 0) fail(`Exported in your shell, not in ${file}: ${fromShell.join(', ')}`);
  // Only PUBLIC_* are baked into the build; the file's runtime secrets stay out of its environment.
  for (const key of Object.keys(values).filter(isPublic)) process.env[key] = values[key];

  const empty = PUBLIC_VARS.filter((name) => !process.env[name]?.trim());
  if (empty.length > 0) fail(`Empty in ${file}: ${empty.join(', ')}`);

  for (const name of LOCAL_ENV_FILES) {
    const local = (await readEnvFile(join(root, name))) ?? {};
    const leaking = Object.keys(local).filter((key) => isPublic(key) && !(key in values));
    if (leaking.length > 0) {
      fail(
        `${name} has ${leaking.join(', ')}; the build would bake in its local value. Set it in ${file}.`,
      );
    }
  }
  const baked = Object.keys(values).filter(isPublic);
  say(dim(`  baked in from ${file}: ${baked.join(', ')}`));
});

await step('Build all packages (turbo)', () =>
  run(process.execPath, ['node_modules/turbo/bin/turbo', 'run', 'build', '--ui=stream']),
);

await step('Copy migrations next to the server bundle', async () => {
  const target = join(root, 'apps/server/dist/drizzle');
  await rm(target, { recursive: true, force: true });
  // dist/migrate.js looks for its SQL + journal at ./drizzle.
  await cp(join(root, 'packages/db/drizzle'), target, { recursive: true });
});

await step('Check deploy/package.json against the bundles', checkDependencies);

say(styleText(['green', 'bold'], `\n✔ ${environment} built in ${seconds(startedAt)}`));
for (const [label, path] of [
  ['server  dist', 'apps/server/dist'],
  ['website dist', 'apps/website/dist'],
  ['admin   dist', 'apps/admin/dist'],
]) {
  say(`  ${label.padEnd(16)} ${human(await sizeOf(join(root, path)))}`);
}
