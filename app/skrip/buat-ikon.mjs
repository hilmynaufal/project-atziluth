// Membuat ikon PWA (PNG) dari sprite maskot Atziluth. Dijalankan otomatis oleh `npm run build -w app`.
// Tanpa dependensi: PNG ditulis langsung dengan zlib bawaan Node.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gambarMaskot, N } from '@atziluth/bersama/maskot';

const LATAR = [255, 227, 209]; // oranye muda, selaras dengan aksen Atziluth
const keluar = fileURLToPath(new URL('../public/', import.meta.url));

const hexKeRgb = (/** @type {string} */ h) => {
  const s = h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h;
  return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
};

function potong(/** @type {string} */ tipe, /** @type {Buffer} */ isi) {
  const t = Buffer.from(tipe, 'ascii');
  const panjang = Buffer.alloc(4); panjang.writeUInt32BE(isi.length);
  const sandi = Buffer.alloc(4); sandi.writeUInt32BE(crc32(Buffer.concat([t, isi])) >>> 0);
  return Buffer.concat([panjang, t, isi, sandi]);
}

/** @param {number} ukuran sisi ikon (px) @param {number} isi bagian sisi yang dipakai sprite (0..1) */
function buatPng(ukuran, isi) {
  const g = gambarMaskot('atz', 'diam', 0, false);
  const skala = Math.max(1, Math.floor((ukuran * isi) / N));
  const sisi = skala * N, mulai = Math.floor((ukuran - sisi) / 2);
  const baris = Buffer.alloc(ukuran * (ukuran * 4 + 1));
  for (let y = 0; y < ukuran; y++) {
    const o = y * (ukuran * 4 + 1);
    baris[o] = 0; // filter: tanpa
    for (let x = 0; x < ukuran; x++) {
      const sx = Math.floor((x - mulai) / skala), sy = Math.floor((y - mulai) / skala);
      const w = sx >= 0 && sx < N && sy >= 0 && sy < N ? g[sy][sx] : null;
      const [r, gr, b] = w ? hexKeRgb(w) : LATAR;
      baris.set([r, gr, b, 255], o + 1 + x * 4);
    }
  }
  const kepala = Buffer.alloc(13);
  kepala.writeUInt32BE(ukuran, 0); kepala.writeUInt32BE(ukuran, 4); kepala[8] = 8; kepala[9] = 6; // 8 bit, RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), potong('IHDR', kepala), potong('IDAT', deflateSync(baris, { level: 9 })), potong('IEND', Buffer.alloc(0))]);
}

mkdirSync(keluar, { recursive: true });
const daftar = [['ikon-180.png', 180, 0.84], ['ikon-192.png', 192, 0.84], ['ikon-512.png', 512, 0.84], ['ikon-maskable-512.png', 512, 0.62]];
for (const [nama, ukuran, isi] of daftar) writeFileSync(keluar + nama, buatPng(/** @type {number} */ (ukuran), /** @type {number} */ (isi)));
console.log('Ikon dibuat:', daftar.map((d) => d[0]).join(', '));
