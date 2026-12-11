// Repertoar gerakan idle maskot chibi di overlay laptop: sesekali maskot melakukan sesuatu sendiri saat tidak ada tugas.
// Hanya logika murni (pemilihan, waktu, dan pola gerak per ketukan) supaya mudah diuji; penggambarannya di maskot-chibi.js.
// Sengaja TIDAK memakai pose yang bermakna status kerja (mengetik, membaca, menyusun, berpikir, menunggu), supaya overlay
// tidak disangka sedang mengerjakan tugas.

/** @typedef {'melambai' | 'hp' | 'musik' | 'melamun' | 'mengantuk' | 'menguap' | 'teh'} Gerakan */

/**
 * pose: pose aset yang dipakai; lama: detik gerakan berlangsung (di luar pergantian pose); bobot: peluang relatif.
 * @type {Record<Gerakan, { pose: string, lama: number, bobot: number }>}
 */
export const GERAKAN = {
  melambai: { pose: 'melambai', lama: 3, bobot: 2 },
  hp: { pose: 'hp', lama: 6, bobot: 2 },
  musik: { pose: 'mendengar', lama: 6, bobot: 3 },
  melamun: { pose: 'diam', lama: 5, bobot: 4 },
  mengantuk: { pose: 'diam', lama: 4.5, bobot: 3 },
  menguap: { pose: 'menguap', lama: 5, bobot: 2 },
  teh: { pose: 'teh', lama: 8, bobot: 2 },
};

/** Jeda antar-gerakan idle: 45 sampai 120 detik. @param {number} acak 0..1 */
export const jedaIdle = (acak) => 45 + Math.min(1, Math.max(0, acak)) * 75;

/**
 * Memilih gerakan berikutnya secara acak menurut bobot, tidak pernah sama dengan yang terakhir.
 * @param {number} acak 0..1 @param {Gerakan | null} [terakhir]
 * @returns {Gerakan}
 */
export function pilihGerakan(acak, terakhir = null) {
  const daftar = /** @type {Gerakan[]} */ (Object.keys(GERAKAN)).filter((n) => n !== terakhir);
  const jumlah = daftar.reduce((a, n) => a + GERAKAN[n].bobot, 0);
  let sisa = Math.min(0.999999, Math.max(0, acak)) * jumlah;
  for (const n of daftar) { sisa -= GERAKAN[n].bobot; if (sisa < 0) return n; }
  return daftar[daftar.length - 1];
}

/** Berapa ketukan (pada `fps`) sampai gerakan berakhir sejak mulai efektif, di luar pergantian pose. @param {Gerakan} n */
export const ketukanGerakan = (n, fps = 8) => Math.round(GERAKAN[n].lama * fps);

/** Melamun: arah mata (dx) pada ketukan ke-i: melirik kiri, kembali, melirik kanan, kembali. @param {number} i */
export function lirikMata(i) {
  if (i >= 4 && i < 12) return -1;
  if (i >= 16 && i < 28) return 1;
  return 0;
}

/** Mengantuk: mata tertutup dan kepala turun 1 piksel pada ketukan tertentu (kedip panjang, bangun, lalu terkantuk sebentar). @param {number} i */
export function mengantukKe(i) {
  const tutup = (i >= 8 && i < 20) || (i >= 27 && i < 32);
  return { tutup, turun: tutup ? 1 : 0 };
}

/** Musik: badan turun 1 piksel tiap dua ketukan mengikuti irama. @param {number} i */
export const bobMusik = (i) => (Math.floor(i / 2) % 2 ? 1 : 0);

/**
 * Not musik yang naik dari sisi headset: dua not berselang separuh siklus (16 ketukan), menghilang di ujung atas.
 * @param {number} i @param {0 | 1} urut
 * @returns {{ x: number, y: number } | null}
 */
export function posisiNota(i, urut) {
  const k = (i + urut * 8) % 16;
  if (k >= 14) return null;
  return { x: 152 + urut * 8 + (k % 4 < 2 ? 0 : 1), y: 86 - Math.floor(k * 2.8) };
}

/** Pola kedip layar HP: terang atau redup tiap ketukan. @param {number} i */
export const layarHpTerang = (i) => [1, 1, 0, 1, 0, 0][((i % 6) + 6) % 6] === 1;

/** Menguap: badan naik 1 piksel selagi mulut terbuka (menarik napas panjang), lalu turun. @param {number} i */
export const naikMenguap = (i) => (i >= 6 && i < 22 ? 1 : 0);

/** Minum teh: cangkir terangkat 1 piksel pada separuh tengah tiap siklus 24 ketukan (menyesap). @param {number} i */
export const cangkirNaik = (i) => (i % 24 >= 8 && i % 24 < 16);

/**
 * Uap teh: tiga titik naik dari cangkir, berselang fase, sedikit goyang kiri-kanan.
 * @param {number} i @returns {{ x: number, y: number }[]}
 */
export function uapTeh(i) {
  return [0, 1, 2].map((k) => {
    const n = i + k * 3;
    return { x: 94 + (k === 1 ? 2 : k === 2 ? -2 : 0) + (Math.floor(n / 3) % 2), y: 110 - (n % 9) };
  });
}
