const CACHE = 'subscriptions-shell-v55';
const APP_FILES = [
  './',
  './index.html',
  './app.css?v=53',
  './service-catalog.js?v=2',
  './i18n.js?v=4',
  './app.js?v=57',
  './manifest.webmanifest',
  './icons/subio-180.png',
  './icons/subio-192.png',
  './icons/subio-512.png',
  './icons/manifest.json'
];

async function precacheApp() {
  const cache = await caches.open(CACHE);
  await cache.addAll(APP_FILES);
}

self.addEventListener('install', event => {
  event.waitUntil(precacheApp());
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('subscriptions-shell-') && key !== CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }))
  );
});
