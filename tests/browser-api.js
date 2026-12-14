import { iso, advanceDate, catchUpDate } from '../src/subscriptions/dates.js';
import { save } from '../src/storage/persistence.js';
import { validInterval } from '../src/subscriptions/validation.js';
import { monthlyEquivalent } from '../src/subscriptions/calculations.js';
import { render } from '../src/ui/render.js';
import { localIconPath, catalogEntries } from '../src/catalog/services.js';
import { localDatabase } from '../src/storage/repository.js';
import { changeRecord } from '../src/subscriptions/actions.js';
import { openDetail } from '../src/ui/details.js';
import { DAY, STORAGE_KEY, PUSH_DEVICE_KEY } from '../src/core/config.js';
import { model, persistence, syncStatus } from '../src/core/state.js';

import { buildPushReminderJobs, syncPushReminders, pushSyncTimer } from '../src/services/push.js';
const testState = new Proxy(
  {},
  {
    get: (_, key) => model.snapshot[key],
    set: (_, key, value) => {
      model.snapshot = { ...model.snapshot, [key]: value };
      return true;
    },
  },
);
Object.assign(window, {
  DAY,
  iso,
  save,
  buildPushReminderJobs,
  advanceDate,
  catchUpDate,
  validInterval,
  monthlyEquivalent,
  render,
  localIconPath,
  catalogEntries,
  localDatabase,
  changeRecord,
  openDetail,
  syncPushReminders,
  STORAGE_KEY,
  PUSH_DEVICE_KEY,
});
for (const [name, get] of Object.entries({
  state: () => testState,
  writing: () => persistence.writing,
  writeCount: () => persistence.writeCount,
  pushPartial: () => syncStatus.pushPartial,
  pushReminderScheduledCount: () => syncStatus.pushReminderScheduledCount,
  pushSyncTimer: () => pushSyncTimer,
}))
  Object.defineProperty(window, name, { get });
