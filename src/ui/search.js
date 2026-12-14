import { render } from '../ui/routes.js';
import { model } from '../core/state.js';
import { daysUntil, subscriptionDate, dayNumber } from '../subscriptions/dates.js';
import { subscriptionName } from '../catalog/services.js';
import { appLocale } from '../locales/format.js';
import { monthlyEquivalent } from '../subscriptions/calculations.js';
import { $, $$ } from './dom.js';
import { translate } from '../locales/translate.js';
import { save } from '../storage/persistence.js';

const sortOptions = {
  early: 'choice_early',
  late: 'choice_late',
  expensive: 'choice_expensive',
  cheap: 'choice_cheap',
  az: 'choice_az',
  za: 'choice_za',
};
const filterOptions = {
  all: 'choice_all',
  active: 'choice_active',
  soon: 'choice_soon',
  trial: 'choice_trial',
  cancelled: 'choice_cancelled',
  overdue: 'choice_overdue',
  done: 'choice_done',
  manual: 'choice_manual',
};
function matchesFilter(s) {
  switch (model.preferences.filter) {
    case 'all':
      return true;
    case 'soon':
      return s.status !== 'done' && daysUntil(subscriptionDate(s)) <= 7;
    case 'overdue':
      return s.status === 'active' && daysUntil(s.next) < 0;
    case 'manual':
      return s.status === 'active' && !s.auto && s.period !== 'once';
    default:
      return s.status === model.preferences.filter;
  }
}
function compareSubscriptions(a, b) {
  const mode = model.preferences.sortMode;
  if (mode === 'az' || mode === 'za')
    return (
      (mode === 'az' ? 1 : -1) *
      subscriptionName(a).localeCompare(subscriptionName(b), appLocale(), {
        numeric: true,
        sensitivity: 'base',
      })
    );
  if (mode === 'cheap' || mode === 'expensive') {
    const x = monthlyEquivalent(a),
      y = monthlyEquivalent(b);
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    if (x !== y) return (mode === 'cheap' ? 1 : -1) * (x - y);
  }
  return (mode === 'late' ? -1 : 1) * (dayNumber(subscriptionDate(a)) - dayNumber(subscriptionDate(b)));
}
function updateListTools(query) {
  const extra = !['all', 'active', 'soon'].includes(model.preferences.filter);
  const filter = $('#more-filters'),
    sort = $('#sort-button');
  filter.disabled = !!query;
  filter.classList.toggle('chosen', extra && !query);
  sort.classList.toggle('chosen', model.preferences.sortMode !== 'early');
  for (const [button, label] of [
    [filter, translate('filters')],
    [sort, translate('sort') + ' · ' + translate(sortOptions[model.preferences.sortMode])],
  ]) {
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  $('#extra-filter')?.remove();
  if (extra) {
    const tag = document.createElement('button');
    tag.id = 'extra-filter';
    tag.className = 'pill selected';
    tag.dataset.filter = 'all';
    tag.textContent = translate(filterOptions[model.preferences.filter]) + ' ×';
    $('#filters').append(tag);
  }
  $$('#filters .pill').forEach((p) =>
    p.setAttribute('aria-pressed', String(p.classList.contains('selected'))),
  );
}
function showChoices(type) {
  const sorting = type === 'sort',
    choices = sorting ? sortOptions : filterOptions;
  const selected = sorting ? model.preferences.sortMode : model.preferences.filter;
  const title = sorting ? translate('sort_by') : translate('filters');
  const root = $('#dialog-root');
  root.innerHTML =
    '<div class="dialog-backdrop choice-layer"><div class="dialog choice-sheet" role="dialog" aria-modal="true" aria-labelledby="choice-title"><h3 id="choice-title">' +
    title +
    '</h3>' +
    Object.entries(choices)
      .map(
        ([key, label]) =>
          '<button data-choice="' +
          key +
          '" aria-pressed="' +
          (key === selected) +
          '">' +
          translate(label) +
          '</button>',
      )
      .join('') +
    (sorting ? '<p>' + translate('monthly_cost_in_the_selected_currency_missing_rates') + '</p>' : '') +
    '<button class="cancel">' +
    translate('cancel') +
    '</button></div></div>';
  const close = () => {
    root.replaceChildren();
    $(sorting ? '#sort-button' : '#more-filters').focus();
  };
  root.querySelector('.choice-layer').onclick = (e) => {
    if (e.target.matches('.choice-layer,.cancel')) return close();
    const key = e.target.dataset.choice;
    if (!key) return;
    if (sorting) model.preferences.sortMode = key;
    else model.preferences.filter = key;
    close();
    save();
    render();
  };
  root.querySelector('[aria-pressed=true]').focus();
}

export { filterOptions, sortOptions, matchesFilter, compareSubscriptions, updateListTools, showChoices };
