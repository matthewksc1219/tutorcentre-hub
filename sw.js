/* Offline-first app shell. No student data is ever fetched or sent. */
const CACHE = 'tutorcentrehub-v1.0.0';
const ASSETS = ['./', 'index.html', 'css/app.css', 'js/core.js', 'js/i18n.js',
  'js/app.js', 'icon.svg', 'manifest.webmanifest', 'version.json',
  'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(
    ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
