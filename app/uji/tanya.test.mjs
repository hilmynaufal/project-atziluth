// Logika kartu pertanyaan: isian per butir menjadi jawaban untuk POST /izin/:id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NILAI_LAIN, isianAwal, ketuk, susunJawaban } from '../src/tanya.js';

const BUTIR = /** @type {any[]} */ ([
  { kode: 'tata', teks: 'Tata letak?', jenis: 'tunggal', pilihan: [{ nilai: 'kpi', label: 'KPI' }, { nilai: 'grafik', label: 'Grafik' }], wajib: true, bolehLain: true },
  { kode: 'warna', teks: 'Warna grafik?', jenis: 'ganda', pilihan: [{ nilai: 'hijau', label: 'Hijau' }, { nilai: 'biru', label: 'Biru' }], wajib: false, bolehLain: false },
  { kode: 'catatan', teks: 'Catatan lain?', jenis: 'teks', wajib: false, bolehLain: false },
]);

test('kartu pertanyaan: wajib, tunggal, ganda, teks, dan Lainnya', () => {
  let isi = isianAwal(BUTIR);
  assert.deepEqual(susunJawaban(BUTIR, isi), { ok: false, galat: '"Tata letak?" wajib dijawab.' });

  isi = { ...isi, tata: ketuk(BUTIR[0], isi.tata, 'kpi') };
  isi = { ...isi, tata: ketuk(BUTIR[0], isi.tata, 'grafik') };
  isi = { ...isi, warna: ketuk(BUTIR[1], ketuk(BUTIR[1], isi.warna, 'hijau'), 'biru') };
  isi = { ...isi, warna: ketuk(BUTIR[1], isi.warna, 'hijau') };   // dimatikan lagi
  isi = { ...isi, catatan: { ...isi.catatan, teks: '  pakai logo dinas  ' } };
  assert.deepEqual(susunJawaban(BUTIR, isi), { ok: true, jawaban: { tata: 'grafik', warna: ['biru'], catatan: 'pakai logo dinas' } });

  isi = { ...isi, tata: ketuk(BUTIR[0], isi.tata, NILAI_LAIN) };
  assert.deepEqual(susunJawaban(BUTIR, isi), { ok: false, galat: 'Isi pilihan "Lainnya" untuk "Tata letak?".' });
  isi = { ...isi, tata: { ...isi.tata, lain: 'Peta per desa' } };
  assert.equal(/** @type {any} */ (susunJawaban(BUTIR, isi)).jawaban.tata, 'Peta per desa');

  const tanpaIsi = isianAwal(BUTIR);
  tanpaIsi.tata = ketuk(BUTIR[0], tanpaIsi.tata, 'kpi');
  assert.deepEqual(susunJawaban(BUTIR, tanpaIsi), { ok: true, jawaban: { tata: 'kpi' } }, 'butir tidak wajib boleh kosong');
});
