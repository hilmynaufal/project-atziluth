import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { GalatLlm } from '../src/llm.js';
import { Penyimpanan } from '../src/penyimpanan.js';
import { buatAgen, GalatAgen } from '../src/agen.js';
import { auth, daftar, jenisPeristiwa, kirimJson, llmPalsu, nyalakan, sambung, tidur, tunda, tungguSampai } from './bantu.mjs';

const PERSONA = 'PERSONA-UJI';
const baru = (t, llm, opsi = {}) => nyalakan(t, { llm, ambilPersona: () => PERSONA, ...opsi });
const perintah = (s, token, teks) => kirimJson(s, '/perintah', token, { teks });
const selesai = (s) => tungguSampai(() => ['selesai', 'galat', 'berhenti'].includes(s.keadaan().mode), 2000, 'tugas tidak berakhir');

// ---------- Alur normal ----------

test('alur sukses menghasilkan urutan peristiwa yang tepat dan lolos reducer', async (t) => {
  const s = await baru(t, llmPalsu(() => ({ teks: 'Halo juga.', pemakaian: null })));
  const { token } = daftar(s);
  const r = await perintah(s, token, 'Halo Atziluth');
  assert.equal(r.status, 202);
  const { tugas } = await r.json();
  assert.match(tugas, /^tg_[0-9a-f]{10}$/);
  await selesai(s);

  const semua = s.penyimpanan.sejak(0);
  assert.deepEqual(semua.map((p) => p.jenis), ['pesan.pengguna', 'tugas.mulai', 'langkah.mulai', 'pesan.asisten', 'tugas.selesai']);
  assert.ok(semua.every((p) => p.tugas === tugas), 'semua peristiwa harus membawa ID tugas');
  assert.equal(semua[0].data.teks, 'Halo Atziluth');
  assert.equal(semua[3].data.teks, 'Halo juga.');
  assert.equal(semua[2].data.fase, 'berpikir');

  let k = keadaanAwal();
  for (const p of semua) k = terapkan(k, p);
  assert.equal(k.mode, 'selesai');
  assert.equal(k.tugas.id, tugas);
  assert.deepEqual(JSON.parse(JSON.stringify(k)), JSON.parse(JSON.stringify(s.keadaan())));
});

test('klien WebSocket melihat urutan peristiwa langsung', async (t) => {
  const s = await baru(t, llmPalsu());
  const { token } = daftar(s);
  const k = sambung(t, s, token); await k.tunggu(1);
  await perintah(s, token, 'tes');
  await k.tunggu(6);
  assert.deepEqual(k.pesan.slice(1).map((p) => p.jenis), ['pesan.pengguna', 'tugas.mulai', 'langkah.mulai', 'pesan.asisten', 'tugas.selesai']);
});

test('model menerima persona sebagai sistem dan riwayat percakapan berurutan', async (t) => {
  const llm = llmPalsu((_a, n) => ({ teks: `jawab ${n}`, pemakaian: null }));
  const s = await baru(t, llm);
  const { token } = daftar(s);
  await perintah(s, token, 'satu'); await selesai(s);
  await perintah(s, token, 'dua'); await tungguSampai(() => s.keadaan().tugas?.id !== undefined && s.penyimpanan.sejak(0).filter((p) => p.jenis === 'pesan.asisten').length === 2);

  assert.equal(llm.panggilan.length, 2);
  assert.equal(llm.panggilan[0].sistem, PERSONA);
  assert.deepEqual(llm.panggilan[0].pesan, [{ role: 'user', content: 'satu' }]);
  assert.deepEqual(llm.panggilan[1].pesan, [
    { role: 'user', content: 'satu' }, { role: 'assistant', content: 'jawab 1' }, { role: 'user', content: 'dua' },
  ]);
  assert.ok(llm.panggilan[0].sinyal instanceof AbortSignal);
});

