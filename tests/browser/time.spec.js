import { test, expect } from './fixture.js';
for (const timezoneId of ['America/New_York', 'Europe/Moscow', 'Asia/Tokyo']) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId });
    test('Смена суток, местное время и приватность расписания', async ({ app: p }) => {
      for (const [date, next] of [
        ['2027-03-13', '2027-03-14'],
        ['2027-11-06', '2027-11-07'],
        ['2027-12-31', '2028-01-01'],
      ]) {
        const midnight = await p.evaluate((d) => new Date(d + 'T00:00:00').getTime(), next);
        await p.clock.setFixedTime(midnight - 1000);
        expect(await p.evaluate(() => iso())).toBe(date);
        await p.clock.setFixedTime(midnight);
        const result = await p.evaluate(() => {
          state.subscriptions = [
            {
              id: 'e',
              name: 'TestName',
              price: 19,
              currency: 'USD',
              alerts: [0, 1, 1],
              auto: false,
              period: 'month',
              status: 'active',
              next: iso(1),
            },
          ];
          state.privatePush = false;
          const jobs = buildPushReminderJobs();
          state.privatePush = true;
          return [
            iso(),
            jobs.map((j) => new Date(j.dueAt).getHours()),
            buildPushReminderJobs().map((j) => j.body),
          ];
        });
        expect(result[0]).toBe(next);
        expect(result[1]).toEqual([9, 9]);
        expect(result[2].join('')).not.toContain('TestName');
      }
    });
  });
}
