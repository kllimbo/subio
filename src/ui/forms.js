import { find } from '../subscriptions/lookup.js';
import { openDetail, restoreArchivedSubscription, render } from '../ui/routes.js';
import { screenState, model } from '../core/state.js';
import { detailsView, $, formView, esc, $$ } from './dom.js';
import {
  advanceDate,
  iso,
  isValidBillingDay,
  dateDay,
  isValidDateKey,
  isVisible,
} from '../subscriptions/dates.js';
import { SUPPORTED_CURRENCIES } from '../core/config.js';
import {
  subscriptionName,
  findArchivedMatch,
  catalogEntries,
  serviceMatches,
  serviceSearchRank,
  displayServiceName,
  normalizeWebUrl,
  normalizeServiceName,
  findCatalogService,
} from '../catalog/services.js';
import { needsInterval, validInterval } from '../subscriptions/validation.js';
import { translateText, translate, translateSubtree } from '../locales/translate.js';
import { catalogLogoMarkup } from './icons.js';

import { toast, confirmDialog } from './dialogs.js';
import { revealCard } from './cards.js';
import { save } from '../storage/persistence.js';

import { allowUndo, changeRecord } from '../subscriptions/actions.js';
import { returnToPreviousView } from './navigation.js';
import { money, periodLabel } from '../locales/format.js';

