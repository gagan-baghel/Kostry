/* global self, caches, fetch, URL */
const STATIC_CACHE = 'kostry-static-v4';
const PAGES_CACHE = 'kostry-pages-v4';
const MAX_PAGES = 50;
const OFFLINE_URL = '/offline.html';
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/favicon.ico',
  '/favicon-32x32.png',
  '/favicon-16x16.png',
  '/apple-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
  '/icon-light-32x32.png',
  '/icon-dark-32x32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('kostry-') && key !== STATIC_CACHE && key !== PAGES_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Keep only the most recently visited pages (Cache keys are insertion-ordered).
async function trimPages() {
  const cache = await caches.open(PAGES_CACHE);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PAGES)).map((key) => cache.delete(key)));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // Full page loads: always the network, so readers get the current page.
  // A copy is kept only as the offline fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const cacheControl = response.headers.get('cache-control') || '';
          if (response.ok && !response.redirected && !/private|no-store/i.test(cacheControl)) {
            const copy = response.clone();
            event.waitUntil(
              caches.open(PAGES_CACHE)
                .then((cache) => cache.delete(request).then(() => cache.put(request, copy)))
                .then(trimPages)
            );
          } else {
            event.waitUntil(caches.open(PAGES_CACHE).then(cache => cache.delete(request)));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || caches.match(OFFLINE_URL))
    );
    return;
  }

  // Build output is content-hashed and never changes, and the icons are
  // precached, so these are safe to serve from cache. Everything else — API
  // calls and Next.js navigation data (?_rsc=) — goes to the network untouched.
  const cacheable = url.pathname.startsWith('/_next/static/') || PRECACHE_URLS.includes(url.pathname);
  if (!cacheable) {
    return;
  }
  event.respondWith(
    caches.match(request).then((cached) =>
      cached ||
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
    )
  );
});

// Push arrives with no payload (see lib/push.ts): it is only a wake-up. The
// text comes from the reader's own session, so a signed-out browser shows a
// generic line and nothing private ever passes through a push service.
self.addEventListener('push', (event) => {
  event.waitUntil(
    fetch('/api/notifications?peek=1&limit=1', { credentials: 'include' })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((data) => {
        const latest = data && data.notifications && data.notifications[0];
        const unread = latest && !latest.read ? latest : null;
        return self.registration.showNotification(unread ? unread.title : 'Kostry', {
          body: unread ? unread.message : 'You have new activity on Kostry.',
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: unread ? unread._id : 'kostry-activity',
        });
      })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    // The notifications page has the links; it also marks everything read.
    self.clients.openWindow('/notifications')
  );
});
