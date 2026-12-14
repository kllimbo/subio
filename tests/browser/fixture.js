import { test as base, expect } from '@playwright/test';
import { fixture } from '../helpers/server.cjs';
import { once } from 'node:events';
export const test = base.extend({
  localServer: [
    async ({ browserName: _engine }, use) => {
      const server = fixture(false);
      if (!server.listening) await once(server, 'listening');
      try {
        await use(server);
      } finally {
        server.closeAllConnections();
        server.close();
      }
    },
    { scope: 'test' },
  ],
  app: async ({ page, context, localServer }, use) => {
    const origin = 'http://127.0.0.1:' + localServer.address().port;
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await page.clock.setFixedTime(new Date('2027-01-15T10:00:00Z'));
    expect((await page.goto(origin)).ok()).toBeTruthy();
    await ready(page);
    await use(page);
    expect(errors).toEqual([]);
  },
});
export async function ready(page) {
  await page.waitForFunction(() => !!window.subioReady);
  await page.evaluate(() => window.subioReady);
}
export async function seed(page, count = 2) {
  await page.evaluate(async (count) => {
    state.subscriptions = Array.from({ length: count }, (_, i) => ({
      name: i === 0 ? 'Spotify' : i === 1 ? 'Netflix' : 'Demo ' + i,
      id: 'a' + i,
      price: 199 + i,
      currency: 'RUB',
      period: 'month',
      next: iso((i % 30) + 2),
      auto: false,
      alerts: [],
      status: 'active',
    }));
    state.dismissedRemindersDate = iso();
    await save();
    render();
  }, count);
}
export { expect };
