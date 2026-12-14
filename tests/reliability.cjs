const { chromium } = require('playwright');
const server = require('./helpers/server.cjs').fixture();
(async () => {
  let b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' }),
    ctx = await b.newContext({ locale: 'ru-RU', viewport: { width: 390, height: 844 } }),
    p = await ctx.newPage();
  try {
    p.setDefaultTimeout(9000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p
      .context()
      .route('**/*', (r) =>
        r.request().url().startsWith('http://127.0.0.1:') ? r.continue() : r.abort(),
      );
    const assert = require('node:assert/strict');
    const url = 'http://127.0.0.1:' + server.address().port;
    const seed = {
      formModelVersion: 2,
      subscriptions: [
        {
          id: 'a',
          name: 'Alpha',
          currency: 'RUB',
          price: 100,
          next: '2030-02-01',
          period: 'month',
          status: 'active',
          auto: false,
          alerts: [1],
        },
        {
          id: 'b',
          name: 'Beta',
          price: 55,
          currency: 'RUB',
          next: '2030-04-04',
          period: 'month',
          status: 'active',
          archived: true,
          alerts: [],
        },
      ],
      customCatalog: [
        { id: 'x', name: 'Custom', url: 'https://example.com/', iconData: 'data:image/png;base64,AAAA' },
      ],
      theme: 'dark',
      rateManual: true,
      rate: 92.4,
    };
    await p.addInitScript((data) => {
      if (!localStorage.getItem('seeded')) {
        localStorage.setItem('subscription-prototype-v1', JSON.stringify(data));
        localStorage.setItem('seeded', '1');
      }
    }, seed);
    const open = async (page) => {
      await page.goto(url);
      await page.evaluate(() => window.subioReady);
    };
    await open(p);
    const read = () =>
      p.evaluate(async () => {
        await writing;
        return localDatabase.read();
      });
    assert.equal(await p.evaluate(() => localDatabase.active), true);
    let snapshot = await read();
    assert.equal(snapshot.subscriptions.length, 2);
    assert.equal(snapshot.theme, 'dark');
    assert.equal(snapshot.rate, 92.4);
    assert.equal(snapshot.customCatalog[0].iconData, seed.customCatalog[0].iconData);

    // A preference update must not scan, copy, or rewrite the subscriptions store.
    const touched = await p.evaluate(async () => {
      const proto = IDBObjectStore.prototype;
      const calls = [];
      const methods = ['getAll', 'get', 'put', 'delete'];
      const restore = methods.map((k) => {
        const original = proto[k];
        proto[k] = function (...args) {
          calls.push(this.name + ':' + k);
          return original.apply(this, args);
        };
        return () => {
          proto[k] = original;
        };
      });
      try {
        state.showComment = !state.showComment;
        await save();
      } finally {
        restore.forEach((fn) => fn());
      }
      return calls;
    });
    assert.deepEqual(touched, ['preferences:get', 'preferences:put']);
    console.log('PASS preferences-only IDB transaction');
    const q = await ctx.newPage();
    q.on('pageerror', (e) => errors.push(e.message));
    await open(q);
    await p.bringToFront();
    await p.click('#add-button');
    await p.fill('#f-name', 'Third');
    await p.fill('#f-price', '400');
    await p.click('#save-sub');
    await p.waitForSelector('#main-view:visible');
    await q.bringToFront();
    await q.click('[data-tab=settings]');
    await q.selectOption('#theme-mode', 'light');
    await q.evaluate(() => writing);
    assert.equal((await read()).subscriptions.length, 3);
    await q.click('[data-tab=main]');
    await q.waitForSelector('#subscriptions-list >> text=Third');
    console.log('PASS legacy migration, second tab navigation and settings');
    async function edit(page, price) {
      await page.bringToFront();
      await page.click('[data-open=a]');
      await page.click('#edit-sub');
      await page.fill('#f-price', price);
    }
    await edit(q, '350');
    await edit(p, '250');
    await p.click('#save-sub');
    await p.waitForSelector('#main-view:visible');
    await q.bringToFront();
    await q.click('#save-sub');
    await q.waitForSelector('#toast:has-text("другой вкладке")');
    assert.equal(await q.inputValue('#f-price'), '350');
    assert.equal((await read()).subscriptions[0].price, 250);
    await q.close();
    await p.bringToFront();
    console.log('PASS edit conflict and form preservation');
    await p.evaluate(() => changeRecord('a', 'delete'));
    snapshot = await read();
    assert.equal(snapshot.trash.length, 1);
    assert.equal(snapshot.subscriptions.length, 2);
    assert.ok(await p.evaluate(() => !buildPushReminderJobs().some((job) => job.id.includes(':a:'))));
    await open(p);
    await p.click('[data-tab=archive]');
    await p.click('#archive-trash');
    await p.waitForSelector('[data-recover]');
    await p.waitForTimeout(450);
    await p.screenshot({ path: '../reports/trash.png' });
    await p.click('[data-recover]');
    await p.waitForSelector('#main-view:visible');
    assert.equal((await read()).subscriptions[0].price, 250);
    await p.evaluate(() => changeRecord('b', 'delete'));
    await p.click('[data-tab=archive]');
    await p.click('#archive-trash');
    await p.click('[data-recover]');
    await p.waitForSelector('[data-restore=b]');
    await p.evaluate(() => changeRecord('b', 'delete'));
    await p.click('#archive-trash');
    await p.click('[data-purge]');
    await p.click('.dialog .confirm');
    assert.equal((await read()).trash.length, 0);
    await p.evaluate(async () => {
      await changeRecord('a', 'delete');
      state.trash[0].deletedAt -= 31 * DAY;
      await save();
    });
    await open(p);
    assert.equal((await read()).trash.length, 0);
    assert.equal((await read()).subscriptions.length, 1);
    const second = await ctx.newPage();
    await open(second);
    const add = (page, id) =>
      page.evaluate(async (id) => {
        state.subscriptions.push({ ...state.subscriptions[0], id, name: id });
        return save();
      }, id);
    assert.deepEqual(await Promise.all([add(p, 'left'), add(second, 'right')]), [true, true]);
    assert.equal((await read()).subscriptions.length, 3);
    await Promise.all([open(p), open(second)]);
    for (const page of [p, second]) await page.evaluate(() => openDetail('left'));
    await Promise.all([p, second].map((page) => page.evaluate(() => changeRecord('left', 'delete'))));
    assert.equal((await read()).trash.filter((row) => row.entry.id === 'left').length, 1);
    console.log('PASS concurrent additions and duplicate deletion');
    await second.close();
    const fallback = await b.newContext();
    await fallback.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
    const legacy = await fallback.newPage();
    await legacy.addInitScript((data) => {
      localStorage.setItem('subscription-prototype-v1', JSON.stringify(data));
      IDBObjectStore.prototype.put = () => {
        throw new Error('migration interrupted');
      };
    }, seed);
    await open(legacy);
    assert.equal(await legacy.evaluate(() => localDatabase.active), false);
    assert.equal(await legacy.evaluate(() => state.subscriptions.length), 2);
    assert.equal(
      await legacy.evaluate(() => JSON.parse(localStorage.getItem(STORAGE_KEY)).subscriptions.length),
      2,
    );
    const retry = await fallback.newPage();
    await open(retry);
    assert.equal(await retry.evaluate(() => localDatabase.active), true);
    assert.equal(await retry.evaluate(() => state.subscriptions.length), 2);
    await fallback.close();
    console.log('PASS interrupted migration and successful retry');
    assert.deepEqual(errors, []);
    console.log('PASS trash persistence, restore, archived restore, purge and expiry');
  } finally {
    await b.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
