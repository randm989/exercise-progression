// Offline app shell. Bump VERSION whenever any file below changes, or phones keep the old copy.
const VERSION = 'v11';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'src/app.js', 'src/body.js', 'src/vendor/three.module.min.js', 'src/models/body.glb', 'src/catalog.js', 'src/catalog.json', 'src/coach.js', 'src/events.js', 'src/measure.js', 'src/prescribe.js', 'src/rotation.js', 'src/shared.js', 'src/store.js', 'src/timer.js',
  'src/fonts/barlow-latin-400-normal.woff2', 'src/fonts/barlow-latin-500-normal.woff2', 'src/fonts/barlow-latin-600-normal.woff2', 'src/fonts/barlow-condensed-latin-600-normal.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first so updates land when online; cache when the gym has no signal.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request)
    .then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
      return res;
    })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
