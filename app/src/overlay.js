// Overlay maskot untuk layar laptop (dipakai klien Electron). Hanya menampilkan: tanpa input, tanpa izin.
// Token perangkat `lihat` datang dari preload Electron (window.atzOverlay); di peramban biasa memakai localStorage.
import { h, render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import htm from 'htm';
import { modeTampil, turunkanPose } from '@atziluth/bersama/reducer';
import { buatKlien } from './klien.js';
import { Maskot, namaDari, useDetak } from './ui.js';
import { buatSimpanan } from './simpanan.js';
import './overlay.css';

const html = htm.bind(h);
const TEKS = { siaga: '', jalan: 'bekerja…', izin: 'menunggu izin di HP', selesai: 'selesai', galat: 'ada kendala', berhenti: '' };

const klien = buatKlien({ simpan: buatSimpanan(), basis: new URLSearchParams(location.search).get('server') ?? '' });
klien.mulai();

// Selain mode "maskot saja", pil status di tepi atas sudah menampilkan nama dan langkah, jadi gelembung teks di maskot disembunyikan.
/** @type {boolean} */ let tanpaGelembung = false;
// Gaya maskot di laptop dipilih di menu baki (bukan di HP); di peramban biasa memakai pilihan localStorage halaman ini.
/** @type {'piksel' | 'gambar' | 'chibi' | undefined} */ let gayaLaptop;
const pendengarGaya = /** @type {Set<(g: 'piksel' | 'gambar' | 'chibi') => void>} */ (new Set());
(/** @type {any} */ (globalThis).atzOverlay)?.onOpsi?.((/** @type {{ tampilan?: string, gayaMaskot?: string, tinggiMaskot?: number }} */ o) => {
  tanpaGelembung = o.tampilan === 'efek' || o.tampilan === 'takeover';
  const akar = document.getElementById('akar');
  akar?.classList.toggle('tanpa-gelembung', tanpaGelembung);
  // Tinggi maskot gambar mengikuti pilihan ukuran di menu baki (jendela overlay ikut diperbesar oleh cangkang).
  const t = Number(o.tinggiMaskot);
  if (t >= 120 && t <= 800) akar?.style.setProperty('--tinggi-maskot', `${t}px`); else akar?.style.removeProperty('--tinggi-maskot');
  const g = o.gayaMaskot === 'gambar' || o.gayaMaskot === 'chibi' ? o.gayaMaskot : 'piksel';
  gayaLaptop = g; pendengarGaya.forEach((f) => f(g));
});

// Memberi tahu cangkang Electron kapan jendela presentasi dibuka atau ditutup (hanya saat berubah).
// Untuk alamat web, tombol navigasi dari HP diteruskan ke jendela web; hanya yang lebih baru dari yang sudah ditangani
// dan masih segar (di bawah 5 detik), supaya replay setelah sambung ulang tidak menekan tombol lama.
/** @type {string | null} */ let kunciAktif = null;
/** @type {number | null} */ let nomorDitangani = null;
const UMUR_TOMBOL_MS = 5000;
klien.langganan((s) => {
  if (s.fase !== 'terhubung') return; // putus sebentar tidak menutup presentasi
  const api = /** @type {any} */ (globalThis).atzOverlay;
  const p = s.keadaan.presentasi;
  const kunci = p ? `${p.jenis}:${p.jenis === 'url' ? p.url : p.berkas}` : null;
  if (kunci !== kunciAktif) {
    kunciAktif = kunci;
    nomorDitangani = null;
    api?.presentasi?.(p ? { aktif: true, jenis: p.jenis, url: p.url ?? '', kunci } : { aktif: false });
  }
  if (p?.jenis !== 'url') return;
  if (nomorDitangani === null) { nomorDitangani = p.perintah?.n ?? 0; return; } // tombol yang sudah ada saat terhubung dianggap lama
  const c = p.perintah;
  if (c && c.n > nomorDitangani) {
    nomorDitangani = c.n;
    if (Date.now() - c.t < UMUR_TOMBOL_MS) api?.tombol?.(c.tombol);
  }
});

// Penunjuk dari HP (trackpad) diteruskan ke cangkang; cangkang yang memeriksa dan menerapkannya hanya bila presentasi alamat web tampil.
klien.sementara(async (m) => {
  const api = /** @type {any} */ (globalThis).atzOverlay;
  if (m.jenis === 'presentasi.penunjuk') { api?.penunjuk?.(m.data); return; }
  // Satu langkah alat (baca, klik, ketik, gulir) dari server: cangkang melaksanakannya di jendela presentasi dan hasilnya dilaporkan balik.
  if (m.jenis === 'presentasi.alat' && typeof m.data?.id === 'string') {
    const { id, ...perintah } = m.data;
    /** @type {{ ok: boolean, galat?: string, data?: unknown }} */
    let hasil = { ok: false, galat: 'Aplikasi layar laptop tidak mendukung alat ini.' };
    try { if (typeof perintah.aksi === 'string' && perintah.aksi.startsWith('layar_')) { if (api?.layar) hasil = await api.layar(perintah); } else if (api?.alat) hasil = await api.alat(perintah); } catch { hasil = { ok: false, galat: 'Gagal melaksanakan di layar laptop.' }; }
    await klien.laporAlat({ id, ok: hasil.ok === true, ...(hasil.galat ? { galat: String(hasil.galat).slice(0, 300) } : {}), ...(hasil.ok ? { data: hasil.data } : {}) });
  }
});

function Akar() {
  const bingkai = useDetak();
  const s = useStatus(klien);
  const [gaya, setGaya] = useState(gayaLaptop);
  useEffect(() => { pendengarGaya.add(setGaya); return () => { pendengarGaya.delete(setGaya); }; }, []);
  const { keadaan, fase } = s;
  const sekarang = Date.now();
  const mode = modeTampil(keadaan, sekarang);
  const bekerja = mode === 'jalan' || mode === 'izin';
  const id = (bekerja ? keadaan.tugas?.asisten : null) ?? 'atz';
  const pose = fase === 'terhubung' ? turunkanPose(keadaan, sekarang) : 'diam';
  const langkah = keadaan.tugas?.langkah[keadaan.tugas.idx];
  const teks = fase !== 'terhubung' ? '' : bekerja ? (mode === 'izin' ? TEKS.izin : (langkah?.judul ?? TEKS.jalan)) : TEKS[mode];
  return html`<div class="overlay" aria-hidden="true">
    ${teks ? html`<div class="gel"><b>${namaDari(id)}</b> ${teks}</div>` : null}
    <${Maskot} id=${id} pose=${pose} bingkai=${bingkai} gaya=${gaya} idleAcak=${fase === 'terhubung'} kelas=${'maskot' + (fase === 'terhubung' ? '' : ' redup')} />
  </div>`;
}

function useStatus(/** @type {ReturnType<typeof buatKlien>} */ k) {
  const [s, setS] = useState(k.ambil());
  useEffect(() => k.langganan(setS), [k]);
  return s;
}

render(h(Akar, {}), /** @type {HTMLElement} */ (document.getElementById('akar')));
