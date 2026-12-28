// Service worker: permite usar el libro de caja sin conexión y recibir versiones nuevas.
// Mismo origen: red primero (así llegan los cambios), y copia guardada si no hay red.
// Fuentes y CDN (Chart.js): se sirven desde caché y se actualizan en segundo plano.
const VERSION = 'libro-caja-v1-3';
const SHELL = [
  './',
  './index.html',
  './estilos.css',
  './app.js',
  './manifest.webmanifest',
  './icono-192.png',
  './icono-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copia = res.clone();
          caches.open(VERSION).then(cache => cache.put(req, copia));
          return res;
        })
        .catch(() => caches.match(req).then(hit => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(hit => {
      const red = fetch(req)
        .then(res => {
          if (res.ok || res.type === 'opaque') {
            const copia = res.clone();
            caches.open(VERSION).then(cache => cache.put(req, copia));
          }
          return res;
        })
        .catch(() => hit);
      return hit || red;
    })
  );
});
