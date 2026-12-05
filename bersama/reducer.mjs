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
 * @typedef {'diam' | 'berpikir' | 'membaca' | 'mengetik' | 'menunggu' | 'galat' | 'selesai'} Pose
 * @typedef {{ mode: Mode, tugas: Tugas | null, izin: Izin[], jejak: Jejak[], kerja: SinyalKerja[], seqTerakhir: number, selesaiT: number | null, gagalT: number | null, sistem: any, presentasi: { berkas: string, halaman: number, total: number, jenis: 'pdf' | 'url', url?: string, perintah?: { n: number, tombol: string, t: number } } | null }} Keadaan
 */

export const JENDELA_MS = 5000;

/** @returns {Keadaan} */
export function keadaanAwal() {
  return { mode: 'siaga', tugas: null, izin: [], jejak: [], kerja: [], seqTerakhir: 0, selesaiT: null, gagalT: null, sistem: null, presentasi: null };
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
    case 'presentasi.buka':
      return { ...k, presentasi: bersih({ berkas: d.berkas, halaman: d.halaman, total: d.total, jenis: d.jenis === 'url' ? /** @type {'url'} */ ('url') : /** @type {'pdf'} */ ('pdf'), url: d.jenis === 'url' ? d.url : undefined }) };
    case 'presentasi.tombol':
      // Nomor naik tiap tombol; klien menjalankan hanya nomor yang lebih baru dari yang sudah ditangani, dan tidak mengulang saat replay.
      return k.presentasi ? { ...k, presentasi: { ...k.presentasi, perintah: { n: (k.presentasi.perintah?.n ?? 0) + 1, tombol: d.tombol, t: ms(p.t) } } } : k;
    case 'presentasi.halaman':
      return k.presentasi ? { ...k, presentasi: { ...k.presentasi, halaman: Math.min(Math.max(1, d.halaman), k.presentasi.total) } } : k;
    case 'presentasi.tutup':
      return { ...k, presentasi: null };
    default:
      return k;                                                // jenis lain tak mengubah keadaan tugas
  }
}

/**
 * Pose diturunkan dari keadaan dan waktu sekarang (ms), dengan urutan prioritas dari spesifikasi.
 * @param {Keadaan} k
 * @param {number} sekarang
 * @returns {Pose}
 */
export function turunkanPose(k, sekarang) {
  if (k.gagalT !== null && sekarang - k.gagalT < JENDELA_MS) return 'galat';
  if (k.selesaiT !== null && sekarang - k.selesaiT < JENDELA_MS) return 'selesai';
  if (k.izin.length) return 'menunggu';
  if (k.mode !== 'jalan' || !k.tugas) return 'diam';
  const fase = k.tugas.langkah[k.tugas.idx]?.fase;
  if (fase === 'berpikir') return 'berpikir';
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
