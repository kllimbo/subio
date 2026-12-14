import { defineConfig } from '@playwright/test';
import path from 'node:path';
const folder = process.env.SUBIO_RUN || 'reports/browser';
const engines = ['chromium', 'firefox', 'webkit'];
export default defineConfig({
  testDir: './browser',
  timeout: 45000,
  expect: { timeout: 7500 },
  workers: 2,
  forbidOnly: true,
  outputDir: path.resolve(folder, 'artifacts'),
  reporter: [
    ['list'],
    ['json', { outputFile: path.resolve(folder, 'browser.json') }],
    ['html', { open: 'never', outputFolder: path.resolve(folder, 'details') }],
  ],
  snapshotPathTemplate: '{testDir}/../baselines/{platform}/{arg}{ext}',
  updateSnapshots: 'none',
  use: {
    locale: 'ru-RU',
    viewport: { width: 390, height: 844 },
    timezoneId: 'Europe/Moscow',
    colorScheme: 'light',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: engines.map((browserName) => ({
    name: browserName,
    use: {
      browserName,
      ...(browserName === 'firefox'
        ? { launchOptions: { firefoxUserPrefs: { 'network.proxy.type': 0 } } }
        : {}),
      ...(browserName === 'chromium' ? { channel: process.env.CHROME_CHANNEL || 'chrome' } : {}),
    },
    testIgnore: browserName === 'chromium' ? [] : [/visual.spec/, /load.spec/],
  })),
});
