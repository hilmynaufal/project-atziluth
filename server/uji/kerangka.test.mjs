// Memastikan kerangka T0 utuh: paket bersama bisa diimpor dari server lewat workspaces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keadaanAwal } from '@atziluth/bersama/reducer';

test('server dapat mengimpor reducer dari paket bersama', () => {
  assert.equal(keadaanAwal().mode, 'siaga');
});
