vi.mock('../../src/ui/icons.js', () => ({ svgIcon: vi.fn() }));
vi.mock('../../src/ui/cards.js', () => ({ bindOpen: vi.fn() }));
import { test, expect, vi, afterEach, beforeEach } from 'vitest';
import { initialData, model } from '../../src/core/state.js';
import { subscriptionSearchRank } from '../../src/catalog/services.js';
import { processDateTransitions, normalizeBillingDays } from '../../src/subscriptions/transitions.js';
import { compareSubscriptions, matchesFilter } from '../../src/ui/search.js';
import { buildPushReminderJobs } from '../../src/services/push.js';
vi.mock('../../src/ui/dom.js', () => ({ $: () => null, $$: () => [], esc: String }));
vi.mock('../../src/storage/persistence.js', () => ({ save: vi.fn(), expireTrash: vi.fn() }));
const s = {
  id: '1',
  name: 'Spotify',
  next: '2027-01-19',
  price: 100,
  status: 'active',
  period: 'month',
  currency: 'RUB',
  auto: false,
  alerts: [1, 0, 1, 2],
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-15T12:00:00'));
  vi.stubGlobal('location', { origin: 'http://localhost' });
  model.snapshot = initialData();
  model.preferences.language = 'ru';
  model.user.subscriptions = [structuredClone(s)];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
test('Сортировка по приведённой цене, дате и имени', () => {
  const b = { ...s, name: 'Alpha', price: 240, period: 'year', next: '2027-01-20' };
  for (const [mode, sign] of Object.entries({
    cheap: 1,
    expensive: -1,
    early: -1,
    late: 1,
    az: 1,
    za: -1,
  })) {
    model.preferences.sortMode = mode;
    expect(Math.sign(compareSubscriptions(s, b))).toBe(sign);
  }
  model.preferences.sortMode = 'cheap';
  expect(compareSubscriptions({ ...s, currency: 'USD' }, b)).toBeGreaterThan(0);
});
test('Поиск и фильтры', () => {
  expect(subscriptionSearchRank(s, 'SPOTIFY')).toBeLessThan(subscriptionSearchRank(s, 'NoSuchName'));
  for (const filter of ['all', 'active', 'manual', 'soon', 'trial', 'overdue', 'done', 'cancelled']) {
    model.preferences.filter = filter;
    expect(matchesFilter(s)).toBe(['all', 'active', 'manual', 'soon'].includes(filter));
  }
});
test('Переходы после простоя и при окончании пробного периода', () => {
  const entries = ['active', 'trial', 'cancelled', 'done'].map((status) => ({
    ...s,
    status,
    next: '2026-10-31',
    auto: true,
  }));
  model.user.subscriptions = entries;
  normalizeBillingDays();
  processDateTransitions();
  expect(entries[0].next).toBe('2027-01-31');
  expect(entries[1].price).toBe(0);
  expect(entries.map((x) => !!x.archived)).toEqual([false, true, true, false]);
  expect(entries[3].next).toBe('2026-10-31');
});
test.each([
  ['trial', 'Trial ending'],
  ['cancelled', 'Access ending'],
  ['active', 'Subscription renewal'],
  ['once', 'One-time payment'],
])('Напоминания %s', (status, title) => {
  const sub = model.user.subscriptions[0];
  if (status === 'once') sub.period = 'once';
  else sub.status = status;
  const jobs = buildPushReminderJobs();
  expect(jobs.map((j) => new Date(j.dueAt).getDate())).toEqual([17, 18, 19]);
  expect(jobs[0].titleEn).toBe(title);
  expect(jobs[1].bodyEn).toContain('Spotify');
  model.device.privatePush = true;
  expect(JSON.stringify(buildPushReminderJobs())).not.toContain('Spotify');
});
test('Отсев записей и ограничение горизонта', () => {
  model.user.subscriptions = [
    { archived: true },
    { next: 'bad' },
    { status: 'done' },
    { period: 'other', interval: 0 },
    { alerts: [7] },
    { next: '2030-01-01' },
  ].map((d) => ({ ...s, ...d }));
  expect(buildPushReminderJobs()).toEqual([]);
  model.user.subscriptions = [{ ...s, auto: true, alerts: [0] }];
  expect(buildPushReminderJobs()).toHaveLength(12);
});
