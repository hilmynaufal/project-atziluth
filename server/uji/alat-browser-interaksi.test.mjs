// Interaksi browser Assiah: baca_elemen, gulir, klik, ketik, tekan_tombol. Izin berlaku per host selama 10 menit,
// tombol berisiko selalu minta izin tegas, kolom sensitif ditolak, dan pindah host tetap lewat penjaga.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buatAlatBrowser, nilaiElemen } from '../src/alat/browser.js';

const dasar = { tag: 'input', role: '', type: 'text', label: '', nama: '', placeholder: '', autocomplete: '', href: '', nonaktif: false, tercentang: false, ada: false, editable: false, adaSandi: false };
const el = (ref, o) => ({ ...dasar, ref, ...o });
const ELEMEN = [
  el('e1', { tag: 'a', type: '', label: 'Beranda', href: '/' }),
  el('e2', { tag: 'input', type: 'search', label: 'Cari', placeholder: 'Cari' }),
  el('e3', { tag: 'input', type: 'password', label: 'Kata sandi', nama: 'pw' }),
  el('e4', { tag: 'button', type: 'submit', label: 'Bayar sekarang' }),
  el('e5', { tag: 'button', type: '', label: 'Lihat detail' }),
  el('e6', { tag: 'a', type: '', label: 'Ke situs lain', href: 'https://lain.org/' }),
  el('e7', { tag: 'input', type: 'text', label: 'Kode OTP', nama: 'otp' }),
  el('e8', { tag: 'div', type: '', label: 'Hanya teks' }),
];

function palsu(catatan) {
  const FRAME = {};
  let handler; let url = 'about:blank';
  const peta = new Map(ELEMEN.map((e) => [e.ref, e]));
  let fokus = null;
  let hilang = new Set();
  const navigasi = async (a) => {
    let h = 'ok';
    await handler({ request: () => ({ url: () => a, isNavigationRequest: () => true, frame: () => FRAME }), abort: () => { h = 'batal'; }, continue: () => {} });
    if (h === 'batal') throw new Error('net::ERR_FAILED');
    url = a;
  };
  const halaman = {
    on() {}, isClosed: () => false, mainFrame: () => FRAME, url: () => url, title: async () => 'Judul', waitForLoadState: async () => {},
    screenshot: async () => Buffer.from('89504e47', 'hex'), close: async () => {},
    async evaluate(fn) {
      if (fn.name === 'pindaiElemen') return { elemen: ELEMEN.filter((e) => !hilang.has(e.ref)), y: 0, tinggi: 2000, vh: 800 };
      if (fn.name === 'pindaiFokus') return fokus;
      if (String(fn).includes('scrollY')) return { y: 800, tinggi: 2000, vh: 800 };
      return 'Teks halaman';
    },
    locator(sel) {
      const ref = /"(e\d+)"/.exec(sel)?.[1];
      return {
        count: async () => (peta.has(ref) && !hilang.has(ref) ? 1 : 0),
        click: async () => { catatan.push(['klik', ref]); fokus = peta.get(ref); const h = peta.get(ref).href; if (h?.startsWith('https://')) await navigasi(h); },
        fill: async (t) => { catatan.push(['isi', ref, t]); },
      };
    },
    mouse: { wheel: async (x, y) => { catatan.push(['gulir', y]); } },
    keyboard: { press: async (k) => { catatan.push(['tombol', k]); } },
    goto: navigasi,
  };
  const konteks = { route: async (_p, h) => { handler = h; }, newPage: async () => halaman, on() {} };
  return { luncurkan: async () => ({ newContext: async () => konteks, close: async () => {} }), setFokus: (e) => { fokus = e; }, hilangkan: (ref) => hilang.add(ref) };
}

function siapkan(t, opsi = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'atz-int-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const catatan = [];
  const p = palsu(catatan);
  const waktu = { sekarang: 1_000_000 };
  const alat = buatAlatBrowser({ jalurBrowser: 'palsu', folderTangkapan: folder, luncurkan: p.luncurkan, hostPublik: async () => true, jam: () => waktu.sekarang, jedaAksiMs: 0, ...opsi });
  t.after(() => alat.tutup());
  return { alat, catatan, waktu, ...p };
}
const buka = async (alat, url = 'https://contoh.org/') => alat.rencana('buka_halaman', { url }).terapkan();
const setujui = (alat, nama, arg) => { const r = alat.rencana(nama, arg); assert.equal(r.ok, true, `rencana ${nama}`); return r; };

