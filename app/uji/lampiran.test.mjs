import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gabungLampiran, ikonLampiran, MAKS_LAMPIRAN, pisahLampiran } from '../src/lampiran.js';

test('lampiran: digabung di akhir pesan dan bisa dipisah lagi', () => {
  const t = gabungLampiran('  buatkan dashboard  ', ['bank-sampah.xlsx', 'catatan (2).pdf']);
  assert.equal(t, 'buatkan dashboard\n\n[Lampiran di Kotak: bank-sampah.xlsx | catatan (2).pdf]');
  assert.deepEqual(pisahLampiran(t), { teks: 'buatkan dashboard', lampiran: ['bank-sampah.xlsx', 'catatan (2).pdf'] });
});

test('lampiran: tanpa teks tetap sah; tanpa lampiran teks apa adanya; duplikat dan kelebihan dibuang', () => {
  assert.equal(gabungLampiran('', ['a.csv']), 'Saya melampirkan berkas.\n\n[Lampiran di Kotak: a.csv]');
  assert.equal(gabungLampiran(' halo ', []), 'halo');
  const banyak = gabungLampiran('x', ['a.csv', 'a.csv', 'b.csv', 'c.csv', 'd.csv']);
  assert.equal(pisahLampiran(banyak).lampiran.length, MAKS_LAMPIRAN);
  assert.deepEqual(pisahLampiran(banyak).lampiran, ['a.csv', 'b.csv', 'c.csv']);
});

test('lampiran: pesan biasa yang menyebut kurung siku tidak dianggap lampiran', () => {
  assert.deepEqual(pisahLampiran('lihat [Lampiran di Kotak: x] di tengah kalimat ya'), { teks: 'lihat [Lampiran di Kotak: x] di tengah kalimat ya', lampiran: [] });
  assert.deepEqual(pisahLampiran(''), { teks: '', lampiran: [] });
});

test('lampiran: ikon menurut ekstensi', () => {
  assert.equal(ikonLampiran('DATA.XLSX'), '📊');
  assert.equal(ikonLampiran('foto.jpg'), '🖼');
  assert.equal(ikonLampiran('manual.pdf'), '📄');
  assert.equal(ikonLampiran('lain.docx'), '📎');
});
