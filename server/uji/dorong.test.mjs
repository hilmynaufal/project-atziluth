// Notifikasi push: pendaftaran, pengiriman generik saat izin diminta, pembersihan langganan mati.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buatAlatBerkas } from '../src/alat/berkas.js';
import { daftar, kirimJson, llmPalsu, nyalakan, tungguSampai } from './bantu.mjs';

const ISI = 'ISI-TULISAN-RAHASIA';
const langganan = (n = 1) => ({ endpoint: `https://push.contoh.test/abc${n}`, keys: { p256dh: 'BPkunciPublikPenerima', auth: 'rahasiaAuth' } });
const tulis = () => ({ teks: '', pemakaian: null, panggilan: [{ id: 'w', nama: 'tulis_berkas', argumenMentah: JSON.stringify({ jalur: 'nama-rahasia.md', isi: ISI }) }] });

function siapkan(t, opsi = {}) {
  const dasar = mkdtempSync(join(tmpdir(), 'atz-push-'));
  t.after(() => rmSync(dasar, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  const akar = join(dasar, 'ruang'); mkdirSync(akar);
  const kiriman = [];
  const kirimPush = async (l, muatan, o) => { kiriman.push({ l, muatan: JSON.parse(muatan), o }); if (opsi.galat) throw Object.assign(new Error('x'), { statusCode: opsi.galat }); };
  const llm = llmPalsu((_a, n) => (n % 2 === 1 ? tulis() : { teks: 'ok', pemakaian: null, panggilan: [] }));
  return nyalakan(t, { llm, alat: buatAlatBerkas({ akar }), kirimPush, masaIzinMs: 5000 }).then((s) => ({ s, kiriman }));
}
const kirimPerintah = (s, token) => kirimJson(s, '/perintah', token, { teks: 'tulis' });
const daftarPush = (s, token, l) => kirimJson(s, '/push/langganan', token, l);

test('kunci VAPID: hanya perangkat kendali; langganan tidak sah ditolak', async (t) => {
  const { s } = await siapkan(t);
  const kendali = daftar(s).token, lihat = daftar(s, 'lihat', 'layar').token;
  const k = await (await fetch(s.url('/push/kunci'), { headers: { Authorization: `Bearer ${kendali}` } })).json();
  assert.match(k.kunci, /^[A-Za-z0-9_-]{80,}$/);
  assert.equal((await fetch(s.url('/push/kunci'), { headers: { Authorization: `Bearer ${lihat}` } })).status, 403);
  assert.equal((await fetch(s.url('/push/kunci'))).status, 401);
  assert.equal((await daftarPush(s, lihat, langganan())).status, 403);
  assert.equal((await daftarPush(s, kendali, { endpoint: 'http://tidak-aman.test/x', keys: { p256dh: 'a', auth: 'b' } })).status, 400);
  assert.equal((await daftarPush(s, kendali, { endpoint: 'https://x.test/y' })).status, 400);
  assert.equal((await daftarPush(s, kendali, langganan())).status, 200);
});

test('izin diminta: notifikasi generik terkirim, tanpa nama berkas dan tanpa isi tulisan', async (t) => {
  const { s, kiriman } = await siapkan(t);
  const { token } = daftar(s);
  await daftarPush(s, token, langganan());
  await kirimPerintah(s, token);
  await tungguSampai(() => kiriman.length === 1, 3000, 'push tidak terkirim');
  const { l, muatan, o } = kiriman[0];
  assert.equal(l.endpoint, 'https://push.contoh.test/abc1');
  assert.deepEqual(Object.keys(muatan).sort(), ['isi', 'judul', 'tag']);
  const teks = JSON.stringify(muatan);
  assert.ok(!teks.includes('nama-rahasia') && !teks.includes(ISI));
  assert.equal(o.urgency, 'high');
  assert.ok(o.vapidDetails.publicKey && o.vapidDetails.privateKey && /^(mailto:|https:)/.test(o.vapidDetails.subject));
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, token, { keputusan: 'tidak' });
});

test('tanpa langganan atau dengan langganan dibatalkan: tidak ada push; batal hanya oleh pemiliknya', async (t) => {
  const { s, kiriman } = await siapkan(t);
  const a = daftar(s, 'kendali', 'a').token, b = daftar(s, 'kendali', 'b').token;
  await daftarPush(s, a, langganan());
  assert.equal((await (await kirimJson(s, '/push/batal', b, { endpoint: langganan().endpoint })).json()).ok, false, 'bukan pemilik');
  assert.equal((await (await kirimJson(s, '/push/batal', a, { endpoint: langganan().endpoint })).json()).ok, true);
  await kirimPerintah(s, a);
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin tidak diminta');
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(kiriman.length, 0);
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, a, { keputusan: 'tidak' });
});

test('perangkat yang dicabut tidak lagi menerima push', async (t) => {
  const { s, kiriman } = await siapkan(t);
  const a = daftar(s, 'kendali', 'a'), b = daftar(s, 'kendali', 'b');
  await daftarPush(s, a.token, langganan(1));
  await daftarPush(s, b.token, langganan(2));
  s.autentikasi.cabut(a.perangkat.id);
  await kirimPerintah(s, b.token);
  await tungguSampai(() => kiriman.length === 1, 3000, 'push tidak terkirim');
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(kiriman.map((k) => k.l.endpoint), ['https://push.contoh.test/abc2']);
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, b.token, { keputusan: 'tidak' });
});

test('layanan push menjawab 410: langganan dihapus dan tidak dicoba lagi', async (t) => {
  const { s, kiriman } = await siapkan(t, { galat: 410 });
  const { token } = daftar(s);
  await daftarPush(s, token, langganan());
  await kirimPerintah(s, token);
  await tungguSampai(() => kiriman.length === 1, 3000, 'push tidak terkirim');
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, token, { keputusan: 'tidak' });
  await tungguSampai(() => ['selesai', 'galat', 'berhenti'].includes(s.keadaan().mode), 3000, 'tugas tidak berakhir');
  await kirimPerintah(s, token);
  await tungguSampai(() => s.keadaan().izin.length === 1, 3000, 'izin kedua tidak diminta');
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(kiriman.length, 1, 'langganan mati tidak dicoba lagi');
  await kirimJson(s, `/izin/${s.keadaan().izin[0].izinId}`, token, { keputusan: 'tidak' });
});
