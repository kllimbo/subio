import { toast, notice } from '../ui/dialogs.js';
import { backupNote } from '../storage/backup.js';
import {
  scheduleInputs,
  updateNotificationsNote,
  schedulePushSync,
  unconfirmed,
} from '../services/push.js';
import { translate } from '../locales/translate.js';
import { canReturnToPreviousView } from '../ui/navigation.js';
import { $ } from '../ui/dom.js';
import { render } from '../ui/render.js';
import { bindPersistence } from '../storage/persistence.js';

import { PUSH_DEVICE_KEY } from './config.js';
import { syncStatus } from './state.js';
export function connectPersistence() {
  bindPersistence({
    editorActive: () => canReturnToPreviousView() || !!$('#dialog-root').childElementCount,
    blocked: () => toast(backupNote()),
    scheduleChanged(base, next) {
      const linked =
        localStorage.getItem(PUSH_DEVICE_KEY) || window.SubioOneSignal?.User?.PushSubscription?.optedIn;
      return Boolean(linked) && scheduleInputs(base) !== scheduleInputs(next);
    },
    saved(changed) {
      if (changed && (!navigator.onLine || window.SubioOneSignalError)) {
        syncStatus.pendingWarning = true;
        updateNotificationsNote();
      }
      schedulePushSync();
    },
    reloaded() {
      syncStatus.pendingWarning = unconfirmed();
      render();
      schedulePushSync();
    },
    failed(reason) {
      if (reason === 'quota') return toast('Не удалось сохранить: память браузера заполнена');
      const key =
        reason === 'conflict' ? 'changed_in_another_tab_not_saved_close_the' : 'storage_failure';
      notice(translate(key), { duration: 0 });
    },
  });
}
