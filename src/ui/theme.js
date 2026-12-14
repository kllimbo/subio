import { model } from '../core/state.js';

const systemThemeQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
const applyTheme = () => {
  const dark =
    model.preferences.theme === 'dark' ||
    (model.preferences.theme === 'system' && !!systemThemeQuery?.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#0b1219' : '#eef3f8');
};
const onSystemThemeChange = () => {
  if (model.preferences.theme === 'system') applyTheme();
};
systemThemeQuery?.addEventListener?.('change', onSystemThemeChange);
if (systemThemeQuery && !systemThemeQuery.addEventListener)
  systemThemeQuery.addListener(onSystemThemeChange);

export { applyTheme };
