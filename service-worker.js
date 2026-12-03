const CACHE = 'subscriptions-shell-v31';
const APP_FILES = [
  './',
  './index.html',
  './app.css?v=30',
  './app.js?v=15',
  './manifest.webmanifest',
  './app-icon.svg',
  './icons/1.jpg',
  './icons/2.jpg',
  './icons/3.jpg',
  './icons/4.jpg',
  './icons/5.jpeg',
  './icons/6.jpeg',
  './icons/7.jpg',
  './icons/8.jpg',
  './icons/9.jpg',
  './icons/10.jpg',
  './icons/11.jpg',
  './icons/12.jpg',
  './icons/13.jpg',
  './icons/14.jpg',
  './icons/15.jpg',
  './icons/16.jpg',
  './icons/17.jpg',
  './icons/19.jpg'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('subscriptions-shell-') && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put('./index.html', copy));
      return response;
    }).catch(() => caches.match('./index.html')));
    return;
  }

  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
    }
    return response;
  })));
});