function openForm(existing, options = {}) {
  const restoring = !!options.restoring;
  screenState.formReturnId = restoring || options.fromList ? null : (existing && existing.id) || null;
  screenState.formReturnTab = options.returnTab || screenState.tab || 'main';
  screenState.formDirty = false;
  document.body.classList.remove('detail-open');
  document.body.classList.add('form-open');
  detailsView.classList.add('hidden');
  const s = existing
    ? structuredClone(existing)
    : {
        name: '',
        url: '',
        price: '',
        currency: model.preferences.currency || 'RUB',
        next: advanceDate(iso(0), { period: 'month' }),
        period: 'month',
        status: 'active',
        auto: true,
        comment: '',
        alerts: [2, 1, 0],
        icon: '',
        archived: false,
      };
  if (!isValidBillingDay(s.billingDay)) s.billingDay = dateDay(s.next) || new Date().getDate();
  let selectedCatalogId = existing?.catalogId || '';
  let autoFilledUrl = false;
  if (!s.status) s.status = 'active';
  if (!s.period) s.period = 'month';
  if (!s.next) s.next = advanceDate(iso(0), s);
  if (!s.trialEnd) s.trialEnd = s.next;
  if (!s.endDate) s.endDate = s.next;
  if (!SUPPORTED_CURRENCIES.includes(s.currency)) s.currency = 'RUB';
  $('#main-view').classList.add('hidden');
  $('#archive-view').classList.add('hidden');
  $('#settings-view').classList.add('hidden');
  detailsView.classList.add('hidden');
  formView.classList.remove('hidden');
  $('#add-button').classList.add('hidden');
  const title = restoring ? 'Восстановить подписку' : existing ? 'Редактировать' : 'Новая подписка';
  const formName = options.suggestedName || subscriptionName(s);
  formView.innerHTML =
    '<div class="form-head"><button type="button" class="form-cancel" id="cancel-form">Отмена</button><h2>' +
    title +
    '</h2><button type="button" class="form-cancel" id="save-sub">Сохранить</button></div>' +
    '<div class="form-group">' +
    '<div class="form-field"><label for="f-status">Статус</label><select id="f-status"><option value="active"' +
    (s.status === 'active' ? ' selected' : '') +
    '>Действующая</option><option value="trial"' +
    (s.status === 'trial' ? ' selected' : '') +
    '>Пробная</option><option value="cancelled"' +
    (s.status === 'cancelled' ? ' selected' : '') +
    '>Отменённая</option><option value="done"' +
    (s.status === 'done' ? ' selected' : '') +
    '>Завершённая</option></select></div>' +
    '<div class="form-field"><label for="f-name">Название *</label><input id="f-name" maxlength="240" placeholder="Например, Spotify" value="' +
    esc(formName) +
    '" autocomplete="off"><div id="suggestions" class="suggestions hidden"></div></div>' +
    '<div class="form-field"><label for="f-url">Сервис или URL</label><input id="f-url" maxlength="2048" placeholder="https://..." value="' +
    esc(s.url || '') +
    '"></div>' +
    '<div class="form-field" id="price-row"><label for="f-price">Цена *</label><div class="price-control"><input id="f-price" type="text" maxlength="24" inputmode="decimal" placeholder="0" value="' +
    esc(s.status === 'trial' ? '' : s.price) +
    '"><div class="segmented"><button type="button" data-form-currency="RUB" class="' +
    (s.currency === 'RUB' ? 'selected' : '') +
    '">₽</button><button type="button" data-form-currency="USD" class="' +
    (s.currency === 'USD' ? 'selected' : '') +
    '">$</button><button type="button" data-form-currency="EUR" class="' +
    (s.currency === 'EUR' ? 'selected' : '') +
    '">€</button></div></div></div>' +
    '<div class="form-field" id="next-row"><label for="f-next">Дата продления</label><input id="f-next" type="date" value="' +
    esc(s.next) +
    '"></div>' +
    '<div class="form-field" id="period-row"><label for="f-period">Периодичность</label><select id="f-period"><option value="month"' +
    (s.period === 'month' ? ' selected' : '') +
    '>Ежемесячно</option><option value="week"' +
    (s.period === 'week' ? ' selected' : '') +
    '>Еженедельно</option><option value="year"' +
    (s.period === 'year' ? ' selected' : '') +
    '>Ежегодно</option><option value="once"' +
    (s.period === 'once' ? ' selected' : '') +
    '>Разовый платёж</option><option value="other"' +
    (s.period === 'other' ? ' selected' : '') +
    '>Другая</option></select></div>' +
    '<div class="form-field" id="interval-row"><label for="f-interval">Интервал, дней</label><input id="f-interval" type="number" min="1" max="36600" step="1" value="' +
    esc(needsInterval(s) ? '' : s.interval || 30) +
    '"></div>' +
    '<div class="form-field" id="end-row"><label for="f-end">Действует до</label><input id="f-end" type="date" value="' +
    esc(s.endDate || s.next) +
    '"></div>' +
    '<div class="form-field" id="trial-row"><label for="f-trial-end">Пробный период до</label><input id="f-trial-end" type="date" value="' +
    esc(s.trialEnd || s.next) +
    '"></div>' +
    '<div class="form-field"><label for="f-comment">Комментарий</label><input id="f-comment" maxlength="4096" placeholder="Необязательно" value="' +
    esc(s.comment || '') +
    '"></div>' +
    '</div><p class="form-hint" id="auto-hint">Автоперенос меняет только дату в приложении и не подтверждает фактическую оплату.</p><p class="form-hint hidden" id="one-time-hint">Разовый платёж учитывается по 1/12 стоимости в течение 12 месяцев с месяца платежа.</p>' +
    '<div class="form-group" id="auto-group"><div class="settings-row"><span><b>Перенос даты</b><small>Как обновлять дату после продления</small></span></div><div class="form-options"><label class="check-option"><input type="radio" name="auto" value="true"' +
    (s.auto ? ' checked' : '') +
    '> Автоматически</label><label class="check-option"><input type="radio" name="auto" value="false"' +
    (!s.auto ? ' checked' : '') +
    '> Подтверждать вручную</label></div></div>' +
    '<div class="form-group"><div class="settings-row"><span><b>Напоминания</b><small>Можно выбрать несколько вариантов</small></span></div><div class="form-options"><label class="check-option"><input type="checkbox" name="alert" value="2"' +
    ((s.alerts || []).includes(2) ? ' checked' : '') +
    '> За 2 дня</label><label class="check-option"><input type="checkbox" name="alert" value="1"' +
    ((s.alerts || []).includes(1) ? ' checked' : '') +
    '> За 1 день</label><label class="check-option"><input type="checkbox" name="alert" value="0"' +
    ((s.alerts || []).includes(0) ? ' checked' : '') +
    '> В день</label></div></div><button type="button" class="primary-button" style="width:100%" id="save-bottom">Сохранить подписку</button>';

  const updateStatusFields = () => {
    const status = $('#f-status').value,
      trial = status === 'trial',
      cancelled = status === 'cancelled',
      done = status === 'done',
      limited = trial || cancelled,
      once = $('#f-period').value === 'once';
    $('#next-row label').textContent = translateText(once ? 'Дата платежа' : 'Дата продления');
    $('#price-row').classList.toggle('hidden', trial);
    $('#next-row').classList.toggle('hidden', limited);
    $('#period-row').classList.toggle('hidden', limited);
    $('#interval-row').classList.toggle('hidden', limited || $('#f-period').value !== 'other');
    $('#end-row').classList.toggle('hidden', !cancelled);
    $('#trial-row').classList.toggle('hidden', !trial);
    $('#one-time-hint').classList.toggle('hidden', limited || !once);
    const hideAuto = limited || done || once;
    $('#auto-group').classList.toggle('hidden', hideAuto);
    $('#auto-hint').classList.toggle('hidden', hideAuto);
    $('#f-price').required = !trial;
    if (trial && !$('#f-trial-end').value)
      $('#f-trial-end').value = $('#f-next').value || advanceDate(iso(0), s);
    if (cancelled && !$('#f-end').value)
      $('#f-end').value = $('#f-next').value || advanceDate(iso(0), s);
  };

  formView.oninput = formView.onchange = () => {
    screenState.formDirty = true;
  };

  const nameInput = $('#f-name'),
    urlInput = $('#f-url'),
    suggestionHost = $('#suggestions');
  function showSuggestions(query, showCatalog = true) {
    const q = String(query || '').trim(),
      url = urlInput.value;
    if (!q) {
      suggestionHost.classList.add('hidden');
      return;
    }
    const archived = findArchivedMatch(q, url, existing && existing.id);
    const matches = showCatalog
      ? catalogEntries()
          .filter((c) => serviceMatches(c, q))
          .sort((a, b) => serviceSearchRank(a, q) - serviceSearchRank(b, q))
          .slice(0, 6)
      : [];
    if (!archived && !matches.length) {
      suggestionHost.classList.add('hidden');
      return;
    }
    const archiveMarkup = archived
      ? '<div class="archive-match"><div><b>' +
        esc(subscriptionName(archived)) +
        translate('is_already_in_the_archive') +
        '</b><small>' +
        translate('you_can_restore_it_and_update_its_details') +
        '</small></div><button type="button" class="outline-button" data-restore-archived="' +
        esc(archived.id) +
        '">' +
        translate('restore') +
        '</button><button type="button" class="plain-button" data-create-separately>' +
        translate('create_separately') +
        '</button></div>'
      : '';
    suggestionHost.innerHTML =
      archiveMarkup +
      matches
        .map(
          (c, i) =>
            '<button class="suggestion" type="button" data-suggest="' +
            i +
            '">' +
            catalogLogoMarkup(c) +
            '<span><b>' +
            esc(displayServiceName(c)) +
            '</b><small>' +
            esc(c.url || 'Сайт не указан') +
            '</small></span></button>',
        )
        .join('');
    suggestionHost.classList.remove('hidden');
    translateSubtree(suggestionHost);
    suggestionHost
      .querySelector('[data-restore-archived]')
      ?.addEventListener('click', () => restoreArchivedSubscription(archived.id));
    suggestionHost
      .querySelector('[data-create-separately]')
      ?.addEventListener('click', () => suggestionHost.classList.add('hidden'));
    suggestionHost.querySelectorAll('[data-suggest]').forEach(
      (button, index) =>
        (button.onclick = () => {
          const c = matches[index];
          nameInput.value = displayServiceName(c);
          urlInput.value = c.url || '';
          autoFilledUrl = !!c.url;
          selectedCatalogId = c.id;
          screenState.formDirty = true;
          showSuggestions(c.name, false);
          translateSubtree(suggestionHost);
        }),
    );
  }

  let committed = false;
  const saveForm = async (confirmedDuplicate = false, confirmedPast = false) => {
    if (committed || formView.classList.contains('hidden')) return;
    const name = nameInput.value.trim(),
      status = $('#f-status').value,
      priceText = $('#f-price').value.trim().replace(/\s/g, '').replace(',', '.'),
      price = status === 'trial' ? 0 : Number(priceText);
    if (name.length > 240 || $('#f-comment').value.trim().length > 4096) {
      toast('Сократите название или комментарий');
      return;
    }
    if (!name) {
      inlineError('f-name', 'Укажите название подписки');
      return;
    }
    if (status !== 'trial') {
      if (priceText === '') {
        inlineError('f-price', 'Укажите цену');
        return;
      }
      if (!/^\d+(?:\.\d{1,2})?$/.test(priceText) || !Number.isSafeInteger(Math.round(price * 100))) {
        inlineError('f-price', translate('enter_a_nonnegative_amount_e_g_1_299'));
        return;
      }
    }
    const rawUrl = urlInput.value.trim();
    let normalizedUrl = '';
    if (rawUrl) {
      normalizedUrl = normalizeWebUrl(rawUrl);
      if (!normalizedUrl || normalizedUrl.length > 2048) {
        inlineError('f-url', 'Проверьте адрес сайта');
        return;
      }
    }
    const trialEnd = $('#f-trial-end').value,
      endDate = $('#f-end').value;
    if (status === 'trial' && !trialEnd) {
      inlineError('f-trial-end', 'Укажите дату окончания пробного периода');
      return;
    }
    if (status === 'cancelled' && !endDate) {
      inlineError('f-end', 'Укажите дату окончания подписки');
      return;
    }
    const selectedPeriod = $('#f-period').value || s.period || 'month';
    const limited = status === 'trial' || status === 'cancelled';
    const next = limited ? (status === 'trial' ? trialEnd : endDate) : $('#f-next').value;
    if (!isValidDateKey(next)) {
      inlineError(
        status === 'trial' ? 'f-trial-end' : status === 'cancelled' ? 'f-end' : 'f-next',
        'Укажите корректную дату',
      );
      return;
    }
    const rawInterval = $('#f-interval').value;
    if (!limited && selectedPeriod === 'other' && !validInterval(rawInterval)) {
      toast('Введите целое число дней от 1 до 36 600');
      inlineError('f-interval', 'Введите целое число дней от 1 до 36 600');
      return;
    }
    if (!existing && !confirmedDuplicate) {
      const duplicate = model.user.subscriptions.find(
        (item) =>
          isVisible(item) &&
          item.status === 'active' &&
          ((normalizeServiceName(name) &&
            normalizeServiceName(subscriptionName(item)) === normalizeServiceName(name)) ||
            name.toLowerCase() === item.name.toLowerCase() ||
            (selectedCatalogId && item.catalogId === selectedCatalogId)),
      );
      if (duplicate) return warnDuplicate(duplicate, () => saveForm(true, confirmedPast));
    }
    if (!existing && !confirmedPast && status === 'active' && next < iso()) {
      const automatic =
        selectedPeriod !== 'once' &&
        document.querySelector('input[name="auto"]:checked')?.value === 'true';
      return confirmDialog(
        translate('past_date'),
        automatic
          ? translate('automatic_renewal_will_move_the_date_to_the')
          : translate('this_entry_will_be_overdue_continue'),
        translate('save'),
        () => saveForm(true, true),
      );
    }
    const billingDay =
      existing && next === s.next && isValidBillingDay(s.billingDay)
        ? s.billingDay
        : dateDay(next) || s.billingDay;
    const updated = {
      ...s,
      id: (existing && existing.id) || 'sub-' + crypto.randomUUID(),
      name,
      url: normalizedUrl,
      price,
      currency: s.currency,
      next,
      period: selectedPeriod,
      billingDay,
      interval: selectedPeriod === 'other' && validInterval(rawInterval) ? Number(rawInterval) : 30,
      status,
      auto: document.querySelector('input[name="auto"]:checked')?.value === 'true',
      comment: $('#f-comment').value.trim(),
      alerts: $$('input[name="alert"]:checked').map((x) => Number(x.value)),
      endDate: endDate || s.endDate || '',
      trialEnd: trialEnd || s.trialEnd || '',
      archived: !!s.archived,
    };
    const previous = structuredClone(model.snapshot);
    const found = findCatalogService(name);
    updated.icon = found?.logo || name.slice(0, 1).toUpperCase();
    updated.catalogId = found?.id || '';
    updated.catalogNameLocalized = !!found && selectedCatalogId === found.id;
    updated.iconData = found?.iconData ? '' : s.iconData || '';
    if (existing) {
      const original = find(existing.id);
      if (!original) {
        toast('Запись в архиве больше не найдена');
        return;
      }
      Object.assign(original, updated);
    } else {
      model.user.subscriptions.push(updated);
    }
    if (options.restoring) screenState.tab = 'main';
    if (!existing || options.restoring) {
      screenState.query = '';
      $('#search-input').value = '';
      model.preferences.filter = 'all';
    }
    committed = true;
    if (!(await save())) {
      committed = false;
      model.snapshot = previous;
      $('#search-input').value = screenState.query || '';
      return;
    }
    screenState.formDirty = false;
    render();
    revealCard(updated.id);
    if (!existing || options.restoring) {
      const added = $$('#subscriptions-list [data-open]').find((el) => el.dataset.open === updated.id);
      added?.classList.add('new-card');
    }
    if (options.restoring) {
      const index = previous.subscriptions.findIndex((item) => item.id === updated.id);
      allowUndo('Подписка восстановлена', previous.subscriptions[index], index);
    } else toast(existing ? 'Изменения сохранены' : 'Подписка добавлена');
    if (status === 'done' && !updated.archived) {
      confirmDialog(
        'Переместить подписку в архив?',
        'Подписка будет завершена и исключена из месячной суммы. Её можно будет восстановить позже.',
        'В архив',
        () => {
          const saved = find(updated.id);
          if (saved) changeRecord(updated.id, 'archive');
        },
        'Оставить в списке',
      );
    }
  };

  $('#cancel-form').onclick = returnToPreviousView;
  $('#f-period').onchange = () => {
    const isNew = !existing;
    if (isNew && !dateEdited) {
      const rule = { period: $('#f-period').value, interval: Number($('#f-interval').value) || 30 };
      const calculated = advanceDate(iso(0), rule);
      $('#f-next').value = calculated;
      if ($('#f-status').value === 'trial') $('#f-trial-end').value = calculated;
      if ($('#f-status').value === 'cancelled') $('#f-end').value = calculated;
    }
    updateStatusFields();
  };
  let dateEdited = false;
  $('#f-next').oninput = () => {
    dateEdited = true;
  };
  $('#f-interval').oninput = () => {
    const interval = $('#f-interval').value;
    if (!existing && !dateEdited && validInterval(interval))
      $('#f-next').value = advanceDate(iso(0), { period: 'other', interval });
  };
  $('#f-status').onchange = updateStatusFields;
  $('#f-trial-end').onchange = () => {
    $('#f-next').value = $('#f-trial-end').value;
  };
  $$('[data-form-currency]').forEach(
    (button) =>
      (button.onclick = () => {
        screenState.formDirty = true;
        s.currency = button.dataset.formCurrency;
        $$('[data-form-currency]').forEach((x) => x.classList.toggle('selected', x === button));
      }),
  );
  nameInput.oninput = () => {
    const match = findCatalogService(nameInput.value);
    selectedCatalogId = match?.id || '';
    if (match) {
      if (!urlInput.value.trim() || autoFilledUrl) {
        urlInput.value = match.url || '';
        autoFilledUrl = !!match.url;
      }
    } else if (autoFilledUrl) {
      urlInput.value = '';
      autoFilledUrl = false;
    }
    showSuggestions(nameInput.value);
  };
  nameInput.onfocus = () => showSuggestions(nameInput.value);
  urlInput.oninput = () => {
    autoFilledUrl = false;
    showSuggestions(nameInput.value);
  };
  $('#save-sub').onclick = $('#save-bottom').onclick = () => saveForm();
  updateStatusFields();
  translateSubtree(formView);
  prepareInputs(!existing);
}

