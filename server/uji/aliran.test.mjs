// Menguji aliran peristiwa lewat WebSocket sungguhan di 127.0.0.1 (port acak).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket as WsKlien } from 'ws';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { buatAplikasi } from '../src/aplikasi.js';

const statusPalsu = () => ({ cpu: 11, ram: 22, disk: 33, baterai: null, daring: true });
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const mulai = (tugas = 'tg_1') => ({ asisten: 'atz', tugas, jenis: 'tugas.mulai', data: { judul: 'Uji', langkahTotal: 2, sumber: 'hp' } });
const langkah = (idx, fase = 'berpikir', tugas = 'tg_1') => ({ asisten: 'atz', tugas, jenis: 'langkah.mulai', data: { idx, judul: `L${idx}`, fase } });

async function nyalakan(t, opsi = {}) {
  const s = await buatAplikasi({ statusMs: 0, detakMs: 0, bacaStatus: statusPalsu, ...opsi });
  await s.app.listen({ host: '127.0.0.1', port: 0 });
  s.port = s.app.server.address().port;
  t.after(() => s.tutup());
  // Perangkat `kendali` bawaan untuk semua uji (cara pairing yang sebenarnya diuji di autentikasi.test.mjs).
  s.token = s.autentikasi.tukarKode(s.autentikasi.buatKode('kendali').kode, 'uji').token;
  return s;
}

/** Klien uji: mengumpulkan pesan dan bisa menunggu sampai jumlah tertentu. */
function sambung(t, s, query = '', opsiWs = {}) {
  const ws = new WsKlien(`ws://127.0.0.1:${s.port}/ws${query}`, { ...opsiWs, headers: { Authorization: `Bearer ${s.token}` } });
  const pesan = [];
  let ditutup = false;
  ws.on('message', (d) => pesan.push(JSON.parse(d.toString())));
  ws.on('close', () => { ditutup = true; });
  t.after(() => ws.terminate());
  return {
    ws, pesan, ditutup: () => ditutup,
    async tunggu(n, ms = 2000) {
      const batas = Date.now() + ms;
      while (pesan.length < n && Date.now() < batas) await tidur(10);
      assert.ok(pesan.length >= n, `menunggu ${n} pesan, hanya ada ${pesan.length}`);
      return pesan;
    },
    tutup() { ws.close(); },
  };
}

test('klien baru menerima snapshot lebih dulu, tanpa riwayat', async (t) => {
  const s = await nyalakan(t);
  s.catat(mulai()); s.catat(langkah(0));
  const k = sambung(t, s);
  await k.tunggu(1); await tidur(100);
  assert.equal(k.pesan.length, 1);
  assert.equal(k.pesan[0].jenis, 'keadaan.snapshot');
  assert.equal(k.pesan[0].data.seq, 2);
  assert.equal(k.pesan[0].data.terpotong, false);
  assert.equal(k.pesan[0].data.keadaan.mode, 'jalan');
});

test('peristiwa baru disiarkan ke semua klien', async (t) => {
  const s = await nyalakan(t);
  const a = sambung(t, s), b = sambung(t, s);
  await a.tunggu(1); await b.tunggu(1);
  s.catat(mulai());
  await a.tunggu(2); await b.tunggu(2);
  assert.equal(a.pesan[1].jenis, 'tugas.mulai');
  assert.equal(b.pesan[1].seq, 1);
});

test('sambung ulang dengan sejak=N menerima persis yang terlewat', async (t) => {
  const s = await nyalakan(t);
  s.catat(mulai()); s.catat(langkah(0)); s.catat(langkah(1, 'membaca'));
  const k = sambung(t, s, '?sejak=1');
  await k.tunggu(3);
  assert.equal(k.pesan[0].jenis, 'keadaan.snapshot');
  assert.deepEqual(k.pesan.slice(1).map((p) => p.seq), [2, 3]);
});

test('keadaan klien setelah sambung ulang sama dengan keadaan server', async (t) => {
  const s = await nyalakan(t);
  s.catat(mulai()); s.catat(langkah(0));
  const k1 = sambung(t, s); await k1.tunggu(1);
  let keadaan = k1.pesan[0].data.keadaan;
  const seqPutus = k1.pesan[0].data.seq;
  k1.tutup(); await tidur(50);

  s.catat(langkah(1, 'menulis'));
  s.catat({ asisten: 'atz', tugas: 'tg_1', jenis: 'izin.minta', data: { izinId: 'iz_1', risiko: 'sedang', judul: 'Kirim?', kedaluwarsa: '2026-12-02T09:10:00Z' } });

  const k2 = sambung(t, s, `?sejak=${seqPutus}`); await k2.tunggu(3);
  keadaan = k2.pesan[0].data.keadaan;
  for (const p of k2.pesan.slice(1)) keadaan = terapkan(keadaan, p); // sudah ≤ seq snapshot, harus diabaikan
  assert.deepEqual(keadaan, s.keadaan());
  assert.equal(keadaan.mode, 'izin');
});

