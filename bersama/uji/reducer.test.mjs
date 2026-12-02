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
