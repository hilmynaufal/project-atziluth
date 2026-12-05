// Panel kerja sederhana untuk Beriah (meja riset) dan Assiah (jendela browser) di layar laptop. Digerakkan sinyal kerja.sinyal
// yang nyata: hanya nama alat dan hasilnya, jadi tidak ada alamat, kata kunci, atau isi halaman yang digambar (semuanya kerangka).
// DOM dan CSS saja (gaya di tepi.css, awalan .kr); tanpa canvas dan tanpa pustaka.
import { aksiKerja } from './tepi-logika.js';

/** Letak blok kerangka halaman Assiah (persen dari area isi) dan sasaran kursor. */
const BLOK = [
  { x: 6, y: 8, w: 88, h: 14 },   // 0 judul
  { x: 6, y: 30, w: 40, h: 30 },  // 1 kartu kiri
  { x: 54, y: 30, w: 40, h: 30 }, // 2 kartu kanan
  { x: 6, y: 68, w: 58, h: 13 },  // 3 kolom isian
  { x: 70, y: 68, w: 24, h: 13 }, // 4 tombol
];
const TARGET_KLIK = [4, 1, 2, 4, 0];

const HTML_BER = `<div class="kr kr-ber">
  <div class="kr-cari"><span class="kr-lup"></span><span class="kr-garis"><i></i></span></div>
  <div class="kr-kartu-baris"></div>
  <div class="kr-kaki"><span class="kr-folder"></span><span class="kr-n">belum ada sumber</span></div>
</div>`;
const HTML_ASS = `<div class="kr kr-ass">
  <div class="kr-jendela">
    <div class="kr-bar"><i></i><i></i><i></i><span class="kr-alamat"></span><span class="kr-muat"></span></div>
    <div class="kr-isi"><div class="kr-dalam">${BLOK.map((b, i) => `<div class="kr-blok kr-b${i}" style="left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%"></div>`).join('')}</div>
      <div class="kr-pindai"></div><div class="kr-kursor"></div><div class="kr-kilat"></div></div>
  </div>
</div>`;

/** Menyalakan ulang animasi satu kelas pada elemen (hapus, paksa tata letak, pasang lagi). */
function picu(/** @type {Element | null} */ el, /** @type {string} */ kelas) {
  if (!el) return;
  el.classList.remove(kelas); void /** @type {HTMLElement} */ (el).offsetWidth; el.classList.add(kelas);
}

/**
 * @param {HTMLElement} wadah
 * @param {'ber' | 'ass'} jenis
 * @param {{ padaStatus?: (s: { kata: string, sub: string }) => void }} [o]
 * @returns {{ sinyal: (s: { alat: string, status: string }) => void, hapus: () => void }}
 */
export function buatPanelKerja(wadah, jenis, { padaStatus = () => {} } = {}) {
  wadah.innerHTML = jenis === 'ber' ? HTML_BER : HTML_ASS;
  const akar = /** @type {HTMLElement} */ (wadah.firstElementChild);
  const q = (/** @type {string} */ s) => /** @type {HTMLElement | null} */ (akar.querySelector(s));
  const n = { sumber: 0, langkah: 0, berkas: 0, galat: 0 };
  let klikKe = 0;

  function tulisKaki() {
    const teks = jenis === 'ber'
      ? [n.sumber ? `${n.sumber} sumber dibaca` : 'belum ada sumber', n.berkas ? `${n.berkas} berkas` : ''].filter(Boolean).join(' · ')
      : `${n.langkah} langkah${n.galat ? ` · ${n.galat} tak berhasil` : ''}`;
    const el = q('.kr-n'); if (el) el.textContent = teks;
    return teks;
  }

  /** Beriah: kartu sumber masuk dari kanan, maksimal tiga terlihat. */
  function kartuBaru() {
    const baris = q('.kr-kartu-baris'); if (!baris) return;
    const k = document.createElement('div');
    k.className = 'kr-kartu';
    k.innerHTML = '<i class="kr-j"></i><i></i><i></i><i class="kr-p"></i>';
    baris.append(k);
    while (baris.children.length > 3) baris.firstElementChild?.remove();
  }

  /** Assiah: kursor pindah ke blok sasaran lalu menandai klik. @param {number} i */
  function arahkanKursor(i) {
    const b = BLOK[i % BLOK.length], kur = q('.kr-kursor'); if (!b || !kur) return;
    kur.style.left = `${b.x + b.w * 0.55}%`; kur.style.top = `${b.y + b.h * 0.6}%`;
  }

  return {
    sinyal({ alat, status }) {
      const a = aksiKerja(alat);
      if (!a) return;
      const galat = status === 'galat';
      akar.dataset.aksi = a.aksi;
      picu(akar, galat ? 'kr-galat' : 'kr-gerak');
      n.langkah++;
      if (galat) n.galat++;
      if (jenis === 'ber') {
        if (a.aksi === 'cari') picu(q('.kr-garis i'), 'kr-isi-garis');
        if (a.aksi === 'baca' && !galat) { n.sumber++; kartuBaru(); }
        if (a.aksi === 'berkas' || a.aksi === 'tulis') { n.berkas++; picu(q('.kr-folder'), 'kr-denyut'); }
      } else {
        if (a.aksi === 'klik' || a.aksi === 'tombol') { arahkanKursor(TARGET_KLIK[klikKe++ % TARGET_KLIK.length]); picu(q('.kr-kursor'), 'kr-tekan'); }
        else if (a.aksi === 'ketik') { arahkanKursor(3); picu(q('.kr-b3'), 'kr-mengetik'); }
        else if (a.aksi === 'gulir') picu(q('.kr-dalam'), 'kr-geser');
        else if (a.aksi === 'pindai') picu(q('.kr-pindai'), 'kr-lewat');
        else if (a.aksi === 'buka') { picu(q('.kr-muat'), 'kr-memuat'); picu(q('.kr-dalam'), 'kr-segar'); }
        else if (a.aksi === 'foto') picu(q('.kr-kilat'), 'kr-jepret');
      }
      tulisKaki();
      padaStatus({ kata: galat ? `${a.kata}: tidak berhasil` : a.kata, sub: `${n.langkah} langkah${n.galat ? ` · ${n.galat} tak berhasil` : ''}` });
    },
    hapus() { wadah.innerHTML = ''; },
  };
}
