const { chromium } = require('playwright');
const server = require('./helpers/server.cjs').fixture();
(async () => {
  let b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' }),
    p = await b.newPage({ hasTouch: true, locale: 'ru-RU', viewport: { width: 390, height: 844 } });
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
    const shot = async (name) => {
      await p.waitForTimeout(440);
      await p.screenshot({ path: '../reports/' + name + '.png' });
    };
    await p.evaluate(() => {
      state.subscriptions = ['Beta', 'Alpha', 'Gamma'].map((name, i) => ({
        id: 's' + i,
        name,
        price: [200, 1200, 150][i],
        status: 'active',
        period: i === 1 ? 'year' : 'month',
        alerts: [],
        auto: false,
        currency: 'RUB',
        next: iso([-1, 20, 6][i]),
      }));
      state.dismissedRemindersDate = iso();
      render();
    });
    const names = () => p.locator('#subscriptions-list .card-title').allTextContents();
    await click('[data-filter=soon]');
    await click('#search-toggle');
    await p.fill('#search-input', 'Alpha');
    assert.deepEqual(await names(), ['Alpha']);
    await click('[data-tab=archive]');
    assert.equal(await p.inputValue('#search-input'), '');
    await click('[data-tab=main]');
    assert.equal(await p.inputValue('#search-input'), 'Alpha');
    await click('[data-tab=main]');
    assert.deepEqual(await names(), ['Beta', 'Gamma']);
    await click('#more-filters');
    await shot('ux-filters');
    await click('[data-choice=overdue]');
    assert.deepEqual(await names(), ['Beta']);
    await click('#extra-filter');
    await click('#sort-button');
    await shot('ux-sort');
    await click('[data-choice=cheap]');
    assert.deepEqual(await names(), ['Alpha', 'Gamma', 'Beta']);
    console.log('PASS independent search, filters, normalized sort');
    const c = await p.context().newCDPSession(p);
    const swipe = async (dir) => {
      const box = await p.locator('#subscriptions-list article').first().boundingBox();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      for (let i = 0; i <= 10; i++)
        await c.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: x + dir * i * 11, y }],
        });
      await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.waitForTimeout(300);
    };
    await swipe(-1);
    await shot('ux-swipe');
    await click('[data-quick=archive]:visible');
    assert.equal((await get())[1].archived, true);
    await click('#toast button');
    assert.equal((await get())[1].archived, undefined);
    await swipe(1);
    await click('[data-quick=edit]:visible');
    await click('#cancel-form');
    await p.waitForSelector('#main-view:visible');
    await swipe(-1);
    await click('[data-quick=delete]:visible');
    await click('.dialog .confirm');
    assert.equal((await get()).length, 2);
    await click('#toast button');
    assert.equal((await get()).length, 3);
    await click('#subscriptions-list article >> nth=0');
    const previous = (await get())[1].next;
    await click('#confirm-renew');
    assert.notEqual((await get())[1].next, previous);
    await click('#toast button');
    assert.equal((await get())[1].next, previous);
    await click('#archive-sub');
    await click('[data-tab=archive]');
    await click('[data-restore]');
    await click('#save-sub');
    await click('#toast button');
    assert.equal((await get())[1].archived, true);
    console.log('PASS touch swipes and four undo operations');
    await click('[data-tab=main]');
    await click('#add-button');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'f-name');
    await p.fill('#f-name', 'Gamma');
    await p.press('#f-name', 'Enter');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'f-url');
    await p.fill('#f-price', '1 239,70');
    await click('#next-row .date-picks button >> nth=2');
    assert.equal(await p.inputValue('#f-next'), await p.evaluate(() => iso(7)));
    await p.fill('#f-next', await p.evaluate(() => iso(-2)));
    await click('#save-sub');
    await shot('ux-duplicate');
    await click('.dialog .confirm');
    await p.waitForSelector('.dialog h3:has-text("Дата уже прошла")');
    await click('.dialog .confirm');
    assert.equal((await get()).at(-1).price, 1239.7);
    await p.waitForTimeout(400);
    await click('#add-button');
    await p.fill('#f-name', 'Unsaved');
    await p.goBack();
    await p.waitForSelector('.dialog h3:has-text("Отменить изменения")');
    await click('.dialog .cancel');
    assert.equal(await p.inputValue('#f-name'), 'Unsaved');
    await click('#cancel-form');
    await click('.dialog .confirm');
    assert.deepEqual(errors, []);
    console.log('PASS duplicate, dates, keyboard, decimal, back guard');
    await p.evaluate(() => {
      state.subscriptions = Array.from({ length: 32 }, (_, i) => ({
        ...state.subscriptions[0],
        name: 'Example ' + i,
        id: 'e' + i,
        next: iso(i + 1),
      }));
      state.sortMode = 'early';
      render();
    });
    const target = p.locator('[data-open=e22]').last();
    await target.scrollIntoViewIfNeeded();
    const scroll = () => p.locator('#main-view').evaluate((el) => el.scrollTop);
    const top = await scroll();
    assert.ok(top > 0);
    await target.click();
    await click('#edit-sub');
    await p.fill('#f-price', '123.11');
    await click('#save-sub');
    await p.waitForTimeout(350);
    assert.ok(Math.abs((await scroll()) - top) < 30);
    await click('[data-tab=main]');
    await p.waitForFunction(() => document.querySelector('#main-view').scrollTop === 0);
    await click('[data-tab=settings]');
    assert.equal(await p.locator('#language-mode option:checked').innerText(), 'Системный');
    await click('#refresh-rate');
    await p.waitForSelector('#toast button');
    await p
      .context()
      .route('https://open.er-api.com/**', (r) =>
        r.fulfill({ json: { result: 'success', rates: { RUB: 90, EUR: 0.9 } } }),
      );
    await click('#toast button');
    await p.waitForFunction(() => state.rate === 90);
    await p.selectOption('#language-mode', 'en');
    await p.selectOption('#theme-mode', 'dark');
    await click('[data-tab=main]');
    await click('#more-filters');
    await shot('ux-dark');
    assert.equal(await p.innerText('#choice-title'), 'Filters');
    await click('[data-choice=trial]');
    assert.equal(await p.innerText('#extra-filter'), 'Trials ×');
    assert.deepEqual(errors, []);
    console.log('PASS position, scrolling, system language, retry, dark English filters');
  } finally {
    await b.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
