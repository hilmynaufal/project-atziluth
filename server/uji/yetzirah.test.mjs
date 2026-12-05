// Runner Yetzirah (claude -p): argumen pengunci, token hanya di berkas privat, stream-json menjadi langkah, pengaman alat,
// batas waktu, henti, dan galat. Memakai claude-tiruan.mjs, bukan Claude Code sungguhan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALAT_TERLARANG, ALAT_YETZIRAH, buatYetzirah } from '../src/yetzirah.js';

const TIRUAN = fileURLToPath(new URL('./claude-tiruan.mjs', import.meta.url));
const TOKEN = 'rkt_RAHASIA_PEKERJA';

function siapkan(t, perilaku, o = {}) {
  const induk = mkdtempSync(join(tmpdir(), 'atz-yet-'));
  t.after(() => { rmSync(induk, { recursive: true, force: true }); delete process.env.YT_PERILAKU; delete process.env.YT_LOG; });
  process.env.YT_PERILAKU = perilaku;
  process.env.YT_LOG = join(induk, 'log.json');
  const y = buatYetzirah({ perintah: [process.execPath, TIRUAN], folderInduk: induk, ...o });
  const langkah = [];
  const jalan = (sinyal) => y.jalankan({ tugas: 'buat dashboard', mcp: { url: 'http://localhost:3300/api/rakit/mcp', token: TOKEN }, sinyal, padaLangkah: (j) => langkah.push(j) });
  const log = () => JSON.parse(readFileSync(process.env.YT_LOG, 'utf8'));
  return { y, induk, langkah, jalan, log };
}

test('Yetzirah: argumen pengunci lengkap, token hanya di berkas MCP, folder sementara dibersihkan', async (t) => {
  const { induk, jalan, log } = siapkan(t, 'sukses', { model: 'sonnet', anggaranUsd: 1 });
  const h = await jalan();
  assert.equal(h.ok, true);
  const { args, mcp, berkasMcp, cwd } = log();
  const ambil = (n) => args[args.indexOf(n) + 1];
  assert.equal(ambil('-p'), 'buat dashboard');
  assert.equal(ambil('--output-format'), 'stream-json');
  assert.equal(ambil('--tools'), '', 'tanpa alat bawaan');
  assert.ok(args.includes('--strict-mcp-config'));
  assert.equal(ambil('--permission-mode'), 'dontAsk');
  assert.equal(ambil('--model'), 'sonnet');
  assert.equal(ambil('--max-budget-usd'), '1');
  assert.equal(ambil('--setting-sources'), '');
  assert.ok(args.includes('--no-session-persistence'));
  for (const a of ALAT_YETZIRAH) assert.ok(args.includes(`mcp__rakit__${a}`), a);
  for (const a of ALAT_TERLARANG) assert.ok(args.includes(`mcp__rakit__${a}`), `${a} disembunyikan`);
  assert.ok(args.indexOf('--disallowedTools') > args.indexOf('--allowedTools'));
  assert.ok(JSON.parse(ambil('--json-schema')).properties.halaman.items.properties.tujuan.pattern);
  assert.ok(!args.join(' ').includes(TOKEN), 'token tidak boleh ada di argumen');
  assert.deepEqual(mcp, { mcpServers: { rakit: { type: 'http', url: 'http://localhost:3300/api/rakit/mcp', headers: { Authorization: `Bearer ${TOKEN}` } } } });
  assert.match(cwd, /yetzirah-.*kerja$/);
  assert.equal(existsSync(berkasMcp), false, 'berkas MCP dihapus setelah selesai');
  assert.deepEqual(readdirSync(induk).filter((n) => n.startsWith('yetzirah-')), []);
});

test('Yetzirah: stream menjadi langkah, hasil dirapikan (tujuan harus jalur), biaya dan giliran terbaca', async (t) => {
  const { jalan, langkah } = siapkan(t, 'sukses');
  const h = await jalan();
  assert.equal(h.ok, true);
  if (!h.ok) return;
  assert.deepEqual(langkah, ['Yetzirah membaca skema proyek', 'Yetzirah menyusun halaman', 'Yetzirah memasang menu']);
  assert.deepEqual(h.hasil.halaman, [{ nama: 'Ringkasan', tujuan: '/menu/proyek-ringkasan' }], 'tujuan berupa deskripsi dibuang');
  assert.equal(h.hasil.ringkasan, 'Dashboard jadi.');
  assert.equal(h.biayaUsd, 0.15);
  assert.equal(h.giliran, 7);
});

