// Önce internetten al (güncellemeler hemen gelsin), bağlantı yoksa saklanan kopyayı aç.
// Yayında artır; index.html içindeki ?v= ile aynı olmalı.
const V = 59, CACHE = 'filmligunler-' + V;
const SHELL = ['./', 'css/app.css?v=' + V, 'js/app.js?v=' + V, 'js/acilis.js', 'js/serit.js', 'js/dogum.js', 'js/istatistik.js', 'js/ui.js', 'js/config.js', 'js/store.js', 'js/store-demo.js', 'js/store-supabase.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/logo.png', 'icons/misir.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('filmligunler-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Bildirim: içerik { id, title, body, url }. id aynıysa ikincisi birincinin yerine geçer.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch { /* boş gelirse de bir şey göstermek zorunlu */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'Filmligünler', { body: d.body || '', tag: d.id, icon: 'icons/icon-192.png', badge: 'icons/rozet.png', lang: 'tr', data: { url: d.url || '#film' } }),
    self.clients.matchAll({ type: 'window' }).then(cs => cs.forEach(c => c.postMessage({ fresh: true }))),
  ]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url || '#film';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async cs => {
    const c = cs.find(c => new URL(c.url).pathname === new URL('./', self.registration.scope).pathname);
    if (!c) return self.clients.openWindow('./' + url);
    c.postMessage({ go: url });
    return c.focus();
  }));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // no-cache: tarayıcının sakladığı eski dosya sunucuya sorulmadan kullanılmaz.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || (e.request.mode === 'navigate' && await caches.match('./')) || Response.error()));
});
