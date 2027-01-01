// Offline app shell. Bump VERSION whenever any file below changes, or phones keep the old copy.
const VERSION = 'v51';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'src/app.js', 'src/body.js', 'src/vendor/three.module.min.js', 'src/models/body.glb', 'src/catalog.js', 'src/cloud.js', 'src/gymcard.js', 'src/gyms.js', 'src/welcome.js', 'src/catalog.json', 'src/coach.js', 'src/edit.js', 'src/endurance.js', 'src/events.js', 'src/measure.js', 'src/moves.js', 'src/muscles.js', 'src/native.js', 'src/picks.js', 'src/ask.js', 'src/prescribe.js', 'src/rotation.js', 'src/shared.js', 'src/store.js', 'src/strain.js', 'src/timer.js', 'src/trainer.js', 'src/workouts.js',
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

// Network first so updates land when online; the saved copy when the gym has no signal, or one bar that never answers.
const PATIENCE_MS = 2500;
self.addEventListener('fetch', (e) => {
  // What the cloud copy's server says is about one person and one moment, so it's never kept (docs/cloud.md).
  if (e.request.method !== 'GET' || /^\/(api|admin)/.test(new URL(e.request.url).pathname)) return;
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  const fresh = fetch(e.request);
  // Runs on after a slow page has been served from the saved copy, so the update is there next time.
  e.waitUntil(fresh.then(async (res) => {
    if (!res.ok || new URL(e.request.url).origin !== location.origin) return;
    const copy = res.clone();
    await (await caches.open(VERSION)).put(e.request, copy);
  }).catch(() => {}));
  const late = new Promise((done) => setTimeout(done, PATIENCE_MS)).then(saved).then((hit) => hit ?? fresh);
  e.respondWith(Promise.race([fresh, late]).catch(async () => (await saved()) ?? Response.error()));
});