test('Yetzirah: alat di luar Rakit atau MCP putus menghentikan proses', async (t) => {
  const a = siapkan(t, 'alat_asing');
  const h = await a.jalan();
  assert.equal(h.ok, false);
  if (!h.ok) assert.match(h.galat, /alat di luar Rakit termuat \(Bash\)/);
  const b = siapkan(t, 'mcp_putus');
  const h2 = await b.jalan();
  assert.equal(h2.ok, false);
  if (!h2.ok) assert.match(h2.galat, /tidak bisa tersambung ke MCP Rakit/);
});

test('Yetzirah: anggaran habis, tanpa hasil, dan gagal dijalankan dilaporkan jelas', async (t) => {
  const a = await siapkan(t, 'anggaran').jalan();
  assert.equal(a.ok, false);
  if (!a.ok) { assert.match(a.galat, /melewati anggaran biaya/); assert.equal(a.biayaUsd, 1.02); }
  const e = await siapkan(t, 'galat_api').jalan();
  assert.equal(e.ok, false);
  if (!e.ok) assert.match(e.galat, /API Error: 529 overloaded/, 'pesan galat Claude Code ikut');
  const b = await siapkan(t, 'tanpa_hasil').jalan();
  assert.equal(b.ok, false);
  if (!b.ok) assert.match(b.galat, /berhenti tanpa hasil/);
  const c = await siapkan(t, 'gagal_jalan').jalan();
  assert.equal(c.ok, false);
  if (!c.ok) assert.match(c.galat, /auth error/);
  const d = await buatYetzirah({ perintah: ['C:/tidak/ada/claude.exe'] }).jalankan({ tugas: 'x', mcp: { url: 'http://x', token: 't' } });
  assert.equal(d.ok, false);
});

test('Yetzirah: batas waktu dan tombol henti mematikan proses', async (t) => {
  const a = siapkan(t, 'lambat', { batasMs: 500 });
  const mulai = Date.now();
  const h = await a.jalan();
  assert.equal(h.ok, false);
  if (!h.ok) assert.match(h.galat, /batas waktu/);
  assert.ok(Date.now() - mulai < 10_000, 'proses dimatikan, tidak menunggu 60 detik');

  const b = siapkan(t, 'lambat');
  const k = new AbortController();
  setTimeout(() => k.abort(), 300);
  const h2 = await b.jalan(k.signal);
  assert.equal(h2.ok, false);
  if (!h2.ok) assert.equal(h2.galat, 'Dihentikan.');
});

test('Yetzirah: setiap pekerjaan dicatat ke berkas log tanpa token; galat Claude Code ikut di pesan', async (t) => {
  const a = siapkan(t, 'sukses');
  const log = join(a.induk, 'yetzirah.log');
  const y = buatYetzirah({ perintah: [process.execPath, TIRUAN], folderInduk: a.induk, berkasLog: log });
  await y.jalankan({ tugas: 'x', mcp: { url: 'http://x', token: TOKEN } });
  process.env.YT_PERILAKU = 'anggaran';
  const g = await y.jalankan({ tugas: 'x', mcp: { url: 'http://x', token: TOKEN } });
  assert.equal(g.ok, false);
  const baris = readFileSync(log, 'utf8').trim().split('\n').map((b) => JSON.parse(b));
  assert.equal(baris.length, 2);
  assert.equal(baris[0].ok, true);
  assert.deepEqual(baris[0].halaman, ['/menu/proyek-ringkasan']);
  assert.equal(baris[1].ok, false);
  assert.equal(baris[1].subtype, 'error_max_budget_usd');
  assert.ok(baris[1].alatInit.includes('mcp__rakit__rakit_skema'));
  assert.ok(!readFileSync(log, 'utf8').includes(TOKEN), 'token tidak pernah masuk log');
});

test('Yetzirah: sinyal kerja untuk panggung (nama alat, sifat, status galat) tanpa isi galat; rakit_lapor tidak digambarkan', async (t) => {
  const { y: yet } = siapkan(t, 'alat_galat');
  const kejadian = [];
  const h = await yet.jalankan({ tugas: 'x', mcp: { url: 'http://localhost:3300/api/rakit/mcp', token: TOKEN }, padaLangkah: (judul, kerja) => kejadian.push([judul, kerja]) });
  assert.equal(h.ok, true);
  assert.deepEqual(kejadian, [
    ['Yetzirah membaca skema proyek', { alat: 'rakit_skema', sifat: 'baca', status: 'ok' }],
    ['Yetzirah menyusun halaman', { alat: 'rakit_simpan_halaman', sifat: 'tulis', status: 'ok' }],
    ['', { alat: 'rakit_simpan_halaman', sifat: 'tulis', status: 'galat' }],
    ['Yetzirah memasang menu', { alat: 'rakit_pasang_menu', sifat: 'tulis', status: 'ok' }],
  ]);
  assert.ok(!JSON.stringify(kejadian).includes('rahasia'), 'isi galat tidak ikut');
});
