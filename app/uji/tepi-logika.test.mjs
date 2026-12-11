import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keadaanAwal } from '@atziluth/bersama/reducer';
import { TOKOH } from '@atziluth/bersama/maskot';
import { aksiKerja, jenisPanel, keadaanTepi, WARNA_GALAT, WARNA_IZIN, WARNA_SELESAI } from '../src/tepi-logika.js';

const jalan = (fase, asisten = 'yet') => ({ ...keadaanAwal(), mode: 'jalan', tugas: { id: 't', asisten, judul: 'x', langkahTotal: 1, idx: 0, langkah: [{ judul: 'l', fase }] } });
const T = Date.now();

test('keadaanTepi: fase kerja menjadi berpikir atau alat, warna mengikuti asisten', () => {
  assert.deepEqual(keadaanTepi(jalan('berpikir'), T, true), { kead: 'berpikir', warna: TOKOH.yet.aksen, asisten: 'yet' });
  for (const f of ['membaca', 'menulis', 'menjalankan']) assert.equal(keadaanTepi(jalan(f, 'ass'), T, true).kead, 'alat');
  assert.equal(keadaanTepi(jalan('menulis', 'ass'), T, true).warna, TOKOH.ass.aksen);
  assert.equal(keadaanTepi(jalan('menulis', 'tidak-ada'), T, true).asisten, 'atz');
});

test('keadaanTepi: selama Yetzirah bekerja di Rakit (ada sinyal kerja) cahaya berwarna Yetzirah walau tugas milik asisten lain', () => {
  const k = { ...jalan('menjalankan', 'atz'), kerja: [{ seq: 5, alat: 'rakit_skema', sifat: 'baca', status: 'ok' }] };
  assert.deepEqual(keadaanTepi(k, T, true), { kead: 'alat', warna: TOKOH.yet.aksen, asisten: 'yet' });
  assert.equal(keadaanTepi(jalan('menjalankan', 'atz'), T, true).warna, TOKOH.atz.aksen);
});

test('keadaanTepi: izin, selesai, galat berwarna sendiri; siaga dan putus tanpa efek', () => {
  const izin = { ...jalan('menulis'), izin: [{ izinId: 'i', risiko: 'sedang', judul: 'x' }] };
  assert.deepEqual([keadaanTepi(izin, T, true).kead, keadaanTepi(izin, T, true).warna], ['izin', WARNA_IZIN]);
  const selesai = { ...keadaanAwal(), mode: 'selesai', selesaiT: T - 1000 };
  assert.deepEqual([keadaanTepi(selesai, T, true).kead, keadaanTepi(selesai, T, true).warna], ['selesai', WARNA_SELESAI]);
  assert.equal(keadaanTepi(selesai, T + 9000, true).kead, 'siaga', 'selesai berakhir oleh waktu');
  const galat = { ...keadaanAwal(), mode: 'galat', gagalT: T - 1000 };
  assert.deepEqual([keadaanTepi(galat, T, true).kead, keadaanTepi(galat, T, true).warna], ['galat', WARNA_GALAT]);
  assert.equal(keadaanTepi(keadaanAwal(), T, true).kead, 'siaga');
  assert.equal(keadaanTepi(jalan('menulis'), T, false).kead, 'siaga', 'putus dari server: tidak ada efek');
});

import { barisNarasi, isiPil, nadaUntuk } from '../src/tepi-logika.js';

test('isiPil: nama asisten dan langkah berjalan; izin, selesai, galat memakai label', () => {
  const k = { ...jalan('menulis', 'ber'), tugas: { id: 't', asisten: 'ber', judul: 'x', langkahTotal: 2, idx: 1, langkah: [{ judul: 'Membaca', fase: 'membaca' }, { judul: 'Menyusun ringkasan', fase: 'menulis' }] } };
  assert.deepEqual(isiPil(k, T, true), { kead: 'alat', asisten: 'ber', nama: 'Beriah', teks: 'Menyusun ringkasan' });
  assert.equal(isiPil({ ...k, tugas: { ...k.tugas, idx: -1 } }, T, true).kead, 'siaga', 'tugas baru tanpa langkah: belum ada efek');
  assert.equal(isiPil({ ...k, izin: [{ izinId: 'i', risiko: 'sedang', judul: 'x' }] }, T, true).teks, 'menunggu izin di HP');
  assert.equal(isiPil({ ...keadaanAwal(), mode: 'selesai', selesaiT: T - 500 }, T, true).teks, 'selesai');
  assert.equal(isiPil(keadaanAwal(), T, true).teks, '');
});

