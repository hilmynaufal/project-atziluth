// Efek tepi layar dan panel kerja untuk klien Electron (lingkup lihat, hanya menampilkan).
// - Cahaya lembut di pinggir layar selama agen bekerja (tepi-logika.js menurunkan keadaannya).
// - Panel kerja: saat Yetzirah bekerja di Rakit, panggung duo Rakit (mesin.ts) digerakkan sinyal kerja.sinyal yang nyata.
// Mode (maskot / efek / takeover), intensitas, pojok, dan ruang kerja datang dari cangkang lewat window.atzOverlay; di
// peramban biasa dari alamat: ?tampilan=takeover&inten=0.75&sudut=kanan-bawah, dan ?paksa=alat|berpikir|izin|selesai|galat
// &asisten=yet untuk mencoba cahaya saja.
import { buatKlien } from './klien.js';
import { buatSimpanan } from './simpanan.js';
import { keadaanTepi, WARNA_IZIN, WARNA_SELESAI, WARNA_GALAT } from './tepi-logika.js';
import { TOKOH, gambarMaskot, lukisKeCanvas } from '@atziluth/bersama/maskot';
import { turunkanPose } from '@atziluth/bersama/reducer';
import { buatDuo, CSS_DUO, WARNA } from './duo/mesin.ts';
import './tepi.css';

const api = /** @type {any} */ (globalThis).atzOverlay;
const q = new URLSearchParams(location.search);
const akar = /** @type {HTMLElement} */ (document.getElementById('akar'));
akar.innerHTML = `<div class="redup"></div>
<div class="tepi"><div class="dasar"></div><div class="cincin lembut"></div><div class="cincin"></div></div>
<div class="panel" id="panel" aria-hidden="true">
  <div class="kepala"><canvas id="kepalaYet" width="32" height="32"></canvas>
    <div class="teks"><div class="atas"><b>YETZIRAH</b> MENGAWASI</div><div class="kata" id="kata">Menunggu agen</div><div class="sub" id="sub"></div></div></div>
  <div id="panggung"></div>
</div>`;

// Palet panggung gelap: warna Rakit yang dinaikkan supaya terbaca di latar gelap (huruf peta tetap sama).
Object.assign(WARNA, { '2': '#46a266', d: '#3a7d2c', '#': '#5cae3c', B: '#e0793a', b: '#f08a45', l: '#5e6a96', H: '#8b93bd', k: '#c29463', K: '#8f6a45', z: '#9aa3d0', g: '#aab4cc', p: '#f4f6ff', O: '#8d93c0', o: '#20233a', s: '#8ee0b0' });
const gaya = document.createElement('style'); gaya.textContent = CSS_DUO; document.head.append(gaya);

/** @param {{ tampilan?: string, intensitas?: number, sudut?: string, ruang?: Record<string, number> }} o */
function opsi(o) {
  akar.dataset.tampilan = o.tampilan === 'takeover' ? 'takeover' : o.tampilan === 'maskot' ? 'maskot' : 'efek';
  const n = Number(o.intensitas);
  akar.style.setProperty('--inten', String(Number.isFinite(n) ? Math.min(1, Math.max(0.2, n)) : 0.75));
  akar.dataset.sudut = ['kanan-bawah', 'kiri-bawah', 'kanan-atas', 'kiri-atas'].includes(String(o.sudut)) ? String(o.sudut) : 'kanan-bawah';
  for (const sisi of ['kiri', 'atas', 'kanan', 'bawah']) akar.style.setProperty(`--r-${sisi}`, `${Math.max(0, Math.min(400, Number(o.ruang?.[sisi]) || 0))}px`);
}
opsi({ tampilan: q.get('tampilan') ?? 'efek', intensitas: Number(q.get('inten') ?? 0.75), sudut: q.get('sudut') ?? 'kanan-bawah' });
api?.onOpsi?.(opsi);

/** @type {string} */ let terakhir = '';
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
  akar.dataset.keadaan = t.kead;
  akar.style.setProperty('--warna', t.warna);
  akar.style.setProperty('--kec', t.kead === 'alat' ? '2.6s' : '3.2s');
  const aktif = t.kead !== 'siaga';
  akar.classList.toggle('bekerja', aktif);
  kabari(aktif);
}

/* ---- Panel kerja ---- */
const panel = /** @type {HTMLElement} */ (document.getElementById('panel'));
const kepalaYet = /** @type {HTMLCanvasElement} */ (document.getElementById('kepalaYet'));
/** @type {ReturnType<typeof buatDuo> | null} */ let duo = null;
/** @type {ReturnType<typeof setTimeout> | null} */ let lepasDuo = null;
let seqDiputar = 0;
/** @type {string} */ let faseDuo = '';
let tick = 0;

/** @param {import('@atziluth/bersama/reducer').Keadaan} k */
function sinkronPanel(k, /** @type {boolean} */ boleh, /** @type {number} */ sekarang) {
  if (boleh) {
    if (lepasDuo) { clearTimeout(lepasDuo); lepasDuo = null; }
    if (!duo) {
      duo = buatDuo(/** @type {HTMLElement} */ (document.getElementById('panggung')), {
        bertanya: 'pikir',
        padaStatus: ({ siapa, kata, alat }) => {
          const [, ...rinci] = alat.split(' · ');
          /** @type {HTMLElement} */ (document.getElementById('kata')).textContent = kata;
          /** @type {HTMLElement} */ (document.getElementById('sub')).textContent = `${siapa === 'k2' ? 'Koding' : siapa === 'k1' ? 'Panel' : 'Panel dan Koding'} · ${rinci.join(' · ') || alat.replace(/^rakit_/, '')}`;
        },
      });
      seqDiputar = (k.kerja.at(-5)?.seq ?? 0);   // bergabung di tengah pekerjaan: hanya beberapa sinyal terakhir
      faseDuo = 'membangun';
      duo.fase('membangun');
    }
    for (const s of k.kerja) {
      if (s.seq <= seqDiputar) continue;
      seqDiputar = s.seq;
      duo.sinyal({ alat: s.alat, sifat: s.sifat, status: s.status, ringkasan: null, langkah: null });
    }
    const f = k.izin.length ? 'bertanya' : k.mode === 'selesai' ? 'selesai' : 'membangun';
    if (f !== faseDuo) { faseDuo = f; duo.fase(/** @type {any} */ (f)); }
    panel.classList.add('tampil');
    lukisKepala(k, sekarang);
  } else {
    panel.classList.remove('tampil');
    if (duo && !lepasDuo) lepasDuo = setTimeout(() => { lepasDuo = null; duo?.hapus(); duo = null; }, 1000);
  }
}
/** @param {import('@atziluth/bersama/reducer').Keadaan} k */
function lukisKepala(k, /** @type {number} */ sekarang) {
  const pose = turunkanPose(k, sekarang);
  lukisKeCanvas(/** @type {CanvasRenderingContext2D} */ (kepalaYet.getContext('2d')), gambarMaskot('yet', pose === 'diam' ? 'membaca' : pose, tick % 2, tick % 7 === 6));
}
setInterval(() => { tick++; }, 380);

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
  };
  klien.langganan(hitung);
  setInterval(hitung, 500); // selesai dan galat berakhir oleh waktu, bukan oleh peristiwa
  hitung();
}
