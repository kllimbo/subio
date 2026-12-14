const CACHE = 'subscriptions-shell-BUILD_ID';
const LOGOS = 'subio-logos-v1';
const versions = new Map(
  [/* ICON_VERSIONS */].map(([file, hash]) => [new URL(file, self.location.href).href, hash]),
);
const pending = new Map();
let warming;

async function loadLogo(url, cache) {
  const key = url + '?sha256=' + versions.get(url);
  const cached = await cache.match(key);
  if (cached) return cached;
  if (!pending.has(key)) {
    pending.set(
      key,
      (async () => {
        const response = await fetch(url, { cache: 'reload', signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw Error('Logo unavailable');
        const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
        const hash = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
        if (hash !== versions.get(url)) throw Error('Logo version mismatch');
        await cache.put(key, response.clone());
        return response;
      })().finally(() => pending.delete(key)),
    );
  }
  return (await pending.get(key)).clone();
}

async function warmLogos() {
  const cache = await caches.open(LOGOS);
  const urls = versions.keys();
  let missing = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (const url of urls) {
        if (paused) break;
        try {
          await loadLogo(url, cache);
        } catch {
          missing++;
        }
      }
    }),
  );
  if (!missing) {
    const current = new Set([...versions].map(([url, hash]) => url + '?sha256=' + hash));
    for (const request of await cache.keys()) if (!current.has(request.url)) await cache.delete(request);
  }
  return missing;
}

const shell = new Map(
  [/* SHELL_FILES */].map(([path, digest]) => [new URL(path, self.location.href).href, digest]),
);
const entry = new URL('index.html', self.location.href).href;
const prefs = 'subio-cache-settings';
const flag = new URL('logos-disabled', self.location.href).href;
let paused;
async function disabled() {
  if (paused === undefined) {
    const stored = !!(await (await caches.open(prefs)).match(flag));
    paused ??= stored;
  }
  return paused;
}

// Compare the original build bytes. Only the known Netlify comment and public
// badge may be added by the CDN. Always serve the untouched HTTP response.
async function checkedEntry() {
  const page = await fetch(entry, { cache: 'reload', signal: AbortSignal.timeout(20000) });
  if (!page.ok || !/^text\/html\b/i.test(page.headers.get('content-type') || ''))
    throw Error('Invalid startup page');
  const html = await page.clone().text();
  async function matches(text) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(bytes))) === shell.get(entry);
  }
  if (await matches(html)) return page;
  const original = html
    .replace(
      /^<!-- This site is hosted on Netlify\. Anyone can build and deploy a site\n +like this one for free: https:\/\/netlify\.new\/\?[a-zA-Z0-9_=&%-]+\n +Netlify hosting facts for this site: static\/SSR served via Netlify Edge\. -->\n/m,
      '',
    )
    .replace(
      /<script async src="\/\.netlify\/scripts\/hud\?variant=public" data-nf-variant="public" data-netlify-site-id="[a-f0-9-]{36}" data-app-host="app\.netlify\.com" data-account-tier="[a-z-]+"><\/script>\n\n?$/,
      '',
    );
  if (!(await matches(original))) throw Error('Startup page version mismatch');
  return page;
}
async function precacheApp() {
  if (!shell.has(entry)) throw Error('Build before serving');
  const page = await checkedEntry();
  const cache = await caches.open(CACHE);
  // The new worker cannot activate until both writes finish. A failed
  // installation never removes the previous worker's versioned cache.
  await cache.addAll(
    [...shell]
      .filter(([url]) => url !== entry)
      .map(([url, integrity]) => new Request(url, { cache: 'reload', integrity })),
  );
  await cache.put(entry, page);
}
async function warm() {
  if (await disabled()) return 0;
  warming ??= warmLogos().finally(() => {
    warming = null;
  });
  return warming;
}
async function setLogos(enabled) {
  const config = await caches.open(prefs);
  if (enabled) {
    await config.delete(flag);
    paused = false;
    return warm();
  }
  await config.put(flag, new Response('disabled'));
  paused = true;
  await caches.delete(LOGOS);
  return 0;
}

async function status() {
  const cache = await caches.open(CACHE);
  const resources = await cache.keys();
  const names = new Set(resources.map((r) => r.url));
  const ready = [...shell.keys()].every((url) => names.has(url));
  const logos = (await disabled()) ? null : await caches.open(LOGOS);
  const stored = logos ? await logos.keys() : [];
  const keys = new Set(stored.map((r) => r.url));
  const count = [...versions].filter(([url, hash]) => keys.has(url + '?sha256=' + hash)).length;
  let bytes = 0;
  for (const [bucket, requests] of [
    [cache, resources],
    [logos, stored],
  ]) {
    for (const request of requests) {
      const response = await bucket.match(request);
      if (response) bytes += (await response.blob()).size;
    }
  }
  return { ready, count, total: versions.size, bytes, disabled: await disabled() };
}

async function command(type) {
  if (type === 'activate') {
    await self.skipWaiting();
    return;
  }
  if (type === 'status') return status();
  if (type === 'repair') return precacheApp();
  if (type === 'check-shell') {
    const keys = new Set((await (await caches.open(CACHE)).keys()).map((r) => r.url));
    return [...shell.keys()].every((url) => keys.has(url));
  }
  if (type === 'remove-logos') return setLogos(false);
  if (type === 'restore-logos') return setLogos(true);
  if (type === 'refresh' || type === 'clear') {
    await precacheApp();
    const cache = await caches.open(CACHE);
    for (const key of await cache.keys()) if (!shell.has(key.url)) await cache.delete(key);
    if (type === 'clear') return setLogos(false);
    return warm();
  }
  throw Error('Unknown command');
}
self.addEventListener('message', (event) => {
  if (event.data === 'warm-logos') {
    event.waitUntil(
      warm().then((missing) => event.source?.postMessage({ type: 'logos-ready', missing })),
    );
  } else if (event.ports[0]) {
    const reply = event.ports[0];
    event.waitUntil(
      command(event.data).then(
        (value) => reply.postMessage({ value }),
        () => reply.postMessage({ error: true }),
      ),
    );
  }
});
self.addEventListener('install', (event) => event.waitUntil(precacheApp()));
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('subscriptions-shell-') && k !== CACHE)
          .map((k) => caches.delete(k)),
      );
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (versions.has(url.href)) {
    event.respondWith(
      (async () => {
        if (await disabled()) return fetch(request, { cache: 'no-store' });
        return loadLogo(url.href, await caches.open(LOGOS));
      })().catch(() => fetch(request, { cache: 'no-store' })),
    );
    return;
  }
  const target =
    request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname) ? entry : url.href;
  if (!shell.has(target)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(target);
      if (cached) return cached;
      const response =
        target === entry
          ? await checkedEntry()
          : await fetch(target, { integrity: shell.get(target), cache: 'reload' });
      if (response.ok) await cache.put(target, response.clone());
      return response;
    })(),
  );
});
