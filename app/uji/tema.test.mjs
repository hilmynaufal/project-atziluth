import { test } from 'node:test';
import assert from 'node:assert/strict';
import { temaDari, WARNA_BILAH } from '../src/tema.js';

test('temaDari: hanya chibi yang dikenali, sisanya standar', () => {
  assert.equal(temaDari('chibi'), 'chibi');
  for (const v of ['standar', 'gelap', '', null, undefined, 3]) assert.equal(temaDari(v), 'standar', String(v));
});

test('WARNA_BILAH: tiap tema punya warna terang dan gelap berformat hex', () => {
  for (const t of Object.values(WARNA_BILAH)) for (const w of Object.values(t)) assert.match(w, /^#[0-9a-f]{6}$/);
});
