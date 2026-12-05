// Kendali layar laptop dari HP: atur tampilan, lihat keadaan kasar (tanpa gambar), dan screenshot sekali ambil.
// Server hanya meneruskan perintah ke aplikasi layar laptop (lingkup `lihat`) lewat jalur perintah yang sama dengan clipboard.
// Semua yang datang BALIK dari laptop diperlakukan sebagai data tidak tepercaya: dibersihkan bentuknya, dan gambar diperiksa.
import { z } from 'zod';

/** Perubahan pilihan yang boleh diminta HP. Izin lihat layar, "tampak di rekaman", dan pintasan darurat sengaja tidak ada: itu hak pemilik laptop. */
export const SkemaAturLayar = z.object({
  tampilan: z.enum(['maskot', 'efek', 'takeover']).optional(),
  intensitas: z.enum(['rendah', 'sedang', 'tinggi']).optional(),
  suara: z.boolean().optional(),
  jedaOtomatis: z.boolean().optional(),
  sudut: z.enum(['kanan-bawah', 'kiri-bawah', 'kanan-atas', 'kiri-atas']).optional(),
}).strict().refine((o) => Object.keys(o).length > 0, { message: 'tidak ada yang diubah' });

const KEADAAN = new Set(['normal', 'penuh', 'presentasi', 'terkunci', 'tak-diketahui']);
const pilih = (/** @type {unknown} */ v, /** @type {string[]} */ sah, /** @type {string} */ awal) => (typeof v === 'string' && sah.includes(v) ? v : awal);

/**
 * Membersihkan status dari laptop menjadi bentuk yang pasti: nilai di luar daftar diganti bawaan, tidak ada bidang lain yang lolos.
 * @param {any} d
 */
export function bersihkanStatusLayar(d) {
  const waktu = typeof d?.terakhirDilihat === 'string' && Number.isFinite(Date.parse(d.terakhirDilihat)) ? new Date(d.terakhirDilihat).toISOString() : null;
  return {
    tampilan: pilih(d?.tampilan, ['maskot', 'efek', 'takeover'], 'efek'),
    intensitas: pilih(d?.intensitas, ['rendah', 'sedang', 'tinggi'], 'sedang'),
    sudut: pilih(d?.sudut, ['kanan-bawah', 'kiri-bawah', 'kanan-atas', 'kiri-atas'], 'kanan-bawah'),
    suara: d?.suara === true,
    jedaOtomatis: d?.jedaOtomatis !== false,
    efekDimatikan: d?.efekDimatikan === true,
    keadaanLayar: KEADAAN.has(d?.keadaanLayar) ? /** @type {string} */ (d.keadaanLayar) : 'tak-diketahui',
    presentasi: d?.presentasi === true,
    izinLihatLayar: d?.izinLihatLayar === true,
    jumlahLayar: Number.isInteger(d?.jumlahLayar) ? Math.min(Math.max(d.jumlahLayar, 0), 16) : 1,
    terakhirDilihat: waktu,
  };
}

/** Batas gambar yang diterima dari laptop (setelah didekode). */
export const MAKS_GAMBAR_LAYAR = 2 * 1024 * 1024;

/**
 * Memeriksa screenshot dari laptop: base64 yang sah dan benar-benar JPEG, bukan sembarang isi yang diberi tipe gambar.
 * @param {any} data
 * @returns {Buffer | null}
 */
export function periksaGambarLayar(data) {
  const g = data?.gambar;
  if (typeof g !== 'string' || g.length === 0 || g.length > Math.ceil(MAKS_GAMBAR_LAYAR * 4 / 3) + 8 || !/^[A-Za-z0-9+/]+={0,2}$/.test(g)) return null;
  const b = Buffer.from(g, 'base64');
  if (b.length < 4 || b.length > MAKS_GAMBAR_LAYAR) return null;
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? b : null;
}
