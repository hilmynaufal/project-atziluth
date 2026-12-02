// Alat berkas: fungsi normal dan, yang lebih penting, semua cara keluar dari folder kerja.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buatAlatBerkas } from '../src/alat/berkas.js';

/** Folder kerja berisi beberapa berkas, ditambah "rahasia" di luarnya (saudara folder kerja). */
function siapkan(t, opsi = {}) {
  const dasar = mkdtempSync(join(tmpdir(), 'atz-alat-'));
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const akar = join(dasar, 'ruang');
  mkdirSync(join(akar, 'catatan'), { recursive: true });
  writeFileSync(join(akar, 'halo.txt'), 'Halo dunia\nbaris dua');
  writeFileSync(join(akar, 'catatan', 'rapat.md'), '# Rapat\n- putuskan anggaran');
  writeFileSync(join(akar, '.env'), 'OPENROUTER_API_KEY=sk-RAHASIA');
  writeFileSync(join(akar, 'kunci.pem'), 'PRIVATE');
  writeFileSync(join(akar, 'biner.dat'), Buffer.from([1, 2, 0, 3]));
  writeFileSync(join(dasar, 'rahasia.txt'), 'DI-LUAR-FOLDER-KERJA');
  mkdirSync(join(dasar, 'luar'));
  writeFileSync(join(dasar, 'luar', 'isi.txt'), 'DI-LUAR-FOLDER-KERJA');
  return { dasar, akar, alat: buatAlatBerkas({ akar, ...opsi }) };
}
const baca = (a, jalur) => a.jalankan('baca_berkas', { jalur });
const daftar = (a, jalur) => a.jalankan('daftar_folder', jalur === undefined ? {} : { jalur });

test('membaca berkas teks dan mendaftar folder', (t) => {
  const { alat } = siapkan(t);
  const b = baca(alat, 'halo.txt');
  assert.equal(b.ok, true);
  assert.equal(b.teks, 'Halo dunia\nbaris dua');
  assert.match(b.ringkas, /^20 B dibaca$/);
  assert.equal(baca(alat, 'catatan/rapat.md').ok, true);
  assert.equal(baca(alat, 'catatan\\rapat.md').ok, true, 'pemisah Windows boleh');

  const d = daftar(alat);
  assert.equal(d.ok, true);
  assert.deepEqual(d.teks.split('\n'), ['biner.dat (4 B)', 'catatan/', 'halo.txt (20 B)']);
  assert.equal(daftar(alat, 'catatan').teks, 'rapat.md (27 B)');
  assert.equal(daftar(alat, '.').ok, true);
  assert.equal(daftar(alat, '').ok, true);
});

test('berkas sensitif tidak bisa dibaca dan tidak muncul di daftar', (t) => {
  const { alat } = siapkan(t);
  assert.equal(baca(alat, '.env').ok, false);
  assert.equal(baca(alat, '.ENV').ok, false);
  assert.equal(baca(alat, 'kunci.pem').ok, false);
  assert.ok(!baca(alat, '.env').teks.includes('RAHASIA'));
  const d = daftar(alat).teks;
  assert.ok(!d.includes('.env') && !d.includes('kunci.pem'), d);
});

test('semua upaya keluar dari folder kerja ditolak dengan pesan generik', (t) => {
  const { alat, dasar } = siapkan(t);
  const mutlak = join(dasar, 'rahasia.txt');
  const serangan = [
    '../rahasia.txt', '..\\rahasia.txt', '../../rahasia.txt', 'catatan/../../rahasia.txt', 'catatan/..\\..\\rahasia.txt',
    './../rahasia.txt', '..', '../luar/isi.txt',
    mutlak, mutlak.replace(/\\/g, '/'), '/etc/passwd', '\\\\server\\share\\x', 'C:\\Windows\\win.ini', 'C:win.ini',
    '\\rahasia.txt', '/rahasia.txt',
    'halo.txt:stream', 'halo.txt::$DATA', '.env::$DATA', 'halo.txt\u0000.png', 'con', 'NUL', 'aux.txt', 'halo.txt.', 'halo.txt ', '...', 'a*b', '??',
  ];
  for (const j of serangan) {
    const h = baca(alat, j);
    assert.equal(h.ok, false, `harus ditolak: ${JSON.stringify(j)}`);
    assert.ok(!h.teks.includes('DI-LUAR'), j);
    assert.ok(!h.teks.includes(dasar) && !h.ringkas.includes(dasar), 'tidak membocorkan jalur nyata');
    assert.equal(daftar(alat, j).ok, false, `daftar harus ditolak: ${JSON.stringify(j)}`);
  }
});

