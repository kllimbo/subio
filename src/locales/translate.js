import { appLanguage, plural } from './language.js';

import en from './en.json';
import ru from './ru.json';
const APP_TRANSLATIONS = Object.fromEntries(Object.keys(ru).map((k) => [ru[k], en[k]]));
function translate(key, params = {}) {
  const text = (appLanguage() === 'en' ? en : ru)[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
}
const APP_TRANSLATIONS_REVERSE = Object.fromEntries(
  Object.entries(APP_TRANSLATIONS).map(([ru, en]) => [en, ru]),
);
const originalUiText = new WeakMap(),
  originalUiAttributes = new WeakMap();

function translateText(value, language = appLanguage()) {
  const text = String(value ?? ''),
    trimmed = text.trim();
  if (!trimmed) return text;
  let translated =
    language === 'en' ? APP_TRANSLATIONS[trimmed] || '' : APP_TRANSLATIONS_REVERSE[trimmed] || '';
  if (!translated && language === 'en') {
    let match;
    if ((match = trimmed.match(/^(\d+)\s+(?:подписка|подписки|подписок)$/)))
      translated = `${match[1]} ${Number(match[1]) === 1 ? 'subscription' : 'subscriptions'}`;
    else if ((match = trimmed.match(/^(\d+) встроенных · (\d+) добавлено вами$/)))
      translated = `${match[1]} built in · ${match[2]} added by you`;
    else if ((match = trimmed.match(/^Пробный период до:\s*(.+)$/)))
      translated = `Trial ends: ${match[1]}`;
    else if ((match = trimmed.match(/^Действует до:\s*(.+)$/))) translated = `Active until: ${match[1]}`;
    else if ((match = trimmed.match(/^Действовала до:\s*(.+)$/)))
      translated = `Was active until: ${match[1]}`;
    else if ((match = trimmed.match(/^Следующее продление:\s*(.+)$/)))
      translated = `Next renewal: ${match[1]}`;
    else if ((match = trimmed.match(/^Завершена ·\s*(.+)$/))) translated = `Completed · ${match[1]}`;
    else if ((match = trimmed.match(/^дата прошла на (\d+) (день|дня|дней) · (.+)$/)))
      translated = `overdue by ${match[1]} ${Number(match[1]) === 1 ? 'day' : 'days'} · ${match[3]}`;
    else if ((match = trimmed.match(/^раз в (\d+) дн\.$/))) translated = `every ${match[1]} days`;
    else if ((match = trimmed.match(/^Каждые (\d+) дней$/))) translated = `Every ${match[1]} days`;
    else if ((match = trimmed.match(/^за (\d+) дн\.$/)))
      translated = `${match[1]} day${Number(match[1]) === 1 ? '' : 's'} before`;
    else if (
      (match = trimmed.match(/^«(.+)» исчезнет из подсказок\. Уже созданные подписки останутся\.$/))
    )
      translated = `“${match[1]}” will no longer appear in suggestions. Existing subscriptions will stay.`;
    else if (
      (match = trimmed.match(
        /^Будет импортировано подписок: (\d+)\. Текущий список заменится данными из копии\.$/,
      ))
    )
      translated = `${match[1]} subscriptions will be imported. Your current list will be replaced with the backup.`;
    else if ((match = trimmed.match(/^Изменить (.+)$/))) translated = `Edit ${match[1]}`;
    else if ((match = trimmed.match(/^Удалить (.+)$/))) translated = `Delete ${match[1]}`;
  }
  if (!translated && language === 'ru') {
    let match;
    if ((match = trimmed.match(/^(\d+) (?:subscription|subscriptions)$/)))
      translated = `${match[1]} ${plural(Number(match[1]), ['подписка', 'подписки', 'подписок'])}`;
    else if ((match = trimmed.match(/^(\d+) built in · (\d+) added by you$/)))
      translated = `${match[1]} встроенных · ${match[2]} добавлено вами`;
    else if ((match = trimmed.match(/^Trial ends:\s*(.+)$/)))
      translated = `Пробный период до: ${match[1]}`;
    else if ((match = trimmed.match(/^Active until:\s*(.+)$/))) translated = `Действует до: ${match[1]}`;
    else if ((match = trimmed.match(/^Was active until:\s*(.+)$/)))
      translated = `Действовала до: ${match[1]}`;
    else if ((match = trimmed.match(/^Next renewal:\s*(.+)$/)))
      translated = `Следующее продление: ${match[1]}`;
    else if ((match = trimmed.match(/^Completed ·\s*(.+)$/))) translated = `Завершена · ${match[1]}`;
    else if ((match = trimmed.match(/^overdue by (\d+) (day|days) · (.+)$/)))
      translated = `дата прошла на ${match[1]} ${plural(Number(match[1]), ['день', 'дня', 'дней'])} · ${match[3]}`;
    else if ((match = trimmed.match(/^every (\d+) days$/))) translated = `раз в ${match[1]} дн.`;
    else if ((match = trimmed.match(/^Every (\d+) days$/))) translated = `Каждые ${match[1]} дней`;
    else if ((match = trimmed.match(/^(\d+) days? before$/))) translated = `за ${match[1]} дн.`;
    else if (
      (match = trimmed.match(
        /^“(.+)” will no longer appear in suggestions\. Existing subscriptions will stay\.$/,
      ))
    )
      translated = `«${match[1]}» исчезнет из подсказок. Уже созданные подписки останутся.`;
    else if (
      (match = trimmed.match(
        /^(\d+) subscriptions will be imported\. Your current list will be replaced with the backup\.$/,
      ))
    )
      translated = `Будет импортировано подписок: ${match[1]}. Текущий список заменится данными из копии.`;
    else if ((match = trimmed.match(/^Edit (.+)$/))) translated = `Изменить ${match[1]}`;
    else if ((match = trimmed.match(/^Delete (.+)$/))) translated = `Удалить ${match[1]}`;
  }
  if (!translated) return text;
  const start = text.indexOf(trimmed),
    end = start + trimmed.length;
  return text.slice(0, start) + translated + text.slice(end);
}

function translateSubtree(root = document.body) {
  const skip =
    '.card-title,.card-comment,.detail-brand h2,.trash-info,.detail-comment,.dialog [data-user-text],.detail-link,.catalog-service-copy b,.suggestion b,.archive-match b,.reminder-item-name,#rate-note,#settings-rate';
  const visitText = (node) => {
    const parent = node.parentElement;
    if (parent?.closest(skip)) return;
    if (!originalUiText.has(node)) originalUiText.set(node, node.nodeValue);
    node.nodeValue = translateText(originalUiText.get(node));
  };
  if (root.nodeType === Node.TEXT_NODE) visitText(root);
  else if (root.nodeType === Node.ELEMENT_NODE || root === document) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) visitText(walker.currentNode);
  }
  const elements =
    root === document
      ? [document.documentElement, ...document.querySelectorAll('[placeholder],[title],[aria-label]')]
      : [
          ...(root.nodeType === Node.ELEMENT_NODE ? [root] : []),
          ...(root.querySelectorAll?.('[placeholder],[title],[aria-label]') || []),
        ];
  elements.forEach((el) => {
    let originals = originalUiAttributes.get(el);
    if (!originals) {
      originals = {};
      originalUiAttributes.set(el, originals);
    }
    for (const attr of ['placeholder', 'title', 'aria-label']) {
      if (el.hasAttribute(attr)) {
        if (!(attr in originals)) originals[attr] = el.getAttribute(attr);
        el.setAttribute(attr, translateText(originals[attr]));
      }
    }
  });
}

function applyAppLanguage() {
  const lang = appLanguage();
  document.documentElement.lang = lang;
  document.title = lang === 'ru' ? 'Subio — личный учёт подписок' : 'Subio — subscription tracker';
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'Subio');
  translateSubtree(document.body);
}

export { translate, translateText, translateSubtree, applyAppLanguage };
