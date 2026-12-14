import { initNavigation } from './navigation.js';
import { $, $$ } from './dom.js';
import { openServiceCatalog } from './catalog.js';
import { openForm } from './forms.js';
import { screenState, model } from '../core/state.js';
import { save } from '../storage/persistence.js';
import { renderList } from './cards.js';
import { showChoices } from './search.js';
import { renderTotal, openManualRateDialog, refreshRate } from '../services/currency.js';
import { render, refreshVisibleData } from './render.js';
import { applyTheme } from './theme.js';
import { exportBackup, importBackup } from '../storage/backup.js';

function bindUI() {
  initNavigation();
  $('#open-service-catalog').onclick = () => openServiceCatalog();
  $('#empty-add').onclick = () => openForm(null, { suggestedName: (screenState.query || '').trim() });
  $('#add-button').onclick = () => openForm();
  $('#filters').onclick = (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    model.preferences.filter = b.dataset.filter;
    $$('#filters .pill').forEach((p) =>
      p.classList.toggle(
        'selected',
        p.id !== 'extra-filter' && p.dataset.filter === model.preferences.filter,
      ),
    );
    save();
    renderList();
  };
  $('#sort-button').onclick = () => showChoices('sort');
  $('#more-filters').onclick = () => showChoices('filter');
  $$('.currency-switch button').forEach(
    (b) =>
      (b.onclick = () => {
        model.preferences.currency = b.dataset.currency;
        $$('.currency-switch button').forEach((x) => x.classList.toggle('selected', x === b));
        save();
        renderTotal();
      }),
  );
  $('#add-position').onchange = (e) => {
    model.preferences.addPosition = e.target.value;
    save();
    render();
  };
  $('#show-period').onchange = (e) => {
    model.preferences.showPeriod = e.target.checked;
    save();
    renderList();
  };
  $('#show-comment').onchange = (e) => {
    model.preferences.showComment = e.target.checked;
    save();
    renderList();
  };
  $('#show-icons').onchange = (e) => {
    model.preferences.showIcons = e.target.checked;
    save();
    render();
  };
  $('#language-mode').onchange = (e) => {
    model.preferences.language = e.target.value;
    save();
    render();
    if (document.body.classList.contains('catalog-open')) openServiceCatalog();
  };
  $('#tab-transparency').oninput = (e) => {
    model.preferences.navTransparency = Math.min(70, Math.max(0, Number(e.target.value)));
    $('#tab-transparency-value').textContent = model.preferences.navTransparency + '%';
    document.documentElement.style.setProperty(
      '--dock-alpha',
      (1 - model.preferences.navTransparency / 100).toFixed(2),
    );
    save();
  };

  $('#theme-mode').onchange = (e) => {
    model.preferences.theme = e.target.value;
    applyTheme();
    save();
  };
  $('#manual-rate').onclick = openManualRateDialog;
  $('#rate-mode').onchange = async (e) => {
    if (e.target.value === 'manual') {
      e.target.value = model.rates.rateMode;
      openManualRateDialog();
      return;
    }
    model.rates.rateMode = 'auto';
    if (!(await save())) {
      model.rates.rateMode = 'manual';
      renderTotal();
      return;
    }
    renderTotal();
    refreshRate(true);
  };
  $('#refresh-rate').onclick = () => refreshRate(true);
  $('#export-data').onclick = exportBackup;
  $('#import-data-button').onclick = () => $('#import-data').click();
  $('#import-data').onchange = (event) => {
    const file = event.target.files?.[0];
    if (file) importBackup(file);
  };

  window.addEventListener('online', () => {
    renderTotal();
    refreshRate();
  });
  window.addEventListener('offline', renderTotal);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshVisibleData();
      refreshRate();
    }
  });
  setInterval(
    () => {
      refreshVisibleData();
      refreshRate();
    },
    60 * 60 * 1000,
  );
}
export { bindUI };
