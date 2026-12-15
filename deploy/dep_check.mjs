// node deploy/dep_check.mjs   (after the builds; shipdeck runs it in the upload step)
//
// deploy/package.json is what the server installs, so it must list exactly the packages
// the built bundles import, at the versions this workspace built against:
//
//   ✖ deploy/package.json is out of step:
//     nanoid: imported by the server bundle, missing (workspace 5.1.6)
//     valibot: pinned 1.6.1, workspace 1.6.0
//     left-pad: pinned, imported by no bundle
//
// Docs: docs/code/deploy.md
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const BUNDLES = [
  { app: 'server', dir: 'apps/server/dist', extension: '.js' },
  { app: 'website', dir: 'apps/website/dist/server', extension: '.mjs' },
];
/** Run by a release script rather than imported: `migrate` is drizzle-kit, from packages/db. */
const TOOLS = [{ name: 'drizzle-kit', workspace: 'packages/db' }];

/*
 * Static imports, side-effect imports, `import(...)`, `require(...)` and `require.resolve(...)`
 * (the server loads pdfmake through createRequire). Comments are stripped first, because
 * bundled libraries carry JSDoc such as `import('svelte')`.
 */
const IMPORT =
  /^\s*(?:import|export)\b[^'"\n;]*?\bfrom\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']|\b(?:import|require(?:\.resolve)?)\(\s*["']([^"']+)["']\s*\)/gm;

async function filesUnder(dir, extension) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** `hono/cookie` → `hono`, `@aws-sdk/client-s3/x` → `@aws-sdk/client-s3`. */
function packageName(specifier) {
  const [first, second] = specifier.split('/');
  if (first.startsWith('@')) return `${first}/${second}`;
  return first;
}

async function bareImports(dir, extension) {
  const names = new Set();
  for (const file of await filesUnder(dir, extension)) {
    const code = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of code.matchAll(IMPORT)) {
      const specifier = match[1] ?? match[2] ?? match[3];
      if (!/^(\.|\/|node:)/.test(specifier)) names.add(packageName(specifier));
    }
  }
  return names;
}

async function workspaceVersion(workspace, name) {
  const manifest = join(workspace, 'node_modules', name, 'package.json');
  return JSON.parse(await readFile(manifest, 'utf8')).version;
}

const pinned = JSON.parse(await readFile('deploy/package.json', 'utf8')).dependencies;
const problems = [];
const used = new Set();

for (const { app, dir, extension } of BUNDLES) {
  for (const name of await bareImports(dir, extension)) {
    used.add(name);
    const version = await workspaceVersion(`apps/${app}`, name);
    if (!(name in pinned)) {
      problems.push(`${name}: imported by the ${app} bundle, missing (workspace ${version})`);
    } else if (pinned[name] !== version) {
      problems.push(`${name}: pinned ${pinned[name]}, workspace ${version}`);
    }
  }
}
for (const { name, workspace } of TOOLS) {
  used.add(name);
  const version = await workspaceVersion(workspace, name);
  if (pinned[name] !== version)
    problems.push(`${name}: pinned ${pinned[name]}, workspace ${version}`);
}
for (const name of Object.keys(pinned)) {
  if (!used.has(name)) problems.push(`${name}: pinned, imported by no bundle`);
}

if (problems.length > 0) {
  console.error(`✖ deploy/package.json is out of step:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`✔ deploy/package.json matches the bundles (${used.size} packages)`);
