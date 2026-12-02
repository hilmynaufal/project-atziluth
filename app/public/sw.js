// Service worker minimal: cangkang aplikasi (HTML, JS, CSS, ikon) tetap terbuka saat jaringan putus.
// Data tidak pernah disimpan di sini: REST dan WebSocket langsung ke server, dan hanya GET
// untuk aset statis yang ditangani. Obrolan, token, dan peristiwa tidak lewat cache.
const VERSI = 'atz-cangkang-v1';
const CANGKANG = ['/', '/manifest.webmanifest', '/ikon-192.png'];
const ASET_STATIS = /^\/(assets\/|ikon-|manifest\.webmanifest$)/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(CANGKANG)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSI).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Halaman: jaringan dulu supaya versi baru langsung terpakai; cadangan dari cache saat luring.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const salin = r.clone(); caches.open(VERSI).then((c) => c.put('/', salin)); return r; }).catch(() => caches.match('/')));
    return;
  }
  // Aset berhash: cache dulu.
  if (ASET_STATIS.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const salin = r.clone(); caches.open(VERSI).then((c) => c.put(req, salin)); } return r; })));
  }
});
