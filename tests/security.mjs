import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { sync } from '../netlify/functions/sync-reminders.mjs';
import { run } from '../netlify/functions/send-reminders.mjs';
import { cleanup } from '../netlify/functions/cleanup-reminders.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'https://cute-cat-e823d8.netlify.app';
const uid = crypto.randomUUID(),
  sid = crypto.randomUUID(),
  device = crypto.randomUUID();
const key = 'device-' + device;
const queues = new Map(),
  sent = new Map();
let revision = 0,
  delivered = [],
  requests = [],
  outage = false;
function store({ name }) {
  const db = name.includes('sent') ? sent : queues;
  return {
    list: async () => ({ blobs: Array.from(db.keys(), (key) => ({ key })) }),
    getWithMetadata: async (k) => structuredClone(db.get(k) || null),
    getMetadata: async (k) => ({ etag: db.get(k)?.etag }),
    get: async (k) => structuredClone(db.get(k)?.data || null),
    delete: async (k) => db.delete(k),
    setJSON: async (k, data, options = {}) => {
      if (
        (options.onlyIfNew && db.has(k)) ||
        (options.onlyIfMatch && db.get(k)?.etag !== options.onlyIfMatch)
      )
        return { modified: false };
      db.set(k, { data: structuredClone(data), etag: String(++revision) });
      return { modified: true };
    },
  };
}
process.env.ONESIGNAL_REST_API_KEY = 'local-test';
global.fetch = async (url, opts) => {
  if (url.endsWith('/users/by/onesignal_id/' + uid)) {
    if (outage) return new Response('', { status: 503 });
    return Response.json({ subscriptions: [{ id: sid, token: 'test-token' }] });
  }
  assert.equal(url, 'https://api.onesignal.com/notifications');
  delivered.push(JSON.parse(opts.body));
  return Response.json({ id: crypto.randomUUID(), recipients: 1 });
};
const csp = fs.readFileSync('netlify.toml', 'utf8').match(/Content-Security-Policy = "(.+)"/)[1];
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage({ locale: 'ru-RU', serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.text().includes('Content Security Policy')) errors.push(msg.text());
  });
  await page.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.hostname === 'cdn.onesignal.com')
      return route.fulfill({ contentType: 'text/javascript', body: '/* SDK simulated locally */' });
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/sync-reminders') {
      const headers = await req.allHeaders(),
        body = req.postData();
      const response = await sync(new Request(url, { method: 'POST', headers, body }), store);
      requests.push({ headers, body: JSON.parse(body), status: response.status });
      return route.fulfill({
        status: response.status,
        contentType: 'application/json',
        body: await response.text(),
      });
    }
    const path = '.test-dist' + (url.pathname === '/' ? '/index.html' : url.pathname);
    if (!fs.existsSync(path)) return route.abort();
    return route.fulfill({ path, headers: { 'Content-Security-Policy': csp } });
  });
  await page.goto(origin);
  await page.evaluate(() => window.subioReady);
  await page.evaluate((device) => {
    localStorage.setItem(PUSH_DEVICE_KEY, device);
    state.subscriptions = [
      {
        id: 'sub-test',
        name: 'Private Name',
        price: 1234,
        currency: 'RUB',
        status: 'active',
        period: 'week',
        next: iso(4),
        auto: true,
        alerts: [1],
      },
    ];
    save();
    clearTimeout(pushSyncTimer);
  }, device);
  await page.evaluate(() => syncPushReminders());
  assert.equal(requests.length, 0);
  queues.set(key, { data: { subscriptionId: sid, jobs: [{ id: 'legacy' }] }, etag: 'legacy' });
  await page.evaluate(
    ([uid, sid]) => {
      window.SubioOneSignal = {
        User: {
          onesignalId: uid,
          PushSubscription: {
            id: sid,
            token: 'test-token',
            optedIn: true,
            optOut() {
              this.optedIn = false;
            },
          },
        },
      };
      window.SubioOneSignalStatus = 'ready';
    },
    [uid, sid],
  );
  outage = true;
  await page.evaluate(() => syncPushReminders().catch(() => false));
  assert.equal(requests.at(-1).status, 503);
  assert.equal(queues.get(key).etag, 'legacy');
  outage = false;
  await page.evaluate(() => syncPushReminders());
  assert.equal(requests.at(-1).status, 200);
  assert.ok(queues.get(key).data.owner);
  assert.ok(queues.get(key).data.jobs.length > 40);
  const { headers, body } = requests.at(-1);
  const submit = (data, h = headers) =>
    sync(
      new Request(origin + '/api/sync-reminders', {
        method: 'POST',
        headers: h,
        body: JSON.stringify(data),
      }),
      store,
    );
  assert.equal(
    (
      await submit(
        { ...body, enabled: false },
        { ...headers, authorization: 'Bearer ' + 'a'.repeat(64) },
      )
    ).status,
    403,
  );
  assert.equal((await submit({ ...body, enabled: undefined })).status, 400);
  assert.equal(
    (await submit({ ...body, deviceId: crypto.randomUUID(), tokenHash: '0'.repeat(64) })).status,
    403,
  );
  assert.equal((await submit({ ...body, padding: 'a'.repeat(500001) })).status, 413);
  assert.equal(
    (await submit({ ...body, jobs: [{ ...body.jobs[0], bodyEn: 'a'.repeat(241) }] })).status,
    400,
  );
  console.log('PASS startup, provider outage, migration, owner check, size and fields');
  await page.evaluate(async () => {
    state.privatePush = true;
    state.subscriptions = Array.from({ length: 14 }, (_, i) => ({
      ...state.subscriptions[0],
      id: 'sub-' + i,
      alerts: [0, 1, 2],
    }));
    await syncPushReminders();
  });
  const data = queues.get(key).data;
  assert.ok(!JSON.stringify(data).includes('Private Name'));
  assert.ok(data.jobs.length <= 1600 && data.jobs.length > 1000);
  assert.equal(new Set(data.jobs.slice(0, 14).map((j) => j.id.split(':')[1])).size, 14);
  assert.ok(await page.evaluate(() => pushPartial));
  const due = { ...data.jobs[0], dueAt: new Date(Date.now() - 1000).toISOString() };
  data.jobs = [due];
  await run(store);
  assert.equal(delivered.length, 1);
  assert.deepEqual(delivered[0].include_subscription_ids, [sid]);
  assert.equal(delivered[0].headings.ru, 'Subio');
  assert.equal(queues.get(key).data.jobs.length, 0);
  assert.equal(queues.get(key).data.subscriptionId, undefined);
  queues.get(key).data.subscriptionId = sid;
  queues.get(key).data.jobs = [due];
  await run(store);
  assert.equal(delivered.length, 1);
  queues.get(key).data.subscriptionId = sid;
  queues.get(key).data.jobs = [{ ...due, id: 'race' }];
  await run(store, async () => {
    await submit(body);
  });
  assert.equal(queues.get(key).data.jobs.length, body.jobs.length);
  sent.get(key).data.ids.expired = Date.now() - 31 * 86400000;
  await cleanup(store);
  assert.ok(!('expired' in sent.get(key).data.ids));
  assert.ok(sent.get(key).data.ids.race);
  await page.evaluate(async () => {
    state.notificationsEnabled = false;
    await syncPushReminders();
  });
  assert.equal(queues.get(key).data.jobs.length, 0);
  assert.equal(queues.get(key).data.subscriptionId, undefined);
  assert.ok(!sent.has(key));
  console.log('PASS privacy, large queue, delivery, deduplication, concurrent edit and removal');
  await page.evaluate(() => {
    clearTimeout(pushSyncTimer);
    state.notificationsEnabled = false;
    save();
    state.theme = 'dark';
    save();
    localStorage.setItem(STORAGE_KEY, 'invalid');
    return writing;
  });
  await page.reload();
  await page.evaluate(() => window.subioReady);
  assert.equal(await page.evaluate(() => state.subscriptions.length), 14);
  assert.equal(await page.evaluate(() => state.notificationsEnabled), false);
  for (const bad of [
    { url: 'javascript:void(0)' },
    { iconData: 'data:image/png;base64,AAAA' },
    { name: 'z'.repeat(241) },
  ]) {
    const backup = {
      formatVersion: 1,
      subscriptions: [{ name: 'Example', price: 1, next: '2027-01-01', ...bad }],
    };
    await page.setInputFiles('#import-data', {
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    await page.waitForFunction(() => !document.querySelector('#import-data').value);
    assert.equal(await page.locator('#dialog-root .confirm').count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log('PASS CSP on local fixtures, storage recovery and rejected imports');
} finally {
  await browser.close();
}
