// MANA In-Room Dining — lightweight PWA Service Worker
// - Code and data (HTML, JS, CSS, JSON): network-first, revalidated with the server,
//   so a deploy reaches guests on their next page load (no manual cache bump needed).
//   The cached copy is used only when the network fails (offline / bad Wi-Fi).
// - Images: stale-while-revalidate (instant from cache, refreshed in the background).
// Paths are matched relative to the SW scope, so this works both on Vercel (/) and
// on GitHub Pages (/in-room-express-grab-go/).
// - Daily reset: the cache is named after the Bangkok calendar day. On the first request
//   of a new day the core files are cached again and every older cache is deleted, so
//   nothing stored on the guest's phone is older than today.
const CACHE_PREFIX = 'mana-dining-v10-';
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

// Thailand has no daylight saving, so UTC+7 is exact.
function bangkokDay(now) {
  return new Date(now + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function todayCacheName() {
  return CACHE_PREFIX + bangkokDay(Date.now());
}

function openToday() {
  return caches.open(todayCacheName());
}

function matchToday(req, opts) {
  return openToday().then(c => c.match(req, opts));
}

function putInCache(req, res) {
  if (res && res.status === 200 && res.type === 'basic') {
    const copy = res.clone();
    openToday().then(c => c.put(req, copy)).catch(() => {});
  }
  return res;
}

function deleteOtherCaches(keep) {
  return caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== keep).map(k => caches.delete(k))));
}

// Once per Bangkok day: cache the core files for today, then delete every older cache
// (also when offline, so yesterday's files never stay on the phone).
let readyDay = null;
let rollover = null;
function ensureToday() {
  const day = bangkokDay(Date.now());
  if (day === readyDay) return rollover || Promise.resolve();
  readyDay = day;
  const name = CACHE_PREFIX + day;
  // The worker restarts often; only download the core files when today's cache is new.
  rollover = caches.has(name)
    .then(exists => exists || caches.open(name).then(cache => cache.addAll(CORE_ASSETS)))
    .catch(() => {})
    .then(() => deleteOtherCaches(name))
    .catch(() => {})
    .then(() => { rollover = null; });
  return rollover;
}

self.addEventListener('install', event => {
  const name = todayCacheName();
  event.waitUntil(
    caches.open(name).then(cache => cache.addAll(CORE_ASSETS))
      .then(() => { readyDay = name.slice(CACHE_PREFIX.length); })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    deleteOtherCaches(todayCacheName()).then(() => self.clients.claim())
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

  // New Bangkok day: drop yesterday's cache in the background
  event.waitUntil(ensureToday());

  // Images: serve today's cached copy at once, refresh it in the background
  if (isImage(rel)) {
    event.respondWith(
      matchToday(req).then(cached => {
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
      .catch(() => matchToday(req, { ignoreSearch: isNav })
        .then(cached => cached || (isNav ? matchToday('./index.html') : undefined)))
  );
});
