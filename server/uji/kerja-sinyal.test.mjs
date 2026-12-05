// Peristiwa kerja.sinyal (T2): sinyal kerja Yetzirah untuk panggung di layar laptop. Lewat kontrak (skema, reducer),
// penyaring (layar lihat boleh, mode privat tidak), dan agen (kabar dengan sinyal kerja).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { cekMasukan } from '@atziluth/bersama/skema';
import { saring, saringKeadaan } from '../src/saring.js';
import { daftar, kirimJson, llmPalsu, nyalakan, tungguSampai } from './bantu.mjs';

const ev = (seq, jenis, data, tugas = 'tg_1') => ({ v: 1, seq, t: new Date(1_000_000 + seq).toISOString(), asisten: 'atz', tugas, jenis, data });
const mulai = ev(1, 'tugas.mulai', { judul: 'x', langkahTotal: 0, sumber: 'hp' });

test('skema: kerja.sinyal sah, sifat dan status dibatasi, wajib punya tugas', () => {
  const sah = { asisten: 'atz', tugas: 'tg_1', jenis: 'kerja.sinyal', data: { alat: 'rakit_skema', sifat: 'baca', status: 'ok' } };
  assert.deepEqual(cekMasukan(sah).data, sah.data);
  assert.throws(() => cekMasukan({ ...sah, data: { ...sah.data, sifat: 'hapus' } }));
  assert.throws(() => cekMasukan({ ...sah, data: { ...sah.data, status: 'mulai' } }));
  assert.throws(() => cekMasukan({ ...sah, tugas: undefined }), /ID tugas/);
});

test('reducer: sinyal kerja dikumpulkan per tugas (maks 20), tugas baru mengosongkan, tugas lain diabaikan', () => {
  let k = terapkan(keadaanAwal(), mulai);
  for (let i = 0; i < 25; i++) k = terapkan(k, ev(2 + i, 'kerja.sinyal', { alat: 'rakit_skema', sifat: 'baca', status: 'ok' }));
  assert.equal(k.kerja.length, 20);
  assert.equal(k.kerja.at(-1).seq, 26);
  assert.deepEqual(k.kerja[0], { seq: 7, alat: 'rakit_skema', sifat: 'baca', status: 'ok' });
  assert.equal(terapkan(k, ev(40, 'kerja.sinyal', { alat: 'x', sifat: 'baca', status: 'ok' }, 'tg_lain')).kerja.length, 20);
  assert.deepEqual(terapkan(k, { ...mulai, seq: 50, tugas: 'tg_2' }).kerja, []);
  const lagi = terapkan(k, ev(26, 'kerja.sinyal', { alat: 'x', sifat: 'tulis', status: 'galat' }));
  assert.equal(lagi.kerja.length, 20, 'replay seq lama diabaikan');
});

test('saring: layar lihat menerima sinyal kerja; mode privat tidak (peristiwa dan snapshot)', () => {
  const p = ev(2, 'kerja.sinyal', { alat: 'rakit_simpan_halaman', sifat: 'tulis', status: 'ok' });
  assert.deepEqual(saring(p, 'lihat', false)?.data, p.data);
  assert.equal(saring(p, 'lihat', true), null);
  assert.equal(saring(p, 'kendali', true)?.data, p.data);
  const k = terapkan(terapkan(keadaanAwal(), mulai), p);
  assert.equal(saringKeadaan(k, 'lihat', false).kerja.length, 1);
  assert.deepEqual(saringKeadaan(k, 'lihat', true).kerja, []);
});

