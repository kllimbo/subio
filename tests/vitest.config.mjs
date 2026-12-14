import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,js}'],
      exclude: ['src/core/types.ts'],
      reporter: ['text-summary', 'html', 'json-summary'],
      reportsDirectory: process.env.SUBIO_RUN ? process.env.SUBIO_RUN + '/coverage' : 'reports/coverage',
    },
  },
});
