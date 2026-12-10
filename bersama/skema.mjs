// Skema peristiwa agen v1 (Zod). Sumber kebenaran untuk validasi di server dan uji.
// Lihat docs/arsitektur/aliran-peristiwa.md.
import { z } from 'zod';

const teks = z.string().min(1);
const waktu = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'bukan waktu ISO yang sah');

export const FASE = ['berpikir', 'membaca', 'menulis', 'menjalankan', 'menunggu'];
export const RISIKO = ['rendah', 'sedang', 'tinggi'];
export const ASISTEN = ['atz', 'ber', 'yet', 'ass'];

/** Satu butir pertanyaan (izin.minta dengan `pertanyaan`: alat bertanya ke pengguna, mis. Yetzirah lewat rakit_tanya). */
export const BUTIR = z.object({
  kode: teks,
  teks,
  jenis: z.enum(['tunggal', 'ganda', 'teks']),
  pilihan: z.array(z.object({ nilai: teks, label: teks, keterangan: z.string().optional() })).max(6).optional(),
  wajib: z.boolean(),
  bolehLain: z.boolean(),
});

/** Skema `data` untuk tiap jenis peristiwa yang disimpan. */
export const DATA = {
  'tugas.mulai': z.object({ judul: teks, langkahTotal: z.number().int().min(0), sumber: z.enum(['hp', 'jadwal', 'desktop']) }),
  'langkah.mulai': z.object({ idx: z.number().int().min(0), judul: teks, fase: z.enum(FASE) }),
  'alat.panggil': z.object({ panggilId: teks, alat: teks, ringkas: z.string(), rinci: z.string().optional() }),
  'alat.hasil': z.object({ panggilId: teks, ok: z.boolean(), ringkas: z.string(), rinci: z.string().optional() }),
  'izin.minta': z.object({ izinId: teks, risiko: z.enum(RISIKO), judul: teks, rinci: z.string().optional(), pratinjau: z.string().optional(), pertanyaan: z.array(BUTIR).min(1).max(5).optional(), kedaluwarsa: waktu }),
  'izin.putus': z.object({ izinId: teks, keputusan: z.enum(['ya', 'tidak', 'kedaluwarsa']), dari: z.enum(['hp', 'desktop', 'sistem']) }),
  // Sinyal kerja Yetzirah di Rakit (T2): hanya nama alat, sifatnya, dan hasilnya; tanpa isi data. Menggerakkan panggung di layar laptop.
  'kerja.sinyal': z.object({ alat: teks.max(60), sifat: z.enum(['baca', 'tulis', 'tanya']), status: z.enum(['ok', 'galat']) }),
  'tugas.selesai': z.object({ ringkasan: z.string(), berkas: z.array(z.string()).optional() }),
  'tugas.gagal': z.object({ kode: z.enum(['alat_gagal', 'koneksi', 'batas_langkah', 'ditolak', 'tak_terduga']), pesan: z.string() }),
  'tugas.dihentikan': z.object({ oleh: teks }),
  'screenshot.baru': z.object({ id: teks, judul: z.string(), url: teks }),
  'presentasi.buka': z.object({ berkas: teks, halaman: z.number().int().min(1), total: z.number().int().min(1), jenis: z.enum(['pdf', 'url']).optional(), url: z.string().max(2000).optional(), layar: z.string().max(80).optional() }),
  'presentasi.tombol': z.object({ tombol: z.enum(['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'PageDown', 'PageUp', 'Home', 'End', 'Space']), layar: z.string().max(80).optional() }),
  'presentasi.halaman': z.object({ halaman: z.number().int().min(1), layar: z.string().max(80).optional() }),
  'presentasi.tutup': z.object({ layar: z.string().max(80).optional() }),
  'pesan.pengguna': z.object({ teks }),
  'pesan.asisten': z.object({ teks, lampiran: z.array(z.string()).optional() }),
};

/** Skema `data` untuk `sistem.status` (tidak disimpan, tidak punya seq). */
export const DATA_STATUS = z.object({
  cpu: z.number().min(0).max(100),
  ram: z.number().min(0).max(100),
  disk: z.number().min(0).max(100),
  baterai: z.number().min(0).max(100).nullable(),
  daring: z.boolean(),
});

export const JENIS_DISIMPAN = Object.keys(DATA);

/**
 * Memeriksa masukan untuk disimpan: { asisten, tugas?, jenis, data }.
 * Melempar ZodError atau Error bila tidak sah.
 * @param {unknown} masukan
 */
export function cekMasukan(masukan) {
  const dasar = z.object({ asisten: z.enum(ASISTEN), tugas: teks.optional(), jenis: z.string(), data: z.unknown() }).parse(masukan);
  const skema = /** @type {Record<string, z.ZodType>} */ (DATA)[dasar.jenis];
  if (!skema) throw new Error(`jenis peristiwa tidak dikenal: ${dasar.jenis}`);
  const perluTugas = dasar.jenis.startsWith('tugas.') || dasar.jenis.startsWith('langkah.') || dasar.jenis.startsWith('alat.') || dasar.jenis.startsWith('izin.') || dasar.jenis.startsWith('kerja.');
  if (perluTugas && !dasar.tugas) throw new Error(`peristiwa ${dasar.jenis} wajib punya ID tugas`);
  return { asisten: dasar.asisten, tugas: dasar.tugas, jenis: dasar.jenis, data: skema.parse(dasar.data) };
}

/** Skema amplop untuk peristiwa yang sudah tersimpan (punya v, seq, t). */
export const Peristiwa = z.object({
  v: z.literal(1), seq: z.number().int().positive(), t: waktu, asisten: z.enum(ASISTEN), tugas: teks.optional(),
  jenis: z.string(), data: z.unknown(),
});
