// Mode Bicara: tahap status di bawah maskot dan teks balasan yang diucapkan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keadaanAwal } from '@atziluth/bersama/reducer';
import { tahapBicara, teksUcapan } from '../src/bicara-logika.js';

const dasar = (o = {}) => ({ keadaan: keadaanAwal(), fase: 'terhubung', mendengar: false, mengirim: false, galat: null, sekarang: 1_000_000, ...o });
const bekerja = (fase = 'berpikir', judul = 'Menyusun jawaban', jejak = []) => ({ ...keadaanAwal(), mode: 'jalan', tugas: { id: 't', judul: 'Tugas', asisten: 'ass', idx: 0, langkah: [{ judul, fase }] }, jejak });

test('siap, mendengar, mengirim: urutan prioritas dan pose', () => {
  assert.deepEqual(tahapBicara(dasar()), { tahap: 'siap', teks: 'Ketuk maskot untuk bicara', pose: 'diam' });
  assert.deepEqual(tahapBicara(dasar({ mendengar: true })), { tahap: 'mendengar', teks: 'Mendengarkan…', pose: 'mendengar' });
  assert.equal(tahapBicara(dasar({ mengirim: true })).tahap, 'mengirim');
  assert.equal(tahapBicara(dasar({ mendengar: true, mengirim: true })).tahap, 'mendengar');
});

test('tidak terhubung mengalahkan semuanya', () => {
  assert.equal(tahapBicara(dasar({ fase: 'terputus', mendengar: true })).tahap, 'putus');
  assert.match(tahapBicara(dasar({ fase: 'menyambung' })).teks, /Menyambung/);
});

test('bekerja: judul langkah, atau ringkasan alat saat membaca; izin meminta persetujuan', () => {
  assert.deepEqual(tahapBicara(dasar({ keadaan: bekerja('berpikir', 'Menyusun jawaban') })), { tahap: 'bekerja', teks: 'Menyusun jawaban', pose: 'menyusun' });
  const k = bekerja('membaca', 'Melihat halaman', [{ panggilId: 'p1', alat: 'baca_layar', ringkas: 'Membaca elemen di layar' }]);
  assert.equal(tahapBicara(dasar({ keadaan: k })).teks, 'Membaca elemen di layar…');
  assert.equal(tahapBicara(dasar({ keadaan: k })).pose, 'membaca');
  const iz = { ...bekerja(), mode: 'izin', izin: [{ izinId: 'i1' }] };
  assert.deepEqual(tahapBicara(dasar({ keadaan: iz })), { tahap: 'izin', teks: 'Menunggu persetujuanmu', pose: 'berpikir' });
  assert.equal(tahapBicara(dasar({ keadaan: bekerja(), mendengar: true })).tahap, 'bekerja', 'bekerja tidak tertimpa mikrofon');
});

test('galat dan selesai: galat suara tampil, selesai hanya sebentar', () => {
  const g = tahapBicara(dasar({ galat: 'Izin mikrofon ditolak.' }));
  assert.deepEqual([g.tahap, g.teks, g.pose], ['galat', 'Izin mikrofon ditolak.', 'galat']);
  const selesai = { ...keadaanAwal(), mode: 'selesai', selesaiT: 999_000 };
  assert.equal(tahapBicara(dasar({ keadaan: selesai })).tahap, 'selesai');
  assert.equal(tahapBicara(dasar({ keadaan: { ...selesai, selesaiT: 1 } })).tahap, 'siap', 'lewat jendela: kembali siaga');
  const gagal = { ...keadaanAwal(), mode: 'galat', gagalT: 999_500 };
  assert.equal(tahapBicara(dasar({ keadaan: gagal })).tahap, 'galat');
});

test('teksUcapan: Markdown dibersihkan, kode dan tabel diganti keterangan, tautan tinggal labelnya', () => {
  const t = teksUcapan('# Hasil\n\nIni **penting**, lihat [dokumen](https://contoh.org/x).\n\n- satu\n- dua\n\n```js\nconst a = 1;\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |');
  assert.equal(t, 'Hasil. Ini penting, lihat dokumen. satu. dua. (ada blok kode di layar). (ada tabel di layar).');
  assert.ok(!/[*#`|\]\[]/.test(t));
  assert.equal(teksUcapan(''), '');
  assert.equal(teksUcapan('Halo!'), 'Halo.');
});

test('teksUcapan: teks panjang dipotong di batas kalimat dan diberi petunjuk', () => {
  const panjang = Array.from({ length: 40 }, (_, i) => `Kalimat nomor ${i + 1} berisi cukup banyak kata.`).join(' ');
  const t = teksUcapan(panjang, 200);
  assert.ok(t.length < 260);
  assert.ok(t.endsWith('Selengkapnya ada di layar.'));
  assert.match(t, /\. Selengkapnya/);
  const tanpaTitik = teksUcapan('kata '.repeat(300), 100);
  assert.ok(tanpaTitik.endsWith('Selengkapnya ada di layar.'));
});
