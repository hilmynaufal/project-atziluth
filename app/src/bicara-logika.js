// Logika Mode Bicara (tanpa tampilan, jadi bisa diuji di Node): tahap dan teks status di bawah maskot, serta
// teks balasan yang layak diucapkan (Markdown dibersihkan).
import { fasePakaiAlat, modeTampil, turunkanPose } from '@atziluth/bersama/reducer';
import { urai } from './markdown.js';

/** @typedef {'putus' | 'siap' | 'mendengar' | 'mengirim' | 'bekerja' | 'izin' | 'selesai' | 'galat'} Tahap */

/**
 * Tahap, teks status, dan pose maskot untuk Mode Bicara.
 * @param {object} o
 * @param {any} o.keadaan            keadaan dari reducer
 * @param {string} o.fase            fase sambungan klien
 * @param {boolean} o.mendengar      mikrofon sedang aktif
 * @param {boolean} o.mengirim       ucapan sedang dikirim
 * @param {string | null} o.galat    galat terakhir (suara atau kirim)
 * @param {number} o.sekarang
 * @returns {{ tahap: Tahap, teks: string, pose: string }}
 */
export function tahapBicara({ keadaan, fase, mendengar, mengirim, galat, sekarang }) {
  if (fase !== 'terhubung') return { tahap: 'putus', teks: fase === 'terputus' ? 'Laptop tidak terjangkau…' : 'Menyambung ke laptop…', pose: 'diam' };
  const mode = modeTampil(keadaan, sekarang);
  if (mode === 'izin') return { tahap: 'izin', teks: 'Menunggu persetujuanmu', pose: 'berpikir' };
  if (mode === 'jalan') {
    const langkah = keadaan.tugas?.langkah?.[keadaan.tugas.idx];
    const jejak = keadaan.jejak?.at(-1);
    const teks = jejak && fasePakaiAlat(langkah?.fase) ? `${jejak.ringkas}…` : (langkah?.judul ?? 'Bekerja…');
    return { tahap: 'bekerja', teks, pose: turunkanPose(keadaan, sekarang) };
  }
  if (mendengar) return { tahap: 'mendengar', teks: 'Mendengarkan…', pose: 'mendengar' };
  if (mengirim) return { tahap: 'mengirim', teks: 'Mengirim…', pose: 'menyusun' };
  if (galat) return { tahap: 'galat', teks: galat, pose: 'galat' };
  if (mode === 'galat') return { tahap: 'galat', teks: 'Ada kendala saat bekerja.', pose: 'galat' };
  if (mode === 'selesai') return { tahap: 'selesai', teks: 'Selesai. Ketuk untuk bicara lagi.', pose: 'selesai' };
  return { tahap: 'siap', teks: 'Ketuk maskot untuk bicara', pose: 'diam' };
}

/** @param {import('./markdown.js').Inline[]} nodes @returns {string} */
function inlineKeTeks(nodes) {
  return nodes.map((n) => (n.t === 'teks' || n.t === 'kode' ? n.v : n.t === 'br' ? ' ' : 'c' in n ? inlineKeTeks(n.c) : '')).join('');
}

/** @param {import('./markdown.js').Blok[]} blok @returns {string[]} */
function blokKeTeks(blok) {
  /** @type {string[]} */ const hasil = [];
  for (const b of blok) {
    if (b.t === 'p' || b.t === 'h') hasil.push(inlineKeTeks(b.c));
    else if (b.t === 'kode') hasil.push('(ada blok kode di layar)');
    else if (b.t === 'kutip') hasil.push(...blokKeTeks(b.c));
    else if (b.t === 'ul' || b.t === 'ol') for (const it of b.item) hasil.push(...blokKeTeks(it));
    else if (b.t === 'tabel') { hasil.push('(ada tabel di layar)'); }
  }
  return hasil;
}

/**
 * Teks balasan untuk dibacakan: Markdown dibuang, kode dan tabel diganti keterangan, dipotong di batas kalimat.
 * @param {string} md @param {number} [maks]
 */
export function teksUcapan(md, maks = 500) {
  const baris = blokKeTeks(urai(md)).map((x) => x.replace(/\s+/g, ' ').trim().replace(/[.!?:;]$/, '')).filter(Boolean);
  const penuh = baris.join('. ').trim();
  if (penuh.length <= maks) return penuh ? penuh + '.' : '';
  const potong = penuh.slice(0, maks);
  const akhir = Math.max(potong.lastIndexOf('. '), potong.lastIndexOf('! '), potong.lastIndexOf('? '));
  return (akhir > maks * 0.4 ? potong.slice(0, akhir + 1) : potong.replace(/\s+\S*$/, '') + '…') + ' Selengkapnya ada di layar.';
}
