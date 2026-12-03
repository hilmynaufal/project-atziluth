import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jalankanKlip, adalahPerintahKlip } from '../src/klip.mjs';

const palsu = () => { const c = { isi: 'awal', readText: () => c.isi, writeText: (/** @type {string} */ t) => { c.isi = t; } }; return c; };

test('baca dan tulis clipboard', async () => {
  const c = palsu();
  assert.deepEqual(await jalankanKlip(c, { aksi: 'klip_baca' }), { ok: true, data: { teks: 'awal' } });
  assert.deepEqual(await jalankanKlip(c, { aksi: 'klip_tulis', teks: 'halo' }), { ok: true });
  assert.equal(c.isi, 'halo');
});

test('tulis menolak teks kosong, terlalu panjang, atau bukan string; baca dipotong', async () => {
  const c = palsu();
  for (const teks of ['', 'x'.repeat(20_001), 5, null, undefined]) assert.equal((await jalankanKlip(c, { aksi: 'klip_tulis', teks })).ok, false);
  assert.equal(c.isi, 'awal');
  c.isi = 'y'.repeat(30_000);
  assert.equal(/** @type {any} */ (await jalankanKlip(c, { aksi: 'klip_baca' })).data.teks.length, 20_000);
  assert.equal((await jalankanKlip(c, { aksi: 'lain' })).ok, false);
  assert.equal((await jalankanKlip(c, null)).ok, false);
});

test('adalahPerintahKlip hanya mengenali dua aksi', () => {
  assert.ok(adalahPerintahKlip({ aksi: 'klip_baca' }) && adalahPerintahKlip({ aksi: 'klip_tulis' }));
  assert.ok(!adalahPerintahKlip({ aksi: 'klik' }) && !adalahPerintahKlip(null));
});
