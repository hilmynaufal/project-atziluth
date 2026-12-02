import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Penyimpanan } from '../src/penyimpanan.js';

const mulai = { asisten: 'atz', tugas: 'tg_1', jenis: 'tugas.mulai', data: { judul: 'Uji', langkahTotal: 2, sumber: 'hp' } };
const langkah = (idx) => ({ asisten: 'atz', tugas: 'tg_1', jenis: 'langkah.mulai', data: { idx, judul: `L${idx}`, fase: 'berpikir' } });

test('tambah memberi seq naik dan waktu ISO', () => {
  const s = new Penyimpanan();
  const a = s.tambah(mulai), b = s.tambah(langkah(0));
  assert.equal(a.seq, 1); assert.equal(b.seq, 2);
  assert.equal(a.v, 1); assert.ok(!Number.isNaN(Date.parse(a.t)));
  s.tutup();
});

test('sejak mengembalikan hanya yang lebih baru, berurutan, dan menghormati batas', () => {
  const s = new Penyimpanan();
  s.tambah(mulai); s.tambah(langkah(0)); s.tambah(langkah(1));
  assert.deepEqual(s.sejak(1).map((p) => p.seq), [2, 3]);
  assert.deepEqual(s.sejak(0, 2).map((p) => p.seq), [1, 2]);
  assert.deepEqual(s.sejak(3), []);
  s.tutup();
});

test('data kembali utuh setelah disimpan dan dibaca', () => {
  const s = new Penyimpanan();
  s.tambah(mulai);
  assert.deepEqual(s.sejak(0)[0].data, mulai.data);
  assert.equal(s.sejak(0)[0].tugas, 'tg_1');
  s.tutup();
});

test('masukan tidak sah tidak tersimpan', () => {
  const s = new Penyimpanan();
  assert.throws(() => s.tambah({ asisten: 'atz', jenis: 'langkah.mulai', data: {} }));
  assert.equal(s.seqTerakhir(), 0);
  s.tutup();
});

test('dariTugasTerakhir mulai dari tugas.mulai terakhir', () => {
  const s = new Penyimpanan();
  assert.deepEqual(s.dariTugasTerakhir(), []);
  s.tambah(mulai); s.tambah(langkah(0));
  s.tambah({ ...mulai, tugas: 'tg_2' }); s.tambah({ ...langkah(0), tugas: 'tg_2' });
  assert.deepEqual(s.dariTugasTerakhir().map((p) => p.seq), [3, 4]);
  s.tutup();
});
