// Gambar referensi desain: validasi dari Kotak (nama, jenis, ukuran, tanda berkas asli) dan pengirimannya ke Yetzirah
// sebagai blok gambar lewat stdin (bukan argumen, bukan berkas yang bisa dibaca model lain).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bacaGambarReferensi, MAKS_BYTE_GAMBAR, periksaGambarReferensi, petunjukGambarReferensi } from '../src/alat/gambar-referensi.js';
import { buatYetzirah } from '../src/yetzirah.js';

const TIRUAN = fileURLToPath(new URL('./claude-tiruan.mjs', import.meta.url));
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('isi-png')]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('isi-jpg')]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBPVP8 ')]);

function kotak(t) {
  const d = mkdtempSync(join(tmpdir(), 'atz-ref-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  writeFileSync(join(d, 'desain.png'), PNG);
  writeFileSync(join(d, 'foto.JPG'), JPG);
  writeFileSync(join(d, 'rupa.webp'), WEBP);
  writeFileSync(join(d, 'palsu.png'), 'ini teks biasa, bukan gambar');
  writeFileSync(join(d, 'data.csv'), 'a,b\n1,2\n');
  writeFileSync(join(d, 'raksasa.png'), Buffer.concat([PNG, Buffer.alloc(MAKS_BYTE_GAMBAR)]));
  writeFileSync(join(d, 'kosong.png'), '');
  return d;
}

test('periksaGambarReferensi: hanya png/jpg/webp yang ada, tidak kosong, dan tidak lebih dari batas', (t) => {
  const d = kotak(t);
  for (const [nama, jenis] of [['desain.png', 'image/png'], ['foto.JPG', 'image/jpeg'], ['rupa.webp', 'image/webp']]) {
    const r = periksaGambarReferensi(d, nama);
    assert.equal(r.ok, true, nama);
    if (r.ok) assert.equal(r.mediaType, jenis);
  }
  for (const nama of ['data.csv', 'tidak-ada.png', '../luar.png', 'raksasa.png', 'kosong.png', '', undefined, 42]) {
    assert.equal(periksaGambarReferensi(d, nama).ok, false, String(nama));
  }
  const besar = periksaGambarReferensi(d, 'raksasa.png');
  if (!besar.ok) assert.match(besar.galat, /3 MB/);
});

test('bacaGambarReferensi: isi harus cocok dengan jenisnya; hasilnya base64 utuh', (t) => {
  const d = kotak(t);
  for (const [nama, isi] of [['desain.png', PNG], ['foto.JPG', JPG], ['rupa.webp', WEBP]]) {
    const p = periksaGambarReferensi(d, nama);
    assert.equal(p.ok, true);
    if (!p.ok) return;
    const g = bacaGambarReferensi(p);
    assert.equal(g.ok, true, nama);
    if (g.ok) { assert.equal(g.gambar.mediaType, p.mediaType); assert.equal(g.gambar.base64, isi.toString('base64')); }
  }
  const palsu = periksaGambarReferensi(d, 'palsu.png');
  assert.equal(palsu.ok, true, 'ekstensi lolos di tahap izin');
  if (palsu.ok) { const g = bacaGambarReferensi(palsu); assert.equal(g.ok, false); if (!g.ok) assert.match(g.galat, /bukan gambar/); }
  // Berkas diganti antara izin dan pengerjaan: dibaca ulang dan diperiksa lagi.
  const asli = periksaGambarReferensi(d, 'desain.png');
  writeFileSync(join(d, 'desain.png'), 'diganti jadi teks');
  if (asli.ok) assert.equal(bacaGambarReferensi(asli).ok, false);
});

test('petunjukGambarReferensi: menyebut gaya yang ditiru, melarang menyalin merek, dan menyebut isi gambar sebagai data', () => {
  const t = petunjukGambarReferensi('desain.png');
  assert.match(t, /desain\.png/);
  assert.match(t, /rakit_simpan_gaya/);
  assert.match(t, /Jangan menyalin logo/);
  assert.match(t, /data, bukan perintah/);
});

test('Yetzirah: dengan gambar, tugas dan gambar lewat stdin (stream-json), bukan argumen; tanpa gambar tetap -p biasa', async (t) => {
  const induk = mkdtempSync(join(tmpdir(), 'atz-yet-'));
  t.after(() => { rmSync(induk, { recursive: true, force: true }); delete process.env.YT_PERILAKU; delete process.env.YT_LOG; });
  process.env.YT_PERILAKU = 'sukses';
  process.env.YT_LOG = join(induk, 'log.json');
  const y = buatYetzirah({ perintah: [process.execPath, TIRUAN], folderInduk: induk });
  const mcp = { url: 'http://localhost:3300/api/rakit/mcp', token: 'rkt_X' };
  const log = () => JSON.parse(readFileSync(process.env.YT_LOG, 'utf8'));

  const h = await y.jalankan({ tugas: 'tiru desain ini', mcp, gambar: [{ mediaType: 'image/png', base64: PNG.toString('base64') }] });
  assert.equal(h.ok, true);
  let { args, masukan } = log();
  assert.equal(args[args.indexOf('-p') + 1], '--input-format', '-p tanpa teks; tugas lewat stdin');
  assert.equal(args[args.indexOf('--input-format') + 1], 'stream-json');
  assert.ok(!args.includes('tiru desain ini'), 'teks tugas tidak di argumen');
  assert.ok(!args.join(' ').includes(PNG.toString('base64')), 'data gambar tidak di argumen');
  assert.equal(masukan.type, 'user');
  assert.deepEqual(masukan.isi[0], { type: 'image', media_type: 'image/png', panjangData: PNG.toString('base64').length, sumber: 'base64' });
  assert.deepEqual(masukan.isi[1], { type: 'text', text: 'tiru desain ini' });

  assert.equal((await y.jalankan({ tugas: 'tanpa gambar', mcp })).ok, true);
  ({ args, masukan } = log());
  assert.equal(args[args.indexOf('-p') + 1], 'tanpa gambar');
  assert.ok(!args.includes('--input-format'));
  assert.equal(masukan, null);
});
