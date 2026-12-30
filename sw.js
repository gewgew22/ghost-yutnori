// Service Worker for 귀신 윷놀이: 이승과 저승 PWA

const CACHE_NAME = 'ghost-yutnori-v1';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/app.js',
  './js/board.js',
  './js/engine.js',
  './js/ai.js',
  './js/sound.js',
  './assets/bg/intro.webp',
  './assets/bg/bg1.webp',
  './assets/bg/bg2.webp',
  './assets/bg/lobby_day.webp',
  './assets/bg/lobby_night.webp',
  './assets/characters/dokkaebi1.webp',
  './assets/characters/dokkaebi2.webp',
  './assets/characters/gumiho1.webp',
  './assets/characters/gumiho2.webp',
  './assets/characters/grimreaper1.webp',
  './assets/characters/grimreaper2.webp',
  './assets/characters/ghost1.webp',
  './assets/characters/ghost2.webp',
  './assets/motion/backdo.webp',
  './assets/motion/do.webp',
  './assets/motion/gae.webp',
  './assets/motion/geol.webp',
  './assets/motion/yut.webp',
  './assets/motion/mo.webp',
  './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  // Let browser handle partial Range requests (e.g. MP3 audio streaming) directly
  if (request.headers.has('range')) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML navigation so updates land quickly while offline fallback works
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Stale-while-revalidate for same-origin static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
