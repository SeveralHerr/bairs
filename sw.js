// Offline support. The build replaces __VERSION__ so each release gets a fresh cache.
const CACHE = 'bairs-__VERSION__';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
const FONTS = /^fonts\.(googleapis|gstatic)\.com$/;
const SCOPE = new URL(self.registration.scope).pathname;
// Only the game's own files go in the cache, never other pages under the same origin.
const CORE_PATHS = new Set(CORE.map(p => new URL(p, self.registration.scope).pathname));
const isGamePage = url => url.pathname === SCOPE || url.pathname === SCOPE + 'index.html';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('bairs-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The page: network first so updates arrive, cache when offline. Only a good copy of the game
  // itself replaces the cached page, so a 404 elsewhere on the site never becomes the offline game.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req)
      .then(res => {
        if (res.ok && url.origin === location.origin && isGamePage(url)) {
          const copy = res.clone(); caches.open(CACHE).then(c => c.put('index.html', copy));
        }
        return res;
      })
      .catch(() => caches.match('index.html')));
    return;
  }

  // Icons, manifest and fonts: cache first, refreshed in the background. The font CSS is a CORS
  // request, so only an ok copy is kept; font files (gstatic) may be opaque.
  const own = url.origin === location.origin && CORE_PATHS.has(url.pathname);
  const font = FONTS.test(url.hostname);
  if (own || font) {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok || (font && res.type === 'opaque' && url.hostname !== 'fonts.googleapis.com')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => hit || Response.error());
      return hit || net;
    }));
  }
});
