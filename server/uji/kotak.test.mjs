// Kotak: tukar berkas dan clipboard antara HP (kendali) dan laptop. Keamanan nama, ukuran, dan lingkup diuji di sini.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bersihkanNama, namaKotakSah, simpanKotak, daftarKotak } from '../src/kotak.js';
import { nyalakan, daftar, auth, kirimJson, sambung, tungguSampai } from './bantu.mjs';

const baru = (t) => { const f = mkdtempSync(join(tmpdir(), 'atz-kotak-')); t.after(() => rmSync(f, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })); return f; };
const unggah = (s, token, nama, isi, tipe = 'application/octet-stream') => fetch(s.url('/kotak'), { method: 'POST', headers: { ...(token ? auth(token) : {}), 'content-type': tipe, 'x-nama-berkas': encodeURIComponent(nama) }, body: isi });

test('nama: jalur dibuang, karakter aneh diganti, berkas yang bisa dijalankan ditolak', () => {
  assert.equal(bersihkanNama('..\\..\\Windows\\laporan.pdf'), 'laporan.pdf');
  assert.equal(bersihkanNama('a/b/c.txt'), 'c.txt');
  assert.equal(bersihkanNama('foto <1>.png'), 'foto _1_.png');
  for (const n of ['x.exe', 'x.BAT', 'x.ps1', 'x.js', 'CON', 'nul.txt', '.env', 'a..b', '', 'a.', 'x'.repeat(121)]) assert.equal(namaKotakSah(n), false, n);
  for (const n of ['laporan Q3 (final).pdf', 'catatan.txt', 'foto.jpg', 'tanpa-ekstensi']) assert.equal(namaKotakSah(n), true, n);
});

test('simpan: tidak menimpa (akhiran), menolak kosong dan terlalu besar', (t) => {
  const f = baru(t);
  assert.deepEqual(simpanKotak(f, 'a.txt', Buffer.from('1')), { ok: true, nama: 'a.txt' });
  assert.deepEqual(simpanKotak(f, 'a.txt', Buffer.from('2')), { ok: true, nama: 'a (2).txt' });
  assert.equal(readFileSync(join(f, 'a.txt'), 'utf8'), '1');
  assert.equal(simpanKotak(f, 'b.txt', Buffer.alloc(0)).ok, false);
  assert.equal(simpanKotak(f, 'c.exe', Buffer.from('x')).ok, false);
  assert.equal(simpanKotak(f, 'd.bin', Buffer.alloc(25 * 1024 * 1024 + 1)).ok, false);
  assert.deepEqual(daftarKotak(f).map((b) => b.nama).sort(), ['a (2).txt', 'a.txt']);
});

test('daftar mengabaikan tautan simbolik dan nama tidak sah', (t) => {
  const f = baru(t);
  writeFileSync(join(f, 'ok.txt'), 'x'); writeFileSync(join(f, '.rahasia'), 'x'); writeFileSync(join(f, 'bahaya.exe'), 'x');
  try { symlinkSync(join(f, 'ok.txt'), join(f, 'tautan.txt')); } catch { /* butuh hak di Windows; lewati */ }
  assert.deepEqual(daftarKotak(f).map((b) => b.nama), ['ok.txt']);
});

