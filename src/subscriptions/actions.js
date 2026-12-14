import { find } from '../subscriptions/lookup.js';
import { restoreTrash, openDetail, render, refreshVisibleData } from '../ui/routes.js';
import { revealCard } from '../ui/cards.js';
import { notice, toast, confirmDialog } from '../ui/dialogs.js';
import { translate } from '../locales/translate.js';
import { model, screenState } from '../core/state.js';
import { save } from '../storage/persistence.js';
import { canReturnToPreviousView } from '../ui/navigation.js';

import { advanceDate } from './dates.js';

function allowUndo(message, previous, index) {
  const after = JSON.stringify(find(previous.id));
  notice(message, {
    duration: 5000,
    label: translate('undo'),
    action: async () => {
      const current = find(previous.id);
      if (JSON.stringify(current) !== after) return toast(translate('entry_already_changed'));
      const old = model.user.subscriptions;
      const restored = old.filter((s) => s.id !== previous.id);
      restored.splice(index, 0, previous);
      model.user.subscriptions = restored;
      if (!(await save())) {
        model.user.subscriptions = old;
        return;
      }
      const detail =
        document.body.classList.contains('detail-open') && screenState.currentId === previous.id;
      if (!canReturnToPreviousView() || detail) {
        screenState.tab = previous.archived ? 'archive' : 'main';
        render();
        if (detail) openDetail(previous.id);
        else revealCard(previous.id);
      } else refreshVisibleData();
      toast(translate('action_undone'));
    },
  });
}
async function changeRecord(id, kind) {
  const entry = find(id);
  if (!entry) return;
  const index = model.user.subscriptions.indexOf(entry),
    before = structuredClone(entry);
  let removed;
  if (kind === 'delete') {
    removed = { id: crypto.randomUUID(), deletedAt: Date.now(), entry: before, index };
    model.user.trash.push(removed);
    model.user.subscriptions.splice(index, 1);
  } else if (kind === 'archive') entry.archived = true;
  else entry.next = advanceDate(entry.next, entry);
  if (!(await save())) {
    if (kind === 'delete') {
      model.user.trash = model.user.trash.filter((row) => row.id !== removed.id);
      model.user.subscriptions.splice(index, 0, entry);
    } else Object.assign(entry, before);
    return;
  }
  render();
  if (removed) {
    return notice(translate('moved_to_trash'), {
      duration: 5000,
      label: translate('undo'),
      action: () => restoreTrash(removed.id),
    });
  }
  if (kind === 'renew') openDetail(id);
  allowUndo(
    kind === 'renew'
      ? 'Дата перенесена. Оплата не подтверждена'
      : kind === 'delete'
        ? 'Подписка удалена'
        : 'Подписка в архиве',
    before,
    index,
  );
}
function askDelete(id) {
  confirmDialog(
    'Удалить подписку?',
    translate('recover_this_entry_from_archive_recently_deleted_for'),
    'Удалить',
    () => changeRecord(id, 'delete'),
  );
}

export { changeRecord, askDelete, allowUndo };
