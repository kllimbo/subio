import { readFile } from 'node:fs/promises';
import { test, expect, ready, seed } from './fixture.js';
test('Spotify — создание, повторное сохранение, правка, архив и корзина', async ({ app: p }) => {
  const click = (s) => p.locator(s).click();
  const card = p.locator('#subscriptions-list article');
  await click('#empty-add');
  await p.fill('#f-name', 'Spotify');
  await p.locator('[data-suggest]').filter({ hasText: 'Spotify' }).first().click();
  await p.fill('#f-price', '199');
  await click('[data-form-currency=RUB]');
  await p.fill('#f-next', '2027-02-15');
  await p.locator('input[name=alert][value="2"]').uncheck();
  await p.locator('#save-sub').dblclick();
  await expect(card).toHaveCount(1);
  await expect(p.locator('#monthly-total')).toContainText('199');
  await p.reload();
  await ready(p);
  await expect(card).toContainText('Spotify');
  await card.click();
  await click('#edit-sub');
  await expect(p.locator('input[name=alert][value="2"]')).not.toBeChecked();
  await expect(p.locator('#f-next')).toHaveValue('2027-02-15');
  await p.fill('#f-price', '299');
  await click('#save-sub');
  await expect(p.locator('#monthly-total')).toContainText('299');
  await card.click();
  await click('#archive-sub');
  await expect(card).toHaveCount(0);
  await click('[data-tab=archive]');
  await click('[data-restore]');
  await click('#save-sub');
  await click('[data-tab=main]');
  await card.click();
  await click('#delete-sub');
  await click('.dialog .confirm');
  await expect(card).toHaveCount(0);
  await click('[data-tab=archive]');
  await click('#archive-trash');
  await click('[data-recover]');
  await expect(card).toContainText('Spotify');
  await expect(p.locator('#monthly-total')).toContainText('299');
});
test('Экспорт и импорт через настройки, тема и язык', async ({ app: p }) => {
  await seed(p);
  await p.click('[data-tab=settings]');
  await p.selectOption('#theme-mode', 'dark');
  await p.selectOption('#language-mode', 'en');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#export-data')]);
  await p.setInputFiles('#import-data', {
    name: 'copy.json',
    mimeType: 'application/json',
    buffer: await readFile(await dl.path()),
  });
  await p.click('#dialog-root .confirm');
  await p.click('[data-tab=main]');
  await expect(p.locator('#subscriptions-list article')).toHaveCount(2);
  await p.reload();
  await ready(p);
  await p.click('[data-tab=settings]');
  await expect(p.locator('#theme-mode')).toHaveValue('dark');
  await expect(p.locator('#language-mode')).toHaveValue('en');
});
test('Прерывание транзакции сохраняет предыдущую запись', async ({ app: p }) => {
  await seed(p, 1);
  await p.locator('#subscriptions-list article').click();
  await p.click('#edit-sub');
  await p.fill('#f-price', '399');
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const r = put.apply(this, args);
      if (this.name === 'subscriptions') {
        IDBObjectStore.prototype.put = put;
        r.addEventListener('success', () => r.transaction.abort());
      }
      return r;
    };
  });
  await p.click('#save-sub');
  await p.evaluate(() => writing);
  await p.reload();
  await ready(p);
  await expect(p.locator('#monthly-total')).toContainText('199');
});
test('Перезапуск без сети после сохранения', async ({ app: p, context, browserName, localServer }) => {
  await seed(p, 1);
  await p.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  // Firefox can reject navigation before dispatching a service worker fetch.
  // Stop the actual origin in every engine, plus emulate device offline where supported.
  localServer.close();
  localServer.closeAllConnections();
  if (browserName !== 'firefox') await context.setOffline(true);
  await p.locator('#subscriptions-list article').click();
  await p.click('#edit-sub');
  await p.fill('#f-price', '555');
  await p.click('#save-sub');
  await expect(p.locator('#monthly-total')).toContainText('555');
  await p.reload();
  await ready(p);
  await expect(p.locator('#monthly-total')).toContainText('555');
});
test('Жест и отмена архивации', async ({ app: p }) => {
  await seed(p, 1);
  const card = p.locator('#subscriptions-list article');
  const box = await card.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - 120, y, { steps: 10 });
  await p.mouse.up();
  await p.click('[data-quick=archive]:visible', { timeout: 4000 });
  await p.click('#toast button');
  await expect(card).toHaveCount(1);
});

test('Изменение ручного курса и пересчёт смешанной суммы', async ({ app: p }) => {
  await seed(p);
  await p.evaluate(async () => {
    state.subscriptions[0].currency = 'USD';
    state.subscriptions[0].price = 10;
    await save();
    render();
  });
  for (const [rate, sum] of [
    ['90', '1100'],
    ['95', '1150'],
  ]) {
    await p.click('[data-tab=settings]');
    if ((await p.inputValue('#rate-mode')) === 'manual') await p.click('#manual-rate');
    else await p.selectOption('#rate-mode', 'manual');
    await p.fill('#manual-usd-rate', rate);
    await p.click('#manual-rate-form .confirm');
    await p.click('[data-tab=main]');
    await expect.poll(async () => (await p.innerText('#monthly-total')).replace(/\D/g, '')).toBe(sum);
  }
});
