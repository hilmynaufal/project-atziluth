// Maskot chibi piksel (PERCOBAAN; keempat asisten memakai karakter yang sama). Tiap pose hanya satu gambar diam
// (public/maskot/chibi/<pose>.png, grid piksel asli 192x256) dan gerak dihitung kode: napas, kedip, rambut bergoyang,
// mata menyusuri halaman, getar, dan jingkat. Tidak ada bingkai buatan AI, jadi wajah tidak berubah antarbingkai.
// Prototipe dan penjelasan lapisan: docs/maskot/piksel/ (uji-animasi.html, pecah-lapisan.py, ekspor-app.py).
import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import htm from 'htm';
import { GERAKAN, bobMusik, jedaIdle, layarHpTerang, lirikMata, mengantukKe, naikMenguap, cangkirNaik, uapTeh, pilihGerakan, posisiNota } from './idle-chibi.js';

const html = htm.bind(h);

export const LEBAR = 192;
export const TINGGI = 256;
/** Kanvas tampil dibuat 3x grid asli lalu diperkecil CSS: tajam di ukuran 130–460 px tanpa piksel yang tidak rata. */
const SKALA = 3;
/** Ketukan animasi: semua gerak berganti serempak pada langkah ini (terasa seperti animasi piksel buatan tangan). */
export const FPS = 8;
/** Baris di atas ini ikut naik 1 piksel saat menarik napas. */
const POTONG_NAPAS = 165;

// Pose aplikasi -> pose aset (sekarang satu lawan satu; yang tak dikenal jatuh ke diam).
export const POSE_ASET = ['diam', 'berpikir', 'membaca', 'mengetik', 'menunggu', 'menyusun', 'mendengar', 'galat', 'selesai'];
/** Pose yang matanya terbuka dengan tata letak yang sama, jadi boleh berkedip memakai satu lapisan bersama. */
const BISA_KEDIP = new Set(['melambai', 'hp', 'diam', 'berpikir', 'membaca', 'mengetik', 'menunggu', 'menyusun', 'mendengar']);

/** Pose idle yang bukan pose tugas (tidak diturunkan dari keadaan): hanya dipakai pengatur gerakan idle di MaskotChibi. */
const POSE_IDLE = ['melambai', 'hp', 'menguap', 'teh'];
/** Sudut lambaian (kelipatan sudut maksimum), satu siklus 8 ketukan; tiga siklus per sapaan. */
const LAMBAI = [0, -0.6, -1, -0.6, 0, 0.35, 0.6, 0.35];
const SUDUT_LAMBAI = 14;
/** Poros tangan yang melambai (pergelangan). */
const PIVOT = { x: 134, y: 117 };
/** Lama satu sapaan (detik): tiga siklus. */
export const LAMA_SAPA = (3 * LAMBAI.length) / FPS;
/** Sudut tangan (derajat) dan geseran y pada ketukan ke-`i` sejak sapaan mulai. @param {number} i */
export function lambaiKe(i) {
  const k = LAMBAI[((i % LAMBAI.length) + LAMBAI.length) % LAMBAI.length];
  return { derajat: k * SUDUT_LAMBAI, dy: k === -1 ? -1 : 0 };
}

/** @param {string} pose */
export function poseChibi(pose) {
  return POSE_ASET.includes(pose) ? pose : 'diam';
}
/** @param {string} pose pose aset */
export const bisaKedip = (pose) => BISA_KEDIP.has(pose);

/**
 * Wilayah rambut yang bergoyang: [x0, x1, dariY, sampaiY, fase]. Bobot ayunan selalu dihitung dari baris 92 sampai 160 (pangkal ke ujung),
 * walau wilayahnya dipecah. Pose dengan lengan atau benda di sisi kiri mempersempit sisi itu.
 */
const RAMBUT_Y0 = 92, RAMBUT_Y1 = 160;
const KIRI_PENUH = 59;
/** x1 sisi kiri per pose, mulai baris tertentu ke bawah: [x1, dariY]. */
const RAMBUT_KIRI = /** @type {Record<string, [number, number]>} */ ({ selesai: [49, RAMBUT_Y0], galat: [46, RAMBUT_Y0], mengetik: [36, 108] });
/** @param {string} pose @returns {[number, number, number, number, number][]} */
export function wilayahRambut(pose) {
  const [x1, dari] = RAMBUT_KIRI[pose] ?? [KIRI_PENUH, RAMBUT_Y0];
  /** @type {[number, number, number, number, number][]} */
  const kiri = dari > RAMBUT_Y0 ? [[18, KIRI_PENUH, RAMBUT_Y0, dari, 0], [18, x1, dari, RAMBUT_Y1, 0]] : [[18, x1, RAMBUT_Y0, RAMBUT_Y1, 0]];
  return [...kiri, [150, 175, RAMBUT_Y0, RAMBUT_Y1, 1.3]];
}

