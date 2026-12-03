// Layar presentasi (klien Electron, lingkup lihat): menampilkan PDF yang dibuka dari HP, satu halaman layar penuh.
// Halaman dan berkas dikendalikan server lewat peristiwa presentasi.*; layar ini tidak punya kontrol sendiri.
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import pekerja from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { buatKlien } from './klien.js';
import { buatSimpanan } from './simpanan.js';
import './presentasi.css';

pdfjs.GlobalWorkerOptions.workerSrc = pekerja;

const klien = buatKlien({ simpan: buatSimpanan() });
klien.mulai();

const akar = /** @type {HTMLElement} */ (document.getElementById('akar'));
const kanvas = document.createElement('canvas');
const nomor = document.createElement('div'); nomor.className = 'nomor';
const pesan = document.createElement('div'); pesan.className = 'pesan';
akar.append(pesan, kanvas, nomor);
kanvas.hidden = true;

/** @type {any} */ let dokumen = null;
/** @type {string | null} */ let berkasDimuat = null;
let halamanTampil = 0;
let sedangMemuat = false;
let menggambar = false;
let gambarUlang = false;
/** @type {ReturnType<typeof setTimeout> | null} */ let pewaktuNomor = null;

function tampilkanNomor(/** @type {number} */ h, /** @type {number} */ total) {
  nomor.textContent = `${h} / ${total}`;
  nomor.classList.add('tampak');
  if (pewaktuNomor) clearTimeout(pewaktuNomor);
  pewaktuNomor = setTimeout(() => nomor.classList.remove('tampak'), 2500);
}

async function lepas() {
  const d = dokumen; dokumen = null; berkasDimuat = null; halamanTampil = 0;
  kanvas.hidden = true; pesan.textContent = ''; pesan.hidden = false;
  try { await d?.destroy(); } catch { /* sudah dilepas */ }
}

async function gambar(/** @type {number} */ h) {
  if (!dokumen) return;
  if (menggambar) { gambarUlang = true; return; }
  menggambar = true;
  try {
    do {
      gambarUlang = false;
      const target = Math.min(Math.max(1, klien.ambil().keadaan.presentasi?.halaman ?? h), dokumen.numPages);
      const hal = await dokumen.getPage(target);
      const dasar = hal.getViewport({ scale: 1 });
      const dpr = globalThis.devicePixelRatio || 1;
      const skala = Math.min(innerWidth / dasar.width, innerHeight / dasar.height);
      const v = hal.getViewport({ scale: skala * dpr });
      kanvas.width = Math.floor(v.width); kanvas.height = Math.floor(v.height);
      kanvas.style.width = `${Math.floor(v.width / dpr)}px`; kanvas.style.height = `${Math.floor(v.height / dpr)}px`;
      await hal.render({ canvasContext: /** @type {CanvasRenderingContext2D} */ (kanvas.getContext('2d')), viewport: v, canvas: kanvas }).promise;
      pesan.hidden = true; kanvas.hidden = false;
      if (target !== halamanTampil) tampilkanNomor(target, dokumen.numPages);
      halamanTampil = target;
    } while (gambarUlang);
  } catch { pesan.hidden = false; pesan.textContent = 'Halaman tidak bisa ditampilkan.'; } finally { menggambar = false; }
}

async function muat(/** @type {string} */ berkas) {
  if (sedangMemuat) return;
  sedangMemuat = true;
  try {
    await lepas();
    pesan.textContent = 'Memuat presentasi…';
    const r = await klien.ambilBerkasPresentasi();
    if (!r.ok || !r.data) throw new Error('gagal');
    const data = r.data;
    const tugas = pdfjs.getDocument({ data, enableScripting: false });
    dokumen = await tugas.promise;
    berkasDimuat = berkas;
    await gambar(1);
  } catch { await lepas(); pesan.textContent = 'Presentasi tidak bisa dimuat.'; } finally { sedangMemuat = false; }
}

/** Mengikuti keadaan server: buka, ganti halaman, atau tutup. */
function sinkron() {
  const p = klien.ambil().keadaan.presentasi;
  if (!p) { if (dokumen || berkasDimuat) void lepas(); return; }
  if (berkasDimuat !== p.berkas && !sedangMemuat) { void muat(p.berkas); return; }
  if (dokumen && p.halaman !== halamanTampil) void gambar(p.halaman);
}
klien.langganan(sinkron);
sinkron();
addEventListener('resize', () => { if (dokumen) void gambar(halamanTampil || 1); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') /** @type {any} */ (globalThis).atzOverlay?.tutupPresentasi?.(); });
