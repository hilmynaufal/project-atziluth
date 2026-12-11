import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buatMesin, poseAset } from '../src/maskot-gambar.js';

// Bentuk manifest sama dengan app/public/maskot/atz/manifest.json (100 ms per bingkai).
const MANIFEST = { durasiBingkai: 100, pose: { idle: { ulang: 24 }, berpikir: { masuk: 15, ulang: 30, keluar: 15 }, membaca: { masuk: 32, ulang: 22, keluar: 32 } } };

/** Jam tiruan: pewaktu dijalankan berurutan saat waktu dimajukan. */
function jamTiruan() {
  let t = 0, n = 0;
  /** @type {Map<number, { kapan: number, fn: () => void }>} */ const antre = new Map();
  return {
    sekarang: () => t,
    tunda: (/** @type {() => void} */ fn, /** @type {number} */ ms) => { const id = ++n; antre.set(id, { kapan: t + ms, fn }); return id; },
    batal: (/** @type {number} */ id) => { antre.delete(id); },
    maju(/** @type {number} */ ms) {
      const akhir = t + ms;
      for (;;) {
        const [id, p] = [...antre.entries()].sort((a, b) => a[1].kapan - b[1].kapan)[0] ?? [];
        if (!p || p.kapan > akhir) break;
        antre.delete(/** @type {number} */ (id)); t = p.kapan; p.fn();
      }
      t = akhir;
    },
  };
}

function siapkan() {
  const jam = jamTiruan();
  /** @type {[number, string][]} */ const diputar = [];
  const m = buatMesin({ manifest: MANIFEST, putar: (k) => diputar.push([jam.sekarang(), k]), sekarang: jam.sekarang, tunda: jam.tunda, batal: jam.batal });
  return { jam, diputar, m };
}

test('pose aplikasi dipetakan ke klip yang ada; yang belum ada memakai yang terdekat', () => {
  assert.equal(poseAset('berpikir', MANIFEST.pose), 'berpikir');
  assert.equal(poseAset('membaca', MANIFEST.pose), 'membaca');
  assert.equal(poseAset('mengetik', MANIFEST.pose), 'berpikir');
  for (const p of ['diam', 'menunggu', 'galat', 'selesai', 'tak-dikenal']) assert.equal(poseAset(p, MANIFEST.pose), 'idle', p);
  assert.equal(poseAset('mengetik', { idle: { ulang: 24 } }), 'idle', 'tanpa berpikir, mengetik jatuh ke idle');
});

test('dari idle, pose baru menunggu putaran idle kembali ke awal, lalu masuk dan bertahan', () => {
  const { jam, diputar, m } = siapkan();
  m.mulai();
  assert.deepEqual(diputar, [[0, 'idle-ulang']]);
  jam.maju(1000);
  m.tuju('berpikir');
  jam.maju(1399);
  assert.equal(diputar.length, 1, 'belum boleh masuk sebelum putaran idle (2,4 detik) selesai');
  jam.maju(1);
  assert.deepEqual(diputar.at(-1), [2400, 'berpikir-masuk']);
  jam.maju(1500);
  assert.deepEqual(diputar.at(-1), [3900, 'berpikir-ulang']);
  assert.equal(m.keadaan, 'ulang');
  jam.maju(10_000);
  assert.equal(diputar.length, 3, 'selama target tetap, putaran ulang tidak diganti');
});

test('kembali ke diam: keluar menunggu akhir putaran ulang, lalu idle lagi', () => {
  const { jam, diputar, m } = siapkan();
  m.mulai(); m.tuju('berpikir');
  jam.maju(2400 + 1500);                 // masuk selesai pada 3900, ulang mulai
  jam.maju(1000); m.tuju('idle');        // di tengah putaran ulang (3 detik)
  jam.maju(1999);
  assert.equal(diputar.at(-1)?.[1], 'berpikir-ulang');
  jam.maju(1);
  assert.deepEqual(diputar.at(-1), [6900, 'berpikir-keluar']);
  jam.maju(1500);
  assert.deepEqual(diputar.at(-1), [8400, 'idle-ulang']);
  assert.equal(m.keadaan, 'idle');
});

test('berpindah pose: keluar dari pose lama lalu langsung masuk pose baru tanpa menunggu idle', () => {
  const { jam, diputar, m } = siapkan();
  m.mulai(); m.tuju('berpikir');
  jam.maju(3900);
  m.tuju('membaca');
  jam.maju(3000 + 1500);
  assert.deepEqual(diputar.slice(-2).map(([, k]) => k), ['berpikir-keluar', 'membaca-masuk']);
  jam.maju(3200);
  assert.equal(diputar.at(-1)?.[1], 'membaca-ulang');
});

test('target berubah lagi saat menunggu idle: permintaan dibatalkan, idle tidak diulang dari awal', () => {
  const { jam, diputar, m } = siapkan();
  m.mulai();
  m.tuju('berpikir'); jam.maju(500);
  m.tuju('idle');
  jam.maju(10_000);
  assert.deepEqual(diputar.map(([, k]) => k), ['idle-ulang']);
});

test('masuk selalu dituntaskan walau target berubah di tengahnya', () => {
  const { jam, diputar, m } = siapkan();
  m.mulai(); m.tuju('berpikir');
  jam.maju(2400 + 500);                  // di tengah masuk
  m.tuju('idle');
  jam.maju(1000);
  assert.equal(diputar.at(-1)?.[1], 'berpikir-ulang', 'masuk tuntas dulu');
  jam.maju(3000);                        // satu putaran ulang, lalu keluar
  assert.equal(diputar.at(-1)?.[1], 'berpikir-keluar');
});

test('henti menghentikan semua pergantian yang tertunda', () => {
  const { jam, diputar, m } = siapkan();
  m.mulai(); m.tuju('membaca');
  m.henti();
  jam.maju(60_000);
  assert.equal(diputar.length, 1);
});

test('pose menyusun memakai klip berpikir bila klip menyusun belum ada', () => {
  assert.equal(poseAset('menyusun', MANIFEST.pose), 'berpikir');
  assert.equal(poseAset('menyusun', { idle: { ulang: 24 } }), 'idle');
});
