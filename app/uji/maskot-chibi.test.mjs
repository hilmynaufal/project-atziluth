import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poseChibi, bisaKedip, geseranRambut, napasNaik, sedangKedip, geseranMata, gerakBadan, wilayahRambut, POSE_ASET, FPS } from '../src/maskot-chibi.js';
import { gayaDari } from '../src/maskot-gambar.js';

test('tiap pose aplikasi punya pose aset sendiri; yang tak dikenal jatuh ke diam', () => {
  for (const p of ['diam', 'berpikir', 'membaca', 'mengetik', 'menunggu', 'menyusun', 'mendengar', 'galat', 'selesai']) assert.ok(POSE_ASET.includes(p) && poseChibi(p) === p, p);
  assert.equal(poseChibi('entah'), 'diam');
});

test('hanya pose bermata terbuka yang berkedip (galat dan selesai bermata simbol)', () => {
  for (const p of ['diam', 'berpikir', 'membaca', 'mengetik', 'menunggu']) assert.equal(bisaKedip(p), true);
  for (const p of ['galat', 'selesai']) assert.equal(bisaKedip(p), false);
});

test('geseran rambut: nol di pangkal, bulat, dan tidak melebihi ayunan', () => {
  for (let t = 0; t < 6; t += 1 / FPS) {
    assert.equal(geseranRambut(92, 92, 160, t, 1.6, 0), 0);
    for (let y = 92; y < 160; y++) {
      const d = geseranRambut(y, 92, 160, t, 1.6, 0);
      assert.ok(Number.isInteger(d) && Math.abs(d) <= 2, `y=${y} t=${t} d=${d}`);
      assert.ok(!Object.is(d, -0));
    }
  }
  // bergerak sungguhan di ujung rambut
  const ada = Array.from({ length: 40 }, (_, i) => geseranRambut(159, 92, 160, i / FPS, 1.6, 0));
  assert.ok(ada.some((d) => d > 0) && ada.some((d) => d < 0));
});

test('napas bergantian 0 dan 1 piksel', () => {
  const v = new Set(Array.from({ length: 60 }, (_, i) => napasNaik(i / FPS)));
  assert.deepEqual([...v].sort(), [0, 1]);
});

test('kedip: tanpa keadaan, tidak terlalu sering, dan pendek', () => {
  let kali = 0, ketukan = 0, sebelum = false;
  const total = 60 * FPS; // satu menit
  for (let i = 0; i < total; i++) { const k = sedangKedip(i / FPS); if (k) ketukan++; if (k && !sebelum) kali++; sebelum = k; }
  assert.ok(kali >= 10 && kali <= 25, `kedip ${kali}x semenit`);
  assert.ok(ketukan / kali <= 3, 'tiap kedip paling lama tiga ketukan');
  assert.equal(sedangKedip(1.234), sedangKedip(1.234));
});

test('mata menyusuri halaman tetap di sekitar 1 piksel', () => {
  for (let t = 0; t < 10; t += 0.25) { const [dx, dy] = geseranMata(t); assert.ok(Math.abs(dx) <= 1 && dy === 1); }
});

test('gerak badan: galat bergetar, selesai jingkat, lainnya diam', () => {
  assert.deepEqual([0, 1, 2, 3].map((l) => gerakBadan('galat', l).dx), [-1, 1, -1, 1]);
  assert.deepEqual([0, 1, 2, 3].map((l) => gerakBadan('selesai', l).dy), [-1, -1, 0, 0]);
  assert.deepEqual(gerakBadan('diam', 5), { dx: 0, dy: 0 });
});

test('wilayah rambut kiri dipersempit bila lengan atau benda menutupinya', () => {
  assert.equal(wilayahRambut('diam')[0][1], 59);
  assert.equal(wilayahRambut('selesai')[0][1], 49);
  assert.equal(wilayahRambut('galat')[0][1], 46);
  assert.equal(wilayahRambut('galat').at(-1)?.[1], 175); // sisi kanan tidak berubah
  // mengetik: laptop di sisi kiri mulai baris 108, jadi wilayah kiri dipecah dua
  const m = wilayahRambut('mengetik');
  assert.deepEqual(m.slice(0, 2).map(([x0, x1, ya, yb]) => [x0, x1, ya, yb]), [[18, 59, 92, 108], [18, 36, 108, 160]]);
});

test('gayaDari: nilai tak dikenal jatuh ke piksel', () => {
  assert.equal(gayaDari('chibi'), 'chibi');
  assert.equal(gayaDari('gambar'), 'gambar');
  assert.equal(gayaDari('apa saja'), 'piksel');
  assert.equal(gayaDari(null), 'piksel');
});

test('lambaian: tiga siklus, sudut berulang, dan bisa berkedip', async () => {
  const { lambaiKe, LAMA_SAPA } = await import('../src/maskot-chibi.js');
  assert.equal(LAMA_SAPA, 3, '3 siklus x 8 ketukan pada 8 fps');
  assert.deepEqual(lambaiKe(0), { derajat: 0, dy: 0 });
  assert.deepEqual(lambaiKe(2), { derajat: -14, dy: -1 });
  assert.equal(lambaiKe(8).derajat, lambaiKe(0).derajat, 'siklus berulang');
  assert.equal(lambaiKe(-1).derajat, lambaiKe(7).derajat);
  assert.equal(poseChibi('melambai'), 'diam', 'melambai bukan pose tugas');
  assert.equal(poseChibi('hp'), 'diam', 'hp bukan pose tugas');
  assert.equal(poseChibi('menguap'), 'diam'); assert.equal(poseChibi('teh'), 'diam');
  for (const p of ['melambai', 'hp']) assert.equal(bisaKedip(p), true, p);
});
