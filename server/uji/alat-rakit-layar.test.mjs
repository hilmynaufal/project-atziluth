// tampilkan_rakit dan asal internal presentasi: halaman Rakit dibuka di layar laptop lewat tiket sekali pakai yang tidak
// pernah sampai ke model; hanya asal Rakit yang dikonfigurasi yang boleh lokal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { buatAlatTampilkanRakit, tujuanSah } from '../src/alat/rakit-layar.js';
import { normalkanAsal, periksaUrl, urlInternal } from '../src/presentasi.js';
import { bacaAsalInternal, blokirPermintaan, urlPresentasiSah } from '../../layar-laptop/src/aman.mjs';

const publik = async () => true;

test('asal internal: dinormalkan, hanya asal persis yang lolos, localhost lain tetap ditolak', async () => {
  const asal = normalkanAsal(['http://localhost:3200/', 'ftp://x', 'bukan url', 'http://u:p@localhost:1']);
  assert.deepEqual(asal, ['http://localhost:3200']);
  assert.ok(urlInternal('http://localhost:3200/masuk-pse?tiket=abc', asal));
  assert.equal(urlInternal('http://localhost:3201/', asal), null);
  assert.equal(urlInternal('http://127.0.0.1:3200/', asal), null);
  assert.equal(urlInternal('http://localhost:3200/', []), null);
  assert.equal((await periksaUrl('http://localhost:3200/menu/x', publik, asal)).ok, true);
  assert.equal((await periksaUrl('http://localhost:4747/', publik, asal)).ok, false, 'server Atziluth tidak boleh');
  assert.equal((await periksaUrl('http://localhost:3200/menu/x', publik)).ok, false, 'tanpa konfigurasi tetap ditolak');
});

test('layar laptop: asal internal hanya untuk jendela yang dibuka dari asal itu', () => {
  const asal = bacaAsalInternal('http://localhost:3200, ftp://x ,');
  assert.deepEqual(asal, ['http://localhost:3200']);
  assert.ok(urlPresentasiSah('http://localhost:3200/masuk-pse?tiket=a', asal));
  assert.equal(urlPresentasiSah('http://localhost:3200/', []), null);
  assert.equal(urlPresentasiSah('http://localhost:4747/', asal), null);
  // Jendela internal: Rakit dan CDN https boleh, jaringan lokal lain tetap diblokir.
  assert.equal(blokirPermintaan('http://localhost:3200/api/data', ['http://localhost:3200']), false);
  assert.equal(blokirPermintaan('https://cdn.jsdelivr.net/npm/chart.js', ['http://localhost:3200']), false);
  assert.equal(blokirPermintaan('http://localhost:4747/peristiwa', ['http://localhost:3200']), true);
  // Jendela biasa tidak mendapat pengecualian.
  assert.equal(blokirPermintaan('http://localhost:3200/api/data'), true);
});

test('tujuan Rakit: hanya jalur relatif yang aman', () => {
  for (const ok of ['/menu/sppg-ringkasan', '/a/12', '/rakit/3?tab=isi']) assert.equal(tujuanSah(ok), true, ok);
  for (const salah of ['menu/x', '//evil.test/x', 'https://evil.test', '/menu/../admin', '/menu x', '/a\\b', 42, '/' + 'x'.repeat(250)]) assert.equal(tujuanSah(salah), false, String(salah));
});

/** @param {import('node:test').TestContext} t @param {{ mode?: string | null, status?: number, url?: (asal: string) => string }} [o] */
async function rakitPalsu(t, o = {}) {
  const log = [];
  const server = createServer((req, res) => {
    let badan = '';
    req.on('data', (c) => { badan += c; });
    req.on('end', () => {
      log.push({ url: req.url, auth: req.headers.authorization, badan: JSON.parse(badan || '{}') });
      const mode = 'mode' in o ? o.mode : 'dummy';
      const h = { 'Content-Type': 'application/json', ...(mode ? { 'X-Mode-Data': mode } : {}) };
      if (o.status) { res.writeHead(o.status, h); res.end('{"error":"x"}'); return; }
      const asal = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
      res.writeHead(200, h);
      res.end(JSON.stringify({ data: { url: o.url ? o.url(asal) : `${asal}/masuk-pse?tiket=RAHASIA-TIKET` } }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
  t.after(() => new Promise((r) => server.close(() => r(undefined))));
  return { url: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, log };
}

function kendaliPalsu(terhubung = true) {
  const dibuka = [];
  return { dibuka, kendali: { bukaUrl: async (/** @type {string} */ u) => { dibuka.push(u); return { ok: /** @type {const} */ (true), host: 'x' }; }, layarTerhubung: () => terhubung } };
}

test('tampilkan_rakit: selalu lewat izin; tiket dibuka di layar tetapi tidak muncul di hasil untuk model', async (t) => {
  const r = await rakitPalsu(t);
  const { dibuka, kendali } = kendaliPalsu();
  const alat = buatAlatTampilkanRakit({ url: r.url, token: 'rkt_prb_x', modeWajib: 'dummy' })(kendali);
  assert.equal(alat.perluIzin('tampilkan_rakit', { tujuan: '/menu/sppg' }), true);
  assert.equal((await alat.jalankan('tampilkan_rakit', { tujuan: '/menu/sppg' })).ok, false, 'tanpa izin tidak jalan');
  assert.equal(r.log.length, 0);

  assert.equal(alat.rencana('tampilkan_rakit', { tujuan: 'https://evil.test' }).ok, false);
  const rc = alat.rencana('tampilkan_rakit', { tujuan: '/menu/sppg' });
  assert.equal(rc.ok, true);
  if (!rc.ok) return;
  assert.match(rc.izin.rinci, /\/menu\/sppg/);
  const h = await rc.terapkan();
  assert.equal(h.ok, true);
  assert.doesNotMatch(h.teks + h.ringkas, /RAHASIA-TIKET|tiket=/);
  assert.deepEqual(dibuka, [`${r.url}/masuk-pse?tiket=RAHASIA-TIKET`]);
  assert.deepEqual(r.log[0], { url: '/api/rakit/saya/tiket', auth: 'Bearer rkt_prb_x', badan: { tujuan: '/menu/sppg' } });
});

test('tampilkan_rakit: layar putus, mode salah, alamat di luar asal Rakit, dan 404 tidak membuka apa pun', async (t) => {
  const terapkan = async (/** @type {any} */ alat) => { const rc = alat.rencana('tampilkan_rakit', { tujuan: '/menu/x' }); return rc.ok ? rc.terapkan() : rc.hasil; };

  const r1 = await rakitPalsu(t);
  const putus = kendaliPalsu(false);
  assert.match((await terapkan(buatAlatTampilkanRakit({ url: r1.url, token: 'k' })(putus.kendali))).teks, /tidak tersambung/);
  assert.equal(r1.log.length, 0, 'tiket tidak diminta bila layar tidak tersambung');

  for (const [o, pola] of /** @type {const} */ ([[{ mode: 'asli' }, /dummy/], [{ status: 404 }, /tidak ditemukan/], [{ url: () => 'https://evil.test/masuk' }, /di luar asal/]])) {
    const r = await rakitPalsu(t, o);
    const k = kendaliPalsu();
    const h = await terapkan(buatAlatTampilkanRakit({ url: r.url, token: 'k', modeWajib: 'dummy' })(k.kendali));
    assert.equal(h.ok, false);
    assert.match(h.teks, pola);
    assert.deepEqual(k.dibuka, []);
  }
});
