import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gambarMaskot, N, TOKOH } from '../maskot.mjs';

const POSE = ['diam', 'berpikir', 'membaca', 'mengetik', 'menunggu', 'menyusun', 'mendengar', 'galat', 'selesai'];
const terisi = (g) => g.flat().filter(Boolean).length;
const warna = /^#([0-9a-f]{3}|[0-9a-f]{6})$/;

test('semua tokoh dan pose menghasilkan grid 32x32 berisi warna heks yang sah', () => {
  for (const id of Object.keys(TOKOH)) for (const pose of POSE) for (const f of [0, 1]) {
    const g = gambarMaskot(id, pose, f, false);
    assert.equal(g.length, N);
    for (const baris of g) { assert.equal(baris.length, N); for (const w of baris) assert.ok(w === null || warna.test(w), `${id}/${pose}: ${w}`); }
    assert.ok(terisi(g) > 300, `${id}/${pose} terlalu kosong`);
  }
});

test('tiap pose berbeda dari pose diam, dan bingkai bergantian berbeda pada pose bergerak', () => {
  const diam = JSON.stringify(gambarMaskot('atz', 'diam'));
  for (const pose of POSE.slice(1)) assert.notEqual(JSON.stringify(gambarMaskot('atz', pose)), diam, pose);
  for (const pose of ['diam', 'mengetik', 'menunggu', 'galat', 'selesai']) assert.notEqual(JSON.stringify(gambarMaskot('atz', pose, 0)), JSON.stringify(gambarMaskot('atz', pose, 1)), pose);
});

test('kedip mengubah gambar pose diam (kecuali tokoh berkacamata hitam), dan hasilnya deterministik', () => {
  assert.notEqual(JSON.stringify(gambarMaskot('ber', 'diam', 0, true)), JSON.stringify(gambarMaskot('ber', 'diam', 0, false)));
  // Atziluth memakai kacamata hitam, jadi matanya tidak terlihat berkedip.
  assert.equal(JSON.stringify(gambarMaskot('atz', 'diam', 0, true)), JSON.stringify(gambarMaskot('atz', 'diam', 0, false)));
  assert.equal(JSON.stringify(gambarMaskot('atz', 'berpikir', 1)), JSON.stringify(gambarMaskot('atz', 'berpikir', 1)));
});
