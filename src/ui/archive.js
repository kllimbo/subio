import { find } from '../subscriptions/lookup.js';
import { openForm, render, refreshVisibleData } from '../ui/routes.js';
import { screenState, model } from '../core/state.js';
import { $, esc } from './dom.js';
import { subscriptionSearchRank, subscriptionName } from '../catalog/services.js';
import { dayNumber, subscriptionDate, iso, catchUpDate } from '../subscriptions/dates.js';
import { translate, translateSubtree } from '../locales/translate.js';
import { appLanguage, dateText, statusClass, statusLabel, plural, money } from '../locales/format.js';
import { logoMarkup } from './icons.js';
import { bindOpen, revealCard } from './cards.js';

import { expireTrash, save, editorActive } from '../storage/persistence.js';
import { trashLifetime, DAY } from '../core/config.js';
import { confirmDialog, toast } from './dialogs.js';

import { processDateTransitions } from '../subscriptions/transitions.js';

function renderArchive() {
  updateArchiveSwitch();
  if (screenState.trashOpen) return renderTrash();
  const host = $('#archive-list'),
    q = screenState.archiveQuery.trim();
  let items = model.user.subscriptions.filter((s) => s.archived);
  const hasArchived = items.length > 0;
  if (q) items = items.filter((s) => Number.isFinite(subscriptionSearchRank(s, q)));
  items.sort((a, b) =>
    q
      ? subscriptionSearchRank(a, q) - subscriptionSearchRank(b, q)
      : dayNumber(subscriptionDate(b)) - dayNumber(subscriptionDate(a)),
  );
  host.innerHTML = items
    .map((s) => {
      const date =
        s.status === 'trial'
          ? s.trialEnd || s.next
          : s.status === 'cancelled'
            ? s.endDate || s.next
            : s.next;
      const summary =
        s.status === 'trial'
          ? translate('trial_ends_2') + dateText(date)
          : s.status === 'cancelled'
            ? translate('was_active_until_2') + dateText(date)
            : s.status === 'done'
              ? translate('completed_3') + dateText(date)
              : translate('archived');
      return (
        '<article class="subscription-card" role="button" tabindex="0" data-open="' +
        esc(s.id) +
        '">' +
        logoMarkup(s) +
        '<div class="card-copy"><div class="card-title-line"><span class="card-title">' +
        esc(subscriptionName(s)) +
        '</span><span class="status-chip ' +
        statusClass(s) +
        '">' +
        statusLabel(s) +
        '</span></div><div class="card-subtitle">' +
        summary +
        '</div></div><button type="button" class="outline-button" data-restore="' +
        esc(s.id) +
        '">' +
        translate('restore') +
        '</button></article>'
      );
    })
    .join('');
  $('#archive-count').classList.toggle('hidden', !q);
  $('#archive-count').textContent = translate('found') + items.length;
  $('#archive-empty').classList.toggle('hidden', items.length > 0);
  $('#archive-empty h3').textContent = q && hasArchived ? 'Ничего не найдено' : 'Архив пуст';
  $('#archive-empty p').textContent =
    q && hasArchived
      ? 'Измените запрос или очистите поиск.'
      : 'Сюда попадут завершённые подписки, а также пробные и отменённые после даты окончания.';
  bindOpen(host);
  host.querySelectorAll('[data-restore]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        restoreArchivedSubscription(b.dataset.restore);
      }),
  );
  translateSubtree($('#archive-empty'));
  translateSubtree(host);
}

function restoreArchivedSubscription(id) {
  const original = find(id);
  if (!original || !original.archived) return;
  const draft = structuredClone(original);
  const archivedStatus = draft.status;
  draft.archived = false;
  draft.status = 'active';
  draft.price = Number(draft.price) >= 0 ? Number(draft.price) : '';
  draft.period = draft.period || 'month';
  let next =
    archivedStatus === 'trial'
      ? draft.trialEnd || draft.next || iso(0)
      : archivedStatus === 'cancelled'
        ? draft.endDate || draft.next || iso(0)
        : draft.next || iso(0);
  if (draft.period === 'once' && next < iso(0)) next = iso(0);
  else next = catchUpDate(next, draft, iso(0));
  draft.next = next;
  openForm(draft, { restoring: true, returnTab: screenState.tab });
}

