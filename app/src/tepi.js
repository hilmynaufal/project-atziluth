// Efek tepi layar untuk klien Electron: cahaya lembut di pinggir layar saat agen bekerja. Hanya menampilkan (lingkup lihat).
// Mode (maskot / efek / takeover) dan intensitas datang dari cangkang lewat window.atzOverlay; di peramban biasa dari
// parameter alamat: ?tampilan=takeover&inten=0.75, dan ?paksa=alat|berpikir|izin|selesai|galat&asisten=yet untuk mencoba.
import { buatKlien } from './klien.js';
import { buatSimpanan } from './simpanan.js';
import { keadaanTepi, WARNA_IZIN, WARNA_SELESAI, WARNA_GALAT } from './tepi-logika.js';
import { TOKOH } from '@atziluth/bersama/maskot';
import './tepi.css';

const api = /** @type {any} */ (globalThis).atzOverlay;
const q = new URLSearchParams(location.search);
const akar = /** @type {HTMLElement} */ (document.getElementById('akar'));
akar.innerHTML = '<div class="redup"></div><div class="tepi"><div class="dasar"></div><div class="cincin lembut"></div><div class="cincin"></div></div>';

/** @param {{ tampilan?: string, intensitas?: number }} o */
function opsi(o) {
  akar.dataset.tampilan = o.tampilan === 'takeover' ? 'takeover' : o.tampilan === 'maskot' ? 'maskot' : 'efek';
  const n = Number(o.intensitas);
  akar.style.setProperty('--inten', String(Number.isFinite(n) ? Math.min(1, Math.max(0.2, n)) : 0.75));
}
opsi({ tampilan: q.get('tampilan') ?? 'efek', intensitas: Number(q.get('inten') ?? 0.75) });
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

const paksa = q.get('paksa');
if (paksa) {
  const as = Object.hasOwn(TOKOH, q.get('asisten') ?? '') ? /** @type {keyof typeof TOKOH} */ (q.get('asisten')) : 'yet';
  const warna = paksa === 'izin' ? WARNA_IZIN : paksa === 'selesai' ? WARNA_SELESAI : paksa === 'galat' ? WARNA_GALAT : TOKOH[as].aksen;
  tampil({ kead: paksa, warna, asisten: as });
} else {
  const klien = buatKlien({ simpan: buatSimpanan(), basis: q.get('server') ?? '' });
  klien.mulai();
  const hitung = () => { const s = klien.ambil(); tampil(keadaanTepi(s.keadaan, Date.now(), s.fase === 'terhubung')); };
  klien.langganan(hitung);
  setInterval(hitung, 500); // selesai dan galat berakhir oleh waktu, bukan oleh peristiwa
  hitung();
}
