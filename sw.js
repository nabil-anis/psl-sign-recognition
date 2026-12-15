// Offline support. Registered by the page only after the models are ready, so it never
// slows the first load. Bump VERSION after changing page code.
const VERSION = 'psl-v14';

// Two caches:
//  - VERSION: page code and small files; replaced on every deploy (bump VERSION).
//  - ASSETS: the big files that never change (models, MediaPipe, tf.js, fonts, test
//    photos). Kept across deploys, so an update does not re-download ~35 MB. Bump ASSETS
//    only if one of those files changes. Assets are served cache-first, with no background
//    re-download.
const ASSETS = 'psl-assets-1';
const BIG = /\/(models|vendor|samples)\//;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
    const code = await caches.open(VERSION), assets = await caches.open(ASSETS);
    // the models are not pre-fetched here: the page has just downloaded them, and they are
    // stored the first time the page asks for them through this worker
    const small = list.filter((p) => !/\/models\//.test('/' + p.replace(/^\.\//, '')));
    await Promise.all(small.map(async (p) => {
      const req = new Request(p, { cache: BIG.test('/' + p.replace(/^\.\//, '')) ? 'default' : 'reload' });
      const target = BIG.test(new URL(req.url).pathname) ? assets : code;
      if (target === assets && await assets.match(req)) return;
      const res = await fetch(req); if (res.ok) await target.put(req, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== ASSETS) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const path = new URL(req.url).pathname;
  e.respondWith((async () => {
    if (BIG.test(path) && !/\.json$/.test(path)) {      // big, unchanging files: cache-first, stored once
      const assets = await caches.open(ASSETS);
      const hit = await assets.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') e.waitUntil(assets.put(req, res.clone()));
      return res;
    }
    // Page code (HTML, JS, CSS, JSON incl. model.json): network-first so a new deploy shows
    // up on the first reload; the cache is the offline fallback.
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) || (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? cache.match('./') : Response.error());
    }
  })());
});
