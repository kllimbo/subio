import { test, expect } from 'vitest';
import { capture, changes } from '../../src/storage/changes.js';
import { parseSaved } from '../../src/storage/parse.js';
import { accountData, selectRepository } from '../../src/storage/session.ts';
const item = { id: 's', name: 'Example', price: 99, next: '2027-01-01', alerts: [1] };
const data = { subscriptions: [item], trash: [], customCatalog: [] };
test('Изменения, перенос в корзину и конфликты', () => {
  const next = structuredClone(data);
  expect(capture(data, next).subscriptions[0]).toBe(item);
  next.subscriptions[0].alerts.push(2);
  const copy = capture(data, next);
  expect(changes(data, copy)).toHaveLength(1);
  next.subscriptions[0].alerts.pop();
  expect(copy.subscriptions[0].alerts).toEqual([1, 2]);
  expect(changes(data, { ...data, subscriptions: [], trash: [{ id: 's', entry: item }] })).toHaveLength(
    2,
  );
  expect(() => changes(data, { ...data, subscriptions: [item, item] })).toThrow('record-conflict');
});
test('Повреждённое хранилище и даты', () => {
  for (const raw of [null, '{', '{}', '[]']) expect(parseSaved(raw)).toBeNull();
  for (const s of [
    null,
    { name: 1 },
    { alerts: '1' },
    { price: 'bad' },
    { trialEnd: 'x' },
    { endDate: 'x' },
    { next: 'x' },
  ])
    expect(parseSaved(JSON.stringify({ subscriptions: [s && { ...item, ...s }] }))).toBeNull();
  expect(parseSaved(JSON.stringify(data)).subscriptions).toEqual([item]);
});
test('Изоляция устройства', () => {
  expect(selectRepository({ kind: 'local' }, data)).toBe(data);
  expect(() => selectRepository({ kind: 'account', userId: '1' }, data)).toThrow();
  expect(selectRepository({ kind: 'account', userId: '1' }, data, (id) => id)).toBe('1');
  const copy = accountData({ ...data, privatePush: true, pushRevision: '1' });
  expect(copy).not.toHaveProperty('privatePush');
  expect(copy).not.toHaveProperty('pushRevision');
  expect(copy.subscriptions[0]).not.toBe(item);
});
