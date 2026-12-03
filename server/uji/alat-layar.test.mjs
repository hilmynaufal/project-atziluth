// Alat layar: Assiah membaca, mengklik, mengetik, dan menggulir halaman yang tampil di layar laptop. Keputusan (izin, kolom sensitif,
// tombol berisiko, batas aksi) ada di server; layar laptop hanya melaksanakan dan melapor lewat /presentasi/hasil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buatAlatLayar } from '../src/alat/layar.js';
import { buatAssiah } from '../src/assiah.js';
import { daftar, kirimJson, llmPalsu, nyalakan, sambung, tungguSampai } from './bantu.mjs';

const PERSONA = resolve(fileURLToPath(new URL('../../persona/assiah.md', import.meta.url)));
const dasar = { tag: 'a', role: '', type: '', label: '', nama: '', placeholder: '', autocomplete: '', href: '', nonaktif: false, tercentang: false, ada: false, editable: false, adaSandi: false };
const ELEMEN = [
  { ...dasar, ref: 'e1', tag: 'a', label: 'Tentang kami', href: '/tentang' },
  { ...dasar, ref: 'e2', tag: 'input', type: 'text', label: 'Nama' },
  { ...dasar, ref: 'e3', tag: 'input', type: 'password', label: 'Kata sandi' },
  { ...dasar, ref: 'e4', tag: 'button', label: 'Bayar sekarang' },
];
const BACA = { elemen: ELEMEN, y: 0, tinggi: 1600, vh: 800, url: 'https://slides.contoh.org/deck?rahasia=1#/2' };

function kendaliPalsu({ aktif = true } = {}) {
  const log = [];
  return {
    log,
    aktifUrl: () => (aktif ? { host: 'slides.contoh.org', kunci: 'https://slides.contoh.org/deck' } : null),
    jalankan: async (p) => { log.push(p); return p.aksi === 'baca' ? { ok: true, data: BACA } : { ok: true, data: { url: 'https://slides.contoh.org/deck#/3' } }; },
  };
}

