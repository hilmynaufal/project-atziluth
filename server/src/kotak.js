// Kotak: folder tukar berkas antara HP dan laptop (di dalam folder kerja, mis. ~/ruang-atziluth/kotak).
// Batas keamanan: hanya NAMA berkas (tanpa jalur), tidak menimpa berkas yang ada, tidak mengikuti tautan simbolik,
// berkas yang bisa dijalankan Windows ditolak, ukuran dibatasi, dan penghapusan hanya memindahkan ke `.sampah`.
import { existsSync, lstatSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, parse } from 'node:path';

export const MAKS_UKURAN_KOTAK = 25 * 1024 * 1024;
const POLA_NAMA = /^[\p{L}\p{N} _.()\-+,&@#]{1,120}$/u;
const NAMA_PERANGKAT_WINDOWS = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
const EKSTENSI_DILARANG = /\.(exe|dll|bat|cmd|com|ps1|psm1|vbs|vbe|wsf|hta|lnk|msi|scr|reg|jar|url|js|mjs|cjs)$/i;
const NAMA_SAMPAH = '.sampah';

/** @param {unknown} nama @returns {nama is string} */
export function namaKotakSah(nama) {
  return typeof nama === 'string' && POLA_NAMA.test(nama) && !nama.includes('..') && !nama.startsWith('.') && !nama.endsWith('.') && !nama.endsWith(' ')
    && !NAMA_PERANGKAT_WINDOWS.test(nama) && !EKSTENSI_DILARANG.test(nama);
}

/** Mengubah nama dari HP menjadi nama yang sah: buang jalur, ganti karakter aneh. @param {unknown} mentah */
export function bersihkanNama(mentah) {
  let n = String(mentah ?? '').normalize('NFC').split(/[\\/]/).pop() ?? '';
  n = n.replace(/[^\p{L}\p{N} _.()\-+,&@#]/gu, '_').replace(/\.{2,}/g, '.').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120);
  return n;
}

/** @param {string} folder @returns {{ nama: string, ukuran: number, diubah: string }[]} terbaru dulu */
export function daftarKotak(folder) {
  let isi;
  try { isi = readdirSync(folder); } catch { return []; }
  /** @type {{ nama: string, ukuran: number, diubah: string, ms: number }[]} */
  const hasil = [];
  for (const nama of isi) {
    if (!namaKotakSah(nama)) continue;
    try {
      const st = lstatSync(join(folder, nama));
      if (st.isFile() && !st.isSymbolicLink()) hasil.push({ nama, ukuran: st.size, diubah: st.mtime.toISOString(), ms: st.mtimeMs });
    } catch { /* hilang di tengah jalan */ }
  }
  return hasil.sort((a, b) => b.ms - a.ms).map(({ ms: _ms, ...r }) => r);
}

/** Jalur berkas bila namanya sah, ada, dan berkas biasa; selain itu null. @param {string} folder @param {unknown} nama */
export function jalurKotak(folder, nama) {
  if (!namaKotakSah(nama)) return null;
  const j = join(folder, nama);
  try { const st = lstatSync(j); return st.isFile() && !st.isSymbolicLink() ? j : null; } catch { return null; }
}

/**
 * Menyimpan berkas baru. Nama bentrok diberi akhiran " (2)", " (3)"; tidak pernah menimpa.
 * @param {string} folder @param {unknown} namaMentah @param {Buffer} isi
 * @returns {{ ok: true, nama: string } | { ok: false, galat: string }}
 */
export function simpanKotak(folder, namaMentah, isi) {
  const nama = bersihkanNama(namaMentah);
  if (!namaKotakSah(nama)) return { ok: false, galat: 'Nama atau jenis berkas tidak diizinkan (berkas yang bisa dijalankan ditolak).' };
  if (isi.length === 0) return { ok: false, galat: 'Berkas kosong.' };
  if (isi.length > MAKS_UKURAN_KOTAK) return { ok: false, galat: `Berkas terlalu besar (maksimal ${MAKS_UKURAN_KOTAK / 1024 / 1024} MB).` };
  mkdirSync(folder, { recursive: true });
  const { name, ext } = parse(nama);
  for (let i = 1; i <= 50; i++) {
    const kandidat = i === 1 ? nama : `${name} (${i})${ext}`;
    if (!namaKotakSah(kandidat)) continue;
    try { writeFileSync(join(folder, kandidat), isi, { flag: 'wx' }); return { ok: true, nama: kandidat }; }
    catch (e) { if (/** @type {any} */ (e)?.code !== 'EEXIST') return { ok: false, galat: 'Gagal menyimpan berkas.' }; }
  }
  return { ok: false, galat: 'Terlalu banyak berkas bernama sama.' };
}

/** Memindahkan berkas ke `.sampah` (bisa dipulihkan). @param {string} folder @param {unknown} nama */
export function buangKotak(folder, nama) {
  const j = jalurKotak(folder, nama);
  if (!j || typeof nama !== 'string') return false;
  const sampah = join(folder, NAMA_SAMPAH);
  mkdirSync(sampah, { recursive: true });
  let tujuan = join(sampah, nama);
  if (existsSync(tujuan)) tujuan = join(sampah, `${randomBytes(3).toString('hex')}-${nama}`);
  try { renameSync(j, tujuan); return true; } catch { return false; }
}
