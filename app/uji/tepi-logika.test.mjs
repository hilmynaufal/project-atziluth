import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keadaanAwal } from '@atziluth/bersama/reducer';
import { TOKOH } from '@atziluth/bersama/maskot';
import { keadaanTepi, WARNA_GALAT, WARNA_IZIN, WARNA_SELESAI } from '../src/tepi-logika.js';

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
