// node deploy/build.mjs <production|dev>
// Builds the three apps with that environment's env file, so the PUBLIC_* values the
// admin and website bake in are the target's, not this PC's. Docs: docs/code/deploy.md
import { spawnSync } from 'node:child_process';

process.loadEnvFile(`deploy/.env.${process.argv[2]}`);

for (const app of ['server', 'website', 'admin']) {
  const { status } = spawnSync('pnpm', ['--filter', `@mia/${app}`, 'build'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (status !== 0) process.exit(status ?? 1);
}
