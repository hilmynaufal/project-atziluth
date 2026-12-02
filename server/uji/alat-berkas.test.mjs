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
  assert.deepEqual(alat.definisi.map((d) => d.function.name), ['daftar_folder', 'baca_berkas', 'tulis_berkas', 'hapus_berkas']);
  assert.equal(alat.ringkasPanggilan('tulis_berkas', { jalur: 'a/b.md' }), 'Menulis a/b.md');
});

test('folder kerja yang tidak ada ditolak sejak awal', () => {
  assert.throws(() => buatAlatBerkas({ akar: join(tmpdir(), 'atz-tidak-ada-' + Date.now()) }));
});

// ---------- Menulis (butuh persetujuan) ----------
import { existsSync, readFileSync, readdirSync, rmdirSync } from 'node:fs';

const rencana = (a, jalur, isi = 'isi baru') => a.rencana('tulis_berkas', { jalur, isi });

test('menulis berkas baru: rencana tidak menyentuh disk, terapkan baru menulis', (t) => {
  const { alat, akar } = siapkan(t);
  const r = rencana(alat, 'catatan/baru.md', 'halo');
  assert.equal(r.ok, true);
  assert.equal(r.izin.risiko, 'sedang');
  assert.equal(r.izin.judul, 'Membuat catatan/baru.md?');
  assert.match(r.izin.rinci, /^catatan\/baru\.md · berkas baru · isi 4 B$/);
  assert.equal(r.izin.pratinjau, 'halo');
  assert.equal(existsSync(join(akar, 'catatan', 'baru.md')), false, 'belum boleh ada sebelum disetujui');
  const h = r.terapkan();
  assert.deepEqual(h, { ok: true, teks: 'Berkas ditulis: catatan/baru.md (4 B).', ringkas: 'dibuat (4 B)' });
  assert.equal(readFileSync(join(akar, 'catatan', 'baru.md'), 'utf8'), 'halo');
});

test('menulis membuat folder bersarang di dalam folder kerja', (t) => {
  const { alat, akar } = siapkan(t);
  assert.equal(rencana(alat, 'a/b/c.md', 'x').terapkan().ok, true);
  assert.equal(readFileSync(join(akar, 'a', 'b', 'c.md'), 'utf8'), 'x');
  assert.equal(rencana(alat, 'catatan/../d.md', 'y').izin.judul, 'Membuat d.md?', 'jalur dinormalkan');
});

test('menimpa berkas: risiko tinggi, tidak meninggalkan berkas sementara', (t) => {
  const { alat, akar } = siapkan(t);
  const r = rencana(alat, 'halo.txt', 'BARU');
  assert.equal(r.izin.risiko, 'tinggi');
  assert.match(r.izin.rinci, /menimpa berkas 20 B/);
  assert.ok(readFileSync(join(akar, "halo.txt"), "utf8").startsWith("Halo dunia"), "belum berubah sebelum disetujui");
  assert.equal(r.terapkan().ringkas, 'ditimpa (4 B)');
  assert.equal(readFileSync(join(akar, 'halo.txt'), 'utf8'), 'BARU');
  assert.ok(!readdirSync(akar).some((n) => n.endsWith('.tmp')), 'berkas sementara dibersihkan');
});

test('isi yang tidak terlihat utuh di pratinjau dianggap risiko tinggi dan ditandai dipotong', (t) => {
  const { alat } = siapkan(t);
  const r = rencana(alat, 'panjang.md', 'x'.repeat(5000));
  assert.equal(r.izin.risiko, 'tinggi');
  assert.match(r.izin.pratinjau, /dipotong; total 5000 karakter/);
  assert.ok(r.izin.pratinjau.length < 3100);
});

test('jalankan() langsung tidak pernah menulis: harus lewat rencana dan persetujuan', (t) => {
  const { alat, akar } = siapkan(t);
  const h = alat.jalankan('tulis_berkas', { jalur: 'langsung.md', isi: 'x' });
  assert.equal(h.ok, false);
  assert.equal(existsSync(join(akar, 'langsung.md')), false);
  assert.equal(alat.perluIzin('tulis_berkas'), true);
  assert.equal(alat.perluIzin('baca_berkas'), false);
});

