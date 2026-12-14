import { appLanguage, appLocale, plural } from './language.js';
import { iso } from '../subscriptions/dates.js';
import { needsInterval } from '../subscriptions/validation.js';
import { translate } from './translate.js';

const money = (value, currency) => {
  const digits = currency === 'RUB' ? 0 : 2;
  const formatted = new Intl.NumberFormat(appLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
  if (currency === 'RUB') return `${formatted} ₽`;
  if (currency === 'EUR') return appLanguage() === 'en' ? `€${formatted}` : `${formatted} €`;
  return appLanguage() === 'en' ? `$${formatted}` : `${formatted} $`;
};
const dateText = (value) =>
  new Intl.DateTimeFormat(appLocale(), {
    day: 'numeric',
    month: 'short',
    year: value.slice(0, 4) === iso().slice(0, 4) ? undefined : 'numeric',
  })
    .format(new Date(value + 'T12:00:00'))
    .replace('.', '');
function periodLabel(s) {
  if (needsInterval(s)) return '';
  if (appLanguage() === 'en')
    return (
      {
        week: 'per week',
        month: 'per month',
        year: 'per year',
        once: 'one-time',
        other: `every ${s.interval || 30} days`,
      }[s.period] || 'per month'
    );
  return (
    {
      week: 'в неделю',
      month: 'в месяц',
      year: 'в год',
      once: 'разово',
      other: `раз в ${s.interval || 30} дн.`,
    }[s.period] || 'в месяц'
  );
}

function statusLabel(s) {
  if (appLanguage() === 'en')
    return s.status === 'trial'
      ? 'Trial'
      : s.status === 'cancelled'
        ? 'Cancelled'
        : s.status === 'done'
          ? 'Completed'
          : 'Active';
  return s.status === 'trial'
    ? 'Пробная'
    : s.status === 'cancelled'
      ? 'Отменена'
      : s.status === 'done'
        ? 'Завершена'
        : 'Активная';
}
function statusClass(s) {
  return s.status === 'trial'
    ? 'trial'
    : s.status === 'cancelled'
      ? 'cancelled'
      : s.status === 'done'
        ? 'done'
        : '';
}
function dueSummaryText(days, date) {
  if (days === 2) return translate('the_day_after_tomorrow');
  if (days >= 3 && days <= 7)
    return translate('days_ahead', { days, unit: plural(days, ['день', 'дня', 'дней']) });
  if (appLanguage() === 'en') {
    if (days < 0)
      return `overdue by ${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} · ${dateText(date)}`;
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    return dateText(date);
  }
  if (days < 0)
    return `дата прошла на ${Math.abs(days)} ${plural(Math.abs(days), ['день', 'дня', 'дней'])} · ${dateText(date)}`;
  if (days === 0) return 'сегодня';
  if (days === 1) return 'завтра';
  return dateText(date);
}

function periodFull(s) {
  if (needsInterval(s)) return translate('correct_payment_interval');
  if (appLanguage() === 'en')
    return (
      {
        week: 'Every week',
        month: 'Every month',
        year: 'Every year',
        once: 'One-time payment',
        other: `Every ${s.interval || 30} days`,
      }[s.period] || 'Every month'
    );
  return (
    {
      week: 'Каждую неделю',
      month: 'Каждый месяц',
      year: 'Каждый год',
      once: 'Разовый платёж',
      other: `Каждые ${s.interval || 30} дней`,
    }[s.period] || 'Каждый месяц'
  );
}

export {
  appLanguage,
  plural,
  money,
  dueSummaryText,
  appLocale,
  dateText,
  periodLabel,
  statusClass,
  statusLabel,
  periodFull,
};