/**
 * Geseran (piksel bulat) satu baris rambut: makin ke ujung makin jauh.
 * @param {number} y @param {number} y0 @param {number} y1 @param {number} t detik (sudah bertahap) @param {number} amp piksel @param {number} fase
 */
export function geseranRambut(y, y0, y1, t, amp, fase) {
  const bobot = Math.pow(Math.min(1, Math.max(0, (y - y0) / (y1 - y0))), 1.2);
  const d = Math.round(bobot * amp * Math.sin(t * Math.PI * 2 / 2.6 + y * 0.07 + fase));
  return d === 0 ? 0 : d; // hindari -0
}

/** Naik 1 piksel pada separuh siklus napas (3,4 detik). @param {number} t */
export const napasNaik = (t) => (Math.sin(t * Math.PI * 2 / 3.4) > 0.1 ? 1 : 0);

/** Kedip tanpa keadaan: satu kedip acak (tetap) di tiap jendela 3,4 detik, lamanya dua ketukan. @param {number} t */
export function sedangKedip(t, fps = FPS) {
  const k = Math.floor(t / 3.4);
  const acak = (Math.sin(k * 12.9898) * 43758.5453) % 1;
  const mulai = k * 3.4 + 0.5 + Math.abs(acak) * 2.2;
  return t >= mulai && t < mulai + 1.6 / fps + 0.001;
}

/** Geseran mata (dx, dy) saat membaca: turun 1 piksel lalu menyapu kiri ke kanan seperti membaca satu baris. */
const LANGKAH_BACA = /** @type {[number, number][]} */ ([[0, 1], [-1, 1], [0, 1], [1, 1], [1, 1], [0, 1], [-1, 1], [-1, 1]]);
/** @param {number} t */
export const geseranMata = (t) => LANGKAH_BACA[Math.floor(t * 2) % LANGKAH_BACA.length];
const KOTAK_MATA = [[72, 65, 14, 16], [105, 65, 15, 16]];
/** Jari yang menggulir layar HP (pose hp): turun 1 piksel pada ketukan ganjil. */
const KOTAK_JARI = { x: 95, y: 124, w: 15, h: 12 };
/** Cangkir teh (pose teh): bagian yang terangkat 1 piksel saat menyesap; lepek dan tangan tetap. */
const KOTAK_CANGKIR = { x: 85, y: 110, w: 21, h: 18 };
/** Layar HP yang menyala: kotak tempat piksel gelap (badan HP) diwarnai biru. */
const KOTAK_LAYAR = { x: 92, y: 117, w: 12, h: 9 };
/** Tangan kanan di papan ketik (pose mengetik): turun 1 piksel pada ketukan ganjil. */
const KOTAK_KETIK = { x: 86, y: 128, w: 22, h: 13 };

/** Gerak seluruh badan per pose: galat bergetar 1 piksel kiri-kanan, selesai jingkat 1 piksel. @param {string} pose @param {number} langkah */
export function gerakBadan(pose, langkah) {
  if (pose === 'galat') return { dx: langkah % 2 ? 1 : -1, dy: 0 };
  if (pose === 'selesai') return { dx: 0, dy: langkah % 4 < 2 ? -1 : 0 };
  return { dx: 0, dy: 0 };
}

// Simbol digambar kode (tidak ada di gambar). '#' = isi; garis tepi ditambahkan saat melukis.
const TANYA = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'];
const TETES = ['..#..', '.###.', '#####', '#####', '.###.'];
const NOTA = ['...##.', '...#.#', '...#..', '...#..', '.###..', '####..', '.##...'];

/** @type {Promise<Record<string, HTMLImageElement>> | null} */
let asetPromise = null;
function muatAset() {
  if (!asetPromise) {
    const nama = [...POSE_ASET, ...POSE_IDLE, 'tangan', 'kedip', 'kedip-mengetik', 'kedip-melambai'];
    asetPromise = Promise.all(nama.map((n) => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('maskot chibi ' + n)); i.src = `/maskot/chibi/${n}.png`;
    }))).then((l) => Object.fromEntries(nama.map((n, i) => [n, /** @type {HTMLImageElement} */ (l[i])])));
    asetPromise.catch(() => { asetPromise = null; });
  }
  return asetPromise;
}