test('agen: kabar dengan sinyal kerja mencatat kerja.sinyal; judul kosong tidak membuat langkah baru', async (t) => {
  const alat = {
    definisi: [{ type: 'function', function: { name: 'bangun', description: 'x', parameters: { type: 'object', properties: {} } } }],
    perluIzin: () => false,
    rencana: () => ({ ok: false, hasil: { ok: false, teks: '', ringkas: '' } }),
    ringkasPanggilan: () => 'Membangun',
    jalankan: async (_n, _a, _s, kabar) => {
      kabar('Yetzirah membaca skema proyek', { alat: 'rakit_skema', sifat: 'baca', status: 'ok' });
      kabar('', { alat: 'rakit_simpan_halaman', sifat: 'tulis', status: 'galat' });
      return { ok: true, teks: 'ok', ringkas: 'Selesai' };
    },
  };
  const s = await nyalakan(t, { llm: llmPalsu((_a, n) => (n === 1 ? { teks: '', pemakaian: null, panggilan: [{ id: 'c1', nama: 'bangun', argumenMentah: '{}' }] } : { teks: 'Selesai.', pemakaian: null, panggilan: [] })), alat });
  const { token } = daftar(s);
  await kirimJson(s, '/perintah', token, { teks: 'bangun' });
  await tungguSampai(() => s.keadaan().mode === 'selesai', 3000, 'tugas tidak selesai');
  const semua = s.penyimpanan.sejak(0);
  assert.deepEqual(semua.filter((p) => p.jenis === 'kerja.sinyal').map((p) => p.data), [
    { alat: 'rakit_skema', sifat: 'baca', status: 'ok' },
    { alat: 'rakit_simpan_halaman', sifat: 'tulis', status: 'galat' },
  ]);
  assert.equal(semua.filter((p) => p.jenis === 'langkah.mulai' && p.data.judul === 'Yetzirah membaca skema proyek').length, 1);
  assert.equal(semua.filter((p) => p.jenis === 'langkah.mulai' && p.data.judul === '').length, 0);
  assert.equal(s.keadaan().kerja.length, 2);
});

test('agen Beriah dan Assiah: alat webnya mengirim kerja.sinyal (nama, sifat, hasil); Atziluth tidak', async (t) => {
  const alat = (nama, ok) => ({
    definisi: [{ type: 'function', function: { name: nama, description: 'x', parameters: { type: 'object', properties: {} } } }],
    perluIzin: () => false,
    rencana: () => ({ ok: false, hasil: { ok: false, teks: '', ringkas: '' } }),
    ringkasPanggilan: () => 'RAHASIA-ALAMAT https://x.example/rahasia',
    jalankan: async () => ({ ok, teks: 'isi RAHASIA', ringkas: 'hasil' }),
  });
  const llm = (nama) => llmPalsu((_a, n) => (n === 1 ? { teks: '', pemakaian: null, panggilan: [{ id: 'c1', nama, argumenMentah: '{}' }, { id: 'c2', nama: 'alat_asing', argumenMentah: '{}' }] } : { teks: 'Selesai.', pemakaian: null, panggilan: [] }));
  for (const [asisten, nama, ok, harap] of [
    ['ber', 'cari_web', true, { alat: 'cari_web', sifat: 'baca', status: 'ok' }],
    ['ass', 'klik', false, { alat: 'klik', sifat: 'tulis', status: 'galat' }],
    ['atz', 'daftar_folder', true, null],
  ]) {
    const a = alat(nama, ok);
    const opsi = asisten === 'atz' ? { alat: a } : { [asisten === 'ber' ? 'beriah' : 'assiah']: { ambilPersona: () => 'p', alat: a, catatanAlat: '' } };
    const s = await nyalakan(t, { llm: llm(nama), ...opsi });
    const { token } = daftar(s);
    const r = await kirimJson(s, '/perintah', token, { teks: 'tugas', asisten });
    assert.equal(r.status, 202, asisten);
    await tungguSampai(() => s.keadaan().mode === 'selesai', 3000, `tugas ${asisten} tidak selesai`);
    const sinyal = s.penyimpanan.sejak(0).filter((p) => p.jenis === 'kerja.sinyal');
    assert.deepEqual(sinyal.map((p) => p.data), harap ? [harap] : [], `sinyal untuk ${asisten}`);
    for (const p of sinyal) { assert.equal(p.asisten, asisten); assert.doesNotMatch(JSON.stringify(p), /RAHASIA/); }
  }
});
