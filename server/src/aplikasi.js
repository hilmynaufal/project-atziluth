// Server: aliran peristiwa lewat WebSocket, riwayat lewat REST. Autentikasi menyusul di T2,
// jadi di T1 server hanya boleh mendengarkan 127.0.0.1.
import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { DATA_STATUS } from '@atziluth/bersama/skema';
import { Penyimpanan } from './penyimpanan.js';
import { bacaStatusLaptop } from './status.js';

/**
 * @param {object} [opsi]
 * @param {string} [opsi.berkasDb]       jalur DB, default ':memory:'
 * @param {number} [opsi.batasReplay]    jumlah peristiwa tertinggal maksimal yang dikirim ulang
 * @param {number} [opsi.detakMs]        selang ping; klien yang melewatkan 2 detak diputus
 * @param {number} [opsi.statusMs]       selang `sistem.status`; 0 untuk mematikan
 * @param {() => any} [opsi.bacaStatus]  pembaca status laptop (bisa diganti saat uji)
 */
export async function buatAplikasi(opsi = {}) {
  const { berkasDb = ':memory:', batasReplay = 500, detakMs = 15000, statusMs = 2000, bacaStatus = bacaStatusLaptop } = opsi;
  const penyimpanan = new Penyimpanan(berkasDb);
  const app = Fastify({ logger: false });
  await app.register(websocket);

  let keadaan = keadaanAwal();
  for (const p of penyimpanan.dariTugasTerakhir()) keadaan = terapkan(keadaan, p);

  /** @type {Map<any, { terlewat: number }>} */
  const klien = new Map();
  const kirim = (/** @type {any} */ s, /** @type {object} */ obj) => { if (s.readyState === 1) s.send(JSON.stringify(obj)); };
  const siarkan = (/** @type {object} */ obj) => { for (const s of klien.keys()) kirim(s, obj); };

  /** Menyimpan, memperbarui keadaan, dan menyiarkan satu peristiwa. */
  function catat(/** @type {Parameters<Penyimpanan['tambah']>[0]} */ masukan) {
    const p = penyimpanan.tambah(masukan);
    keadaan = terapkan(keadaan, p);
    siarkan(p);
    return p;
  }

  /** Menyiarkan status laptop. Tidak disimpan dan tidak punya seq. */
  function siarkanStatus() {
    const data = DATA_STATUS.parse(bacaStatus());
    const p = { v: 1, t: new Date().toISOString(), asisten: 'atz', jenis: 'sistem.status', data };
    keadaan = terapkan(keadaan, p);
    siarkan(p);
  }

  const snapshot = (/** @type {boolean} */ terpotong) => ({ v: 1, jenis: 'keadaan.snapshot', data: { keadaan, seq: penyimpanan.seqTerakhir(), terpotong } });

  app.get('/kesehatan', async () => ({ ok: true, seq: penyimpanan.seqTerakhir(), klien: klien.size }));

  app.get('/peristiwa', async (req) => {
    const q = /** @type {Record<string, string>} */ (req.query);
    const sejak = Math.max(0, Number.parseInt(q.sejak ?? '0', 10) || 0);
    const batas = Math.min(batasReplay, Math.max(1, Number.parseInt(q.batas ?? String(batasReplay), 10) || batasReplay));
    return { peristiwa: penyimpanan.sejak(sejak, batas) };
  });

  app.get('/ws', { websocket: true }, (socket, req) => {
    const q = /** @type {Record<string, string>} */ (req.query);
    const seqKini = penyimpanan.seqTerakhir();
    // Tanpa `sejak`, klien baru hanya menerima snapshot (riwayat diambil lewat REST bila perlu).
    const sejak = q.sejak === undefined ? seqKini : Number.parseInt(q.sejak, 10);
    const sah = Number.isInteger(sejak) && sejak >= 0 && sejak <= seqKini;
    const tertinggal = sah ? penyimpanan.sejak(sejak, batasReplay + 1) : [];
    const terpotong = !sah || tertinggal.length > batasReplay;

    // Semua dikirim dalam satu putaran sinkron, jadi tidak ada peristiwa baru yang menyela.
    kirim(socket, snapshot(terpotong));
    if (!terpotong) for (const p of tertinggal) kirim(socket, p);
    klien.set(socket, { terlewat: 0 });

    socket.on('pong', () => { const k = klien.get(socket); if (k) k.terlewat = 0; });
    socket.on('close', () => klien.delete(socket));
    socket.on('error', () => klien.delete(socket));
  });

  /** @type {ReturnType<typeof setInterval>[]} */
  const pewaktu = [];
  if (detakMs > 0) pewaktu.push(setInterval(() => {
    for (const [s, k] of klien) {
      if (k.terlewat >= 2) { s.terminate(); klien.delete(s); continue; }
      k.terlewat++;
      try { s.ping(); } catch { /* sudah putus */ }
    }
  }, detakMs));
  if (statusMs > 0) pewaktu.push(setInterval(siarkanStatus, statusMs));

  let tertutup = false;
  async function tutup() {
    if (tertutup) return;
    tertutup = true;
    for (const w of pewaktu) clearInterval(w);
    for (const s of klien.keys()) s.terminate();
    await app.close();
    penyimpanan.tutup();
  }

  return { app, penyimpanan, catat, siarkanStatus, tutup, keadaan: () => keadaan, jumlahKlien: () => klien.size };
}
