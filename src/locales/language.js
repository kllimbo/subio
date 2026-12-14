import { model } from '../core/state.js';
const appLanguage = () =>
  model.preferences?.language === 'ru' || model.preferences?.language === 'en'
    ? model.preferences.language
    : /^ru(?:-|$)/i.test(navigator.language || '')
      ? 'ru'
      : 'en';
const appLocale = () => (appLanguage() === 'ru' ? 'ru-RU' : 'en-US');
function plural(n, forms) {
  let n10 = n % 10,
    n100 = n % 100;
  return n100 >= 11 && n100 <= 14
    ? forms[2]
    : n10 === 1
      ? forms[0]
      : n10 >= 2 && n10 <= 4
        ? forms[1]
        : forms[2];
}

export { appLanguage, appLocale, plural };
