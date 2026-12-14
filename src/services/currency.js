import { ratesUrl, rateLifetime, manualRefreshDelay } from '../core/config.js';
import { model } from '../core/state.js';
import { iso } from '../subscriptions/dates.js';
import { monthlyEquivalent } from '../subscriptions/calculations.js';
import { $, esc } from '../ui/dom.js';
import { money, appLanguage, appLocale } from '../locales/format.js';
import { translate, translateText, translateSubtree } from '../locales/translate.js';
import { DAY } from '../core/config.js';
import { needsInterval } from '../subscriptions/validation.js';
import { retryNotice, toast } from '../ui/dialogs.js';
import { save } from '../storage/persistence.js';

function renderTotal() {
  const activeForTotal = model.user.subscriptions.filter(
    (s) => !s.archived && s.status !== 'done' && s.status !== 'cancelled',
  );
  const today = iso(0);
  const values = activeForTotal.map((s) => monthlyEquivalent(s, today));
  const incomplete = values.some((v) => v === null);
  const sum = values.reduce((a, v) => a + (v || 0), 0);
  const total = $('#monthly-total'),
    nextText = incomplete ? '—' : money(sum, model.preferences.currency);
  if (total.textContent !== nextText) {
    total.textContent = nextText;
    total.closest('.monthly-heading').classList.toggle('wide-total', nextText.length > 10);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      total.animate(
        [
          { opacity: 0.55, translate: '0 3px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 260, easing: 'ease-out' },
      );
  }

  const lang = appLanguage();
  $('#offline-label').classList.toggle('hidden', navigator.onLine);
  $('#rate-mode').value = model.rates.rateMode;
  $('#refresh-rate').disabled =
    model.rates.rateMode === 'manual' || $('#refresh-rate').hasAttribute('aria-busy');
  $('#rate-hint').textContent =
    model.rates.rateMode === 'manual'
      ? translate('the_rate_stays_fixed_until_you_change_modes')
      : translate('updates_about_once_a_day_offline_the_saved');
  const timestamp = model.rates.rateSourceAt || model.rates.rateFetchedAt;
  const age = timestamp && !model.rates.rateManual ? (Date.now() - timestamp) / DAY : 0;
  const rateDate = model.rates.rateManual
    ? lang === 'en'
      ? 'set manually'
      : 'вручную'
    : timestamp && Number.isFinite(new Date(timestamp).getTime())
      ? new Intl.DateTimeFormat(appLocale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(
          new Date(timestamp),
        )
      : model.rates.rateDate || (lang === 'en' ? 'date unavailable' : 'дата не указана');

  const parts = [];
  if (model.rates.rate) parts.push(`1 $ = ${model.rates.rate.toFixed(2)} ₽`);
  if (model.rates.eurRate) parts.push(`1 € = ${model.rates.eurRate.toFixed(2)} ₽`);

  let rateLabel;
  if (parts.length) {
    rateLabel =
      lang === 'en'
        ? `Rate: ${parts.join(' · ')} · ${esc(rateDate)}`
        : `Курс: ${parts.join(' · ')} · ${esc(rateDate)}`;
  } else {
    rateLabel = lang === 'en' ? 'Exchange rate has not been loaded yet' : 'Курс обмена ещё не загружен';
  }
  $('#rate-note').innerHTML = parts.length
    ? `<span>${rateLabel}</span>${model.rates.rateManual ? '' : `<a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">${lang === 'en' ? 'Rate source' : 'Источник курса'}</a>`}`
    : rateLabel;
  if (activeForTotal.some(needsInterval))
    $('#rate-note').textContent =
      lang === 'en'
        ? 'Correct the payment interval to see your total'
        : 'Исправьте интервал платежа, чтобы увидеть итог';
  $('#settings-rate').textContent = parts.length
    ? `${parts.join(' · ')} · ${rateDate}`
    : lang === 'en'
      ? 'No rate loaded yet'
      : 'Курс ещё не загружен';
  for (const target of [$('#rate-note'), $('#settings-rate')]) {
    if (parts.length && age >= 3) {
      const warning = document.createElement('strong');
      warning.className = 'stale-rate';
      warning.textContent =
        age > 7 ? translate('rate_over_a_week_old_totals_may_be') : translate('outdated_rate');
      target.append(warning);
    }
  }
  if (!parts.length || (incomplete && !activeForTotal.some(needsInterval))) {
    const manual = document.createElement('button');
    manual.className = 'plain-button enter-rate';
    manual.textContent = translate('set_rate');
    manual.onclick = openManualRateDialog;
    $('#rate-note').append(manual);
  }
}

let rateRequest = 0;
async function refreshRate(force = false) {
  if (model.rates.rateMode === 'manual') return;
  if (!navigator.onLine) {
    if (force)
      retryNotice(
        model.rates.rate
          ? 'Нет интернета — использую сохранённый курс'
          : 'Нет интернета, курс пока не загружен',
        () => refreshRate(true),
      );
    return;
  }
  const age = model.rates.rateFetchedAt ? Date.now() - model.rates.rateFetchedAt : Infinity;
  if (
    !model.rates.rateManual &&
    model.rates.rateFetchedAt &&
    (force ? age < manualRefreshDelay : age < rateLifetime)
  ) {
    if (force) toast('Курс обновлялся менее часа назад');
    return;
  }
  const button = $('#refresh-rate');
  const request = ++rateRequest;
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = translateText('Загрузка…');
  }
  try {
    const response = await fetch(ratesUrl, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    if (request !== rateRequest || model.rates.rateMode === 'manual') return;
    const rate = Number(data?.rates?.RUB);
    const eurPerUsd = Number(data?.rates?.EUR);
    if (
      data.result !== 'success' ||
      !Number.isFinite(rate) ||
      rate <= 0 ||
      !Number.isFinite(rate / eurPerUsd) ||
      eurPerUsd <= 0
    )
      throw new Error('Некорректный курс');
    model.rates.rate = rate;
    if (Number.isFinite(eurPerUsd) && eurPerUsd > 0) model.rates.eurRate = rate / eurPerUsd;
    model.rates.rateManual = false;
    model.rates.rateSourceAt = Number(data.time_last_update_unix)
      ? Number(data.time_last_update_unix) * 1000
      : Date.now();
    model.rates.rateDate = new Intl.DateTimeFormat(appLocale(), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(model.rates.rateSourceAt));
    model.rates.rateFetchedAt = Date.now();
    if (!(await save())) {
      renderTotal();
      return;
    }
    renderTotal();
    if (force) toast('Курс обновлён');
  } catch {
    if (force && request === rateRequest && model.rates.rateMode !== 'manual')
      retryNotice(
        model.rates.rate ? 'Не удалось обновить — оставил последний курс' : 'Курс пока недоступен',
        () => refreshRate(true),
      );
  } finally {
    if (button && request === rateRequest) {
      button.removeAttribute('aria-busy');
      button.disabled = model.rates.rateMode === 'manual';
      button.textContent = translateText('Обновить');
    }
  }
}

function openManualRateDialog() {
  $('#dialog-root').innerHTML =
    `<div class="dialog-backdrop"><form class="dialog catalog-dialog" id="manual-rate-form">
    <h3>Курс валют вручную</h3>
    <p>Оставьте пустым валюту, которая вам не нужна.</p>
    <label>Курс USD (1 $ в ₽)<input id="manual-usd-rate" type="number" min="0.01" step="0.01" inputmode="decimal" value="${model.rates.rate ? model.rates.rate.toFixed(2) : ''}" placeholder="Например, 95.50"></label>
    <label>Курс EUR (1 € в ₽)<input id="manual-eur-rate" type="number" min="0.01" step="0.01" inputmode="decimal" value="${model.rates.eurRate ? model.rates.eurRate.toFixed(2) : ''}" placeholder="Например, 102.30"></label>
    <div class="dialog-actions"><button class="cancel" type="button">Отмена</button><button class="confirm" type="submit">Сохранить</button></div>
  </form></div>`;
  const root = $('#dialog-root');
  translateSubtree(root);
  root.querySelector('.cancel').onclick = () => (root.innerHTML = '');
  root.querySelector('.dialog-backdrop').onclick = (e) => {
    if (e.target.classList.contains('dialog-backdrop')) root.innerHTML = '';
  };
  root.querySelector('#manual-rate-form').onsubmit = async (e) => {
    e.preventDefault();
    const usdRaw = $('#manual-usd-rate').value.trim();
    const eurRaw = $('#manual-eur-rate').value.trim();
    const usd = usdRaw === '' ? null : Number(usdRaw);
    const eur = eurRaw === '' ? null : Number(eurRaw);
    if (
      (usd === null && eur === null) ||
      (usd !== null && (!Number.isFinite(usd) || usd <= 0)) ||
      (eur !== null && (!Number.isFinite(eur) || eur <= 0))
    ) {
      toast('Укажите корректный курс больше 0');
      return;
    }
    const previous = model.snapshot;
    model.snapshot = { ...model.snapshot, rateMode: 'manual' };
    model.rates.rate = usd;
    model.rates.eurRate = eur;
    model.rates.rateManual = usd !== null || eur !== null;
    model.rates.rateDate = model.rates.rateManual ? 'вручную' : null;
    model.rates.rateSourceAt = model.rates.rateManual ? Date.now() : null;
    model.rates.rateFetchedAt = model.rates.rateManual ? Date.now() : null;
    if (!(await save())) {
      model.snapshot = previous;
      return;
    }
    root.innerHTML = '';
    renderTotal();
    toast('Курс сохранён');
  };
}

export { renderTotal, refreshRate, openManualRateDialog };
