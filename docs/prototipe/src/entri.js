// Prototipe layar kerja: memakai mesin panggung duo Rakit (disalin dari peminjaman-alat, digerakkan sinyal alat)
// dan maskot kucing asli dari bersama/maskot.mjs. Skenario di bawah hanya mengirim sinyal tiruan ke mesin yang sama.
import { buatDuo, CSS_DUO, WARNA } from './mesin-rakit.ts';
import { gambarMaskot, lukisKeCanvas, TOKOH } from '../../../bersama/maskot.mjs';

const $ = (s) => document.querySelector(s);
const ov = $('#overlay');
const IZIN = '#F5C542', OK = '#3FCB84', GALAT = '#F0605D';
let aktif = 'yet', kead = 'siaga', poseSinyal = null, tick = 0;

// Palet panggung: terang = asli Rakit; gelap = warna yang dinaikkan supaya terbaca di latar gelap (huruf peta tetap sama).
const TERANG = { ...WARNA };
const GELAP = { ...WARNA, '2': '#46a266', d: '#3a7d2c', '#': '#5cae3c', B: '#e0793a', b: '#f08a45', l: '#5e6a96', L: '#9cc7ff', H: '#8b93bd', e: '#14201a', k: '#c29463', K: '#8f6a45', z: '#9aa3d0', g: '#aab4cc', p: '#f4f6ff', O: '#8d93c0', o: '#20233a', s: '#8ee0b0', y: '#ffd24d' };
const pasangTema = (t) => { Object.assign(WARNA, t === 'gelap' ? GELAP : TERANG); ov.dataset.tema = t; };
pasangTema('gelap');
const st = document.createElement('style'); st.textContent = CSS_DUO; document.head.append(st);

const POSE = { siaga: 'diam', berpikir: 'berpikir', alat: 'mengetik', izin: 'menunggu', selesai: 'selesai', galat: 'galat' };
function lukis() {
  const pose = kead === 'alat' && poseSinyal ? poseSinyal : POSE[kead];
  const b = tick % 2, kedip = tick % 7 === 6;
  for (const [sel, id] of [['#maskot', aktif], ['#pilIkon', aktif], ['#kepalaYet', 'yet']]) {
    const cv = $(sel); lukisKeCanvas(cv.getContext('2d'), gambarMaskot(id, id === 'yet' && sel === '#kepalaYet' ? (kead === 'alat' ? 'membaca' : POSE[kead]) : pose, b, kedip));
  }
}
setInterval(() => { tick++; lukis(); }, 380);

const warnaDari = () => kead === 'izin' ? IZIN : kead === 'selesai' ? OK : kead === 'galat' ? GALAT : TOKOH[aktif].aksen;
let mulaiWaktu = 0, pewaktu = null;
const fmt = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
function waktu(hidup) {
  clearInterval(pewaktu);
  if (!hidup) return;
  mulaiWaktu = Date.now();
  const t = () => { $('#pilWaktu').textContent = fmt(Math.round((Date.now() - mulaiWaktu) / 1000)); };
  t(); pewaktu = setInterval(t, 500);
}

const LABEL = { berpikir: 'berpikir…', alat: 'bekerja…', izin: 'menunggu izin di HP', selesai: 'selesai', galat: 'ada kendala', siaga: '' };
function set(k, teks) {
  const mulai = !['berpikir', 'alat', 'izin'].includes(kead) && ['berpikir', 'alat', 'izin'].includes(k);
  kead = k;
  ov.dataset.keadaan = k;
  ov.classList.toggle('bekerja', k !== 'siaga');
  ov.classList.toggle('yet', aktif === 'yet');
  ov.style.setProperty('--warna', warnaDari());
  ov.style.setProperty('--kec', k === 'alat' ? '2.6s' : '3.2s');
  const t = teks ?? LABEL[k];
  $('#pilTeks').textContent = TOKOH[aktif].nama + (t ? ' · ' + t : '');
  const g = $('#gel'); g.textContent = t ? TOKOH[aktif].nama + ' ' + t : ''; g.classList.toggle('ada', !!t);
  if (mulai) waktu(true);
  if (['selesai', 'galat', 'siaga'].includes(k)) { clearInterval(pewaktu); }
  lukis();
}

