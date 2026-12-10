// Alat presentasi Assiah: butuh izin di HP, memakai validasi yang sama dengan REST, dan hanya jalan bila layar laptop tersambung.
import { presentasiUntuk } from '@atziluth/bersama/reducer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buatAssiah } from '../src/assiah.js';
import { daftar, kirimJson, llmPalsu, nyalakan, sambung, tungguSampai } from './bantu.mjs';
import { buatPdf } from './presentasi.test.mjs';

const PERSONA = resolve(fileURLToPath(new URL('../../persona/assiah.md', import.meta.url)));
const panggil = (...p) => ({ teks: '', pemakaian: null, panggilan: p.map(([nama, argumen], i) => ({ id: `c${i}`, nama, argumenMentah: JSON.stringify(argumen) })) });
const jawab = (teks) => ({ teks, pemakaian: null, panggilan: [] });
const berakhir = (s) => tungguSampai(() => ['selesai', 'galat', 'berhenti'].includes(s.keadaan().mode), 3000, 'tugas tidak berakhir');
const publik = async (h) => h.endsWith('contoh.org');

async function siapkan(t, perilaku, { layar = true } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'atz-ap-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  writeFileSync(join(folder, 'rapat.pdf'), buatPdf(3));
  const assiah = buatAssiah({ berkasPersona: PERSONA, folderTangkapan: folder, luncurkan: async () => ({}) });
  const llm = llmPalsu(perilaku);
  const s = await nyalakan(t, { llm, assiah, folderTangkapan: folder, folderPresentasi: folder, hostPublikPresentasi: publik, masaIzinMs: 5000 });
  const kendali = daftar(s, 'kendali', 'hp').token;
  if (layar) { const l = sambung(t, s, daftar(s, 'lihat', 'layar').token); await l.tunggu(1); }
  return { s, llm, kendali };
}
const mulai = (s, token) => kirimJson(s, '/perintah', token, { teks: 'presentasikan', asisten: 'ass' });
async function setujui(s, token, keputusan = 'ya') {
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin tidak diminta');
  const iz = s.keadaan().izin[0];
  await kirimJson(s, `/izin/${iz.izinId}`, token, { keputusan });
  return iz;
}

test('presentasikan url: izin dulu, setelah ya presentasi terbuka; tombol dan tutup tanpa izin tambahan', async (t) => {
  const { s, kendali } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['presentasikan', { url: 'https://slides.contoh.org/deck#/1' }]) : n === 2 ? panggil(['tombol_presentasi', { tombol: 'ArrowRight' }]) : n === 3 ? panggil(['tutup_presentasi', {}]) : jawab('Selesai.')));
  assert.equal((await mulai(s, kendali)).status, 202);
  const iz = await setujui(s, kendali);
  assert.equal(iz.judul, 'Tampilkan slides.contoh.org layar penuh di laptop?');
  await berakhir(s);
  const jenis = s.penyimpanan.sejak(0).map((p) => p.jenis);
  assert.ok(jenis.includes('presentasi.buka') && jenis.includes('presentasi.tombol') && jenis.includes('presentasi.tutup'));
  assert.ok(jenis.indexOf('izin.minta') < jenis.indexOf('presentasi.buka'));
  assert.equal(presentasiUntuk(s.keadaan()), null);
});

test('presentasikan ditolak pengguna: tidak ada presentasi; url non-publik ditolak walau disetujui; pdf tak ada menyebut daftar', async (t) => {
  const llm = (_a, n) => {
    if (n === 1) return panggil(['presentasikan', { url: 'https://slides.contoh.org/' }]);
    return jawab('x');
  };
  const a = await siapkan(t, llm);
  await mulai(a.s, a.kendali); await setujui(a.s, a.kendali, 'tidak'); await berakhir(a.s);
  assert.equal(presentasiUntuk(a.s.keadaan()), null);
  assert.ok(!a.s.penyimpanan.sejak(0).some((p) => p.jenis === 'presentasi.buka'));

  const b = await siapkan(t, (_x, n) => (n === 1 ? panggil(['presentasikan', { url: 'https://dalam.lokal.test/' }]) : jawab('x')));
  await mulai(b.s, b.kendali); await setujui(b.s, b.kendali); await berakhir(b.s);
  assert.equal(presentasiUntuk(b.s.keadaan()), null, 'host non-publik tidak boleh dibuka');

  const c = await siapkan(t, (_x, n) => (n === 1 ? panggil(['presentasikan', { berkas: 'hilang.pdf' }]) : jawab('x')));
  await mulai(c.s, c.kendali); await setujui(c.s, c.kendali); await berakhir(c.s);
  assert.equal(presentasiUntuk(c.s.keadaan()), null);
  const hasilAlat = c.s.penyimpanan.sejak(0).filter((p) => p.jenis === 'alat.hasil');
  assert.equal(hasilAlat[0].data.ok, false);
});

test('presentasikan pdf dan halaman_presentasi; argumen kosong atau ganda ditolak tanpa izin', async (t) => {
  const { s, llm, kendali } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['presentasikan', {}]) : n === 2 ? panggil(['presentasikan', { url: 'https://a.contoh.org/', berkas: 'rapat.pdf' }]) : n === 3 ? panggil(['presentasikan', { berkas: 'rapat.pdf' }]) : n === 4 ? panggil(['halaman_presentasi', { halaman: 99 }]) : jawab('ok')));
  await mulai(s, kendali);
  await setujui(s, kendali);
  await berakhir(s);
  assert.equal(presentasiUntuk(s.keadaan()).jenis, 'pdf');
  assert.equal(presentasiUntuk(s.keadaan()).halaman, 3, 'dibatasi ke halaman terakhir');
  assert.match(llm.panggilan[1].pesan.at(-1).content, /tepat satu/);
});

test('tanpa layar laptop tersambung: ditolak dengan penjelasan, tidak ada peristiwa presentasi', async (t) => {
  const { s, llm, kendali } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['presentasikan', { url: 'https://a.contoh.org/' }]) : jawab('x')), { layar: false });
  await mulai(s, kendali); await setujui(s, kendali); await berakhir(s);
  assert.ok(!s.penyimpanan.sejak(0).some((p) => p.jenis === 'presentasi.buka'));
  assert.match(llm.panggilan[1].pesan.at(-1).content, /tidak tersambung/);
});

test('tombol_presentasi: ditolak bila tombol di luar daftar atau tidak ada presentasi url', async (t) => {
  const { s, llm, kendali } = await siapkan(t, (_a, n) => (n === 1 ? panggil(['tombol_presentasi', { tombol: 'Enter' }]) : n === 2 ? panggil(['tombol_presentasi', { tombol: 'ArrowRight' }]) : jawab('x')));
  await mulai(s, kendali); await berakhir(s);
  assert.match(llm.panggilan[1].pesan.at(-1).content, /tidak diizinkan/);
  assert.match(llm.panggilan[2].pesan.at(-1).content, /Tidak ada presentasi/);
  assert.ok(!s.penyimpanan.sejak(0).some((p) => p.jenis === 'presentasi.tombol'));
});
