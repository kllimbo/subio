import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
const load = async (path) => JSON.parse(await readFile(path, 'utf8'));
export async function checkData() {
  const [catalog, ru, en] = await Promise.all(
    ['catalog/services', 'locales/ru', 'locales/en'].map((n) => load('src/' + n + '.json')),
  );
  if (new Set(catalog.map((s) => s.id)).size !== catalog.length) throw Error('Duplicate service ID');
  if (Object.keys(ru).sort().join() !== Object.keys(en).sort().join())
    throw Error('Translation keys differ');
}
export async function buildOfflineShell(dir) {
  const [catalog, source, assets] = await Promise.all([
    load('src/catalog/services.json'),
    readFile('src/service-worker.js', 'utf8'),
    readdir(join(dir, 'assets')),
  ]);
  const files = [...new Set(catalog.map((c) => c.icon))].sort();
  await writeFile(join(dir, 'icons/manifest.json'), JSON.stringify({ version: 1, files }));
  const versions = await Promise.all(
    files.map(async (file) => {
      if (!/^[^/\\]+\.(png|jpe?g|webp)$/i.test(file)) throw Error('Invalid icon file');
      return [
        'icons/' + encodeURIComponent(file),
        createHash('sha256')
          .update(await readFile(join(dir, 'icons', file)))
          .digest('hex'),
      ];
    }),
  );
  const paths = [
    'index.html',
    'manifest.webmanifest',
    'icons/manifest.json',
    'app-icon.svg',
    ...[180, 192, 512].map((n) => 'icons/subio-' + n + '.png'),
    ...assets.sort().map((f) => 'assets/' + f),
  ];
  const shell = await Promise.all(
    paths.map(async (f) => [
      f,
      'sha256-' +
        createHash('sha256')
          .update(await readFile(join(dir, f)))
          .digest('base64'),
    ]),
  );
  const version = createHash('sha256')
    .update(source)
    .update(JSON.stringify([shell, versions]))
    .digest('hex')
    .slice(0, 20);
  const worker = source
    .replace('BUILD_ID', version)
    .replace('/* SHELL_FILES */', () => JSON.stringify(shell).slice(1, -1))
    .replace('/* ICON_VERSIONS */', () => JSON.stringify(versions).slice(1, -1));
  await writeFile(join(dir, 'service-worker.js'), worker);
}
