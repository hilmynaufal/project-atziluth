// Putaran alat di agen: model meminta alat, server menjalankannya, hasilnya kembali ke model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { buatAlatBerkas } from '../src/alat/berkas.js';
import { daftar, jenisPeristiwa, kirimJson, llmPalsu, nyalakan, sambung, tidur, tunda, tungguSampai } from './bantu.mjs';

function ruang(t) {
  const dasar = mkdtempSync(join(tmpdir(), 'atz-agen-'));
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const akar = join(dasar, 'ruang');
  mkdirSync(join(akar, 'catatan'), { recursive: true });
  writeFileSync(join(akar, 'halo.txt'), 'ISI-HALO: anggaran 5 juta');
  writeFileSync(join(akar, '.env'), 'OPENROUTER_API_KEY=sk-RAHASIA-ENV');
  return buatAlatBerkas({ akar });
}
const minta = (...p) => ({ teks: '', pemakaian: null, panggilan: p.map(([nama, argumen, id], i) => ({ id: id ?? `c${i}`, nama, argumenMentah: typeof argumen === 'string' ? argumen : JSON.stringify(argumen) })) });
const jawab = (teks) => ({ teks, pemakaian: null, panggilan: [] });
const selesai = (s) => tungguSampai(() => ['selesai', 'galat', 'berhenti'].includes(s.keadaan().mode), 3000, 'tugas tidak berakhir');
const mulai = async (s, token, teks = 'tolong') => (await (await kirimJson(s, '/perintah', token, { teks })).json()).tugas;

test('membaca berkas: urutan peristiwa, hasil kembali ke model, dan keadaan lolos reducer', async (t) => {
  const llm = llmPalsu((_a, n) => (n === 1 ? minta(['baca_berkas', { jalur: 'halo.txt' }, 'abc']) : jawab('Anggarannya 5 juta.')));
  const s = await nyalakan(t, { llm, alat: ruang(t), ambilPersona: () => 'PERSONA' });
  const { token } = daftar(s);
  const tugas = await mulai(s, token, 'baca halo.txt');
  await selesai(s);

  assert.deepEqual(jenisPeristiwa(s), ['pesan.pengguna', 'tugas.mulai', 'langkah.mulai', 'langkah.mulai', 'alat.panggil', 'alat.hasil', 'langkah.mulai', 'pesan.asisten', 'tugas.selesai']);
  const semua = s.penyimpanan.sejak(0);
  assert.ok(semua.every((p) => p.tugas === tugas));
  assert.equal(semua[1].data.langkahTotal, 0, '0 = jumlah langkah belum diketahui');
  assert.deepEqual(semua.filter((p) => p.jenis === 'langkah.mulai').map((p) => [p.data.idx, p.data.judul, p.data.fase]), [[0, 'Menyusun jawaban', 'berpikir'], [1, 'Membaca berkas', 'membaca'], [2, 'Menyusun jawaban', 'berpikir']]);
  assert.deepEqual(semua[4].data, { panggilId: `${tugas}_1`, alat: 'baca_berkas', ringkas: 'Membaca halo.txt' });
  assert.deepEqual(semua[5].data, { panggilId: `${tugas}_1`, ok: true, ringkas: '25 B dibaca' });
  assert.equal(semua[7].data.teks, 'Anggarannya 5 juta.');

  // Isi berkas hanya ada di permintaan ke model, tidak pernah di peristiwa yang disimpan.
  assert.ok(!JSON.stringify(semua).includes('ISI-HALO'));
  assert.equal(llm.panggilan.length, 2);
  assert.equal(llm.panggilan[0].alat.length, 4, 'daftar_folder, baca_berkas, tulis_berkas, hapus_berkas');
  assert.match(llm.panggilan[0].sistem, /^PERSONA/);
  assert.match(llm.panggilan[0].sistem, /hanya-baca/);
  const pesan2 = llm.panggilan[1].pesan;
  assert.equal(pesan2.at(-2).role, 'assistant');
  assert.deepEqual(pesan2.at(-2).tool_calls, [{ id: 'abc', type: 'function', function: { name: 'baca_berkas', arguments: '{"jalur":"halo.txt"}' } }]);
  assert.deepEqual(pesan2.at(-1), { role: 'tool', tool_call_id: 'abc', content: 'ISI-HALO: anggaran 5 juta' });

  let k = keadaanAwal(); for (const p of semua) k = terapkan(k, p);
  assert.deepEqual(JSON.parse(JSON.stringify(k)), JSON.parse(JSON.stringify(s.keadaan())));
  assert.deepEqual(k.jejak.map((j) => [j.alat, j.ok]), [['baca_berkas', true]]);
});

