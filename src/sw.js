// Offline: everything is fetched once and then served from the phone.
// A new version is fetched in the background and only takes over when the game is next opened from scratch, so an update never interrupts anything.
const VERSION = '__VERSION__',
  FILES = ['__FILES__'],
  PREFIX = 'terrarium-';
const at = f => new URL(f === 'index.html' ? './' : f, self.registration.scope).href;

self.addEventListener('install', e =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(PREFIX + VERSION),
        stamps = new Map(FILES),
        old = [];
      for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== PREFIX + VERSION) old.push(await caches.open(k));
      for (const [f, stamp] of stamps) {
        if (await cache.match(at(f))) continue;
        // a file that did not change is taken from the version already on the phone
        let r;
        for (const c of old) {
          const q = await c.match(at(f));
          if (q && q.headers.get('x-stamp') === stamp) r = q;
        }
        if (!r) {
          const q = await fetch(at(f), { cache: 'no-cache' });
          if (!q.ok) throw new Error(f + ' ' + q.status);
          const h = new Headers(q.headers);
          h.set('x-stamp', stamp);
          h.delete('content-encoding');
          h.delete('content-length');
          r = new Response(await q.blob(), { headers: h });
        }
        await cache.put(at(f), r);
      }
    })(),
  ),
);

self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== PREFIX + VERSION) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(PREFIX + VERSION),
        key = e.request.mode === 'navigate' ? at('index.html') : u.origin + u.pathname;
      return (await cache.match(key)) ?? fetch(e.request);
    })(),
  );
});
