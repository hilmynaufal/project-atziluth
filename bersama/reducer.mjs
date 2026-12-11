// Reducer acuan untuk aliran peristiwa agen v1. Tanpa dependensi.
// Dipakai sama persis oleh PWA HP, overlay desktop, dan dashboard layar eksternal.
// Lihat aliran-peristiwa.md.

/**
 * @typedef {{ v: number, seq?: number, t: string, asisten?: string, tugas?: string, jenis: string, data?: any }} Peristiwa
 * @typedef {{ judul: string, fase: string }} Langkah
 * @typedef {{ id: string, asisten?: string, judul: string, langkahTotal: number, idx: number, langkah: Langkah[] }} Tugas
 * @typedef {{ kode: string, teks: string, jenis: 'tunggal' | 'ganda' | 'teks', pilihan?: { nilai: string, label: string, keterangan?: string }[], wajib: boolean, bolehLain: boolean }} ButirTanya
 * @typedef {{ izinId: string, risiko: string, judul: string, rinci?: string, pratinjau?: string, pertanyaan?: ButirTanya[], kedaluwarsa?: string }} Izin
 * @typedef {{ panggilId: string, alat: string, ringkas?: string, ok?: boolean, hasil?: string }} Jejak
 * @typedef {{ seq: number, alat: string, sifat: 'baca' | 'tulis' | 'tanya', status: 'ok' | 'galat' }} SinyalKerja
 * @typedef {'siaga' | 'jalan' | 'izin' | 'selesai' | 'galat' | 'berhenti'} Mode
 * @typedef {'diam' | 'berpikir' | 'membaca' | 'mengetik' | 'menunggu' | 'menyusun' | 'mendengar' | 'galat' | 'selesai'} Pose
 * @typedef {{ berkas: string, halaman: number, total: number, jenis: 'pdf' | 'url', url?: string, perintah?: { n: number, tombol: string, t: number } }} Presentasi
 * @typedef {{ mode: Mode, tugas: Tugas | null, izin: Izin[], jejak: Jejak[], kerja: SinyalKerja[], seqTerakhir: number, selesaiT: number | null, gagalT: number | null, sistem: any, presentasi: Presentasi | null, presentasiPer: Record<string, Presentasi> }} Keadaan
 */

export const JENDELA_MS = 5000;

/** @returns {Keadaan} */
export function keadaanAwal() {
  return { mode: 'siaga', tugas: null, izin: [], jejak: [], kerja: [], seqTerakhir: 0, selesaiT: null, gagalT: null, sistem: null, presentasi: null, presentasiPer: {} };
}

/** @param {string} iso */
const ms = (iso) => Date.parse(iso);

/**
 * Membuang kunci bernilai undefined, supaya keadaan identik sebelum dan sesudah lewat JSON
 * (snapshot dikirim sebagai JSON, sedangkan klien menurunkan keadaan langsung dari peristiwa).
 * @template {Record<string, any>} T
 * @param {T} o
 * @returns {T}
 */
const bersih = (o) => /** @type {T} */ (Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)));

/** @param {Keadaan} k @param {string | undefined} layar @returns {Presentasi | null} */
const presentasiDari = (k, layar) => (layar ? k.presentasiPer?.[layar] ?? null : k.presentasi);

/** @param {Keadaan} k @param {string | undefined} layar @param {Presentasi | null} nilai @returns {Keadaan} */
function simpanPresentasi(k, layar, nilai) {
  if (!layar) return { ...k, presentasi: nilai };
  const per = { ...(k.presentasiPer ?? {}) };
  if (nilai) per[layar] = nilai; else delete per[layar];
  return { ...k, presentasiPer: per };
}

/**
 * Presentasi yang dimaksud untuk satu layar. Tanpa id: satu-satunya yang ada (presentasi tunggal atau satu layar),
 * atau null bila tidak ada atau ambigu. Dipakai HP untuk menampilkan panel presentasi.
 * @param {Keadaan} k @param {string | null | undefined} [layar]
 * @returns {Presentasi | null}
 */
export function presentasiUntuk(k, layar) {
  if (layar) return k.presentasiPer?.[layar] ?? null;
  const semua = Object.values(k.presentasiPer ?? {});
  return k.presentasi ?? (semua.length === 1 ? semua[0] ?? null : null);
}

/**
 * Mengembalikan keadaan baru (tidak mengubah yang lama).
 * @param {Keadaan} keadaan
 * @param {Peristiwa} p
 * @returns {Keadaan}
 */
