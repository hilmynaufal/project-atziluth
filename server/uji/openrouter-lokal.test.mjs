// Menguji klien OpenRouter yang SUNGGUHAN (fetch asli, soket asli) terhadap server HTTP lokal yang
// meniru OpenRouter, dari perintah HTTP sampai peristiwa. Tidak butuh internet atau kunci API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { buatKlienOpenRouter } from '../src/llm.js';
import { daftar, kirimJson, nyalakan, tidur, tungguSampai } from './bantu.mjs';

const KUNCI = 'sk-or-KUNCI-UJI-LOKAL';

/** Server tiruan: `tangani(req, res, badan)` menentukan balasan. Mencatat setiap permintaan. */
async function tiruan(t, tangani) {
  const diterima = [];
  const koneksi = new Set();
  const server = http.createServer((req, res) => {
    let teks = '';
    req.on('data', (c) => { teks += c; });
    req.on('end', () => {
      const rekam = { metode: req.method, url: req.url, header: req.headers, badan: teks ? JSON.parse(teks) : null, putus: false };
      res.on('close', () => { if (!res.writableEnded) rekam.putus = true; });
      diterima.push(rekam);
      tangani(req, res, rekam);
    });
  });
  server.on('connection', (k) => { koneksi.add(k); k.on('close', () => koneksi.delete(k)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { for (const k of koneksi) k.destroy(); server.close(r); }));
  return { diterima, baseUrl: `http://127.0.0.1:${server.address().port}/api/v1` };
}

const jawab = (res, badan, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(badan)); };
const selesai = (s) => tungguSampai(() => ['selesai', 'galat', 'berhenti'].includes(s.keadaan().mode), 3000, 'tugas tidak berakhir');
const terakhir = (s, jenis) => s.penyimpanan.sejak(0).filter((p) => p.jenis === jenis).at(-1);

test('end-to-end: perintah HTTP -> klien asli -> server tiruan -> balasan tercatat', async (t) => {
  const palsu = await tiruan(t, (_q, res) => jawab(res, { choices: [{ message: { role: 'assistant', content: 'Siap, saya kerjakan.' } }], usage: { prompt_tokens: 20, completion_tokens: 5 } }));
  const llm = buatKlienOpenRouter({ kunci: KUNCI, model: 'penyedia/model-uji', baseUrl: palsu.baseUrl });
  const s = await nyalakan(t, { llm, ambilPersona: () => 'PERSONA-LOKAL' });
  const { token } = daftar(s);

  assert.equal((await kirimJson(s, '/perintah', token, { teks: 'Halo dunia' })).status, 202);
  await selesai(s);

  assert.equal(s.keadaan().mode, 'selesai');
  assert.equal(terakhir(s, 'pesan.asisten').data.teks, 'Siap, saya kerjakan.');

  assert.equal(palsu.diterima.length, 1);
  const q = palsu.diterima[0];
  assert.equal(q.metode, 'POST');
  assert.equal(q.url, '/api/v1/chat/completions');
  assert.equal(q.header.authorization, `Bearer ${KUNCI}`);
  assert.equal(q.badan.model, 'penyedia/model-uji');
  assert.deepEqual(q.badan.messages, [{ role: 'system', content: 'PERSONA-LOKAL' }, { role: 'user', content: 'Halo dunia' }]);
  assert.ok(!JSON.stringify(s.penyimpanan.sejak(0)).includes(KUNCI), 'kunci tidak boleh masuk ke peristiwa');
});

test('end-to-end: penyedia menolak kunci (401) menjadi tugas.gagal yang aman', async (t) => {
  const palsu = await tiruan(t, (_q, res) => jawab(res, { error: { message: `kunci ${KUNCI} salah, isi percakapan: Halo` } }, 401));
  const llm = buatKlienOpenRouter({ kunci: KUNCI, model: 'a/b', baseUrl: palsu.baseUrl });
  const s = await nyalakan(t, { llm });
  const { token } = daftar(s);
  await kirimJson(s, '/perintah', token, { teks: 'Halo' });
  await selesai(s);

  assert.equal(s.keadaan().mode, 'galat');
  assert.deepEqual(terakhir(s, 'tugas.gagal').data, { kode: 'tak_terduga', pesan: 'Kunci OpenRouter ditolak.' });
  assert.ok(!JSON.stringify(s.penyimpanan.sejak(0)).includes(KUNCI));
});

