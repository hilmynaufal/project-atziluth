// Notifikasi push di sisi HP: berlangganan lewat service worker dan mendaftarkannya ke server.
// Semua API peramban diterima sebagai argumen supaya bisa diuji tanpa peramban.

/** @param {string} b64 */
export function kunciKeBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const baku = (b64 + pad).replace(/-/g, '+').replace(/_/g, '/');
  const mentah = atob(baku);
  return Uint8Array.from(mentah, (c) => c.charCodeAt(0));
}

/**
 * @typedef {'tak-didukung' | 'ditolak' | 'mati' | 'aktif'} StatusPush
 * @param {{ nav?: any, notif?: any }} [o]
 * @returns {Promise<StatusPush>}
 */
export async function statusPush({ nav = globalThis.navigator, notif = globalThis.Notification } = {}) {
  if (!nav?.serviceWorker || !notif || !('PushManager' in globalThis)) return 'tak-didukung';
  if (notif.permission === 'denied') return 'ditolak';
  try {
    const reg = await nav.serviceWorker.getRegistration();
    return (await reg?.pushManager.getSubscription()) ? 'aktif' : 'mati';
  } catch { return 'mati'; }
}

/**
 * Meminta izin notifikasi, berlangganan, dan mendaftarkan ke server.
 * @param {{ ambilKunciPush: () => Promise<{ ok: boolean, kunci?: string, galat: string | null }>, daftarkanPush: (l: unknown) => Promise<{ ok: boolean, galat: string | null }> }} klien
 * @param {{ nav?: any, notif?: any }} [o]
 * @returns {Promise<{ ok: boolean, galat: string | null }>}
 */
export async function aktifkanPush(klien, { nav = globalThis.navigator, notif = globalThis.Notification } = {}) {
  if (await statusPush({ nav, notif }) === 'tak-didukung') return { ok: false, galat: 'Peramban ini belum mendukung notifikasi. Di iPhone, pasang aplikasi ke layar utama dulu.' };
  const izin = notif.permission === 'granted' ? 'granted' : await notif.requestPermission();
  if (izin !== 'granted') return { ok: false, galat: 'Izin notifikasi ditolak. Aktifkan lewat pengaturan situs di peramban.' };
  const k = await klien.ambilKunciPush();
  if (!k.ok || !k.kunci) return { ok: false, galat: k.galat ?? 'Server tidak memberi kunci push.' };
  try {
    const reg = await nav.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunciKeBytes(k.kunci) });
    return await klien.daftarkanPush(sub.toJSON());
  } catch (e) { return { ok: false, galat: 'Gagal berlangganan: ' + String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) }; }
}

/** @param {{ batalkanPush: (endpoint: string) => Promise<{ ok: boolean, galat: string | null }> }} klien @param {{ nav?: any }} [o] */
export async function matikanPush(klien, { nav = globalThis.navigator } = {}) {
  try {
    const reg = await nav.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await klien.batalkanPush(sub.endpoint); await sub.unsubscribe(); }
    return { ok: true, galat: null };
  } catch (e) { return { ok: false, galat: String(/** @type {any} */ (e)?.message ?? e).slice(0, 120) }; }
}
