// Menguji klien PWA (tanpa DOM) terhadap server Atziluth yang sungguhan: fetch dan WebSocket asli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buatKlien } from '../src/klien.js';
import { nyalakan, kirimJson, daftar, llmPalsu, tunda, tungguSampai, sambung } from '../../server/uji/bantu.mjs';

const simpananMemori = () => { const m = new Map(); return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v), remove: (k) => m.delete(k), isi: m }; };

function klienUji(t, s, opsi = {}) {
  const simpan = opsi.simpan ?? simpananMemori();
  const k = buatKlien({ simpan, basis: `http://127.0.0.1:${s.port}`, jeda: [20, 40], batasSenyapMs: 60_000, ...opsi });
  t.after(() => k.tutup());
  return { k, simpan };
}
const kodeBaru = (s, lingkup = 'kendali') => s.autentikasi.buatKode(lingkup).kode;
const tunggu = (k, kond, pesan) => tungguSampai(() => kond(k.ambil()), 3000, pesan);

test('pairing dengan kode benar menyimpan token dan tersambung dengan keadaan awal', async (t) => {
  const s = await nyalakan(t);
  const { k, simpan } = klienUji(t, s);
  assert.equal(k.ambil().fase, 'pairing');
  const r = await k.pasangkan(kodeBaru(s), 'HP uji');
  assert.deepEqual(r, { ok: true, galat: null });
  assert.match(simpan.get('atz.token'), /^atz_/);
  await tunggu(k, (st) => st.fase === 'terhubung', 'tidak tersambung');
  assert.equal(k.ambil().keadaan.mode, 'siaga');
  assert.equal(k.ambil().perangkat.nama, 'HP uji');
});

test('kode salah: tetap di pairing, ada pesan galat, tidak ada token tersimpan', async (t) => {
  const s = await nyalakan(t);
  const { k, simpan } = klienUji(t, s);
  const r = await k.pasangkan('AAAA-BBBB', 'HP');
  assert.equal(r.ok, false);
  assert.match(r.galat, /tidak sah|kedaluwarsa/);
  assert.equal(k.ambil().fase, 'pairing');
  assert.equal(simpan.get('atz.token'), null);
});

test('server tidak terjangkau saat pairing memberi pesan yang bisa ditindaklanjuti', async (t) => {
  const k = buatKlien({ simpan: simpananMemori(), basis: 'http://127.0.0.1:1' });
  t.after(() => k.tutup());
  const r = await k.pasangkan('AAAA-BBBB', 'HP');
  assert.equal(r.ok, false);
  assert.match(r.galat, /Tailscale/);
});

test('perintah: pesan pengguna dan balasan muncul berurutan, mode berakhir selesai', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(() => ({ teks: 'Halo juga!', pemakaian: null })) });
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s), 'HP');
  await tunggu(k, (st) => st.fase === 'terhubung');
  assert.deepEqual(await k.kirim('Halo'), { ok: true, galat: null });
  await tunggu(k, (st) => st.pesan.length === 2 && st.keadaan.mode === 'selesai', 'balasan tidak sampai');
  assert.deepEqual(k.ambil().pesan.map((m) => [m.d, m.teks]), [['pengguna', 'Halo'], ['asisten', 'Halo juga!']]);
});

test('hentikan: tugas yang berjalan berakhir berhenti, dan perintah kedua saat sibuk ditolak dengan pesan', async (t) => {
  const tahan = tunda();
  const s = await nyalakan(t, { llm: llmPalsu(() => tahan.janji) });
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s), 'HP');
  await tunggu(k, (st) => st.fase === 'terhubung');
  await k.kirim('Lama');
  await tunggu(k, (st) => st.keadaan.mode === 'jalan');
  const r2 = await k.kirim('Kedua');
  assert.equal(r2.ok, false);
  assert.match(r2.galat, /Masih ada tugas/);
  assert.equal((await k.hentikan()).ok, true);
  await tunggu(k, (st) => st.keadaan.mode === 'berhenti');
  tahan.selesai({ teks: 'terlambat', pemakaian: null });
});

