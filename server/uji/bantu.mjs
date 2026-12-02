// Pembantu bersama untuk uji integrasi (bukan berkas uji: namanya tidak berakhiran .test.mjs).
import assert from 'node:assert/strict';
import { WebSocket as WsKlien } from 'ws';
import { buatAplikasi } from '../src/aplikasi.js';

export const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

export async function tungguSampai(kondisi, ms = 2000, pesan = 'kondisi tidak terpenuhi tepat waktu') {
  const batas = Date.now() + ms;
  while (!kondisi() && Date.now() < batas) await tidur(10);
  assert.ok(kondisi(), pesan);
}

export async function nyalakan(t, opsi = {}) {
  const s = await buatAplikasi({ statusMs: 0, detakMs: 0, ...opsi });
  await s.app.listen({ host: '127.0.0.1', port: 0 });
  s.port = s.app.server.address().port;
  s.url = (j) => `http://127.0.0.1:${s.port}${j}`;
  t.after(() => s.tutup());
  return s;
}

export const daftar = (s, lingkup = 'kendali', nama = 'uji') => s.autentikasi.tukarKode(s.autentikasi.buatKode(lingkup).kode, nama);
export const auth = (token) => ({ Authorization: `Bearer ${token}` });

export const kirimJson = (s, jalur, token, badan, metode = 'POST') => fetch(s.url(jalur), {
  method: metode,
  headers: { ...(badan === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? auth(token) : {}) },
  body: badan === undefined ? undefined : JSON.stringify(badan),
});

export function sambung(t, s, token, query = '') {
  const ws = new WsKlien(`ws://127.0.0.1:${s.port}/ws${query}`, { headers: auth(token) });
  const pesan = []; let ditutup = false;
  ws.on('message', (d) => pesan.push(JSON.parse(d.toString())));
  ws.on('close', () => { ditutup = true; });
  ws.on('error', () => {});
  t.after(() => ws.terminate());
  return { pesan, ditutup: () => ditutup, tunggu: (n) => tungguSampai(() => pesan.length >= n) };
}

/** Janji yang diselesaikan dari luar, untuk menahan panggilan LLM palsu. */
export function tunda() {
  let selesai, gagal;
  const janji = new Promise((a, b) => { selesai = a; gagal = b; });
  return { janji, selesai, gagal };
}

/** Klien LLM palsu: mencatat panggilan, perilakunya ditentukan oleh `perilaku(arg, nomorPanggilan)`. */
export function llmPalsu(perilaku = () => ({ teks: 'balasan uji', pemakaian: null })) {
  const panggilan = [];
  return { panggilan, async selesaikan(arg) { panggilan.push(arg); return perilaku(arg, panggilan.length); } };
}

export const jenisPeristiwa = (s) => s.penyimpanan.sejak(0).map((p) => p.jenis);