test('nilaiElemen: sandi dan kode verifikasi sensitif; tombol bayar berisiko; formulir sandi berisiko', () => {
  assert.equal(nilaiElemen(ELEMEN[2]).sensitif, true);
  assert.equal(nilaiElemen(ELEMEN[6]).sensitif, true);
  assert.equal(nilaiElemen(ELEMEN[1]).sensitif, false);
  assert.equal(nilaiElemen(ELEMEN[3]).berisiko, true);
  assert.equal(nilaiElemen(ELEMEN[4]).berisiko, false);
  assert.equal(nilaiElemen({ ...dasar, tag: 'button', label: 'Lanjut', adaSandi: true }).berisiko, true, 'tombol di formulir sandi');
  assert.equal(nilaiElemen({ ...dasar, tag: 'input', type: 'email', label: 'Surel', autocomplete: 'cc-number' }).sensitif, true);
  assert.equal(nilaiElemen(ELEMEN[7]).bisaKetik, false);
  assert.equal(nilaiElemen(ELEMEN[0]).bisaKetik, false);
});

test('baca_elemen: butuh halaman, mendaftar elemen bertanda, dibungkus sebagai data tidak tepercaya', async (t) => {
  const { alat } = siapkan(t);
  assert.equal((await alat.jalankan('baca_elemen', {})).ringkas, 'Belum ada halaman');
  await buka(alat);
  const h = await alat.jalankan('baca_elemen', {});
  assert.equal(h.ok, true);
  assert.match(h.teks, /^ELEMEN HALAMAN \(data tidak tepercaya/);
  assert.match(h.teks, /\[e1\] tautan "Beranda" → \//);
  assert.match(h.teks, /\[e3\] kolom sandi "Kata sandi" \(SENSITIF: tidak boleh diketik\)/);
  assert.match(h.teks, /\[e4\] tombol "Bayar sekarang" \(BERISIKO: butuh izin tegas\)/);
  assert.match(h.teks, /\[e5\] tombol "Lihat detail"\n/);
  assert.equal(h.ringkas, '8 elemen');
  assert.equal(alat.perluIzin('baca_elemen', {}), false);
  assert.equal(alat.perluIzin('gulir', { arah: 'bawah' }), false);
});

test('klik pertama di satu host minta izin 10 menit; sesudahnya langsung; jalankan tanpa izin ditolak', async (t) => {
  const { alat, catatan, waktu } = siapkan(t);
  await buka(alat); await alat.jalankan('baca_elemen', {});
  const arg = { ref: 'e5' };
  assert.equal(alat.perluIzin('klik', arg), true);
  assert.equal((await alat.jalankan('klik', arg)).ringkas, 'Butuh persetujuan');
  assert.deepEqual(catatan, [], 'belum ada aksi');
  const r = setujui(alat, 'klik', arg);
  assert.equal(r.izin.risiko, 'sedang');
  assert.equal(r.izin.judul, 'Izinkan Assiah mengklik dan mengetik di contoh.org selama 10 menit?');
  assert.match(r.izin.rinci, /mengklik "Lihat detail"/);
  const h = await r.terapkan();
  assert.equal(h.ok, true);
  assert.deepEqual(catatan, [['klik', 'e5']]);
  // Jendela aktif: baca ulang lalu klik tanpa izin.
  await alat.jalankan('baca_elemen', {});
  assert.equal(alat.perluIzin('klik', arg), false);
  assert.equal((await alat.jalankan('klik', arg)).ok, true);
  // Lewat 10 menit: minta lagi.
  waktu.sekarang += 10 * 60_000 + 1;
  await alat.jalankan('baca_elemen', {});
  assert.equal(alat.perluIzin('klik', arg), true);
});

test('tombol berisiko selalu minta izin tegas, walau jendela aktif, dan tidak memperluas jendela', async (t) => {
  const { alat, catatan } = siapkan(t);
  await buka(alat); await alat.jalankan('baca_elemen', {});
  const r = setujui(alat, 'klik', { ref: 'e4' });
  assert.equal(r.izin.risiko, 'tinggi');
  assert.match(r.izin.judul, /Klik "Bayar sekarang" di contoh\.org\? \(berisiko\)/);
  await r.terapkan();
  assert.deepEqual(catatan, [['klik', 'e4']]);
  await alat.jalankan('baca_elemen', {});
  assert.equal(alat.perluIzin('klik', { ref: 'e5' }), true, 'izin berisiko tidak membuka jendela umum');
  // Buka jendela, lalu tombol berisiko tetap minta.
  await setujui(alat, 'klik', { ref: 'e5' }).terapkan();
  await alat.jalankan('baca_elemen', {});
  assert.equal(alat.perluIzin('klik', { ref: 'e4' }), true);
  assert.equal((await alat.jalankan('klik', { ref: 'e4' })).ringkas, 'Butuh persetujuan');
});

test('ketik: kolom sensitif dan bukan-kolom ditolak tanpa izin; teks biasa lewat izin dengan pratinjau', async (t) => {
  const { alat, catatan } = siapkan(t);
  await buka(alat); await alat.jalankan('baca_elemen', {});
  for (const ref of ['e3', 'e7']) {
    assert.equal(alat.perluIzin('ketik', { ref, teks: 'x' }), false, `${ref} tidak diberi jalan lewat izin`);
    assert.equal((await alat.jalankan('ketik', { ref, teks: 'rahasia' })).ringkas, 'Kolom sensitif ditolak');
  }
  assert.equal(alat.perluIzin('ketik', { ref: 'e8', teks: 'x' }), false);
  assert.equal((await alat.jalankan('ketik', { ref: 'e8', teks: 'x' })).ringkas, 'Bukan kolom teks');
  assert.deepEqual(catatan, [], 'tidak ada yang diketik');
  const arg = { ref: 'e2', teks: 'kucing lucu\nbaris dua' };
  const r = setujui(alat, 'ketik', arg);
  assert.equal(r.izin.pratinjau, 'kucing lucu baris dua');
  assert.match(r.izin.rinci, /mengetik di kolom "Cari"/);
  assert.equal((await r.terapkan()).ok, true);
  assert.deepEqual(catatan, [['isi', 'e2', 'kucing lucu baris dua']]);
  await alat.jalankan('baca_elemen', {});
  assert.equal((await alat.jalankan('ketik', { ref: 'e2', teks: 'x'.repeat(501) })).ringkas, 'Argumen tidak sah');
  assert.equal((await alat.jalankan('ketik', { ref: 'e2', teks: 5 })).ringkas, 'Argumen tidak sah');
});

test('referensi: format aneh, tidak dikenal, dan elemen yang hilang ditolak tanpa izin', async (t) => {
  const { alat, catatan, hilangkan } = siapkan(t);
  await buka(alat);
  assert.equal((await alat.jalankan('klik', { ref: 'e1' })).ringkas, 'Elemen tidak dikenal', 'belum ada pemindaian');
  await alat.jalankan('baca_elemen', {});
  for (const ref of ['e99', 'e1"] , body', 'x', '', undefined, 5]) {
    assert.equal(alat.perluIzin('klik', { ref }), false, String(ref));
    assert.equal((await alat.jalankan('klik', { ref })).ringkas, 'Elemen tidak dikenal');
  }
  await setujui(alat, 'klik', { ref: 'e5' }).terapkan();
  catatan.length = 0;
  await alat.jalankan('baca_elemen', {});
  hilangkan('e5');
  assert.equal((await alat.jalankan('klik', { ref: 'e5' })).ringkas, 'Elemen hilang');
  assert.deepEqual(catatan, []);
});

test('tekan_tombol: navigasi bebas; Enter dan Spasi ikut izin dan ditolak di tombol berisiko atau kolom sensitif', async (t) => {
  const { alat, catatan, setFokus } = siapkan(t);
  await buka(alat);
  assert.equal(alat.perluIzin('tekan_tombol', { tombol: 'PageDown' }), false);
  assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'PageDown' })).ok, true);
  assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'F12' })).ringkas, 'Tombol tidak diizinkan');
  assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'Control+w' })).ringkas, 'Tombol tidak diizinkan');
  assert.equal(alat.perluIzin('tekan_tombol', { tombol: 'Enter' }), true);
  assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'Enter' })).ringkas, 'Butuh persetujuan');
  const r = setujui(alat, 'tekan_tombol', { tombol: 'Enter' });
  assert.match(r.izin.rinci, /menekan Enter/);
  setFokus(ELEMEN[4]);
  assert.equal((await r.terapkan()).ok, true);
  assert.deepEqual(catatan, [['tombol', 'PageDown'], ['tombol', 'Enter']]);
  setFokus(ELEMEN[3]);
  assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'Enter' })).ringkas, 'Tombol berisiko ditolak');
  setFokus({ ...ELEMEN[2], adaSandi: true, tag: 'input' });
  assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'Space' })).ok, false);
  assert.equal(catatan.length, 2, 'tidak menekan lagi');
});

