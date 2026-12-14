import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
mkdirSync('reports', { recursive: true });
for (const suite of [
  'functionality.cjs',
  'security.mjs',
  'reliability.cjs',
  'ux.cjs',
  'offline.cjs',
  'offline-settings.cjs',
  'design.cjs',
]) {
  console.log(suite);
  const result = spawnSync(process.execPath, ['tests/' + suite], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