function inlineError(id, message) {
  const input = $('#' + id),
    field = input.closest('.form-field');
  field.querySelector('.field-error')?.remove();
  const error = document.createElement('small');
  error.className = 'field-error';
  error.id = id + '-error';
  error.role = 'alert';
  error.textContent = translateText(message);
  field.append(error);
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', error.id);
  input.focus();
  field.scrollIntoView({ block: 'nearest' });
  input.addEventListener(
    'input',
    () => {
      error.remove();
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    },
    { once: true },
  );
}
function prepareInputs(isNew) {
  const steps = [
    'f-name',
    'f-url',
    'f-price',
    'f-next',
    'f-interval',
    'f-end',
    'f-trial-end',
    'f-comment',
  ];
  for (const id of steps) {
    const field = $('#' + id);
    field.enterKeyHint = id === 'f-comment' ? 'done' : 'next';
    field.onkeydown = (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      $('#suggestions')?.classList.add('hidden');
      const next = steps
        .slice(steps.indexOf(id) + 1)
        .map((key) => $('#' + key))
        .find((el) => el.getClientRects().length);
      if (next) next.focus();
      else field.blur();
    };
  }
  for (const id of ['f-next', 'f-end', 'f-trial-end']) {
    const input = $('#' + id),
      field = input.closest('.form-field');
    const picks = document.createElement('div');
    picks.className = 'date-picks';
    for (const [offset, key] of [
      [0, 'date_today'],
      [1, 'date_tomorrow'],
      [7, 'date_week'],
      [null, 'date_month'],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = translate(key);
      b.onclick = () => {
        input.value = offset === null ? advanceDate(iso(), { period: 'month' }) : iso(offset);
        for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
      };
      picks.append(b);
    }
    field.append(picks);
  }
  formView.scrollTop = 0;
  if (isNew) $('#f-name').focus({ preventScroll: true });
}
function warnDuplicate(duplicate, proceed) {
  const name = subscriptionName(duplicate);
  const root = $('#dialog-root');
  confirmDialog(
    translate('existing_subscription'),
    name + ' · ' + money(duplicate.price, duplicate.currency) + ' ' + periodLabel(duplicate),
    translate('add_another'),
    proceed,
  );
  const open = document.createElement('button');
  open.className = 'outline-button duplicate-open';
  open.textContent = translate('open_existing');
  open.onclick = () =>
    confirmDialog(
      translate('open_subscription'),
      translate('your_new_entry_will_be_discarded'),
      translate('open'),
      () => {
        screenState.formDirty = false;
        openDetail(duplicate.id);
      },
    );
  root.querySelector('.dialog-actions').before(open);
}

export { openForm };
