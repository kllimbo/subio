import { stripVTControlCharacters } from 'node:util';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { report } from './report.mjs';
const mode = process.argv[2];
const dir = resolve('reports/runs', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(dir, { recursive: true });
const env = {
  ...process.env,
  SUBIO_RUN: dir,
  PLAYWRIGHT_BROWSERS_PATH: resolve('.browsers'),
  NO_PROXY: [process.env.NO_PROXY, '127.0.0.1', 'localhost'].filter(Boolean).join(','),
  NO_COLOR: '1',
};
const stages = [];
function run(title, args, extra = {}) {
  const start = Date.now();
  console.log('\n▶ ' + title);
  const child = spawnSync(process.execPath, args, {
    env: { ...env, ...extra },
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: 1200000,
  });
  const log = stripVTControlCharacters(
    [child.stdout, child.stderr, child.error?.message].filter(Boolean).join('\n'),
  );
  console.log(log);
  const ok = child.status === 0;
  stages.push({ title, ok, ms: Date.now() - start, log });
  return ok;
}
const npm = (title, name) => run(title, [process.env.npm_execpath, 'run', name]);
const full = ['all', 'release'].includes(mode);
if (full || ['quick', 'unit', 'coverage'].includes(mode)) {
  run('Модульные проверки', [
    'node_modules/vitest/vitest.mjs',
    'run',
    '--config',
    'tests/vitest.config.mjs',
    '--reporter=default',
    '--reporter=json',
    '--outputFile.json=' + join(dir, 'unit.json'),
    ...(mode === 'coverage' || full ? ['--coverage'] : []),
  ]);
}
const build = full ? npm('Качество кода, семь групп и сборка', 'check') : true;
if (full || ['browsers', 'performance', 'e2e', 'visual'].includes(mode)) {
  const built =
    (full && build) ||
    run('Тестовая сборка', ['node_modules/vite/bin/vite.js', 'build', '--mode', 'test']);
  if (built) {
    const files = {
      visual: ['visual.spec'],
      performance: ['load.spec'],
      e2e: ['flow.spec', 'time.spec', 'install.spec'],
      browsers: ['flow.spec', 'time.spec', 'install.spec'],
    };
    run('Браузерные сценарии', [
      'node_modules/@playwright/test/cli.js',
      'test',
      '-c',
      'tests/playwright.config.mjs',
      ...(files[mode] || []),
      ...(!full && mode !== 'browsers' ? ['--project=chromium'] : []),
    ]);
  }
}
if (full) npm('Запуск трёх режимов', 'smoke');
if (mode === 'release') run('Контроль итоговой сборки', ['scripts/verify-release.mjs']);
if (!stages.length) throw Error('Неизвестный режим');
const json = (name) =>
  existsSync(join(dir, name)) ? JSON.parse(readFileSync(join(dir, name), 'utf8')) : null;
const data = {
  mode,
  version: JSON.parse(readFileSync('package.json')).version,
  stages,
  unit: json('unit.json'),
  browser: json('browser.json')?.stats,
  coverage: json('coverage/coverage-summary.json'),
  loads: [10, 50, 100, 500, 1000, 5000].map((n) => json('load-' + n + '.json')).filter(Boolean),
};
writeFileSync(join(dir, 'results.json'), JSON.stringify(data));
report(dir, data);
if (stages.some((s) => !s.ok)) process.exitCode = 1;
