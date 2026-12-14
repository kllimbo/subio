import { render } from '../ui/routes.js';
import { reportError } from '../core/errors.js';
import { appLanguage } from '../locales/format.js';
import { persistence, model } from '../core/state.js';
import { exportKey, DAY, SUPPORTED_CURRENCIES } from '../core/config.js';
import { iso, isValidDateKey, isValidBillingDay, dateDay } from '../subscriptions/dates.js';
import { $ } from '../ui/dom.js';
import { toast, confirmDialog } from '../ui/dialogs.js';
import { translate } from '../locales/translate.js';
import { checkedFields, validInterval, needsInterval } from '../subscriptions/validation.js';
import { normalizeCatalogItems } from '../catalog/services.js';
import { save } from './persistence.js';

function backupNote() {
  const en = appLanguage() === 'en';
  if (persistence.storageBlocked)
    return en ? 'Storage damaged. Import a backup.' : 'Данные повреждены. Импортируйте копию.';
  let last = 0;
  try {
    last = Number(localStorage.getItem(exportKey));
  } catch (error) {
    reportError('storage/backup', error);
  }
  if (model.user.subscriptions.length && Date.now() - last > 30 * DAY)
    return en ? 'Save a copy outside the browser' : 'Сохраните копию вне браузера';
  return en ? 'Save or restore subscriptions' : 'Сохранить или восстановить подписки';
}
function exportBackup() {
  const backup = {
    formatVersion: 1,
    formModelVersion: 2,
    exportedAt: new Date().toISOString(),
    settings: {
      currency: model.preferences.currency,
      theme: model.preferences.theme,
      language: model.preferences.language || 'system',
      addPosition: model.preferences.addPosition,
      showPeriod: model.preferences.showPeriod,
      showComment: model.preferences.showComment,
      showIcons: model.preferences.showIcons,
      notificationsEnabled: model.device.notificationsEnabled,
      navTransparency: model.preferences.navTransparency,
    },
    exchangeRate: {
      rate: model.rates.rate,
      eurRate: model.rates.eurRate,
      rateDate: model.rates.rateDate,
      rateSourceAt: model.rates.rateSourceAt,
      rateFetchedAt: model.rates.rateFetchedAt,
      rateManual: !!model.rates.rateManual,
      rateMode: model.rates.rateMode,
    },
    subscriptions: model.user.subscriptions,
    customCatalog: model.user.customCatalog,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `subscriptions-backup-${iso(0)}.json`;
  a.click();
  try {
    localStorage.setItem(exportKey, String(Date.now()));
    $('#backup-note').textContent = backupNote();
  } catch (error) {
    reportError('storage/backup', error);
  }
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Резервная копия сохранена');
}

function importBackup(file) {
  if (file.size > 10 * 1024 * 1024) {
    toast(translate('backup_exceeds_10_mb'));
    $('#import-data').value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const backup = JSON.parse(reader.result);
      if (backup?.subscriptions?.length > 10000 || backup?.customCatalog?.length > 5000)
        throw Error('Слишком много записей');
      const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
      const statuses = ['active', 'trial', 'cancelled', 'done'];
      const periods = ['month', 'week', 'year', 'once', 'other'];
      const currencies = SUPPORTED_CURRENCIES;
      if (!isObject(backup) || backup.formatVersion !== 1 || !Array.isArray(backup.subscriptions))
        throw new Error('Неверный формат копии');
      const ids = new Set();
      const imported = backup.subscriptions.map((item, index) => {
        const row = index + 1;
        if (!isObject(item)) throw new Error(`Запись №${row}: неверный формат`);
        if (typeof item.name !== 'string' || !item.name.trim())
          throw new Error(`Запись №${row}: укажите название`);
        const price =
          typeof item.price === 'number'
            ? item.price
            : typeof item.price === 'string' && item.price.trim()
              ? Number(item.price)
              : NaN;
        if (!Number.isFinite(price) || price < 0) throw new Error(`Запись №${row}: проверьте цену`);
        if (!isValidDateKey(item.next))
          throw new Error(`Запись №${row}: дата продления должна быть существующей датой`);
        if (item.status != null && !statuses.includes(item.status))
          throw new Error(`Запись №${row}: неизвестный статус`);
        if (item.period != null && !periods.includes(item.period))
          throw new Error(`Запись №${row}: неизвестный период`);
        if (item.currency != null && !currencies.includes(item.currency))
          throw new Error(`Запись №${row}: неизвестная валюта`);
        for (const key of ['url', 'comment'])
          if (item[key] != null && typeof item[key] !== 'string')
            throw new Error(`Запись №${row}: проверьте поле «${key}»`);
        for (const key of ['trialEnd', 'endDate'])
          if (item[key] != null && item[key] !== '' && !isValidDateKey(item[key]))
            throw new Error(`Запись №${row}: проверьте дополнительную дату`);
        if (item.auto != null && typeof item.auto !== 'boolean')
          throw new Error(`Запись №${row}: некорректная настройка переноса даты`);
        if (item.archived != null && typeof item.archived !== 'boolean')
          throw new Error(`Запись №${row}: некорректный признак архива`);
        if (item.billingDay != null && !isValidBillingDay(item.billingDay))
          throw new Error(`Запись №${row}: день продления должен быть от 1 до 31`);
        if (item.interval != null && !['number', 'string'].includes(typeof item.interval))
          throw new Error(`Запись №${row}: проверьте интервал`);
        if (
          item.alerts != null &&
          (!Array.isArray(item.alerts) || item.alerts.some((alert) => ![0, 1, 2].includes(alert)))
        )
          throw new Error(`Запись №${row}: проверьте напоминания`);
        const id =
          item.id == null || item.id === ''
            ? `import-${Date.now()}-${index}`
            : typeof item.id === 'string' || typeof item.id === 'number'
              ? String(item.id)
              : '';
        if (!id || id.length > 200 || ids.has(id))
          throw new Error(`Запись №${row}: пустой или повторяющийся идентификатор`);
        ids.add(id);
        const status = item.status || 'active';
        const next = item.next;
        return {
          ...checkedFields(item),
          icon: item.icon || '',
          catalogId: item.catalogId || '',
          catalogNameLocalized: item.catalogNameLocalized === true,
          id,
          name: item.name.trim(),
          price: status === 'trial' ? 0 : price,
          status,
          period: item.period || 'month',
          currency: item.currency || 'RUB',
          next,
          billingDay: item.billingDay ?? dateDay(next),
          interval:
            item.period !== 'other' ? 30 : validInterval(item.interval) ? Number(item.interval) : 0,
          auto: item.auto ?? true,
          comment: item.comment || '',
          alerts: item.alerts ? [...new Set(item.alerts)] : [2, 1, 0],
          endDate: item.endDate || '',
          trialEnd: item.trialEnd || '',
          archived: item.archived === true || (backup.formModelVersion !== 2 && status === 'done'),
        };
      });
      const customCatalog = backup.customCatalog ?? [];
      if (!Array.isArray(customCatalog)) throw new Error('Неверный список пользовательских сервисов');
      const catalogIds = new Set();
      for (const [index, item] of customCatalog.entries()) {
        if (!isObject(item) || typeof item.name !== 'string' || !item.name.trim())
          throw new Error(`Сервис №${index + 1}: проверьте название`);
        const id =
          item.id == null || item.id === ''
            ? `import-catalog-${Date.now()}-${index}`
            : typeof item.id === 'string' || typeof item.id === 'number'
              ? String(item.id)
              : '';
        if (!id || id.length > 200 || catalogIds.has(id))
          throw new Error(`Сервис №${index + 1}: пустой или повторяющийся идентификатор`);
        if (item.url != null && typeof item.url !== 'string')
          throw new Error(`Сервис №${index + 1}: проверьте адрес`);
        customCatalog[index] = { id, name: item.name, logo: item.logo || '', ...checkedFields(item) };
        catalogIds.add(id);
      }
      const invalidCount = imported.filter(needsInterval).length;
      const message =
        appLanguage() === 'en'
          ? 'Replace the current list with ' +
            imported.length +
            ' subscriptions?' +
            (invalidCount ? ' Correct invalid intervals after import: ' + invalidCount + '.' : '')
          : 'Будет импортировано подписок: ' +
            imported.length +
            '. Текущий список заменится данными из копии.' +
            (invalidCount ? ' После импорта исправьте интервалы в записях: ' + invalidCount + '.' : '');
      confirmDialog('Заменить текущие данные?', message, 'Импортировать', async () => {
        const previous = model.snapshot;
        model.snapshot = { ...model.snapshot, subscriptions: imported };
        model.user.customCatalog = normalizeCatalogItems(customCatalog);
        const prefs = backup.settings || {};
        if (SUPPORTED_CURRENCIES.includes(prefs.currency)) model.preferences.currency = prefs.currency;
        if (['system', 'light', 'dark'].includes(prefs.theme)) model.preferences.theme = prefs.theme;
        if (['system', 'ru', 'en'].includes(prefs.language)) model.preferences.language = prefs.language;
        if (['right', 'left', 'center'].includes(prefs.addPosition))
          model.preferences.addPosition = prefs.addPosition;
        for (const key of ['showPeriod', 'showComment', 'showIcons'])
          if (typeof prefs[key] === 'boolean') model.preferences[key] = prefs[key];
        if (Number.isFinite(Number(prefs.navTransparency)))
          model.preferences.navTransparency = Math.min(70, Math.max(0, Number(prefs.navTransparency)));
        const exchange = backup.exchangeRate || {};
        const positive = (value) =>
          Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
        if (positive(exchange.rate) || positive(exchange.eurRate)) {
          model.rates.rate = positive(exchange.rate);
          model.rates.eurRate = positive(exchange.eurRate);
          model.rates.rateDate = String(exchange.rateDate || '');
          model.rates.rateSourceAt = Number(exchange.rateSourceAt) || null;
          model.rates.rateFetchedAt = Number(exchange.rateFetchedAt) || null;
          model.rates.rateManual = !!exchange.rateManual;
          model.rates.rateMode =
            model.rates.rateManual && exchange.rateMode !== 'auto' ? 'manual' : 'auto';
        }
        const blocked = persistence.storageBlocked;
        persistence.storageBlocked = false;
        if (await save(true)) {
          render();
          toast('Резервная копия восстановлена');
        } else {
          model.snapshot = previous;
          persistence.storageBlocked = blocked;
        }
      });
    } catch (error) {
      toast(error.message || 'Не удалось прочитать резервную копию');
    } finally {
      $('#import-data').value = '';
    }
  };
  reader.onerror = () => {
    toast('Не удалось прочитать резервную копию');
    $('#import-data').value = '';
  };
  reader.readAsText(file);
}

export { backupNote, exportBackup, importBackup };