test('LLM belum dikonfigurasi: kirim mengembalikan pesan 503 dari server', async (t) => {
  const s = await nyalakan(t);
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s), 'HP');
  const r = await k.kirim('Halo');
  assert.equal(r.ok, false);
  assert.match(r.galat, /OPENROUTER_API_KEY/);
});

test('sambungan pertama memuat riwayat tanpa duplikat, dan mulai ulang memakai token tersimpan', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(() => ({ teks: 'jawab', pemakaian: null })) });
  const { token } = daftar(s);
  await (await kirimJson(s, '/perintah', token, { teks: 'satu' })).text();
  await tungguSampai(() => s.keadaan().mode === 'selesai');
  await (await kirimJson(s, '/perintah', token, { teks: 'dua' })).text();
  await tungguSampai(() => s.penyimpanan.pesanTerakhir(10).length === 4);
  await tungguSampai(() => s.keadaan().mode === 'selesai');

  const simpan = simpananMemori(); simpan.set('atz.token', token);
  const { k } = klienUji(t, s, { simpan });
  assert.equal(k.ambil().fase, 'menyambung');
  k.mulai();
  await tunggu(k, (st) => st.fase === 'terhubung' && st.pesan.length === 4, 'riwayat tidak termuat');
  assert.deepEqual(k.ambil().pesan.map((m) => m.teks), ['satu', 'jawab', 'dua', 'jawab']);
  assert.equal(new Set(k.ambil().pesan.map((m) => m.seq)).size, 4);
});

test('server senyap melewati batas: klien memutus dan menyambung ulang sendiri tanpa kehilangan pesan', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(() => ({ teks: 'ok', pemakaian: null })) });
  const { k } = klienUji(t, s, { batasSenyapMs: 150 });
  const fase = [];
  k.langganan((st) => { if (fase.at(-1) !== st.fase) fase.push(st.fase); });
  await k.pasangkan(kodeBaru(s), 'HP');
  await tunggu(k, (st) => st.fase === 'terhubung');
  await tungguSampai(() => fase.includes('terputus'), 3000, 'tidak pernah terputus');
  await tungguSampai(() => fase.lastIndexOf('terhubung') > fase.indexOf('terputus'), 3000, 'tidak tersambung ulang');
  assert.equal((await k.kirim('setelah sambung ulang')).ok, true);
  await tunggu(k, (st) => st.pesan.length === 2, 'pesan hilang setelah sambung ulang');
  assert.equal(new Set(k.ambil().pesan.map((m) => m.seq)).size, 2);
});

test('perangkat dicabut: klien kembali ke pairing, token dihapus, dengan penjelasan', async (t) => {
  const s = await nyalakan(t);
  const { k, simpan } = klienUji(t, s, { batasSenyapMs: 150 });
  const r = await k.pasangkan(kodeBaru(s), 'HP');
  assert.ok(r.ok);
  await tunggu(k, (st) => st.fase === 'terhubung');
  const admin = daftar(s);
  const id = k.ambil().perangkat.id;
  assert.equal((await kirimJson(s, `/perangkat/${id}`, admin.token, undefined, 'DELETE')).status, 200);
  await tunggu(k, (st) => st.fase === 'pairing', 'tidak kembali ke pairing');
  assert.equal(simpan.get('atz.token'), null);
  assert.match(k.ambil().galat, /dicabut/);
});

test('kegagalan dan penghentian tugas muncul sebagai catatan di obrolan, termasuk saat dimuat dari riwayat', async (t) => {
  let n = 0;
  const s = await nyalakan(t, { llm: llmPalsu(() => { if (++n === 1) throw new Error('rahasia internal'); return tunda().janji; }) });
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s), 'HP');
  await tunggu(k, (st) => st.fase === 'terhubung');
  await k.kirim('pertama');
  await tunggu(k, (st) => st.keadaan.mode === 'galat');
  await k.kirim('kedua');
  await tunggu(k, (st) => st.keadaan.mode === 'jalan');
  await k.hentikan();
  await tunggu(k, (st) => st.pesan.some((m) => m.d === 'info'));
  const ringkas = (st) => st.pesan.map((m) => m.d);
  assert.deepEqual(ringkas(k.ambil()), ['pengguna', 'galat', 'pengguna', 'info']);
  assert.ok(!JSON.stringify(k.ambil().pesan).includes('rahasia internal'));

  const simpan = simpananMemori(); simpan.set('atz.token', daftar(s).token);
  const { k: k2 } = klienUji(t, s, { simpan });
  k2.mulai();
  await tunggu(k2, (st) => st.pesan.length === 4, 'riwayat tidak termuat');
  assert.deepEqual(ringkas(k2.ambil()), ['pengguna', 'galat', 'pengguna', 'info']);
});

