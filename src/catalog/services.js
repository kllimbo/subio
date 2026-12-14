import { model } from '../core/state.js';
import { appLanguage } from '../locales/language.js';

import CATALOG from './services.json';
const LOCAL_ICON_INDEX = new Map(
  CATALOG.flatMap((c) =>
    [normalizeServiceName(c.icon.replace(/\.[^.]+$/, '')), ...c.iconAliases].map((key) => [
      key,
      localIconPath(c.icon),
    ]),
  ),
);
function localIconFor(name) {
  return LOCAL_ICON_INDEX.get(normalizeServiceName(name)) || '';
}
function localIconPath(file) {
  return `./icons/${encodeURIComponent(file)}`;
}
const builtins = CATALOG.map((c) => ({
  ...c,
  id: 'builtin-' + c.id,
  builtin: true,
  localIcon: localIconPath(c.icon),
}));
const catalogEntries = () => [
  ...builtins,
  ...model.user.customCatalog.map((c) => ({ ...c, builtin: false, localIcon: localIconFor(c.name) })),
];

function normalizeCatalogItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter((c) => c && typeof c.name === 'string' && c.name.trim())
    .map((c, i) => ({
      id: String(c.id || 'custom-' + Date.now() + '-' + i),
      name: c.name.trim(),
      url: String(c.url || ''),
      logo: String(c.logo || c.name.trim().slice(0, 1).toUpperCase()),
      iconData:
        typeof c.iconData === 'string' &&
        c.iconData.length <= 140000 &&
        /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(c.iconData)
          ? c.iconData
          : '',
    }));
}

function normalizeWebUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return null;
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  try {
    const parsed = new URL(value);
    if (
      parsed.username ||
      parsed.password ||
      !['http:', 'https:'].includes(parsed.protocol) ||
      !parsed.hostname.includes('.')
    )
      return null;
    return parsed.href;
  } catch {
    return null;
  }
}

const displayServiceName = (c) => (appLanguage() === 'en' ? c?.nameEn || c?.name : c?.nameRu || c?.name);
const serviceNames = (c) =>
  [c?.name, c?.nameRu, c?.nameEn, ...(Array.isArray(c?.searchAliases) ? c.searchAliases : [])].filter(
    Boolean,
  );

function serviceSearchRank(c, query) {
  const q = normalizeSearchName(query);
  if (!q) return 0;
  const names = serviceNames(c),
    russianAliases = (c?.searchAliases || []).filter((name) => /[а-яё]/i.test(name)),
    russianName = c?.nameRu || (/[а-яё]/i.test(c?.name || '') ? c.name : '');
  const primaryNames =
      appLanguage() === 'en'
        ? [c?.nameEn || c?.name]
        : [russianName || russianAliases[0] || c?.name, ...russianAliases],
    primary = new Set(primaryNames.map(normalizeSearchName));
  let best = Infinity;
  for (const raw of names) {
    const name = normalizeSearchName(raw);
    if (!name) continue;
    const offset = primary.has(name) ? 0 : 10;
    if (name === q) best = Math.min(best, offset);
    else if (name.startsWith(q)) best = Math.min(best, offset + 2);
    else if (name.includes(q)) best = Math.min(best, offset + 4);
  }
  const url = normalizeSearchName(c?.url);
  if (url.includes(q)) best = Math.min(best, 30);
  return best;
}

const serviceMatches = (c, query) =>
  !normalizeSearchName(query) || Number.isFinite(serviceSearchRank(c, query));
const findCatalogService = (name) =>
  catalogEntries().find((c) =>
    serviceNames(c).some((item) => normalizeSearchName(item) === normalizeSearchName(name)),
  );
const findCatalogForSubscription = (sub) => {
  const entries = catalogEntries();
  return sub.catalogId
    ? entries.find((c) => c.id === sub.catalogId)
    : entries.find((c) =>
        serviceNames(c).some((item) => normalizeSearchName(item) === normalizeSearchName(sub.name)),
      );
};
const subscriptionName = (sub) => {
  const c = findCatalogForSubscription(sub);
  return c &&
    (sub.catalogNameLocalized ||
      serviceNames(c).some((name) => normalizeSearchName(name) === normalizeSearchName(sub.name)))
    ? displayServiceName(c)
    : sub.name;
};

function subscriptionSearchRank(sub, query) {
  const q = normalizeSearchName(query);
  if (!q) return 0;
  const c = findCatalogForSubscription(sub);
  let best = Infinity;
  if (c) best = serviceSearchRank(c, query);
  else {
    const name = normalizeSearchName(sub.name);
    if (name) {
      if (name === q) best = 0;
      else if (name.startsWith(q)) best = 2;
      else if (name.includes(q)) best = 4;
    }
  }
  for (const raw of [sub.url, sub.comment || '']) {
    const name = normalizeSearchName(raw);
    if (!name) continue;
    if (name === q) best = Math.min(best, 30);
    else if (name.startsWith(q)) best = Math.min(best, 32);
    else if (name.includes(q)) best = Math.min(best, 34);
  }
  return best;
}

function normalizeServiceName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/gi, '');
}
function normalizeSearchName(value) {
  return normalizeServiceName(value).replace(
    /[acxeyopkhm]/g,
    (letter) =>
      ({ a: 'а', c: 'с', x: 'х', e: 'е', y: 'у', o: 'о', p: 'р', k: 'к', h: 'н', m: 'м' })[letter] ||
      letter,
  );
}
function serviceDomain(value) {
  try {
    return new URL(/^https?:\/\//i.test(String(value || '')) ? value : 'https://' + value).hostname
      .toLowerCase()
      .replace(/^www\./, '');
  } catch {
    return '';
  }
}

function findArchivedMatch(name, url, excludeId) {
  const nameKey = normalizeSearchName(name),
    host = serviceDomain(url),
    requested = findCatalogService(name);
  if (!nameKey && !host) return null;
  return (
    model.user.subscriptions.find(
      (s) =>
        s.archived &&
        s.id !== excludeId &&
        ((requested && findCatalogForSubscription(s)?.id === requested.id) ||
          (nameKey && normalizeSearchName(s.name) === nameKey) ||
          (host && serviceDomain(s.url) === host)),
    ) || null
  );
}

export {
  serviceDomain,
  findCatalogForSubscription,
  localIconFor,
  subscriptionName,
  normalizeWebUrl,
  normalizeCatalogItems,
  subscriptionSearchRank,
  findArchivedMatch,
  catalogEntries,
  serviceMatches,
  serviceSearchRank,
  displayServiceName,
  normalizeServiceName,
  findCatalogService,
  localIconPath,
};
