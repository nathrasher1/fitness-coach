// Fitness Coach service worker: keeps a copy of the static shell (HTML, CSS, JS, images)
// so the page can paint while the free server is waking up.
// Network first, with a short timeout: when the server answers quickly you always get the
// latest files; when it is asleep, the cached shell shows and the app's own
// "Waking up the server…" message takes over. API calls (/api/*) are never cached.
const CACHE = 'fc-shell-v1';
const SHELL = ['/', '/styles.css', '/app.js', '/wake.js', '/demo.js', '/nav.js', '/landing.js', '/onboarding.js', '/coach.js'];
const TIMEOUT_MS = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('fc-shell-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function cacheable(req, url) {
  return req.method === 'GET' && url.origin === self.location.origin && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/reset');
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (!cacheable(req, url)) return; // default network handling
  const key = req.mode === 'navigate' ? '/' : req;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') cache.put(key, res.clone()).catch(() => {});
      return res;
    });
    const timeout = new Promise((resolve) => setTimeout(resolve, TIMEOUT_MS, null));
    const first = await Promise.race([network.catch(() => null), timeout]);
    if (first) return first;
    const cached = await cache.match(key);
    if (cached) { e.waitUntil(network.catch(() => {})); return cached; }
    return network;
  })());
});