test('perangkat lihat: pesan obrolan tidak pernah sampai ke klien', async (t) => {
  const s = await nyalakan(t, { llm: llmPalsu(() => ({ teks: 'rahasia', pemakaian: null })) });
  const admin = daftar(s);
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s, 'lihat'), 'TV');
  await tunggu(k, (st) => st.fase === 'terhubung');
  await kirimJson(s, '/perintah', admin.token, { teks: 'privat' });
  await tungguSampai(() => s.keadaan().mode === 'selesai');
  await tunggu(k, (st) => st.keadaan.mode === 'selesai');
  assert.equal(k.ambil().pesan.length, 0);
});

test('jejak alat tampil di obrolan: panggilan dan hasilnya, termasuk saat dimuat dari riwayat', async (t) => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { buatAlatBerkas } = await import('../../server/src/alat/berkas.js');
  const dasar = mkdtempSync(join(tmpdir(), 'atz-klien-')); const akar = join(dasar, 'r'); mkdirSync(akar);
  writeFileSync(join(akar, 'halo.txt'), 'isi');
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const llm = llmPalsu((_a, n) => (n === 1
    ? { teks: '', pemakaian: null, panggilan: [{ id: 'c1', nama: 'baca_berkas', argumenMentah: '{"jalur":"halo.txt"}' }] }
    : { teks: 'Isinya pendek.', pemakaian: null, panggilan: [] }));
  const s = await nyalakan(t, { llm, alat: buatAlatBerkas({ akar }) });
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s), 'HP');
  await tunggu(k, (st) => st.fase === 'terhubung');
  await k.kirim('baca halo.txt');
  await tunggu(k, (st) => st.pesan.length === 4 && st.keadaan.mode === 'selesai');
  assert.deepEqual(k.ambil().pesan.map((m) => [m.d, m.teks]), [['pengguna', 'baca halo.txt'], ['alat', 'Membaca halo.txt'], ['alat', '→ 3 B dibaca'], ['asisten', 'Isinya pendek.']]);

  const simpan = simpananMemori(); simpan.set('atz.token', daftar(s).token);
  const { k: k2 } = klienUji(t, s, { simpan });
  k2.mulai();
  await tunggu(k2, (st) => st.pesan.length === 4);
  assert.deepEqual(k2.ambil().pesan.map((m) => m.d), ['pengguna', 'alat', 'alat', 'asisten']);
});

test('izin: klien melihat permintaan lengkap dengan pratinjau, menyetujui lewat putuskanIzin, berkas tertulis', async (t) => {
  const { mkdtempSync, mkdirSync, readFileSync, existsSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { buatAlatBerkas } = await import('../../server/src/alat/berkas.js');
  const dasar = mkdtempSync(join(tmpdir(), 'atz-klien-izin-'));
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const akar = join(dasar, 'ruang'); mkdirSync(akar);
  const llm = llmPalsu((_a, n) => (n === 1
    ? { teks: '', pemakaian: null, panggilan: [{ id: 'w', nama: 'tulis_berkas', argumenMentah: JSON.stringify({ jalur: 'a.md', isi: 'halo dari HP' }) }] }
    : { teks: 'Sudah.', pemakaian: null }));
  const s = await nyalakan(t, { llm, alat: buatAlatBerkas({ akar }) });
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s), 'HP');
  await tunggu(k, (st) => st.fase === 'terhubung', 'tidak tersambung');
  await k.kirim('tulis a.md');
  await tunggu(k, (st) => st.keadaan.izin.length === 1, 'izin tidak muncul');
  const iz = k.ambil().keadaan.izin[0];
  assert.equal(iz.pratinjau, 'halo dari HP');
  assert.equal(k.ambil().keadaan.mode, 'izin');
  assert.ok(k.ambil().pesan.some((m) => m.d === 'info' && /Menunggu persetujuanmu/.test(m.teks)));
  assert.equal(existsSync(join(akar, 'a.md')), false);
  assert.deepEqual(await k.putuskanIzin(iz.izinId, 'ya'), { ok: true, galat: null });
  await tunggu(k, (st) => st.keadaan.mode === 'selesai', 'tugas tidak selesai');
  assert.equal(readFileSync(join(akar, 'a.md'), 'utf8'), 'halo dari HP');
  assert.ok(k.ambil().pesan.some((m) => m.d === 'alat' && m.teks === '→ Disetujui'));
  const lagi = await k.putuskanIzin(iz.izinId, 'tidak');
  assert.equal(lagi.ok, false);
  assert.match(lagi.galat, /sudah diputuskan/);
});

