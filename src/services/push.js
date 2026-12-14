import { maxJobs, maxBytes, graceMs } from '../../config/push.js';
import { reportError } from '../core/errors.js';
import { PUSH_SECRET_KEY, PUSH_ACK_KEY, PUSH_DEVICE_KEY, DAY, PUSH_SYNC_URL } from '../core/config.js';
import { model, syncStatus, persistence } from '../core/state.js';
import { needsInterval } from '../subscriptions/validation.js';
import { subscriptionDate, isValidDateKey, iso, advanceDate } from '../subscriptions/dates.js';
import { subscriptionName } from '../catalog/services.js';
import { reminderText, renderReminders } from './reminders.js';
import { plural, appLanguage } from '../locales/format.js';
import { $ } from '../ui/dom.js';
import { translate, translateText, translateSubtree } from '../locales/translate.js';
import { toast, retryNotice } from '../ui/dialogs.js';
import { save } from '../storage/persistence.js';

let pushSyncTimer,
  syncQueue = Promise.resolve(),
  retryDelay = 5000;
const hex = (bytes) => Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('');
function deviceSecret() {
  let secret = localStorage.getItem(PUSH_SECRET_KEY);
  if (!secret) {
    secret = hex(crypto.getRandomValues(new Uint8Array(32)));
    localStorage.setItem(PUSH_SECRET_KEY, secret);
  }
  return secret;
}
let lastPushSyncPayload = '';
function scheduleInputs(data) {
  if (data.notificationsEnabled === false) return 'disabled';
  return JSON.stringify([
    data.language,
    data.privatePush,
    data.subscriptions.map((s) => [
      s.id,
      s.status,
      s.archived,
      s.name,
      s.catalogId,
      s.catalogNameLocalized,
      s.price,
      s.currency,
      s.next,
      s.endDate,
      s.trialEnd,
      s.alerts,
      s.period,
      s.auto,
      s.billingDay,
      s.interval,
    ]),
    data.customCatalog?.map((c) => [c.id, c.name]),
  ]);
}
function unconfirmed() {
  try {
    return (
      !!model.device.pushRevision && localStorage.getItem(PUSH_ACK_KEY) !== model.device.pushRevision
    );
  } catch {
    return false;
  }
}
function acknowledge(revision) {
  // A response for a previous edit cannot confirm a later offline edit.
  if (revision !== model.device.pushRevision) return;
  if (revision) {
    try {
      localStorage.setItem(PUSH_ACK_KEY, revision);
    } catch (error) {
      reportError('services/push', error);
    }
  }
  syncStatus.pendingWarning = false;
  syncStatus.pushReminderSyncError = false;
  updateNotificationsNote();
}
function getPushDeviceId() {
  try {
    let id = localStorage.getItem(PUSH_DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(PUSH_DEVICE_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

function buildPushReminderJobs() {
  const privateMode = model.device.privatePush === true;
  const jobs = [],
    now = Date.now(),
    limit = now + 366 * DAY;
  for (const sub of model.user.subscriptions) {
    if (
      sub.archived ||
      !['active', 'trial', 'cancelled'].includes(sub.status) ||
      (sub.status === 'active' && needsInterval(sub))
    )
      continue;
    let date = subscriptionDate(sub);
    if (!isValidDateKey(date)) continue;
    const alerts = [
      ...new Set((Array.isArray(sub.alerts) ? sub.alerts : []).filter((n) => [0, 1, 2].includes(n))),
    ];
    if (!alerts.length) continue;
    const recurring = sub.status === 'active' && sub.auto === true && sub.period !== 'once';
    let guard = 0;
    while (guard++ < 1100) {
      const eventTime = new Date(`${date}T12:00:00`).getTime();
      if (!Number.isFinite(eventTime) || eventTime > limit + 3 * DAY) break;
      if (date >= iso(0)) {
        for (const alert of alerts) {
          const localReminder = new Date(`${date}T09:00:00`);
          localReminder.setDate(localReminder.getDate() - alert);
          localReminder.setHours(9, 0, 0, 0);
          const dueAt = localReminder.getTime();
          if (dueAt < now - graceMs || dueAt > limit) continue;
          const whenEn = alert === 0 ? 'today' : `in ${alert} ${alert === 1 ? 'day' : 'days'}`;
          const service = subscriptionName(sub);
          const [title, titleEn] =
            sub.status === 'trial'
              ? ['Заканчивается пробный период', 'Trial ending']
              : sub.status === 'cancelled'
                ? ['Заканчивается доступ', 'Access ending']
                : sub.period === 'once'
                  ? ['Разовый платёж', 'One-time payment']
                  : ['Скоро списание за подписку', 'Subscription renewal'];
          const body =
            service +
            ': ' +
            reminderText(
              sub,
              alert === 0 ? 'сегодня' : `через ${alert} ${plural(alert, ['день', 'дня', 'дней'])}`,
              false,
            );
          const bodyEn = service + ': ' + reminderText(sub, whenEn, true);
          const text = privateMode
            ? {
                title: 'Subio',
                titleEn: 'Subio',
                body: 'Проверьте предстоящие события в приложении',
                bodyEn: 'Check upcoming events in the app',
              }
            : { title, titleEn, body: body.slice(0, 240), bodyEn: bodyEn.slice(0, 240) };
          jobs.push({
            id: `v2:${sub.id}:${date}:${alert}`,
            dueAt: new Date(dueAt).toISOString(),
            ...text,
            url: location.origin + '/',
          });
        }
      }
      if (!recurring) break;
      const next = advanceDate(date, sub);
      if (next === date || !isValidDateKey(next)) break;
      date = next;
    }
    if (jobs.length > maxJobs * 2) {
      jobs.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
      jobs.length = maxJobs + 1;
    }
  }
  return jobs.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

function syncPushReminders(oneSignal = window.SubioOneSignal) {
  syncQueue = syncQueue.catch(() => undefined).then(() => syncCurrentSchedule(oneSignal));
  return syncQueue;
}

async function syncCurrentSchedule(oneSignal) {
  if (!persistence.ready || persistence.storageBlocked) return false;
  await persistence.writing;
  if (persistence.refreshQueued) return false;
  if (!navigator.onLine) {
    if (unconfirmed()) {
      syncStatus.pendingWarning = true;
      updateNotificationsNote();
    }
    return false;
  }
  const subscription = oneSignal?.User?.PushSubscription;
  const enabled = model.device.notificationsEnabled !== false;
  const revision = model.device.pushRevision;
  // An uninitialized SDK is never a request to erase a schedule.
  if (enabled && (!subscription?.optedIn || !subscription.id)) {
    if (unconfirmed()) {
      syncStatus.pendingWarning = true;
      updateNotificationsNote();
    }
    return false;
  }
  if (!enabled && !localStorage.getItem(PUSH_DEVICE_KEY)) return true;
  const deviceId = getPushDeviceId();
  if (!deviceId) throw Error('Storage unavailable');
  const secret = deviceSecret();
  const jobs = enabled ? buildPushReminderJobs() : [];
  const payload = {
    deviceId,
    enabled,
    subscriptionId: subscription?.id || null,
    userId: oneSignal?.User?.onesignalId || null,
    jobs: [],
  };
  if (subscription?.token) {
    payload.tokenHash = hex(
      new Uint8Array(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(subscription.token)),
      ),
    );
  }
  if (revision !== model.device.pushRevision) return false;
  const encoder = new TextEncoder();
  let bytes = encoder.encode(JSON.stringify(payload)).length;
  for (const job of jobs) {
    bytes += encoder.encode(JSON.stringify(job)).length + 1;
    if (bytes > maxBytes - 1000 || payload.jobs.length >= maxJobs) break;
    payload.jobs.push(job);
  }
  syncStatus.pushPartial = jobs.length > payload.jobs.length;
  const serialized = JSON.stringify(payload);
  if (serialized === lastPushSyncPayload) {
    acknowledge(revision);
    return true;
  }
  try {
    const response = await fetch(PUSH_SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + secret },
      signal: AbortSignal.timeout(15000),
      body: serialized,
      credentials: 'same-origin',
    });
    if (!response.ok) throw new Error(`Push schedule sync failed (${response.status})`);
    const result = await response.json();
    if (
      result?.ok !== true ||
      !Number.isInteger(result.scheduled) ||
      result.scheduled !== payload.jobs.length
    )
      throw new Error('Push schedule response was invalid');
    lastPushSyncPayload = serialized;
    try {
      localStorage.setItem('subio-last-push-sync', String(Date.now()));
    } catch (error) {
      reportError('services/push', error);
    }
    retryDelay = 5000;
    syncStatus.pushReminderScheduledCount = result.scheduled;
    acknowledge(revision);
    return true;
  } catch (error) {
    lastPushSyncPayload = '';
    schedulePushSync(retryDelay);
    retryDelay = Math.min(retryDelay * 2, 300000);
    syncStatus.pushReminderSyncError = true;
    syncStatus.pushReminderScheduledCount = null;
    updateNotificationsNote();
    throw error;
  }
}

function schedulePushSync(delay = 1800) {
  clearTimeout(pushSyncTimer);
  pushSyncTimer = setTimeout(
    () => {
      if (persistence.storageBlocked) return;
      syncPushReminders().catch((error) => reportError('push-sync', error));
    },
    typeof delay === 'number' ? delay : 1800,
  );
}

function waitForPushSubscription(oneSignal, timeout = 18000) {
  const subscription = oneSignal?.User?.PushSubscription;
  if (subscription?.optedIn && subscription.id) return Promise.resolve(subscription.id);
  return new Promise((resolve) => {
    const finish = (id) => {
      clearTimeout(timer);
      subscription?.removeEventListener('change', changed);
      resolve(id || null);
    };
    const changed = (event) => {
      const current = event.current || {};
      if (current.optedIn && current.id) finish(current.id);
    };
    const timer = setTimeout(() => finish(null), timeout);
    subscription?.addEventListener('change', changed);
    if (subscription?.optedIn && subscription.id) finish(subscription.id);
  });
}

function updateNotificationsNote() {
  const el = $('#notifications-note');
  if (!el) return;
  const warning = $('#sync-warning');
  const pending = syncStatus.pushReminderSyncError || syncStatus.pendingWarning;
  warning.classList.toggle('hidden', !pending);
  warning.textContent = pending ? translate('reminders_are_out_of_sync_previous_notifications_may') : '';
  const enableButton = $('#enable-push-button');
  const isSubscribed = !!window.SubioOneSignal?.User?.PushSubscription?.optedIn;
  const permissionDenied = 'Notification' in window && Notification.permission === 'denied';
  if (enableButton) {
    enableButton.classList.toggle('hidden', isSubscribed || permissionDenied);
    enableButton.disabled = !window.SubioOneSignal && !window.SubioOneSignalError;
    enableButton.textContent = translateText(
      window.SubioOneSignal || window.SubioOneSignalError
        ? 'Подключить push-уведомления'
        : 'Подключаем push…',
    );
  }
  if (pending) {
    el.textContent = warning.textContent;
  } else if (window.SubioOneSignalError) {
    const error = String(window.SubioOneSignalError).toLowerCase();
    if (error.includes('app not configured for web push'))
      el.textContent = 'В OneSignal не включена веб-платформа для этого сайта';
    else if (
      error.includes('serviceworker') ||
      error.includes('service worker') ||
      error.includes('scope')
    )
      el.textContent =
        'OneSignal не нашёл service worker. Проверьте файл /push/onesignal/OneSignalSDKWorker.js';
    else if (['offline', 'sdk-load-failed', 'sdk-timeout'].includes(error))
      el.textContent = translate('notifications_unavailable_retrying_automatically');
    else el.textContent = 'Служба уведомлений не запустилась. Обновите страницу и попробуйте ещё раз';
  } else if (!window.SubioOneSignal) {
    el.textContent = 'Подключаем службу уведомлений…';
  } else if (model.device.notificationsEnabled === false) {
    el.textContent = 'Напоминания выключены';
  } else if (isSubscribed && syncStatus.pushPartial && syncStatus.pushReminderScheduledCount) {
    el.textContent =
      appLanguage() === 'en'
        ? 'Only the next ' +
          syncStatus.pushReminderScheduledCount +
          ' reminders are queued. Reopen regularly.'
        : 'В очереди только ближайшие ' +
          syncStatus.pushReminderScheduledCount +
          ' напоминаний. Периодически открывайте приложение.';
  } else if (isSubscribed && syncStatus.pushReminderScheduledCount === null) {
    el.textContent = translate('push_enabled_checking_schedule');
  } else if (isSubscribed && syncStatus.pushReminderScheduledCount === 0) {
    el.textContent = translate('push_enabled_but_no_upcoming_reminders_are_queued');
  } else if (isSubscribed) {
    el.textContent =
      appLanguage() === 'en'
        ? `Push reminders enabled · sends at 09:00 · queued: ${syncStatus.pushReminderScheduledCount}`
        : `Push-напоминания включены · отправка в 09:00 · в очереди: ${syncStatus.pushReminderScheduledCount}`;
  } else if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    el.textContent = 'Для push-напоминаний откройте приложение по защищённому адресу';
  } else if ('Notification' in window && Notification.permission === 'denied') {
    el.textContent = 'Разрешите уведомления для сайта в настройках браузера';
  } else {
    el.textContent = 'Разрешите push-уведомления, чтобы получать их при закрытом приложении';
  }
  translateSubtree(el);
}

function pushStartupErrorMessage(error = window.SubioOneSignalError) {
  const detail = String(error?.message || error || '').toLowerCase();
  if (detail.includes('app not configured for web push'))
    return 'В OneSignal не включена веб-платформа для этого сайта';
  if (detail.includes('serviceworker') || detail.includes('service worker') || detail.includes('scope'))
    return 'Не найден service worker OneSignal. Проверьте его путь в настройках';
  if (
    detail.includes('sdk-load-failed') ||
    detail.includes('sdk-timeout') ||
    detail.includes('script failed')
  )
    return 'Служба уведомлений не загрузилась. Проверьте интернет и обновите страницу';
  if (detail === 'unsupported') return 'Этот браузер не поддерживает push-уведомления';
  if (detail === 'ios-home-screen')
    return 'На iPhone сначала добавьте сайт на экран «Домой» и откройте его оттуда';
  if (detail === 'not-subscribed')
    return 'Браузер не подтвердил подписку. Проверьте разрешение уведомлений и повторите';
  return 'Не удалось включить push. Проверьте разрешение браузера и повторите';
}

async function enablePushNotifications() {
  const checkbox = $('#notifications-enabled');
  const oneSignal = window.SubioOneSignal;
  if (!oneSignal) {
    if (checkbox) checkbox.checked = model.device.notificationsEnabled !== false;
    toast(
      window.SubioOneSignalError
        ? pushStartupErrorMessage()
        : 'Служба уведомлений ещё запускается. Подождите и нажмите ещё раз',
    );
    return false;
  }
  const previouslyEnabled = model.device.notificationsEnabled;
  let subscriptionId;
  try {
    if (window.SubioPushSupported === false) {
      const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const standalone =
        navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
      throw new Error(ios && !standalone ? 'ios-home-screen' : 'unsupported');
    }
    const optInRequest = oneSignal.User.PushSubscription.optIn();
    await optInRequest;
    subscriptionId = await waitForPushSubscription(oneSignal);
    if (!subscriptionId) throw new Error('not-subscribed');
  } catch (error) {
    if (checkbox) checkbox.checked = previouslyEnabled;
    updateNotificationsNote();
    toast(pushStartupErrorMessage(error));
    return false;
  }

  model.device.notificationsEnabled = true;
  if (checkbox) checkbox.checked = true;
  if (!(await save())) {
    model.device.notificationsEnabled = previouslyEnabled;
    if (checkbox) checkbox.checked = previouslyEnabled;
    return false;
  }
  updateNotificationsNote();
  renderReminders();
  try {
    if (!(await syncPushReminders(oneSignal))) throw Error('Schedule unavailable');
  } catch (error) {
    reportError('push-sync', error);
    retryNotice(
      'Push разрешены, но расписание не сохранилось. Проверьте интернет и откройте приложение позже',
      () => schedulePushSync(0),
    );
  }
  return true;
}

function bindPush() {
  $('#private-push').onchange = async (e) => {
    model.device.privatePush = e.target.checked;
    if (!(await save())) {
      model.device.privatePush = !model.device.privatePush;
      e.target.checked = model.device.privatePush;
      return;
    }
    try {
      await syncPushReminders();
    } catch {
      updateNotificationsNote();
    }
  };
  $('#enable-push-button').onclick = () => enablePushNotifications();
  $('#notifications-enabled').onchange = async (e) => {
    if (e.target.checked) {
      await enablePushNotifications();
      return;
    }
    model.device.notificationsEnabled = false;
    if (!(await save())) {
      model.device.notificationsEnabled = true;
      e.target.checked = true;
      return;
    }
    const oneSignal = window.SubioOneSignal;
    try {
      await syncPushReminders(oneSignal);
    } catch {
      syncStatus.pushReminderSyncError = true;
    }
    if (model.device.notificationsEnabled) return;
    try {
      await oneSignal?.User?.PushSubscription?.optOut();
    } catch (error) {
      reportError('services/push', error);
    }
    updateNotificationsNote();
    renderReminders();
    if (!syncStatus.pushReminderSyncError && !syncStatus.pendingWarning) toast('Напоминания выключены');
  };

  window.addEventListener('subio-onesignal-ready', () => {
    updateNotificationsNote();
    renderReminders();
    schedulePushSync(0);
  });
  window.addEventListener('subio-onesignal-change', () => {
    updateNotificationsNote();
    schedulePushSync();
  });
  window.addEventListener('subio-onesignal-error', () => {
    updateNotificationsNote();
    renderReminders();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedulePushSync();
  });
  window.addEventListener('offline', () => {
    if (unconfirmed()) {
      syncStatus.pendingWarning = true;
      updateNotificationsNote();
    }
  });
  window.addEventListener('online', () => schedulePushSync(0));
}
export {
  unconfirmed,
  scheduleInputs,
  updateNotificationsNote,
  schedulePushSync,
  bindPush,
  buildPushReminderJobs,
  syncPushReminders,
  pushSyncTimer,
};
