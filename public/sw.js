// Caches the shell so the app opens without signal. The plan and the checks live in localStorage (store.js).
const CACHE = '2600-34';
const SHELL = ['/', '/styles.css', '/display.woff2', '/text.woff2', '/preact.js', '/app.js', '/logo.js', '/store.js', '/data.js', '/charts.js', '/shape.js', '/icons.js', '/sheet.js', '/calendar.js', '/today.js', '/anatomy.js', '/moves.js', '/figure.js', '/body.bin', '/move-sheet.js', '/health.js', '/calm.js', '/food.js', '/progress.js', '/setup.js', '/account.js', '/pin.js', '/files.js', '/manifest.webmanifest', '/icons/180.png', '/icons/192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/** Network first with a short wait, so all files come from the same release; the cache covers bad signal. */
async function shell(request, key) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(key);
  const net = fetch(request).then((res) => { if (res.ok) cache.put(key, res.clone()); return res; });
  if (!hit) return net;
  net.catch(() => {});
  return Promise.race([net.catch(() => hit), new Promise((r) => setTimeout(() => r(hit), 1500))]);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/coach')) return;
  e.respondWith(shell(e.request, e.request.mode === 'navigate' ? '/' : url.pathname));
});