const kurangGerak = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** @type {WeakMap<HTMLImageElement, HTMLCanvasElement[]>} */
const CADANGAN_LAYAR = new WeakMap();
/**
 * Dua lapisan cahaya layar HP (terang dan redup): hanya piksel gelap di KOTAK_LAYAR (badan HP) yang diwarnai, jadi tangan dan baju tidak ikut.
 * @param {HTMLImageElement} plate
 */
function layarHp(plate) {
  let lapis = CADANGAN_LAYAR.get(plate);
  if (lapis) return lapis;
  const c = document.createElement('canvas'); c.width = LEBAR; c.height = TINGGI;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true })); x.drawImage(plate, 0, 0);
  const { x: kx, y: ky, w, h: kh } = KOTAK_LAYAR;
  const data = x.getImageData(kx, ky, w, kh).data;
  lapis = ['#8fbaf0', '#5a86c4'].map((warna) => {
    const k = document.createElement('canvas'); k.width = LEBAR; k.height = TINGGI;
    const kc = /** @type {CanvasRenderingContext2D} */ (k.getContext('2d')); kc.fillStyle = warna;
    for (let j = 0; j < kh; j++) for (let m = 0; m < w; m++) {
      const o = (j * w + m) * 4;
      if (data[o + 3] > 0 && Math.max(data[o], data[o + 1], data[o + 2]) < 70) kc.fillRect(kx + m, ky + j, 1, 1);
    }
    return k;
  });
  CADANGAN_LAYAR.set(plate, lapis);
  return lapis;
}

/** @param {CanvasRenderingContext2D} c @param {string[]} pola @param {number} x @param {number} y @param {string} isi @param {string} tepi */
function lukisSimbol(c, pola, x, y, isi, tepi) {
  const sel = (/** @type {(px: number, py: number) => void} */ f) => pola.forEach((b, j) => [...b].forEach((k, i) => { if (k === '#') f(x + i * 2, y + j * 2); }));
  c.fillStyle = tepi; sel((px, py) => c.fillRect(px - 1, py - 1, 4, 4));
  c.fillStyle = isi; sel((px, py) => c.fillRect(px, py, 2, 2));
}

/**
 * Melukis satu bingkai (di kanvas grid asli `buf`, lalu `hasil`, lalu diperbesar ke `layar`).
 * @param {{ aset: Record<string, HTMLImageElement>, pose: string, t: number, langkah: number, gerak: boolean, tutupMata: boolean, buf: CanvasRenderingContext2D, hasil: CanvasRenderingContext2D, layar: CanvasRenderingContext2D, idle?: { nama: string, i: number } | null }} p
 */
