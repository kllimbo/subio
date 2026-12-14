import { DAY } from '../core/config.js';
import { needsInterval } from './validation.js';

const dateKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isValidDateKey = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(value + 'T12:00:00');
  return (
    Number.isFinite(date.getTime()) &&
    date.getFullYear() === year &&
    date.getMonth() + 1 === month &&
    date.getDate() === day
  );
};
const dateDay = (value) => (isValidDateKey(value) ? Number(value.slice(8, 10)) : null);
const isValidBillingDay = (value) => Number.isInteger(value) && value >= 1 && value <= 31;
const iso = (offset = 0) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return dateKey(d);
};
function dayNumber(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return NaN;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY;
}
function daysUntil(d) {
  const target = dayNumber(d),
    today = dayNumber(iso(0));
  return Number.isFinite(target) && Number.isFinite(today) ? target - today : Infinity;
}
function isVisible(s) {
  if (s.archived) return false;
  if (
    (s.status === 'trial' && (s.trialEnd || s.next) && (s.trialEnd || s.next) < iso(0)) ||
    (s.status === 'cancelled' && (s.endDate || s.next) && (s.endDate || s.next) < iso(0))
  )
    return false;
  return true;
}
function subscriptionDate(s) {
  return s.status === 'trial'
    ? s.trialEnd || s.next
    : s.status === 'cancelled'
      ? s.endDate || s.next
      : s.next;
}
function advanceDate(d, s) {
  if (s.period === 'once') return d;
  const x = new Date(d + 'T12:00:00');
  if (s.period === 'week') x.setDate(x.getDate() + 7);
  else if (s.period === 'other') x.setDate(x.getDate() + (+s.interval || 30));
  else {
    const day = isValidBillingDay(s.billingDay) ? s.billingDay : x.getDate(),
      months = s.period === 'year' ? 12 : 1;
    const target = new Date(x.getFullYear(), x.getMonth() + months, 1, 12);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, lastDay));
    return dateKey(target);
  }
  return dateKey(x);
}

function catchUpDate(date, s, today) {
  if (date >= today || !isValidDateKey(date) || needsInterval(s) || s.period === 'once') return date;
  if (s.period === 'other' || s.period === 'week') {
    const step = s.period === 'week' ? 7 : Number(s.interval);
    const days = dayNumber(today) - dayNumber(date);
    return advanceDate(date, { period: 'other', interval: Math.ceil(days / step) * step });
  }
  const start = new Date(date + 'T12:00:00'),
    target = new Date(today + 'T12:00:00');
  const rule = { ...s, billingDay: s.billingDay || start.getDate() };
  const year = target.getFullYear(),
    month = s.period === 'year' ? start.getMonth() : target.getMonth();
  const last = new Date(year, month + 1, 0, 12).getDate();
  const candidate = dateKey(new Date(year, month, Math.min(last, rule.billingDay), 12));
  return candidate < today ? advanceDate(candidate, rule) : candidate;
}

export {
  subscriptionDate,
  isValidDateKey,
  iso,
  advanceDate,
  isVisible,
  daysUntil,
  catchUpDate,
  isValidBillingDay,
  dateDay,
  dayNumber,
};
