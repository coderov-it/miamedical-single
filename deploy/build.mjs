// Build and assemble everything shipdeck uploads. Docs: docs/code/deploy.md
//
//   node deploy/build.mjs <production|dev>
//
// Called by `release.steps.build.local` in deploy/<env>.yaml. Plain Node, no shell
// commands and no dependencies, so it runs the same on Linux and macOS.
//
// Output, in deploy/.build/ (gitignored):
//   server/    pnpm deploy output (dist/, node_modules/, package.json) + drizzle/
//   website/   dist/ + node_modules/hono

import { spawn } from 'node:child_process';
import { cp, lstat, readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { styleText } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'deploy', '.build');
const PUBLIC_VARS = ['PUBLIC_API_URL', 'PUBLIC_SITE_URL', 'PUBLIC_MEDIA_BASE_URL'];
const ENVIRONMENTS = ['production', 'dev'];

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

async function assembleApi() {
  const server = join(out, 'server');
  // --legacy: see the README; workspace code is already inside the bundle.
  await run('pnpm', ['--filter', '@mia/server', 'deploy', '--prod', '--legacy', server]);
  // SQL + journal for dist/migrate.js, which looks for it at ../drizzle.
  await cp(join(root, 'packages/db/drizzle'), join(server, 'drizzle'), { recursive: true });
}

async function assembleWebsite() {
  const website = join(out, 'website');
  await cp(join(root, 'apps/website/dist'), join(website, 'dist'), { recursive: true });
  // The only package the website bundle still imports; pure JS, copied through its symlink.
  await cp(join(out, 'server/node_modules/hono'), join(website, 'node_modules', 'hono'), {
    recursive: true,
    dereference: true,
  });
}

const environment = process.argv[2];
if (!ENVIRONMENTS.includes(environment) || process.argv.length > 3) {
  fail(`Usage: node deploy/build.mjs <${ENVIRONMENTS.join('|')}>`);
}
const startedAt = Date.now();
say(styleText('bold', `Building ${environment}`));

await step(`Load deploy/.env.${environment}`, async () => {
  try {
    process.loadEnvFile(join(root, 'deploy', `.env.${environment}`));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    fail(`deploy/.env.${environment} is missing. Copy deploy/.env.example and fill it in.`);
  }
  const empty = PUBLIC_VARS.filter((name) => !process.env[name]?.trim());
  if (empty.length > 0) fail(`Empty in deploy/.env.${environment}: ${empty.join(', ')}`);
  say(dim(`  ${PUBLIC_VARS.join(', ')} set`));
});

await step('Build all packages (turbo)', () =>
  run(process.execPath, ['node_modules/turbo/bin/turbo', 'run', 'build', '--ui=stream']),
);

await step('Clean deploy/.build', () => rm(out, { recursive: true, force: true }));

await step('Assemble API (pnpm deploy, drizzle)', assembleApi);
await step('Assemble website (dist, hono)', assembleWebsite);

say(styleText(['green', 'bold'], `\n✔ ${environment} assembled in ${seconds(startedAt)}`));
for (const [label, path] of [
  ['api      dist', ['server', 'dist']],
  ['api      node_modules', ['server', 'node_modules']],
  ['api      drizzle', ['server', 'drizzle']],
  ['website  dist', ['website', 'dist']],
  ['website  hono', ['website', 'node_modules']],
]) {
  say(`  ${label.padEnd(24)} ${human(await sizeOf(join(out, ...path)))}`);
}
