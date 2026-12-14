import { test, expect, vi, afterEach } from 'vitest';
import {
  advanceDate,
  catchUpDate,
  iso,
  daysUntil,
  dayNumber,
  dateDay,
  isVisible,
  subscriptionDate,
  isValidBillingDay,
} from '../../src/subscriptions/dates.js';
afterEach(() => vi.useRealTimers());
test.each([
  ['2027-01-31', 'month', 31, '2027-02-28'],
  ['2028-01-31', 'month', 31, '2028-02-29'],
  ['2027-02-28', 'month', 31, '2027-03-31'],
  ['2028-02-29', 'year', 29, '2029-02-28'],
  ['2026-12-31', 'other', 0, '2027-01-01'],
  ['2026-03-07', 'week', 0, '2026-03-14'],
  ['2026-10-31', 'week', 0, '2026-11-07'],
  ['2026-01-31', 'month', 0, '2026-02-28'],
  ['2026-01-01', 'once', 0, '2026-01-01'],
])('%s %s', (date, period, billingDay, expected) =>
  expect(advanceDate(date, { period, billingDay, interval: 1 })).toBe(expected),
);
test('Календарные границы', () => {
  expect(dateDay('2027-02-29')).toBeNull();
  expect(dateDay('2028-02-29')).toBe(29);
  expect(dayNumber('bad')).toBeNaN();
  expect(daysUntil('bad')).toBe(Infinity);
  expect([0, 1, 31, 32, 1.5].map(isValidBillingDay)).toEqual([false, true, true, false, false]);
});
test('Пересчёт после долгого отсутствия', () => {
  for (const [period, date, today, expected] of [
    ['week', '2001-01-01', '2026-12-13', '2026-12-14'],
    ['other', '2001-01-01', '2027-01-01', '2027-01-01'],
    ['month', '2001-01-31', '2028-02-27', '2028-02-29'],
    ['year', '2000-02-29', '2027-03-01', '2028-02-29'],
    ['once', '2020-01-01', '2027-01-01', '2020-01-01'],
  ])
    expect(catchUpDate(date, { period, interval: 1 }, today)).toBe(expected);
});
test('Полночь и окончание доступа', () => {
  vi.useFakeTimers();
  for (const [date, next] of [
    ['2026-03-08', '2026-03-09'],
    ['2026-11-01', '2026-11-02'],
    ['2026-12-31', '2027-01-01'],
  ]) {
    vi.setSystemTime(new Date(date + 'T23:59:59'));
    expect(iso(1)).toBe(next);
    expect(daysUntil(next)).toBe(1);
    for (const status of ['trial', 'cancelled', 'active']) {
      const s = { status, trialEnd: date, endDate: date, next: date };
      expect(subscriptionDate(s)).toBe(date);
      expect(isVisible(s)).toBe(true);
      expect(isVisible({ ...s, archived: true })).toBe(false);
    }
    vi.advanceTimersByTime(1000);
    expect(iso()).toBe(next);
    for (const status of ['trial', 'cancelled']) expect(isVisible({ status, next: date })).toBe(false);
  }
});