test('klik yang mengarah ke host belum disetujui diblokir penjaga; jendela izin per host', async (t) => {
  const { alat, catatan } = siapkan(t);
  await buka(alat); await alat.jalankan('baca_elemen', {});
  await setujui(alat, 'klik', { ref: 'e5' }).terapkan();
  await alat.jalankan('baca_elemen', {});
  const h = await alat.jalankan('klik', { ref: 'e6' });
  assert.equal(h.ok, false);
  assert.equal(h.ringkas, 'Pengalihan diblokir');
  assert.match(h.teks, /lain\.org/);
  // Setelah host lain disetujui lewat buka_halaman, jendela klik tidak ikut berlaku untuknya.
  await buka(alat, 'https://lain.org/');
  await alat.jalankan('baca_elemen', {});
  assert.equal(alat.perluIzin('klik', { ref: 'e5' }), true, 'jendela contoh.org tidak berlaku di lain.org');
  assert.deepEqual(catatan.filter((c) => c[0] === 'klik').length, 2);
});

test('gulir: tanpa izin, argumen divalidasi, jumlah dijepit', async (t) => {
  const { alat, catatan } = siapkan(t);
  assert.equal((await alat.jalankan('gulir', { arah: 'bawah' })).ringkas, 'Belum ada halaman');
  await buka(alat);
  const h = await alat.jalankan('gulir', { arah: 'bawah', jumlah: 2 });
  assert.equal(h.ok, true);
  assert.match(h.teks, /Terlihat sampai 80% halaman/);
  assert.equal((await alat.jalankan('gulir', { arah: 'kiri' })).ringkas, 'Argumen tidak sah');
  await alat.jalankan('gulir', { arah: 'atas', jumlah: 99 });
  assert.deepEqual(catatan.map((c) => c[1]), [1280, -6400]);
});

test('batas 40 aksi per sesi; tutup_browser mengosongkan izin, pemindaian, dan hitungan', async (t) => {
  const { alat, waktu } = siapkan(t);
  await buka(alat);
  // gulir tidak dihitung (tidak mengubah apa pun); batas dihitung lewat tombol navigasi
  for (let i = 0; i < 40; i++) assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'Tab' })).ok, true);
  assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'Tab' })).ringkas, 'Batas aksi tercapai');
  await alat.jalankan('tutup_browser', {});
  await buka(alat);
  assert.equal((await alat.jalankan('tekan_tombol', { tombol: 'Tab' })).ok, true, 'hitungan dimulai ulang');
  await alat.jalankan('baca_elemen', {});
  await setujui(alat, 'klik', { ref: 'e5' }).terapkan();
  await alat.jalankan('tutup_browser', {});
  await buka(alat); await alat.jalankan('baca_elemen', {});
  assert.equal(alat.perluIzin('klik', { ref: 'e5' }), true, 'jendela izin hilang setelah tutup');
  assert.ok(waktu.sekarang > 0);
});