test('penulisan ke luar folder kerja, berkas sensitif, dan berkas yang bisa dijalankan ditolak sejak rencana', (t) => {
  const { alat, akar, dasar } = siapkan(t);
  symlinkSync(join(dasar, 'luar'), join(akar, 'tautan-luar'), 'junction');
  const serangan = [
    '../keluar.txt', '..\\keluar.txt', 'catatan/../../keluar.txt', join(dasar, 'keluar.txt'), 'C:\\keluar.txt', '\\\\srv\\s\\x.txt',
    'halo.txt:ads', 'con', 'NUL.txt', 'x.txt.', '', '.', 'tautan-luar/baru.txt', 'tautan-luar',
    '.env', '.ENV', 'catatan/.env', '.git/config', 'kunci.pem', 'sub/id_rsa', 'data.db',
    'jahat.exe', 'a/jahat.BAT', 'x.ps1', 'x.lnk', 'x.dll', 'x.vbs', 'x.reg',
  ];
  for (const j of serangan) {
    const r = rencana(alat, j);
    assert.equal(r.ok, false, `harus ditolak: ${JSON.stringify(j)}`);
    assert.ok(!r.hasil.teks.includes(dasar), 'tidak membocorkan jalur nyata');
  }
  assert.equal(existsSync(join(dasar, 'keluar.txt')), false);
  assert.equal(readFileSync(join(akar, '.env'), 'utf8'), 'OPENROUTER_API_KEY=sk-RAHASIA', '.env tidak tersentuh');
  assert.ok(!existsSync(join(dasar, 'luar', 'baru.txt')));
});

test('argumen tulis yang aneh, terlalu besar, atau memuat NUL ditolak', (t) => {
  const { alat } = siapkan(t, { maksTulis: 100 });
  for (const a of [null, undefined, 5, {}, { jalur: 'a.txt' }, { isi: 'x' }, { jalur: 5, isi: 'x' }, { jalur: 'a.txt', isi: 5 }, { jalur: 'a.txt', isi: 'x'.repeat(101) }, { jalur: 'a.txt', isi: 'a\u0000b' }]) {
    assert.equal(alat.rencana('tulis_berkas', a).ok, false, JSON.stringify(a)?.slice(0, 40));
  }
  assert.equal(alat.rencana('tulis_berkas', { jalur: 'a.txt', isi: 'x'.repeat(100) }).ok, true, 'tepat di batas boleh');
  assert.equal(rencana(alat, 'biner.dat').ok, false, 'tidak menimpa berkas biner');
  assert.equal(rencana(alat, 'catatan').ok, false, 'tidak menimpa folder');
  assert.equal(rencana(alat, 'halo.txt/di-dalam.txt').ok, false, 'bagian jalur yang berupa berkas bukan folder');
});

test('keadaan berubah antara rencana dan penulisan: ditolak, tidak menimpa apa pun', (t) => {
  const { alat, akar, dasar } = siapkan(t);

  // 1. Berkas baru ternyata sudah dibuat orang lain setelah rencana.
  const r1 = rencana(alat, 'balapan.md', 'dari agen');
  writeFileSync(join(akar, 'balapan.md'), 'MILIK-ORANG-LAIN');
  assert.equal(r1.terapkan().ok, false);
  assert.equal(readFileSync(join(akar, 'balapan.md'), 'utf8'), 'MILIK-ORANG-LAIN');

  // 2. Folder tujuan diganti junction ke luar folder kerja setelah rencana.
  mkdirSync(join(akar, 'tujuan'));
  const r2 = rencana(alat, 'tujuan/baru.md', 'bocor');
  rmdirSync(join(akar, 'tujuan'));
  symlinkSync(join(dasar, 'luar'), join(akar, 'tujuan'), 'junction');
  assert.equal(r2.terapkan().ok, false);
  assert.ok(!existsSync(join(dasar, 'luar', 'baru.md')));
});

test('tanpa izin tulis (bolehTulis=false): alat tulis tidak ditawarkan dan tidak ada', (t) => {
  const { alat, akar } = siapkan(t, { bolehTulis: false });
  assert.deepEqual(alat.definisi.map((d) => d.function.name), ['daftar_folder', 'baca_berkas']);
  assert.equal(alat.perluIzin('tulis_berkas'), false);
  assert.equal(rencana(alat, 'x.md').ok, false);
  assert.equal(existsSync(join(akar, 'x.md')), false);
  const dengan = siapkan(t).alat;
  assert.deepEqual(dengan.definisi.map((d) => d.function.name), ['daftar_folder', 'baca_berkas', 'tulis_berkas', 'hapus_berkas']);
});

// ---------- Menghapus (dipindah ke .sampah, butuh persetujuan) ----------
const hapus = (a, jalur) => a.rencana('hapus_berkas', { jalur });