export function terapkan(keadaan, p) {
  if (!p || p.v !== 1) return keadaan;                       // versi tak dikenal: abaikan
  if (p.jenis === 'sistem.status') return { ...keadaan, sistem: p.data };
  if (p.seq !== undefined && p.seq <= keadaan.seqTerakhir) return keadaan; // sudah diterima (replay ganda)

  const k = { ...keadaan, seqTerakhir: p.seq ?? keadaan.seqTerakhir };
  const d = p.data || {};

  switch (p.jenis) {
    case 'tugas.mulai':
      if (!p.tugas) return k;                                  // peristiwa tanpa ID tugas: tak sah, abaikan
      return { ...k, mode: 'jalan', izin: [], jejak: [], kerja: [], selesaiT: null, gagalT: null,
        tugas: { id: p.tugas, ...(p.asisten ? { asisten: p.asisten } : {}), judul: d.judul, langkahTotal: d.langkahTotal, idx: -1, langkah: [] } };
    case 'langkah.mulai': {
      if (!k.tugas || k.tugas.id !== p.tugas) return k;
      const langkah = k.tugas.langkah.slice(); langkah[d.idx] = { judul: d.judul, fase: d.fase };
      return { ...k, tugas: { ...k.tugas, idx: d.idx, langkah } };
    }
    case 'alat.panggil':
      return { ...k, jejak: [...k.jejak, bersih({ panggilId: d.panggilId, alat: d.alat, ringkas: d.ringkas })].slice(-5) };
    case 'kerja.sinyal':
      if (!k.tugas || k.tugas.id !== p.tugas || p.seq === undefined) return k;
      return { ...k, kerja: [...k.kerja, { seq: p.seq, alat: d.alat, sifat: d.sifat, status: d.status }].slice(-20) };
    case 'alat.hasil':
      return { ...k, jejak: k.jejak.map(j => j.panggilId === d.panggilId ? { ...j, ok: d.ok, hasil: d.ringkas } : j) };
    case 'izin.minta':
      return { ...k, mode: 'izin', izin: [...k.izin, bersih({ izinId: d.izinId, risiko: d.risiko, judul: d.judul, rinci: d.rinci, pratinjau: d.pratinjau, pertanyaan: d.pertanyaan, kedaluwarsa: d.kedaluwarsa })] };
    case 'izin.putus': {
      if (!k.izin.some(i => i.izinId === d.izinId)) return k;   // keputusan kedua diabaikan
      const izin = k.izin.filter(i => i.izinId !== d.izinId);
      return { ...k, izin, mode: izin.length ? 'izin' : (d.keputusan === 'ya' ? 'jalan' : k.mode === 'izin' ? 'jalan' : k.mode) };
    }
    case 'tugas.selesai':
      return { ...k, mode: 'selesai', izin: [], selesaiT: ms(p.t) };
    case 'tugas.gagal':
      return { ...k, mode: 'galat', izin: [], gagalT: ms(p.t) };
    case 'tugas.dihentikan':
      return { ...k, mode: 'berhenti', izin: [] };
    // Peristiwa dengan `layar` (id layar laptop) mengubah presentasi layar itu di `presentasiPer`; tanpa `layar` mengubah `presentasi`
    // tunggal. Server mengirim ke layar laptop tanpa `layar` (hanya presentasinya sendiri), jadi kode layar tidak berubah.
    case 'presentasi.buka':
      return simpanPresentasi(k, d.layar, bersih({ berkas: d.berkas, halaman: d.halaman, total: d.total, jenis: d.jenis === 'url' ? /** @type {'url'} */ ('url') : /** @type {'pdf'} */ ('pdf'), url: d.jenis === 'url' ? d.url : undefined }));
    case 'presentasi.tombol': {
      // Nomor naik tiap tombol; klien menjalankan hanya nomor yang lebih baru dari yang sudah ditangani, dan tidak mengulang saat replay.
      const a = presentasiDari(k, d.layar);
      return a ? simpanPresentasi(k, d.layar, { ...a, perintah: { n: (a.perintah?.n ?? 0) + 1, tombol: d.tombol, t: ms(p.t) } }) : k;
    }
    case 'presentasi.halaman': {
      const a = presentasiDari(k, d.layar);
      return a ? simpanPresentasi(k, d.layar, { ...a, halaman: Math.min(Math.max(1, d.halaman), a.total) }) : k;
    }
    case 'presentasi.tutup':
      return simpanPresentasi(k, d.layar, null);
    default:
      return k;                                                // jenis lain tak mengubah keadaan tugas
  }
}

/** Langkah yang sedang memakai alat (membaca, menulis, atau menjalankan): panel menampilkan ringkasan panggilannya, bukan judul langkah. @param {string | undefined} fase */
export const fasePakaiAlat = (fase) => fase === 'membaca' || fase === 'menulis' || fase === 'menjalankan';

/**
 * Pose diturunkan dari keadaan dan waktu sekarang (ms), dengan urutan prioritas dari spesifikasi.
 * @param {Keadaan} k
 * @param {number} sekarang
 * @returns {Pose}
 */
export function turunkanPose(k, sekarang) {
  if (k.gagalT !== null && sekarang - k.gagalT < JENDELA_MS) return 'galat';
  if (k.selesaiT !== null && sekarang - k.selesaiT < JENDELA_MS) return 'selesai';
  if (k.izin.length) return 'berpikir';          // bertanya ke pengguna: jari di dagu dan tanda tanya
  if (k.mode !== 'jalan' || !k.tugas) return 'diam';
  const fase = k.tugas.langkah[k.tugas.idx]?.fase;
  if (fase === 'berpikir') return 'menyusun';     // menyusun jawaban: menulis di buku catatan kecil
  if (fase === 'membaca') return 'membaca';
  if (fase === 'menulis' || fase === 'menjalankan') return 'mengetik';
  return 'diam';
}

/**
 * Mode yang ditampilkan: galat dan selesai kembali ke siaga setelah jendela lewat.
 * @param {Keadaan} k
 * @param {number} sekarang
 * @returns {Mode}
 */
export function modeTampil(k, sekarang) {
  if (k.mode === 'galat' && k.gagalT !== null && sekarang - k.gagalT >= JENDELA_MS) return 'siaga';
  if (k.mode === 'selesai' && k.selesaiT !== null && sekarang - k.selesaiT >= JENDELA_MS) return 'siaga';
  if (k.mode === 'berhenti') return 'siaga';
  return k.mode;
}