// Panggung duo Rakit di dalam panel.
const duo = buatDuo($('#panggungDuo'), {
  bertanya: 'pikir',
  padaStatus: ({ siapa, kata, alat }) => {
    const [, ...rinci] = alat.split(' · ');
    $('#kataPanel').textContent = kata;
    $('#subPanel').textContent = (siapa === 'k2' ? 'Koding' : siapa === 'k1' ? 'Panel' : 'Panel dan Koding') + ' · ' + (rinci.join(' · ') || alat.replace(/^rakit_/, ''));
    if (aktif === 'yet' && ['alat', 'berpikir'].includes(kead)) $('#pilTeks').textContent = 'Yetzirah · ' + kata.toLowerCase();
  },
});

let jadwal = [];
const at = (ms, fn) => jadwal.push(setTimeout(fn, ms));
const henti = () => { jadwal.forEach(clearTimeout); jadwal = []; };
const sig = (alat, sifat, ringkasan, status = 'ok') => ({ alat, sifat, status, ringkasan, langkah: null });

function skenario() {
  henti(); aktif = 'yet'; $('#kAsisten').value = 'yet';
  duo.fase('menunggu'); poseSinyal = null;
  set('berpikir', 'membaca permintaan…');
  $('#ucapYet').textContent = 'Saya awasi, ya.';
  const urut = [
    [sig('rakit_mulai_dari_permintaan', 'baca', 'permintaan: dashboard peminjaman'), 'membaca'],
    [sig('rakit_data', 'baca', 'membaca 193 baris'), 'membaca'],
    [sig('rakit_data', 'tulis', 'memuat 193 baris ke proyek'), 'mengetik'],
    [sig('rakit_skema', 'baca', '1 tabel, 8 kolom'), 'membaca'],
    [sig('rakit_simpan_halaman', 'tulis', 'halaman Ringkasan'), 'mengetik'],
    [sig('rakit_simpan_halaman', 'tulis', 'halaman Tren bulanan'), 'mengetik'],
    [sig('rakit_simpan_gaya', 'tulis', 'gaya bawaan Rakit'), 'mengetik'],
    [sig('rakit_skema', 'baca', 'memeriksa hasil'), 'membaca'],
  ];
  at(1200, () => { duo.fase('membangun'); set('alat'); });
  urut.forEach(([s, pose], i) => at(1500 + i * 2300, () => { poseSinyal = pose; duo.sinyal(s); }));
  const akhir = 1500 + urut.length * 2300 + 3600;
  at(akhir, () => { duo.fase('selesai'); poseSinyal = null; set('selesai', 'selesai: dashboard siap'); $('#ucapYet').textContent = 'Semua beres.'; });
  at(akhir + 5500, () => { duo.fase('menunggu'); set('siaga'); });
}

$('#main').onclick = skenario;
$('#kKead').onclick = (e) => { const v = e.target.dataset?.v; if (!v) return; henti(); aktif = $('#kAsisten').value; poseSinyal = null; set(v); };
$('#kMode').onclick = (e) => { const v = e.target.dataset?.v; if (!v) return; ov.dataset.mode = v; document.querySelectorAll('#kMode button').forEach((b) => b.classList.toggle('on', b === e.target)); };
$('#kTema').onclick = (x) => { const v = x.target.dataset?.v; if (!v) return; pasangTema(v); document.querySelectorAll('#kTema button').forEach((b) => b.classList.toggle('on', b === x.target)); };
$('#kAsisten').onchange = (e) => { aktif = e.target.value; set(kead); };
$('#kInten').oninput = (e) => { ov.style.setProperty('--inten', e.target.value / 100); $('#intLabel').textContent = e.target.value; };

set('siaga');
setTimeout(skenario, 700);
