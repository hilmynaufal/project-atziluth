// Efek tepi layar dan panel kerja untuk klien Electron (lingkup lihat, hanya menampilkan).
// - Cahaya lembut di pinggir layar selama agen bekerja (tepi-logika.js menurunkan keadaannya).
// - Pil status di tepi atas (siapa dan sedang apa), dan narasi besar di mode takeover.
// - Suara halus opsional pada perpindahan penting.
// - Panel kerja: saat Yetzirah bekerja di Rakit, panggung duo Rakit (mesin.ts) digerakkan sinyal kerja.sinyal yang nyata; saat
//   Beriah atau Assiah bekerja, meja riset atau jendela browser sederhana (panel-kerja.js) digerakkan sinyal yang sama.
// Mode (maskot / efek / takeover), intensitas, pojok, dan ruang kerja datang dari cangkang lewat window.atzOverlay; di
// peramban biasa dari alamat: ?tampilan=takeover&inten=0.75&sudut=kanan-bawah, dan ?paksa=alat|berpikir|izin|selesai|galat
// &asisten=yet untuk mencoba cahaya saja.
import { buatKlien } from './klien.js';
import { buatSimpanan } from './simpanan.js';
import { keadaanTepi, isiPil, barisNarasi, nadaUntuk, jenisPanel, WARNA_IZIN, WARNA_SELESAI, WARNA_GALAT } from './tepi-logika.js';
import { buatPanelKerja } from './panel-kerja.js';
import { buatSuara } from './tepi-suara.js';
import { TOKOH, gambarMaskot, lukisKeCanvas } from '@atziluth/bersama/maskot';
import { turunkanPose } from '@atziluth/bersama/reducer';
import { buatDuo, CSS_DUO, WARNA } from './duo/mesin.ts';
import './tepi.css';

const api = /** @type {any} */ (globalThis).atzOverlay;
const q = new URLSearchParams(location.search);
const akar = /** @type {HTMLElement} */ (document.getElementById('akar'));
akar.innerHTML = `<div class="redup"></div>
<div class="tepi"><div class="dasar"></div><div class="cincin lembut"></div><div class="cincin"></div></div>
<div class="pil" id="pil" aria-hidden="true"><canvas id="pilIkon" width="32" height="32"></canvas><span class="titik"></span><b id="pilNama"></b><span id="pilTeks"></span><span class="waktu" id="pilWaktu">0:00</span></div>
<div class="narasi" id="narasi" aria-hidden="true"></div>
<div class="panel" id="panel" aria-hidden="true">
  <div class="kepala"><canvas id="kepalaYet" width="32" height="32"></canvas>
    <div class="teks"><div class="atas"><b id="atasNama">YETZIRAH</b> <span id="atasKata">MENGAWASI</span></div><div class="kata" id="kata">Menunggu agen</div><div class="sub" id="sub"></div></div></div>
  <div id="panggung"></div><div id="panggungKerja"></div>
</div>`;

// Palet panggung gelap: warna Rakit yang dinaikkan supaya terbaca di latar gelap (huruf peta tetap sama).
Object.assign(WARNA, { '2': '#46a266', d: '#3a7d2c', '#': '#5cae3c', B: '#e0793a', b: '#f08a45', l: '#5e6a96', H: '#8b93bd', k: '#c29463', K: '#8f6a45', z: '#9aa3d0', g: '#aab4cc', p: '#f4f6ff', O: '#8d93c0', o: '#20233a', s: '#8ee0b0' });
const gaya = document.createElement('style'); gaya.textContent = CSS_DUO; document.head.append(gaya);

const suara = buatSuara();

/** @param {{ tampilan?: string, intensitas?: number, sudut?: string, ruang?: Record<string, number>, suara?: boolean, jarakMaskot?: number }} o */
function opsi(o) {
  // Panel kerja diletakkan di atas jendela maskot; jendela itu lebih tinggi saat maskot gambar (percobaan) dipakai.
  const jarak = Number(o.jarakMaskot);
  if (jarak >= 120 && jarak <= 900) akar.style.setProperty('--jarak-maskot', `${jarak}px`); else akar.style.removeProperty('--jarak-maskot');
  suara.nyalakan(o.suara === true);
  akar.dataset.tampilan = o.tampilan === 'takeover' ? 'takeover' : o.tampilan === 'maskot' ? 'maskot' : 'efek';
  const n = Number(o.intensitas);
  akar.style.setProperty('--inten', String(Number.isFinite(n) ? Math.min(1, Math.max(0.2, n)) : 0.75));
  akar.dataset.sudut = ['kanan-bawah', 'kiri-bawah', 'kanan-atas', 'kiri-atas'].includes(String(o.sudut)) ? String(o.sudut) : 'kanan-bawah';
  for (const sisi of ['kiri', 'atas', 'kanan', 'bawah']) akar.style.setProperty(`--r-${sisi}`, `${Math.max(0, Math.min(400, Number(o.ruang?.[sisi]) || 0))}px`);
}
opsi({ tampilan: q.get('tampilan') ?? 'efek', intensitas: Number(q.get('inten') ?? 0.75), sudut: q.get('sudut') ?? 'kanan-bawah', suara: q.get('suara') === '1' });
api?.onOpsi?.(opsi);

