// MANA In-Room Dining — lightweight PWA Service Worker (Cache-First for CSS, JS, images)
const CACHE_NAME = 'mana-dining-v10';
const CORE_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/config.js',
  './js/i18n.js',
  './js/promptpay.js',
  './js/slip-verify.js',
  './js/hours.js',
  './js/menu.js',
  './js/pricing.js',
  './js/app.js',
  './data/menu-data.js',
  './data/ratchayothin-photo-fallbacks.js',
  './images/icon.svg',
  './manifest.json'
];

// Static asset patterns that use Cache-First: CSS, JS, images
const STATIC_PATTERNS = [/^\/css\//, /^\/js\//, /^\/images\//];

function isStaticAsset(url) {
  return STATIC_PATTERNS.some(p => p.test(url.pathname));
}

function isUncacheable(url) {
  return url.hostname.includes('script.google.com') ||
         url.hostname.includes('docs.google.com') ||
         url.hostname === 'localhost';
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

  // Cache-First for CSS, JS, images
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then(cached => {
        if (cached) return cached;
        return fetch(req).then(res => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy));
          }
          return res;
        });
      })
    );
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
