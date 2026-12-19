const cacheName = 'verbo365-v1';
const files = ['/', '/icon-180.png', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Somente a interface pública. Nenhuma sessão, resposta do banco ou publicação entra no cache.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  const path = url.pathname === '/index.html' ? '/' : url.pathname;
  if (!files.includes(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(path, { cache: 'no-cache' });
      if (response.ok) {
        await cache.put(path, response.clone());
        return response;
      }
      return (await cache.match(path)) || response;
    } catch {
      return (await cache.match(path)) || Response.error();
    }
  })());
});
