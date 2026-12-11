// Maskot chibi piksel (PERCOBAAN; keempat asisten memakai karakter yang sama). Tiap pose hanya satu gambar diam
// (public/maskot/chibi/<pose>.png, grid piksel asli 192x256) dan gerak dihitung kode: napas, kedip, rambut bergoyang,
// mata menyusuri halaman, getar, dan jingkat. Tidak ada bingkai buatan AI, jadi wajah tidak berubah antarbingkai.
// Prototipe dan penjelasan lapisan: docs/maskot/piksel/ (uji-animasi.html, pecah-lapisan.py, ekspor-app.py).
import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import htm from 'htm';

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
const BISA_KEDIP = new Set(['melambai', 'diam', 'berpikir', 'membaca', 'mengetik', 'menunggu', 'menyusun', 'mendengar']);

/** Pose sapaan: bukan pose tugas (tidak diturunkan dari keadaan), hanya dipicu pewaktu di MaskotChibi bila `sapaAcak` menyala. */
const SAPA = 'melambai';
/** Sudut lambaian (kelipatan sudut maksimum), satu siklus 8 ketukan; tiga siklus per sapaan. */
const LAMBAI = [0, -0.6, -1, -0.6, 0, 0.35, 0.6, 0.35];
const SUDUT_LAMBAI = 14;
const SIKLUS_SAPA = 3;
/** Poros tangan yang melambai (pergelangan). */
const PIVOT = { x: 134, y: 117 };
/** Lama satu sapaan (detik). */
export const LAMA_SAPA = (SIKLUS_SAPA * LAMBAI.length) / FPS;
/** Jeda sebelum sapaan berikutnya: 60 sampai 120 detik. @param {number} acak 0..1 */
export const jedaSapa = (acak) => 60 + Math.min(1, Math.max(0, acak)) * 60;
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

/** @type {Promise<Record<string, HTMLImageElement>> | null} */
let asetPromise = null;
function muatAset() {
  if (!asetPromise) {
    const nama = [...POSE_ASET, 'melambai', 'tangan', 'kedip', 'kedip-mengetik', 'kedip-melambai'];
    asetPromise = Promise.all(nama.map((n) => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('maskot chibi ' + n)); i.src = `/maskot/chibi/${n}.png`;
    }))).then((l) => Object.fromEntries(nama.map((n, i) => [n, /** @type {HTMLImageElement} */ (l[i])])));
    asetPromise.catch(() => { asetPromise = null; });
  }
  return asetPromise;
}

const kurangGerak = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** @param {CanvasRenderingContext2D} c @param {string[]} pola @param {number} x @param {number} y @param {string} isi @param {string} tepi */
function lukisSimbol(c, pola, x, y, isi, tepi) {
  const sel = (/** @type {(px: number, py: number) => void} */ f) => pola.forEach((b, j) => [...b].forEach((k, i) => { if (k === '#') f(x + i * 2, y + j * 2); }));
  c.fillStyle = tepi; sel((px, py) => c.fillRect(px - 1, py - 1, 4, 4));
  c.fillStyle = isi; sel((px, py) => c.fillRect(px, py, 2, 2));
}

/**
 * Melukis satu bingkai (di kanvas grid asli `buf`, lalu `hasil`, lalu diperbesar ke `layar`).
 * @param {{ aset: Record<string, HTMLImageElement>, pose: string, t: number, langkah: number, gerak: boolean, tutupMata: boolean, buf: CanvasRenderingContext2D, hasil: CanvasRenderingContext2D, layar: CanvasRenderingContext2D, lambai?: number }} p
 */