test('end-to-end: server tidak terjangkau menjadi tugas.gagal koneksi', async (t) => {
  const palsu = await tiruan(t, () => {});
  const baseUrl = palsu.baseUrl.replace(/:\d+\//, ':1/'); // port 1: tidak ada yang mendengarkan
  const llm = buatKlienOpenRouter({ kunci: KUNCI, model: 'a/b', baseUrl, timeoutMs: 3000 });
  const s = await nyalakan(t, { llm });
  const { token } = daftar(s);
  await kirimJson(s, '/perintah', token, { teks: 'Halo' });
  await selesai(s);
  assert.equal(terakhir(s, 'tugas.gagal').data.kode, 'koneksi');
  assert.ok(!terakhir(s, 'tugas.gagal').data.pesan.includes(KUNCI));
});

test('end-to-end: penyedia terlalu lambat menjadi koneksi (waktu habis), dan permintaan diputus', async (t) => {
  const palsu = await tiruan(t, () => {}); // tidak pernah menjawab
  const llm = buatKlienOpenRouter({ kunci: KUNCI, model: 'a/b', baseUrl: palsu.baseUrl, timeoutMs: 150 });
  const s = await nyalakan(t, { llm });
  const { token } = daftar(s);
  await kirimJson(s, '/perintah', token, { teks: 'Halo' });
  await selesai(s);
  assert.deepEqual(terakhir(s, 'tugas.gagal').data, { kode: 'koneksi', pesan: 'Penyedia tidak menjawab tepat waktu.' });
  await tungguSampai(() => palsu.diterima[0]?.putus, 1000, 'koneksi ke penyedia harus diputus saat waktu habis');
});

test('end-to-end: menghentikan tugas benar-benar memutus permintaan ke penyedia', async (t) => {
  const palsu = await tiruan(t, () => {}); // tidak pernah menjawab
  const llm = buatKlienOpenRouter({ kunci: KUNCI, model: 'a/b', baseUrl: palsu.baseUrl });
  const s = await nyalakan(t, { llm });
  const { token } = daftar(s);
  const { tugas } = await (await kirimJson(s, '/perintah', token, { teks: 'Halo' })).json();
  await tungguSampai(() => palsu.diterima.length === 1, 2000, 'permintaan tidak sampai ke penyedia');
  assert.equal(palsu.diterima[0].putus, false);

  assert.equal((await kirimJson(s, `/tugas/${tugas}/hentikan`, token)).status, 200);
  await tungguSampai(() => palsu.diterima[0].putus, 1000, 'koneksi ke penyedia tidak diputus setelah dihentikan');
  await tidur(50);
  assert.equal(s.keadaan().mode, 'berhenti');
  assert.equal(s.penyimpanan.sejak(0).at(-1).jenis, 'tugas.dihentikan', 'tidak boleh ada peristiwa lain setelah dihentikan');
});

test('end-to-end: server dimatikan saat menunggu penyedia memutus permintaan tanpa galat tak tertangani', async (t) => {
  const palsu = await tiruan(t, () => {});
  const llm = buatKlienOpenRouter({ kunci: KUNCI, model: 'a/b', baseUrl: palsu.baseUrl });
  const s = await nyalakan(t, { llm });
  const { token } = daftar(s);
  await kirimJson(s, '/perintah', token, { teks: 'Halo' });
  await tungguSampai(() => palsu.diterima.length === 1);
  await s.tutup();
  await tungguSampai(() => palsu.diterima[0].putus, 1000, 'koneksi ke penyedia tidak diputus saat server dimatikan');
});
