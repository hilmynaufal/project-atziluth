// Notifikasi push (Web Push + VAPID) agar HP tahu ada izin yang menunggu saat aplikasi tertutup.
// Isi notifikasi sengaja generik: layar kunci HP bisa dilihat orang lain, dan isi tulisan tidak
// pernah ikut. Muatan terenkripsi ujung ke ujung untuk perangkat pelanggan; layanan push (Google,
// Apple, Mozilla) hanya melihat bahwa ada pesan untuk endpoint itu.
import { createRequire } from 'node:module';

// web-push adalah paket CommonJS tanpa tipe; dimuat lewat require supaya pemeriksa tipe tidak menelusuri isinya.
const webpush = /** @type {{ generateVAPIDKeys(): { publicKey: string, privateKey: string }, sendNotification(l: unknown, m: string, o: unknown): Promise<unknown> }} */ (createRequire(import.meta.url)('web-push'));

/** @typedef {{ endpoint: string, keys: { p256dh: string, auth: string } }} Langganan */
/** @typedef {(langganan: Langganan, muatan: string, opsi: { vapidDetails: { subject: string, publicKey: string, privateKey: string }, TTL: number, urgency: 'high' }) => Promise<unknown>} PengirimPush */

const KONTAK_BAWAAN = 'mailto:atziluth@example.com';

/**
 * @param {object} o
 * @param {import('node:sqlite').DatabaseSync} o.db
 * @param {PengirimPush} [o.kirim]   bisa diganti saat uji
 * @param {string} [o.kontak]        subjek VAPID (mailto: atau https:); bukan data pribadi pengguna
 * @param {(pesan: string) => void} [o.catatGalat]
 */
export function buatDorong({ db, kirim = (l, m, o) => webpush.sendNotification(l, m, o), kontak = KONTAK_BAWAAN, catatGalat = (p) => console.error(p) }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pengaturan (kunci TEXT PRIMARY KEY, nilai TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS langganan_push (
      endpoint    TEXT PRIMARY KEY,
      perangkat_id TEXT NOT NULL,
      p256dh      TEXT NOT NULL,
      auth        TEXT NOT NULL,
      dibuat      TEXT NOT NULL
    );
  `);
  const ambil = db.prepare('SELECT nilai FROM pengaturan WHERE kunci = ?');
  const simpan = db.prepare('INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai');
  const sisip = db.prepare('INSERT INTO langganan_push (endpoint, perangkat_id, p256dh, auth, dibuat) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET perangkat_id = excluded.perangkat_id, p256dh = excluded.p256dh, auth = excluded.auth');
  const hapusEndpoint = db.prepare('DELETE FROM langganan_push WHERE endpoint = ?');
  const hapusEndpointPerangkat = db.prepare('DELETE FROM langganan_push WHERE endpoint = ? AND perangkat_id = ?');
  const hapusPerangkat = db.prepare('DELETE FROM langganan_push WHERE perangkat_id = ?');
  // Hanya perangkat kendali yang masih aktif yang menerima notifikasi.
  const aktif = db.prepare("SELECT l.endpoint, l.p256dh, l.auth FROM langganan_push l JOIN perangkat p ON p.id = l.perangkat_id WHERE p.dicabut IS NULL AND p.lingkup = 'kendali'");
  const hitung = db.prepare('SELECT COUNT(*) AS n FROM langganan_push WHERE perangkat_id = ?');

  /** @returns {{ publicKey: string, privateKey: string }} */
  function kunci() {
    const a = /** @type {any} */ (ambil.get('vapid_publik'))?.nilai;
    const b = /** @type {any} */ (ambil.get('vapid_privat'))?.nilai;
    if (a && b) return { publicKey: a, privateKey: b };
    const baru = webpush.generateVAPIDKeys();
    simpan.run('vapid_publik', baru.publicKey); simpan.run('vapid_privat', baru.privateKey);
    return baru;
  }
  const pasangan = kunci();

  return {
    kunciPublik: () => pasangan.publicKey,

    /** @param {string} perangkatId @param {unknown} badan @returns {boolean} false bila bentuk langganan tidak sah */
    daftarkan(perangkatId, badan) {
      const b = /** @type {any} */ (badan);
      const ok = typeof b?.endpoint === 'string' && /^https:\/\//.test(b.endpoint) && b.endpoint.length <= 2048
        && typeof b?.keys?.p256dh === 'string' && typeof b?.keys?.auth === 'string' && b.keys.p256dh.length <= 256 && b.keys.auth.length <= 64;
      if (!ok) return false;
      sisip.run(b.endpoint, perangkatId, b.keys.p256dh, b.keys.auth, new Date().toISOString());
      return true;
    },

    /** Hanya pemilik langganan yang bisa membatalkannya. */
    batalkan: (/** @type {string} */ perangkatId, /** @type {string} */ endpoint) => Number(hapusEndpointPerangkat.run(endpoint, perangkatId).changes) > 0,
    lepasPerangkat: (/** @type {string} */ perangkatId) => { hapusPerangkat.run(perangkatId); },
    jumlah: (/** @type {string} */ perangkatId) => Number(/** @type {any} */ (hitung.get(perangkatId)).n),

    /**
     * Mengirim satu notifikasi ke semua perangkat kendali yang berlangganan.
     * @param {{ judul: string, isi: string, tag: string }} muatan
     * @returns {Promise<{ terkirim: number, gagal: number }>}
     */
    async kabari(muatan) {
      const daftar = /** @type {{ endpoint: string, p256dh: string, auth: string }[]} */ (/** @type {unknown} */ (aktif.all()));
      let terkirim = 0, gagal = 0;
      await Promise.all(daftar.map(async (l) => {
        try {
          await kirim({ endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } }, JSON.stringify(muatan),
            { vapidDetails: { subject: kontak, publicKey: pasangan.publicKey, privateKey: pasangan.privateKey }, TTL: 120, urgency: 'high' });
          terkirim++;
        } catch (e) {
          gagal++;
          const kode = /** @type {any} */ (e)?.statusCode;
          if (kode === 404 || kode === 410) hapusEndpoint.run(l.endpoint);   // langganan sudah tidak berlaku
          else catatGalat(`Push gagal (${kode ?? 'tanpa kode'}): ${String(/** @type {any} */ (e)?.message ?? e).slice(0, 120)}`);
        }
      }));
      return { terkirim, gagal };
    },
  };
}
