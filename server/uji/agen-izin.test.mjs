// Menulis berkas dengan izin: agen berhenti di izin.minta, baru menulis setelah HP menyetujui.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { buatAlatBerkas } from '../src/alat/berkas.js';
import { daftar, jenisPeristiwa, kirimJson, llmPalsu, nyalakan, tungguSampai } from './bantu.mjs';

const ISI = 'ISI-TULISAN-RAHASIA';
function ruang(t) {
  const dasar = mkdtempSync(join(tmpdir(), 'atz-izin-'));
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const akar = join(dasar, 'ruang');
  mkdirSync(akar, { recursive: true });
  writeFileSync(join(akar, 'lama.txt'), 'isi lama');
  return { akar, alat: buatAlatBerkas({ akar }) };
}
const minta = (...p) => ({ teks: '', pemakaian: null, panggilan: p.map(([nama, argumen, id], i) => ({ id: id ?? `c${i}`, nama, argumenMentah: JSON.stringify(argumen) })) });
const jawab = (teks) => ({ teks, pemakaian: null, panggilan: [] });
const tulis = (jalur = 'catatan/baru.md') => minta(['tulis_berkas', { jalur, isi: ISI }, 'w1']);
const berakhir = (s) => tungguSampai(() => ['selesai', 'galat', 'berhenti'].includes(s.keadaan().mode), 3000, 'tugas tidak berakhir');
const menungguIzin = (s) => tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin tidak diminta');
const mulai = async (s, token) => (await (await kirimJson(s, '/perintah', token, { teks: 'tulis catatan' })).json()).tugas;
const putus = (s, token, id, keputusan) => kirimJson(s, `/izin/${id}`, token, { keputusan });

test('disetujui: berkas baru tertulis hanya setelah izin, urutan peristiwa sesuai kontrak', async (t) => {
  const { akar, alat } = ruang(t);
  const llm = llmPalsu((_a, n) => (n === 1 ? tulis() : jawab('Sudah kutulis.')));
  const s = await nyalakan(t, { llm, alat });
  const { token } = daftar(s);
  const tugas = await mulai(s, token);
  await menungguIzin(s);

  assert.equal(s.keadaan().mode, 'izin');
  assert.equal(existsSync(join(akar, 'catatan', 'baru.md')), false, 'belum ditulis sebelum disetujui');
  const iz = s.keadaan().izin[0];
  assert.equal(iz.pratinjau, ISI);
  assert.equal(iz.risiko, 'sedang');
  assert.match(iz.judul, /catatan\/baru\.md/);

  const r = await putus(s, token, iz.izinId, 'ya');
  assert.equal(r.status, 200);
  await berakhir(s);

  assert.equal(readFileSync(join(akar, 'catatan', 'baru.md'), 'utf8'), ISI);
  assert.deepEqual(jenisPeristiwa(s), ['pesan.pengguna', 'tugas.mulai', 'langkah.mulai', 'langkah.mulai', 'alat.panggil', 'langkah.mulai', 'izin.minta', 'izin.putus', 'alat.hasil', 'langkah.mulai', 'pesan.asisten', 'tugas.selesai']);
  const semua = s.penyimpanan.sejak(0);
  assert.ok(semua.every((p) => p.tugas === tugas));
  assert.deepEqual(semua.find((p) => p.jenis === 'izin.putus').data, { izinId: iz.izinId, keputusan: 'ya', dari: 'hp' });
  assert.deepEqual(semua.filter((p) => p.jenis === 'langkah.mulai').map((p) => [p.data.idx, p.data.fase]), [[0, 'berpikir'], [1, 'menjalankan'], [2, 'menunggu'], [3, 'berpikir']]);
  assert.equal(semua.find((p) => p.jenis === 'alat.hasil').data.ok, true);
  assert.deepEqual(llm.panggilan[1].pesan.at(-1).role, 'tool');
  assert.equal(s.keadaan().izin.length, 0);

  let k = keadaanAwal(); for (const p of semua) k = terapkan(k, p);
  assert.deepEqual(JSON.parse(JSON.stringify(k)), JSON.parse(JSON.stringify(s.keadaan())));
});

