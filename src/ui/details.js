import { find } from '../subscriptions/lookup.js';
import { esc, formView, $, detailsView } from './dom.js';
import {
  dateText,
  money,
  periodLabel,
  periodFull,
  appLanguage,
  statusClass,
  statusLabel,
} from '../locales/format.js';

import { screenState } from '../core/state.js';
import { subscriptionName, normalizeWebUrl } from '../catalog/services.js';
import { svgIcon, logoMarkup } from './icons.js';
import { needsInterval } from '../subscriptions/validation.js';
import { returnToPreviousView } from './navigation.js';
import { openForm } from './forms.js';
import { changeRecord, askDelete } from '../subscriptions/actions.js';
import { restoreArchivedSubscription } from './archive.js';
import { translateSubtree } from '../locales/translate.js';

function detailRowsMarkup(s) {
  const row = (label, value) =>
    '<div class="detail-row"><span>' + esc(label) + '</span><strong>' + value + '</strong></div>';
  const rows = [];
  if (s.status === 'trial') {
    rows.push(row('Пробный период до', dateText(s.trialEnd || s.next)));
  } else if (s.status === 'cancelled') {
    rows.push(row('Цена', esc(money(s.price, s.currency))));
    rows.push(row('Действует до', dateText(s.endDate || s.next)));
  } else {
    rows.push(row('Цена', esc(money(s.price, s.currency)) + ' ' + esc(periodLabel(s))));
    rows.push(
      row(
        s.period === 'once'
          ? 'Дата платежа'
          : s.status === 'done'
            ? 'Дата продления'
            : 'Следующее продление',
        dateText(s.next),
      ),
    );
    rows.push(row('Периодичность', esc(periodFull(s))));
  }
  if (s.period !== 'once' && s.status !== 'trial' && s.status !== 'cancelled' && s.status !== 'done') {
    rows.push(row('Перенос даты', s.auto ? 'Автоматически' : 'Подтверждать вручную'));
  }
  rows.push(
    row(
      'Напоминания',
      (s.alerts || []).length
        ? (s.alerts || [])
            .slice()
            .sort((a, b) => b - a)
            .map((n) =>
              appLanguage() === 'en'
                ? n === 0
                  ? 'On the day'
                  : `${n} ${n === 1 ? 'day' : 'days'} before`
                : n === 0
                  ? 'в день'
                  : 'за ' + n + ' дн.',
            )
            .join(', ')
        : 'Выключены',
    ),
  );
  return rows.join('');
}

function openDetail(id) {
  const s = find(id);
  if (!s) return;
  document.body.classList.remove('form-open');
  document.body.classList.add('detail-open');
  formView.classList.add('hidden');
  screenState.currentId = id;
  $('#main-view').classList.add('hidden');
  $('#archive-view').classList.add('hidden');
  $('#settings-view').classList.add('hidden');
  $('#search-row').classList.add('hidden');
  $('#add-button').classList.add('hidden');
  detailsView.classList.remove('hidden');
  $('#page-title').textContent = subscriptionName(s);
  const dateNote =
    s.status === 'trial'
      ? '<div class="trial-callout">Если статус не изменить к окончанию пробного периода, запись отправится в архив на следующие сутки.</div>'
      : s.status === 'cancelled'
        ? '<div class="trial-callout">После даты окончания запись отправится в архив на следующие сутки.</div>'
        : '';
  const safeUrl = s.url ? normalizeWebUrl(s.url) : null;
  const siteMarkup = safeUrl
    ? `<a class="detail-link" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(s.url)} ${svgIcon('external')}</a>`
    : `<span class="muted small">${esc(s.url || 'Сервис не указан')}</span>`;
  const canConfirmRenew = !needsInterval(s) && s.status === 'active' && !s.auto && s.period !== 'once';
  detailsView.innerHTML =
    '<div class="detail-head"><button type="button" class="back-button" id="detail-back">' +
    svgIcon('chevronLeft') +
    '<span>Назад</span></button><div class="detail-title">Подписка</div></div><div class="detail-summary"><div class="detail-brand">' +
    logoMarkup(s) +
    '<div class="detail-brand-copy"><h2>' +
    esc(subscriptionName(s)) +
    '</h2>' +
    siteMarkup +
    '</div><span class="status-chip ' +
    statusClass(s) +
    '">' +
    statusLabel(s) +
    '</span></div><div class="detail-rows">' +
    detailRowsMarkup(s) +
    '</div>' +
    (s.comment ? '<div class="detail-comment">' + esc(s.comment) + '</div>' : '') +
    dateNote +
    '</div><div class="action-stack"><button type="button" class="primary-button" id="edit-sub">Редактировать</button>' +
    (s.archived
      ? '<button type="button" class="secondary-button" id="restore-sub">Восстановить из архива</button>'
      : '<button type="button" class="secondary-button" id="archive-sub">В архив</button>') +
    (canConfirmRenew
      ? '<button type="button" class="secondary-button" id="confirm-renew">Подтвердить продление</button>'
      : '') +
    '<button type="button" class="danger-button" id="delete-sub">Удалить</button></div>';
  $('#detail-back').onclick = returnToPreviousView;
  $('#edit-sub').onclick = () => openForm(s);
  $('#archive-sub')?.addEventListener('click', () => changeRecord(id, 'archive'));
  $('#restore-sub')?.addEventListener('click', () => restoreArchivedSubscription(id));
  $('#delete-sub').onclick = () => askDelete(id);
  $('#confirm-renew')?.addEventListener('click', () => changeRecord(id, 'renew'));
  detailsView.scrollTop = 0;
  translateSubtree(detailsView);
}

export { openDetail };