function lukis({ aset, pose, t, langkah, gerak, tutupMata, buf, hasil, layar, lambai = 0 }) {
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
    if (pose === 'mengetik' && langkah % 2) {
      const { x, y, w, h: tinggi } = KOTAK_KETIK;
      buf.drawImage(plate, x, y, w, tinggi - 1, x, y + 1, w, tinggi - 1);
    }
  }
  if (tutupMata && bisaKedip(pose)) buf.drawImage(aset['kedip-' + pose] ?? aset.kedip, 0, 0);
  if (pose === SAPA) {
    const { derajat, dy: naik } = gerak ? lambaiKe(lambai) : { derajat: 0, dy: 0 };
    buf.save();
    buf.translate(PIVOT.x, PIVOT.y); buf.rotate(derajat * Math.PI / 180); buf.translate(-PIVOT.x, -PIVOT.y);
    buf.drawImage(aset.tangan, 0, naik);
    buf.restore();
  }

  const s = gerak ? napasNaik(t) : 0;
  const { dx, dy } = gerak ? gerakBadan(pose, langkah) : { dx: 0, dy: 0 };
  hasil.clearRect(0, 0, LEBAR, TINGGI);
  hasil.save(); hasil.translate(dx, dy);
  hasil.drawImage(buf.canvas, 0, s, LEBAR, POTONG_NAPAS, 0, 0, LEBAR, POTONG_NAPAS);
  hasil.drawImage(buf.canvas, 0, POTONG_NAPAS, LEBAR, TINGGI - POTONG_NAPAS, 0, POTONG_NAPAS, LEBAR, TINGGI - POTONG_NAPAS);
  hasil.restore();

  if (pose === 'berpikir') lukisSimbol(hasil, TANYA, 146, 27 - (gerak && Math.sin(t * Math.PI * 2 / 1.6) > 0 ? 1 : 0), '#f4f8ff', '#5b7db5');
  if (pose === 'galat') lukisSimbol(hasil, TETES, 112, 83 + (gerak && langkah % 4 < 2 ? 1 : 0), '#d8ecff', '#5b7db5');

  layar.clearRect(0, 0, LEBAR * SKALA, TINGGI * SKALA);
  layar.drawImage(hasil.canvas, 0, 0, LEBAR * SKALA, TINGGI * SKALA);
}

/**
 * Maskot chibi piksel. Sebelum aset termuat, atau bila gerak dikurangi, yang tampil gambar diam tanpa gerak.
 * Berganti pose: mata menutup di pose lama, gambar ditukar, lalu mata membuka (menyamarkan beda helai rambut antar-pose).
 * @param {{ pose: string, kelas?: string, label: string, sapaAcak?: boolean }} p   sapaAcak: sesekali melambai sendiri saat diam (overlay laptop)
 */
export function MaskotChibi({ pose, kelas = '', label, sapaAcak = false }) {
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

    /** Sapaan acak: hanya saat diam; berhenti begitu ada pose lain. @type {{ mulai: number } | null} */ let sapa = null;
    let sapaBerikut = jedaSapa(Math.random()) * 0.6;   // yang pertama lebih cepat
    const sasaran = () => (sapa ? SAPA : poseKini.current);

    const gambar = (/** @type {number} */ langkah, /** @type {boolean} */ tutupPaksa) => {
      if (!aset) return;
      const t = langkah / FPS;
      const lambai = sapa ? Math.max(0, langkah - Math.floor(sapa.mulai * FPS) - Math.round(2 * L * FPS)) : 0;
      lukis({ aset, pose: tampil, t, langkah, gerak, tutupMata: tutupPaksa || (gerak && sedangKedip(t)), buf, hasil, layar, lambai });
    };
    const putar = (/** @type {number} */ ms) => {
      if (!hidup) return;
      const detik = ms / 1000, langkah = Math.floor(detik * FPS);
      if (sapaAcak && gerak) {
        if (sapa && (poseKini.current !== 'diam' || detik >= sapa.mulai + 2 * L + LAMA_SAPA)) { sapa = null; sapaBerikut = detik + jedaSapa(Math.random()); }
        else if (!sapa && poseKini.current === 'diam' && tampil === 'diam' && !tukar && detik >= sapaBerikut) sapa = { mulai: detik };
        if (!sapa && poseKini.current !== 'diam') sapaBerikut = Math.max(sapaBerikut, detik + 20);   // tugas baru saja: jangan langsung menyapa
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
  }, [gerak, sapaAcak]);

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
