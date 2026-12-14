const fs = require('node:fs');
const { chromium } = require('playwright');
const server = require('./helpers/server.cjs').fixture();
(async () => {
  let b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' }),
    p = await b.newPage({ locale: 'ru-RU', viewport: { width: 390, height: 844 } });
  try {
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p
      .context()
      .route('**/*', (r) =>
        r.request().url().startsWith('http://127.0.0.1:') ? r.continue() : r.abort(),
      );
    await p.goto('http://127.0.0.1:' + server.address().port);
    await p.evaluate(() => window.subioReady);
    const assert = require('node:assert/strict');
    const click = (s) => p.click(s),
      get = () =>
        p.evaluate(async () => {
          await writing;
          return state.subscriptions;
        });
    await click('#empty-add');
    await p.fill('#f-name', 'Test Plus');
    await p.fill('#f-price', '1200');
    await p.selectOption('#f-period', 'other');
    for (const v of ['-5', '0', '1.5', '36601', '']) {
      await p.fill('#f-interval', v);
      await click('#save-sub');
      assert.equal((await get()).length, 0);
      assert.match(await p.innerText('#toast'), /36 600/);
    }
    await p.fill('#f-interval', '5');
    assert.equal(await p.inputValue('#f-next'), await p.evaluate(() => iso(5)));
    await p.evaluate(() => {
      window.originalSet = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    });
    await click('#save-sub');
    await p.waitForFunction(() => !writeCount);
    assert.equal((await get()).length, 0);
    await p.evaluate(() => (IDBObjectStore.prototype.put = window.originalSet));
    await click('#save-sub');
    await p.evaluate(() => writing);
    await p.reload();
    await p.evaluate(() => window.subioReady);
    assert.equal((await get())[0].interval, 5);
    assert.equal(await p.evaluate(() => monthlyEquivalent(state.subscriptions[0])), 7200);
    console.log('PASS validation, date, quota, reload');
    assert.deepEqual(
      await p.evaluate(() => {
        const s = state.subscriptions[0];
        const results = [
          validInterval(1),
          validInterval(36600),
          catchUpDate('2001-01-01', { period: 'other', interval: 1 }, '2027-01-01'),
          catchUpDate('2001-01-31', { period: 'month', billingDay: 31 }, '2028-02-27'),
          catchUpDate('2000-02-29', { period: 'year', billingDay: 29 }, '2027-03-01'),
          catchUpDate('2020-01-01', { period: 'week' }, '2026-12-13'),
        ];
        for (const month of ['2025-12', '2026-01', '2026-12', '2027-01'])
          results.push(monthlyEquivalent({ ...s, period: 'once', next: '2026-01-31' }, month + '-01'));
        const original = state.subscriptions;
        state.subscriptions = [{ ...s, status: 'cancelled', endDate: iso(3), alerts: [1] }];
        const job = buildPushReminderJobs()[0];
        state.subscriptions = original;
        return [...results, job.body, job.bodyEn];
      }),
      [
        true,
        true,
        '2027-01-01',
        '2028-02-29',
        '2028-02-29',
        '2026-12-16',
        0,
        100,
        100,
        0,
        'Test Plus: Доступ заканчивается через 1 день',
        'Test Plus: Access ends in 1 day',
      ],
    );
    console.log('PASS calendar, one-time totals, cancelled reminders');
    await click('#search-toggle');
    await p.fill('#search-input', 'Unknown Plus');
    await click('#empty-add');
    assert.equal(await p.inputValue('#f-name'), 'Unknown Plus');
    await p.fill('#f-price', '100');
    await click('#save-sub');
    await p.waitForSelector('#subscriptions-list >> text=Unknown Plus');
    await click('[data-tab=settings]');
    const [dl] = await Promise.all([p.waitForEvent('download'), click('#export-data')]);
    const copy = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    for (const n of [5, -5]) {
      copy.subscriptions[0].interval = n;
      await p.setInputFiles('#import-data', {
        name: 'test.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(copy)),
      });
      await p.waitForSelector('#dialog-root .confirm');
      if (n < 0) assert.match(await p.innerText('#dialog-root'), /интервал/);
      await click('#dialog-root .confirm');
      assert.equal((await get()).length, 2);
      assert.equal((await get())[0].interval, n < 0 ? 0 : n);
    }
    await click('[data-tab=main]');
    assert.equal(await p.innerText('#monthly-total'), '—');
    await click('#subscriptions-list >> text=Test Plus');
    await click('#edit-sub');
    await p.fill('#f-interval', '10');
    await click('#save-sub');
    assert.equal((await get())[0].interval, 10);
    console.log('PASS search, export/import, recovery');
    await click('#subscriptions-list >> text=Test Plus');
    await click('#archive-sub');
    await click('[data-tab=archive]');
    await click('#archive-list >> text=Test Plus');
    await click('#restore-sub');
    await click('#save-sub');
    assert.equal((await get())[0].archived, false);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    server.close();
    server.closeAllConnections();
    await p.context().setOffline(true);
    await p.reload();
    await p.evaluate(() => window.subioReady);
    assert.equal((await get())[0].interval, 10);
    assert.equal((await get()).length, 2);
    assert.deepEqual(errors, []);
    console.log('PASS archive, restore, offline restart');
  } finally {
    await b.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
