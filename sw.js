// Network first, cache as offline fallback: updates arrive without version bumps.
const CACHE = 'nachitica';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/logic.js', 'js/art.js', 'js/fx.js', 'js/terrain.js', 'js/questions.js', 'js/textures.js', 'js/world3d.js', 'vendor/three.min.js', 'js/i18n.js', 'js/sound.js', 'js/store.js',
  'fonts/baloo-2-latin-wght-normal.woff2', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
      return res;
    }
    // A server error or a firewall challenge must not break an app that is already saved.
    return saved().then((hit) => hit || res);
  }).catch(() => saved().then((hit) => hit || Response.error())));
});
