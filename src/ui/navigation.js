import { find } from '../subscriptions/lookup.js';
import { renderSearchResults, openDetail } from '../ui/routes.js';
import { screenState, persistence } from '../core/state.js';
import { formView, detailsView, $, $$ } from './dom.js';

import { confirmDialog } from './dialogs.js';
import { pullUpdates } from '../storage/persistence.js';
import { translateSubtree } from '../locales/translate.js';

function canReturnToPreviousView() {
  return (
    document.body.classList.contains('form-open') ||
    document.body.classList.contains('detail-open') ||
    document.body.classList.contains('catalog-open')
  );
}

function performReturnToPreviousView() {
  if (document.body.classList.contains('form-open')) {
    const id = screenState.formReturnId,
      tab = screenState.formReturnTab;
    screenState.formReturnId = null;
    screenState.formReturnTab = 'main';
    screenState.formDirty = false;
    formView.classList.add('hidden');
    document.body.classList.remove('form-open');
    if (id && find(id)) {
      openDetail(id);
      return;
    }
    activateTab(tab);
    return;
  }
  if (document.body.classList.contains('detail-open')) {
    activateTab(screenState.tab);
    return;
  }
  if (document.body.classList.contains('catalog-open')) activateTab('settings');
}

function returnToPreviousView() {
  if (document.body.classList.contains('form-open') && screenState.formDirty) {
    confirmDialog(
      'Отменить изменения?',
      'Введённые данные не сохранены и будут потеряны.',
      'Выйти',
      () => performReturnToPreviousView(),
      'Продолжить',
    );
    return;
  }
  performReturnToPreviousView();
}

function returnTargetView() {
  if (document.body.classList.contains('form-open'))
    return screenState.formReturnId && find(screenState.formReturnId) ? detailsView : $('#main-view');
  if (document.body.classList.contains('detail-open'))
    return $(`#${screenState.tab === 'archive' ? 'archive' : 'main'}-view`);
  if (document.body.classList.contains('catalog-open')) return $('#settings-view');
  return null;
}

function activateTab(tab) {
  document.body.classList.remove('form-open', 'detail-open', 'catalog-open');
  screenState.tab = tab;
  $('#search-input').value =
    tab === 'archive' ? screenState.archiveQuery : tab === 'main' ? screenState.query : '';
  $$('.tab').forEach((b) => {
    const active = b.dataset.tab === tab;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('#main-view').classList.toggle('hidden', tab !== 'main');
  $('#archive-view').classList.toggle('hidden', tab !== 'archive');
  $('#settings-view').classList.toggle('hidden', tab !== 'settings');
  $('#catalog-view').classList.add('hidden');
  detailsView.classList.add('hidden');
  formView.classList.add('hidden');
  $('#page-title').textContent =
    tab === 'archive' ? 'Архив' : tab === 'settings' ? 'Настройки' : 'Подписки';
  $('.top-actions').classList.toggle('hidden', tab === 'settings');
  $('#add-button').classList.toggle('hidden', tab !== 'main');
  $('#search-row').classList.toggle(
    'hidden',
    !['main', 'archive'].includes(tab) || !$('#search-input').value,
  );
  if (persistence.refreshQueued) queueMicrotask(pullUpdates);
  translateSubtree(document.body);
}

function initNavigation() {
  const input = $('#search-input'),
    row = $('#search-row');
  function query(value) {
    input.value = value;
    if (screenState.tab === 'archive') screenState.archiveQuery = value;
    else screenState.query = value;
    renderSearchResults();
    $('#' + screenState.tab + '-view').scrollTop = 0;
  }
  function closeSearch() {
    query('');
    row.classList.add('hidden');
    input.blur();
  }
  $('#search-toggle').onclick = () => {
    if (!row.classList.contains('hidden')) return closeSearch();
    row.classList.remove('hidden');
    input.focus();
  };
  input.oninput = () => query(input.value);
  $('#clear-search').onclick = () => {
    query('');
    input.focus();
  };
  $$('.tab').forEach(
    (b) =>
      (b.onclick = () => {
        const tab = b.dataset.tab;
        if (screenState.tab !== tab) return activateTab(tab);
        if (!row.classList.contains('hidden')) return closeSearch();
        $('#' + tab + '-view').scrollTo({
          top: 0,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
      }),
  );
  const modal = $('#dialog-root');
  const layered = () =>
    canReturnToPreviousView() || modal.childElementCount || !row.classList.contains('hidden');
  function back() {
    if (modal.childElementCount) modal.replaceChildren();
    else if (canReturnToPreviousView()) returnToPreviousView();
    else if (!row.classList.contains('hidden')) closeSearch();
  }
  // Keep one browser-history entry while any temporary layer is open.
  let releasing = false;
  function guard() {
    if (releasing) return;
    if (layered() && !history.state?.subioLayer) history.pushState({ subioLayer: true }, '');
    else if (!layered() && history.state?.subioLayer) {
      releasing = true;
      history.back();
    }
  }
  const observer = new MutationObserver(guard);
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  observer.observe(row, { attributes: true, attributeFilter: ['class'] });
  observer.observe(modal, { childList: true });
  window.addEventListener('popstate', () => {
    if (!releasing) back();
    releasing = false;
    guard();
  });
  window.addEventListener('beforeunload', (e) => {
    if (document.body.classList.contains('form-open') && screenState.formDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  guard();
}

export { canReturnToPreviousView, returnTargetView, returnToPreviousView, activateTab, initNavigation };
