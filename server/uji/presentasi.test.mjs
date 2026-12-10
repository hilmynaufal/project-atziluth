// Presentasi PDF: HP (kendali) membuka dan menavigasi, layar laptop (lihat) hanya menerima peristiwa dan isi PDF.
import { presentasiUntuk } from '@atziluth/bersama/reducer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { daftarPdf, namaPdfSah, periksaPdf } from '../src/presentasi.js';
import { daftar, kirimJson, llmPalsu, nyalakan, sambung, tungguSampai } from './bantu.mjs';

/** PDF minimal sah dengan n halaman. */
export function buatPdf(n) {
  const objs = []; const kids = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  for (let i = 0; i < n; i++) kids.push(`${3 + i * 2} 0 R`);
  objs[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${n} >>`;
  for (let i = 0; i < n; i++) {
    const p = 3 + i * 2, c = p + 1; const s = `BT /F1 48 Tf 100 400 Td (Halaman ${i + 1}) Tj ET`;
    objs[p] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${c} 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>`;
    objs[c] = `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  }
  let out = '%PDF-1.4\n'; const off = [];
  for (let i = 1; i < objs.length; i++) { off[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const x = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + off.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const jawab = () => ({ teks: 'x', pemakaian: null, panggilan: [] });

function folderUji(t) {
  const f = mkdtempSync(join(tmpdir(), 'atz-pres-'));
  t.after(() => rmSync(f, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  writeFileSync(join(f, 'rapat.pdf'), buatPdf(3));
  writeFileSync(join(f, 'Laporan 2026 (final).pdf'), buatPdf(1));
  writeFileSync(join(f, 'palsu.pdf'), 'ini bukan pdf');
  writeFileSync(join(f, 'catatan.txt'), 'x');
  mkdirSync(join(f, 'folder.pdf'));
  return f;
}
const get = (s, jalur, token) => fetch(s.url(jalur), { headers: token ? { Authorization: `Bearer ${token}` } : {} });

test('daftarPdf hanya memuat berkas .pdf biasa; namaPdfSah menolak jalur dan nama aneh', (t) => {
  const f = folderUji(t);
  assert.deepEqual(daftarPdf(f).map((b) => b.nama), ['Laporan 2026 (final).pdf', 'palsu.pdf', 'rapat.pdf']);
  assert.deepEqual(daftarPdf(join(f, 'tidak-ada')), []);
  for (const n of ['../x.pdf', 'a/b.pdf', 'a\\b.pdf', '.rahasia.pdf', 'x.txt', '', 'a..b.pdf', 'x.pdf\0', 5, null]) assert.equal(namaPdfSah(n), false, String(n));
  assert.equal(namaPdfSah('rapat.pdf'), true);
});

test('periksaPdf: menghitung halaman, menolak bukan-PDF, tautan simbolik, dan jalur', async (t) => {
  const f = folderUji(t);
  assert.deepEqual(await periksaPdf(f, 'rapat.pdf'), { ok: true, jalur: join(f, 'rapat.pdf'), total: 3 });
  assert.equal((await periksaPdf(f, 'palsu.pdf')).ok, false);
  assert.equal((await periksaPdf(f, 'tidak-ada.pdf')).ok, false);
  assert.equal((await periksaPdf(f, '../rapat.pdf')).ok, false);
  assert.equal((await periksaPdf(f, 'folder.pdf')).ok, false);
  try { symlinkSync(join(f, 'rapat.pdf'), join(f, 'tautan.pdf')); assert.equal((await periksaPdf(f, 'tautan.pdf')).ok, false); } catch { /* tautan simbolik tidak diizinkan di sistem ini */ }
});

test('alur presentasi: daftar, buka, navigasi dengan batas, tutup; peristiwa dan keadaan konsisten', async (t) => {
  const f = folderUji(t);
  const s = await nyalakan(t, { llm: llmPalsu(jawab), folderPresentasi: f });
  const hp = daftar(s).token;
  const dl = await (await get(s, '/presentasi', hp)).json();
  assert.deepEqual(dl.berkas.map((b) => b.nama), ['Laporan 2026 (final).pdf', 'palsu.pdf', 'rapat.pdf']);
  assert.equal(dl.aktif, null);

  assert.equal((await kirimJson(s, '/presentasi/halaman', hp, { arah: 'maju' })).status, 409, 'belum ada presentasi');
  assert.equal((await kirimJson(s, '/presentasi/buka', hp, { berkas: 'palsu.pdf' })).status, 404);
  assert.equal((await kirimJson(s, '/presentasi/buka', hp, { berkas: '../rapat.pdf' })).status, 404);
  assert.equal((await kirimJson(s, '/presentasi/buka', hp, {})).status, 400);

  const b = await kirimJson(s, '/presentasi/buka', hp, { berkas: 'rapat.pdf' });
  assert.equal(b.status, 200);
  assert.deepEqual(presentasiUntuk(s.keadaan()), { berkas: 'rapat.pdf', halaman: 1, total: 3, jenis: 'pdf' });

  const hal = async (badan) => (await (await kirimJson(s, '/presentasi/halaman', hp, badan)).json()).halaman;
  assert.equal(await hal({ arah: 'mundur' }), 1, 'tidak lewat awal');
  assert.equal(await hal({ arah: 'maju' }), 2);
  assert.equal(await hal({ arah: 'maju' }), 3);
  assert.equal(await hal({ arah: 'maju' }), 3, 'tidak lewat akhir');
  assert.equal(await hal({ halaman: 1 }), 1);
  assert.equal(await hal({ halaman: 99 }), 3, 'loncat melewati akhir dijepit');
  assert.equal((await kirimJson(s, '/presentasi/halaman', hp, { halaman: 0 })).status, 400);
  assert.equal((await kirimJson(s, '/presentasi/halaman', hp, { arah: 'samping' })).status, 400);
  assert.deepEqual(presentasiUntuk(s.keadaan()), { berkas: 'rapat.pdf', halaman: 3, total: 3, jenis: 'pdf' });
  // Tidak ada peristiwa untuk gerakan yang tidak mengubah halaman.
  const jenis = s.penyimpanan.sejak(0).filter((p) => p.jenis.startsWith('presentasi.')).map((p) => `${p.jenis}:${p.data.halaman ?? ''}`);
  assert.deepEqual(jenis, ['presentasi.buka:1', 'presentasi.halaman:2', 'presentasi.halaman:3', 'presentasi.halaman:1', 'presentasi.halaman:3']);

  assert.equal((await kirimJson(s, '/presentasi/tutup', hp)).status, 200);
  assert.equal(presentasiUntuk(s.keadaan()), null);
  assert.equal((await get(s, '/presentasi/berkas', hp)).status, 404);
});

test('layar laptop (lihat): menerima peristiwa dan PDF, tidak bisa mengendalikan; tanpa token ditolak', async (t) => {
  const f = folderUji(t);
  const s = await nyalakan(t, { llm: llmPalsu(jawab), folderPresentasi: f });
  const hp = daftar(s).token, tv = daftar(s, 'lihat', 'Laptop').token;
  const layar = sambung(t, s, tv); await layar.tunggu(1);
  await kirimJson(s, '/presentasi/buka', hp, { berkas: 'rapat.pdf' });
  await kirimJson(s, '/presentasi/halaman', hp, { arah: 'maju' });
  await tungguSampai(() => layar.pesan.some((p) => p.jenis === 'presentasi.halaman'));
  assert.deepEqual(layar.pesan.find((p) => p.jenis === 'presentasi.buka').data, { berkas: 'rapat.pdf', halaman: 1, total: 3, jenis: 'pdf' });

  for (const [jalur, badan] of [['/presentasi/buka', { berkas: 'rapat.pdf' }], ['/presentasi/halaman', { arah: 'maju' }], ['/presentasi/tutup', undefined]]) {
    assert.equal((await kirimJson(s, jalur, tv, badan)).status, 403, jalur);
  }
  assert.equal((await get(s, '/presentasi', tv)).status, 403);
  const r = await get(s, '/presentasi/berkas', tv);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'application/pdf');
  assert.match(r.headers.get('cache-control'), /no-store/);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), buatPdf(3));
  assert.equal((await get(s, '/presentasi/berkas')).status, 401);
});

test('mode privat: layar laptop tidak menerima nama berkas presentasi, baik lewat peristiwa maupun snapshot', async (t) => {
  const f = folderUji(t);
  const s = await nyalakan(t, { llm: llmPalsu(jawab), folderPresentasi: f });
  const hp = daftar(s).token, tv = daftar(s, 'lihat', 'Laptop').token;
  await kirimJson(s, '/privat', hp, { nyala: true });
  const layar = sambung(t, s, tv); await layar.tunggu(1);
  await kirimJson(s, '/presentasi/buka', hp, { berkas: 'rapat.pdf' });
  await tungguSampai(() => layar.pesan.some((p) => p.jenis === 'presentasi.buka'));
  const lagi = sambung(t, s, tv); await lagi.tunggu(1);
  assert.ok(!JSON.stringify(layar.pesan).includes('rapat'), 'peristiwa');
  assert.ok(!JSON.stringify(lagi.pesan).includes('rapat'), 'snapshot');
  assert.equal(lagi.pesan[0].data.keadaan.presentasi.total, 3);
});

test('tanpa folder presentasi: rute mengembalikan 503, dan perangkat tanpa token 401', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(jawab) });
  const hp = daftar(s).token;
  assert.equal((await get(s, '/presentasi', hp)).status, 503);
  assert.equal((await kirimJson(s, '/presentasi/buka', hp, { berkas: 'a.pdf' })).status, 503);
  assert.equal((await get(s, '/presentasi')).status, 401);
});

// ---- Presentasi dari alamat web ----
import { periksaUrl } from '../src/presentasi.js';

const publik = async () => true;

test('periksaUrl: hanya https publik; fragmen dipertahankan; DNS non-publik ditolak', async () => {
  const ok = await periksaUrl('https://docs.contoh.org/presentation/d/abc/pub?start=false#slide=id.p2', publik);
  assert.deepEqual(ok, { ok: true, url: 'https://docs.contoh.org/presentation/d/abc/pub?start=false#slide=id.p2', host: 'docs.contoh.org' });
  for (const u of ['http://contoh.org/', 'https://localhost/', 'https://127.0.0.1/', 'https://192.168.1.5/x', 'https://user:pw@contoh.org/', 'https://contoh.org:8443/', 'ftp://contoh.org/', 'javascript:alert(1)', 'file:///C:/x.pdf', 'https://nas.local/', '', 'bukan url', 5, null, 'https://contoh.org/a b'])
    assert.equal((await periksaUrl(u, publik)).ok, false, String(u));
  assert.equal((await periksaUrl('https://contoh.org/', async () => false)).ok, false);
  assert.equal((await periksaUrl('https://contoh.org/' + 'a'.repeat(2000), publik)).ok, false);
});

test('presentasi URL: buka, tombol bernomor naik, halaman ditolak, berkas 404, tutup; layar lihat menerima tapi tidak mengendalikan', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(jawab), folderPresentasi: folderUji(t), hostPublikPresentasi: publik });
  const hp = daftar(s).token, tv = daftar(s, 'lihat', 'Laptop').token;
  const layar = sambung(t, s, tv); await layar.tunggu(1);

  assert.equal((await kirimJson(s, '/presentasi/tombol', hp, { tombol: 'ArrowRight' })).status, 409, 'belum ada presentasi');
  assert.equal((await kirimJson(s, '/presentasi/url', hp, { url: 'http://contoh.org/' })).status, 400);
  assert.equal((await kirimJson(s, '/presentasi/url', hp, { url: 'https://localhost/' })).status, 400);
  assert.equal((await kirimJson(s, '/presentasi/url', hp, {})).status, 400);
  assert.equal((await kirimJson(s, '/presentasi/url', tv, { url: 'https://contoh.org/' })).status, 403);

  const r = await kirimJson(s, '/presentasi/url', hp, { url: 'https://slides.contoh.org/deck#/1' });
  assert.equal(r.status, 200);
  assert.deepEqual(presentasiUntuk(s.keadaan()), { berkas: 'slides.contoh.org', halaman: 1, total: 1, jenis: 'url', url: 'https://slides.contoh.org/deck#/1' });

  assert.equal((await kirimJson(s, '/presentasi/halaman', hp, { arah: 'maju' })).status, 409, 'url tidak punya halaman');
  assert.equal((await get(s, '/presentasi/berkas', hp)).status, 404);

  for (const tombol of ['ArrowRight', 'ArrowRight', 'PageDown']) assert.equal((await kirimJson(s, '/presentasi/tombol', hp, { tombol })).status, 200);
  assert.deepEqual({ n: presentasiUntuk(s.keadaan()).perintah.n, tombol: presentasiUntuk(s.keadaan()).perintah.tombol }, { n: 3, tombol: 'PageDown' });
  for (const tombol of ['Enter', 'F12', 'Control+w', 'Escape', '', 5]) assert.equal((await kirimJson(s, '/presentasi/tombol', hp, { tombol })).status, 400, String(tombol));
  assert.equal((await kirimJson(s, '/presentasi/tombol', tv, { tombol: 'ArrowRight' })).status, 403);

  await tungguSampai(() => layar.pesan.filter((p) => p.jenis === 'presentasi.tombol').length === 3);
  assert.equal(layar.pesan.find((p) => p.jenis === 'presentasi.buka').data.url, 'https://slides.contoh.org/deck#/1');

  // Snapshot untuk klien baru memuat nomor perintah terakhir, jadi klien menandainya "sudah ditangani" tanpa mengulang tombol lama.
  const lagi = sambung(t, s, tv); await lagi.tunggu(1);
  assert.equal(lagi.pesan[0].data.keadaan.presentasi.perintah.n, 3);

  assert.equal((await kirimJson(s, '/presentasi/tutup', hp)).status, 200);
  assert.equal(presentasiUntuk(s.keadaan()), null);
  assert.equal((await kirimJson(s, '/presentasi/tombol', hp, { tombol: 'ArrowRight' })).status, 409);
});

test('berpindah dari PDF ke URL dan sebaliknya mengganti presentasi; mode privat menyamarkan nama tetapi url tetap sampai ke klien desktop', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(jawab), folderPresentasi: folderUji(t), hostPublikPresentasi: publik });
  const hp = daftar(s).token, tv = daftar(s, 'lihat', 'Laptop').token;
  await kirimJson(s, '/privat', hp, { nyala: true });
  const layar = sambung(t, s, tv); await layar.tunggu(1);
  await kirimJson(s, '/presentasi/buka', hp, { berkas: 'rapat.pdf' });
  assert.equal((await get(s, '/presentasi/berkas', hp)).status, 200);
  await kirimJson(s, '/presentasi/url', hp, { url: 'https://slides.contoh.org/deck' });
  assert.equal((await get(s, '/presentasi/berkas', hp)).status, 404, 'PDF lama tidak lagi disajikan');
  assert.equal(presentasiUntuk(s.keadaan()).jenis, 'url');
  await tungguSampai(() => layar.pesan.filter((p) => p.jenis === 'presentasi.buka').length === 2);
  const buka = layar.pesan.filter((p) => p.jenis === 'presentasi.buka');
  assert.deepEqual(buka.map((p) => p.data.berkas), ['Presentasi', 'Presentasi']);
  assert.equal(buka[1].data.url, 'https://slides.contoh.org/deck');
  assert.ok(!JSON.stringify(layar.pesan).includes('rapat'));
  await kirimJson(s, '/presentasi/buka', hp, { berkas: 'rapat.pdf' });
  assert.equal(presentasiUntuk(s.keadaan()).jenis, 'pdf');
  assert.equal(presentasiUntuk(s.keadaan()).url, undefined);
  assert.equal((await get(s, '/presentasi/berkas', hp)).status, 200);
});

test('penunjuk: hanya untuk presentasi url, hanya ke layar lihat, tidak disimpan, bentuk dan batas divalidasi', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(jawab), folderPresentasi: folderUji(t), hostPublikPresentasi: publik });
  const hp = daftar(s).token, tv = daftar(s, 'lihat', 'Laptop').token, hp2 = daftar(s, 'kendali', 'hp2').token;
  const layar = sambung(t, s, tv); await layar.tunggu(1);
  const hpWs = sambung(t, s, hp2); await hpWs.tunggu(1);
  assert.equal((await kirimJson(s, '/presentasi/penunjuk', hp, { aksi: 'klik' })).status, 409, 'belum ada presentasi');
  await kirimJson(s, '/presentasi/buka', hp, { berkas: 'rapat.pdf' });
  assert.equal((await kirimJson(s, '/presentasi/penunjuk', hp, { aksi: 'klik' })).status, 409, 'PDF tidak punya penunjuk');
  await kirimJson(s, '/presentasi/url', hp, { url: 'https://slides.contoh.org/deck' });
  assert.equal((await kirimJson(s, '/presentasi/penunjuk', tv, { aksi: 'klik' })).status, 403);
  for (const x of [{}, { aksi: 'tarik' }, { aksi: 'gerak', dx: 5, dy: 0 }, { aksi: 'gerak', dx: 'a', dy: 0 }, { aksi: 'gulir', dy: 99999 }, { aksi: 'gerak', dx: 0.1 }])
    assert.equal((await kirimJson(s, '/presentasi/penunjuk', hp, x)).status, 400, JSON.stringify(x));
  const seqSebelum = s.penyimpanan.sejak(0).length;
  const r = await kirimJson(s, '/presentasi/penunjuk', hp, { aksi: 'gerak', dx: 0.05, dy: -0.02 });
  assert.deepEqual(await r.json(), { ok: true, terkirim: 1 });
  await kirimJson(s, '/presentasi/penunjuk', hp, { aksi: 'klik' });
  await kirimJson(s, '/presentasi/penunjuk', hp, { aksi: 'gulir', dy: 120 });
  await tungguSampai(() => layar.pesan.filter((p) => p.jenis === 'presentasi.penunjuk').length === 3);
  const m = layar.pesan.filter((p) => p.jenis === 'presentasi.penunjuk');
  assert.deepEqual(m.map((p) => p.data.aksi), ['gerak', 'klik', 'gulir']);
  assert.ok(m.every((p) => p.seq === undefined), 'tidak punya seq');
  assert.equal(s.penyimpanan.sejak(0).length, seqSebelum, 'tidak disimpan');
  assert.ok(!hpWs.pesan.some((p) => p.jenis === 'presentasi.penunjuk'), 'HP lain tidak menerima');
});