test('riwayat hanya memuat pesan obrolan, bukan peristiwa lain, dan dibatasi jumlahnya', async (t) => {
  const llm = llmPalsu();
  const s = await baru(t, llm, { batasRiwayat: 2 });
  const { token } = daftar(s);
  s.catat({ asisten: 'atz', jenis: 'pesan.pengguna', data: { teks: 'lama-1' } });
  s.catat({ asisten: 'atz', jenis: 'pesan.asisten', data: { teks: 'lama-2' } });
  s.catat({ asisten: 'atz', jenis: 'pesan.pengguna', data: { teks: 'lama-3' } });
  s.catat({ asisten: 'atz', tugas: 'tg_x', jenis: 'tugas.mulai', data: { judul: 'bukan obrolan', langkahTotal: 1, sumber: 'hp' } });
  s.catat({ asisten: 'atz', tugas: 'tg_x', jenis: 'tugas.selesai', data: { ringkasan: 'bukan obrolan' } });
  await perintah(s, token, 'baru'); await selesai(s);
  assert.deepEqual(llm.panggilan[0].pesan, [{ role: 'user', content: 'lama-3' }, { role: 'user', content: 'baru' }]);
});

test('anggaran karakter: pesan terlama dibuang, pesan terbaru selalu ikut', () => {
  const p = new Penyimpanan();
  const catat = (m) => p.tambah(m);
  for (const [j, teks] of [['pesan.pengguna', 'a'.repeat(50)], ['pesan.asisten', 'b'.repeat(50)], ['pesan.pengguna', 'c'.repeat(50)]]) catat({ asisten: 'atz', jenis: j, data: { teks } });
  const diterima = [];
  const agen = buatAgen({ catat, penyimpanan: p, ambilPersona: () => 'x', batasKarakter: 120, llm: { selesaikan: async (a) => { diterima.push(a.pesan); return { teks: 'ok', pemakaian: null }; } } });
  agen.mulai('d'.repeat(60));
  return tungguSampai(() => diterima.length === 1).then(() => {
    // anggaran 120: d(60) + c(50) = 110 muat; b(50) membuat 160 > 120, jadi berhenti di sini
    assert.deepEqual(diterima[0].map((m) => m.content[0]), ['c', 'd']);
    p.tutup();
  });
});

// ---------- Galat ----------

test('galat dari penyedia menjadi tugas.gagal dengan kode dan pesan yang aman, dan tugas berikutnya bisa jalan', async (t) => {
  const llm = llmPalsu((_a, n) => {
    if (n === 1) throw new GalatLlm('koneksi', 'Tidak dapat terhubung ke OpenRouter.');
    if (n === 2) throw new GalatLlm('tak_terduga', 'Saldo OpenRouter tidak cukup.');
    if (n === 3) throw new Error('RAHASIA-INTERNAL: stack trace');
    return { teks: 'pulih', pemakaian: null };
  });
  const s = await baru(t, llm);
  const { token } = daftar(s);
  const gagal = () => s.penyimpanan.sejak(0).filter((p) => p.jenis === 'tugas.gagal');

  await perintah(s, token, 'a'); await tungguSampai(() => gagal().length === 1);
  assert.deepEqual(gagal()[0].data, { kode: 'koneksi', pesan: 'Tidak dapat terhubung ke OpenRouter.' });
  assert.equal(s.keadaan().mode, 'galat');

  assert.equal((await perintah(s, token, 'b')).status, 202);
  await tungguSampai(() => gagal().length === 2);
  assert.deepEqual(gagal()[1].data, { kode: 'tak_terduga', pesan: 'Saldo OpenRouter tidak cukup.' });

  await perintah(s, token, 'c'); await tungguSampai(() => gagal().length === 3);
  assert.deepEqual(gagal()[2].data, { kode: 'tak_terduga', pesan: 'Terjadi galat tak terduga.' });
  assert.ok(!JSON.stringify(s.penyimpanan.sejak(0)).includes('RAHASIA-INTERNAL'), 'isi galat internal bocor ke peristiwa');

  await perintah(s, token, 'd'); await tungguSampai(() => s.keadaan().mode === 'selesai');
});

// ---------- Satu tugas sekaligus, berhenti ----------

test('hanya satu tugas berjalan: perintah kedua ditolak 409 sampai yang pertama selesai', async (t) => {
  const tahan = tunda();
  const s = await baru(t, llmPalsu(() => tahan.janji));
  const { token } = daftar(s);
  assert.equal((await perintah(s, token, 'satu')).status, 202);
  const r = await perintah(s, token, 'dua');
  assert.equal(r.status, 409);
  assert.match((await r.json()).galat, /berjalan/);
  assert.equal(s.penyimpanan.sejak(0).filter((p) => p.jenis === 'pesan.pengguna').length, 1, 'perintah yang ditolak tidak boleh tercatat');

  tahan.selesai({ teks: 'ok', pemakaian: null });
  await selesai(s);
  assert.equal((await perintah(s, token, 'tiga')).status, 202);
});