/** @type {string} */ let terakhir = '';
/** @type {import('./tepi-logika.js').KeadaanTepi} */ let keadPrev = 'siaga';
/** @type {ReturnType<typeof setTimeout> | null} */ let tutup = null;
/** Cangkang menampilkan jendela hanya selama efek aktif, dan menyembunyikannya setelah pudar. */
function kabari(/** @type {boolean} */ aktif) {
  if (aktif) { if (tutup) { clearTimeout(tutup); tutup = null; } api?.tepiAktif?.(true); }
  else if (!tutup) tutup = setTimeout(() => { tutup = null; api?.tepiAktif?.(false); }, 1000);
}

/** @param {{ kead: string, warna: string, asisten: string }} t */
function tampil(t) {
  const kunci = `${t.kead}|${t.warna}`;
  if (kunci === terakhir) return;
  terakhir = kunci;
  suara.main(nadaUntuk(keadPrev, /** @type {any} */ (t.kead)));
  keadPrev = /** @type {any} */ (t.kead);
  akar.dataset.keadaan = t.kead;
  akar.style.setProperty('--warna', t.warna);
  akar.style.setProperty('--kec', t.kead === 'alat' ? '2.6s' : '3.2s');
  const aktif = t.kead !== 'siaga';
  akar.classList.toggle('bekerja', aktif);
  kabari(aktif);
}

/* ---- Panel kerja ---- */
const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const panel = /** @type {HTMLElement} */ (document.getElementById('panel'));
const kepalaYet = /** @type {HTMLCanvasElement} */ (document.getElementById('kepalaYet'));
/** @type {ReturnType<typeof buatDuo> | null} */ let duo = null;
/** Panel Beriah atau Assiah yang sedang tampil, dan jenis panel (siapa) yang sedang dipasang. */
/** @type {ReturnType<typeof buatPanelKerja> | null} */ let kecil = null;
/** @type {'ber' | 'ass' | 'yet'} */ let jenisKini = 'yet';
const NAMA_PANEL = /** @type {const} */ ({ yet: ['YETZIRAH', 'MENGAWASI'], ber: ['BERIAH', 'MENELITI'], ass: ['ASSIAH', 'MELAKUKAN'] });
/** @type {ReturnType<typeof setTimeout> | null} */ let lepasDuo = null;
let seqDiputar = 0;
/** @type {string} */ let faseDuo = '';
let tick = 0;

/** Membuang panel yang terpasang (panggung duo Yetzirah atau panel kecil Beriah/Assiah). */
function buangPanel() {
  duo?.hapus(); duo = null;
  kecil?.hapus(); kecil = null;
}

/** Memasang panel untuk satu jenis: kepala (nama, warna) dan isinya. @param {'ber' | 'ass' | 'yet'} jenis @param {import('@atziluth/bersama/reducer').Keadaan} k */
function pasangPanel(jenis, k) {
  jenisKini = jenis;
  const [nama, kata] = NAMA_PANEL[jenis];
  el('atasNama').textContent = nama; el('atasNama').style.color = TOKOH[jenis].fur;
  el('atasKata').textContent = kata;
  el('kata').textContent = 'Menunggu agen'; el('sub').textContent = '';
  if (jenis === 'yet') {
    duo = buatDuo(el('panggung'), {
      bertanya: 'pikir',
      padaStatus: ({ siapa, kata, alat }) => {
        const [, ...rinci] = alat.split(' · ');
        el('kata').textContent = kata;
        el('sub').textContent = `${siapa === 'k2' ? 'Koding' : siapa === 'k1' ? 'Panel' : 'Panel dan Koding'} · ${rinci.join(' · ') || alat.replace(/^rakit_/, '')}`;
      },
    });
    seqDiputar = (k.kerja.at(-5)?.seq ?? 0);   // bergabung di tengah pekerjaan: hanya beberapa sinyal terakhir
    faseDuo = 'membangun';
    duo.fase('membangun');
  } else {
    kecil = buatPanelKerja(el('panggungKerja'), jenis, { padaStatus: ({ kata, sub }) => { el('kata').textContent = kata; el('sub').textContent = sub; } });
    seqDiputar = 0;   // semua sinyal tugas ini (maks 20): hitungannya ikut benar bila layar menyala di tengah tugas
  }
  el('panggung').style.display = jenis === 'yet' ? '' : 'none';
  el('panggungKerja').style.display = jenis === 'yet' ? 'none' : '';
}

