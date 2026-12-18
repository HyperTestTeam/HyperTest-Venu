/* Deliberately small PWA foundation. No authenticated app shell or API caching. */
const CACHE = 'zaylope-public-v1';
const PUBLIC_FILES = ['/offline.html', '/app-icon-192.png?v=bag-z-cc3d689cf07a', '/app-icon-512.png?v=bag-z-cc3d689cf07a'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PUBLIC_FILES)));
  // Never skipWaiting: activating mid-withdrawal would risk disrupting a request.
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('zaylope-public-') && key !== CACHE).map(key => caches.delete(key)))));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== 'GET') return;
  // Only exact public assets are allowed in Cache Storage. Financial GETs and
  // all mutations pass through to the network; no queues, retries or sync handlers.
  if (PUBLIC_FILES.includes(url.pathname + url.search)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(request)) || fetch(request)));
  } else if (request.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request).catch(() => caches.open(CACHE).then(cache => cache.match('/offline.html'))));
  }
});
