// Berkas presentasi (PDF) di satu folder: daftar, validasi nama, dan hitung halaman.
// Nama hanya berupa nama berkas (tanpa jalur), berakhiran .pdf, bukan tautan simbolik, berawalan %PDF-.
import { closeSync, lstatSync, openSync, readSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import dns from 'node:dns/promises';
import { alamatPublik, urlAman } from './alat/web.js';

export const MAKS_UKURAN_PDF = 50 * 1024 * 1024;
const POLA_NAMA = /^[\p{L}\p{N} _.()\-]{1,100}\.pdf$/iu;

/** @param {unknown} nama @returns {nama is string} */
export function namaPdfSah(nama) {
  return typeof nama === 'string' && POLA_NAMA.test(nama) && !nama.includes('..') && !nama.startsWith('.');
}

/** @param {string} folder @returns {{ nama: string, ukuran: number }[]} */
export function daftarPdf(folder) {
  let isi;
  try { isi = readdirSync(folder); } catch { return []; }
  const hasil = [];
  for (const nama of isi) {
    if (!namaPdfSah(nama)) continue;
    try {
      const st = lstatSync(join(folder, nama));
      if (st.isFile() && !st.isSymbolicLink() && st.size > 0 && st.size <= MAKS_UKURAN_PDF) hasil.push({ nama, ukuran: st.size });
    } catch { /* hilang di tengah jalan */ }
  }
  return hasil.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

/**
 * Memeriksa satu berkas PDF dan menghitung halamannya.
 * @param {string} folder @param {unknown} nama
 * @returns {Promise<{ ok: true, jalur: string, total: number } | { ok: false, galat: string }>}
 */
export async function periksaPdf(folder, nama) {
  if (!namaPdfSah(nama)) return { ok: false, galat: 'Nama berkas tidak sah.' };
  const jalur = join(folder, nama);
  try {
    const st = lstatSync(jalur);
    if (!st.isFile() || st.isSymbolicLink()) return { ok: false, galat: 'Berkas tidak ditemukan.' };
    if (st.size === 0 || st.size > MAKS_UKURAN_PDF) return { ok: false, galat: 'Ukuran berkas tidak didukung (maksimal 50 MB).' };
    const fd = openSync(jalur, 'r');
    const kepala = Buffer.alloc(5);
    try { readSync(fd, kepala, 0, 5, 0); } finally { closeSync(fd); }
    if (kepala.toString('latin1') !== '%PDF-') return { ok: false, galat: 'Bukan berkas PDF.' };
  } catch { return { ok: false, galat: 'Berkas tidak ditemukan.' }; }
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const tugas = pdfjs.getDocument({ data: new Uint8Array(readFileSync(jalur)), disableFontFace: true, useSystemFonts: false, verbosity: 0 });
    try {
      const total = (await tugas.promise).numPages;
      if (!Number.isInteger(total) || total < 1) return { ok: false, galat: 'PDF tidak punya halaman.' };
      return { ok: true, jalur, total };
    } finally { await tugas.destroy().catch(() => {}); }
  } catch { return { ok: false, galat: 'PDF tidak bisa dibaca (rusak atau dikunci sandi).' }; }
}

/** Tombol keyboard yang boleh dikirim ke halaman web yang sedang dipresentasikan. */
export const TOMBOL_PRESENTASI = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'PageDown', 'PageUp', 'Home', 'End', 'Space'];

/** Semua alamat hasil DNS harus publik. */
export async function hostPublikDns(/** @type {string} */ host) {
  try {
    const daftar = await dns.lookup(host, { all: true, verbatim: true });
    return daftar.length > 0 && daftar.every((d) => alamatPublik(d.address));
  } catch { return false; }
}

/**
 * Asal internal yang sah (mis. Rakit di http://localhost:3200), dinormalkan menjadi origin. Yang tidak sah dibuang.
 * @param {readonly string[]} daftar @returns {string[]}
 */
export function normalkanAsal(daftar) {
  /** @type {string[]} */
  const hasil = [];
  for (const a of daftar) {
    try {
      const u = new URL(a);
      if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password) hasil.push(u.origin);
    } catch { /* abaikan */ }
  }
  return hasil;
}

/**
 * Alamat di salah satu asal internal yang diizinkan, persis (skema, host, port). Ini satu-satunya jalan bagi alamat
 * lokal: hanya asal yang dipasang pemilik lewat konfigurasi, bukan localhost atau jaringan lokal pada umumnya.
 * @param {unknown} masukan @param {readonly string[]} asalInternal @returns {URL | null}
 */
export function urlInternal(masukan, asalInternal) {
  if (typeof masukan !== 'string' || masukan.length > 2000 || /[\u0000-\u001f\s]/.test(masukan) || !asalInternal.length) return null;
  let u; try { u = new URL(masukan); } catch { return null; }
  if (u.username || u.password) return null;
  return asalInternal.includes(u.origin) ? u : null;
}

/**
 * Memeriksa alamat web untuk presentasi: https publik tanpa kredensial dan port aneh, atau alamat di asal internal yang
 * dipasang lewat konfigurasi; fragmen (#slide=...) dipertahankan.
 * @param {unknown} masukan
 * @param {(host: string) => Promise<boolean>} [hostPublik]
 * @param {readonly string[]} [asalInternal]  origin yang dinormalkan (lihat normalkanAsal)
 * @returns {Promise<{ ok: true, url: string, host: string } | { ok: false, galat: string }>}
 */
export async function periksaUrl(masukan, hostPublik = hostPublikDns, asalInternal = []) {
  const dalam = urlInternal(masukan, asalInternal);
  if (dalam) return { ok: true, url: dalam.href, host: dalam.host };
  const aman = urlAman(/** @type {any} */ (masukan));
  if (!aman) return { ok: false, galat: 'Alamat tidak diizinkan. Hanya https ke situs publik.' };
  if (!(await hostPublik(aman.hostname))) return { ok: false, galat: 'Alamat itu tidak mengarah ke situs publik.' };
  const asli = new URL(String(masukan));
  return { ok: true, url: asli.href, host: asli.hostname };
}
