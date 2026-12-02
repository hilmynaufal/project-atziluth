import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket as WsKlien } from 'ws';
import { Penyimpanan } from '../src/penyimpanan.js';
import { Autentikasi, MASA_KODE_MS } from '../src/autentikasi.js';
import { buatAplikasi } from '../src/aplikasi.js';

const AWAL = Date.parse('2026-12-02T09:00:00Z');
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
async function tungguSampai(kondisi, ms = 2000) {
  const batas = Date.now() + ms;
  while (!kondisi() && Date.now() < batas) await tidur(10);
  assert.ok(kondisi(), 'kondisi tidak terpenuhi tepat waktu');
}

// ---------- Unit: Autentikasi ----------

function buatUnit() {
  let sekarang = AWAL;
  const penyimpanan = new Penyimpanan();
  const a = new Autentikasi(penyimpanan.db, () => new Date(sekarang));
  return { a, penyimpanan, maju: (ms) => { sekarang += ms; } };
}

test('kode pairing hanya bisa ditukar sekali', () => {
  const { a } = buatUnit();
  const { kode } = a.buatKode('kendali');
  assert.match(kode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const pertama = a.tukarKode(kode, 'HP');
  assert.ok(pertama);
  assert.match(pertama.token, /^atz_[A-Za-z0-9_-]{43}$/);
  assert.equal(a.tukarKode(kode, 'HP lain'), null);
});

test('kode salah, terlalu pendek, atau kosong ditolak', () => {
  const { a } = buatUnit();
  a.buatKode();
  assert.equal(a.tukarKode('AAAA-BBBB', 'HP'), null);
  assert.equal(a.tukarKode('ABC', 'HP'), null);
  assert.equal(a.tukarKode('', 'HP'), null);
});

test('kode kedaluwarsa setelah 5 menit, masih sah tepat sebelumnya', () => {
  const u1 = buatUnit();
  const k1 = u1.a.buatKode();
  u1.maju(MASA_KODE_MS - 1000);
  assert.ok(u1.a.tukarKode(k1.kode, 'HP'));

  const u2 = buatUnit();
  const k2 = u2.a.buatKode();
  u2.maju(MASA_KODE_MS + 1000);
  assert.equal(u2.a.tukarKode(k2.kode, 'HP'), null);
});

test('kode diterima tanpa memandang huruf besar dan tanda hubung', () => {
  const { a } = buatUnit();
  const { kode } = a.buatKode();
  assert.ok(a.tukarKode(kode.toLowerCase().replace('-', ' '), 'HP'));
});

test('lingkup perangkat ditentukan oleh kode, bukan oleh peminta', () => {
  const { a } = buatUnit();
  assert.equal(a.tukarKode(a.buatKode('lihat').kode, 'TV').perangkat.lingkup, 'lihat');
  assert.equal(a.tukarKode(a.buatKode('kendali').kode, 'HP').perangkat.lingkup, 'kendali');
  assert.throws(() => a.buatKode('admin'));
});

test('token dan kode polos tidak tersimpan di DB, hanya hash', () => {
  const { a, penyimpanan } = buatUnit();
  const { kode } = a.buatKode();
  const { token } = a.tukarKode(kode, 'HP');
  let isi = '';
  for (const tabel of ['perangkat', 'kode_pairing', 'pengaturan']) isi += JSON.stringify(penyimpanan.db.prepare(`SELECT * FROM ${tabel}`).all());
  assert.ok(!isi.includes(token), 'token polos ditemukan di DB');
  assert.ok(!isi.includes(token.slice(4)), 'isi token ditemukan di DB');
  assert.ok(!isi.includes(kode.replace('-', '')), 'kode polos ditemukan di DB');
});

test('cariToken: token sah dikenali; salah, kosong, dan terlalu panjang tidak', () => {
  const { a } = buatUnit();
  const { token, perangkat } = a.tukarKode(a.buatKode().kode, 'HP');
  assert.deepEqual(a.cariToken(token), perangkat);
  assert.equal(a.cariToken(token + 'x'), null);
  assert.equal(a.cariToken(''), null);
  assert.equal(a.cariToken(undefined), null);
  assert.equal(a.cariToken('a'.repeat(5000)), null);
});

test('cabut: token langsung tidak berlaku; mencabut dua kali mengembalikan false', () => {
  const { a } = buatUnit();
  const { token, perangkat } = a.tukarKode(a.buatKode().kode, 'HP');
  assert.equal(a.cabut(perangkat.id), true);
  assert.equal(a.cariToken(token), null);
  assert.equal(a.masihAktif(perangkat.id), false);
  assert.equal(a.cabut(perangkat.id), false);
  assert.equal(a.cabut('dev_tidakada'), false);
});

test('adaPerangkatAktif dan adaKodeAktif', () => {
  const { a } = buatUnit();
  assert.equal(a.adaPerangkatAktif(), false);
  assert.equal(a.adaKodeAktif(), false);
  const { kode } = a.buatKode();
  assert.equal(a.adaKodeAktif(), true);
  const { perangkat } = a.tukarKode(kode, 'HP');
  assert.equal(a.adaKodeAktif(), false);
  assert.equal(a.adaPerangkatAktif(), true);
  a.cabut(perangkat.id);
  assert.equal(a.adaPerangkatAktif(), false);
});

test('mode privat tersimpan', () => {
  const { a } = buatUnit();
  assert.equal(a.ambilPrivat(), false);
  a.setPrivat(true);
  assert.equal(a.ambilPrivat(), true);
});

// ---------- Integrasi: HTTP dan WebSocket ----------

async function nyalakan(t, opsi = {}) {
  let sekarang = AWAL;
  const s = await buatAplikasi({ statusMs: 0, detakMs: 0, jam: () => new Date(sekarang), ...opsi });
  await s.app.listen({ host: '127.0.0.1', port: 0 });
  s.port = s.app.server.address().port;
  s.maju = (ms) => { sekarang += ms; };
  s.url = (j) => `http://127.0.0.1:${s.port}${j}`;
  t.after(() => s.tutup());
  return s;
}

const daftar = (s, lingkup = 'kendali', nama = 'uji') => s.autentikasi.tukarKode(s.autentikasi.buatKode(lingkup).kode, nama);
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const kirimJson = (s, jalur, token, badan, metode = 'POST') => fetch(s.url(jalur), {
  method: metode,
  headers: { ...(badan === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? auth(token) : {}) },
  body: badan === undefined ? undefined : JSON.stringify(badan),
});

/** Mengembalikan 'terbuka' bila tersambung, atau kode status HTTP penolakan. */
function cobaWs(s, jalur, opsi = {}) {
  return new Promise((selesai) => {
    const ws = new WsKlien(`ws://127.0.0.1:${s.port}${jalur}`, opsi);
    ws.on('open', () => { ws.terminate(); selesai('terbuka'); });
    ws.on('unexpected-response', (_q, r) => { selesai(r.statusCode); ws.terminate(); });
    ws.on('error', () => {});
  });
}

function sambung(t, s, token, query = '') {
  const ws = new WsKlien(`ws://127.0.0.1:${s.port}/ws${query}`, { headers: auth(token) });
  const pesan = []; let ditutup = false;
  ws.on('message', (d) => pesan.push(JSON.parse(d.toString())));
  ws.on('close', () => { ditutup = true; });
  ws.on('error', () => {});
  t.after(() => ws.terminate());
  return { pesan, ditutup: () => ditutup, tunggu: (n) => tungguSampai(() => pesan.length >= n) };
}

const mintaDenganAsal = (s, jalur, asal) => new Promise((selesai, gagal) => {
  http.get({ host: '127.0.0.1', port: s.port, path: jalur, headers: { Origin: asal } }, (r) => { r.resume(); selesai(r.statusCode); }).on('error', gagal);
});

const mulai = (judul = 'Uji') => ({ asisten: 'atz', tugas: 'tg_1', jenis: 'tugas.mulai', data: { judul, langkahTotal: 2, sumber: 'hp' } });

test('tanpa token, semua rute berautentikasi menolak; /kesehatan tetap publik', async (t) => {
  const s = await nyalakan(t);
  for (const [metode, jalur] of [['GET', '/saya'], ['GET', '/peristiwa'], ['POST', '/tiket'], ['GET', '/perangkat'], ['POST', '/privat'], ['DELETE', '/perangkat/dev_x']]) {
    const r = await fetch(s.url(jalur), { method: metode });
    assert.equal(r.status, 401, `${metode} ${jalur}`);
  }
  assert.equal((await fetch(s.url('/kesehatan'))).status, 200);
});

test('token salah atau bentuk Authorization salah ditolak', async (t) => {
  const s = await nyalakan(t);
  daftar(s);
  for (const h of [auth('atz_salah'), { Authorization: 'Basic abc' }, { Authorization: 'Bearer' }]) {
    assert.equal((await fetch(s.url('/saya'), { headers: h })).status, 401);
  }
});

test('WebSocket tanpa token atau dengan token salah ditolak 401; token sah diterima', async (t) => {
  const s = await nyalakan(t);
  const { token } = daftar(s);
  assert.equal(await cobaWs(s, '/ws'), 401);
  assert.equal(await cobaWs(s, '/ws', { headers: auth('atz_salah') }), 401);
  assert.equal(await cobaWs(s, `/ws?token=${token}`), 401, 'token di URL tidak boleh diterima');
  assert.equal(await cobaWs(s, '/ws', { headers: auth(token) }), 'terbuka');
});

test('pairing lewat HTTP: sukses, lalu kode yang sama ditolak', async (t) => {
  const s = await nyalakan(t);
  const { kode } = s.autentikasi.buatKode('kendali');
  const r1 = await kirimJson(s, '/pairing', null, { kode, nama: 'HP Hype' });
  assert.equal(r1.status, 200);
  const { token, perangkat } = await r1.json();
  assert.equal(perangkat.lingkup, 'kendali');
  const saya = await (await fetch(s.url('/saya'), { headers: auth(token) })).json();
  assert.equal(saya.perangkat.nama, 'HP Hype');
  assert.equal((await kirimJson(s, '/pairing', null, { kode, nama: 'HP lain' })).status, 401);
});

test('pairing: isian tidak lengkap ditolak 400', async (t) => {
  const s = await nyalakan(t);
  assert.equal((await kirimJson(s, '/pairing', null, { kode: 'ABCD-EFGH' })).status, 400);
  assert.equal((await kirimJson(s, '/pairing', null, { nama: 'HP' })).status, 400);
  assert.equal((await kirimJson(s, '/pairing', null, { kode: 'ABCD-EFGH', nama: '   ' })).status, 400);
});

test('pairing: 5 kode salah mengunci percobaan, bahkan untuk kode yang benar, selama semenit', async (t) => {
  const s = await nyalakan(t);
  const { kode } = s.autentikasi.buatKode('kendali');
  for (let i = 0; i < 5; i++) assert.equal((await kirimJson(s, '/pairing', null, { kode: 'AAAA-BBBB', nama: 'x' })).status, 401);
  assert.equal((await kirimJson(s, '/pairing', null, { kode, nama: 'HP' })).status, 429);
  s.maju(61_000);
  assert.equal((await kirimJson(s, '/pairing', null, { kode, nama: 'HP' })).status, 200);
});

test('tiket WebSocket: berlaku sekali, kedaluwarsa dalam 30 detik, dan token tidak ada di URL', async (t) => {
  const s = await nyalakan(t);
  const { token } = daftar(s);
  const ambil = async () => (await (await kirimJson(s, '/tiket', token)).json()).tiket;

  const a = await ambil();
  assert.equal(await cobaWs(s, `/ws?tiket=${a}`), 'terbuka');
  assert.equal(await cobaWs(s, `/ws?tiket=${a}`), 401, 'tiket tidak boleh dipakai dua kali');

  const b = await ambil();
  s.maju(31_000);
  assert.equal(await cobaWs(s, `/ws?tiket=${b}`), 401, 'tiket kedaluwarsa');
  assert.equal(await cobaWs(s, '/ws?tiket=ngawur'), 401);
});

test('tiket milik perangkat yang sudah dicabut tidak berlaku', async (t) => {
  const s = await nyalakan(t);
  const { token, perangkat } = daftar(s);
  const { tiket } = await (await kirimJson(s, '/tiket', token)).json();
  s.autentikasi.cabut(perangkat.id);
  assert.equal(await cobaWs(s, `/ws?tiket=${tiket}`), 401);
});

test('perangkat lihat: bisa membaca dan menyambung, tetapi tidak bisa mengubah apa pun', async (t) => {
  const s = await nyalakan(t);
  const { token } = daftar(s, 'lihat', 'TV');
  assert.equal((await fetch(s.url('/saya'), { headers: auth(token) })).status, 200);
  assert.equal(await cobaWs(s, '/ws', { headers: auth(token) }), 'terbuka');
  assert.equal((await kirimJson(s, '/privat', token, { nyala: true })).status, 403);
  assert.equal((await fetch(s.url('/perangkat'), { headers: auth(token) })).status, 403);
  assert.equal((await kirimJson(s, '/perangkat/dev_x', token, undefined, 'DELETE')).status, 403);
  assert.equal(s.autentikasi.ambilPrivat(), false);
});

test('Origin asing ditolak (REST dan WebSocket); localhost dan asal yang didaftarkan diterima', async (t) => {
  const s = await nyalakan(t, { asalDiizinkan: ['https://laptop.contoh.ts.net'] });
  const { token } = daftar(s);
  assert.equal(await mintaDenganAsal(s, '/kesehatan', 'https://jahat.example'), 403);
  assert.equal(await mintaDenganAsal(s, '/kesehatan', 'http://localhost:3000'), 200);
  assert.equal(await mintaDenganAsal(s, '/kesehatan', 'https://laptop.contoh.ts.net'), 200);
  assert.equal(await mintaDenganAsal(s, '/kesehatan', 'bukan-url'), 403);
  assert.equal(await cobaWs(s, '/ws', { headers: auth(token), origin: 'https://jahat.example' }), 403);
  assert.equal(await cobaWs(s, '/ws', { headers: auth(token), origin: 'http://127.0.0.1:5173' }), 'terbuka');
});

test('mencabut lewat DELETE memutus koneksi perangkat itu saat itu juga', async (t) => {
  const s = await nyalakan(t);
  const kendali = daftar(s, 'kendali', 'HP');
  const tv = daftar(s, 'lihat', 'TV');
  const kTv = sambung(t, s, tv.token); await kTv.tunggu(1);
  const kHp = sambung(t, s, kendali.token); await kHp.tunggu(1);

  const r = await kirimJson(s, `/perangkat/${tv.perangkat.id}`, kendali.token, undefined, 'DELETE');
  assert.equal(r.status, 200);
  await tungguSampai(() => kTv.ditutup());
  assert.ok(!kHp.ditutup(), 'perangkat lain tidak boleh ikut putus');
  assert.equal((await fetch(s.url('/saya'), { headers: auth(tv.token) })).status, 401);
  assert.equal((await kirimJson(s, `/perangkat/${tv.perangkat.id}`, kendali.token, undefined, 'DELETE')).status, 404);
});

test('perangkat yang dicabut dari luar (CLI) diputus pada detak berikutnya', async (t) => {
  const s = await nyalakan(t, { detakMs: 40 });
  const hp = daftar(s);
  const k = sambung(t, s, hp.token); await k.tunggu(1);
  s.autentikasi.cabut(hp.perangkat.id);
  await tungguSampai(() => k.ditutup());
  assert.equal(s.jumlahKlien(), 0);
});

test('daftar perangkat tidak pernah memuat token atau hash-nya', async (t) => {
  const s = await nyalakan(t);
  const { token } = daftar(s);
  const teks = await (await fetch(s.url('/perangkat'), { headers: auth(token) })).text();
  assert.ok(!teks.includes(token));
  assert.ok(!teks.includes('token_hash'));
});

test('penyaringan: perangkat lihat tidak menerima obrolan, dan isi disamarkan setelah mode privat dinyalakan', async (t) => {
  const s = await nyalakan(t);
  const hp = daftar(s, 'kendali', 'HP');
  const tv = daftar(s, 'lihat', 'TV');
  const kHp = sambung(t, s, hp.token); await kHp.tunggu(1);
  const kTv = sambung(t, s, tv.token); await kTv.tunggu(1);

  // Privat mati: TV melihat judul tugas, tetapi tidak pernah melihat obrolan.
  s.catat(mulai('Cadangkan database'));
  s.catat({ asisten: 'atz', jenis: 'pesan.asisten', data: { teks: 'ISI OBROLAN PRIBADI' } });
  await kHp.tunggu(3);
  await tidur(100);
  assert.ok(kTv.pesan.some((p) => p.jenis === 'tugas.mulai' && p.data.judul === 'Cadangkan database'));
  assert.ok(!kTv.pesan.some((p) => p.jenis === 'pesan.asisten'), 'obrolan bocor ke perangkat lihat');
  assert.ok(kHp.pesan.some((p) => p.jenis === 'pesan.asisten'), 'perangkat kendali harus tetap menerima obrolan');

  // Nyalakan privat: TV langsung mendapat snapshot baru yang sudah disamarkan.
  const sebelum = kTv.pesan.length;
  assert.equal((await kirimJson(s, '/privat', hp.token, { nyala: true })).status, 200);
  await kTv.tunggu(sebelum + 1);
  const snap = kTv.pesan.at(-1);
  assert.equal(snap.jenis, 'keadaan.snapshot');
  assert.equal(snap.data.keadaan.tugas.judul, 'Tugas');
  assert.ok(!JSON.stringify(snap).includes('Cadangkan database'));

  // Peristiwa baru juga disamarkan di TV, tetapi tidak di HP.
  s.catat({ asisten: 'atz', tugas: 'tg_1', jenis: 'izin.minta', data: { izinId: 'i1', risiko: 'tinggi', judul: 'Kirim data gaji?', rinci: 'email.kirim(gaji.xlsx)', kedaluwarsa: '2026-12-02T09:10:00Z' } });
  await kHp.tunggu(4); await tidur(100); // snapshot, tugas.mulai, pesan.asisten, izin.minta
  const izinTv = kTv.pesan.filter((p) => p.jenis === 'izin.minta').at(-1);
  const izinHp = kHp.pesan.filter((p) => p.jenis === 'izin.minta').at(-1);
  assert.equal(izinTv.data.judul, 'Permintaan persetujuan baru');
  assert.equal('rinci' in izinTv.data, false);
  assert.equal(izinTv.data.risiko, 'tinggi');
  assert.equal(izinHp.data.judul, 'Kirim data gaji?');
  assert.equal(izinHp.data.rinci, 'email.kirim(gaji.xlsx)');
  assert.ok(!JSON.stringify(kTv.pesan).includes('gaji'), 'isi sensitif bocor ke perangkat lihat');
});

test('penyaringan juga berlaku untuk riwayat REST dan snapshot saat tersambung', async (t) => {
  const s = await nyalakan(t);
  const tv = daftar(s, 'lihat', 'TV');
  const hp = daftar(s, 'kendali', 'HP');
  s.catat(mulai('Judul rahasia'));
  s.catat({ asisten: 'atz', jenis: 'pesan.pengguna', data: { teks: 'obrolan rahasia' } });
  await kirimJson(s, '/privat', hp.token, { nyala: true });

  const riwayatTv = await (await fetch(s.url('/peristiwa'), { headers: auth(tv.token) })).text();
  assert.ok(!riwayatTv.includes('rahasia'));
  const riwayatHp = await (await fetch(s.url('/peristiwa'), { headers: auth(hp.token) })).text();
  assert.ok(riwayatHp.includes('obrolan rahasia'));

  const k = sambung(t, s, tv.token, '?sejak=0'); await k.tunggu(2);
  assert.ok(!JSON.stringify(k.pesan).includes('rahasia'));
});

test('mode privat bertahan setelah server dinyalakan ulang', async (t) => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'atziluth-'));
  const berkasDb = join(dir, 'uji.db');
  const servers = [];
  try {
    const a = await nyalakan(t, { berkasDb }); servers.push(a);
    const hp = daftar(a);
    await kirimJson(a, '/privat', hp.token, { nyala: true });
    await a.tutup();
    const b = await nyalakan(t, { berkasDb }); servers.push(b);
    const hp2 = daftar(b);
    assert.equal((await (await fetch(b.url('/saya'), { headers: auth(hp2.token) })).json()).privat, true);
  } finally {
    // Tutup semua dulu, bahkan bila assertion gagal: di Windows berkas DB yang terbuka tidak bisa dihapus.
    for (const s of servers) await s.tutup();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});
