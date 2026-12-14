import { parseSaved } from './parse.js';
import { model, syncStatus, persistence } from '../core/state.js';
import { unconfirmed } from '../services/push.js';
import { SUPPORTED_CURRENCIES, STORAGE_KEY, previousKey } from '../core/config.js';
import { filterOptions, sortOptions } from '../ui/search.js';
import { normalizeCatalogItems } from '../catalog/services.js';

function normalizeLoadedState() {
  model.rates.rateMode =
    model.rates.rateMode === 'auto' ? 'auto' : model.rates.rateManual ? 'manual' : 'auto';
  syncStatus.pendingWarning = unconfirmed();
  if (
    typeof model.preferences.navTransparency !== 'number' ||
    !Number.isFinite(model.preferences.navTransparency)
  )
    model.preferences.navTransparency = 20;
  model.preferences.navTransparency = Math.min(70, Math.max(0, model.preferences.navTransparency));
  if (!['system', 'light', 'dark'].includes(model.preferences.theme)) model.preferences.theme = 'system';
  if (!['system', 'ru', 'en'].includes(model.preferences.language))
    model.preferences.language = 'system';
  if (!SUPPORTED_CURRENCIES.includes(model.preferences.currency)) model.preferences.currency = 'RUB';
  if (!Object.hasOwn(filterOptions, model.preferences.filter)) model.preferences.filter = 'all';
  if (!Object.hasOwn(sortOptions, model.preferences.sortMode))
    model.preferences.sortMode = model.preferences.sortAsc === false ? 'late' : 'early';
  if (
    typeof model.rates.eurRate !== 'number' ||
    !Number.isFinite(model.rates.eurRate) ||
    model.rates.eurRate <= 0
  )
    model.rates.eurRate = null;
  model.user.customCatalog = normalizeCatalogItems(model.user.customCatalog);
  if (model.preferences.formModelVersion !== 2) {
    for (const s of model.user.subscriptions || []) {
      if (s.status === 'done' && !s.archived) s.archived = true;
      if (s.status === 'trial') s.price = 0;
    }
    model.preferences.formModelVersion = 2;
  }
}

function loadLegacy() {
  try {
    if (localStorage.getItem('subio-migrated-v1') === 'yes') return;
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = parseSaved(raw);
    if (parsed) {
      model.snapshot = parsed;
      return;
    }
    const fallback = localStorage.getItem(previousKey);
    const previous = parseSaved(fallback);
    if (previous) {
      model.snapshot = previous;
      persistence.recovered = true;
      model.device.privatePush = true;
    } else persistence.storageBlocked = raw !== null || fallback !== null;
  } catch {
    persistence.storageBlocked = true;
  }
}
export { normalizeLoadedState, loadLegacy };
