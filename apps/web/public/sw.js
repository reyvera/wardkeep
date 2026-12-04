// Private pages and API responses never enter Cache Storage. Only these
// public install assets may be served offline.
const PUBLIC_CACHE = 'wardkeep-public-v2';
const PUBLIC_PATHS = ['/manifest.json', '/icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await caches.delete('budgetapp-v1');
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  if (
    request.method !== 'GET' ||
    url.search ||
    request.headers.has('Authorization') ||
    !PUBLIC_PATHS.includes(url.pathname)
  )
    return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(PUBLIC_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request, { credentials: 'omit', redirect: 'error' });
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })(),
  );
});
