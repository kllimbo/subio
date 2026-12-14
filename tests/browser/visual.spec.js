import { test, expect, seed } from './fixture.js';
for (const language of ['ru', 'en'])
  for (const theme of ['light', 'dark']) {
    test('Экраны ' + language + ' ' + theme, async ({ app: p }) => {
      test.setTimeout(30000);
      await seed(p);
      const shot = async (name) => {
        await p.evaluate(() => document.fonts.ready.then(() => true));
        await expect(p).toHaveScreenshot(language + '-' + theme + '-' + name + '.png', {
          animations: 'disabled',
          caret: 'hide',
          maxDiffPixels: 12,
          threshold: 0.15,
          mask: [p.locator('#release-version')],
        });
      };
      await p.click('[data-tab=settings]');
      await p.selectOption('#language-mode', language);
      await p.selectOption('#theme-mode', theme);
      await shot('settings');
      await p.click('[data-tab=main]');
      await shot('main');
      await p.click('#search-toggle');
      await p.fill('#search-input', 'Spotify');
      await expect(p.locator('#subscriptions-list article')).toHaveCount(1);
      await shot('search');
      await p.click('#search-toggle');
      await p.click('#more-filters');
      await shot('filters');
      await p.click('[data-choice=all]');
      await p.click('#add-button');
      await shot('create');
      await p.click('#cancel-form');
      const first = () => p.locator('#subscriptions-list article').first().click();
      await first();
      await shot('detail');
      await p.click('#edit-sub');
      await shot('edit');
      await p.click('#cancel-form');
      await p.click('#archive-sub', { timeout: 3500 });
      await first();
      await p.click('#delete-sub');
      await shot('dialog');
      await p.click('.dialog .confirm');
      await p.click('[data-tab=archive]');
      await shot('archive');
      await p.click('#archive-trash');
      await shot('trash');
    });
  }
