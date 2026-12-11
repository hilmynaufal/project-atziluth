import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GERAKAN, jedaIdle, pilihGerakan, lirikMata, mengantukKe, bobMusik, posisiNota, layarHpTerang } from '../src/idle-chibi.js';
import { LAMA_SAPA } from '../src/maskot-chibi.js';

test('GERAKAN: lima gerakan, tak satu pun memakai pose yang berarti status kerja', () => {
  assert.deepEqual(Object.keys(GERAKAN).sort(), ['hp', 'melamun', 'melambai', 'mengantuk', 'musik'].sort());
  for (const g of Object.values(GERAKAN)) {
    assert.ok(!['mengetik', 'membaca', 'menyusun', 'berpikir', 'menunggu', 'galat', 'selesai'].includes(g.pose), g.pose);
    assert.ok(g.lama > 0 && g.bobot > 0);
  }
  assert.equal(GERAKAN.melambai.lama, LAMA_SAPA, 'lama lambaian sama dengan tiga siklus di maskot-chibi');
});

test('jedaIdle: 45 sampai 120 detik, nilai di luar rentang dijepit', () => {
  assert.equal(jedaIdle(0), 45); assert.equal(jedaIdle(1), 120); assert.equal(jedaIdle(9), 120); assert.equal(jedaIdle(-3), 45);
});

test('pilihGerakan: menurut bobot, tidak pernah sama dengan yang terakhir, dan semua bisa terpilih', () => {
  const dilihat = new Set();
  for (let k = 0; k < 1000; k++) {
    const acak = k / 1000;
    const n = pilihGerakan(acak, null); dilihat.add(n);
    for (const t of Object.keys(GERAKAN)) assert.notEqual(pilihGerakan(acak, /** @type {any} */ (t)), t);
  }
  assert.equal(dilihat.size, 5);
  assert.equal(pilihGerakan(0.9999999, null), 'mengantuk', 'ujung atas jatuh ke gerakan terakhir daftar');
  // bobot: melamun (4) lebih sering daripada melambai (2)
  const hitung = Object.fromEntries(Object.keys(GERAKAN).map((n) => [n, 0]));
  for (let k = 0; k < 14000; k++) hitung[pilihGerakan(k / 14000, null)]++;
  assert.ok(hitung.melamun > hitung.melambai && hitung.musik > hitung.hp);
});

test('melamun: melirik kiri, kembali, kanan, kembali', () => {
  assert.deepEqual([0, 3, 4, 11, 12, 15, 16, 27, 28, 39].map(lirikMata), [0, 0, -1, -1, 0, 0, 1, 1, 0, 0]);
});

test('mengantuk: kedip panjang lalu terkantuk sebentar, kepala turun hanya saat mata tertutup', () => {
  for (let i = 0; i < 40; i++) { const g = mengantukKe(i); assert.equal(g.turun, g.tutup ? 1 : 0, String(i)); }
  assert.equal(mengantukKe(7).tutup, false); assert.equal(mengantukKe(8).tutup, true);
  assert.equal(mengantukKe(19).tutup, true); assert.equal(mengantukKe(20).tutup, false);
  assert.equal(mengantukKe(29).tutup, true); assert.equal(mengantukKe(35).tutup, false);
});

test('musik: badan naik-turun tiap dua ketukan; dua not naik dan hilang di ujung siklus', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(bobMusik), [0, 0, 1, 1, 0, 0]);
  const a = posisiNota(0, 0), b = posisiNota(8, 0);
  assert.ok(a && b && b.y < a.y, 'not naik');
  assert.equal(posisiNota(14, 0), null); assert.equal(posisiNota(15, 0), null);
  assert.notDeepEqual(posisiNota(0, 0), posisiNota(0, 1), 'dua not berselang fase dan posisi x');
  for (let i = 0; i < 64; i++) for (const u of [0, 1]) { const n = posisiNota(i, /** @type {0|1} */ (u)); if (n) assert.ok(n.y >= 40 && n.y <= 86 && n.x >= 152, `${i}/${u}`); }
});

test('layar HP: pola terang-redup berulang tiap enam ketukan', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(layarHpTerang), [true, true, false, true, false, false, true]);
});
