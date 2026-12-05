// ubah_proyek_rakit (Y3): satu izin per perintah; server membaca skema, isi halaman, dan statistik lewat token pribadi,
// menerbitkan token pekerja untuk proyek itu saja, menjalankan Yetzirah, lalu mencabut token apa pun hasilnya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { buatAlatUbahProyek } from '../src/alat/ubah-proyek.js';
import { buatKlienMcp } from '../src/alat/mcp.js';
import { buatAsistenYetzirah } from '../src/yetzirah-asisten.js';

/** Rakit tiruan: MCP pribadi (skema, baca_halaman, ringkasan_tabel) dan token pekerja untuk proyek 9. */
async function rakitPalsu(t, o = { mode: 'dummy', skemaGagal: false, pekerjaGagal: false }) {
  const log = [];
  const server = createServer((req, res) => {
    const potong = [];
    req.on('data', (c) => potong.push(c));
    req.on('end', () => {
      const h = { 'Content-Type': 'application/json', 'X-Mode-Data': o.mode };
      const kirim = (x, status = 200) => { res.writeHead(status, h); res.end(JSON.stringify(x)); };
      if (req.url?.startsWith('/api/rakit/saya/proyek/9/pekerja')) {
        log.push(`${req.method} pekerja ${req.url.split('?')[1] ?? ''}`);
        if (req.method === 'POST' && o.pekerjaGagal) return kirim({ error: 'Proyek tidak ditemukan.' }, 404);
        return kirim(req.method === 'POST' ? { data: { id: 77, token: 'rkt_PEKERJA_RAHASIA', mcp: 'http://rakit/api/rakit/mcp' } } : { data: { dicabut: 1 } });
      }
      const rpc = JSON.parse(Buffer.concat(potong).toString());
      const nama = rpc.params?.name;
      log.push(`mcp ${nama ?? rpc.method}${rpc.params?.arguments?.halaman ? ` ${rpc.params.arguments.halaman}` : ''}`);
      if (nama === 'rakit_skema' && o.skemaGagal) return kirim({ jsonrpc: '2.0', id: rpc.id, result: { content: [{ type: 'text', text: 'Gagal: Proyek tidak ditemukan.' }], isError: true } });
      const teks = {
        rakit_skema: { zona: 'bank', tabel: [{ kode: 'setoran', nama: 'Setoran', kolom: [{ kode: 'berat_kg', tipe: 'angka' }] }], halaman: [{ aplikasi: false, kode: 'ringkasan', nama: 'Ringkasan', jenis: 'aplikasi', url: '/menu/bank-ringkasan' }, { kode: 'data', nama: 'Data', jenis: 'tabel', url: '/menu/bank-data' }], menu: [] },
        rakit_baca_halaman: { kode: 'ringkasan', nama: 'Ringkasan', url: '/menu/bank-ringkasan', html: '<div id="kpi"></div>', css: '', js: 'console.log("GRAFIK_LAMA")' },
        rakit_ringkasan_tabel: { kolom: [{ kode: 'berat_kg', total: 6881.7 }] },
      }[nama] ?? {};
      kirim({ jsonrpc: '2.0', id: rpc.id, result: { content: [{ type: 'text', text: JSON.stringify(teks) }] } });
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
  t.after(() => new Promise((r) => server.close(() => r(undefined))));
  return { url: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, log };
}

function yetziraTiruan(hasil) {
  const panggilan = [];
  return {
    panggilan,
    tersedia: true,
    model: 'sonnet',
    anggaranUsd: 1,
    async jalankan(/** @type {any} */ p) {
      panggilan.push(p);
      p.padaLangkah('Yetzirah menyusun halaman');
      return hasil;
    },
  };
}

const SUKSES = { ok: true, hasil: { ringkasan: 'Grafik diganti batang.', halaman: [{ nama: 'Ringkasan', tujuan: '/menu/bank-ringkasan' }], catatan: null }, biayaUsd: 0.08, durasiMs: 1, giliran: 4 };

function buat(r, y, modeWajib = 'dummy') {
  const klien = buatKlienMcp({ url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib });
  return buatAlatUbahProyek({ yetzirah: /** @type {any} */ (y), url: r.url, token: 'rkt_prb_x', klien, modeWajib });
}

test('ubah_proyek_rakit: selalu butuh izin; argumen tidak sah ditolak sebelum izin', async (t) => {
  const r = await rakitPalsu(t);
  const alat = buat(r, yetziraTiruan(SUKSES));
  assert.equal(alat.perluIzin('ubah_proyek_rakit', {}), true);
  const salah = alat.rencana('ubah_proyek_rakit', { proyek: 'Bank Sampah', perintah: 'ganti grafik' });
  assert.equal(salah.ok, false);
  if (!salah.ok) assert.match(salah.hasil.teks, /id proyek/);
  assert.equal(alat.rencana('ubah_proyek_rakit', { proyek: 9, perintah: '  ' }).ok, false);
  const rc = alat.rencana('ubah_proyek_rakit', { proyek: 9, nama_proyek: 'Bank Sampah', perintah: 'Ganti grafik desa jadi batang' });
  assert.equal(rc.ok, true);
  if (!rc.ok) return;
  assert.equal(rc.izin.judul, 'Yetzirah akan mengubah proyek 9 "Bank Sampah"?');
  assert.equal(rc.izin.pratinjau, 'Ganti grafik desa jadi batang');
  assert.match(rc.izin.rinci, /Claude Code, model sonnet/);
  assert.deepEqual(r.log, [], 'belum ada yang dipanggil sebelum disetujui');
});

test('ubah_proyek_rakit: server membaca proyek, Yetzirah memegang token pekerja, token dicabut, model menerima alamat', async (t) => {
  const r = await rakitPalsu(t);
  const y = yetziraTiruan(SUKSES);
  const rc = buat(r, y).rencana('ubah_proyek_rakit', { proyek: 9, perintah: 'Ganti grafik desa jadi batang', konteks: 'membahas halaman Ringkasan' });
  assert.equal(rc.ok, true);
  if (!rc.ok) return;
  const kabar = [];
  const h = await rc.terapkan(undefined, (j) => kabar.push(j));
  assert.equal(h.ok, true);
  assert.deepEqual(r.log, ['mcp rakit_skema', 'mcp rakit_baca_halaman ringkasan', 'mcp rakit_ringkasan_tabel', 'POST pekerja ', 'DELETE pekerja token=77']);
  assert.deepEqual(kabar, ['Membaca proyek di Rakit', 'Menyerahkan ke Yetzirah', 'Yetzirah menyusun halaman']);
  const tugas = y.panggilan[0].tugas;
  assert.match(tugas, /Perintah pengguna: Ganti grafik desa jadi batang/);
  assert.match(tugas, /membahas halaman Ringkasan/);
  assert.match(tugas, /GRAFIK_LAMA/, 'isi halaman kustom ikut supaya perubahan tidak menulis ulang dari nol');
  assert.match(tugas, /6881\.7/);
  assert.match(tugas, /Jangan menghapus apa pun/);
  assert.match(tugas, /"kode":"ringkasan","nama":"Ringkasan","jenis":"kustom"/, 'jenis keliru dari rakit_skema dibetulkan');
  assert.doesNotMatch(tugas.split('Cara kerja')[0], /"jenis":"aplikasi"/);
  assert.deepEqual(y.panggilan[0].mcp, { url: 'http://rakit/api/rakit/mcp', token: 'rkt_PEKERJA_RAHASIA' });
  assert.doesNotMatch(h.teks, /RAHASIA/);
  assert.match(h.teks, /\/menu\/bank-ringkasan/);
  assert.match(h.teks, /tampilkan_rakit/);
});

test('ubah_proyek_rakit: Yetzirah gagal tetap mencabut token dan alasannya sampai ke model', async (t) => {
  const r = await rakitPalsu(t);
  const rc = buat(r, yetziraTiruan({ ok: false, galat: 'Yetzirah berhenti: galat (success). API Error: 529 overloaded' })).rencana('ubah_proyek_rakit', { proyek: 9, perintah: 'ganti judul' });
  if (!rc.ok) return assert.fail('rencana');
  const h = await rc.terapkan();
  assert.equal(h.ok, false);
  assert.match(h.teks, /529 overloaded/);
  assert.match(h.ringkas, /^Yetzirah gagal: /);
  assert.ok(r.log.includes('DELETE pekerja token=77'));
});

test('ubah_proyek_rakit: proyek di luar zona, token pekerja ditolak, atau mode bukan dummy tidak menjalankan Yetzirah', async (t) => {
  for (const o of [{ mode: 'dummy', skemaGagal: true }, { mode: 'dummy', pekerjaGagal: true }, { mode: 'nyata' }]) {
    const r = await rakitPalsu(t, /** @type {any} */ (o));
    const y = yetziraTiruan(SUKSES);
    const rc = buat(r, y).rencana('ubah_proyek_rakit', { proyek: 9, perintah: 'ganti judul' });
    if (!rc.ok) return assert.fail('rencana');
    const h = await rc.terapkan();
    assert.equal(h.ok, false, JSON.stringify(o));
    assert.equal(y.panggilan.length, 0, `Yetzirah tidak dijalankan (${JSON.stringify(o)})`);
  }
});

test('asisten Yetzirah: alat baca Rakit digabung dengan ubah_proyek_rakit, persona cadangan bila berkas tidak ada', () => {
  const alatRakit = { definisi: [{ type: 'function', function: { name: 'rakit_cari' } }], perluIzin: () => false, rencana: () => ({ ok: false, hasil: { ok: false, teks: '', ringkas: '' } }), ringkasPanggilan: () => '', jalankan: async () => ({ ok: true, teks: '', ringkas: '' }) };
  const a = buatAsistenYetzirah({ berkasPersona: 'C:/tidak/ada/yetzirah.md', yetzirah: /** @type {any} */ (yetziraTiruan(SUKSES)), alatRakit, rakit: { url: 'http://x', token: 't', klien: { panggil: async () => ({}) } } });
  assert.deepEqual(a.alat.definisi.map((/** @type {any} */ d) => d.function.name), ['rakit_cari', 'ubah_proyek_rakit']);
  assert.match(a.ambilPersona(), /Yetzirah/);
  assert.match(a.catatanAlat, /ubah_proyek_rakit/);
});

test('ubah_proyek_rakit: gambar referensi dari Kotak ikut ke Yetzirah sebagai gambar dan disebut di kartu izin', async (t) => {
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const folder = mkdtempSync(join(tmpdir(), 'atz-ubah-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('contoh')]);
  writeFileSync(join(folder, 'contoh.png'), png);
  writeFileSync(join(folder, 'palsu.png'), 'bukan gambar');
  const r = await rakitPalsu(t);
  const y = yetziraTiruan(SUKSES);
  const klien = buatKlienMcp({ url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib: 'dummy' });
  const alat = buatAlatUbahProyek({ yetzirah: /** @type {any} */ (y), url: r.url, token: 'rkt_prb_x', klien, modeWajib: 'dummy', folderKotak: folder });

  // Tidak sah ditolak sebelum izin.
  for (const gambar_referensi of ['tidak-ada.png', 'palsu.txt', '../x.png']) {
    const salah = alat.rencana('ubah_proyek_rakit', { proyek: 9, perintah: 'ikuti desain ini', gambar_referensi });
    assert.equal(salah.ok, false, gambar_referensi);
  }
  const rc = alat.rencana('ubah_proyek_rakit', { proyek: 9, perintah: 'ikuti desain ini', gambar_referensi: 'contoh.png' });
  assert.equal(rc.ok, true);
  if (!rc.ok) return;
  assert.match(rc.izin.rinci, /Gambar referensi "contoh\.png"/);
  const h = await rc.terapkan();
  assert.equal(h.ok, true);
  assert.deepEqual(y.panggilan[0].gambar, [{ mediaType: 'image/png', base64: png.toString('base64') }]);
  assert.match(y.panggilan[0].tugas, /referensi desain dari pengguna/);
  assert.match(y.panggilan[0].tugas, /rakit_simpan_gaya/);

  // Isi bukan gambar (ekstensi lolos): tidak ada yang dikerjakan dan token pekerja tidak diterbitkan.
  const log0 = r.log.length;
  const rc2 = alat.rencana('ubah_proyek_rakit', { proyek: 9, perintah: 'ikuti desain ini', gambar_referensi: 'palsu.png' });
  if (!rc2.ok) return assert.fail('rencana');
  const h2 = await rc2.terapkan();
  assert.equal(h2.ok, false);
  assert.match(h2.teks, /Tidak ada yang diubah/);
  assert.ok(!r.log.slice(log0).some((b) => b.startsWith('POST pekerja')));

  // Tanpa gambar: gambar kosong; tanpa Kotak: ditolak.
  const rc3 = alat.rencana('ubah_proyek_rakit', { proyek: 9, perintah: 'ganti judul' });
  if (!rc3.ok) return assert.fail('rencana');
  await rc3.terapkan();
  assert.deepEqual(y.panggilan.at(-1).gambar, []);
  const tanpaKotak = buatAlatUbahProyek({ yetzirah: /** @type {any} */ (y), url: r.url, token: 'rkt_prb_x', klien, modeWajib: 'dummy' });
  assert.equal(tanpaKotak.rencana('ubah_proyek_rakit', { proyek: 9, perintah: 'ikuti desain ini', gambar_referensi: 'contoh.png' }).ok, false);
});
