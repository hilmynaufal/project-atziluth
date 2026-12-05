// Pemantau layar penuh: nilai SHQueryUserNotificationState dari proses PowerShell menjadi benar/salah; proses mati melepas efek.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { keadaanLayar, layarDipakaiPenuh, layarPenuhAsing, pantauLayarPenuh } from '../src/layar-penuh.mjs';

/** Proses tiruan: stdout yang bisa ditulisi, exit/error yang bisa dipicu, kill tercatat. */
function prosesPalsu() {
  const p = /** @type {any} */ (new EventEmitter());
  p.stdout = new PassThrough();
  p.dibunuh = false;
  p.kill = () => { p.dibunuh = true; };
  return p;
}
const tunggu = () => new Promise((r) => setImmediate(r));

test('layarDipakaiPenuh: hanya layar penuh, permainan, dan mode presentasi', () => {
  for (const k of [2, 3, 4]) assert.equal(layarDipakaiPenuh(k), true, String(k));
  for (const k of [0, 1, 5, 6, 7, 99]) assert.equal(layarDipakaiPenuh(k), false, String(k));
});

test('pantauLayarPenuh: melapor hanya saat berubah, mengabaikan baris sampah, dan berhenti rapi', async () => {
  const p = prosesPalsu();
  const panggilan = [];
  let argumen;
  const m = pantauLayarPenuh({ platform: 'win32', padaUbah: (v) => panggilan.push(v), mulaiProses: /** @type {any} */ ((...a) => { argumen = a; return p; }) });
  assert.equal(argumen[0], 'powershell.exe');
  assert.ok(argumen[1].includes('-EncodedCommand') && argumen[1].includes('-NoProfile'));
  assert.equal(argumen[2].windowsHide, true);
  const skrip = Buffer.from(argumen[1][argumen[1].indexOf('-EncodedCommand') + 1], 'base64').toString('utf16le');
  assert.match(skrip, /SHQueryUserNotificationState/);
  for (const b of ['5', 'bukan angka', '2', '2', '3', '5']) p.stdout.write(b + '\n');
  await tunggu();
  assert.deepEqual(panggilan, [true, false], 'awal normal tidak dilaporkan; 2 dan 3 sama-sama penuh; 5 normal lagi');
  p.stdout.write('4\n'); await tunggu();
  m.henti();
  assert.deepEqual(panggilan, [true, false, true, false], 'berhenti saat penuh melepas efek');
  assert.equal(p.dibunuh, true);
  p.emit('exit'); // setelah henti tidak melapor lagi
  assert.equal(panggilan.length, 4);
});

test('pantauLayarPenuh: proses mati atau gagal jalan tidak menahan efek; sistem selain Windows tidak memantau', async () => {
  const p = prosesPalsu();
  const panggilan = [];
  pantauLayarPenuh({ platform: 'win32', padaUbah: (v) => panggilan.push(v), mulaiProses: /** @type {any} */ (() => p) });
  p.stdout.write('3\n'); await tunggu();
  p.emit('exit', 1);
  assert.deepEqual(panggilan, [true, false]);
  p.emit('error', new Error('x'));
  assert.deepEqual(panggilan, [true, false], 'tidak melapor dua kali');

  let dipanggil = false;
  const m = pantauLayarPenuh({ platform: 'linux', padaUbah: () => { dipanggil = true; }, mulaiProses: /** @type {any} */ (() => { throw new Error('tidak boleh dijalankan'); }) });
  assert.equal(m.aktif, false);
  m.henti();
  assert.equal(dipanggil, false);
});

test('keadaanLayar: nama keadaan untuk status di HP', () => {
  assert.equal(keadaanLayar(1), 'terkunci');
  assert.equal(keadaanLayar(2), 'penuh');
  assert.equal(keadaanLayar(3), 'penuh');
  assert.equal(keadaanLayar(4), 'presentasi');
  for (const k of [5, 6, 7]) assert.equal(keadaanLayar(k), 'normal', String(k));
  assert.equal(keadaanLayar(null), 'tak-diketahui');
  assert.equal(keadaanLayar(99), 'tak-diketahui');
});

test('pantauLayarPenuh: padaKode melaporkan tiap kode berubah dan null saat berhenti', async () => {
  const p = prosesPalsu();
  const kode = [];
  const m = pantauLayarPenuh({ platform: 'win32', padaUbah: () => {}, padaKode: (k) => kode.push(k), mulaiProses: /** @type {any} */ (() => p) });
  for (const b of ['5', 'sampah', '1', '2']) p.stdout.write(b + '\n');
  await tunggu();
  assert.deepEqual(kode, [5, 1, 2]);
  m.henti();
  assert.deepEqual(kode, [5, 1, 2, null]);
});

test('layarPenuhAsing: presentasi Atziluth sendiri tidak membuat efek tepi mengalah, aplikasi lain tetap', () => {
  assert.equal(layarPenuhAsing(true, false), true, 'film atau game: mengalah');
  assert.equal(layarPenuhAsing(true, true), false, 'presentasi kita sendiri: efek tetap tampil');
  assert.equal(layarPenuhAsing(false, true), false);
  assert.equal(layarPenuhAsing(false, false), false);
});
