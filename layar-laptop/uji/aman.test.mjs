// Aturan keamanan jendela presentasi alamat web di klien desktop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KODE_TOMBOL, asalInternalDariEnv, bacaAsalInternal, blokirPermintaan, hostLokal, sekeluarga, urlPresentasiSah } from '../src/aman.mjs';

test('hostLokal: localhost, jaringan pribadi, IPv6 lokal, dan nama tanpa titik', () => {
  for (const h of ['localhost', 'a.localhost', 'nas.local', 'x.internal', 'router.lan', 'laptop.tailnet.ts.net', '127.0.0.1', '10.0.0.5', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '[::1]', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', 'intranet', ''])
    assert.equal(hostLokal(h), true, h);
  for (const h of ['example.com', 'docs.google.com', '8.8.8.8', '172.32.0.1', '2606:4700:4700::1111'])
    assert.equal(hostLokal(h), false, h);
});

test('urlPresentasiSah: hanya https publik; fragmen dan query boleh', () => {
  assert.equal(urlPresentasiSah('https://docs.google.com/presentation/d/e/abc/pub?start=false#slide=id.p')?.hostname, 'docs.google.com');
  for (const u of ['http://example.com/', 'https://localhost/', 'https://127.0.0.1/', 'https://u:p@example.com/', 'https://example.com:8080/', 'file:///C:/x', 'javascript:alert(1)', 'https://example.com/a b', '', null, 7, 'https://' + 'a'.repeat(2000) + '.com'])
    assert.equal(urlPresentasiSah(u), null, String(u));
});

test('sekeluarga: host sama atau subdomain; www diabaikan; host lain ditolak', () => {
  assert.equal(sekeluarga('slides.example.com', 'slides.example.com'), true);
  assert.equal(sekeluarga('example.com', 'www.example.com'), true);
  assert.equal(sekeluarga('www.example.com', 'example.com'), true);
  assert.equal(sekeluarga('example.com', 'cdn.example.com'), true);
  assert.equal(sekeluarga('docs.google.com', 'accounts.google.com'), false);
  assert.equal(sekeluarga('example.com', 'evilexample.com'), false);
  assert.equal(sekeluarga('example.com', 'example.com.evil.org'), false);
});

test('blokirPermintaan: hanya https/wss/data/blob ke tujuan publik', () => {
  for (const u of ['https://cdn.example.com/a.js', 'wss://live.example.com/s', 'data:text/plain,hai', 'blob:https://example.com/uuid'])
    assert.equal(blokirPermintaan(u), false, u);
  for (const u of ['http://example.com/', 'ws://example.com/', 'ftp://example.com/', 'file:///C:/x', 'https://127.0.0.1:4747/saya', 'https://localhost/', 'https://192.168.1.1/', 'https://169.254.169.254/', 'bukan url'])
    assert.equal(blokirPermintaan(u), true, u);
});

test('KODE_TOMBOL memuat tepat tombol navigasi yang diizinkan server', () => {
  assert.deepEqual(Object.keys(KODE_TOMBOL).sort(), ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp', 'Space']);
});

test('periksaPenunjuk: hanya bentuk dan batas yang sah; geserPenunjuk menjaga posisi di dalam layar', async () => {
  const { periksaPenunjuk, geserPenunjuk } = await import('../src/aman.mjs');
  assert.deepEqual(periksaPenunjuk({ aksi: 'gerak', dx: 0.1, dy: -0.2 }), { aksi: 'gerak', dx: 0.1, dy: -0.2 });
  assert.deepEqual(periksaPenunjuk({ aksi: 'klik', ganda: true }), { aksi: 'klik', ganda: true });
  assert.deepEqual(periksaPenunjuk({ aksi: 'klik' }), { aksi: 'klik', ganda: false });
  assert.deepEqual(periksaPenunjuk({ aksi: 'gulir', dy: 12.6 }), { aksi: 'gulir', dy: 13 });
  for (const x of [null, 'x', 5, {}, { aksi: 'tarik' }, { aksi: 'gerak', dx: 2, dy: 0 }, { aksi: 'gerak', dx: NaN, dy: 0 }, { aksi: 'gerak', dx: '0.1', dy: 0 }, { aksi: 'gulir', dy: 5000 }, { aksi: 'gulir', dy: Infinity }])
    assert.equal(periksaPenunjuk(x), null, JSON.stringify(x));
  assert.deepEqual(geserPenunjuk({ x: 0.5, y: 0.5 }, 0.25, -0.25), { x: 0.75, y: 0.25 });
  assert.deepEqual(geserPenunjuk({ x: 0.9, y: 0.1 }, 0.5, -0.5), { x: 1, y: 0 });
});

test('asalInternalDariEnv: ATZILUTH_ASAL_INTERNAL didahulukan, lalu RAKIT_URL; komentar, kutip, dan baris lain diabaikan', () => {
  assert.equal(asalInternalDariEnv('PORT=4747\nRAKIT_URL=http://localhost:3300\nRAKIT_TOKEN=rahasia\n'), 'http://localhost:3300');
  assert.equal(asalInternalDariEnv('RAKIT_URL="http://localhost:3300"  # dummy\r\nATZILUTH_ASAL_INTERNAL=http://localhost:3200,http://localhost:3201\r\n'), 'http://localhost:3200,http://localhost:3201');
  assert.equal(asalInternalDariEnv('# RAKIT_URL=http://localhost:3300\nRAKIT_URL=\nXRAKIT_URL=http://x.test'), '', 'komentar, kosong, dan nama mirip tidak dihitung');
  assert.equal(asalInternalDariEnv(''), '');
  assert.deepEqual(bacaAsalInternal(asalInternalDariEnv('RAKIT_URL=http://localhost:3300/')), ['http://localhost:3300']);
  assert.deepEqual(bacaAsalInternal(asalInternalDariEnv('RAKIT_URL=http://user:pw@localhost:3300')), [], 'kredensial ditolak seperti biasa');
  // Hanya asal yang terdaftar yang lolos; alamat lokal lain tetap tertolak.
  const asal = bacaAsalInternal(asalInternalDariEnv('RAKIT_URL=http://localhost:3300'));
  assert.ok(urlPresentasiSah('http://localhost:3300/masuk-pse?tiket=x', asal));
  assert.equal(urlPresentasiSah('http://localhost:9999/', asal), null);
  assert.equal(urlPresentasiSah('http://localhost:3300/', []), null, 'tanpa asal internal: ditolak (penyebab dashboard tak tampil)');
});
