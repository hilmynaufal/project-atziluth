// Jembatan pertanyaan Yetzirah (Y4): setelah rakit_tanya, server memantau pertanyaan menunggu di Rakit (token pribadi),
// meneruskannya ke HP, dan mengirim jawaban ke Rakit. Dijawab di Ruang Rakit atau pekerjaan selesai menutup kartu HP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { buatPekerjaYetzirah } from '../src/alat/kerja-yetzirah.js';
import { tidur, tungguSampai } from './bantu.mjs';

/** Rakit tiruan: token pekerja, daftar pertanyaan menunggu, dan jawab/batal. */
async function rakitPalsu(t) {
  const keadaan = { pertanyaan: /** @type {any[]} */ ([]), dikirim: /** @type {any[]} */ ([]), log: /** @type {string[]} */ ([]) };
  const server = createServer((req, res) => {
    const potong = [];
    req.on('data', (c) => potong.push(c));
    req.on('end', () => {
      const kirim = (o, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json', 'X-Mode-Data': 'dummy' }); res.end(JSON.stringify(o)); };
      const u = req.url ?? '';
      if (u.startsWith('/api/rakit/saya/proyek/9/pekerja')) { keadaan.log.push(`${req.method} pekerja`); return kirim(req.method === 'POST' ? { data: { id: 3, token: 'rkt_PEKERJA', mcp: 'http://rakit/mcp' } } : { data: {} }); }
      if (u === '/api/rakit/saya/proyek/9/pertanyaan') return kirim({ data: keadaan.pertanyaan });
      const m = /^\/api\/rakit\/saya\/proyek\/9\/pertanyaan\/(\d+)$/.exec(u);
      if (m && req.method === 'POST') {
        const b = JSON.parse(Buffer.concat(potong).toString());
        keadaan.dikirim.push({ id: Number(m[1]), ...b });
        if (b.aksi === 'jawab' && b.jawaban?.tata === 'merah') return kirim({ error: 'Pilihan untuk "Tata letak?" tidak sah.' }, 400);
        keadaan.pertanyaan = keadaan.pertanyaan.filter((q) => q.id !== Number(m[1]));
        return kirim({ data: { status: b.aksi === 'jawab' ? 'dijawab' : 'dibatalkan' } });
      }
      kirim({ error: 'tidak ada' }, 404);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
  t.after(() => new Promise((r) => server.close(() => r(undefined))));
  return { url: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, keadaan };
}

const PERTANYAAN = { id: 41, judul: 'Pilih tata letak', pertanyaan: [{ kode: 'tata', teks: 'Tata letak?', jenis: 'tunggal', pilihan: [{ nilai: 'kpi', label: 'KPI di atas', adaPratinjau: true }, { nilai: 'grafik', label: 'Grafik dulu' }], wajib: true, bolehLain: false }] };

/** Yetzirah tiruan: bertanya, lalu menunggu sampai pertanyaannya tidak lagi menunggu (atau batas waktu). */
function yetzirahBertanya(r, { tungguMs = 3000 } = {}) {
  return {
    tersedia: true, model: 'sonnet', anggaranUsd: 1,
    async jalankan(/** @type {any} */ p) {
      p.padaLangkah('Yetzirah bertanya kepadamu');
      r.keadaan.pertanyaan = [structuredClone(PERTANYAAN)];
      p.padaAlat('rakit_tanya');
      const akhir = Date.now() + tungguMs;
      while (r.keadaan.pertanyaan.length && Date.now() < akhir) await tidur(20);
      await tidur(120);   // pekerjaan tidak selesai seketika: pemantau (jeda 30 ms) sempat melihat pertanyaan sudah dijawab
      return { ok: true, hasil: { ringkasan: 'ok', halaman: [], catatan: null }, biayaUsd: 0.1, durasiMs: 1, giliran: 2 };
    },
  };
}

test('jembatan: pertanyaan Rakit sampai ke HP tanpa pratinjau, jawaban ditolak lalu diterima diteruskan ke Rakit', async (t) => {
  const r = await rakitPalsu(t);
  const ditanya = [];
  const pekerja = buatPekerjaYetzirah({ yetzirah: /** @type {any} */ (yetzirahBertanya(r)), url: r.url, token: 'rkt_prb_x', modeWajib: 'dummy', jedaPantauMs: 30 });
  const h = await pekerja.kerjakan({
    proyek: 9, tugas: 'x',
    tanya: async (isi, o) => {
      ditanya.push(isi);
      const salah = await o.kirim({ tata: 'merah' });
      assert.equal(salah.ok, false);
      if (!salah.ok) assert.match(salah.galat, /tidak sah/);
      assert.deepEqual(await o.kirim({ tata: 'grafik' }), { ok: true });
      return 'dijawab';
    },
  });
  assert.equal(h.ok, true);
  assert.equal(ditanya.length, 1, 'satu kartu per pertanyaan walau dipantau berulang');
  assert.equal(ditanya[0].judul, 'Pilih tata letak');
  assert.deepEqual(ditanya[0].pertanyaan[0].pilihan, [{ nilai: 'kpi', label: 'KPI di atas' }, { nilai: 'grafik', label: 'Grafik dulu' }], 'tanpa pratinjau/adaPratinjau');
  assert.deepEqual(r.keadaan.dikirim, [{ id: 41, aksi: 'jawab', jawaban: { tata: 'merah' } }, { id: 41, aksi: 'jawab', jawaban: { tata: 'grafik' } }]);
  assert.deepEqual(r.keadaan.log, ['POST pekerja', 'DELETE pekerja']);
});

test('jembatan: dijawab di Ruang Rakit menutup kartu HP; pekerjaan selesai menutup kartu yang tersisa', async (t) => {
  const r = await rakitPalsu(t);
  /** @type {any[]} */ const alasan = [];
  const tanya = (/** @type {any} */ _isi, /** @type {any} */ o) => new Promise((res) => o.sinyal.addEventListener('abort', () => { alasan.push(o.sinyal.reason); res('ditutup'); }));
  const pekerja = buatPekerjaYetzirah({ yetzirah: /** @type {any} */ (yetzirahBertanya(r)), url: r.url, token: 'rkt_prb_x', jedaPantauMs: 30 });
  const jalan = pekerja.kerjakan({ proyek: 9, tugas: 'x', tanya: /** @type {any} */ (tanya) });
  await tungguSampai(() => r.keadaan.pertanyaan.length === 1, 2000);
  await tidur(120);
  r.keadaan.pertanyaan = [];   // dijawab di Ruang Rakit
  await jalan;
  assert.deepEqual(alasan, ['dijawab']);
  assert.deepEqual(r.keadaan.dikirim, [], 'tidak ada yang dikirim dari HP');

  const r2 = await rakitPalsu(t);
  /** @type {any[]} */ const alasan2 = [];
  const tanya2 = (/** @type {any} */ _isi, /** @type {any} */ o) => new Promise((res) => o.sinyal.addEventListener('abort', () => { alasan2.push(o.sinyal.reason); res('ditutup'); }));
  const p2 = buatPekerjaYetzirah({ yetzirah: /** @type {any} */ (yetzirahBertanya(r2, { tungguMs: 200 })), url: r2.url, token: 'rkt_prb_x', jedaPantauMs: 30 });
  await p2.kerjakan({ proyek: 9, tugas: 'x', tanya: /** @type {any} */ (tanya2) });
  assert.deepEqual(alasan2, ['selesai'], 'Yetzirah selesai tanpa jawaban: kartu ditutup');
});

test('jembatan: tanpa rakit_tanya tidak ada pemantauan', async (t) => {
  const r = await rakitPalsu(t);
  let ditanya = 0;
  const y = { tersedia: true, model: 'sonnet', async jalankan() { await tidur(100); return { ok: true, hasil: { ringkasan: 'ok', halaman: [] }, biayaUsd: 0, durasiMs: 1, giliran: 1 }; } };
  r.keadaan.pertanyaan = [structuredClone(PERTANYAAN)];   // pertanyaan lama dari agen lain
  await buatPekerjaYetzirah({ yetzirah: /** @type {any} */ (y), url: r.url, token: 'x', jedaPantauMs: 20 }).kerjakan({ proyek: 9, tugas: 'x', tanya: async () => { ditanya++; return 'dijawab'; } });
  assert.equal(ditanya, 0);
});