test('izin: perangkat lihat tidak menerima pratinjau dan ditolak saat memutuskan', async (t) => {
  const { mkdtempSync, mkdirSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { buatAlatBerkas } = await import('../../server/src/alat/berkas.js');
  const dasar = mkdtempSync(join(tmpdir(), 'atz-klien-izin2-'));
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const akar = join(dasar, 'ruang'); mkdirSync(akar);
  const llm = llmPalsu((_a, n) => (n === 1
    ? { teks: '', pemakaian: null, panggilan: [{ id: 'w', nama: 'tulis_berkas', argumenMentah: JSON.stringify({ jalur: 'b.md', isi: 'RAHASIA-LIHAT' }) }] }
    : { teks: 'ok', pemakaian: null }));
  const s = await nyalakan(t, { llm, alat: buatAlatBerkas({ akar }) });
  const { k: kendali } = klienUji(t, s);
  const { k: lihat } = klienUji(t, s);
  await kendali.pasangkan(kodeBaru(s), 'HP');
  await lihat.pasangkan(kodeBaru(s, 'lihat'), 'Layar');
  await tunggu(kendali, (st) => st.fase === 'terhubung', 'kendali tidak tersambung');
  await tunggu(lihat, (st) => st.fase === 'terhubung', 'lihat tidak tersambung');
  await kendali.kirim('tulis');
  await tunggu(lihat, (st) => st.keadaan.izin.length === 1, 'lihat tidak melihat izin');
  assert.ok(!JSON.stringify(lihat.ambil().keadaan).includes('RAHASIA-LIHAT'));
  const r = await lihat.putuskanIzin(lihat.ambil().keadaan.izin[0].izinId, 'ya');
  assert.equal(r.ok, false);
  await kendali.putuskanIzin(kendali.ambil().keadaan.izin[0].izinId, 'tidak');
  await tunggu(kendali, (st) => st.keadaan.mode === 'selesai', 'tugas tidak selesai');
});

test('rekap kerja: tugas selesai muncul langsung dengan langkah dan alatnya, dan juga saat dimuat dari riwayat', async (t) => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { buatAlatBerkas } = await import('../../server/src/alat/berkas.js');
  const dasar = mkdtempSync(join(tmpdir(), 'atz-rekap-')); const akar = join(dasar, 'r'); mkdirSync(akar);
  writeFileSync(join(akar, 'halo.txt'), 'isi');
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const llm = llmPalsu((_a, n) => (n === 1
    ? { teks: '', pemakaian: null, panggilan: [{ id: 'c1', nama: 'baca_berkas', argumenMentah: '{"jalur":"halo.txt"}' }] }
    : { teks: 'Isinya pendek.', pemakaian: null, panggilan: [] }));
  const s = await nyalakan(t, { llm, alat: buatAlatBerkas({ akar }) });
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s), 'HP');
  await tunggu(k, (st) => st.fase === 'terhubung');
  assert.deepEqual(k.ambil().rekap, []);
  await k.kirim('baca halo.txt');
  await tunggu(k, (st) => st.rekap[0]?.hasil === 'selesai', 'rekap tidak selesai');
  const r = k.ambil().rekap;
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].perintah, r[0].asisten, r[0].alat], ['baca halo.txt', 'atz', 1]);
  assert.ok(r[0].linimasa.some((i) => i.jenis === 'alat' && i.teks === 'Membaca halo.txt' && i.ok === true), 'alat dengan hasilnya');
  assert.ok(r[0].linimasa.some((i) => i.jenis === 'langkah'), 'langkah kerja ikut');

  // Klien baru: seluruhnya dari riwayat.
  const simpan = simpananMemori(); simpan.set('atz.token', daftar(s).token);
  const { k: k2 } = klienUji(t, s, { simpan });
  k2.mulai();
  await tunggu(k2, (st) => st.rekap.length === 1 && st.rekap[0].hasil === 'selesai', 'rekap dari riwayat tidak termuat');
  assert.deepEqual(k2.ambil().rekap.map((x) => [x.id, x.perintah, x.alat]), r.map((x) => [x.id, x.perintah, x.alat]));

  // Perangkat lihat tidak memuat isi obrolan, jadi tidak ada perintah; rekap tetap tidak melempar.
  const { k: k3 } = klienUji(t, s);
  await k3.pasangkan(kodeBaru(s, 'lihat'), 'Layar');
  await tunggu(k3, (st) => st.fase === 'terhubung');
});

