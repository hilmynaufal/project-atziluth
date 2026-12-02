import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buatPemuatPersona, PERSONA_CADANGAN } from '../src/persona.js';

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'atziluth-persona-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return dir;
}

test('berkas dibaca dan dirapikan', (t) => {
  const jalur = join(folder(t), 'p.md');
  writeFileSync(jalur, '\n  Kamu Atziluth.  \n');
  assert.equal(buatPemuatPersona(jalur)(), 'Kamu Atziluth.');
});

test('berkas yang berubah dibaca ulang tanpa menyalakan ulang', (t) => {
  const jalur = join(folder(t), 'p.md');
  writeFileSync(jalur, 'versi satu');
  const ambil = buatPemuatPersona(jalur);
  assert.equal(ambil(), 'versi satu');
  writeFileSync(jalur, 'versi dua');
  utimesSync(jalur, new Date(), new Date(Date.now() + 5000)); // pastikan waktu ubah berbeda
  assert.equal(ambil(), 'versi dua');
});

test('berkas hilang atau kosong memakai persona cadangan', (t) => {
  const dir = folder(t);
  assert.equal(buatPemuatPersona(join(dir, 'tidak-ada.md'))(), PERSONA_CADANGAN);
  const kosong = join(dir, 'kosong.md');
  writeFileSync(kosong, '  \n ');
  assert.equal(buatPemuatPersona(kosong)(), PERSONA_CADANGAN);
});

test('berkas yang dihapus setelah dibaca kembali ke cadangan', (t) => {
  const jalur = join(folder(t), 'p.md');
  writeFileSync(jalur, 'ada');
  const ambil = buatPemuatPersona(jalur, 'cadangan khusus');
  assert.equal(ambil(), 'ada');
  rmSync(jalur);
  assert.equal(ambil(), 'cadangan khusus');
});

test('persona bawaan proyek ada dan memuat batas jujur tentang ketiadaan alat', async () => {
  const { BERKAS_PERSONA } = await import('../src/konfigurasi.js');
  const teks = buatPemuatPersona(BERKAS_PERSONA)();
  assert.notEqual(teks, PERSONA_CADANGAN, 'persona/atziluth.md tidak terbaca');
  assert.match(teks, /Atziluth/);
  assert.match(teks, /belum punya alat/i);
});
