import { writeFileSync, readdirSync, existsSync, rmSync, lstatSync, realpathSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
const escape = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const table = (head, rows) =>
  '<table><thead><tr>' +
  head.map((x) => '<th>' + escape(x) + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((row) => '<tr>' + row.map((x) => '<td>' + escape(x) + '</td>').join('') + '</tr>').join('') +
  '</tbody></table>';
export function report(dir, { mode, version, stages, unit, browser, coverage, loads }) {
  const root = dirname(dir);
  const ok = stages.every((s) => s.ok);
  const status = ok ? 'Проверки пройдены' : 'Есть ошибки';
  const runs = readdirSync(root)
    .filter(
      (k) =>
        /^\d{4}(-\d\d){2}T\d\d(-\d\d){2}-\d{3}Z$/.test(k) && existsSync(join(root, k, 'results.json')),
    )
    .sort()
    .reverse();
  for (const name of runs.slice(5)) {
    const old = join(root, name);
    if (
      old !== dir &&
      !lstatSync(old).isSymbolicLink() &&
      dirname(realpathSync(old)) === realpathSync(root)
    )
      rmSync(old, { recursive: true });
  }
  const parts = [
    '<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Subio · Проверки</title><style>body{font:16px/1.5 system-ui;background:#f3f7fb;color:#132b47;max-width:1060px;margin:4% auto;padding:0 18px}section,details{background:white;padding:18px;border-radius:18px;margin:14px 0;overflow:auto}h1{font-size:34px;margin:8px 0}summary,a{cursor:pointer;font-weight:600}a{color:#0065ac}table{border-collapse:collapse;width:100%}td,th{text-align:left;border-bottom:1px solid #dfebf4;padding:10px}th{color:#536d84}pre{white-space:pre-wrap;overflow-wrap:anywhere}.pass{color:#00775c}.fail{color:#b52635}</style><body>',
    '<a href="../../index.html">Subio · История запусков</a><h1 class="' +
      (ok ? 'pass' : 'fail') +
      '">' +
      status +
      '</h1>',
    'Версия ' +
      escape(version) +
      ' · ' +
      escape(mode) +
      ' · ' +
      new Date().toLocaleString('ru-RU') +
      ' · ' +
      Math.round(stages.reduce((n, s) => n + s.ms, 0) / 1000) +
      ' с',
    '<section>' +
      table(
        ['Этап', 'Результат', 'Секунды'],
        stages.map((s) => [s.title, s.ok ? 'Пройден' : 'Ошибка', (s.ms / 1000).toFixed(1)]),
      ) +
      '</section>',
  ];
  if (unit || browser)
    parts.push(
      '<section>' +
        table(
          ['Новые тесты', 'Успешно', 'Ошибки', 'Пропущено'],
          [
            ...(unit
              ? [['Модули', unit.numPassedTests, unit.numFailedTests, unit.numPendingTests]]
              : []),
            ...(browser ? [['Браузеры', browser.expected, browser.unexpected, browser.skipped]] : []),
          ],
        ) +
        '<p>Старые сценарии учитываются отдельно по группам в журнале.</p>' +
        (browser ? '<a href="details/index.html">Сценарии, снимки и диагностика Playwright</a>' : '') +
        '</section>',
    );
  if (coverage)
    parts.push(
      '<section><h2>Покрытие модульными тестами</h2>' +
        table(
          ['Файл', 'Строки, %', 'Ветви, %'],
          Object.entries(coverage)
            .filter(([k, v]) => k === 'total' || v.lines.covered)
            .map(([k, v]) => [k === 'total' ? 'Весь src' : basename(k), v.lines.pct, v.branches.pct]),
        ) +
        '<a href="coverage/index.html">Подробно по строкам</a></section>',
    );
  if (loads.length)
    parts.push(
      '<section><h2>Замеры в Chrome, мс</h2>' +
        table(
          [
            'Записей',
            'Запуск',
            'Запись',
            'Расчёт',
            'Отрисовка',
            'Поиск',
            'Сортировка',
            'Архив',
            'Хранилище, МБ',
            'Память JS, МБ',
          ],
          loads.map((x) => [
            x.size,
            x.startup,
            x.save,
            x.calculation,
            x.render,
            x.search,
            x.sort,
            x.archive,
            (x.storage / 1048576).toFixed(1),
            x.heap ? (x.heap / 1048576).toFixed(1) : '—',
          ]),
        ) +
        '</section>',
    );
  for (const s of stages)
    parts.push(
      '<details ' +
        (s.ok ? '' : 'open') +
        '><summary>' +
        escape(s.title) +
        '</summary><pre>' +
        escape(s.log) +
        '</pre></details>',
    );
  writeFileSync(
    'reports/latest.html',
    '<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=runs/' +
      basename(dir) +
      '/index.html"><a href="runs/' +
      basename(dir) +
      '/index.html">Открыть отчёт</a>',
  );
  writeFileSync(join(dir, 'index.html'), parts.join('') + '</body></html>');
  writeFileSync(
    'reports/index.html',
    parts[0] +
      '<h1>Subio · История запусков</h1>' +
      runs
        .slice(0, 5)
        .map(
          (name, i) =>
            '<section><a href="runs/' +
            name +
            '/index.html">' +
            (i ? '' : 'Последний запуск · ') +
            name +
            '</a></section>',
        )
        .join('') +
      '</body></html>',
  );
}
