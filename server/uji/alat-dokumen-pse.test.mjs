// ambil_dokumen_pse: berkas dokumen final PSE diantar ke Kotak oleh server, isinya tidak pernah masuk ke model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buatAlatDokumenPse } from '../src/alat/dokumen-pse.js';

const ID = '0f8c3a52-7f1e-4c55-9b0e-3d2a1c4b5e6f';
const PDF = Buffer.from('%PDF-1.4 isi rahasia manual\n%%EOF');

/** @param {import('node:test').TestContext} t @param {{ mode?: string | null, status?: number, nama?: string, isi?: Buffer, panjangPalsu?: number }} [o] */
async function psePalsu(t, o = {}) {
  const log = [];
  const server = createServer((req, res) => {
    log.push({ url: req.url, auth: req.headers.authorization });
    const mode = 'mode' in o ? o.mode : 'dummy';
    const h = { ...(mode ? { 'X-Mode-Data': mode } : {}) };
    if (o.status) { res.writeHead(o.status, { ...h, 'Content-Type': 'application/json' }); res.end('{"error":"x"}'); return; }
    const isi = o.isi ?? PDF;
    res.writeHead(200, { ...h, 'Content-Type': 'application/pdf', 'Content-Length': String(o.panjangPalsu ?? isi.length), 'Content-Disposition': `attachment; filename="${o.nama ?? 'manual-book-spmb.pdf'}"` });
    res.end(o.panjangPalsu ? undefined : isi);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
  t.after(() => new Promise((r) => server.close(() => r(undefined))));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  return { url: `http://127.0.0.1:${port}`, log };
}

function kotak(t) {
  const d = mkdtempSync(join(tmpdir(), 'atz-dok-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
}

test('dokumen PSE: berkas disimpan ke Kotak, model hanya menerima nama dan ukuran, tanpa izin', async (t) => {
  const p = await psePalsu(t);
  const folder = kotak(t);
  const a = buatAlatDokumenPse({ url: p.url, token: 'pse_prb_x', folderKotak: folder, modeWajib: 'dummy' });
  assert.equal(a.perluIzin('ambil_dokumen_pse', { id: ID }), false);
  const h = await a.jalankan('ambil_dokumen_pse', { id: ID });
  assert.equal(h.ok, true);
  assert.match(h.teks, /manual-book-spmb\.pdf/);
  assert.doesNotMatch(h.teks, /rahasia/, 'isi berkas tidak boleh sampai ke model');
  assert.deepEqual(readFileSync(join(folder, 'manual-book-spmb.pdf')), PDF);
  assert.equal(p.log[0].url, `/api/agent/v1/saya/dokumen/${ID}/berkas`);
  assert.equal(p.log[0].auth, 'Bearer pse_prb_x');

  // Diambil lagi: tidak menimpa, diberi akhiran.
  assert.equal((await a.jalankan('ambil_dokumen_pse', { id: ID })).ok, true);
  assert.deepEqual(readdirSync(folder).sort(), ['manual-book-spmb (2).pdf', 'manual-book-spmb.pdf']);
});

test('dokumen PSE: id tidak sah ditolak tanpa memanggil PSE; nama berbahaya dibersihkan', async (t) => {
  const p = await psePalsu(t, { nama: '../../evil.exe' });
  const folder = kotak(t);
  const a = buatAlatDokumenPse({ url: p.url, token: 'k', folderKotak: folder });
  assert.equal((await a.jalankan('ambil_dokumen_pse', { id: '../x' })).ok, false);
  assert.equal(p.log.length, 0);
  const h = await a.jalankan('ambil_dokumen_pse', { id: ID });
  assert.equal(h.ok, false, 'berkas yang bisa dijalankan ditolak Kotak');
  assert.deepEqual(readdirSync(folder), []);
});

test('dokumen PSE: mode data salah, 403, 404, dan berkas terlalu besar tidak menyimpan apa pun', async (t) => {
  const folder = kotak(t);
  for (const [o, pola] of /** @type {const} */ ([[{ mode: 'asli' }, /dummy/], [{ status: 403 }, /DOKUMEN_FINAL_BACA/], [{ status: 404 }, /tidak ditemukan/], [{ panjangPalsu: 999_999_999 }, /terlalu besar/]])) {
    const p = await psePalsu(t, o);
    const h = await buatAlatDokumenPse({ url: p.url, token: 'k', folderKotak: folder, modeWajib: 'dummy' }).jalankan('ambil_dokumen_pse', { id: ID });
    assert.equal(h.ok, false);
    assert.match(h.teks, pola);
  }
  const besar = await psePalsu(t, { isi: Buffer.alloc(2048, 1) });
  const h = await buatAlatDokumenPse({ url: besar.url, token: 'k', folderKotak: folder, batasByte: 1024 }).jalankan('ambil_dokumen_pse', { id: ID });
  assert.equal(h.ok, false);
  assert.deepEqual(readdirSync(folder), []);
});
