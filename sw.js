// Önce internetten al (güncellemeler hemen gelsin), bağlantı yoksa saklanan kopyayı aç.
// Yayında artır; index.html içindeki ?v= ile aynı olmalı.
const V = 12, CACHE = 'filmligunler-' + V;
const SHELL = ['./', 'css/app.css?v=' + V, 'js/app.js?v=' + V, 'js/ui.js', 'js/config.js', 'js/store.js', 'js/store-demo.js', 'js/store-supabase.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/logo.png', 'icons/misir.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('filmligunler-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // no-cache: tarayıcının sakladığı eski dosya sunucuya sorulmadan kullanılmaz.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || (e.request.mode === 'navigate' && await caches.match('./')) || Response.error()));
});
