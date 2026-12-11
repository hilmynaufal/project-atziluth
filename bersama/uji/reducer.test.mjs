// Menjalankan contoh-peristiwa.json lewat reducer dan memeriksa tiap titik cek.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keadaanAwal, terapkan, turunkanPose, modeTampil } from '../reducer.mjs';

const { peristiwa, cek } = JSON.parse(readFileSync(new URL('../contoh-peristiwa.json', import.meta.url), 'utf8'));

for (const c of cek) {
  test(`seq ${c.setelahSeq} @ ${c.sekarang.slice(11, 23)}${c.catatan ? ' · ' + c.catatan.slice(0, 60) : ''}`, () => {
    let k = keadaanAwal();
    for (const p of peristiwa) {
      if (p.seq !== undefined && p.seq > c.setelahSeq) break;
      if (p.seq === undefined && Date.parse(p.t) > Date.parse(c.sekarang)) continue;
      k = terapkan(k, p);
    }
    const now = Date.parse(c.sekarang);
    if (c.mode !== undefined) assert.equal(modeTampil(k, now), c.mode, 'mode');
    if (c.pose !== undefined) assert.equal(turunkanPose(k, now), c.pose, 'pose');
    if (c.izinMenunggu !== undefined) assert.equal(k.izin.length, c.izinMenunggu, 'izin menunggu');
  });
}

test('replay ganda menghasilkan keadaan yang sama', () => {
  let a = keadaanAwal(), b = keadaanAwal();
  for (const p of peristiwa) a = terapkan(a, p);
  for (const p of peristiwa) b = terapkan(terapkan(b, p), p);
  assert.deepEqual(a, b);
});

test('keadaan identik sebelum dan sesudah lewat JSON (syarat snapshot)', () => {
  let k = keadaanAwal();
  for (const p of peristiwa) {
    if (p.seq !== undefined && p.seq > 9) break; // sampai izin.minta, yang tidak punya `rinci` di salah satu jalur
    k = terapkan(k, { ...p, data: p.jenis === 'izin.minta' ? { ...p.data, rinci: undefined } : p.data });
  }
  assert.equal(k.izin.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(k)), k);
});

test('sistem.status tidak mengubah seqTerakhir', () => {
  const k = terapkan(keadaanAwal(), { v: 1, t: '2026-12-02T09:00:00Z', jenis: 'sistem.status', data: { cpu: 5 } });
  assert.equal(k.seqTerakhir, 0);
  assert.equal(k.sistem.cpu, 5);
});

test('fasePakaiAlat dan pose: membaca membaca, menulis dan menjalankan mengetik', async () => {
  const { fasePakaiAlat } = await import('../reducer.mjs');
  for (const f of ['membaca', 'menulis', 'menjalankan']) assert.equal(fasePakaiAlat(f), true, f);
  for (const f of ['berpikir', 'menunggu', undefined]) assert.equal(fasePakaiAlat(f), false, String(f));
  const mulai = (fase) => terapkan(terapkan(keadaanAwal(), { v: 1, seq: 1, t: '2026-12-02T09:00:00.000Z', asisten: 'atz', tugas: 'tg_1', jenis: 'tugas.mulai', data: { judul: 'x', langkahTotal: 1 } }), { v: 1, seq: 2, t: '2026-12-02T09:00:01.000Z', asisten: 'atz', tugas: 'tg_1', jenis: 'langkah.mulai', data: { idx: 0, judul: 'l', fase } });
  const now = Date.parse('2026-12-02T09:00:02.000Z');
  assert.equal(turunkanPose(mulai('membaca'), now), 'membaca');
  assert.equal(turunkanPose(mulai('menjalankan'), now), 'mengetik');
  assert.equal(turunkanPose(mulai('menulis'), now), 'mengetik');
});

test('pose: meminta izin berpikir, menyusun jawaban menyusun, tugas selesai mengalahkan keduanya', () => {
  const dasar = { ...keadaanAwal(), mode: 'jalan', tugas: { id: 't', asisten: 'atz', judul: 'x', langkahTotal: 1, idx: 0, langkah: [{ judul: 'l', fase: 'berpikir' }] } };
  const now = 1_000_000;
  assert.equal(turunkanPose(dasar, now), 'menyusun');
  assert.equal(turunkanPose({ ...dasar, mode: 'izin', izin: [{ izinId: 'i', risiko: 'sedang', judul: 'x' }] }, now), 'berpikir');
  assert.equal(turunkanPose({ ...dasar, mode: 'selesai', selesaiT: now - 100 }, now), 'selesai');
});
