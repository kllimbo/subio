import { test, expect, seed, ready } from './fixture.js';
function netlify(html) {
  const comment =
    '<!-- This site is hosted on Netlify. Anyone can build and deploy a site\n     like this one for free: https://netlify.new/?utm_campaign=loops&utm_source=ai-legible&utm_medium=owned&utm_content=comment&utm_id=12345678-0000-0000-0000-000000000000\n     Netlify hosting facts for this site: static/SSR served via Netlify Edge. -->\n';
  const badge =
    '<script async src="/.netlify/scripts/hud?variant=public" data-nf-variant="public" data-netlify-site-id="12345678-0000-0000-0000-000000000000" data-app-host="app.netlify.com" data-account-tier="free"></script>\n';
  return html.replace('  <meta name="viewport"', comment + '  <meta name="viewport"') + badge;
}
for (const mode of ['host', 'manual', 'online', 'timer']) {
  test(
    'Установка и сохранность данных · ' + mode,
    async ({ page: p, context, localServer: server, browserName }) => {
      const origin = 'http://127.0.0.1:' + server.address().port;
      let broken = mode !== 'host';
      server.transform = (file, bytes) =>
        file === 'index.html'
          ? netlify(
              bytes.toString().replace('</head>', broken ? '<!-- foreign -->\n</head>' : '</head>'),
            )
          : bytes;
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        return url.origin === origin && !url.pathname.startsWith('/.netlify/')
          ? route.continue()
          : route.abort();
      });
      await p.goto(origin);
      await ready(p);
      await seed(p, 1);
      await p.evaluate(() => {
        localStorage.setItem(PUSH_DEVICE_KEY, 'device-fixture');
        localStorage.setItem('subio-push-secret-v2', 'fixture-only');
      });
      await p.click('[data-tab=settings]');
      await p.click('#offline-open');
      const panel = p.locator('#offline-panel');
      if (broken) {
        await expect(panel).toHaveAttribute('data-state', 'failed');
        expect(await p.evaluate(() => !!navigator.serviceWorker.controller)).toBe(false);
        await expect(p.locator('#offline-retry')).toBeVisible();
        if (mode === 'online') {
          await context.setOffline(true);
          await expect(panel).toHaveAttribute('data-state', 'offline');
        }
        broken = false;
        if (mode === 'manual') await p.click('#offline-retry');
        if (mode === 'online') await context.setOffline(false);
      }
      await expect(panel).toHaveAttribute('data-state', 'ready', { timeout: 22000 });
      await expect(p.locator('#offline-retry')).toBeHidden();
      await p.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
      if (mode === 'host') {
        await p.evaluate(async () => {
          const bucket = await caches.open(
            (await caches.keys()).find((k) => k.startsWith('subscriptions-shell-')),
          );
          await bucket.delete(new URL('app-icon.svg', location.href).href);
          window.dispatchEvent(new Event('online'));
        });
        await expect
          .poll(() =>
            p.evaluate(async () => !!(await caches.match(new URL('app-icon.svg', location.href).href))),
          )
          .toBe(true);
      }
      server.close();
      server.closeAllConnections();
      if (browserName !== 'firefox') await context.setOffline(true);
      await p.reload();
      await ready(p);
      expect(
        await p.evaluate(() => [
          state.subscriptions[0].name,
          localStorage.getItem(PUSH_DEVICE_KEY),
          localStorage.getItem('subio-push-secret-v2'),
          !!document.querySelector('script[data-nf-variant]'),
        ]),
      ).toEqual(['Spotify', 'device-fixture', 'fixture-only', true]);
    },
  );
}