function lukis({ aset, pose, t, langkah, gerak, tutupMata, buf, hasil, layar, idle = null }) {
  const i = idle?.i ?? 0;
  const plate = aset[pose];
  buf.clearRect(0, 0, LEBAR, TINGGI);
  buf.drawImage(plate, 0, 0);
  if (gerak) {
    for (const [x0, x1, ya, yb, fase] of wilayahRambut(pose)) {
      for (let y = ya; y < yb; y++) {
        const d = geseranRambut(y, RAMBUT_Y0, RAMBUT_Y1, t, 1.6, fase);
        if (!d) continue;
        buf.clearRect(x0, y, x1 - x0, 1);
        buf.drawImage(plate, x0 - d, y, x1 - x0, 1, x0, y, x1 - x0, 1);
      }
    }
    if (pose === 'membaca') {
      const [dx, dy] = geseranMata(t);
      for (const [x, y, w, h2] of KOTAK_MATA) buf.drawImage(plate, x - dx, y - dy, w, h2, x, y, w, h2);
    }
    if (idle?.nama === 'melamun') {
      const dx = lirikMata(i);
      if (dx) for (const [x, y, w, h2] of KOTAK_MATA) buf.drawImage(plate, x - dx, y, w, h2, x, y, w, h2);
    }
    if (pose === 'hp') {
      for (const [x, y, w, h2] of KOTAK_MATA) buf.drawImage(plate, x, y - 1, w, h2, x, y, w, h2);   // menatap layar: mata turun 1 piksel
      if (i % 2) { const { x, y, w, h: tinggi } = KOTAK_JARI; buf.drawImage(plate, x, y, w, tinggi - 1, x, y + 1, w, tinggi - 1); }
      buf.drawImage(layarHp(plate)[layarHpTerang(i) ? 0 : 1], 0, 0);
    }
    if (pose === 'teh' && cangkirNaik(i)) {
      const { x, y, w, h: tinggi } = KOTAK_CANGKIR;
      buf.drawImage(plate, x, y, w, tinggi, x, y - 1, w, tinggi);
    }
    if (pose === 'mengetik' && langkah % 2) {
      const { x, y, w, h: tinggi } = KOTAK_KETIK;
      buf.drawImage(plate, x, y, w, tinggi - 1, x, y + 1, w, tinggi - 1);
    }
  }
  if (tutupMata && bisaKedip(pose)) buf.drawImage(aset['kedip-' + pose] ?? aset.kedip, 0, 0);
  if (pose === 'melambai') {
    const { derajat, dy: naik } = gerak ? lambaiKe(i) : { derajat: 0, dy: 0 };
    buf.save();
    buf.translate(PIVOT.x, PIVOT.y); buf.rotate(derajat * Math.PI / 180); buf.translate(-PIVOT.x, -PIVOT.y);
    buf.drawImage(aset.tangan, 0, naik);
    buf.restore();
  }

  const s = gerak ? napasNaik(t) : 0;
  const badan = gerak ? gerakBadan(pose, langkah) : { dx: 0, dy: 0 };
  const dx = badan.dx;
  const dy = badan.dy + (gerak && idle?.nama === 'musik' ? bobMusik(i) : 0) + (gerak && idle?.nama === 'mengantuk' ? mengantukKe(i).turun : 0) - (gerak && idle?.nama === 'menguap' ? naikMenguap(i) : 0);
  hasil.clearRect(0, 0, LEBAR, TINGGI);
  hasil.save(); hasil.translate(dx, dy);
  hasil.drawImage(buf.canvas, 0, s, LEBAR, POTONG_NAPAS, 0, 0, LEBAR, POTONG_NAPAS);
  hasil.drawImage(buf.canvas, 0, POTONG_NAPAS, LEBAR, TINGGI - POTONG_NAPAS, 0, POTONG_NAPAS, LEBAR, TINGGI - POTONG_NAPAS);
  hasil.restore();

  if (pose === 'berpikir') lukisSimbol(hasil, TANYA, 146, 27 - (gerak && Math.sin(t * Math.PI * 2 / 1.6) > 0 ? 1 : 0), '#f4f8ff', '#5b7db5');
  if (gerak && idle?.nama === 'musik') for (const urut of /** @type {const} */ ([0, 1])) {
    const n = posisiNota(i, urut);
    if (n) lukisSimbol(hasil, NOTA, n.x, n.y, '#f4f8ff', '#5b7db5');
  }
  if (gerak && idle?.nama === 'teh') {
    hasil.fillStyle = '#f4f8ff';
    for (const u of uapTeh(i)) hasil.fillRect(u.x, u.y, 1, 2);
  }
  if (pose === 'galat') lukisSimbol(hasil, TETES, 112, 83 + (gerak && langkah % 4 < 2 ? 1 : 0), '#d8ecff', '#5b7db5');

  layar.clearRect(0, 0, LEBAR * SKALA, TINGGI * SKALA);
  layar.drawImage(hasil.canvas, 0, 0, LEBAR * SKALA, TINGGI * SKALA);
}

/**
 * Maskot chibi piksel. Sebelum aset termuat, atau bila gerak dikurangi, yang tampil gambar diam tanpa gerak.
 * Berganti pose: mata menutup di pose lama, gambar ditukar, lalu mata membuka (menyamarkan beda helai rambut antar-pose).
 * @param {{ pose: string, kelas?: string, label: string, idleAcak?: boolean }} p   idleAcak: sesekali melakukan gerakan idle sendiri saat diam (overlay laptop; lihat idle-chibi.js)
 */
