// Krekelberg PWA service worker
const VERSION = 'krek-v3';
const APP_SHELL = '/offline';
const STATIC_ASSETS = [
  '/manifest.webmanifest',
  '/favicon.svg',
  APP_SHELL,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => null)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('krek-') && k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML navigation, fall back to cached app shell
  if (request.mode === 'navigate') {
    const privatePath = /^\/(?:[a-z]{2}\/)?(?:login|signup|forgot-password|portal\/verify|dashboard|feed|planning|admin)(?:\/|$)/;
    if (privatePath.test(url.pathname) || url.searchParams.has('token')) return;

    event.respondWith(
      fetch(request)
        .then((res) => {
          const cacheControl = res.headers.get('Cache-Control') ?? '';
          if (res.ok && !res.redirected && !/\b(?:no-store|private)\b/i.test(cacheControl)) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => null);
          }
          return res;
        })
        .catch(() => caches.match(request).then((r) => r || caches.match(APP_SHELL)))
    );
    return;
  }

  // Next owns chunk caching through content hashes and HTTP headers. Never
  // retain mutable development chunks or failed chunk responses in Cache Storage.
  if (url.pathname.startsWith('/_next/')) return;

  // Stale-while-revalidate for icons only.
  if (url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(request, copy)).catch(() => null);
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
