import { $$, esc } from './dom.js';
import { serviceDomain, findCatalogForSubscription, localIconFor } from '../catalog/services.js';
import { model } from '../core/state.js';

function svgIcon(name) {
  const icons = {
    chevronLeft: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
    chevronRight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    external:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5m0-5-9 9M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
    spark:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v3m0 12v3M3 12h3m12 0h3m-2.6-6.4-2.1 2.1m-8.6 8.6-2.1 2.1m0-12.8 2.1 2.1m8.6 8.6 2.1 2.1"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',
  };
  return icons[name] || '';
}

document.addEventListener(
  'load',
  (e) => {
    if (e.target.matches?.('.logo-image')) e.target.classList.add('logo-loaded');
  },
  true,
);
document.addEventListener(
  'error',
  (e) => {
    const img = e.target;
    if (img.matches?.('.logo-local') && img.src.startsWith(location.origin + '/')) {
      img.hidden = true;
      img.dataset.missingLogo = img.src;
    } else if (img.matches?.('.logo-image,.logo-local')) img.remove();
  },
  true,
);
navigator.serviceWorker?.addEventListener('message', (event) => {
  if (event.data?.type !== 'logos-ready') return;
  for (const img of $$('img[data-missing-logo]')) {
    const src = img.dataset.missingLogo;
    delete img.dataset.missingLogo;
    img.hidden = false;
    img.src = src;
  }
});

function serviceIconMarkup(c, extra = '') {
  const fallback = esc(c.logo || (c.name || '?').slice(0, 1).toUpperCase());
  const localSource = c.iconData || c.localIcon;
  const favicon =
    navigator.onLine && !localSource && c.url
      ? `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(serviceDomain(c.url))}&sz=128`
      : '';
  const local = localSource
    ? `<img class="logo-local" src="${esc(localSource)}" alt="" loading="lazy">`
    : '';
  const remote = favicon ? `<img class="logo-image" src="${favicon}" alt="" loading="lazy">` : '';
  return `<span class="service-logo ${extra}" style="--logo-a:${c.a || '#e5eff7'};--logo-b:${c.b || '#d1e8f7'};--logo-ink:${c.ink || '#4182a6'}"><span class="logo-fallback">${fallback}</span>${local}${remote}</span>`;
}

function logoMarkup(sub, extra = '') {
  const found = findCatalogForSubscription(sub);
  const c = found
    ? { ...found }
    : {
        name: sub.name,
        logo: sub.icon || (sub.name || '?').slice(0, 1).toUpperCase(),
        iconData: sub.iconData || '',
        localIcon: localIconFor(sub.name),
        url: sub.url || '',
        a: '#e5eff7',
        b: '#d1e8f7',
        ink: '#4182a6',
      };
  if (!c.url && sub.url) c.url = sub.url;
  if (!c.iconData && sub.iconData) c.iconData = sub.iconData;
  return serviceIconMarkup(c, `${model.preferences.showIcons ? '' : 'no-logo'} ${extra}`);
}

function catalogLogoMarkup(c) {
  return serviceIconMarkup(c);
}

export { svgIcon, logoMarkup, catalogLogoMarkup };
