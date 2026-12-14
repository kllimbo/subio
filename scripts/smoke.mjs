/* global window, document */
import { preview, createServer } from 'vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
try {
  for (const mode of ['development', 'staging', 'production']) {
    const dev = mode === 'development';
    const network = { host: '127.0.0.1', port: 0 };
    const server = dev
      ? await (await createServer({ mode, server: network })).listen()
      : await preview({ mode, preview: network });
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
    const page = await browser.newPage({ locale: 'ru-RU' });
    try {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page
        .context()
        .route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
      await page.goto(origin);
      await page.waitForFunction(() => window.subioReady !== undefined, null, { timeout: 9000 });
      await page.evaluate(() => window.subioReady);
      assert.equal(await page.evaluate(() => typeof window.buildPushReminderJobs), 'undefined');
      assert.ok(await page.evaluate(() => document.styleSheets.length));
      const version = await page.locator('#release-version').textContent();
      assert.match(version, /^v.+ · [a-f0-9]{8}$/);
      if (!dev) {
        await page.waitForFunction(
          () => navigator.serviceWorker.controller?.state === 'activated',
          null,
          { timeout: 15000 },
        );
        await page.context().setOffline(true);
        await page.reload();
        await page.waitForFunction(() => window.subioReady !== undefined, null, { timeout: 9000 });
        await page.evaluate(() => window.subioReady);
        assert.equal(await page.locator('#release-version').textContent(), version);
      }
      assert.deepEqual(errors, []);
      console.log('PASS', mode, version, dev ? 'online' : 'online and offline');
    } finally {
      await page.context().close();
      await server.close();
    }
  }
} finally {
  await browser.close();
}