test('menghentikan tugas: dihentikan dicatat, panggilan dibatalkan, balasan yang terlambat dibuang', async (t) => {
  const tahan = tunda();
  const llm = llmPalsu(() => tahan.janji);
  const s = await baru(t, llm);
  const { token } = daftar(s);
  const { tugas } = await (await perintah(s, token, 'lama')).json();
  await tungguSampai(() => llm.panggilan.length === 1);

  assert.equal((await kirimJson(s, '/tugas/tg_salah/hentikan', token)).status, 404, 'ID yang tidak cocok tidak boleh menghentikan tugas berjalan');
  assert.ok(!llm.panggilan[0].sinyal.aborted);
  assert.equal((await kirimJson(s, `/tugas/${tugas}/hentikan`, token)).status, 200);

  assert.ok(llm.panggilan[0].sinyal.aborted, 'sinyal harus dibatalkan');
  assert.equal(s.keadaan().mode, 'berhenti');
  const dihentikan = s.penyimpanan.sejak(0).filter((p) => p.jenis === 'tugas.dihentikan');
  assert.equal(dihentikan.length, 1);
  assert.equal(dihentikan[0].data.oleh, 'pengguna');

  tahan.selesai({ teks: 'BALASAN-TERLAMBAT', pemakaian: null }); // model tidak menghormati sinyal
  await tidur(80);
  const jenis = jenisPeristiwa(s);
  assert.equal(jenis.at(-1), 'tugas.dihentikan');
  assert.ok(!JSON.stringify(s.penyimpanan.sejak(0)).includes('BALASAN-TERLAMBAT'));
  assert.equal((await kirimJson(s, `/tugas/${tugas}/hentikan`, token)).status, 404, 'sudah dihentikan');
  assert.equal((await perintah(s, token, 'lagi')).status, 202, 'tugas baru boleh langsung dimulai');
});

test('berhenti darurat menghentikan tugas berjalan; tanpa tugas mengembalikan false', async (t) => {
  const tahan = tunda();
  const s = await baru(t, llmPalsu(() => tahan.janji));
  const { token } = daftar(s);
  assert.deepEqual(await (await kirimJson(s, '/berhenti-darurat', token)).json(), { dihentikan: false });
  await perintah(s, token, 'lama');
  assert.deepEqual(await (await kirimJson(s, '/berhenti-darurat', token)).json(), { dihentikan: true });
  const d = s.penyimpanan.sejak(0).find((p) => p.jenis === 'tugas.dihentikan');
  assert.equal(d.data.oleh, 'berhenti darurat');
  assert.equal(s.keadaan().mode, 'berhenti');
});

// ---------- Konfigurasi, otorisasi, validasi ----------

test('tanpa LLM terkonfigurasi: 503 dengan petunjuk, dan tidak ada peristiwa tercatat', async (t) => {
  const s = await baru(t, null);
  const { token } = daftar(s);
  const r = await perintah(s, token, 'halo');
  assert.equal(r.status, 503);
  assert.match((await r.json()).galat, /OPENROUTER_API_KEY/);
  assert.equal(s.penyimpanan.seqTerakhir(), 0);
});

test('rute perintah butuh token kendali', async (t) => {
  const s = await baru(t, llmPalsu());
  const kendali = daftar(s, 'kendali'); const tv = daftar(s, 'lihat', 'TV');
  for (const [jalur, badan] of [['/perintah', { teks: 'x' }], ['/tugas/tg_1/hentikan', undefined], ['/berhenti-darurat', undefined]]) {
    assert.equal((await kirimJson(s, jalur, null, badan)).status, 401, `${jalur} tanpa token`);
    assert.equal((await kirimJson(s, jalur, tv.token, badan)).status, 403, `${jalur} perangkat lihat`);
  }
  assert.equal(s.penyimpanan.seqTerakhir(), 0, 'penolakan tidak boleh menghasilkan peristiwa');
  assert.equal((await perintah(s, kendali.token, 'x')).status, 202);
});

