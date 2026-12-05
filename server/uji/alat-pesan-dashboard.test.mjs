// pesan_dashboard: satu izin untuk satu pesanan; berkas dari Kotak diunggah server ke Rakit, model hanya melihat pratinjau,
// dan izin itu hanya mencakup alat bangun di proyek pesanan tersebut (30 menit, maks 30 panggilan).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALAT_BANGUN, BATAS_PERMINTAAN_SAMAR, buatAlatPesanDashboard, buatIzinPesanan, perluWawancara } from '../src/alat/pesan-dashboard.js';
import { buatKlienMcp, pasangAlatMcp } from '../src/alat/mcp.js';

const ISI = 'Tanggal,Desa,Berat\n2026-11-01,Sukamaju,12\n2026-11-02,RAHASIA-BARIS-PENUH,7\n';

/** Rakit tiruan: /api/rakit/saya/impor dan MCP /api/rakit/saya/mcp. @param {import('node:test').TestContext} t */
async function rakitPalsu(t, o = { mode: 'dummy', imporGagal: false }) {
  const log = [];
  const server = createServer((req, res) => {
    const potong = [];
    req.on('data', (c) => potong.push(c));
    req.on('end', () => {
      const badan = Buffer.concat(potong);
      const h = { 'Content-Type': 'application/json', ...(o.mode ? { 'X-Mode-Data': o.mode } : {}) };
      if (req.url === '/api/rakit/saya/impor') {
        log.push({ impor: badan.toString(), nama: decodeURIComponent(String(req.headers['x-nama-berkas'])), auth: req.headers.authorization });
        if (o.imporGagal) { res.writeHead(422, h); res.end(JSON.stringify({ error: 'Berkas tidak bisa dibaca' })); return; }
        res.writeHead(200, h);
        res.end(JSON.stringify({ data: { impor: 'imp-1', berkas: 'sampah.csv', lembar: 'Sheet1', jumlahBaris: 2, kolom: [{ kode: 'tanggal', tipeTebakan: 'tanggal' }], contohBaris: [{ tanggal: '2026-11-01' }] } }));
        return;
      }
      const rpc = JSON.parse(badan.toString());
      log.push({ mcp: rpc.method, params: rpc.params });
      let result;
      if (rpc.method === 'initialize') result = { protocolVersion: '2025-06-18' };
      else if (rpc.method === 'tools/list') {
        result = { tools: [
          { name: 'rakit_cari', annotations: { readOnlyHint: true } },
          ...ALAT_BANGUN.map((n) => ({ name: n, annotations: { readOnlyHint: false } })),
          { name: 'rakit_buat_proyek', annotations: { readOnlyHint: false } },
        ] };
      } else if (rpc.params.name === 'rakit_buat_proyek') result = { content: [{ type: 'text', text: JSON.stringify({ proyek: 7, nama: rpc.params.arguments.nama }) }] };
      else result = { content: [{ type: 'text', text: `ok ${rpc.params.name}` }] };
      res.writeHead(200, h);
      res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
  t.after(() => new Promise((r) => server.close(() => r(undefined))));
  return { url: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, log };
}

function kotak(t) {
  const d = mkdtempSync(join(tmpdir(), 'atz-pesan-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  writeFileSync(join(d, 'sampah.csv'), ISI);
  writeFileSync(join(d, 'catatan.txt'), 'x');
  return d;
}

function siapkan(t, r, folder, izin = buatIzinPesanan()) {
  const klien = buatKlienMcp({ url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib: 'dummy' });
  return { izin, alat: buatAlatPesanDashboard({ url: r.url, token: 'rkt_prb_x', folderKotak: folder, klien, izin, modeWajib: 'dummy' }) };
}

test('pesan_dashboard: lewat izin; berkas diunggah server, model hanya menerima pratinjau dan id proyek', async (t) => {
  const r = await rakitPalsu(t);
  const { alat } = siapkan(t, r, kotak(t));
  assert.equal(alat.perluIzin('pesan_dashboard', {}), true);
  assert.equal((await alat.jalankan('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah' })).ok, false);

  for (const salah of [{ berkas: 'tidak-ada.csv', nama: 'Bank Sampah' }, { berkas: 'catatan.txt', nama: 'Bank Sampah' }, { berkas: 'sampah.csv', nama: 'x' }, { berkas: '../rahasia.csv', nama: 'Bank Sampah' }]) {
    assert.equal(alat.rencana('pesan_dashboard', salah).ok, false, JSON.stringify(salah));
  }
  const rc = alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah' });
  assert.equal(rc.ok, true);
  if (!rc.ok) return;
  assert.match(rc.izin.judul, /Bank Sampah/);
  assert.equal(r.log.length, 0, 'belum ada yang dikirim sebelum disetujui');

  const h = await rc.terapkan();
  assert.equal(h.ok, true);
  assert.equal(r.log[0].impor, ISI, 'isi berkas utuh dikirim server ke Rakit');
  assert.equal(r.log[0].nama, 'sampah.csv');
  assert.doesNotMatch(h.teks, /RAHASIA-BARIS-PENUH/, 'baris di luar pratinjau tidak sampai ke model');
  assert.match(h.teks, /"proyek": 7/);
  assert.match(h.teks, /"impor": "imp-1"/);
  assert.deepEqual(r.log[1], { mcp: 'tools/call', params: { name: 'rakit_buat_proyek', arguments: { nama: 'Bank Sampah' } } });
});

test('pesan_dashboard: impor ditolak atau mode salah tidak membuat proyek', async (t) => {
  const folder = kotak(t);
  for (const o of [{ mode: 'dummy', imporGagal: true }, { mode: 'asli', imporGagal: false }]) {
    const r = await rakitPalsu(t, o);
    const { alat, izin } = siapkan(t, r, folder);
    const rc = alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah' });
    assert.equal(rc.ok, true);
    if (!rc.ok) return;
    const h = await rc.terapkan();
    assert.equal(h.ok, false);
    assert.ok(!r.log.some((l) => l.mcp), 'rakit_buat_proyek tidak dipanggil');
    assert.equal(izin.lewat('rakit_simpan_halaman', { proyek: 7 }), false);
  }
});

test('izin pesanan: hanya alat bangun, hanya proyek pesanan, berakhir setelah 30 menit atau 30 panggilan', () => {
  let sekarang = 1_000_000;
  const izin = buatIzinPesanan(() => sekarang);
  assert.equal(izin.lewat('rakit_simpan_halaman', { proyek: 7 }), false, 'belum diberi');
  izin.beri(7);
  assert.equal(izin.lewat('rakit_simpan_halaman', { proyek: 7 }), true);
  assert.equal(izin.lewat('rakit_simpan_halaman', { proyek: 8 }), false, 'proyek lain tidak tercakup');
  assert.equal(izin.lewat('rakit_buat_proyek', { proyek: 7 }), false, 'membuat proyek lain tidak tercakup');
  assert.equal(izin.lewat('rakit_simpan_halaman', { proyek: '7' }), false);
  // Satu panggilan yang diperiksa dua kali (perluIzin lalu jalankan) dihitung sekali.
  const a = { proyek: 7 };
  assert.equal(izin.lewat('rakit_pasang_menu', a), true);
  assert.equal(izin.lewat('rakit_pasang_menu', a), true);
  for (let i = 0; i < 28; i++) izin.lewat('rakit_pasang_menu', { proyek: 7 });
  assert.equal(izin.lewat('rakit_pasang_menu', { proyek: 7 }), false, 'jatah 30 panggilan habis');
  izin.beri(9);
  sekarang += 31 * 60 * 1000;
  assert.equal(izin.lewat('rakit_pasang_menu', { proyek: 9 }), false, 'kedaluwarsa');
});

test('adaptor MCP Rakit: alat bangun meminta izin kecuali untuk proyek yang sudah disetujui', async (t) => {
  const r = await rakitPalsu(t);
  const izin = buatIzinPesanan();
  const h = await pasangAlatMcp({ label: 'Rakit', url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib: 'dummy', izinLewat: izin.lewat, daftarPutih: ['rakit_cari', ...ALAT_BANGUN] });
  assert.equal(h.ok, true);
  if (!h.ok) return;
  assert.ok(!h.nama.includes('rakit_buat_proyek'), 'pembuatan proyek tidak diberikan ke model');
  assert.equal(h.alat.perluIzin('rakit_simpan_halaman', { proyek: 7 }), true);
  izin.beri(7);
  const arg = { proyek: 7, kode: 'ringkasan' };
  assert.equal(h.alat.perluIzin('rakit_simpan_halaman', arg), false);
  assert.equal((await h.alat.jalankan('rakit_simpan_halaman', arg)).ok, true);
  assert.equal(h.alat.perluIzin('rakit_simpan_halaman', { proyek: 8 }), true);
  assert.equal((await h.alat.jalankan('rakit_simpan_halaman', { proyek: 8 })).ok, false);
});

test('pesan_dashboard: berkas yang sama tidak dipesan ulang dalam 30 menit, kecuali baru: true', async (t) => {
  const r = await rakitPalsu(t);
  const folder = kotak(t);
  writeFileSync(join(folder, 'sampah (2).csv'), ISI);
  let sekarang = 1_000_000;
  const klien = buatKlienMcp({ url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib: 'dummy' });
  const alat = buatAlatPesanDashboard({ url: r.url, token: 'rkt_prb_x', folderKotak: folder, klien, izin: buatIzinPesanan(), modeWajib: 'dummy', jam: () => sekarang });
  const rc = alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah' });
  assert.equal(rc.ok, true);
  if (rc.ok) assert.equal((await rc.terapkan()).ok, true);

  for (const berkas of ['sampah.csv', 'sampah (2).csv']) {
    const ulang = alat.rencana('pesan_dashboard', { berkas, nama: 'Bank Sampah' });
    assert.equal(ulang.ok, false, berkas);
    if (!ulang.ok) assert.match(ulang.hasil.teks, /proyek 7.*tampilkan_rakit/s);
  }
  assert.equal(alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah', baru: true }).ok, true);
  sekarang += 31 * 60 * 1000;
  assert.equal(alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah' }).ok, true, 'setelah 30 menit boleh lagi');
});

/** Rakit tiruan untuk jalur Yetzirah: impor, MCP pribadi (buat_proyek, impor_terapkan, ringkasan_tabel), token pekerja. */
async function rakitYetzirah(t) {
  const log = [];
  const server = createServer((req, res) => {
    const potong = [];
    req.on('data', (c) => potong.push(c));
    req.on('end', () => {
      const h = { 'Content-Type': 'application/json', 'X-Mode-Data': 'dummy' };
      const kirim = (o) => { res.writeHead(200, h); res.end(JSON.stringify(o)); };
      if (req.url === '/api/rakit/saya/impor') return kirim({ data: { impor: 'imp-1', berkas: 'sampah.csv', jumlahBaris: 2, kolom: [], contohBaris: [] } });
      if (req.url?.startsWith('/api/rakit/saya/proyek/7/pekerja')) { log.push(`${req.method} pekerja ${req.url.split('?')[1] ?? ''}`); return kirim(req.method === 'POST' ? { data: { id: 55, token: 'rkt_PEKERJA', mcp: 'http://rakit/api/rakit/mcp' } } : { data: { dicabut: 1 } }); }
      const rpc = JSON.parse(Buffer.concat(potong).toString());
      log.push(`mcp ${rpc.params?.name ?? rpc.method}`);
      const teks = { rakit_buat_proyek: { proyek: 7, nama: 'Bank Sampah' }, rakit_impor_terapkan: { dimuat: 193, kolom: [{ kode: 'berat_kg', tipe: 'angka' }] }, rakit_ringkasan_tabel: { kolom: [{ kode: 'berat_kg', total: 6881.7 }] } }[rpc.params?.name] ?? {};
      kirim({ jsonrpc: '2.0', id: rpc.id, result: { content: [{ type: 'text', text: JSON.stringify(teks) }] } });
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
  t.after(() => new Promise((r) => server.close(() => r(undefined))));
  return { url: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, log };
}

test('pesan_dashboard + Yetzirah: Yetzirah memuat data dari id impor; bila gagal server memuat cadangan; token selalu dicabut', async (t) => {
  for (const berhasil of [true, false]) {
    const r = await rakitYetzirah(t);
    const panggilan = [];
    const yetzirah = {
      tersedia: true,
      model: 'sonnet',
      async jalankan(/** @type {any} */ p) {
        panggilan.push(p);
        p.padaLangkah('Yetzirah menyusun halaman');
        return berhasil
          ? { ok: true, hasil: { ringkasan: 'Dashboard jadi.', halaman: [{ nama: 'Ringkasan', tujuan: '/menu/bank-ringkasan' }], catatan: null }, biayaUsd: 0.1, durasiMs: 1, giliran: 3 }
          : { ok: false, galat: 'Yetzirah berhenti: melewati anggaran biaya.' };
      },
    };
    const klien = buatKlienMcp({ url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib: 'dummy' });
    const alat = buatAlatPesanDashboard({ url: r.url, token: 'rkt_prb_x', folderKotak: kotak(t), klien, izin: buatIzinPesanan(), modeWajib: 'dummy', yetzirah: /** @type {any} */ (yetzirah) });
    const rc = alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah', permintaan: 'tonjolkan per desa' });
    assert.equal(rc.ok, true);
    if (!rc.ok) return;
    assert.match(rc.izin.rinci, /Yetzirah \(Claude Code, model sonnet\)/);
    const kabar = [];
    const h = await rc.terapkan(undefined, (j) => kabar.push(j));

    const awal = ['mcp rakit_buat_proyek', 'POST pekerja ', 'DELETE pekerja token=55'];
    assert.deepEqual(panggilan[0].mcp, { url: 'http://rakit/api/rakit/mcp', token: 'rkt_PEKERJA' });
    assert.match(panggilan[0].tugas, /tonjolkan per desa/);
    assert.match(panggilan[0].tugas, /rakit_impor_terapkan \(impor "imp-1", kode "sampah"/, 'Yetzirah memuat data sendiri dan boleh mengoreksi tipe');
    assert.match(panggilan[0].tugas, /koreksi lewat argumen kolom/);
    assert.doesNotMatch(h.teks, /rkt_PEKERJA/, 'token pekerja tidak pernah sampai ke model');
    if (berhasil) {
      assert.deepEqual(r.log, awal, 'server tidak memuat data sendiri');
      assert.deepEqual(kabar, ['Mengunggah berkas ke Rakit', 'Menyerahkan ke Yetzirah', 'Yetzirah menyusun halaman']);
      assert.equal(h.ok, true);
      assert.match(h.teks, /\/menu\/bank-ringkasan/);
      assert.match(h.teks, /tampilkan_rakit/);
    } else {
      assert.deepEqual(r.log, [...awal, 'mcp rakit_skema', 'mcp rakit_impor_terapkan'], 'tabel belum ada: server memuat cadangan');
      assert.equal(kabar.at(-1), 'Memuat data ke Rakit');
      assert.equal(h.ok, false);
      assert.match(h.teks, /tipe tebakan/);
      assert.match(h.teks, /melewati anggaran/);
    }
  }
});

test('pesan_dashboard + Yetzirah: tawaran "Tampilkan di laptop" di HP, satu ketukan membuka halaman tanpa lewat model', async (t) => {
  /** @param {{ jawab: any, terhubung?: boolean, tujuan?: string, bukaGagal?: boolean }} o */
  async function jalankan({ jawab, terhubung = true, tujuan = '/menu/bank-ringkasan', bukaGagal = false }) {
    const r = await rakitYetzirah(t);
    const yetzirah = { tersedia: true, model: 'sonnet', async jalankan() { return { ok: true, hasil: { ringkasan: 'Dashboard jadi.', halaman: [{ nama: 'Ringkasan', tujuan }], catatan: null }, biayaUsd: 0.1, durasiMs: 1, giliran: 3 }; } };
    const dibuka = [];
    const layar = { terhubung: () => terhubung, buka: async (/** @type {string} */ u) => { dibuka.push(u); return bukaGagal ? { ok: false, teks: 'Layar laptop menolak', ringkas: 'x' } : { ok: true, teks: 'dibuka', ringkas: 'x' }; } };
    const klien = buatKlienMcp({ url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib: 'dummy' });
    const alat = buatAlatPesanDashboard({ url: r.url, token: 'rkt_prb_x', folderKotak: kotak(t), klien, izin: buatIzinPesanan(), modeWajib: 'dummy', yetzirah: /** @type {any} */ (yetzirah), layar });
    const rc = alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah' });
    assert.equal(rc.ok, true);
    if (!rc.ok) throw new Error('rencana');
    const kartu = [];
    const tanya = async (/** @type {any} */ isi, /** @type {any} */ o) => {
      kartu.push({ isi, masaMs: o.masaMs });
      if (jawab === 'kedaluwarsa') return 'kedaluwarsa';
      const k = await o.kirim(jawab);
      return jawab === null ? 'dilewati' : k.ok ? 'dijawab' : 'ditutup';
    };
    const h = await rc.terapkan(undefined, () => {}, /** @type {any} */ (tanya));
    return { h, kartu, dibuka };
  }

  // Ya: halaman dibuka server, model diberi tahu supaya tidak memanggil tampilkan_rakit lagi.
  let x = await jalankan({ jawab: { buka: 'ya' } });
  assert.equal(x.kartu.length, 1);
  assert.match(x.kartu[0].isi.judul, /"Bank Sampah" sudah jadi/);
  assert.deepEqual(x.kartu[0].isi.pertanyaan[0].pilihan.map((/** @type {any} */ p) => p.nilai), ['ya', 'nanti']);
  assert.ok(x.kartu[0].masaMs > 0 && x.kartu[0].masaMs <= 5 * 60 * 1000);
  assert.deepEqual(x.dibuka, ['/menu/bank-ringkasan']);
  assert.match(x.h.teks, /sudah dibuka di layar laptop/);
  assert.match(x.h.teks, /JANGAN memanggil tampilkan_rakit/);

  // Nanti saja, dilewati, atau kedaluwarsa: tidak ada yang dibuka, model menawarkan seperti biasa.
  for (const jawab of [{ buka: 'nanti' }, null, 'kedaluwarsa']) {
    x = await jalankan({ jawab });
    assert.deepEqual(x.dibuka, [], `tidak dibuka untuk ${JSON.stringify(jawab)}`);
    assert.match(x.h.teks, /tawarkan membukanya di layar laptop dengan tampilkan_rakit/);
  }

  // Tanpa layar tersambung atau tujuan tidak sah: tidak ada kartu sama sekali.
  x = await jalankan({ jawab: { buka: 'ya' }, terhubung: false });
  assert.equal(x.kartu.length, 0);
  x = await jalankan({ jawab: { buka: 'ya' }, tujuan: 'https://jahat.example/x' });
  assert.equal(x.kartu.length, 0);
  assert.deepEqual(x.dibuka, []);

  // Layar menolak membuka: kartu melapor galat (tetap menunggu di HP), model menawarkan seperti biasa.
  x = await jalankan({ jawab: { buka: 'ya' }, bukaGagal: true });
  assert.deepEqual(x.dibuka, ['/menu/bank-ringkasan']);
  assert.match(x.h.teks, /tawarkan membukanya/);
});

test('pesan_dashboard + Yetzirah: gambar referensi ikut ke Yetzirah; tanpa Yetzirah atau gambar tidak sah ditolak sebelum izin', async (t) => {
  const folder = kotak(t);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('contoh')]);
  writeFileSync(join(folder, 'contoh.png'), png);
  const r = await rakitYetzirah(t);
  const panggilan = [];
  const yetzirah = { tersedia: true, model: 'sonnet', async jalankan(/** @type {any} */ p) { panggilan.push(p); return { ok: true, hasil: { ringkasan: 'Dashboard jadi.', halaman: [], catatan: null }, biayaUsd: 0.1, durasiMs: 1, giliran: 3 }; } };
  const klien = buatKlienMcp({ url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib: 'dummy' });
  const alat = buatAlatPesanDashboard({ url: r.url, token: 'rkt_prb_x', folderKotak: folder, klien, izin: buatIzinPesanan(), modeWajib: 'dummy', yetzirah: /** @type {any} */ (yetzirah) });

  assert.equal(alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah', gambar_referensi: 'catatan.txt' }).ok, false);
  assert.equal(alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah', gambar_referensi: 'hilang.png' }).ok, false);
  const rc = alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah', gambar_referensi: 'contoh.png' });
  assert.equal(rc.ok, true);
  if (!rc.ok) return;
  assert.match(rc.izin.rinci, /Gambar referensi "contoh\.png"/);
  const h = await rc.terapkan();
  assert.equal(h.ok, true);
  assert.deepEqual(panggilan[0].gambar, [{ mediaType: 'image/png', base64: png.toString('base64') }]);
  assert.match(panggilan[0].tugas, /rakit_simpan_gaya/);
  assert.doesNotMatch(h.teks, new RegExp(png.toString('base64')), 'isi gambar tidak sampai ke model Atziluth');

  // Tanpa Yetzirah, model Atziluth tidak bisa melihat gambar: ditolak dengan alasan jelas.
  const tanpa = buatAlatPesanDashboard({ url: r.url, token: 'rkt_prb_x', folderKotak: folder, klien, izin: buatIzinPesanan(), modeWajib: 'dummy' });
  const tolak = tanpa.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah Dua', baru: true, gambar_referensi: 'contoh.png' });
  assert.equal(tolak.ok, false);
});

test('perluWawancara: hanya untuk permintaan samar tanpa gambar referensi, tanpa "langsung saja", dan dengan jalur kartu', () => {
  assert.equal(perluWawancara({}, true), true, 'permintaan kosong = samar');
  assert.equal(perluWawancara({ permintaan: 'tonjolkan per desa' }, true), true);
  assert.equal(perluWawancara({ permintaan: 'x'.repeat(BATAS_PERMINTAAN_SAMAR) }, true), false, 'permintaan rinci tidak perlu ditanya');
  assert.equal(perluWawancara({ tanpaWawancara: true }, true), false);
  assert.equal(perluWawancara({ referensi: { nama: 'a.png' } }, true), false);
  assert.equal(perluWawancara({}, false), false, 'tanpa jalur kartu ke HP tidak ada yang menjawab');
});

test('pesan_dashboard + Yetzirah: permintaan samar memicu wawancara di tugas dan kartu izin; rinci, "langsung saja", atau tanpa HP tidak', async (t) => {
  const folder = kotak(t);
  /** @param {any} argumen @param {boolean} denganTanya */
  async function kerjakan(argumen, denganTanya) {
    const r = await rakitYetzirah(t);
    const panggilan = [];
    const yetzirah = { tersedia: true, model: 'sonnet', async jalankan(/** @type {any} */ p) { panggilan.push(p); return { ok: true, hasil: { ringkasan: 'Dashboard jadi.', halaman: [], catatan: null }, biayaUsd: 0.1, durasiMs: 1, giliran: 3 }; } };
    const klien = buatKlienMcp({ url: `${r.url}/api/rakit/saya/mcp`, token: 'rkt_prb_x', modeWajib: 'dummy' });
    const alat = buatAlatPesanDashboard({ url: r.url, token: 'rkt_prb_x', folderKotak: folder, klien, izin: buatIzinPesanan(), modeWajib: 'dummy', yetzirah: /** @type {any} */ (yetzirah) });
    const rc = alat.rencana('pesan_dashboard', { berkas: 'sampah.csv', nama: 'Bank Sampah', baru: true, ...argumen });
    if (!rc.ok) throw new Error('rencana');
    await rc.terapkan(undefined, undefined, denganTanya ? async () => 'dijawab' : undefined);
    return { tugas: String(panggilan[0].tugas), rinci: rc.izin.rinci };
  }
  const samar = await kerjakan({}, true);
  assert.match(samar.tugas, /Wawancarai pemilik dulu lewat SATU panggilan rakit_tanya/);
  assert.match(samar.tugas, /3\. Wawancarai[\s\S]*4\. Buat halaman[\s\S]*5\. Pasang halaman/, 'wawancara sesudah data dan statistik, sebelum halaman');
  assert.match(samar.tugas, /asumsi bila ada pertanyaan yang tidak dijawab/);
  assert.match(samar.rinci, /menanyakan 3-4 hal ke HP/);

  const rinci = await kerjakan({ permintaan: 'Tonjolkan setoran per desa per bulan, total berat sampah, dan desa yang paling rajin menyetor' }, true);
  const langsung = await kerjakan({ tanpa_wawancara: true }, true);
  const tanpaHp = await kerjakan({}, false);
  for (const x of [rinci, langsung, tanpaHp]) {
    assert.doesNotMatch(x.tugas, /Wawancarai/);
    assert.match(x.tugas, /3\. Buat halaman dashboard kustom[\s\S]*4\. Pasang halaman/);
  }
  assert.doesNotMatch(rinci.rinci, /menanyakan 3-4 hal/, 'permintaan rinci tidak menjanjikan wawancara di kartu izin');
});