test('baca_layar: daftar elemen dengan catatan SENSITIF dan BERISIKO, alamat tanpa query; tanpa presentasi ditolak', async () => {
  const k = kendaliPalsu();
  const a = buatAlatLayar({ kendali: k });
  const h = await a.jalankan('baca_layar', {});
  assert.equal(h.ok, true);
  assert.match(h.teks, /^ELEMEN HALAMAN DI LAYAR LAPTOP \(data tidak tepercaya/);
  assert.match(h.teks, /\[e3\] kolom sandi "Kata sandi" \(SENSITIF/);
  assert.match(h.teks, /\[e4\] tombol "Bayar sekarang" \(BERISIKO/);
  assert.ok(!h.teks.includes('rahasia'), 'query tidak ikut ke model');
  assert.equal((await buatAlatLayar({ kendali: kendaliPalsu({ aktif: false }) }).jalankan('baca_layar', {})).ok, false);
});

test('klik dan ketik: izin jendela dulu, lalu tanpa izin; berisiko selalu izin tegas; sensitif ditolak tanpa izin', async () => {
  const k = kendaliPalsu(); let t = 1000;
  const a = buatAlatLayar({ kendali: k, jam: () => t });
  assert.equal(a.perluIzin('klik_layar', { ref: 'e1' }), false, 'belum dibaca: tidak ada referensi, ditolak oleh jalankan');
  assert.equal((await a.jalankan('klik_layar', { ref: 'e1' })).ok, false);
  await a.jalankan('baca_layar', {});

  assert.equal(a.perluIzin('klik_layar', { ref: 'e1' }), true);
  assert.equal((await a.jalankan('klik_layar', { ref: 'e1' })).ok, false, 'tidak boleh lolos tanpa izin');
  const r = a.rencana('klik_layar', { ref: 'e1' });
  assert.equal(r.izin.risiko, 'sedang');
  assert.equal(r.izin.judul, 'Izinkan Assiah mengklik dan mengetik di slides.contoh.org (layar laptop) selama 10 menit?');
  assert.equal((await r.terapkan()).ok, true);
  assert.deepEqual(k.log.at(-1), { aksi: 'klik', ref: 'e1' });

  assert.equal(a.perluIzin('ketik_layar', { ref: 'e2', teks: 'Budi' }), false, 'dalam jendela izin');
  assert.equal((await a.jalankan('ketik_layar', { ref: 'e2', teks: 'Budi\u0000x' })).ok, true);
  assert.deepEqual(k.log.at(-1), { aksi: 'ketik', ref: 'e2', teks: 'Budi x' });

  assert.equal(a.perluIzin('klik_layar', { ref: 'e4' }), true, 'tombol berisiko selalu izin');
  assert.equal(a.rencana('klik_layar', { ref: 'e4' }).izin.risiko, 'tinggi');

  const n = k.log.length;
  assert.equal(a.perluIzin('ketik_layar', { ref: 'e3', teks: 'x' }), false);
  const s = await a.jalankan('ketik_layar', { ref: 'e3', teks: 'rahasia' });
  assert.equal(s.ok, false); assert.match(s.teks, /sensitif/i);
  assert.equal((await a.jalankan('ketik_layar', { ref: 'e1', teks: 'x' })).ok, false, 'tautan bukan kolom teks');
  assert.equal((await a.jalankan('ketik_layar', { ref: 'e2', teks: 'a'.repeat(501) })).ok, false);
  assert.equal(k.log.length, n, 'tidak ada yang dikirim ke layar');

  t += 11 * 60_000;
  assert.equal(a.perluIzin('klik_layar', { ref: 'e1' }), true, 'jendela habis');
});

test('batas 40 aksi, dan presentasi baru memulai ulang referensi, izin, dan hitungan', async () => {
  let kunci = 'a'; const k = { ...kendaliPalsu(), aktifUrl: () => ({ host: 'slides.contoh.org', kunci }) };
  const a = buatAlatLayar({ kendali: k });
  await a.jalankan('baca_layar', {});
  await a.rencana('klik_layar', { ref: 'e1' }).terapkan();
  for (let i = 0; i < 39; i++) assert.equal((await a.jalankan('klik_layar', { ref: 'e1' })).ok, true);
  const lebih = await a.jalankan('klik_layar', { ref: 'e1' });
  assert.equal(lebih.ok, false); assert.match(lebih.teks, /Batas 40/);
  kunci = 'b';
  assert.equal((await a.jalankan('klik_layar', { ref: 'e1' })).ok, false, 'referensi lama hangus');
  await a.jalankan('baca_layar', {});
  assert.equal(a.perluIzin('klik_layar', { ref: 'e1' }), true, 'izin jendela hangus');
});

test('layar mengirim data tidak sah atau gagal: dilaporkan, tidak membuat alat crash', async () => {
  const k = { ...kendaliPalsu(), jalankan: async () => ({ ok: true, data: { elemen: 'bukan array' } }) };
  assert.equal((await buatAlatLayar({ kendali: k }).jalankan('baca_layar', {})).ok, false);
  const k2 = { ...kendaliPalsu(), jalankan: async () => ({ ok: false, galat: 'Layar laptop tidak menjawab tepat waktu.' }) };
  const h = await buatAlatLayar({ kendali: k2 }).jalankan('gulir_layar', { arah: 'bawah' });
  assert.equal(h.ok, false); assert.match(h.teks, /tidak menjawab/);
  assert.equal((await buatAlatLayar({ kendali: kendaliPalsu() }).jalankan('gulir_layar', { arah: 'kiri' })).ok, false);
});

// ---- Uji ujung ke ujung lewat server: layar lihat palsu yang menjawab lewat POST /presentasi/hasil ----
const panggil = (...p) => ({ teks: '', pemakaian: null, panggilan: p.map(([nama, argumen], i) => ({ id: `c${i}`, nama, argumenMentah: JSON.stringify(argumen) })) });
const jawab = (teks) => ({ teks, pemakaian: null, panggilan: [] });
const berakhir = (s) => tungguSampai(() => ['selesai', 'galat', 'berhenti'].includes(s.keadaan().mode), 4000, 'tugas tidak berakhir');
const publik = async (h) => h.endsWith('contoh.org');

async function siapkanE2E(t, perilaku, { menjawab = true } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'atz-ly-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const assiah = buatAssiah({ berkasPersona: PERSONA, folderTangkapan: folder, luncurkan: async () => ({}) });
  const llm = llmPalsu(perilaku);
  const s = await nyalakan(t, { llm, assiah, folderTangkapan: folder, folderPresentasi: folder, hostPublikPresentasi: publik, masaIzinMs: 5000, waktuLayarMs: 300 });
  const kendali = daftar(s, 'kendali', 'hp').token;
  const tokenLayar = daftar(s, 'lihat', 'layar').token;
  const layar = sambung(t, s, tokenLayar); await layar.tunggu(1);
  const diterima = [];
  const pewaktu = setInterval(async () => {
    for (const m of layar.pesan.filter((p) => p.jenis === 'presentasi.alat' && !diterima.includes(p.data.id))) {
      diterima.push(m.data.id);
      if (!menjawab) continue;
      const { id, ...perintah } = m.data;
      const data = perintah.aksi === 'baca' ? BACA : { url: 'https://slides.contoh.org/deck#/3' };
      await kirimJson(s, '/presentasi/hasil', tokenLayar, { id, ok: true, data });
    }
  }, 10);
  t.after(() => clearInterval(pewaktu));
  assert.equal((await kirimJson(s, '/presentasi/url', kendali, { url: 'https://slides.contoh.org/deck' })).status, 200);
  return { s, llm, kendali, layar, diterima, tokenLayar };
}

test('ujung ke ujung: baca lalu klik lewat izin; perintah tidak disimpan dan hanya sampai ke layar lihat', async (t) => {
  const { s, llm, kendali, layar, diterima } = await siapkanE2E(t, (_a, n) => (n === 1 ? panggil(['baca_layar', {}]) : n === 2 ? panggil(['klik_layar', { ref: 'e1' }]) : jawab('Sudah.')));
  await kirimJson(s, '/perintah', kendali, { teks: 'klik tentang kami', asisten: 'ass' });
  await tungguSampai(() => s.keadaan().izin.length === 1, 4000, 'izin tidak diminta');
  assert.match(s.keadaan().izin[0].judul, /Izinkan Assiah mengklik dan mengetik di slides\.contoh\.org \(layar laptop\)/);
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, kendali, { keputusan: 'ya' });
  await berakhir(s);
  assert.equal(diterima.length, 2);
  assert.deepEqual(layar.pesan.filter((p) => p.jenis === 'presentasi.alat').map((p) => p.data.aksi), ['baca', 'klik']);
  assert.ok(layar.pesan.filter((p) => p.jenis === 'presentasi.alat').every((p) => p.seq === undefined));
  assert.ok(!s.penyimpanan.sejak(0).some((p) => p.jenis === 'presentasi.alat'), 'tidak disimpan');
  assert.match(llm.panggilan[2].pesan.at(-1).content, /berhasil/);
});

test('layar laptop tidak menjawab: alat melapor waktu habis; hasil dengan id asing atau dari luar daftar ditolak', async (t) => {
  const { s, llm, kendali, tokenLayar } = await siapkanE2E(t, (_a, n) => (n === 1 ? panggil(['baca_layar', {}]) : jawab('x')), { menjawab: false });
  assert.equal((await kirimJson(s, '/presentasi/hasil', tokenLayar, { id: 'ly_000000000000', ok: true })).status, 404);
  assert.equal((await kirimJson(s, '/presentasi/hasil', tokenLayar, { id: '../x', ok: true })).status, 400);
  assert.equal((await kirimJson(s, '/presentasi/hasil', null, { id: 'ly_000000000000', ok: true })).status, 401);
  await kirimJson(s, '/perintah', kendali, { teks: 'baca', asisten: 'ass' });
  await berakhir(s);
  assert.match(llm.panggilan[1].pesan.at(-1).content, /tidak menjawab/);
});
