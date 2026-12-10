// Kendali layar laptop dari HP: atur tampilan, status kasar, dan screenshot sekali ambil. Yang diuji: lingkup, validasi,
// pembersihan jawaban laptop (data tidak tepercaya), dan bahwa gambar tidak pernah masuk log peristiwa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SkemaAturLayar, bersihkanStatusLayar, periksaGambarLayar } from '../src/kendali-layar.js';
import { nyalakan, daftar, auth, kirimJson, sambung } from './bantu.mjs';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('isi gambar palsu'), Buffer.from([0xff, 0xd9])]);

test('SkemaAturLayar: hanya pilihan tampilan; bidang lain atau kosong ditolak', () => {
  assert.equal(SkemaAturLayar.safeParse({ tampilan: 'takeover' }).success, true);
  assert.equal(SkemaAturLayar.safeParse({ suara: false, jedaOtomatis: false, sudut: 'kiri-atas', intensitas: 'tinggi', tampilan: 'maskot' }).success, true);
  for (const buruk of [{}, { tampilan: 'penuh' }, { intensitas: 3 }, { suara: 'ya' }, { izinLihatLayar: true }, { tampilan: 'efek', tampakDiRekaman: true }, { sudut: 'tengah' }]) {
    assert.equal(SkemaAturLayar.safeParse(buruk).success, false, JSON.stringify(buruk));
  }
});

test('bersihkanStatusLayar: nilai asing diganti bawaan dan tidak ada bidang tambahan yang lolos', () => {
  const s = bersihkanStatusLayar({ tampilan: 'toString', intensitas: 'maks', sudut: 5, suara: 'ya', keadaanLayar: '<b>', presentasi: 1, jumlahLayar: 9999, terakhirDilihat: 'kemarin', rahasia: 'x', izinLihatLayar: 'true' });
  assert.deepEqual(s, { tampilan: 'efek', intensitas: 'sedang', sudut: 'kanan-bawah', suara: false, jedaOtomatis: true, efekDimatikan: false, keadaanLayar: 'tak-diketahui', presentasi: false, izinLihatLayar: false, jumlahLayar: 16, terakhirDilihat: null });
  const t = bersihkanStatusLayar({ tampilan: 'maskot', intensitas: 'tinggi', sudut: 'kiri-atas', suara: true, jedaOtomatis: false, efekDimatikan: true, keadaanLayar: 'penuh', presentasi: true, izinLihatLayar: true, jumlahLayar: 2, terakhirDilihat: '2026-12-05T05:00:00Z' });
  assert.equal(t.tampilan, 'maskot'); assert.equal(t.jedaOtomatis, false); assert.equal(t.keadaanLayar, 'penuh'); assert.equal(t.terakhirDilihat, '2026-12-05T05:00:00.000Z');
  assert.deepEqual(bersihkanStatusLayar(null).tampilan, 'efek');
});

