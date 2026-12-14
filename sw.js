// Offline support: on first visit, cache every file the site needs (precache.json),
// then serve from cache and refresh in the background. Bump VERSION after changing files.
const VERSION = 'psl-v10';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
    await cache.addAll(list.map((p) => new Request(p, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    // Page code (HTML, JS, CSS, JSON) is network-first so a new deploy shows up on the
    // first reload; the cache is the offline fallback. Models, fonts, images and wasm stay
    // cache-first (they rarely change and are large).
    const code = req.mode === 'navigate' || /\.(html|js|mjs|css|json)$/.test(new URL(req.url).pathname) || new URL(req.url).pathname.endsWith('/');
    if (code && !/\/models\//.test(req.url)) {
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      } catch (err) {
        return (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? cache.match('./') : Response.error());
      }
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (req.mode === 'navigate' ? cache.match('./') : Response.error());
  })());
});
