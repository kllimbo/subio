import { test, expect, ready } from './fixture.js';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
for (const size of [10, 50, 100, 500, 1000, 5000]) {
  test('Нагрузка ' + size, async ({ app: p }, info) => {
    test.setTimeout(300000);
    p.setDefaultTimeout(90000);
    const data = await p.evaluate(async (n) => {
      const start = performance.now();
      state.showIcons = false;
      state.subscriptions = Array.from({ length: n }, (_, i) => ({
        name: 'Demo ' + i,
        id: 'r' + i,
        price: i + 1,
        currency: 'RUB',
        period: 'month',
        next: iso((i % 28) + 1),
        auto: false,
        alerts: [],
        status: 'active',
      }));
      await save();
      const saved = performance.now();
      const total = state.subscriptions.reduce((a, s) => a + monthlyEquivalent(s), 0);
      const calculated = performance.now();
      render();
      const rows = document.querySelectorAll('#subscriptions-list article').length;
      const rendered = performance.now();
      return {
        size: n,
        rows,
        total,
        save: saved - start,
        calculation: calculated - saved,
        render: rendered - calculated,
      };
    }, size);
    expect(data.rows).toBe(size);
    expect(data.total).toBe((size * (size + 1)) / 2);
    const time = async (key, action) => {
      const start = performance.now();
      await action();
      data[key] = Math.round(performance.now() - start);
    };
    const rows = p.locator('#subscriptions-list article');
    await time('startup', async () => {
      await p.reload({ timeout: 90000 });
      await ready(p);
      await expect(rows).toHaveCount(size, { timeout: 60000 });
    });
    await p.click('#search-toggle');
    await time('search', async () => {
      await p.fill('#search-input', 'Demo ' + (size - 1));
      await expect(rows).toHaveCount(1);
    });
    await p.fill('#search-input', '');
    await expect(rows).toHaveCount(size, { timeout: 60000 });
    await p.click('#sort-button');
    await time('sort', async () => {
      await p.click('[data-choice=expensive]');
      await expect(rows.first()).toContainText('Demo ' + (size - 1), { timeout: 60000 });
    });
    await p.evaluate(async () => {
      state.subscriptions = state.subscriptions.map((s) => ({ ...s, archived: true }));
      await save();
      render();
    });
    await time('archive', async () => {
      await p.click('[data-tab=archive]');
      await expect(p.locator('#archive-list article')).toHaveCount(size, { timeout: 60000 });
    });
    Object.assign(
      data,
      await p.evaluate(async () => ({
        storage: (await navigator.storage.estimate()).usage,
        heap: performance.memory?.usedJSHeapSize,
      })),
    );
    const session = await p.context().newCDPSession(p);
    data.heap = (await session.send('Runtime.getHeapUsage')).usedSize;
    await session.detach();
    const body = JSON.stringify(data, null, 2);
    writeFileSync(join(process.env.SUBIO_RUN || 'reports/browser', 'load-' + size + '.json'), body);
    await info.attach('Измерения', { body, contentType: 'application/json' });
    console.log(body);
  });
}
