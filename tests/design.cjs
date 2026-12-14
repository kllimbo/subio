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
    const click = (s) => p.click(s);
    const shot = async (name) => {
      await p.evaluate(() =>
        Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))),
      );
      await p.waitForTimeout(260);
      await p.screenshot({ animations: 'disabled', path: '../reports/' + name + '.png' });
    };
    await p.evaluate(() => {
      state.subscriptions = [
        'Яндекс Плюс',
        'Spotify',
        'Кинопоиск',
        'Microsoft 365 Семейный',
        'Netflix',
      ].map((name, i) => ({
        name,
        id: 's' + i,
        price: [399, 199, 249, 1290, 799][i],
        currency: 'RUB',
        period: 'month',
        next: iso([-2, 0, 2, 6, 17][i]),
        auto: false,
        alerts: [],
        status: 'active',
      }));
      state.dismissedRemindersDate = iso(0);
      render();
    });
    await shot('home-light');
    await click('[data-tab=settings]');
    await p.selectOption('#theme-mode', 'dark');
    await shot('prefs-dark');
    await click('[data-tab=main]');
    await shot('home-dark');
    await click('#subscriptions-list article >> nth=0');
    await shot('detail-dark');
    await click('#edit-sub');
    await shot('form-dark');
    await click('#cancel-form');
    await p.reload();
    await p.evaluate(() => window.subioReady);
    await click('[data-tab=settings]');
    await p.selectOption('#language-mode', 'en');
    await p.selectOption('#theme-mode', 'light');
    await shot('prefs-light');
    await p.evaluate(() => (document.querySelector('#settings-view').scrollTop = 5000));
    await shot('prefs-end');
    await click('[data-tab=main]');
    await p.evaluate(() => {
      state.subscriptions[0].price = 123456789.99;
      render();
    });
    await shot('wide-sum');
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
