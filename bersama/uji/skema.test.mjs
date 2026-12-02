import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cekMasukan, DATA_STATUS, JENIS_DISIMPAN } from '../skema.mjs';

const dasar = { asisten: 'atz', tugas: 'tg_1' };

test('masukan sah diterima', () => {
  const m = cekMasukan({ ...dasar, jenis: 'langkah.mulai', data: { idx: 0, judul: 'Baca', fase: 'membaca' } });
  assert.equal(m.jenis, 'langkah.mulai');
});

test('jenis tak dikenal ditolak', () => {
  assert.throws(() => cekMasukan({ ...dasar, jenis: 'bukan.jenis', data: {} }), /tidak dikenal/);
});

test('sistem.status tidak boleh disimpan', () => {
  assert.ok(!JENIS_DISIMPAN.includes('sistem.status'));
  assert.throws(() => cekMasukan({ asisten: 'atz', jenis: 'sistem.status', data: {} }), /tidak dikenal/);
});

test('fase, risiko, dan keputusan di luar daftar ditolak', () => {
  assert.throws(() => cekMasukan({ ...dasar, jenis: 'langkah.mulai', data: { idx: 0, judul: 'x', fase: 'melamun' } }));
  assert.throws(() => cekMasukan({ ...dasar, jenis: 'izin.minta', data: { izinId: 'i', risiko: 'kritis', judul: 'x', kedaluwarsa: '2026-12-02T09:00:00Z' } }));
  assert.throws(() => cekMasukan({ ...dasar, jenis: 'izin.putus', data: { izinId: 'i', keputusan: 'mungkin', dari: 'hp' } }));
});

test('peristiwa tugas wajib punya ID tugas, pesan tidak', () => {
  assert.throws(() => cekMasukan({ asisten: 'atz', jenis: 'tugas.selesai', data: { ringkasan: 'ok' } }), /ID tugas/);
  assert.doesNotThrow(() => cekMasukan({ asisten: 'atz', jenis: 'pesan.pengguna', data: { teks: 'halo' } }));
});

test('asisten tak dikenal ditolak', () => {
  assert.throws(() => cekMasukan({ asisten: 'xyz', jenis: 'pesan.pengguna', data: { teks: 'halo' } }));
});

test('status laptop: baterai boleh null, persentase di luar 0-100 ditolak', () => {
  assert.doesNotThrow(() => DATA_STATUS.parse({ cpu: 10, ram: 50, disk: 40, baterai: null, daring: true }));
  assert.throws(() => DATA_STATUS.parse({ cpu: 120, ram: 50, disk: 40, baterai: null, daring: true }));
});
