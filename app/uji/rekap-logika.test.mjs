// Rekap kerja: peristiwa menjadi tugas dengan linimasa, lama, jumlah alat, dan hasil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLama, lamaDetik, offsetItem, susunRekap } from '../src/rekap-logika.js';

let seq = 0;
const T0 = Date.parse('2026-12-05T10:00:00Z');
const ev = (tugas, jenis, data, detik, asisten = 'atz') => ({ v: 1, seq: ++seq, t: new Date(T0 + detik * 1000).toISOString(), asisten, tugas, jenis, data });

test('susunRekap: satu tugas selesai dengan langkah, alat bersama hasilnya, dan izin', () => {
  const r = susunRekap([
    ev('tg_1', 'pesan.pengguna', { teks: '  Cari   data\nstunting  ' }, 0, 'ber'),
    ev('tg_1', 'tugas.mulai', { judul: 'Menjawab pesan', langkahTotal: 0, sumber: 'hp' }, 0, 'ber'),
    ev('tg_1', 'langkah.mulai', { idx: 0, judul: 'Menyusun jawaban', fase: 'berpikir' }, 0, 'ber'),
    ev('tg_1', 'langkah.mulai', { idx: 1, judul: 'Mencari di web', fase: 'membaca' }, 4, 'ber'),
    ev('tg_1', 'alat.panggil', { panggilId: 'p1', alat: 'cari_web', ringkas: 'Mencari "stunting"' }, 4, 'ber'),
    ev('tg_1', 'alat.hasil', { panggilId: 'p1', ok: true, ringkas: '5 hasil' }, 7, 'ber'),
    ev('tg_1', 'alat.panggil', { panggilId: 'p2', alat: 'baca_halaman', ringkas: 'Membaca halaman' }, 8, 'ber'),
    ev('tg_1', 'izin.minta', { izinId: 'i1', risiko: 'rendah', judul: 'Buka alamat baru?' }, 9, 'ber'),
    ev('tg_1', 'izin.putus', { izinId: 'i1', keputusan: 'tidak', dari: 'hp' }, 12, 'ber'),
    ev('tg_1', 'alat.hasil', { panggilId: 'p2', ok: false, ringkas: 'Ditolak' }, 12, 'ber'),
    ev('tg_1', 'tugas.selesai', { ringkasan: 'ok' }, 75, 'ber'),
  ]);
  assert.equal(r.length, 1);
  const x = r[0];
  assert.deepEqual([x.id, x.asisten, x.perintah, x.hasil, x.alat, x.izin, x.ditolak], ['tg_1', 'ber', 'Cari data stunting', 'selesai', 2, 1, 1]);
  assert.equal(lamaDetik(x, T0 + 999_000), 75, 'tugas selesai berhenti menghitung');
  assert.deepEqual(x.linimasa.map((i) => [i.jenis, i.teks, i.ok]), [
    ['langkah', 'Mencari di web', undefined],
    ['alat', 'Mencari "stunting"', true], ['alat', 'Membaca halaman', false], ['langkah', 'Izin: Buka alamat baru?', undefined],
  ]);
  assert.equal(offsetItem(x, x.linimasa[1]), '+0:04');
  assert.ok(!x.linimasa.some((i) => i.teks === 'Menyusun jawaban'), 'langkah berpikir tidak masuk linimasa');
});

test('susunRekap: gagal, dihentikan, berjalan; terbaru dulu; potongan yang tak berawal diabaikan; replay tak menggandakan', () => {
  const semua = [
    ev('tg_lama', 'langkah.mulai', { idx: 0, judul: 'x', fase: 'membaca' }, 0),   // tugas.mulai-nya terpotong
    ev('tg_a', 'tugas.mulai', { judul: 'a', langkahTotal: 0, sumber: 'hp' }, 10),
    ev('tg_a', 'tugas.gagal', { kode: 'koneksi', pesan: 'Penyedia tidak terjangkau.' }, 20),
    ev('tg_b', 'tugas.mulai', { judul: 'b', langkahTotal: 0, sumber: 'hp' }, 30),
    ev('tg_b', 'tugas.dihentikan', { oleh: 'hp' }, 31),
    ev('tg_c', 'tugas.mulai', { judul: 'c', langkahTotal: 0, sumber: 'hp' }, 40),
    ev('tg_c', 'screenshot.baru', { id: 'tk_0123456789', judul: 'x', url: '/x' }, 41),
  ];
  const r = susunRekap(semua);
  assert.deepEqual(r.map((x) => [x.id, x.hasil]), [['tg_c', 'berjalan'], ['tg_b', 'dihentikan'], ['tg_a', 'gagal']]);
  assert.equal(r[2].galat, 'Penyedia tidak terjangkau.');
  assert.equal(lamaDetik(r[0], T0 + 100_000), 60, 'berjalan dihitung sampai sekarang');
  assert.equal(susunRekap([...semua, ...semua.slice(1, 3)]).length, 3, 'tugas yang sama dari peristiwa ganda tetap satu');
});

test('susunRekap: tahan data rusak dan dibatasi 30 tugas', () => {
  assert.deepEqual(susunRekap([null, {}, { seq: 'x' }, { seq: 1, jenis: 'tugas.mulai' }]), []);
  const banyak = [];
  for (let i = 0; i < 40; i++) banyak.push(ev('tg_' + i, 'tugas.mulai', { judul: 'x', langkahTotal: 0, sumber: 'hp' }, i));
  const r = susunRekap(banyak);
  assert.equal(r.length, 30);
  assert.equal(r[0].id, 'tg_39');
  const panjang = [ev('tg_p', 'tugas.mulai', { judul: 'x', langkahTotal: 0, sumber: 'hp' }, 0)];
  for (let i = 0; i < 100; i++) panjang.push(ev('tg_p', 'langkah.mulai', { idx: i, judul: 'l' + i, fase: 'membaca' }, i));
  assert.equal(susunRekap(panjang)[0].linimasa.length, 80, 'linimasa dibatasi');
});

test('formatLama dan offsetItem', () => {
  assert.equal(formatLama(0), '0 dtk');
  assert.equal(formatLama(48), '48 dtk');
  assert.equal(formatLama(125), '2 mnt 05 dtk');
});
