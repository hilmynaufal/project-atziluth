// Penyaring peristiwa per lingkup perangkat dan mode privat. Berjalan di SERVER sebelum data
// dikirim: klien `lihat` (layar eksternal) tidak boleh menerima isi sensitif sama sekali.
//
// Klien `kendali` menerima semuanya. Klien `lihat` memakai daftar putih: jenis yang tidak
// terdaftar (termasuk jenis baru di masa depan) tidak dikirim. Obrolan dan screenshot tidak
// pernah dikirim ke klien `lihat`. Dalam mode privat, judul, perintah, dan hasil juga disamarkan.

/** @typedef {import('@atziluth/bersama/reducer').Peristiwa} Peristiwa */
/** @typedef {import('@atziluth/bersama/reducer').Keadaan} Keadaan */
/** @typedef {import('./autentikasi.js').Lingkup} Lingkup */

const BOLEH_LIHAT = new Set([
  'tugas.mulai', 'langkah.mulai', 'alat.panggil', 'alat.hasil', 'izin.minta', 'izin.putus',
  'tugas.selesai', 'tugas.gagal', 'tugas.dihentikan', 'sistem.status', 'kerja.sinyal',
  'presentasi.buka', 'presentasi.halaman', 'presentasi.tombol', 'presentasi.tutup',
]);

export const JUDUL_IZIN_PRIVAT = 'Permintaan persetujuan baru';
export const PESAN_GAGAL_PRIVAT = 'Tugas dihentikan.';

/**
 * @param {Peristiwa} p
 * @param {Lingkup} lingkup
 * @param {boolean} privat
 * @param {string} [layarId]  id perangkat klien `lihat`. Bila diberikan, hanya presentasi layar itu yang dikirim (tanpa field `layar`),
 *   sehingga kode layar laptop melihat satu presentasi saja seperti dulu.
 * @returns {Peristiwa | null} null bila peristiwa tidak boleh dikirim ke klien ini
 */
export function saring(p, lingkup, privat, layarId) {
  if (lingkup === 'kendali') return p;
  if (!BOLEH_LIHAT.has(p.jenis)) return null;
  if (layarId && p.jenis.startsWith('presentasi.')) {
    // Peristiwa tanpa `layar` (presentasi tunggal) untuk semua layar; yang bersasaran hanya untuk layar itu.
    if (p.data?.layar !== undefined && p.data.layar !== layarId) return null;
    const { layar, ...sisa } = p.data ?? {};
    p = { ...p, data: sisa };
  }
  // `pratinjau` (isi yang akan ditulis) dan `pertanyaan` (isi pertanyaan alat) hanya untuk yang memutuskan izin; layar
  // eksternal tidak pernah menerimanya.
  if (p.jenis === 'izin.minta') { const { pratinjau, pertanyaan, ...sisa } = p.data ?? {}; p = { ...p, data: sisa }; }
  if (!privat) return p;
  if (p.jenis === 'kerja.sinyal') return null;   // mode privat: tidak ada rincian kerja di layar eksternal
  const d = p.data ?? {};
  switch (p.jenis) {
    case 'tugas.mulai': return { ...p, data: { ...d, judul: 'Tugas' } };
    case 'langkah.mulai': return { ...p, data: { ...d, judul: `Langkah ${Number(d.idx) + 1}` } };
    case 'alat.panggil': return { ...p, data: { panggilId: d.panggilId, alat: 'alat', ringkas: '' } };
    case 'alat.hasil': return { ...p, data: { panggilId: d.panggilId, ok: d.ok, ringkas: '' } };
    case 'izin.minta': { const { rinci, ...sisa } = d; return { ...p, data: { ...sisa, judul: JUDUL_IZIN_PRIVAT } }; }
    case 'presentasi.buka': return { ...p, data: { ...d, berkas: 'Presentasi' } };
    case 'tugas.selesai': return { ...p, data: { ringkasan: '' } };
    case 'tugas.gagal': return { ...p, data: { kode: d.kode, pesan: PESAN_GAGAL_PRIVAT } };
    default: return p; // izin.putus, tugas.dihentikan, sistem.status: tidak memuat isi sensitif
  }
}

/**
 * Menyaring keadaan hasil reducer (untuk snapshot) dengan aturan yang sama.
 * @param {Keadaan} k
 * @param {Lingkup} lingkup
 * @param {boolean} privat
 * @param {string} [layarId]  lihat `saring`
 * @returns {Keadaan}
 */
export function saringKeadaan(k, lingkup, privat, layarId) {
  if (lingkup === 'kendali') return k;
  if (layarId) k = { ...k, presentasi: k.presentasiPer?.[layarId] ?? k.presentasi ?? null, presentasiPer: {} };
  if (!privat) return { ...k, izin: k.izin.map(({ pratinjau, pertanyaan, ...sisa }) => sisa) };
  return {
    ...k,
    tugas: k.tugas && {
      ...k.tugas,
      judul: 'Tugas',
      langkah: k.tugas.langkah.map((l, i) => l && { ...l, judul: `Langkah ${i + 1}` }),
    },
    izin: k.izin.map(({ rinci, pratinjau, pertanyaan, ...sisa }) => ({ ...sisa, judul: JUDUL_IZIN_PRIVAT })),
    presentasi: k.presentasi && { ...k.presentasi, berkas: 'Presentasi' },
    jejak: k.jejak.map((j) => ({ panggilId: j.panggilId, alat: 'alat', ...(j.ok !== undefined ? { ok: j.ok } : {}) })),
    kerja: [],
  };
}