test('berkas sensitif: model mendapat penolakan generik, isinya tidak pernah keluar', async (t) => {
  const llm = llmPalsu((_a, n) => (n === 1 ? minta(['baca_berkas', { jalur: '.env' }], ['baca_berkas', { jalur: '../../rahasia' }]) : jawab('Tidak bisa.')));
  const s = await nyalakan(t, { llm, alat: ruang(t) });
  const { token } = daftar(s);
  await mulai(s, token, 'baca .env'); await selesai(s);

  const hasil = s.penyimpanan.sejak(0).filter((p) => p.jenis === 'alat.hasil');
  assert.deepEqual(hasil.map((p) => p.data.ok), [false, false]);
  const tool = llm.panggilan[1].pesan.filter((m) => m.role === 'tool');
  assert.deepEqual(tool.map((m) => m.content), ['Tidak diizinkan atau tidak ditemukan.', 'Tidak diizinkan atau tidak ditemukan.']);
  assert.ok(!JSON.stringify(llm.panggilan).includes('RAHASIA-ENV'));
  assert.ok(!JSON.stringify(s.penyimpanan.sejak(0)).includes('RAHASIA-ENV'));
  assert.equal(s.keadaan().mode, 'selesai', 'penolakan alat bukan kegagalan tugas');
});

test('argumen bukan JSON dan alat tidak dikenal: dilaporkan ke model, tugas berlanjut', async (t) => {
  const llm = llmPalsu((_a, n) => (n === 1 ? minta(['baca_berkas', '{rusak'], ['hapus_semua', {}]) : jawab('oke')));
  const s = await nyalakan(t, { llm, alat: ruang(t) });
  const { token } = daftar(s);
  await mulai(s, token); await selesai(s);
  assert.deepEqual(llm.panggilan[1].pesan.filter((m) => m.role === 'tool').map((m) => m.content), ['Argumen bukan JSON yang sah.', 'Alat tidak dikenal.']);
  assert.equal(s.keadaan().mode, 'selesai');
});

test('batas langkah: model yang terus meminta alat dihentikan dengan batas_langkah', async (t) => {
  const llm = llmPalsu(() => minta(['daftar_folder', {}]));
  const s = await nyalakan(t, { llm, alat: ruang(t), batasLangkah: 2 });
  const { token } = daftar(s);
  await mulai(s, token); await selesai(s);
  assert.equal(s.keadaan().mode, 'galat');
  const g = s.penyimpanan.sejak(0).at(-1);
  assert.equal(g.jenis, 'tugas.gagal');
  assert.equal(g.data.kode, 'batas_langkah');
  assert.equal(llm.panggilan.length, 3, 'dua putaran alat, lalu permintaan ketiga ditolak');
  assert.equal(s.penyimpanan.sejak(0).filter((p) => p.jenis === 'alat.panggil').length, 2);
});

test('terlalu banyak panggilan sekaligus: hanya 4 dijalankan, semuanya tetap dijawab', async (t) => {
  const enam = Array.from({ length: 6 }, (_, i) => ['daftar_folder', {}, `c${i}`]);
  const llm = llmPalsu((_a, n) => (n === 1 ? minta(...enam) : jawab('selesai')));
  const s = await nyalakan(t, { llm, alat: ruang(t) });
  const { token } = daftar(s);
  await mulai(s, token); await selesai(s);
  assert.equal(s.penyimpanan.sejak(0).filter((p) => p.jenis === 'alat.panggil').length, 4);
  const tool = llm.panggilan[1].pesan.filter((m) => m.role === 'tool');
  assert.deepEqual(tool.map((m) => m.tool_call_id), ['c0', 'c1', 'c2', 'c3', 'c4', 'c5']);
  assert.match(tool[5].content, /Terlalu banyak/);
});

