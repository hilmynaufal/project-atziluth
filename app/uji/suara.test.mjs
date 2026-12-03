// Logika perintah suara (tanpa peramban): hasil sementara dan final, galat ramah, dan pembatalan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buatPengenal, cariPengenal, pesanGalatSuara } from '../src/suara.js';

function kelasPalsu() {
  const daftar = [];
  class P {
    constructor() { daftar.push(this); this.mulaiDipanggil = 0; this.berhenti = 0; this.batal = 0; }
    start() { this.mulaiDipanggil++; this.onstart?.(); }
    stop() { this.berhenti++; this.onend?.(); }
    abort() { this.batal++; }
  }
  return { P, daftar };
}
const hasil = (...baris) => ({ results: baris.map(([t, final]) => Object.assign([{ transcript: t }], { isFinal: final })) });

test('hasil sementara lalu final: teks digabung, selesai membawa teks akhir', () => {
  const { P, daftar } = kelasPalsu(); const log = []; let akhir;
  const s = buatPengenal({ Pengenal: P, padaTeks: (t, f) => log.push([t, f]), padaSelesai: (h) => { akhir = h; } });
  s.mulai();
  assert.equal(s.mendengar(), true);
  assert.equal(daftar[0].lang, 'id-ID'); assert.equal(daftar[0].interimResults, true);
  daftar[0].onresult(hasil(['buka', false]));
  daftar[0].onresult(hasil(['buka presentasi', true]));
  daftar[0].onend();
  assert.deepEqual(log, [['buka', false], ['buka presentasi', true]]);
  assert.deepEqual(akhir, { teks: 'buka presentasi', galat: null });
  assert.equal(s.mendengar(), false);
});

test('mulai dua kali tidak membuat dua pengenal; henti memanggil stop dan hasil tetap dipakai', () => {
  const { P, daftar } = kelasPalsu(); let akhir;
  const s = buatPengenal({ Pengenal: P, padaTeks() {}, padaSelesai: (h) => { akhir = h; } });
  s.mulai(); s.mulai();
  assert.equal(daftar.length, 1);
  daftar[0].onresult(hasil(['halo', true]));
  s.henti();
  assert.equal(daftar[0].berhenti, 1);
  assert.equal(akhir.teks, 'halo');
});

test('galat: pesan ramah, dibedakan konteks aman; galat diabaikan bila sudah ada teks', () => {
  assert.match(pesanGalatSuara('not-allowed', false), /HTTPS/);
  assert.match(pesanGalatSuara('not-allowed', true), /Izin mikrofon/);
  assert.match(pesanGalatSuara('no-speech', true), /Tidak ada suara/);
  assert.equal(pesanGalatSuara('aborted', true), '');
  assert.match(pesanGalatSuara('xyz', true), /gagal/);

  const { P, daftar } = kelasPalsu(); let akhir;
  const s = buatPengenal({ Pengenal: P, aman: false, padaTeks() {}, padaSelesai: (h) => { akhir = h; } });
  s.mulai(); daftar[0].onerror({ error: 'not-allowed' }); daftar[0].onend();
  assert.deepEqual(akhir, { teks: '', galat: pesanGalatSuara('not-allowed', false) });

  s.mulai(); daftar[1].onresult(hasil(['ada teks', true])); daftar[1].onerror({ error: 'network' }); daftar[1].onend();
  assert.deepEqual(akhir, { teks: 'ada teks', galat: null });
});

test('batal: tidak ada callback selesai; start yang melempar dilaporkan sebagai galat', () => {
  const { P, daftar } = kelasPalsu(); let dipanggil = 0;
  const s = buatPengenal({ Pengenal: P, padaTeks() {}, padaSelesai: () => { dipanggil++; } });
  s.mulai(); s.batal(); daftar[0].onend?.();
  assert.equal(dipanggil, 0);
  assert.equal(s.mendengar(), false);

  class Rusak { start() { throw new Error('x'); } }
  let g;
  buatPengenal({ Pengenal: Rusak, padaTeks() {}, padaSelesai: (h) => { g = h; } }).mulai();
  assert.match(g.galat, /tidak bisa dimulai/);
});

test('cariPengenal: SpeechRecognition atau webkitSpeechRecognition, kalau tidak null', () => {
  class A {} class B {}
  assert.equal(cariPengenal({ SpeechRecognition: A, webkitSpeechRecognition: B }), A);
  assert.equal(cariPengenal({ webkitSpeechRecognition: B }), B);
  assert.equal(cariPengenal({}), null);
});
