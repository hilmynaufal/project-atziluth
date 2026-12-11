// Service worker minimal: cangkang aplikasi (HTML, JS, CSS, ikon) tetap terbuka saat jaringan putus.
// Data tidak pernah disimpan di sini: REST dan WebSocket langsung ke server, dan hanya GET
// untuk aset statis yang ditangani. Obrolan, token, dan peristiwa tidak lewat cache.
const VERSI = 'atz-cangkang-v1';
const CANGKANG = ['/', '/manifest.webmanifest', '/ikon-192.png'];
const ASET_STATIS = /^\/(assets\/|fonts\/|ikon-|manifest\.webmanifest$)/;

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

// Notifikasi push: server hanya mengirim pemberitahuan generik bahwa ada izin yang menunggu.
// Isi tulisan tidak pernah ikut; jawabannya dilakukan di aplikasi.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { /* muatan tidak sah: pakai teks bawaan */ }
  e.waitUntil(self.registration.showNotification(String(m.judul || 'Atziluth'), {
    body: String(m.isi || 'Ada yang menunggu.'), tag: String(m.tag || 'atziluth'), renotify: true,
    icon: '/ikon-192.png', badge: '/ikon-192.png', data: { url: '/#izin' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const tujuan = new URL('/#izin', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((daftar) => {
    const buka = daftar.find((c) => new URL(c.url).origin === self.location.origin);
    if (buka) return buka.focus().then((c) => { try { c.postMessage({ jenis: 'buka-izin' }); } catch { /* */ } return c; });
    return self.clients.openWindow(tujuan);
  }));
});