test('ditolak: tidak ada yang tertulis, model diberi tahu, tugas tetap selesai', async (t) => {
  const { akar, alat } = ruang(t);
  const llm = llmPalsu((_a, n) => (n === 1 ? tulis() : jawab('Baik, tidak jadi.')));
  const s = await nyalakan(t, { llm, alat });
  const { token } = daftar(s);
  await mulai(s, token);
  await menungguIzin(s);
  await putus(s, token, s.keadaan().izin[0].izinId, 'tidak');
  await berakhir(s);

  assert.equal(existsSync(join(akar, 'catatan')), false);
  assert.equal(s.keadaan().mode, 'selesai');
  assert.match(llm.panggilan[1].pesan.at(-1).content, /menolak/);
  const hasil = s.penyimpanan.sejak(0).find((p) => p.jenis === 'alat.hasil').data;
  assert.deepEqual([hasil.ok, hasil.ringkas], [false, 'Ditolak']);
});

test('kedaluwarsa: izin ditutup oleh sistem, tidak ada yang tertulis', async (t) => {
  const { akar, alat } = ruang(t);
  const llm = llmPalsu((_a, n) => (n === 1 ? tulis() : jawab('Tidak dijawab.')));
  const s = await nyalakan(t, { llm, alat, masaIzinMs: 80 });
  const { token } = daftar(s);
  await mulai(s, token);
  await berakhir(s);

  assert.equal(existsSync(join(akar, 'catatan')), false);
  const putusan = s.penyimpanan.sejak(0).find((p) => p.jenis === 'izin.putus').data;
  assert.deepEqual([putusan.keputusan, putusan.dari], ['kedaluwarsa', 'sistem']);
  assert.match(llm.panggilan[1].pesan.at(-1).content, /kedaluwarsa/i);
  assert.equal(s.keadaan().izin.length, 0);
});

test('keputusan kedua atas izin yang sama ditolak (404); izin tak dikenal 404; badan salah 400', async (t) => {
  const { alat } = ruang(t);
  const s = await nyalakan(t, { llm: llmPalsu((_a, n) => (n === 1 ? tulis() : jawab('ok'))), alat });
  const { token } = daftar(s);
  await mulai(s, token);
  await menungguIzin(s);
  const id = s.keadaan().izin[0].izinId;
  assert.equal((await putus(s, token, id, 'bukan')).status, 400);
  assert.equal((await putus(s, token, 'iz_tidakada', 'ya')).status, 404);
  assert.equal((await putus(s, token, id, 'ya')).status, 200);
  assert.equal((await putus(s, token, id, 'tidak')).status, 404);
  await berakhir(s);
  assert.equal(s.penyimpanan.sejak(0).filter((p) => p.jenis === 'izin.putus').length, 1);
});

test('perangkat lihat tidak bisa memutuskan izin (403) dan tidak melihat pratinjau', async (t) => {
  const { akar, alat } = ruang(t);
  const s = await nyalakan(t, { llm: llmPalsu((_a, n) => (n === 1 ? tulis() : jawab('ok'))), alat });
  const kendali = daftar(s, 'kendali', 'hp').token;
  const lihat = daftar(s, 'lihat', 'layar').token;
  await mulai(s, kendali);
  await menungguIzin(s);
  const id = s.keadaan().izin[0].izinId;
  assert.equal((await putus(s, lihat, id, 'ya')).status, 403);
  assert.equal(existsSync(join(akar, 'catatan')), false);
  const rj = await (await fetch(s.url('/peristiwa?sejak=0'), { headers: { Authorization: `Bearer ${lihat}` } })).text();
  assert.ok(!rj.includes(ISI), 'isi tulisan tidak sampai ke perangkat lihat');
  await putus(s, kendali, id, 'tidak');
  await berakhir(s);
});

