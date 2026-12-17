// Offline-Cache für die App-Hülle. Bei jeder neuen Version VERSION hochzählen.
const VERSION = 'levelup-v32';
const FILES = ['./', 'index.html', 'style.css', 'avatar.js', 'scenes.js', 'eggs.js', 'chris.js', 'game.js', 'app.js', 'manifest.webmanifest',
  'fonts/nunito.woff2', 'fonts/fredoka.woff2', 'fonts/jersey.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Netzwerk zuerst (damit Updates ankommen), sonst Cache – so läuft die App auch offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