test('REST: unggah, daftar, unduh, hapus ke .sampah; hanya perangkat kendali', async (t) => {
  const f = baru(t);
  const s = await nyalakan(t, { folderKotak: f });
  const hp = daftar(s, 'kendali', 'hp').token, lihat = daftar(s, 'lihat', 'layar').token;
  assert.equal((await unggah(s, null, 'a.txt', 'isi')).status, 401);
  assert.equal((await unggah(s, lihat, 'a.txt', 'isi')).status, 403);
  const r = await unggah(s, hp, 'laporan ü.txt', 'halo dunia');
  assert.equal(r.status, 200); assert.equal((await r.json()).nama, 'laporan ü.txt');
  assert.equal((await unggah(s, hp, 'virus.exe', 'x')).status, 400);
  assert.equal((await unggah(s, hp, '', 'x')).status, 400);
  assert.equal((await unggah(s, hp, 'a.txt', JSON.stringify({ x: 1 }), 'application/json')).status, 415, 'bukan biner: ditolak');
  const dl = await (await fetch(s.url('/kotak'), { headers: auth(hp) })).json();
  assert.deepEqual(dl.berkas.map((b) => b.nama), ['laporan ü.txt']);
  assert.equal((await fetch(s.url('/kotak'), { headers: auth(lihat) })).status, 403);
  const u = await fetch(s.url('/kotak/' + encodeURIComponent('laporan ü.txt')), { headers: auth(hp) });
  assert.equal(u.status, 200); assert.equal(await u.text(), 'halo dunia'); assert.equal(u.headers.get('x-content-type-options'), 'nosniff');
  for (const j of ['..%2F..%2Fx', '.sampah', 'tidak-ada.txt']) assert.equal((await fetch(s.url('/kotak/' + j), { headers: auth(hp) })).status, 404, j);
  assert.equal((await kirimJson(s, '/kotak/' + encodeURIComponent('laporan ü.txt'), hp, undefined, 'DELETE')).status, 200);
  assert.ok(existsSync(join(f, '.sampah', 'laporan ü.txt')));
  assert.equal((await kirimJson(s, '/kotak/' + encodeURIComponent('laporan ü.txt'), hp, undefined, 'DELETE')).status, 404);
});

test('unggahan di atas batas ditolak server', async (t) => {
  const folder = baru(t);
  const s = await nyalakan(t, { folderKotak: folder });
  const hp = daftar(s).token;
  // Server boleh menjawab 413 atau memutus sambungan; yang penting berkas tidak tersimpan.
  const status = await unggah(s, hp, 'besar.bin', Buffer.alloc(25 * 1024 * 1024 + 1024)).then((r) => r.status, () => 'putus');
  assert.ok(status === 413 || status === 400 || status === 'putus', 'status ' + status);
  assert.deepEqual(daftarKotak(folder), []);
});

test('tanpa folder kotak: 503', async (t) => {
  const s = await nyalakan(t, {});
  const hp = daftar(s).token;
  assert.equal((await fetch(s.url('/kotak'), { headers: auth(hp) })).status, 503);
});

test('clipboard laptop: tulis dan baca lewat layar lihat; tanpa layar: 502; lingkup lihat ditolak', async (t) => {
  const s = await nyalakan(t, { folderKotak: baru(t), waktuLayarMs: 300 });
  const hp = daftar(s).token, tokenLayar = daftar(s, 'lihat', 'layar').token;
  assert.equal((await kirimJson(s, '/klip/laptop', hp, { teks: 'x' })).status, 502, 'layar belum tersambung');
  const layar = sambung(t, s, tokenLayar); await layar.tunggu(1);
  let isiKlip = 'dari laptop';
  const diproses = [];
  const pewaktu = setInterval(async () => {
    for (const m of layar.pesan.filter((p) => p.jenis === 'presentasi.alat' && !diproses.includes(p.data.id))) {
      diproses.push(m.data.id);
      if (m.data.aksi === 'klip_tulis') { isiKlip = m.data.teks; await kirimJson(s, '/presentasi/hasil', tokenLayar, { id: m.data.id, ok: true }); }
      else await kirimJson(s, '/presentasi/hasil', tokenLayar, { id: m.data.id, ok: true, data: { teks: isiKlip } });
    }
  }, 10);
  t.after(() => clearInterval(pewaktu));
  assert.equal((await kirimJson(s, '/klip/laptop', hp, { teks: 'dari HP' })).status, 200);
  assert.equal(isiKlip, 'dari HP');
  const b = await (await fetch(s.url('/klip/laptop'), { headers: auth(hp) })).json();
  assert.deepEqual(b, { ok: true, teks: 'dari HP' });
  assert.equal((await kirimJson(s, '/klip/laptop', hp, { teks: '' })).status, 400);
  assert.equal((await kirimJson(s, '/klip/laptop', hp, { teks: 'x'.repeat(20_001) })).status, 400);
  assert.equal((await kirimJson(s, '/klip/laptop', tokenLayar, { teks: 'x' })).status, 403);
  assert.equal((await fetch(s.url('/klip/laptop'), { headers: auth(tokenLayar) })).status, 403);
  assert.ok(!s.penyimpanan.sejak(0).some((p) => p.jenis === 'presentasi.alat'), 'isi clipboard tidak disimpan di aliran peristiwa');
});
