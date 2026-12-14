import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
const result = spawnSync(
  process.execPath,
  ['node_modules/playwright/cli.js', 'install', 'firefox', 'webkit'],
  { env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: resolve('.browsers') }, stdio: 'inherit' },
);
process.exitCode = result.status ?? 1;