test('periksaGambarLayar: hanya JPEG base64 yang sah dan tidak terlalu besar', () => {
  assert.deepEqual(periksaGambarLayar({ gambar: JPEG.toString('base64') }), JPEG);
  for (const buruk of [null, {}, { gambar: '' }, { gambar: 5 }, { gambar: 'bukan base64 !!' }, { gambar: Buffer.from('<html>').toString('base64') }, { gambar: Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64') }, { gambar: Buffer.alloc(3 * 1024 * 1024, 0xff).toString('base64') }]) {
    assert.equal(periksaGambarLayar(buruk), null, JSON.stringify(buruk)?.slice(0, 40));
  }
});

/** Layar laptop palsu: menjawab perintah layar_* lewat POST /presentasi/hasil. */
function layarPalsu(t, s, tokenLayar, { jawab }) {
  const layar = sambung(t, s, tokenLayar);
  const diproses = new Set();
  const pewaktu = setInterval(async () => {
    for (const m of layar.pesan.filter((p) => p.jenis === 'presentasi.alat' && !diproses.has(p.data.id))) {
      diproses.add(m.data.id);
      const { id, ...perintah } = m.data;
      const h = await jawab(perintah);
      await kirimJson(s, '/presentasi/hasil', tokenLayar, { id, ...h });
    }
  }, 10);
  t.after(() => clearInterval(pewaktu));
  return layar;
}

test('REST: status tanpa layar tersambung, lalu dengan layar; hanya perangkat kendali', async (t) => {
  const s = await nyalakan(t, { waktuLayarMs: 500 });
  const hp = daftar(s).token, tokenLayar = daftar(s, 'lihat', 'layar').token;
  assert.equal((await fetch(s.url('/layar/status'))).status, 401);
  assert.equal((await fetch(s.url('/layar/status'), { headers: auth(tokenLayar) })).status, 403);
  assert.equal((await kirimJson(s, '/layar/atur', tokenLayar, { tampilan: 'maskot' })).status, 403);
  assert.equal((await fetch(s.url('/layar/tangkap'), { headers: auth(tokenLayar) })).status, 403);

  const sebelum = await (await fetch(s.url('/layar/status'), { headers: auth(hp) })).json();
  assert.deepEqual(sebelum, { terhubung: false, privat: false, presentasi: null, layar: null, laptop: null });
  assert.equal((await fetch(s.url('/layar/tangkap'), { headers: auth(hp) })).status, 502, 'tanpa layar tersambung');

  const layar = layarPalsu(t, s, tokenLayar, { jawab: async () => ({ ok: true, data: { tampilan: 'efek', intensitas: 'sedang', suara: false, jedaOtomatis: true, sudut: 'kanan-bawah', efekDimatikan: false, keadaanLayar: 'normal', presentasi: false, izinLihatLayar: false, jumlahLayar: 2, terakhirDilihat: null, rahasia: 'x' } }) });
  await layar.tunggu(1);
  const r = await (await fetch(s.url('/layar/status'), { headers: auth(hp) })).json();
  assert.equal(r.terhubung, true);
  assert.equal(r.laptop.keadaanLayar, 'normal'); assert.equal(r.laptop.jumlahLayar, 2);
  assert.ok(!('rahasia' in r.laptop), 'bidang asing dari laptop tidak diteruskan');
});

test('REST: atur tampilan diteruskan ke laptop dengan validasi; jawaban laptop menjadi status baru', async (t) => {
  const s = await nyalakan(t, { waktuLayarMs: 500 });
  const hp = daftar(s).token, tokenLayar = daftar(s, 'lihat', 'layar').token;
  const diterima = [];
  const layar = layarPalsu(t, s, tokenLayar, { jawab: async (p) => { diterima.push(p); return p.aksi === 'layar_atur' ? { ok: true, data: { tampilan: p.tampilan ?? 'efek' } } : { ok: false, galat: 'Mode tampilan tidak dikenal.' }; } });
  await layar.tunggu(1);
  const ok = await kirimJson(s, '/layar/atur', hp, { tampilan: 'takeover', suara: true });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).laptop.tampilan, 'takeover');
  assert.deepEqual(diterima, [{ aksi: 'layar_atur', tampilan: 'takeover', suara: true }]);
  for (const buruk of [{}, { tampilan: 'rahasia' }, { izinLihatLayar: true }, { tampilan: 'efek', tampakDiRekaman: true }]) {
    assert.equal((await kirimJson(s, '/layar/atur', hp, buruk)).status, 400, JSON.stringify(buruk));
  }
  assert.equal(diterima.length, 1, 'permintaan tak sah tidak sampai ke laptop');
});

test('REST: screenshot sebagai JPEG tanpa cache; ditolak laptop = 502 dengan pesan; gambar palsu = 502; tidak masuk log', async (t) => {
  const s = await nyalakan(t, { waktuLayarMs: 500 });
  const hp = daftar(s).token, tokenLayar = daftar(s, 'lihat', 'layar').token;
  let mode = 'ok';
  const layar = layarPalsu(t, s, tokenLayar, { jawab: async () => {
    if (mode === 'ok') return { ok: true, data: { gambar: JPEG.toString('base64'), lebar: 1600, tinggi: 900 } };
    if (mode === 'izin') return { ok: false, galat: 'Belum diizinkan di laptop.' };
    return { ok: true, data: { gambar: Buffer.from('<script>alert(1)</script>').toString('base64') } };
  } });
  await layar.tunggu(1);
  const r = await fetch(s.url('/layar/tangkap'), { headers: auth(hp) });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.match(r.headers.get('cache-control') ?? '', /no-store/);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), JPEG);
  mode = 'izin';
  const ditolak = await fetch(s.url('/layar/tangkap'), { headers: auth(hp) });
  assert.equal(ditolak.status, 502); assert.equal((await ditolak.json()).galat, 'Belum diizinkan di laptop.');
  mode = 'palsu';
  assert.equal((await fetch(s.url('/layar/tangkap'), { headers: auth(hp) })).status, 502);
  const semua = JSON.stringify(s.penyimpanan.sejak(0));
  assert.ok(!semua.includes(JPEG.toString('base64')) && !semua.includes('layar_tangkap'), 'gambar dan perintah layar tidak disimpan di aliran peristiwa');
});
