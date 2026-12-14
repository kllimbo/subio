import { applyTheme } from './theme.js';
import { processDateTransitions } from '../subscriptions/transitions.js';
import { renderTotal } from '../services/currency.js';
import { renderReminders } from '../services/reminders.js';
import { $$, $ } from './dom.js';
import { model, screenState, persistence } from '../core/state.js';
import { renderList } from './cards.js';
import { renderArchive } from './archive.js';
import { backupNote } from '../storage/backup.js';
import { updateNotificationsNote } from '../services/push.js';
import { updateCatalogSummary } from './catalog.js';
import { activateTab } from './navigation.js';
import { appLocale } from '../locales/format.js';
import { applyAppLanguage } from '../locales/translate.js';

function render() {
  applyTheme();
  processDateTransitions();
  renderTotal();
  renderReminders();
  $$('.pill').forEach((p) =>
    p.classList.toggle('selected', p.dataset.filter === model.preferences.filter),
  );
  renderList();
  renderArchive();
  $('#theme-mode').value = model.preferences.theme;
  $('#language-mode').value = model.preferences.language || 'system';
  $$('.currency-switch button').forEach((b) =>
    b.classList.toggle('selected', b.dataset.currency === model.preferences.currency),
  );
  $('#add-position').value = model.preferences.addPosition;
  $('#show-period').checked = model.preferences.showPeriod;
  $('#show-comment').checked = model.preferences.showComment;
  $('#show-icons').checked = model.preferences.showIcons;
  $('#notifications-enabled').checked = model.device.notificationsEnabled !== false;
  $('#private-push').checked = !!model.device.privatePush;
  $('#backup-note').textContent = backupNote();
  updateNotificationsNote();
  $('#tab-transparency').value = model.preferences.navTransparency;
  $('#tab-transparency-value').textContent = model.preferences.navTransparency + '%';
  document.documentElement.style.setProperty(
    '--dock-alpha',
    (1 - model.preferences.navTransparency / 100).toFixed(2),
  );
  $('#add-button').classList.toggle('pos-left', model.preferences.addPosition === 'left');
  $('#add-button').classList.toggle('pos-center', model.preferences.addPosition === 'center');
  updateCatalogSummary();
  activateTab(screenState.tab);
  $('#today-label').textContent = new Intl.DateTimeFormat(appLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  applyAppLanguage();
}

const refreshVisibleData = () => {
  if (!persistence.ready) return;
  processDateTransitions();
  renderTotal();
  renderReminders();
  renderList();
  renderArchive();
};

export { render, refreshVisibleData };