function updateArchiveSwitch() {
  const count = model.user.trash.length;
  $('#archive-saved').textContent = translate('archived');
  $('#archive-trash').textContent = translate('recently_deleted') + (count ? ' · ' + count : '');
  for (const button of [$('#archive-saved'), $('#archive-trash')]) {
    const active = (button.id === 'archive-trash') === screenState.trashOpen;
    button.classList.toggle('selected', active);
    button.setAttribute('aria-pressed', String(active));
    button.onclick = () => {
      screenState.trashOpen = button.id === 'archive-trash';
      expireTrash();
      renderArchive();
      $('#archive-view').scrollTop = 0;
    };
  }
  $('#archive-hint').textContent = screenState.trashOpen
    ? translate('entries_are_kept_for_30_days_and_excluded')
    : translate('restore_or_delete_archived_subscriptions');
}
function renderTrash() {
  const q = screenState.archiveQuery.trim();
  const items = model.user.trash
    .filter((row) => !q || Number.isFinite(subscriptionSearchRank(row.entry, q)))
    .sort((a, b) => b.deletedAt - a.deletedAt);
  $('#archive-count').classList.toggle('hidden', !q);
  $('#archive-count').textContent = translate('found') + items.length;
  $('#archive-empty').classList.toggle('hidden', !!items.length);
  $('#archive-empty h3').textContent = q ? translate('no_matches') : translate('trash_is_empty');
  $('#archive-empty p').textContent = q
    ? translate('try_a_different_search')
    : translate('deleted_subscriptions_appear_here');
  const host = $('#archive-list');
  host.innerHTML = items
    .map(({ entry: s, id, deletedAt }) => {
      const days = Math.ceil((deletedAt + trashLifetime - Date.now()) / DAY);
      const remaining = translate('days_left', {
        days,
        unit:
          appLanguage() === 'en' ? (days === 1 ? 'day' : 'days') : plural(days, ['день', 'дня', 'дней']),
      });
      return (
        '<article class="trash-entry settings-group"><div class="trash-info">' +
        logoMarkup(s) +
        '<div class="card-copy"><div class="card-title">' +
        esc(subscriptionName(s)) +
        '</div><div class="card-subtitle">' +
        remaining +
        '</div></div><strong>' +
        esc(money(s.price, s.currency)) +
        '</strong></div>' +
        '<div class="trash-actions"><button class="outline-button" data-recover="' +
        esc(id) +
        '">' +
        translate('restore') +
        '</button>' +
        '<button class="danger-button" data-purge="' +
        esc(id) +
        '">' +
        translate('delete_forever') +
        '</button></div></article>'
      );
    })
    .join('');
  for (const b of host.querySelectorAll('[data-recover]'))
    b.onclick = () => restoreTrash(b.dataset.recover);
  for (const b of host.querySelectorAll('[data-purge]'))
    b.onclick = () => {
      const row = model.user.trash.find((s) => s.id === b.dataset.purge);
      if (!row) return;
      confirmDialog(
        translate('delete_forever_2'),
        subscriptionName(row.entry) + translate('will_no_longer_be_recoverable_from_the_trash'),
        translate('delete'),
        async () => {
          const old = model.user.trash;
          model.user.trash = old.filter((item) => item.id !== row.id);
          if (!(await save())) {
            model.user.trash = old;
            return;
          }
          renderArchive();
          toast(translate('permanently_deleted'));
        },
      );
    };
}
async function restoreTrash(id) {
  const old = model.user.trash,
    row = old.find((item) => item.id === id);
  if (!row || row.deletedAt + trashLifetime <= Date.now()) {
    expireTrash();
    renderArchive();
    return;
  }
  const entry = structuredClone(row.entry);
  if (find(entry.id)) entry.id = 'sub-' + crypto.randomUUID();
  const previous = model.user.subscriptions;
  model.user.subscriptions = previous.slice();
  model.user.subscriptions.splice(row.index, 0, entry);
  model.user.trash = old.filter((r) => r.id !== id);
  if (!(await save())) {
    model.user.trash = old;
    model.user.subscriptions = previous;
    return;
  }
  if (editorActive()) {
    refreshVisibleData();
    return;
  }
  processDateTransitions();
  screenState.trashOpen = false;
  screenState.tab = entry.archived ? 'archive' : 'main';
  if (entry.archived) screenState.archiveQuery = '';
  else {
    screenState.query = '';
    model.preferences.filter = 'all';
  }
  render();
  revealCard(entry.id);
  toast('Подписка восстановлена');
}

export { renderArchive, restoreArchivedSubscription, restoreTrash };
