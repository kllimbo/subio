import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const root = 'dist';
const text = (file) => readFile(join(root, file), 'utf8');
const [worker, files, icons, html] = await Promise.all([
  text('service-worker.js'),
  readdir('dist/assets'),
  text('icons/manifest.json').then(JSON.parse),
  text('index.html'),
]);
for (const file of [
  'index.html',
  'manifest.webmanifest',
  'icons/manifest.json',
  ...files.map((f) => 'assets/' + f),
]) {
  const digest = createHash('sha256')
    .update(await readFile(join(root, file)))
    .digest('base64');
  assert.ok(worker.includes('sha256-' + digest), file);
  if (file.endsWith('.js')) {
    const code = await text(file);
    for (const name of [
      'ONESIGNAL_REST_API_KEY',
      'subio-local-test',
      'buildPushReminderJobs:',
      'pushSyncTimer:',
    ])
      assert.ok(!code.includes(name), name);
  }
}
assert.ok(!html.includes('tests/browser-api'));
for (const file of icons.files) {
  const hash = createHash('sha256')
    .update(await readFile(join(root, 'icons', file)))
    .digest('hex');
  assert.ok(worker.includes(hash), file);
}
console.log('Verified production shell, assets and', icons.files.length, 'catalog logos.');
