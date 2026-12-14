/* global window, document */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { defaultOrigin } from '../config/push.js';
const local = process.argv.includes('--local');
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
let server;
try {
  if (local) {
    const { preview } = await import('vite');
    server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  }
  const origin = local ? 'http://127.0.0.1:' + server.httpServer.address().port : defaultOrigin;
  const context = await browser.newContext({ locale: 'ru-RU' });
  await context.route('**/*', (r) => {
    const req = r.request();
    const url = new URL(req.url());
    if (
      req.method() !== 'GET' ||
      url.origin !== origin ||
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/.netlify/')
    )
      return r.abort();
    return r.continue();
  });
  const p = await context.newPage();
  await p.goto(origin, { waitUntil: 'domcontentloaded' });
  const label = p.locator('#release-version');
  await p.waitForFunction(() => !!window.subioReady, null, { timeout: 15000 });
  await p.evaluate(() => window.subioReady);
  const installed = await label.innerText();
  console.log(origin, installed);
  assert.ok(
    installed.startsWith('v' + version + ' '),
    'Ожидалась версия ' + version + ', сайт отдаёт ' + installed,
  );
  await p.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, {
    timeout: 30000,
  });
  await p.click('[data-tab=settings]');
  await p.click('#offline-open');
  await p.waitForSelector('#offline-panel[data-state=ready]', { timeout: 20000 });
  await context.setOffline(true);
  const response = await p.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });
  assert.ok(response?.fromServiceWorker(), 'Страница не получена из офлайн-кэша');
  await p.waitForFunction(() => !!window.subioReady, null, { timeout: 15000 });
  await p.evaluate(() => window.subioReady);
  assert.equal(await label.innerText(), installed);
  assert.ok(await p.evaluate(() => document.styleSheets.length));
  await p.click('[data-tab=settings]', { timeout: 6000 });
  await p.click('#offline-open', { timeout: 6000 });
  await p.waitForSelector('#offline-panel[data-state=offline]', { timeout: 10000 });
  console.log('PASS Запуск без сети и повторное открытие настроек', installed);
} finally {
  await browser.close();
  await server?.close();
}
