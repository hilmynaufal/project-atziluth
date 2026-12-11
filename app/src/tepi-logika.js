// Efek tepi layar laptop: dari keadaan agen menjadi satu keadaan visual dan warna cahayanya (tanpa DOM, bisa diuji di Node).
import { turunkanPose } from '@atziluth/bersama/reducer';
import { TOKOH } from '@atziluth/bersama/maskot';

export const WARNA_IZIN = '#f5c542';
export const WARNA_SELESAI = '#3fcb84';
export const WARNA_GALAT = '#f0605d';

/** @typedef {'siaga' | 'berpikir' | 'alat' | 'izin' | 'selesai' | 'galat'} KeadaanTepi */

/**
 * Panel kerja mana yang tampil: Beriah (meja riset) atau Assiah (jendela browser) untuk tugas mereka, selain itu Yetzirah
 * (panggung duo Rakit). null bila belum ada sinyal kerja pada tugas ini.
 * @param {import('@atziluth/bersama/reducer').Keadaan} k
 * @returns {'ber' | 'ass' | 'yet' | null}
 */
export function jenisPanel(k) {
  if (!k.kerja.length) return null;
  const a = k.tugas?.asisten;
  return a === 'ber' || a === 'ass' ? a : 'yet';
}

/**
 * Cara menggambarkan satu alat Beriah/Assiah di panelnya: jenis gerak dan kalimat pendek (tanpa isi, alamat, atau kata kunci).
 * @type {Record<string, { aksi: string, kata: string }>}
 */
const AKSI_KERJA = {
  cari_web: { aksi: 'cari', kata: 'Mencari di web' },
  baca_halaman: { aksi: 'baca', kata: 'Membaca halaman' },
  daftar_folder: { aksi: 'berkas', kata: 'Melihat isi folder' },
  baca_berkas: { aksi: 'berkas', kata: 'Membuka catatan' },
  tulis_berkas: { aksi: 'tulis', kata: 'Menulis catatan' },
  hapus_berkas: { aksi: 'berkas', kata: 'Merapikan berkas' },
  buka_halaman: { aksi: 'buka', kata: 'Membuka halaman' },
  baca_elemen: { aksi: 'pindai', kata: 'Membaca isi halaman' },
  baca_layar: { aksi: 'pindai', kata: 'Membaca isi halaman' },
  gulir: { aksi: 'gulir', kata: 'Menggulir halaman' },
  gulir_layar: { aksi: 'gulir', kata: 'Menggulir halaman' },
  klik: { aksi: 'klik', kata: 'Mengklik' },
  klik_layar: { aksi: 'klik', kata: 'Mengklik' },
  ketik: { aksi: 'ketik', kata: 'Mengisi kolom' },
  ketik_layar: { aksi: 'ketik', kata: 'Mengisi kolom' },
  tekan_tombol: { aksi: 'tombol', kata: 'Menekan tombol' },
  screenshot_halaman: { aksi: 'foto', kata: 'Mengambil gambar' },
};
/** @param {string} alat @returns {{ aksi: string, kata: string } | null} */
export const aksiKerja = (alat) => (Object.hasOwn(AKSI_KERJA, alat) ? AKSI_KERJA[alat] : null);

/**
 * @param {import('@atziluth/bersama/reducer').Keadaan} keadaan
 * @param {number} sekarang
 * @param {boolean} terhubung  putus dari server: tidak ada efek (keadaan terakhir bisa basi)
 * @returns {{ kead: KeadaanTepi, warna: string, asisten: string }}
 */
export function keadaanTepi(keadaan, sekarang, terhubung) {
  // Selama Yetzirah bekerja di Rakit (ada sinyal kerja pada tugas ini), cahaya berwarna Yetzirah walau tugasnya milik asisten lain.
  const asisten = jenisPanel(keadaan) ?? (keadaan.tugas?.asisten && Object.hasOwn(TOKOH, keadaan.tugas.asisten) ? keadaan.tugas.asisten : 'atz');
  const aksen = TOKOH[/** @type {keyof typeof TOKOH} */ (asisten)].aksen;
  if (!terhubung) return { kead: 'siaga', warna: aksen, asisten };
  const pose = turunkanPose(keadaan, sekarang);
  if (pose === 'galat') return { kead: 'galat', warna: WARNA_GALAT, asisten };
  if (pose === 'selesai') return { kead: 'selesai', warna: WARNA_SELESAI, asisten };
  if (keadaan.izin.length) return { kead: 'izin', warna: WARNA_IZIN, asisten };   // pose izin dan pose menyusun jawaban berbeda
  if (pose === 'membaca' || pose === 'mengetik') return { kead: 'alat', warna: aksen, asisten };
  if (pose === 'berpikir' || pose === 'menyusun') return { kead: 'berpikir', warna: aksen, asisten };
  return { kead: 'siaga', warna: aksen, asisten };
}

const LABEL = /** @type {Record<string, string>} */ ({ berpikir: 'berpikir…', alat: 'bekerja…', izin: 'menunggu izin di HP', selesai: 'selesai', galat: 'ada kendala', siaga: '' });

/** Judul langkah yang sedang berjalan (di mode privat server sudah menyamarkannya menjadi "Langkah n"). @param {import('@atziluth/bersama/reducer').Keadaan} k */
const langkahKini = (k) => (k.tugas && k.tugas.idx >= 0 ? k.tugas.langkah[k.tugas.idx]?.judul : undefined);

/**
 * Isi pil status di tepi atas: siapa dan sedang apa.
 * @param {import('@atziluth/bersama/reducer').Keadaan} keadaan
 * @param {number} sekarang
 * @param {boolean} terhubung
 * @returns {{ kead: KeadaanTepi, asisten: string, nama: string, teks: string }}
 */
export function isiPil(keadaan, sekarang, terhubung) {
  const t = keadaanTepi(keadaan, sekarang, terhubung);
  const langkah = t.kead === 'alat' || t.kead === 'berpikir' ? langkahKini(keadaan) : undefined;
  return { kead: t.kead, asisten: t.asisten, nama: TOKOH[/** @type {keyof typeof TOKOH} */ (t.asisten)].nama, teks: langkah ?? LABEL[t.kead] ?? '' };
}

/**
 * Narasi takeover: tiga langkah terakhir (yang terbaru paling bawah), seperti teks berjalan di wizard Rakit.
 * @param {import('@atziluth/bersama/reducer').Keadaan} k
 * @returns {string[]}
 */
export function barisNarasi(k) {
  if (!k.tugas) return [];
  return k.tugas.langkah.slice(0, Math.max(0, k.tugas.idx + 1)).map((l) => l?.judul).filter(Boolean).slice(-3);
}

/**
 * Nada halus untuk perpindahan keadaan: mulai bekerja, butuh izin, selesai, galat. Berpikir ↔ alat tidak berbunyi.
 * @param {KeadaanTepi} sebelum @param {KeadaanTepi} sesudah
 * @returns {'mulai' | 'izin' | 'selesai' | 'galat' | null}
 */
export function nadaUntuk(sebelum, sesudah) {
  if (sebelum === sesudah) return null;
  if (sesudah === 'izin') return 'izin';
  if (sesudah === 'selesai') return 'selesai';
  if (sesudah === 'galat') return 'galat';
  if (sebelum === 'siaga' && (sesudah === 'berpikir' || sesudah === 'alat')) return 'mulai';
  return null;
}
