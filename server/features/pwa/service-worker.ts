import type { PwaArea } from './pwa-areas';

/**
 * Offline support for one area. Only the app shell is cached (the page, built JS/CSS,
 * manifest and icons). Never cached: /api (patient data), file links, X-rays and any
 * other origin (signed Storage links), and the background video and poster under /media/
 * (normal HTTP caching only). The app keeps its own read-only copy of the
 * last data and blocks every change while offline.
 */
/**
 * Web push carries no payload, so the vendor's push service never sees an appointment:
 * the worker always shows the same general text and opens the bookings tab.
 */
function pushSource(area: PwaArea): string {
  if (!area.push) return '';
  const icon = JSON.stringify(`${area.path}/icons/192.png`);
  const target = JSON.stringify(`${area.path}/bookings`);
  return `
self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('Цагийн сануулга', {
      body: 'Таны эмнэлгийн цаг удахгүй. Дэлгэрэнгүйг аппаас харна уу.',
      icon: ${icon},
      tag: 'appointment-soon',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((list) => {
      const open = list.find((c) => isOwnPage(new URL(c.url)));
      if (open) return open.navigate(${target}).then((c) => (c || open).focus());
      return self.clients.openWindow(${target});
    }),
  );
});
`;
}

export function serviceWorkerSource(area: PwaArea, version: string): string {
  const scope = JSON.stringify(area.path);
  const cacheName = JSON.stringify(`shell${area.path.replaceAll('/', '-')}-${version}`);
  const prefix = JSON.stringify(`shell${area.path.replaceAll('/', '-')}-`);
  return `'use strict';
const SCOPE = ${scope};
const CACHE = ${cacheName};
const PREFIX = ${prefix};

// A scope is a plain prefix ("/doctor" also covers the website's "/doctors"): only own pages.
function isOwnPage(url) {
  return url.pathname === SCOPE || url.pathname.startsWith(SCOPE + '/');
}

function isShellAsset(url) {
  return url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith(SCOPE + '/icons/') ||
    url.pathname === SCOPE + '/manifest.webmanifest';
}

function save(request, response) {
  if (response.ok) {
    const copy = response.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(SCOPE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Changes, other origins (signed file links), the API and files always go to the network.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/fake-storage/')) return;
  // The background video is large and streamed in ranges: leave it to normal HTTP caching.
  if (url.pathname.startsWith('/media/')) return;

  if (request.mode === 'navigate') {
    if (!isOwnPage(url)) return;
    event.respondWith(
      fetch(request)
        .then((response) => save(SCOPE, response))
        .catch(() => caches.match(SCOPE)),
    );
    return;
  }
  if (isShellAsset(url)) {
    event.respondWith(
      caches.match(request).then((hit) => {
        const fresh = fetch(request).then((response) => save(request, response));
        return hit || fresh;
      }),
    );
  }
});
${pushSource(area)}`;
}
