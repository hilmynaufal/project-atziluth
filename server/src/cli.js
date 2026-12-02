// CLI pengelolaan perangkat. Bekerja langsung pada DB, jadi bisa dipakai saat server menyala
// (perangkat yang dicabut diputus server paling lambat satu detak, 15 detik).
//
//   npm run perangkat -w server -- baru [kendali|lihat]   buat kode pairing
//   npm run perangkat -w server -- daftar                 tampilkan perangkat
//   npm run perangkat -w server -- cabut <id>             cabut perangkat
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Penyimpanan } from './penyimpanan.js';
import { Autentikasi, LINGKUP } from './autentikasi.js';
import { BERKAS_DB } from './konfigurasi.js';

const [perintah, argumen] = process.argv.slice(2);
mkdirSync(dirname(BERKAS_DB), { recursive: true });
const penyimpanan = new Penyimpanan(BERKAS_DB);
const autentikasi = new Autentikasi(penyimpanan.db);
let kode = 0;

if (perintah === 'baru') {
  const lingkup = /** @type {any} */ (argumen ?? 'kendali');
  if (!LINGKUP.includes(lingkup)) { console.error(`Lingkup harus salah satu dari: ${LINGKUP.join(', ')}`); kode = 1; }
  else {
    const k = autentikasi.buatKode(lingkup);
    console.log(`Kode pairing (${k.lingkup}, sekali pakai, berlaku 5 menit): ${k.kode}`);
  }
} else if (perintah === 'daftar') {
  const semua = autentikasi.daftar();
  if (!semua.length) console.log('Belum ada perangkat.');
  for (const p of /** @type {any[]} */ (semua)) {
    console.log(`${p.id}  ${p.lingkup.padEnd(7)}  ${p.nama}  dibuat ${p.dibuat}  terakhir ${p.terakhir ?? '-'}${p.dicabut ? `  DICABUT ${p.dicabut}` : ''}`);
  }
} else if (perintah === 'cabut') {
  if (!argumen) { console.error('Sebutkan ID perangkat. Lihat: npm run perangkat -w server -- daftar'); kode = 1; }
  else if (autentikasi.cabut(argumen)) console.log(`Perangkat ${argumen} dicabut.`);
  else { console.error('Perangkat tidak ditemukan atau sudah dicabut.'); kode = 1; }
} else {
  console.error('Perintah: baru [kendali|lihat] | daftar | cabut <id>');
  kode = 1;
}

penyimpanan.tutup();
process.exit(kode);