test('layar laptop dari HP: status, atur tampilan, dan screenshot lewat klien', async (t) => {
  const s = await nyalakan(t, { waktuLayarMs: 500 });
  const { k } = klienUji(t, s);
  await k.pasangkan(kodeBaru(s), 'HP uji');
  await tunggu(k, (st) => st.fase === 'terhubung', 'tidak tersambung');
  assert.deepEqual(await k.layarStatus(), { ok: true, terhubung: false, laptop: null, presentasi: null, layar: null, galat: null });
  const tokenLayar = daftar(s, 'lihat', 'layar').token;
  const layar = sambung(t, s, tokenLayar); await layar.tunggu(1);
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
  let tampilan = 'efek';
  const diproses = new Set();
  const pewaktu = setInterval(async () => {
    for (const m of layar.pesan.filter((p) => p.jenis === 'presentasi.alat' && !diproses.has(p.data.id))) {
      diproses.add(m.data.id);
      const { id, ...p } = m.data;
      if (p.aksi === 'layar_atur') tampilan = p.tampilan ?? tampilan;
      const h = p.aksi === 'layar_tangkap' ? { ok: true, data: { gambar: JPEG.toString('base64') } } : { ok: true, data: { tampilan, izinLihatLayar: true, keadaanLayar: 'normal', jumlahLayar: 1 } };
      await kirimJson(s, '/presentasi/hasil', tokenLayar, { id, ...h });
    }
  }, 10);
  t.after(() => clearInterval(pewaktu));
  const st = await k.layarStatus();
  assert.equal(st.ok, true); assert.equal(st.terhubung, true); assert.equal(st.laptop.tampilan, 'efek'); assert.equal(st.laptop.izinLihatLayar, true);
  const a = await k.layarAtur({ tampilan: 'takeover' });
  assert.equal(a.ok, true); assert.equal(a.laptop.tampilan, 'takeover');
  const buruk = await k.layarAtur({ tampilan: 'rahasia' });
  assert.equal(buruk.ok, false); assert.match(buruk.galat, /tidak sah/);
  const f = await k.layarTangkap();
  assert.equal(f.ok, true); assert.equal(f.blob.type, 'image/jpeg'); assert.equal(f.blob.size, JPEG.length);
});

test('layar laptop dari HP: tanpa server atau tanpa layar, galatnya jelas', async (t) => {
  const k = buatKlien({ simpan: simpananMemori(), basis: 'http://127.0.0.1:1' });
  t.after(() => k.tutup());
  assert.equal((await k.layarStatus()).galat, 'Laptop tidak terjangkau.');
  assert.equal((await k.layarAtur({ suara: true })).ok, false);
  assert.equal((await k.layarTangkap()).blob, null);
  const s = await nyalakan(t, { waktuLayarMs: 300 });
  const { k: k2 } = klienUji(t, s);
  await k2.pasangkan(kodeBaru(s), 'HP');
  await tunggu(k2, (st) => st.fase === 'terhubung', 'tidak tersambung');
  const f = await k2.layarTangkap();
  assert.equal(f.ok, false); assert.match(f.galat, /tidak tersambung/);
});
