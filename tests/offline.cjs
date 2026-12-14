const { chromium } = require('playwright'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
process.chdir(require('node:path').join(__dirname, '../.test-dist'));
const files = JSON.parse(fs.readFileSync('icons/manifest.json')).files;
let missing = true,
  disconnected = false,
  sdkRequests = 0,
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
    res.end(fs.readFileSync(path));
  })
  .listen(0, '127.0.0.1');
(async () => {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  try {
    const p = await b.newPage({ locale: 'ru-RU' }),
      ctx = p.context(),
      errors = [];
    const origin = 'http://127.0.0.1:' + server.address().port;
    p.setDefaultTimeout(13000);
    p.on('pageerror', (e) => errors.push(e.message));
    await ctx.route('**/*', (r) => {
      const url = r.request().url();
      if (url.startsWith(origin + '/')) return r.continue();
      if (!disconnected && url.startsWith('https://cdn.onesignal.com/')) {
        sdkRequests++;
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
    await waitCount(files.length - 1);
    const initial = images;
    missing = false;
    await p.evaluate(() => navigator.serviceWorker.controller.postMessage('warm-logos'));
    await waitCount(files.length);
    assert.equal(images - initial, 1);
    await p.waitForFunction(() => pushReminderScheduledCount === 0);
    console.log('PASS background logos, repaired one missing file', files.length);
    const before = calls.length;
    disconnected = true;
    await ctx.setOffline(true);
    await p.reload();
    await p.evaluate(() => window.subioReady);
    assert.equal(await p.isVisible('#sync-warning'), false);
    const count = await p.evaluate(async (files) => {
      let loaded = 0;
      for (const file of files) {
        const img = new Image();
        img.src = localIconPath(file);
        try {
          await img.decode();
          loaded++;
        } catch {
          console.error(file);
        }
      }
      return loaded;
    }, files);
    assert.equal(count, files.length);
    const catalog = await p.evaluate(async () => {
      const entries = catalogEntries().filter((c) => c.builtin);
      const failed = [];
      for (const entry of entries) {
        const img = new Image();
        img.src = entry.localIcon;
        try {
          await img.decode();
        } catch {
          failed.push(entry.name);
        }
      }
      return failed;
    });
    assert.deepEqual(catalog, []);
    console.log('PASS all logos decoded offline', count);
    await p.evaluate(() => {
      const s = {
        id: 'test',
        name: 'Offline',
        auto: false,
        price: 100,
        currency: 'RUB',
        next: iso(4),
        status: 'active',
        period: 'month',
        alerts: [0],
      };
      state.subscriptions.push(s);
      save();
      s.price = 350;
      return save();
    });
    await p.waitForSelector('#sync-warning');
    await p.reload();
    await p.evaluate(() => window.subioReady);
    await p.waitForSelector('#sync-warning');
    assert.equal(calls.length, before);
    disconnected = false;
    await ctx.setOffline(false);
    await p.waitForFunction(() => pushReminderScheduledCount === 1);
    assert.equal(calls.length, before + 1);
    assert.match(calls.at(-1).jobs[0].body, /350/);
    assert.equal(await p.isVisible('#sync-warning'), false);
    assert.equal(await p.isVisible('#toast'), false);
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    assert.equal(await p.evaluate(() => window.initCount), 1);
    assert.equal(sdkRequests, 2);
    console.log(
      'PASS offline restart, pending state, latest schedule, silent reconnect and single init',
    );
    failSync = true;
    await p.evaluate(async () => {
      state.subscriptions = [];
      save();
      await syncPushReminders().catch(() => {});
    });
    await p.waitForSelector('#sync-warning');
    failSync = false;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.waitForSelector('#sync-warning', { state: 'hidden' });
    assert.equal(calls.at(-1).jobs.length, 0);
    assert.deepEqual(errors, []);
    console.log('PASS failed sync retry, deletion and automatic warning dismissal');
  } finally {
    await b.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
