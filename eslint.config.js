import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
export default [
  { ignores: ['dist/**', '.test-dist/**', 'node_modules/**', '.local-history/**', 'reports/**'] },
  js.configs.recommended,
  {
    files: ['tests/**/*.{js,mjs,cjs}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...Object.fromEntries(
          'state writing writeCount iso render monthlyEquivalent validInterval catchUpDate buildPushReminderJobs pushReminderScheduledCount DAY save localIconPath catalogEntries syncPushReminders localDatabase changeRecord openDetail STORAGE_KEY PUSH_DEVICE_KEY pushSyncTimer pushPartial'
            .split(' ')
            .map((k) => [k, 'readonly']),
        ),
      },
    },
  },
  {
    files: ['**/*.{js,cjs,mjs}'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-unused-vars': ['error', { caughtErrors: 'none', argsIgnorePattern: '^_' }] },
  },
  {
    files: ['src/**/*.js'],
    languageOptions: {
      globals: { ...globals.browser, __BUILD_ID__: 'readonly', __VERSION__: 'readonly' },
    },
  },
  { files: ['src/service-worker.js'], languageOptions: { globals: globals.serviceworker } },
  ...tseslint.configs.recommended.map((c) => ({ ...c, files: ['**/*.ts'] })),
];
