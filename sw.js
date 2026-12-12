// MANA In-Room Dining — lightweight PWA Service Worker
// - Code and data (HTML, JS, CSS, JSON): network-first, revalidated with the server,
//   so a deploy reaches guests on their next page load (no manual cache bump needed).
//   The cached copy is used only when the network fails (offline / bad Wi-Fi).
// - Images: stale-while-revalidate (instant from cache, refreshed in the background).
// Paths are matched relative to the SW scope, so this works both on Vercel (/) and
// on GitHub Pages (/in-room-express-grab-go/).
const CACHE_NAME = 'mana-dining-v8';
const CORE_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/config.js',
  './js/i18n.js',
  './js/promptpay.js',
  './js/slip-verify.js',
  './js/menu.js',
  './js/pricing.js',
  './js/app.js',
  './data/menu-data.js',
  './data/ratchayothin-photo-fallbacks.js',
  './images/icon.svg',
  './manifest.json'
];

const SCOPE_PATH = new URL(self.registration ? self.registration.scope : './', self.location.href).pathname;

// Path of a same-origin URL relative to the SW scope ('' for the scope root), or null.
function scopedPath(url) {
  if (url.origin !== self.location.origin) return null;
  if (!url.pathname.startsWith(SCOPE_PATH)) return null;
  return url.pathname.slice(SCOPE_PATH.length);
}

function isImage(rel) {
  return rel !== null && /^images\//.test(rel);
}

function isUncacheable(url) {
  return url.hostname.includes('script.google.com') ||
         url.hostname.includes('docs.google.com') ||
         url.hostname === 'localhost';
}

function putInCache(req, res) {
  if (res && res.status === 200 && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache Apps Script API or live Google Sheet CSV
  if (isUncacheable(url)) return;

  const rel = scopedPath(url);
  if (rel === null) return; // other origins / outside scope: browser default

  // Images: serve cached copy at once, refresh it in the background
  if (isImage(rel)) {
    event.respondWith(
      caches.match(req).then(cached => {
        const fresh = fetch(req).then(res => putInCache(req, res));
        if (cached) {
          event.waitUntil(fresh.catch(() => {}));
          return cached;
        }
        return fresh;
      })
    );
    return;
  }

  // App shell, JS, CSS, data: network-first, revalidating past the HTTP cache
  // (navigation requests cannot take a RequestInit, so they are fetched as-is)
  const isNav = req.mode === 'navigate';
  event.respondWith(
    (isNav ? fetch(req) : fetch(req, { cache: 'no-cache' }))
      .then(res => putInCache(req, res))
      .catch(() => caches.match(req, { ignoreSearch: isNav })
        .then(cached => cached || (isNav ? caches.match('./index.html') : undefined)))
  );
});
