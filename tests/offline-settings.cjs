const { chromium } = require('playwright'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
process.chdir(require('node:path').join(__dirname, '../.test-dist'));
const files = JSON.parse(fs.readFileSync('icons/manifest.json')).files;
let missing = false,
  version = 0,
  broken = false,
  disconnected = false,
  calls = [],
  images = 0,
  failSync = false;
const server = require('node:http')
  .createServer((req, res) => {
    const path =
      decodeURIComponent(new URL(req.url, 'http://localhost').pathname.slice(1)) || 'index.html';
    if (disconnected || path.includes('..')) return res.writeHead(503).end();
    if (path === 'api/sync-reminders') {
      let data = '';
      req.on('data', (chunk) => (data += chunk));
      req.on('end', () => {
        const payload = JSON.parse(data);
        calls.push(payload);
        if (failSync) return res.writeHead(503).end();
        res.end(JSON.stringify({ ok: true, scheduled: payload.jobs.length }));
      });
      return;
    }
    if (!fs.existsSync(path)) return res.writeHead(404).end();
    if (files.includes(path.slice(6))) {
      images++;
      if (missing && path === 'icons/' + files[0]) return res.writeHead(503).end();
    }
    res.setHeader(
      'Content-Type',
      {
        js: 'text/javascript',
        css: 'text/css',
        html: 'text/html',
        png: 'image/png',
        json: 'application/json',
        webmanifest: 'application/manifest+json',
      }[path.split('.').pop()] || 'image/jpeg',
    );
    if (path === 'service-worker.js' && version)
      return res.end(
        fs
          .readFileSync(path, 'utf8')
          .replace(/subscriptions-shell-[a-f0-9]+/, 'subscriptions-shell-test' + version),
      );
    if (path.endsWith('.js') && path.startsWith('assets/') && broken) return res.end('/* incomplete */');
    res.end(fs.readFileSync(path));
  })
  .listen(0, '127.0.0.1');
(async () => {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  try {
    const p = await b.newPage({ locale: 'ru-RU', viewport: { width: 390, height: 844 } }),
      ctx = p.context(),
      errors = [];
    const origin = 'http://127.0.0.1:' + server.address().port;
    p.setDefaultTimeout(13000);
    p.on('pageerror', (e) => errors.push(e.message));
    await ctx.route('**/*', (r) => {
      const url = r.request().url();
      if (url.startsWith(origin + '/')) return r.continue();
      if (!disconnected && url.startsWith('https://cdn.onesignal.com/')) {
        return r.fulfill({
          contentType: 'text/javascript',
          body: `for(const cb of window.OneSignalDeferred) cb({
          init:async()=>{window.initCount=(window.initCount||0)+1},
          User:{onesignalId:'user',PushSubscription:{optedIn:true,id:'one',token:'test',addEventListener(){}}},
          Notifications:{isPushSupported:()=>true}
        })`,
        });
      }
      return r.abort();
    });
    await p.goto(origin);
    await p.evaluate(() => window.subioReady);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    const waitCount = async (n) => {
      for (let i = 0; i < 100; i++) {
        const count = await p.evaluate(
          async () => (await (await caches.open('subio-logos-v1')).keys()).length,
        );
        if (count === n) return;
        await p.waitForTimeout(80);
      }
      throw Error('Incomplete cache, requests: ' + images);
    };
    await waitCount(files.length);
    const initial = images;
    missing = false;
    await p.evaluate(() => navigator.serviceWorker.controller.postMessage('warm-logos'));
    await waitCount(files.length);
    assert.equal(images - initial, 0);
    await p.waitForFunction(() => pushReminderScheduledCount === 0);
    console.log('PASS background logos, repaired one missing file', files.length);
    const click = (s) => p.click(s),
      shot = async (name) => {
        await p.waitForTimeout(320);
        await p.screenshot({ path: '../reports/' + name + '.png' });
      };
    await p.evaluate(() => {
      state.subscriptions = [
        {
          id: 'a',
          name: 'Sample',
          price: 100,
          period: 'month',
          status: 'active',
          currency: 'USD',
          next: iso(8),
          alerts: [],
          auto: true,
          iconData: 'data:image/png;base64,AAAA',
        },
      ];
      state.rate = 90;
      state.rateSourceAt = Date.now() - 8 * DAY;
      state.rateFetchedAt = Date.now();
      save();
      render();
    });
    await ctx.setOffline(true);
    await p.waitForSelector('#offline-label');
    assert.match(await p.innerText('#rate-note'), /недели/);
    await shot('offline-rate');
    await click('[data-tab=settings]');
    await p.selectOption('#rate-mode', 'manual');
    await p.fill('#manual-usd-rate', '92.40');
    await click('#manual-rate-form .confirm');
    await p.evaluate(() => {
      state.rateFetchedAt = Date.now() - 30 * DAY;
      return save();
    });
    await p.reload();
    await p.evaluate(() => window.subioReady);
    assert.equal(await p.evaluate(() => state.rate), 92.4);
    await click('[data-tab=settings]');
    await click('#offline-open');
    await p.waitForSelector('#logo-action:enabled');
    await shot('offline-data');
    await p.evaluate(() => {
      navigator.storage.estimate = async () => ({ usage: 90, quota: 100 });
      navigator.storage.persist = async () => false;
    });
    await click('#persist-storage');
    await p.waitForSelector('#offline-message:has-text("не дал разрешение")');
    assert.ok(await p.isDisabled('[data-type=clear]'));
    await click('#logo-action');
    await click('.dialog .confirm');
    await p.waitForFunction(
      () => document.querySelector('#logo-action')?.dataset.type === 'restore-logos',
    );
    await waitCount(0);
    await click('#offline-close');
    await click('[data-tab=settings]');
    await p.waitForSelector('#storage-alert');
    await ctx.setOffline(false);
    await p.reload();
    await p.evaluate(() => window.subioReady);
    await p.waitForTimeout(500);
    await waitCount(0);
    assert.equal(await p.evaluate(() => state.rate), 92.4);
    await ctx.route('https://open.er-api.com/**', (r) =>
      r.fulfill({ json: { result: 'success', rates: { RUB: 95, EUR: 0.95 } } }),
    );
    await click('[data-tab=settings]');
    await p.selectOption('#rate-mode', 'auto');
    await p.waitForFunction(() => state.rate === 95);
    await click('#offline-open');
    await click('#logo-action:enabled');
    await waitCount(164);
    await click('[data-type=clear]:enabled');
    await click('.dialog .confirm');
    await waitCount(0);
    await click('#offline-close');
    await ctx.setOffline(true);
    await p.reload();
    await p.evaluate(() => window.subioReady);
    assert.equal(await p.evaluate(() => state.subscriptions[0].iconData), 'data:image/png;base64,AAAA');
    console.log(
      'PASS offline indicator, manual persistence, automatic rates, removal, re-download and offline startup after clearing',
    );
    await ctx.setOffline(false);
    await p.waitForTimeout(700);
    const update = () =>
      p.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg.update();
      });
    broken = true;
    version = 1;
    await update();
    await p.waitForTimeout(900);
    assert.equal(await p.isVisible('#update-bar'), false);
    await ctx.setOffline(true);
    await p.reload();
    await p.evaluate(() => window.subioReady);
    await p.waitForSelector('#offline-label');
    await ctx.setOffline(false);
    await p.waitForTimeout(700);
    await click('#add-button');
    await p.fill('#f-name', 'Keep this form');
    broken = false;
    version = 2;
    await update();
    await p.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
    await p.waitForTimeout(600);
    assert.equal(await p.inputValue('#f-name'), 'Keep this form');
    assert.equal(await p.isVisible('#update-bar'), false);
    await click('#cancel-form');
    await click('.dialog .confirm');
    await p.waitForSelector('#update-bar');
    await shot('update-top');
    await Promise.all([p.waitForEvent('load'), click('#install-update')]);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.equal(await p.evaluate(() => state.subscriptions.length), 1);
    assert.ok((await p.evaluate(() => caches.keys())).includes('subscriptions-shell-test2'));
    assert.deepEqual(errors, []);
    console.log(
      'PASS incomplete update rejected, previous shell usable, form preserved, explicit activation and data retention',
    );
  } finally {
    await b.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