test('hapus: rencana tidak menyentuh disk; terapkan memindahkan ke .sampah, isi utuh', (t) => {
  const { alat, akar } = siapkan(t);
  const r = hapus(alat, 'catatan/rapat.md');
  assert.equal(r.ok, true);
  assert.equal(r.izin.risiko, 'sedang');
  assert.equal(r.izin.judul, 'Memindahkan catatan/rapat.md ke sampah?');
  assert.match(r.izin.rinci, /sampah/);
  assert.match(r.izin.pratinjau, /putuskan anggaran/);
  assert.equal(existsSync(join(akar, 'catatan', 'rapat.md')), true, 'masih ada sebelum disetujui');
  assert.equal(existsSync(join(akar, '.sampah')), false);
  const h = r.terapkan();
  assert.equal(h.ok, true);
  assert.equal(existsSync(join(akar, 'catatan', 'rapat.md')), false);
  const isi = readdirSync(join(akar, '.sampah'));
  assert.equal(isi.length, 1);
  assert.match(isi[0], /^\d{8}-\d{6}-[0-9a-f]{4}-rapat\.md$/);
  assert.equal(readFileSync(join(akar, '.sampah', isi[0]), 'utf8'), '# Rapat\n- putuskan anggaran');
});

test('hapus: dua berkas bernama sama tidak saling menimpa di sampah', (t) => {
  const { alat, akar } = siapkan(t);
  assert.equal(hapus(alat, 'halo.txt').terapkan().ok, true);
  writeFileSync(join(akar, 'halo.txt'), 'versi dua');
  assert.equal(hapus(alat, 'halo.txt').terapkan().ok, true);
  assert.equal(readdirSync(join(akar, '.sampah')).length, 2);
});

test('hapus: tolak folder, isi sampah, jalur terlarang, di luar folder, tidak ada, dan argumen aneh', (t) => {
  const { alat, akar, dasar } = siapkan(t);
  hapus(alat, 'halo.txt').terapkan();
  const sampah = readdirSync(join(akar, '.sampah'))[0];
  for (const j of ['catatan', '.sampah/' + sampah, '.sampah', '.env', 'kunci.pem', '../rahasia.txt', '..\rahasia.txt', 'C:\Windows\win.ini', '/etc/passwd', '', 'tidak-ada.txt', 'catatan/../../rahasia.txt', 'NUL', 'x\u0000y']) {
    const r = hapus(alat, j);
    assert.equal(r.ok, false, `harus ditolak: ${JSON.stringify(j)}`);
  }
  assert.equal(hapus(alat, 'catatan').hasil.ringkas, 'Bukan berkas');
  assert.equal(alat.rencana('hapus_berkas', {}).ok, false);
  assert.equal(alat.rencana('hapus_berkas', null).ok, false);
  assert.equal(alat.rencana('hapus_berkas', { jalur: 5 }).ok, false);
  assert.equal(readFileSync(join(dasar, 'rahasia.txt'), 'utf8'), 'DI-LUAR-FOLDER-KERJA');
  assert.equal(readFileSync(join(akar, '.env'), 'utf8'), 'OPENROUTER_API_KEY=sk-RAHASIA');
  assert.equal(readdirSync(join(akar, '.sampah')).length, 1, 'isi sampah tidak berubah');
});

test('hapus: symlink ke luar folder kerja ditolak; berkas bukan teks pratinjaunya kosong tapi tetap bisa dipindah', (t) => {
  const { alat, akar, dasar } = siapkan(t);
  try { symlinkSync(join(dasar, 'rahasia.txt'), join(akar, 'tautan.txt')); assert.equal(hapus(alat, 'tautan.txt').ok, false); } catch (e) { if (e?.code !== 'EPERM') throw e; }
  const r = hapus(alat, 'biner.dat');
  assert.equal(r.ok, true);
  assert.equal(r.izin.pratinjau, '(bukan teks atau kosong)');
});

test('hapus: berkas diganti folder atau dipindah antara rencana dan terapkan: ditolak', (t) => {
  const { alat, akar } = siapkan(t);
  const r = hapus(alat, 'halo.txt');
  rmSync(join(akar, 'halo.txt'));
  mkdirSync(join(akar, 'halo.txt'));
  assert.equal(r.terapkan().ok, false);
  assert.equal(existsSync(join(akar, '.sampah')), false);
});

test('hapus: jalankan langsung ditolak, dan dimatikan saat bolehTulis=false', (t) => {
  const { alat, akar } = siapkan(t);
  assert.equal(alat.jalankan('hapus_berkas', { jalur: 'halo.txt' }).ok, false);
  assert.equal(existsSync(join(akar, 'halo.txt')), true);
  assert.equal(alat.perluIzin('hapus_berkas'), true);
  assert.equal(alat.ringkasPanggilan('hapus_berkas', { jalur: 'a/b.md' }), 'Menghapus a/b.md');
  const baca = siapkan(t, { bolehTulis: false });
  assert.equal(baca.alat.perluIzin('hapus_berkas'), false);
  assert.equal(baca.alat.rencana('hapus_berkas', { jalur: 'halo.txt' }).ok, false);
  assert.ok(!baca.alat.definisi.some((d) => d.function.name === 'hapus_berkas'));
});