test('barisNarasi: tiga langkah terakhir sampai langkah berjalan, yang terbaru paling bawah', () => {
  const langkah = ['a', 'b', 'c', 'd', 'e'].map((judul) => ({ judul, fase: 'membaca' }));
  const k = { ...keadaanAwal(), tugas: { id: 't', judul: 'x', langkahTotal: 5, idx: 3, langkah } };
  assert.deepEqual(barisNarasi(k), ['b', 'c', 'd'], 'langkah e belum dimulai');
  assert.deepEqual(barisNarasi({ ...k, tugas: { ...k.tugas, idx: 0 } }), ['a']);
  assert.deepEqual(barisNarasi(keadaanAwal()), []);
});

test('nadaUntuk: hanya perpindahan penting yang berbunyi', () => {
  assert.equal(nadaUntuk('siaga', 'berpikir'), 'mulai');
  assert.equal(nadaUntuk('siaga', 'alat'), 'mulai');
  assert.equal(nadaUntuk('berpikir', 'alat'), null);
  assert.equal(nadaUntuk('alat', 'berpikir'), null);
  assert.equal(nadaUntuk('alat', 'izin'), 'izin');
  assert.equal(nadaUntuk('izin', 'alat'), null);
  assert.equal(nadaUntuk('alat', 'selesai'), 'selesai');
  assert.equal(nadaUntuk('alat', 'galat'), 'galat');
  assert.equal(nadaUntuk('selesai', 'siaga'), null);
  assert.equal(nadaUntuk('alat', 'alat'), null);
});

const sinyal = (alat = 'cari_web') => [{ seq: 5, alat, sifat: 'baca', status: 'ok' }];

test('jenisPanel: Beriah dan Assiah punya panelnya sendiri, selain itu Yetzirah; tanpa sinyal tidak ada panel', () => {
  assert.equal(jenisPanel(jalan('membaca', 'ber')), null);
  assert.equal(jenisPanel({ ...jalan('membaca', 'ber'), kerja: sinyal() }), 'ber');
  assert.equal(jenisPanel({ ...jalan('membaca', 'ass'), kerja: sinyal('klik') }), 'ass');
  assert.equal(jenisPanel({ ...jalan('membaca', 'atz'), kerja: sinyal('rakit_skema') }), 'yet');
  assert.equal(jenisPanel({ ...jalan('membaca', 'yet'), kerja: sinyal('rakit_skema') }), 'yet');
});

test('keadaanTepi: tugas Beriah dan Assiah tetap berwarna mereka walau ada sinyal kerja', () => {
  assert.equal(keadaanTepi({ ...jalan('membaca', 'ber'), kerja: sinyal() }, T, true).warna, TOKOH.ber.aksen);
  assert.equal(keadaanTepi({ ...jalan('membaca', 'ass'), kerja: sinyal('klik') }, T, true).asisten, 'ass');
});

test('aksiKerja: alat Beriah/Assiah dikenal dengan kalimat pendek; alat lain atau nama aneh tidak', () => {
  assert.deepEqual(aksiKerja('cari_web'), { aksi: 'cari', kata: 'Mencari di web' });
  assert.equal(aksiKerja('klik_layar')?.aksi, 'klik');
  assert.equal(aksiKerja('screenshot_halaman')?.aksi, 'foto');
  for (const x of ['rakit_skema', 'toString', '__proto__', '', 'constructor']) assert.equal(aksiKerja(x), null, x);
});

test('keadaanTepi: izin diambil dari daftar izin (bukan pose), dan menyusun jawaban tetap berpikir walau posenya menunggu', () => {
  // menyusun jawaban: pose 'menunggu', tetapi efek tepinya berpikir, bukan izin
  assert.equal(keadaanTepi(jalan('berpikir'), T, true).kead, 'berpikir');
  // meminta izin dengan fase langkah apa pun: efek izin
  for (const f of ['berpikir', 'membaca', 'menunggu']) {
    const izin = { ...jalan(f), mode: 'izin', izin: [{ izinId: 'i', risiko: 'sedang', judul: 'x' }] };
    assert.equal(keadaanTepi(izin, T, true).kead, 'izin', f);
  }
});