test('hentikan saat model menyusun jawaban setelah alat: tidak ada peristiwa lagi', async (t) => {
  const tahan = tunda();
  const llm = llmPalsu((_a, n) => (n === 1 ? minta(['daftar_folder', {}]) : tahan.janji));
  const s = await nyalakan(t, { llm, alat: ruang(t) });
  const { token } = daftar(s);
  const tugas = await mulai(s, token);
  await tungguSampai(() => llm.panggilan.length === 2);
  assert.equal((await kirimJson(s, `/tugas/${tugas}/hentikan`, token)).status, 200);
  tahan.selesai(jawab('terlambat'));
  await tidur(60);
  assert.equal(s.penyimpanan.sejak(0).at(-1).jenis, 'tugas.dihentikan');
  assert.ok(!jenisPeristiwa(s).includes('pesan.asisten'));
});

test('tanpa alat: tools tidak dikirim ke model dan permintaan alat dari model diabaikan', async (t) => {
  const llm = llmPalsu(() => ({ ...minta(['baca_berkas', { jalur: 'halo.txt' }]), teks: 'jawaban biasa' }));
  const s = await nyalakan(t, { llm });
  const { token } = daftar(s);
  await mulai(s, token); await selesai(s);
  assert.equal(llm.panggilan[0].alat, undefined);
  assert.doesNotMatch(llm.panggilan[0].sistem, /hanya-baca/);
  assert.equal(s.penyimpanan.sejak(1)[0].data.langkahTotal, 1);
  assert.deepEqual(jenisPeristiwa(s), ['pesan.pengguna', 'tugas.mulai', 'langkah.mulai', 'pesan.asisten', 'tugas.selesai']);
});

test('layar eksternal (lihat) menerima jejak alat, tanpa isi berkas, dan nama berkas disamarkan saat privat', async (t) => {
  const llm = llmPalsu((_a, n) => (n === 1 ? minta(['baca_berkas', { jalur: 'halo.txt' }]) : jawab('rahasia jawaban')));
  const s = await nyalakan(t, { llm, alat: ruang(t) });
  const admin = daftar(s), tv = daftar(s, 'lihat', 'TV');
  const tvTerbuka = sambung(t, s, tv.token); await tvTerbuka.tunggu(1);
  await mulai(s, admin.token); await selesai(s);
  await tungguSampai(() => tvTerbuka.pesan.some((p) => p.jenis === 'tugas.selesai'));
  const dilihat = JSON.stringify(tvTerbuka.pesan);
  assert.ok(dilihat.includes('Membaca halo.txt'), 'nama berkas tampil bila privat mati');
  assert.ok(!dilihat.includes('ISI-HALO') && !dilihat.includes('rahasia jawaban') && !dilihat.includes('pesan.'));

  await kirimJson(s, '/privat', admin.token, { nyala: true });
  const tvPrivat = sambung(t, s, tv.token); await tvPrivat.tunggu(1);
  assert.ok(!JSON.stringify(tvPrivat.pesan).includes('halo.txt'), 'snapshot privat tidak memuat nama berkas');
  await mulai(s, admin.token); await selesai(s);
  await tungguSampai(() => tvPrivat.pesan.filter((p) => p.jenis === 'tugas.selesai').length === 1);
  assert.ok(!JSON.stringify(tvPrivat.pesan).includes('halo.txt'), 'nama berkas tidak boleh bocor saat privat');
});

test('fase langkah alat: alat yang bertindak berfase menjalankan (maskot mengetik), sisanya membaca', async () => {
  const { faseAlat } = await import('../src/agen.js');
  for (const n of ['klik_layar', 'ketik_layar', 'klik', 'ketik', 'tekan_tombol', 'tulis_berkas', 'hapus_berkas', 'presentasikan', 'tampilkan_rakit', 'pesan_dashboard', 'ubah_proyek_rakit', 'rakit_simpan_halaman']) {
    assert.equal(faseAlat([n]), 'menjalankan', n);
  }
  for (const n of ['baca_layar', 'gulir_layar', 'baca_halaman', 'baca_berkas', 'cari_web', 'daftar_folder', 'buka_halaman', 'screenshot_halaman', 'pse_ringkasan', 'rakit_baca_halaman']) {
    assert.equal(faseAlat([n]), 'membaca', n);
  }
  assert.equal(faseAlat(['baca_layar', 'klik_layar']), 'menjalankan', 'satu alat yang bertindak cukup untuk satu putaran');
  assert.equal(faseAlat([]), 'membaca');
});