export function MaskotChibi({ pose, kelas = '', label, idleAcak = false }) {
  const cv = useRef(/** @type {HTMLCanvasElement | null} */ (null));
  const poseKini = useRef(poseChibi(pose));
  poseKini.current = poseChibi(pose);
  const gerak = !kurangGerak();

  useEffect(() => {
    const kanvas = cv.current; if (!kanvas) return undefined;
    const layar = /** @type {CanvasRenderingContext2D} */ (kanvas.getContext('2d'));
    layar.imageSmoothingEnabled = false;
    const mk = () => { const c = document.createElement('canvas'); c.width = LEBAR; c.height = TINGGI; const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); x.imageSmoothingEnabled = false; return x; };
    const buf = mk(), hasil = mk();
    let hidup = true, raf = 0, langkahTerakhir = -1, tampil = poseKini.current;
    /** @type {{ mulai: number, ditukar: boolean } | null} */ let tukar = null;
    /** @type {Record<string, HTMLImageElement> | null} */ let aset = null;
    const L = 2 / FPS; // lama setengah pergantian pose

    /** Gerakan idle: hanya saat diam; berhenti begitu ada pose lain. mulai/selesai dalam detik. @type {{ nama: import('./idle-chibi.js').Gerakan, mulai: number, selesai: number } | null} */ let idle = null;
    /** @type {import('./idle-chibi.js').Gerakan | null} */ let terakhir = null;
    let idleBerikut = jedaIdle(Math.random()) * 0.5;   // yang pertama lebih cepat
    const sasaran = () => (idle ? GERAKAN[idle.nama].pose : poseKini.current);

    const gambar = (/** @type {number} */ langkah, /** @type {boolean} */ tutupPaksa) => {
      if (!aset) return;
      const t = langkah / FPS;
      // ketukan sejak gerakan efektif mulai (setelah pergantian pose bila posenya beda dari diam); hanya berlaku bila pose yang tampil sudah sesuai
      const aktif = idle && tampil === GERAKAN[idle.nama].pose ? idle : null;
      const i = aktif ? Math.max(0, langkah - Math.ceil((aktif.mulai + (aktif.nama === 'melamun' || aktif.nama === 'mengantuk' ? 0 : 2 * L)) * FPS)) : 0;
      const tutupGerakan = aktif?.nama === 'mengantuk' ? mengantukKe(i).tutup : gerak && sedangKedip(t);
      lukis({ aset, pose: tampil, t, langkah, gerak, tutupMata: tutupPaksa || tutupGerakan, buf, hasil, layar, idle: aktif ? { nama: aktif.nama, i } : null });
    };
    const putar = (/** @type {number} */ ms) => {
      if (!hidup) return;
      const detik = ms / 1000, langkah = Math.floor(detik * FPS);
      if (idleAcak && gerak) {
        if (idle && (poseKini.current !== 'diam' || detik >= idle.selesai)) { idle = null; idleBerikut = detik + jedaIdle(Math.random()); }
        else if (!idle && poseKini.current === 'diam' && tampil === 'diam' && !tukar && detik >= idleBerikut) {
          const nama = pilihGerakan(Math.random(), terakhir); terakhir = nama;
          const pindah = GERAKAN[nama].pose !== 'diam';
          idle = { nama, mulai: detik, selesai: detik + (pindah ? 2 * L : 0) + GERAKAN[nama].lama };
        }
        if (!idle && poseKini.current !== 'diam') idleBerikut = Math.max(idleBerikut, detik + 20);   // tugas baru saja: jangan langsung beraksi
      }
      if (!tukar && sasaran() !== tampil) tukar = { mulai: detik, ditukar: false };
      if (tukar) {
        const dt = detik - tukar.mulai;
        if (!tukar.ditukar && dt >= L) { tampil = sasaran(); tukar.ditukar = true; langkahTerakhir = -1; }
        if (dt >= 2 * L) tukar = null;
      }
      if (langkah !== langkahTerakhir) { langkahTerakhir = langkah; gambar(langkah, tukar !== null); }
      if (gerak) raf = requestAnimationFrame(putar);
    };

    muatAset().then((a) => {
      if (!hidup) return;
      aset = a;
      if (gerak) raf = requestAnimationFrame(putar);
      else gambar(0, false);
    }).catch(() => { /* kanvas dibiarkan kosong */ });
    return () => { hidup = false; cancelAnimationFrame(raf); };
  }, [gerak, idleAcak]);

  // Tanpa gerak: gambar ulang sekali tiap pose berganti.
  useEffect(() => {
    if (gerak) return;
    muatAset().then((a) => {
      const kanvas = cv.current; if (!kanvas) return;
      const layar = /** @type {CanvasRenderingContext2D} */ (kanvas.getContext('2d')); layar.imageSmoothingEnabled = false;
      const mk = () => { const c = document.createElement('canvas'); c.width = LEBAR; c.height = TINGGI; return /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); };
      lukis({ aset: a, pose: poseChibi(pose), t: 0, langkah: 0, gerak: false, tutupMata: false, buf: mk(), hasil: mk(), layar });
    }).catch(() => {});
  }, [pose, gerak]);

  return html`<canvas ref=${cv} class=${'maskot-chibi ' + kelas} width=${LEBAR * SKALA} height=${TINGGI * SKALA} role="img" aria-label=${label}></canvas>`;
}
