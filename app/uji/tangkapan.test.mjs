// Screenshot di klien: pesan gambar di obrolan, pengambilan lewat token, dan layar lihat tidak menerimanya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buatKlien } from '../src/klien.js';
import { buatAssiah } from '../../server/src/assiah.js';
import { nyalakan, llmPalsu, tungguSampai } from '../../server/uji/bantu.mjs';

const PNG = Buffer.from('89504e470d0a1a0a00112233', 'hex');
const PERSONA = resolve(fileURLToPath(new URL('../../persona/assiah.md', import.meta.url)));
const simpananMemori = () => { const m = new Map(); return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v), remove: (k) => m.delete(k) }; };

function luncurPalsu() {
  const FRAME = {};
  return async () => {
    let handler; let url = 'about:blank';
    const halaman = {
      on() {}, isClosed: () => false, mainFrame: () => FRAME, url: () => url, title: async () => 'Contoh', waitForLoadState: async () => {},
      evaluate: async () => 'teks', screenshot: async () => PNG, close: async () => {},
      async goto(a) { await handler({ request: () => ({ url: () => a, isNavigationRequest: () => true, frame: () => FRAME }), abort: () => {}, continue: () => {} }); url = a; },
    };
    const konteks = { route: async (_p, h) => { handler = h; }, newPage: async () => halaman, on() {} };
    return { newContext: async () => konteks, close: async () => {} };
  };
}

test('screenshot muncul sebagai pesan gambar di obrolan kendali, bisa diambil dengan token, dan tidak sampai ke layar lihat', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'atz-kl-tk-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const llm = llmPalsu((_a, n) => (n === 1 ? { teks: '', pemakaian: null, panggilan: [{ id: 'a', nama: 'buka_halaman', argumenMentah: JSON.stringify({ url: 'https://contoh.org/' }) }] }
    : n === 2 ? { teks: '', pemakaian: null, panggilan: [{ id: 'b', nama: 'screenshot_halaman', argumenMentah: '{}' }] } : { teks: 'Sudah.', pemakaian: null, panggilan: [] }));
  const s = await nyalakan(t, { llm, assiah: buatAssiah({ berkasPersona: PERSONA, folderTangkapan: folder, luncurkan: luncurPalsu() }), folderTangkapan: folder });
  const buat = (lingkup, nama) => {
    const k = buatKlien({ simpan: simpananMemori(), basis: `http://127.0.0.1:${s.port}`, jeda: [20, 40], batasSenyapMs: 60_000 });
    t.after(() => k.tutup());
    return k.pasangkan(s.autentikasi.buatKode(lingkup).kode, nama).then(() => k);
  };
  const kendali = await buat('kendali', 'HP'); const lihat = await buat('lihat', 'Layar');
  await tungguSampai(() => kendali.ambil().fase === 'terhubung' && lihat.ambil().fase === 'terhubung', 3000, 'tidak tersambung');

  await kendali.kirim('lihat contoh', 'ass');
  await tungguSampai(() => kendali.ambil().keadaan.izin.length === 1, 3000, 'izin tidak muncul');
  await kendali.putuskanIzin(kendali.ambil().keadaan.izin[0].izinId, 'ya');
  await tungguSampai(() => kendali.ambil().keadaan.mode === 'selesai', 3000, 'tugas tidak selesai');

  const g = kendali.ambil().pesan.find((m) => m.d === 'gambar');
  assert.ok(g, 'pesan gambar ada');
  assert.equal(g.a, 'ass');
  assert.match(g.gambar, /^tk_[0-9a-f]{10}$/);
  assert.equal(g.teks, 'Contoh');

  const r = await kendali.ambilTangkapan(g.gambar);
  assert.equal(r.ok, true);
  assert.match(r.url, /^blob:/);
  URL.revokeObjectURL(r.url);
  assert.equal((await kendali.ambilTangkapan('tk_0000000000')).ok, false);

  assert.ok(!lihat.ambil().pesan.some((m) => m.d === 'gambar'), 'layar lihat tidak punya pesan gambar');
  assert.equal((await lihat.ambilTangkapan(g.gambar)).ok, false, 'layar lihat tidak boleh mengambil gambarnya');
});
