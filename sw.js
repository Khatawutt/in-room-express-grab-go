// MANA In-Room Dining — lightweight PWA Service Worker (100% free offline shell)
const CACHE_NAME = 'mana-dining-v5';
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
  if (url.hostname.includes('script.google.com') || url.hostname.includes('docs.google.com') || url.hostname === 'localhost') {
    return;
  }

  // Same-origin app shell: network-first with cache fallback so updates arrive promptly
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req))
    );
  }
});
