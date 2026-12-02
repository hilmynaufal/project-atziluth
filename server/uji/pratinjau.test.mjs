// `pratinjau` pada izin.minta (isi yang akan ditulis): hanya untuk perangkat kendali.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { Peristiwa, cekMasukan } from '@atziluth/bersama/skema';
import { saring, saringKeadaan } from '../src/saring.js';

const ISI = 'ISI-RAHASIA-YANG-AKAN-DITULIS';
const izinMinta = { v: 1, seq: 3, t: '2026-12-03T10:00:00.000Z', asisten: 'atz', tugas: 'tg_1', jenis: 'izin.minta',
  data: { izinId: 'iz_1', risiko: 'sedang', judul: 'Membuat catatan/baru.md?', rinci: 'catatan/baru.md · berkas baru · isi 29 B', pratinjau: ISI, kedaluwarsa: '2026-12-03T10:02:00.000Z' } };

test('skema menerima pratinjau opsional, dan menolak tipe yang salah', () => {
  assert.doesNotThrow(() => cekMasukan({ asisten: 'atz', tugas: 'tg_1', jenis: 'izin.minta', data: izinMinta.data }));
  const { pratinjau, ...tanpa } = izinMinta.data;
  assert.doesNotThrow(() => cekMasukan({ asisten: 'atz', tugas: 'tg_1', jenis: 'izin.minta', data: tanpa }));
  assert.throws(() => cekMasukan({ asisten: 'atz', tugas: 'tg_1', jenis: 'izin.minta', data: { ...izinMinta.data, pratinjau: 5 } }));
  assert.ok(Peristiwa);
});

test('reducer menyimpan pratinjau di izin yang menunggu, dan menghapusnya saat diputuskan', () => {
  let k = terapkan(terapkan(keadaanAwal(), { v: 1, seq: 1, t: '2026-12-03T10:00:00Z', tugas: 'tg_1', jenis: 'tugas.mulai', data: { judul: 'x', langkahTotal: 0, sumber: 'hp' } }), izinMinta);
  assert.equal(k.mode, 'izin');
  assert.equal(k.izin[0].pratinjau, ISI);
  k = terapkan(k, { v: 1, seq: 4, t: '2026-12-03T10:00:05Z', tugas: 'tg_1', jenis: 'izin.putus', data: { izinId: 'iz_1', keputusan: 'ya', dari: 'hp' } });
  assert.deepEqual(k.izin, []);
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(k))), JSON.stringify(k).replace(/"sistem":null/, '"sistem":null'));
});

test('penyaring: pratinjau sampai ke kendali, tidak pernah ke lihat (privat nyala maupun mati)', () => {
  assert.equal(saring(izinMinta, 'kendali', false).data.pratinjau, ISI);
  assert.equal(saring(izinMinta, 'kendali', true).data.pratinjau, ISI);
  for (const privat of [false, true]) {
    const lihat = saring(izinMinta, 'lihat', privat);
    assert.ok(!JSON.stringify(lihat).includes(ISI), `privat=${privat}`);
    assert.equal(lihat.data.risiko, 'sedang', 'risiko tetap terlihat supaya banner hidup');
  }
  assert.match(saring(izinMinta, 'lihat', false).data.judul, /catatan\/baru\.md/, 'nama berkas tampil bila privat mati');
  assert.ok(!JSON.stringify(saring(izinMinta, 'lihat', true)).includes('baru.md'), 'nama berkas disamarkan bila privat nyala');
  assert.equal('pratinjau' in izinMinta.data, true, 'peristiwa asli tidak diubah');
});

test('penyaring keadaan (snapshot): pratinjau dibuang untuk lihat, dipertahankan untuk kendali', () => {
  const k = terapkan(terapkan(keadaanAwal(), { v: 1, seq: 1, t: '2026-12-03T10:00:00Z', tugas: 'tg_1', jenis: 'tugas.mulai', data: { judul: 'x', langkahTotal: 0, sumber: 'hp' } }), izinMinta);
  assert.equal(saringKeadaan(k, 'kendali', false).izin[0].pratinjau, ISI);
  for (const privat of [false, true]) assert.ok(!JSON.stringify(saringKeadaan(k, 'lihat', privat)).includes(ISI), `privat=${privat}`);
  assert.equal(k.izin[0].pratinjau, ISI, 'keadaan server tidak diubah oleh penyaringan');
});
