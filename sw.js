// Service Worker: hält die App offline verfügbar.
// Bei jeder Änderung an App-Dateien VERSION hochzählen, damit Geräte das Update laden.
const VERSION = 'v0.3.0';
const CACHE = 'rd-app-' + VERSION;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/db.js',
  'js/util.js',
  'js/search.js',
  'js/pin.js',
  'js/paket.js',
  'js/backup.js',
  'js/pdf.js',
  'js/beispiel.js',
  'js/merken.js',
  'js/karte.js', 'js/rechner.js', 'js/views/rechner.js',
  'js/views/suche.js',
  'js/views/bibliothek.js',
  'js/views/medikamente.js',
  'js/views/logbuch.js',
  'js/views/mehr.js',
  'vendor/fflate.min.js',
  'vendor/pdfjs/pdf.min.mjs',
  'vendor/pdfjs/pdf.worker.min.mjs',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rd-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

// Cache zuerst (offline-fähig), sonst Netz.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request))
  );
});