test('validasi teks: kosong, spasi saja, terlalu panjang, dan bukan teks ditolak 400', async (t) => {
  const s = await baru(t, llmPalsu());
  const { token } = daftar(s);
  for (const badan of [{ teks: '' }, { teks: '   \n ' }, { teks: 'a'.repeat(4001) }, { teks: 42 }, {}, { lain: 'x' }]) {
    assert.equal((await kirimJson(s, '/perintah', token, badan)).status, 400, JSON.stringify(badan).slice(0, 40));
  }
  const r = await fetch(s.url('/perintah'), { method: 'POST', headers: { ...auth(token) } });
  assert.equal(r.status, 400, 'tanpa isi');
  assert.equal(s.penyimpanan.seqTerakhir(), 0);
  assert.equal((await perintah(s, token, 'a'.repeat(4000))).status, 202, 'batas tepat 4000 boleh');
});

// ---------- Privasi layar eksternal ----------

test('isi obrolan tidak pernah sampai ke perangkat lihat, tetapi sampai ke perangkat kendali', async (t) => {
  const llm = llmPalsu(() => ({ teks: 'JAWABAN-RAHASIA-456', pemakaian: null }));
  const s = await baru(t, llm);
  const hp = daftar(s, 'kendali', 'HP'); const tv = daftar(s, 'lihat', 'TV');
  const kHp = sambung(t, s, hp.token); const kTv = sambung(t, s, tv.token);
  await kHp.tunggu(1); await kTv.tunggu(1);

  await perintah(s, hp.token, 'PESAN-RAHASIA-123');
  await tungguSampai(() => s.keadaan().mode === 'selesai'); await tidur(100);

  assert.ok(JSON.stringify(kHp.pesan).includes('PESAN-RAHASIA-123') && JSON.stringify(kHp.pesan).includes('JAWABAN-RAHASIA-456'));
  const teksTv = JSON.stringify(kTv.pesan);
  assert.ok(!teksTv.includes('RAHASIA'), 'obrolan bocor ke perangkat lihat');
  const mulai = kTv.pesan.find((p) => p.jenis === 'tugas.mulai');
  assert.equal(mulai.data.judul, 'Menjawab pesan');
  assert.ok(kTv.pesan.some((p) => p.jenis === 'tugas.selesai'));
  assert.ok(!kTv.pesan.some((p) => p.jenis.startsWith('pesan.')));

  const riwayatTv = await (await fetch(s.url('/peristiwa'), { headers: auth(tv.token) })).text();
  assert.ok(!riwayatTv.includes('RAHASIA'));
});

// ---------- Pemulihan ----------

test('server dimulai ulang saat tugas berjalan: ditutup dengan galat, lalu bisa dipakai lagi', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atziluth-agen-'));
  const berkasDb = join(dir, 'uji.db');
  const servers = [];
  try {
    const tahan = tunda();
    const a = await baru(t, llmPalsu(() => tahan.janji), { berkasDb }); servers.push(a);
    const hpA = daftar(a);
    await perintah(a, hpA.token, 'sedang berjalan');
    assert.equal(a.keadaan().mode, 'jalan');
    await a.tutup(); // simulasi server mati di tengah tugas

    const b = await baru(t, llmPalsu(), { berkasDb }); servers.push(b);
    assert.equal(b.keadaan().mode, 'galat');
    const terakhir = b.penyimpanan.sejak(0).at(-1);
    assert.equal(terakhir.jenis, 'tugas.gagal');
    assert.match(terakhir.data.pesan, /dimulai ulang/);
    const hpB = daftar(b);
    assert.equal((await perintah(b, hpB.token, 'lagi')).status, 202);
    await tungguSampai(() => b.keadaan().mode === 'selesai');
    await b.tutup();

    const c = await baru(t, llmPalsu(), { berkasDb }); servers.push(c);
    assert.equal(c.keadaan().mode, 'selesai', 'tugas yang sudah selesai tidak boleh digagalkan lagi');
    assert.equal(c.penyimpanan.sejak(0).filter((p) => p.jenis === 'tugas.gagal').length, 1);
  } finally {
    // Tutup semua dulu, bahkan bila assertion gagal: di Windows berkas DB yang terbuka tidak bisa dihapus.
    for (const s of servers) await s.tutup();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test('GalatAgen membedakan sibuk dan belum dikonfigurasi', () => {
  const p = new Penyimpanan();
  const agen = buatAgen({ catat: (m) => p.tambah(m), penyimpanan: p, llm: null, ambilPersona: () => 'x' });
  assert.throws(() => agen.mulai('x'), (e) => e instanceof GalatAgen && e.kode === 'belum_dikonfigurasi');
  p.tutup();
});
