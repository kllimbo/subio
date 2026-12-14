import { reportError } from '../core/errors.js';
import { model } from '../core/state.js';
import { isVisible, subscriptionDate, daysUntil, iso } from '../subscriptions/dates.js';
import { needsInterval } from '../subscriptions/validation.js';
import { appLanguage, money, dueSummaryText } from '../locales/format.js';
import { NOTIFIED_KEY_PREFIX } from '../core/config.js';
import { subscriptionName } from '../catalog/services.js';
import { translate, translateSubtree } from '../locales/translate.js';
import { $, esc } from '../ui/dom.js';
import { svgIcon } from '../ui/icons.js';
import { bindOpen } from '../ui/cards.js';
import { save } from '../storage/persistence.js';

function getDueReminders() {
  if (model.device.notificationsEnabled === false) return [];
  return model.user.subscriptions
    .filter((s) => isVisible(s) && s.status !== 'done' && (s.status !== 'active' || !needsInterval(s)))
    .map((s) => {
      const date = subscriptionDate(s),
        days = daysUntil(date);
      const alerts = Array.isArray(s.alerts) ? s.alerts : [];
      const overdue = s.status === 'active' && days < 0;
      const matchesAlert = days >= 0 && alerts.includes(days);
      return overdue || matchesAlert ? { sub: s, date, days, overdue } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.days - b.days);
}

function reminderText(s, when, en = appLanguage() === 'en') {
  if (s.status === 'trial') return en ? 'Trial ends ' + when : 'Пробный период заканчивается ' + when;
  if (s.status === 'cancelled') return en ? 'Access ends ' + when : 'Доступ заканчивается ' + when;
  const label = s.period === 'once' ? (en ? 'Payment' : 'Платёж') : en ? 'Renewal' : 'Продление';
  return label + ' ' + when + ' · ' + money(s.price, s.currency);
}

function sendBrowserNotifications(items) {
  if (!['ready', 'error'].includes(window.SubioOneSignalStatus)) return;
  if (window.SubioOneSignal?.User?.PushSubscription?.optedIn) return;
  if (
    !items.length ||
    model.device.notificationsEnabled === false ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  )
    return;
  const today = iso(0);
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(NOTIFIED_KEY_PREFIX) && key < NOTIFIED_KEY_PREFIX + iso(-7))
        localStorage.removeItem(key);
    }
  } catch (error) {
    reportError('services/reminders', error);
  }
  const storageKey = NOTIFIED_KEY_PREFIX + today;
  let sent;
  try {
    sent = JSON.parse(localStorage.getItem(storageKey) || '[]');
  } catch {
    sent = [];
  }
  const sentSet = new Set(Array.isArray(sent) ? sent : []);
  let updated = false;
  for (const item of items) {
    const key = `${item.sub.id}:${item.date}:${item.days}`;
    if (sentSet.has(key)) continue;
    sentSet.add(key);
    updated = true;
    const name = subscriptionName(item.sub);
    const when = dueSummaryText(item.days, item.date);
    const title = model.device.privatePush
      ? 'Subio'
      : appLanguage() === 'en'
        ? `Subscription: ${name}`
        : `Подписка: ${name}`;
    const body = model.device.privatePush
      ? translate('check_upcoming_events_in_the_app')
      : reminderText(item.sub, when);
    try {
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, { body, icon: './icons/subio-192.png', tag: key }))
          .catch((error) => reportError('notification-display', error));
      } else {
        new Notification(title, { body, icon: './icons/subio-192.png', tag: key });
      }
    } catch (error) {
      reportError('services/reminders', error);
    }
  }
  if (updated) {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...sentSet]));
    } catch (error) {
      reportError('services/reminders', error);
    }
  }
}

function renderReminders() {
  const host = $('#reminders-banner');
  if (!host) return;
  const items = getDueReminders();
  sendBrowserNotifications(items);
  if (!items.length || model.device.dismissedRemindersDate === iso(0)) {
    host.classList.add('hidden');
    host.innerHTML = '';
    return;
  }
  const rows = items
    .slice(0, 3)
    .map(({ sub, date, days, overdue }) => {
      const when = dueSummaryText(days, date);
      const label = reminderText(sub, when);
      return `<button type="button" class="reminder-item${overdue ? ' is-overdue' : ''}" data-open="${esc(sub.id)}"><span class="reminder-item-name">${esc(subscriptionName(sub))}</span><span class="reminder-item-meta">${esc(label)}</span></button>`;
    })
    .join('');
  host.innerHTML = `<div class="reminders-head"><span class="reminders-title">${svgIcon('bell')}<span>Напоминания</span></span><button type="button" class="plain-button" id="dismiss-reminders">Скрыть</button></div><div class="reminders-list">${rows}</div>`;
  host.classList.remove('hidden');
  bindOpen(host);
  $('#dismiss-reminders').onclick = () => {
    model.device.dismissedRemindersDate = iso(0);
    save();
    renderReminders();
  };
  translateSubtree(host);
}

export { reminderText, renderReminders };