test('jarak lebih dari batas replay: hanya snapshot dengan terpotong=true', async (t) => {
  const s = await nyalakan(t, { batasReplay: 3 });
  s.catat(mulai());
  for (let i = 0; i < 5; i++) s.catat(langkah(i));
  const k = sambung(t, s, '?sejak=0');
  await k.tunggu(1); await tidur(100);
  assert.equal(k.pesan.length, 1);
  assert.equal(k.pesan[0].data.terpotong, true);
});

test('sejak yang lebih besar dari seq server (DB diganti) dianggap terpotong', async (t) => {
  const s = await nyalakan(t);
  s.catat(mulai());
  const k = sambung(t, s, '?sejak=999');
  await k.tunggu(1); await tidur(100);
  assert.equal(k.pesan.length, 1);
  assert.equal(k.pesan[0].data.terpotong, true);
});

test('sistem.status disiarkan tetapi tidak disimpan dan tidak memajukan seq', async (t) => {
  const s = await nyalakan(t, { statusMs: 30 });
  const k = sambung(t, s); await k.tunggu(3);
  const status = k.pesan.filter((p) => p.jenis === 'sistem.status');
  assert.ok(status.length >= 2);
  assert.equal(status[0].seq, undefined);
  assert.equal(status[0].data.cpu, 11);
  assert.equal(s.penyimpanan.seqTerakhir(), 0);
});

test('REST /peristiwa dan /kesehatan', async (t) => {
  const s = await nyalakan(t);
  s.catat(mulai()); s.catat(langkah(0));
  const sehat = await (await fetch(`http://127.0.0.1:${s.port}/kesehatan`)).json();
  assert.deepEqual(sehat, { ok: true }); // publik dan tidak membocorkan apa pun
  const r = await (await fetch(`http://127.0.0.1:${s.port}/peristiwa?sejak=1`, { headers: { Authorization: `Bearer ${s.token}` } })).json();
  assert.deepEqual(r.peristiwa.map((p) => p.seq), [2]);
});

test('klien yang tak membalas ping diputus; klien normal bertahan', async (t) => {
  const s = await nyalakan(t, { detakMs: 40 });
  const mati = sambung(t, s, '', { autoPong: false });
  const hidup = sambung(t, s);
  await mati.tunggu(1); await hidup.tunggu(1);
  await tidur(400);
  assert.ok(mati.ditutup(), 'klien tanpa pong harus diputus');
  assert.ok(!hidup.ditutup(), 'klien normal harus tetap tersambung');
  assert.equal(s.jumlahKlien(), 1);
});

test('keadaan dibangun ulang dari DB saat server menyala lagi', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'atziluth-'));
  const berkasDb = join(dir, 'uji.db');
  const servers = [];
  try {
    // Tugas selesai: keadaan dipulihkan apa adanya dari DB.
    const a = await nyalakan(t, { berkasDb }); servers.push(a);
    a.catat(mulai()); a.catat(langkah(0)); a.catat(langkah(1, 'membaca'));
    a.catat({ asisten: 'atz', tugas: 'tg_1', jenis: 'tugas.selesai', data: { ringkasan: 'ok' } });
    await a.tutup();

    const b = await nyalakan(t, { berkasDb }); servers.push(b);
    assert.equal(b.keadaan().mode, 'selesai');
    assert.equal(b.keadaan().tugas.idx, 1);
    assert.equal(b.keadaan().seqTerakhir, 4);
    const k = sambung(t, b); await k.tunggu(1);
    assert.equal(k.pesan[0].data.keadaan.tugas.id, 'tg_1');
    assert.equal(k.pesan[0].data.seq, 4);
    await b.tutup();

    // Tugas menggantung (server mati di tengah): ditutup dengan tugas.gagal, bukan dibiarkan "bekerja".
    const c = await nyalakan(t, { berkasDb }); servers.push(c);
    c.catat(mulai('tg_2')); c.catat(langkah(0, 'membaca', 'tg_2'));
    await c.tutup();

    const d = await nyalakan(t, { berkasDb }); servers.push(d);
    assert.equal(d.keadaan().mode, 'galat');
    assert.equal(d.keadaan().tugas.id, 'tg_2');
    assert.equal(d.penyimpanan.sejak(0).at(-1).jenis, 'tugas.gagal');
    assert.equal(d.keadaan().seqTerakhir, d.penyimpanan.seqTerakhir());
  } finally {
    // Tutup semua dulu, bahkan bila assertion di atas gagal: di Windows berkas DB yang terbuka tidak bisa dihapus.
    for (const s of servers) await s.tutup();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test('peristiwa tidak sah ditolak dan tidak sampai ke klien', async (t) => {
  const s = await nyalakan(t);
  const k = sambung(t, s); await k.tunggu(1);
  assert.throws(() => s.catat({ asisten: 'atz', tugas: 'tg_1', jenis: 'langkah.mulai', data: { idx: 0, judul: 'x', fase: 'melamun' } }));
  await tidur(100);
  assert.equal(k.pesan.length, 1);
  assert.equal(s.penyimpanan.seqTerakhir(), 0);
});
