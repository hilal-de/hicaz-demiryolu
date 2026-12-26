const CACHE = 'hicaz-7';
const SHELL = ['./', 'style.css', 'app.js', 'kod.js', 'store.js', 'xlsx.js', 'seal.js', 'config.json', 'facts.json', 'stations.json', 'map.json', 'img/acilis.webp', 'yazi.enc', 'font/bc-500.woff2', 'font/bc-600.woff2', 'font/bc-500x.woff2', 'font/bc-600x.woff2'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : u.pathname;
  const fromNet = async () => {
    const r = await fetch(e.request, u.pathname.includes('/img/') ? {} : { cache: 'no-cache' });
    if (r.ok) (await caches.open(CACHE)).put(key, r.clone());
    return r;
  };
  e.respondWith((async () => {
    const hit = await caches.match(key);
    if (hit && u.pathname.includes('/img/')) return hit;
    if (!hit) return fromNet();
    return Promise.race([fromNet().catch(() => hit), new Promise((r) => setTimeout(() => r(hit), 4000))]);
  })());
});
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json(); } catch { /* boş ileti */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Hicaz Demiryolu', { body: m.body || '', tag: m.id, icon: 'img/icon-192.png', data: { url: m.url || './' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const [c] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (c) { await c.focus().catch(() => {}); c.postMessage({ open: url }); } else await self.clients.openWindow(url);
  })());
});