/** @param {import('@atziluth/bersama/reducer').Keadaan} k */
function sinkronPanel(k, /** @type {boolean} */ boleh, /** @type {number} */ sekarang) {
  if (boleh) {
    if (lepasDuo) { clearTimeout(lepasDuo); lepasDuo = null; }
    const jenis = jenisPanel(k) ?? 'yet';
    if ((duo || kecil) && jenis !== jenisKini) buangPanel();
    if (!duo && !kecil) pasangPanel(jenis, k);
    for (const s of k.kerja) {
      if (s.seq <= seqDiputar) continue;
      seqDiputar = s.seq;
      if (kecil) kecil.sinyal({ alat: s.alat, status: s.status });
      else duo?.sinyal({ alat: s.alat, sifat: s.sifat, status: s.status, ringkasan: null, langkah: null });
    }
    if (duo) {
      const f = k.izin.length ? 'bertanya' : k.mode === 'selesai' ? 'selesai' : 'membangun';
      if (f !== faseDuo) { faseDuo = f; duo.fase(/** @type {any} */ (f)); }
    } else if (k.izin.length) el('kata').textContent = 'Menunggu izin di HP';
    panel.classList.add('tampil');
    lukisKepala(k, sekarang);
  } else {
    panel.classList.remove('tampil');
    if ((duo || kecil) && !lepasDuo) lepasDuo = setTimeout(() => { lepasDuo = null; buangPanel(); }, 1000);
  }
}
/** @param {import('@atziluth/bersama/reducer').Keadaan} k */
function lukisKepala(k, /** @type {number} */ sekarang) {
  const pose = turunkanPose(k, sekarang);
  lukisKeCanvas(/** @type {CanvasRenderingContext2D} */ (kepalaYet.getContext('2d')), gambarMaskot(jenisKini, pose === 'diam' ? 'membaca' : pose, tick % 2, tick % 7 === 6));
}
setInterval(() => { tick++; if (pilPose) lukisPil(); }, 380);

/* ---- Pil status dan narasi ---- */
const pilIkon = /** @type {HTMLCanvasElement} */ (document.getElementById('pilIkon'));
/** @type {{ asisten: string, pose: string } | null} */ let pilPose = null;
let tugasPil = '', mulaiPil = 0, narasiKini = '';
function lukisPil() { if (pilPose) lukisKeCanvas(/** @type {CanvasRenderingContext2D} */ (pilIkon.getContext('2d')), gambarMaskot(/** @type {any} */ (pilPose.asisten), /** @type {any} */ (pilPose.pose), tick % 2, tick % 7 === 6)); }
const fmt = (/** @type {number} */ d) => `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`;

/** @param {import('@atziluth/bersama/reducer').Keadaan} k */
function sinkronPil(k, /** @type {boolean} */ terhubung, /** @type {number} */ sekarang) {
  const p = isiPil(k, sekarang, terhubung);
  if (p.kead !== 'siaga') {
    if ((k.tugas?.id ?? '') !== tugasPil) { tugasPil = k.tugas?.id ?? ''; mulaiPil = sekarang; }
    el('pilNama').textContent = p.nama;
    el('pilTeks').textContent = p.teks;
    if (p.kead !== 'selesai' && p.kead !== 'galat') el('pilWaktu').textContent = fmt(Math.max(0, Math.round((sekarang - mulaiPil) / 1000)));
    pilPose = { asisten: p.asisten, pose: turunkanPose(k, sekarang) === 'diam' ? 'diam' : turunkanPose(k, sekarang) };
    lukisPil();
  }
  // Narasi takeover: baris besar yang naik; baris baru masuk dari bawah. Panel kerja sudah punya teks sendiri.
  const baris = akar.dataset.tampilan === 'takeover' && p.kead !== 'siaga' && !panel.classList.contains('tampil') ? barisNarasi(k) : [];
  const kunci = baris.join('|');
  if (kunci !== narasiKini) {
    narasiKini = kunci;
    el('narasi').replaceChildren(...baris.map((teks, i) => { const d = document.createElement('p'); d.textContent = teks; d.dataset.u = String(baris.length - 1 - i); return d; }));
  }
}

const paksa = q.get('paksa');
if (paksa) {
  const as = Object.hasOwn(TOKOH, q.get('asisten') ?? '') ? /** @type {keyof typeof TOKOH} */ (q.get('asisten')) : 'yet';
  const warna = paksa === 'izin' ? WARNA_IZIN : paksa === 'selesai' ? WARNA_SELESAI : paksa === 'galat' ? WARNA_GALAT : TOKOH[as].aksen;
  tampil({ kead: paksa, warna, asisten: as });
} else {
  const klien = buatKlien({ simpan: buatSimpanan(), basis: q.get('server') ?? '' });
  klien.mulai();
  const hitung = () => {
    const s = klien.ambil(), sekarang = Date.now();
    const t = keadaanTepi(s.keadaan, sekarang, s.fase === 'terhubung');
    tampil(t);
    sinkronPanel(s.keadaan, akar.dataset.tampilan !== 'maskot' && s.fase === 'terhubung' && s.keadaan.kerja.length > 0 && t.kead !== 'siaga', sekarang);
    sinkronPil(s.keadaan, s.fase === 'terhubung', sekarang);
  };
  klien.langganan(hitung);
  setInterval(hitung, 500); // selesai dan galat berakhir oleh waktu, bukan oleh peristiwa
  hitung();
}