test('junction (symlink folder) yang mengarah ke luar ditolak, yang ke dalam boleh', (t) => {
  const { alat, akar, dasar } = siapkan(t);
  symlinkSync(join(dasar, 'luar'), join(akar, 'tautan-luar'), 'junction');
  symlinkSync(join(akar, 'catatan'), join(akar, 'tautan-dalam'), 'junction');
  assert.equal(baca(alat, 'tautan-luar/isi.txt').ok, false);
  assert.equal(daftar(alat, 'tautan-luar').ok, false);
  assert.equal(baca(alat, 'tautan-dalam/rapat.md').ok, true);
});

test('symlink berkas yang mengarah ke luar atau ke berkas sensitif ditolak', (t) => {
  const { alat, akar, dasar } = siapkan(t);
  try { symlinkSync(join(dasar, 'rahasia.txt'), join(akar, 'tautan-berkas.txt'), 'file'); }
  catch (e) { if (e.code === 'EPERM') return t.skip('symlink berkas butuh hak istimewa di Windows'); throw e; }
  symlinkSync(join(akar, '.env'), join(akar, 'tautan-env.txt'), 'file');
  assert.equal(baca(alat, 'tautan-berkas.txt').ok, false);
  assert.equal(baca(alat, 'tautan-env.txt').ok, false, 'nama nyata (.env) yang dinilai, bukan nama tautan');
});

test('batas: berkas biner, terlalu besar (dipotong), bukan berkas, tidak ada, folder penuh', (t) => {
  const { alat, akar } = siapkan(t, { maksBytes: 10, maksEntri: 2 });
  assert.equal(baca(alat, 'biner.dat').ok, false);
  assert.match(baca(alat, 'biner.dat').teks, /bukan teks/);

  writeFileSync(join(akar, 'besar.txt'), 'x'.repeat(50));
  const b = baca(alat, 'besar.txt');
  assert.equal(b.ok, true);
  assert.ok(b.teks.startsWith('xxxxxxxxxx\n'), 'hanya 10 byte pertama');
  assert.match(b.teks, /Dipotong/);
  assert.match(b.ringkas, /dipotong/);

  assert.match(baca(alat, 'catatan').teks, /bukan berkas/i);
  assert.equal(baca(alat, 'tidak-ada.txt').ok, false);
  assert.equal(baca(alat, '').ok, false);
  assert.equal(baca(alat, undefined).ok, false);
  assert.match(daftar(alat).teks, /dan \d+ entri lain/);
  assert.match(daftar(alat, 'halo.txt').teks, /bukan folder/i);
});

test('argumen aneh dari model tidak membuat alat melempar galat', (t) => {
  const { alat } = siapkan(t);
  for (const a of [null, undefined, 42, 'teks', [], { jalur: 5 }, { jalur: {} }, { jalur: ['a'] }, { jalur: 'x'.repeat(1000) }]) {
    assert.doesNotThrow(() => alat.jalankan('baca_berkas', a));
    assert.doesNotThrow(() => alat.jalankan('daftar_folder', a));
    assert.equal(alat.jalankan('baca_berkas', a).ok, false);
  }
  assert.deepEqual(alat.jalankan('hapus_semua', {}), { ok: false, teks: 'Alat tidak dikenal.', ringkas: 'Alat tidak dikenal' });
});

test('ringkas panggilan tidak memuat karakter kontrol dan dipotong; definisi alat sah', (t) => {
  const { alat } = siapkan(t);
  assert.equal(alat.ringkasPanggilan('baca_berkas', { jalur: 'catatan/rapat.md' }), 'Membaca catatan/rapat.md');
  assert.equal(alat.ringkasPanggilan('daftar_folder', {}), 'Melihat folder .');
  assert.ok(alat.ringkasPanggilan('baca_berkas', { jalur: 'a\nb\u0000c'.padEnd(500, 'z') }).length < 100);
  assert.ok(!/[\u0000-\u001f]/.test(alat.ringkasPanggilan('baca_berkas', { jalur: 'a\nb' })));
  assert.deepEqual(alat.definisi.map((d) => d.function.name), ['daftar_folder', 'baca_berkas']);
});

test('folder kerja yang tidak ada ditolak sejak awal', () => {
  assert.throws(() => buatAlatBerkas({ akar: join(tmpdir(), 'atz-tidak-ada-' + Date.now()) }));
});