test('dihentikan saat menunggu izin: tidak menulis, tidak ada peristiwa lagi, izin tidak bisa diputuskan', async (t) => {
  const { akar, alat } = ruang(t);
  const s = await nyalakan(t, { llm: llmPalsu((_a, n) => (n === 1 ? tulis() : jawab('seharusnya tidak sampai'))), alat });
  const { token } = daftar(s);
  const tugas = await mulai(s, token);
  await menungguIzin(s);
  const id = s.keadaan().izin[0].izinId;
  const h = await kirimJson(s, `/tugas/${tugas}/hentikan`, token, {});
  assert.equal(h.status, 200);
  await berakhir(s);
  const sebelum = s.penyimpanan.seqTerakhir();
  assert.equal((await putus(s, token, id, 'ya')).status, 404);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(s.penyimpanan.seqTerakhir(), sebelum, 'tidak ada peristiwa baru setelah dihentikan');
  assert.equal(existsSync(join(akar, 'catatan')), false);
  assert.equal(s.keadaan().mode, 'berhenti');
  assert.equal(s.keadaan().izin.length, 0);
});

test('menimpa berkas: risiko tinggi, isi lama tetap sampai disetujui', async (t) => {
  const { akar, alat } = ruang(t);
  const s = await nyalakan(t, { llm: llmPalsu((_a, n) => (n === 1 ? tulis('lama.txt') : jawab('selesai'))), alat });
  const { token } = daftar(s);
  await mulai(s, token);
  await menungguIzin(s);
  assert.equal(s.keadaan().izin[0].risiko, 'tinggi');
  assert.equal(readFileSync(join(akar, 'lama.txt'), 'utf8'), 'isi lama');
  await putus(s, token, s.keadaan().izin[0].izinId, 'ya');
  await berakhir(s);
  assert.equal(readFileSync(join(akar, 'lama.txt'), 'utf8'), ISI);
});

test('jalur terlarang: tidak ada izin diminta, model langsung ditolak', async (t) => {
  const { akar, alat } = ruang(t);
  const llm = llmPalsu((_a, n) => (n === 1 ? tulis('.env') : jawab('tidak bisa')));
  const s = await nyalakan(t, { llm, alat });
  const { token } = daftar(s);
  await mulai(s, token);
  await berakhir(s);
  assert.ok(!jenisPeristiwa(s).includes('izin.minta'));
  assert.equal(existsSync(join(akar, '.env')), false);
  assert.equal(llm.panggilan[1].pesan.at(-1).content, 'Tidak diizinkan atau tidak ditemukan.');
});

test('hapus berkas: izin diminta, berkas pindah ke .sampah hanya setelah disetujui; ditolak tidak berubah', async (t) => {
  const { akar, alat } = ruang(t);
  const hapusIni = () => minta(['hapus_berkas', { jalur: 'lama.txt' }, 'h1']);
  const s = await nyalakan(t, { llm: llmPalsu((_a, n) => (n % 2 === 1 ? hapusIni() : jawab('selesai'))), alat });
  const { token } = daftar(s);
  await mulai(s, token);
  await menungguIzin(s);
  assert.match(s.keadaan().izin[0].judul, /Memindahkan lama\.txt ke sampah/);
  assert.equal(existsSync(join(akar, 'lama.txt')), true);
  await putus(s, token, s.keadaan().izin[0].izinId, 'tidak');
  await berakhir(s);
  assert.equal(existsSync(join(akar, 'lama.txt')), true, 'ditolak: tidak berubah');
  assert.equal(existsSync(join(akar, '.sampah')), false);

  await mulai(s, token);
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin kedua tidak diminta');
  await putus(s, token, s.keadaan().izin[0].izinId, 'ya');
  await tungguSampai(() => s.keadaan().mode === 'selesai' && s.keadaan().izin.length === 0, 3000, 'tugas kedua tidak selesai');
  assert.equal(existsSync(join(akar, 'lama.txt')), false);
  assert.equal(existsSync(join(akar, '.sampah')), true);
});
