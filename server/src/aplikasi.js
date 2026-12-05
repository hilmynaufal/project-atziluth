// Server: aliran peristiwa lewat WebSocket, riwayat dan pengelolaan perangkat lewat REST.
// Hanya mendengarkan 127.0.0.1; akses dari HP lewat `tailscale serve` (HTTPS di depan server).
// Semua rute kecuali /kesehatan dan /pairing butuh token perangkat.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { buangKotak, daftarKotak, jalurKotak, MAKS_UKURAN_KOTAK, simpanKotak } from './kotak.js';
import { join } from 'node:path';
import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import { z } from 'zod';
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { DATA_STATUS } from '@atziluth/bersama/skema';
import { Penyimpanan } from './penyimpanan.js';
import { Autentikasi } from './autentikasi.js';
import { saring, saringKeadaan } from './saring.js';
import { bacaStatusLaptop } from './status.js';
import { buatAgen, GalatAgen } from './agen.js';
import { buatDorong } from './dorong.js';
import { daftarPdf, hostPublikDns, periksaPdf, periksaUrl, TOMBOL_PRESENTASI } from './presentasi.js';
import { buatAlatPresentasi, gabungAlat } from './alat/presentasi.js';
import { buatAlatLayar } from './alat/layar.js';
import { SkemaAturLayar, bersihkanStatusLayar, periksaGambarLayar } from './kendali-layar.js';
import { PERSONA_CADANGAN } from './persona.js';

const MASA_TIKET_MS = 30_000;
const JENDELA_PAIRING_MS = 60_000;
const BATAS_GAGAL_PAIRING = 5;
const HOST_LOKAL = new Set(['127.0.0.1', 'localhost', '[::1]']);

/**
 * @param {object} [opsi]
 * @param {string} [opsi.berkasDb]          jalur DB, default ':memory:'
 * @param {number} [opsi.batasReplay]       jumlah peristiwa tertinggal maksimal yang dikirim ulang
 * @param {number} [opsi.detakMs]           selang ping dan pemeriksaan perangkat dicabut
 * @param {number} [opsi.statusMs]          selang `sistem.status`; 0 untuk mematikan
 * @param {() => any} [opsi.bacaStatus]     pembaca status laptop (bisa diganti saat uji)
 * @param {() => Date} [opsi.jam]           sumber waktu (bisa diganti saat uji)
 * @param {string[]} [opsi.asalDiizinkan]   Origin tambahan yang boleh, mis. 'https://laptop.tailnet.ts.net'
 * @param {import('./llm.js').KlienLlm | null} [opsi.llm]  klien LLM; null bila belum dikonfigurasi
 * @param {() => string} [opsi.ambilPersona]   pemuat kepribadian
 * @param {number} [opsi.batasRiwayat]         jumlah pesan riwayat yang dikirim ke model
 * @param {import('./agen.js').AlatAgen | null} [opsi.alat]  alat untuk agen (mis. alat berkas); null = hanya bercakap
 * @param {string} [opsi.catatanAlat]  penjelasan alat Atziluth untuk model; kosong = catatan bawaan alat berkas
 * @param {{ ambilPersona: () => string, alat: import('./agen.js').AlatAgen | null, catatanAlat?: string } | null} [opsi.beriah]  asisten kedua (peneliti); null = tidak ada
 * @param {{ ambilPersona: () => string, alat: import('./agen.js').AlatAgen, catatanAlat?: string } | null} [opsi.yetzirah]  asisten pembentuk (Rakit lewat Claude Code); mendapat juga alat dari alatPresentasiAtz
 * @param {{ ambilPersona: () => string, alat: import('./agen.js').AlatAgen | null, catatanAlat?: string, lihatGambar?: boolean, tutup?: () => Promise<void> } | null} [opsi.assiah]  asisten ketiga (pelaksana, browser); null = tidak ada
 * @param {string | null} [opsi.folderTangkapan]  tempat file screenshot; disajikan lewat GET /tangkapan/:berkas (lingkup kendali)
 * @param {string | null} [opsi.folderKotak]  folder tukar berkas HP dan laptop (/kotak, kendali)
 * @param {string | null} [opsi.folderPresentasi]  folder berkas PDF presentasi; dikendalikan lewat /presentasi (kendali) dan ditampilkan klien desktop
 * @param {number} [opsi.waktuLayarMs]  batas menunggu jawaban layar laptop untuk satu langkah alat layar (diganti saat uji)
 * @param {string[]} [opsi.asalInternalPresentasi]  origin lokal yang boleh dipresentasikan (mis. Rakit); dinormalkan pemanggil
 * @param {((kendali: { bukaUrl: (url: string) => Promise<{ ok: true, host: string } | { ok: false, galat: string }>, layarTerhubung: () => boolean }) => import('./agen.js').AlatAgen | null) | null} [opsi.alatPresentasiAtz]
 *   pembuat alat Atziluth yang perlu membuka presentasi (mis. tampilkan_rakit); digabung dengan alat Atziluth
 * @param {number} [opsi.batasLangkahAtz]   putaran alat maksimal Atziluth (mis. lebih banyak saat bisa membangun dashboard)
 * @param {(host: string) => Promise<boolean>} [opsi.hostPublikPresentasi]  pemeriksa DNS publik untuk presentasi URL (diganti saat uji)
 * @param {number} [opsi.batasLangkah]         putaran alat maksimal per tugas
 * @param {number} [opsi.masaIzinMs]           berapa lama permintaan izin menunggu jawaban
 * @param {import('./dorong.js').PengirimPush} [opsi.kirimPush]  pengirim Web Push (diganti saat uji)
 * @param {string} [opsi.kontakPush]           subjek VAPID (mailto: atau https:)
 * @param {string} [opsi.direktoriApp]        folder hasil build PWA (app/dist) yang disajikan di `/`
 */
export async function buatAplikasi(opsi = {}) {
  const { berkasDb = ':memory:', batasReplay = 500, detakMs = 15000, statusMs = 2000, bacaStatus = bacaStatusLaptop, jam = () => new Date(), asalDiizinkan = [], llm = null, ambilPersona = () => PERSONA_CADANGAN, batasRiwayat, direktoriApp, alat = null, catatanAlat, batasLangkah, masaIzinMs, kirimPush, kontakPush, beriah = null, yetzirah = null, assiah = null, folderTangkapan = null, folderPresentasi = null, folderKotak = null, hostPublikPresentasi = hostPublikDns, waktuLayarMs = 10_000, asalInternalPresentasi = [], alatPresentasiAtz = null, batasLangkahAtz } = opsi;
  const penyimpanan = new Penyimpanan(berkasDb);
  const autentikasi = new Autentikasi(penyimpanan.db, jam);
  const app = Fastify({ logger: false });
  await app.register(websocket);
  // PWA hasil build disajikan dari asal yang sama dengan API, jadi tidak perlu CORS.
  // Rute API yang spesifik selalu didahulukan di atas rute berkas statis.
  if (direktoriApp) {
    await app.register(fastifyStatic, {
      root: direktoriApp,
      index: 'index.html',
      setHeaders(/** @type {any} */ reply, /** @type {string} */ jalur) {
        // Service worker dan halaman harus selalu diperiksa ulang; aset berhash boleh disimpan lama.
        reply.header('cache-control', /[\\/]assets[\\/]/.test(jalur) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }

  const dorong = buatDorong({ db: penyimpanan.db, kirim: kirimPush, kontak: kontakPush });

  let keadaan = keadaanAwal();
  for (const p of penyimpanan.dariTugasTerakhir()) keadaan = terapkan(keadaan, p);
  let privat = autentikasi.ambilPrivat();

  /** @typedef {import('./autentikasi.js').Perangkat} Perangkat */
  /** @type {Map<any, { terlewat: number, perangkat: Perangkat }>} */
  const klien = new Map();
  /** @type {Map<string, { perangkatId: string, sampai: number }>} */
  const tiket = new Map();
  /** @type {number[]} */
  let gagalPairing = [];

  const kirim = (/** @type {any} */ s, /** @type {object | null} */ obj) => { if (obj && s.readyState === 1) s.send(JSON.stringify(obj)); };
  const siarkan = (/** @type {any} */ p) => { for (const [s, k] of klien) kirim(s, saring(p, k.perangkat.lingkup, privat)); };
  const snapshotUntuk = (/** @type {Perangkat} */ pr, /** @type {boolean} */ terpotong) => ({
    v: 1, jenis: 'keadaan.snapshot',
    data: { keadaan: saringKeadaan(keadaan, pr.lingkup, privat), seq: penyimpanan.seqTerakhir(), terpotong },
  });

  /** Menyimpan, memperbarui keadaan, dan menyiarkan satu peristiwa. */
  function catat(/** @type {Parameters<Penyimpanan['tambah']>[0]} */ masukan) {
    const p = penyimpanan.tambah(masukan);
    keadaan = terapkan(keadaan, p);
    siarkan(p);
    // Isi notifikasi generik: layar kunci HP bisa dilihat orang lain.
    if (p.jenis === 'izin.minta') void dorong.kabari({ judul: 'Atziluth menunggu persetujuanmu', isi: 'Ketuk untuk meninjau permintaan.', tag: 'izin' }).catch(() => {});
    return p;
  }

  /** Menyiarkan status laptop. Tidak disimpan dan tidak punya seq. */
  function siarkanStatus() {
    const data = DATA_STATUS.parse(bacaStatus());
    const p = { v: 1, t: jam().toISOString(), asisten: 'atz', jenis: 'sistem.status', data };
    keadaan = terapkan(keadaan, p);
    siarkan(p);
  }

  /** Berkas PDF yang sedang dibuka (disimpan di server, bukan dari permintaan klien). */
  /** @type {string | null} */
  let jalurPresentasi = null;
  const SkemaTombolPres = z.enum(/** @type {[string, ...string[]]} */ (TOMBOL_PRESENTASI));

  // Kendali presentasi dipakai bersama oleh rute REST (HP) dan alat Assiah, supaya validasi dan peristiwanya satu jalur.
  /** @type {Map<string, (h: { ok: true, data: unknown } | { ok: false, galat: string }) => void>} */
  const layarMenunggu = new Map();
  const kendaliPresentasi = {
    daftar: () => (folderPresentasi ? daftarPdf(folderPresentasi).map((b) => b.nama) : []),
    async bukaPdf(/** @type {string} */ nama) {
      if (!folderPresentasi) return { ok: /** @type {const} */ (false), galat: 'Folder presentasi belum diatur.' };
      const h = await periksaPdf(folderPresentasi, nama);
      if (!h.ok) return { ok: /** @type {const} */ (false), galat: h.galat };
      jalurPresentasi = h.jalur;
      catat({ asisten: 'atz', jenis: 'presentasi.buka', data: { berkas: nama, halaman: 1, total: h.total, jenis: 'pdf' } });
      return { ok: /** @type {const} */ (true), total: h.total };
    },
    async bukaUrl(/** @type {string} */ url) {
      const h = await periksaUrl(url, hostPublikPresentasi, asalInternalPresentasi);
      if (!h.ok) return { ok: /** @type {const} */ (false), galat: h.galat };
      jalurPresentasi = null;
      catat({ asisten: 'atz', jenis: 'presentasi.buka', data: { berkas: h.host, halaman: 1, total: 1, jenis: 'url', url: h.url } });
      return { ok: /** @type {const} */ (true), host: h.host };
    },
    tombol(/** @type {string} */ t) {
      if (keadaan.presentasi?.jenis !== 'url' || !SkemaTombolPres.safeParse(t).success) return false;
      catat({ asisten: 'atz', jenis: 'presentasi.tombol', data: { tombol: t } });
      return true;
    },
    halaman(/** @type {number} */ n) {
      const p = keadaan.presentasi;
      if (!p || p.jenis === 'url') return null;
      const h = Math.min(Math.max(1, n), p.total);
      if (h !== p.halaman) catat({ asisten: 'atz', jenis: 'presentasi.halaman', data: { halaman: h } });
      return h;
    },
    tutup() {
      if (keadaan.presentasi) catat({ asisten: 'atz', jenis: 'presentasi.tutup', data: {} });
      jalurPresentasi = null;
    },
    /** Meminta klien desktop (layar lihat) melaksanakan satu langkah pada halaman presentasi dan menunggu hasilnya lewat POST /presentasi/hasil. */
    perintahLayar(/** @type {Record<string, unknown>} */ perintah) {
      if (keadaan.presentasi?.jenis !== 'url') return Promise.resolve({ ok: /** @type {const} */ (false), galat: 'Tidak ada presentasi alamat web yang tampil.' });
      if (!kendaliPresentasi.layarTerhubung()) return Promise.resolve({ ok: /** @type {const} */ (false), galat: 'Aplikasi layar laptop tidak tersambung.' });
      return kendaliPresentasi.perintahLaptop(perintah);
    },
    /** Meminta klien desktop melaksanakan satu perintah (tanpa syarat presentasi), mis. clipboard, dan menunggu hasilnya. */
    perintahLaptop(/** @type {Record<string, unknown>} */ perintah) {
      if (!kendaliPresentasi.layarTerhubung()) return Promise.resolve({ ok: /** @type {const} */ (false), galat: 'Aplikasi layar laptop tidak tersambung.' });
      const id = 'ly_' + randomBytes(6).toString('hex');
      return new Promise((selesai) => {
        const waktu = setTimeout(() => { layarMenunggu.delete(id); selesai({ ok: false, galat: 'Layar laptop tidak menjawab tepat waktu.' }); }, waktuLayarMs);
        layarMenunggu.set(id, (h) => { clearTimeout(waktu); selesai(h); });
        const p = { v: 1, t: jam().toISOString(), asisten: 'atz', jenis: 'presentasi.alat', data: { id, ...perintah } };
        for (const [sk, k] of klien) if (k.perangkat.lingkup === 'lihat') kirim(sk, p);
      });
    },
    aktifUrl: () => (keadaan.presentasi?.jenis === 'url' ? { host: keadaan.presentasi.berkas, kunci: String(keadaan.presentasi.url) } : null),
    aktif: () => (keadaan.presentasi ? { jenis: keadaan.presentasi.jenis, berkas: keadaan.presentasi.berkas } : null),
    layarTerhubung: () => { for (const k of klien.values()) if (k.perangkat.lingkup === 'lihat') return true; return false; },
  };

  /** Satu agen per asisten. Hanya SATU tugas yang boleh berjalan di seluruh sistem (keadaan bersama hanya punya satu tugas aktif). */
  const baseAgen = { catat, penyimpanan, llm, batasLangkah, batasRiwayat, masaIzinMs };
  const tambahanAtz = alatPresentasiAtz ? alatPresentasiAtz({ bukaUrl: (u) => kendaliPresentasi.bukaUrl(u), layarTerhubung: () => kendaliPresentasi.layarTerhubung() }) : null;
  const alatAtz = alat && tambahanAtz ? gabungAlat(alat, tambahanAtz) : (alat ?? tambahanAtz);
  /** @type {Record<string, ReturnType<typeof buatAgen>>} */
  const agenPer = { atz: buatAgen({ ...baseAgen, ...(batasLangkahAtz ? { batasLangkah: batasLangkahAtz } : {}), ambilPersona, alat: alatAtz, catatanAlat, asisten: 'atz' }) };
  if (beriah) agenPer.ber = buatAgen({ ...baseAgen, ambilPersona: beriah.ambilPersona, alat: beriah.alat, catatanAlat: beriah.catatanAlat, asisten: 'ber' });
  if (yetzirah) {
    const layar = alatPresentasiAtz ? alatPresentasiAtz({ bukaUrl: (u) => kendaliPresentasi.bukaUrl(u), layarTerhubung: () => kendaliPresentasi.layarTerhubung() }) : null;
    agenPer.yet = buatAgen({ ...baseAgen, batasLangkah: Math.max(batasLangkah ?? 6, 8), ambilPersona: yetzirah.ambilPersona, alat: layar ? gabungAlat(yetzirah.alat, layar) : yetzirah.alat, catatanAlat: yetzirah.catatanAlat, asisten: 'yet' });
  }
  if (assiah) agenPer.ass = buatAgen({ ...baseAgen, ambilPersona: assiah.ambilPersona, alat: assiah.alat ? gabungAlat(gabungAlat(assiah.alat, buatAlatPresentasi(kendaliPresentasi)), buatAlatLayar({ kendali: { aktifUrl: () => kendaliPresentasi.aktifUrl(), jalankan: (p) => kendaliPresentasi.perintahLayar(p) }, jam: () => jam().getTime() })) : null, catatanAlat: assiah.catatanAlat, lihatGambar: assiah.lihatGambar, asisten: 'ass' });
  const semuaAgen = () => Object.values(agenPer);
  const agen = {
    /** @param {string} teks @param {string} [asisten] */
    mulai(teks, asisten = 'atz') {
      const a = agenPer[asisten];
      if (!a) throw new GalatAgen('belum_dikonfigurasi', 'Asisten itu belum tersedia.');
      if (semuaAgen().some((x) => x.sedangBerjalan())) throw new GalatAgen('sibuk', 'Masih ada tugas yang berjalan.');
      return a.mulai(teks);
    },
    /** @param {string} oleh @param {string} [id] */
    hentikan: (oleh, id) => semuaAgen().some((a) => a.hentikan(oleh, id)),
    /** @param {string} izinId @param {'ya' | 'tidak'} keputusan @param {'hp' | 'desktop'} dari */
    putuskanIzin: (izinId, keputusan, dari) => semuaAgen().some((a) => a.putuskanIzin(izinId, keputusan, dari)),
    /** @param {string} izinId */
    adalahTanya: (izinId) => semuaAgen().some((a) => a.adalahTanya(izinId)),
    /** @param {string} izinId @param {import('./agen.js').JawabanTanya | null} jawaban @param {'hp' | 'desktop'} dari */
    jawabTanya: async (izinId, jawaban, dari) => {
      const a = semuaAgen().find((x) => x.adalahTanya(izinId));
      return a ? a.jawabTanya(izinId, jawaban, dari) : { ok: /** @type {const} */ (false), kode: /** @type {const} */ ('tidak_ada'), galat: 'pertanyaan tidak ditemukan atau sudah ditutup' };
    },
    tutup: () => { for (const a of semuaAgen()) a.tutup(); },
    sedangBerjalan: () => semuaAgen().map((a) => a.sedangBerjalan()).find(Boolean) ?? null,
    asisten: () => Object.keys(agenPer),
  };

  // Server mati saat tugas berjalan: tidak ada agen yang melanjutkannya, jadi tutup dengan galat
  // supaya semua klien tidak melihat "bekerja" selamanya.
  if (keadaan.tugas && (keadaan.mode === 'jalan' || keadaan.mode === 'izin')) {
    catat({ asisten: keadaan.tugas.asisten ?? 'atz', tugas: keadaan.tugas.id, jenis: 'tugas.gagal', data: { kode: 'tak_terduga', pesan: 'Server dimulai ulang saat tugas berjalan.' } });
  }

  // Presentasi tidak dilanjutkan setelah server dimulai ulang; klien desktop menutup jendelanya.
  if (keadaan.presentasi) catat({ asisten: 'atz', jenis: 'presentasi.tutup', data: {} });

  function putusPerangkat(/** @type {string} */ id) {
    for (const [s, k] of klien) if (k.perangkat.id === id) { s.terminate(); klien.delete(s); }
  }

  // ---- Penjagaan umum ----

  // Origin asing ditolak (mencegah halaman web lain menyambung ke server lokal dari peramban).
  // Permintaan tanpa Origin (klien non-peramban) dibiarkan; token tetap wajib.
  const asalSah = (/** @type {string} */ asal) => {
    if (asalDiizinkan.includes(asal)) return true;
    try { return HOST_LOKAL.has(new URL(asal).hostname); } catch { return false; }
  };
  app.addHook('onRequest', async (req, reply) => {
    const asal = req.headers.origin;
    if (asal && !asalSah(asal)) return reply.code(403).send({ galat: 'asal tidak diizinkan' });
  });

  const ambilToken = (/** @type {any} */ req) => {
    const h = req.headers.authorization;
    return typeof h === 'string' && h.startsWith('Bearer ') ? h.slice(7).trim() : undefined;
  };

  /** @param {'kendali' | 'lihat'} [lingkupMin] */
  const wajib = (lingkupMin = 'lihat') => async (/** @type {any} */ req, /** @type {any} */ reply) => {
    const pr = autentikasi.cariToken(ambilToken(req));
    if (!pr) return reply.code(401).send({ galat: 'tidak terautentikasi' });
    if (lingkupMin === 'kendali' && pr.lingkup !== 'kendali') return reply.code(403).send({ galat: 'butuh lingkup kendali' });
    req.perangkat = pr;
  };

  // ---- Rute publik ----

  app.get('/kesehatan', async () => ({ ok: true }));

  const SkemaPairing = z.object({ kode: z.string().max(32), nama: z.string().trim().min(1).max(40) });
  app.post('/pairing', async (req, reply) => {
    const sekarang = jam().getTime();
    gagalPairing = gagalPairing.filter((t) => sekarang - t < JENDELA_PAIRING_MS);
    if (gagalPairing.length >= BATAS_GAGAL_PAIRING) return reply.code(429).send({ galat: 'terlalu banyak percobaan, coba lagi sebentar' });
    const b = SkemaPairing.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'kode dan nama wajib diisi' });
    const hasil = autentikasi.tukarKode(b.data.kode, b.data.nama);
    if (!hasil) { gagalPairing.push(sekarang); return reply.code(401).send({ galat: 'kode tidak sah atau kedaluwarsa' }); }
    return hasil;
  });

  // ---- Rute berautentikasi ----

  app.get('/saya', { preHandler: wajib() }, async (req) => ({ perangkat: /** @type {any} */ (req).perangkat, privat }));

  app.get('/peristiwa', { preHandler: wajib() }, async (req) => {
    const pr = /** @type {Perangkat} */ (/** @type {any} */ (req).perangkat);
    const q = /** @type {Record<string, string>} */ (req.query);
    const sejak = Math.max(0, Number.parseInt(q.sejak ?? '0', 10) || 0);
    const batas = Math.min(batasReplay, Math.max(1, Number.parseInt(q.batas ?? String(batasReplay), 10) || batasReplay));
    return { peristiwa: penyimpanan.sejak(sejak, batas).map((p) => saring(p, pr.lingkup, privat)).filter(Boolean) };
  });

  // Peramban tidak bisa memasang header di WebSocket, jadi token ditukar dulu dengan tiket
  // sekali pakai berumur 30 detik. Token itu sendiri tidak pernah masuk URL.
  app.post('/tiket', { preHandler: wajib() }, async (req) => {
    const pr = /** @type {Perangkat} */ (/** @type {any} */ (req).perangkat);
    const sekarang = jam().getTime();
    for (const [t, v] of tiket) if (v.sampai < sekarang) tiket.delete(t);
    const t = randomBytes(18).toString('base64url');
    tiket.set(t, { perangkatId: pr.id, sampai: sekarang + MASA_TIKET_MS });
    return { tiket: t, berlaku: MASA_TIKET_MS / 1000 };
  });

  // ---- Perintah ke agen (butuh lingkup kendali) ----

  app.post('/perintah', { preHandler: wajib('kendali') }, async (req, reply) => {
    const b = z.object({ teks: z.string().trim().min(1).max(4000), asisten: z.enum(['atz', 'ber', 'yet', 'ass']).optional() }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'teks wajib diisi (maksimal 4000 karakter)' });
    try {
      const { tugas } = agen.mulai(b.data.teks, b.data.asisten);
      return reply.code(202).send({ tugas });
    } catch (e) {
      if (e instanceof GalatAgen) return reply.code(e.kode === 'sibuk' ? 409 : 503).send({ galat: e.message });
      throw e;
    }
  });

  app.post('/tugas/:id/hentikan', { preHandler: wajib('kendali') }, async (req, reply) => {
    const { id } = /** @type {{ id: string }} */ (req.params);
    if (!agen.hentikan('pengguna', id)) return reply.code(404).send({ galat: 'tugas tidak ditemukan atau sudah selesai' });
    return { ok: true };
  });

  app.post('/izin/:id', { preHandler: wajib('kendali') }, async (req, reply) => {
    const { id } = /** @type {{ id: string }} */ (req.params);
    // Pertanyaan (izin dengan `pertanyaan`): 'ya' membawa jawaban { kode: nilai | nilai[] }, 'tidak' = lewati.
    const nilai = z.union([z.string().max(2000), z.array(z.string().max(200)).max(6)]);
    const b = z.object({ keputusan: z.enum(['ya', 'tidak']), jawaban: z.record(z.string().max(40), nilai).optional() }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: "keputusan harus 'ya' atau 'tidak'" });
    if (agen.adalahTanya(id)) {
      const r = await agen.jawabTanya(id, b.data.keputusan === 'ya' ? (b.data.jawaban ?? {}) : null, 'hp');
      if (!r.ok) return reply.code(r.kode === 'tidak_ada' ? 404 : 400).send({ galat: r.galat });
      return { ok: true };
    }
    if (!agen.putuskanIzin(id, b.data.keputusan, 'hp')) return reply.code(404).send({ galat: 'izin tidak ditemukan atau sudah diputuskan' });
    return { ok: true };
  });

  // ---- Notifikasi push (lingkup kendali) ----

  app.get('/push/kunci', { preHandler: wajib('kendali') }, async () => ({ kunci: dorong.kunciPublik() }));

  app.post('/push/langganan', { preHandler: wajib('kendali') }, async (req, reply) => {
    if (!dorong.daftarkan(/** @type {any} */ (req).perangkat.id, req.body)) return reply.code(400).send({ galat: 'langganan push tidak sah' });
    return { ok: true };
  });

  app.post('/push/batal', { preHandler: wajib('kendali') }, async (req, reply) => {
    const b = z.object({ endpoint: z.string().max(2048) }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'endpoint wajib diisi' });
    return { ok: dorong.batalkan(/** @type {any} */ (req).perangkat.id, b.data.endpoint) };
  });

  // Screenshot hanya untuk perangkat kendali; layar eksternal (lihat) tidak pernah menerimanya.
  app.get('/tangkapan/:berkas', { preHandler: wajib('kendali') }, async (req, reply) => {
    const { berkas } = /** @type {{ berkas: string }} */ (req.params);
    const jalur = folderTangkapan && /^tk_[0-9a-f]{10}\.png$/.test(berkas) ? join(folderTangkapan, berkas) : null;
    if (!jalur || !existsSync(jalur)) return reply.code(404).send({ galat: 'tangkapan tidak ditemukan' });
    return reply.header('content-type', 'image/png').header('cache-control', 'private, no-store').send(readFileSync(jalur));
  });

  // ---- Presentasi PDF: HP mengendalikan, layar laptop menampilkan ----
  const SkemaBukaPresentasi = z.object({ berkas: z.string().max(200) });
  const SkemaHalaman = z.union([z.object({ halaman: z.number().int().min(1).max(100000) }), z.object({ arah: z.enum(['maju', 'mundur']) })]);

  app.get('/presentasi', { preHandler: wajib('kendali') }, async (_req, reply) => {
    if (!folderPresentasi) return reply.code(503).send({ galat: 'Folder presentasi belum diatur.' });
    return { berkas: daftarPdf(folderPresentasi), aktif: keadaan.presentasi };
  });

  app.post('/presentasi/buka', { preHandler: wajib('kendali') }, async (req, reply) => {
    if (!folderPresentasi) return reply.code(503).send({ galat: 'Folder presentasi belum diatur.' });
    const b = SkemaBukaPresentasi.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'berkas wajib diisi' });
    const h = await kendaliPresentasi.bukaPdf(b.data.berkas);
    if (!h.ok) return reply.code(404).send({ galat: h.galat });
    return { ok: true, total: h.total };
  });

  // Presentasi dari alamat web: klien desktop membukanya di jendela terkunci layar penuh. Server hanya mencatat alamat yang sudah divalidasi.
  const SkemaUrlPresentasi = z.object({ url: z.string().max(2000) });
  app.post('/presentasi/url', { preHandler: wajib('kendali') }, async (req, reply) => {
    const b = SkemaUrlPresentasi.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'url wajib diisi' });
    const h = await kendaliPresentasi.bukaUrl(b.data.url);
    if (!h.ok) return reply.code(400).send({ galat: h.galat });
    return { ok: true, host: h.host };
  });

  const SkemaTombol = z.object({ tombol: z.enum(/** @type {[string, ...string[]]} */ (TOMBOL_PRESENTASI)) });
  app.post('/presentasi/tombol', { preHandler: wajib('kendali') }, async (req, reply) => {
    if (keadaan.presentasi?.jenis !== 'url') return reply.code(409).send({ galat: 'Tidak ada presentasi alamat web yang terbuka.' });
    const b = SkemaTombol.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'tombol tidak diizinkan' });
    kendaliPresentasi.tombol(b.data.tombol);
    return { ok: true };
  });

  // Penunjuk (trackpad dari HP) untuk presentasi alamat web. Sengaja TIDAK disimpan dan tidak punya seq: hanya diteruskan ke
  // layar laptop (lihat) yang sedang tersambung, jadi tidak ada replay yang bisa mengulang klik lama setelah sambung ulang.
  const pecahan = z.number().min(-1).max(1);
  const SkemaPenunjuk = z.discriminatedUnion('aksi', [
    z.object({ aksi: z.literal('gerak'), dx: pecahan, dy: pecahan }),
    z.object({ aksi: z.literal('klik'), ganda: z.boolean().optional() }),
    z.object({ aksi: z.literal('gulir'), dy: z.number().min(-1000).max(1000) }),
  ]);
  app.post('/presentasi/penunjuk', { preHandler: wajib('kendali') }, async (req, reply) => {
    if (keadaan.presentasi?.jenis !== 'url') return reply.code(409).send({ galat: 'Tidak ada presentasi alamat web yang terbuka.' });
    const b = SkemaPenunjuk.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'penunjuk tidak sah' });
    const p = { v: 1, t: jam().toISOString(), asisten: 'atz', jenis: 'presentasi.penunjuk', data: b.data };
    let terkirim = 0;
    for (const [sk, k] of klien) if (k.perangkat.lingkup === 'lihat') { kirim(sk, p); terkirim++; }
    return { ok: true, terkirim };
  });

  // Hasil satu langkah dari klien desktop (layar lihat atau kendali). Hanya id yang sedang ditunggu yang diterima; sisanya 404.
  const SkemaHasilLayar = z.object({ id: z.string().regex(/^ly_[0-9a-f]{12}$/), ok: z.boolean(), galat: z.string().max(300).optional(), data: z.unknown().optional() });
  app.post('/presentasi/hasil', { preHandler: wajib(), bodyLimit: 4 * 1024 * 1024 }, async (req, reply) => {
    const b = SkemaHasilLayar.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'hasil tidak sah' });
    const tunggu = layarMenunggu.get(b.data.id);
    if (!tunggu) return reply.code(404).send({ galat: 'tidak ada yang menunggu hasil itu' });
    layarMenunggu.delete(b.data.id);
    tunggu(b.data.ok ? { ok: true, data: b.data.data } : { ok: false, galat: String(b.data.galat ?? 'Gagal di layar laptop.').replace(/\p{Cc}/gu, ' ').slice(0, 300) });
    return { ok: true };
  });

  app.post('/presentasi/halaman', { preHandler: wajib('kendali') }, async (req, reply) => {
    const p = keadaan.presentasi;
    if (!p) return reply.code(409).send({ galat: 'Tidak ada presentasi yang terbuka.' });
    if (p.jenis === 'url') return reply.code(409).send({ galat: 'Presentasi alamat web tidak punya halaman; pakai tombol.' });
    const b = SkemaHalaman.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'halaman atau arah wajib diisi' });
    const tujuan = 'halaman' in b.data ? b.data.halaman : p.halaman + (b.data.arah === 'maju' ? 1 : -1);
    const halaman = Math.min(Math.max(1, tujuan), p.total);
    if (halaman !== p.halaman) catat({ asisten: 'atz', jenis: 'presentasi.halaman', data: { halaman } });
    return { ok: true, halaman };
  });

  app.post('/presentasi/tutup', { preHandler: wajib('kendali') }, async () => {
    kendaliPresentasi.tutup();
    return { ok: true };
  });

  // Isi PDF yang sedang dibuka, untuk klien desktop (lihat) dan HP (kendali). Tidak ada jalur dari klien.
  app.get('/presentasi/berkas', { preHandler: wajib() }, async (_req, reply) => {
    if (!keadaan.presentasi || !jalurPresentasi || !existsSync(jalurPresentasi)) return reply.code(404).send({ galat: 'tidak ada presentasi yang terbuka' });
    return reply.header('content-type', 'application/pdf').header('cache-control', 'private, no-store').send(readFileSync(jalurPresentasi));
  });

  // ---- Kotak: tukar berkas dan clipboard antara HP dan laptop (hanya perangkat kendali) ----
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: MAKS_UKURAN_KOTAK }, (_req, body, selesai) => selesai(null, body));
  const tanpaKotak = (/** @type {any} */ reply) => reply.code(503).send({ galat: 'Folder kotak belum diatur.' });
  app.get('/kotak', { preHandler: wajib('kendali') }, async (_req, reply) => (folderKotak ? { berkas: daftarKotak(folderKotak), maks: MAKS_UKURAN_KOTAK } : tanpaKotak(reply)));
  app.post('/kotak', { preHandler: wajib('kendali'), bodyLimit: MAKS_UKURAN_KOTAK }, async (req, reply) => {
    if (!folderKotak) return tanpaKotak(reply);
    if (!Buffer.isBuffer(req.body)) return reply.code(415).send({ galat: 'Kirim isi berkas sebagai application/octet-stream.' });
    let nama = '';
    try { nama = decodeURIComponent(String(req.headers['x-nama-berkas'] ?? '')); } catch { return reply.code(400).send({ galat: 'Nama berkas tidak sah.' }); }
    const h = simpanKotak(folderKotak, nama, req.body);
    if (!h.ok) return reply.code(400).send({ galat: h.galat });
    return { ok: true, nama: h.nama };
  });
  app.get('/kotak/:nama', { preHandler: wajib('kendali') }, async (req, reply) => {
    if (!folderKotak) return tanpaKotak(reply);
    const j = jalurKotak(folderKotak, decodeURIComponent(/** @type {{ nama: string }} */ (req.params).nama));
    if (!j) return reply.code(404).send({ galat: 'berkas tidak ditemukan' });
    return reply.header('content-type', 'application/octet-stream').header('x-content-type-options', 'nosniff').header('cache-control', 'private, no-store').send(readFileSync(j));
  });
  app.delete('/kotak/:nama', { preHandler: wajib('kendali') }, async (req, reply) => {
    if (!folderKotak) return tanpaKotak(reply);
    return buangKotak(folderKotak, decodeURIComponent(/** @type {{ nama: string }} */ (req.params).nama)) ? { ok: true } : reply.code(404).send({ galat: 'berkas tidak ditemukan' });
  });
  const MAKS_KLIP = 20_000;
  app.post('/klip/laptop', { preHandler: wajib('kendali') }, async (req, reply) => {
    const b = z.object({ teks: z.string().min(1).max(MAKS_KLIP) }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: `teks wajib diisi (maksimal ${MAKS_KLIP} karakter)` });
    const h = await kendaliPresentasi.perintahLaptop({ aksi: 'klip_tulis', teks: b.data.teks });
    return h.ok ? { ok: true } : reply.code(502).send({ galat: h.galat });
  });
  app.get('/klip/laptop', { preHandler: wajib('kendali') }, async (_req, reply) => {
    const h = await kendaliPresentasi.perintahLaptop({ aksi: 'klip_baca' });
    if (!h.ok) return reply.code(502).send({ galat: h.galat });
    const teks = typeof (/** @type {any} */ (h.data))?.teks === 'string' ? /** @type {any} */ (h.data).teks.slice(0, MAKS_KLIP) : '';
    return { ok: true, teks };
  });

  // ---- Layar laptop dari HP (hanya perangkat kendali): atur tampilan, lihat keadaan, screenshot sekali ambil ----
  // Isi layar tidak pernah masuk log peristiwa atau database: gambar hanya lewat jawaban satu permintaan ini, dan izinnya ada di laptop.
  const lewatLaptop = async (/** @type {any} */ reply, /** @type {Record<string, unknown>} */ perintah) => {
    const h = await kendaliPresentasi.perintahLaptop(perintah);
    return h.ok ? h : reply.code(502).send({ galat: h.galat });
  };
  app.get('/layar/status', { preHandler: wajib('kendali') }, async (_req, reply) => {
    const p = keadaan.presentasi;
    const umum = { privat, presentasi: p ? { jenis: p.jenis } : null };
    if (!kendaliPresentasi.layarTerhubung()) return { terhubung: false, ...umum, laptop: null };
    const h = await lewatLaptop(reply, { aksi: 'layar_status' });
    if (reply.sent) return;
    return { terhubung: true, ...umum, laptop: bersihkanStatusLayar(/** @type {any} */ (h).data) };
  });
  app.post('/layar/atur', { preHandler: wajib('kendali') }, async (req, reply) => {
    const b = SkemaAturLayar.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'pilihan tampilan tidak sah' });
    const h = await lewatLaptop(reply, { aksi: 'layar_atur', ...b.data });
    if (reply.sent) return;
    return { ok: true, laptop: bersihkanStatusLayar(/** @type {any} */ (h).data) };
  });
  app.get('/layar/tangkap', { preHandler: wajib('kendali') }, async (_req, reply) => {
    const h = await lewatLaptop(reply, { aksi: 'layar_tangkap' });
    if (reply.sent) return;
    const gambar = periksaGambarLayar(/** @type {any} */ (h).data);
    if (!gambar) return reply.code(502).send({ galat: 'Layar laptop mengirim gambar yang tidak sah.' });
    return reply.header('content-type', 'image/jpeg').header('cache-control', 'private, no-store').header('x-content-type-options', 'nosniff').send(gambar);
  });

  app.post('/berhenti-darurat', { preHandler: wajib('kendali') }, async () => ({ dihentikan: agen.hentikan('berhenti darurat') }));

  app.get('/perangkat', { preHandler: wajib('kendali') }, async () => ({ perangkat: autentikasi.daftar() }));

  app.delete('/perangkat/:id', { preHandler: wajib('kendali') }, async (req, reply) => {
    const { id } = /** @type {{ id: string }} */ (req.params);
    if (!autentikasi.cabut(id)) return reply.code(404).send({ galat: 'perangkat tidak ditemukan atau sudah dicabut' });
    putusPerangkat(id);
    return { ok: true };
  });

  app.post('/privat', { preHandler: wajib('kendali') }, async (req, reply) => {
    const b = z.object({ nyala: z.boolean() }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ galat: 'nyala harus berupa true atau false' });
    privat = b.data.nyala;
    autentikasi.setPrivat(privat);
    // Klien hanya-lihat langsung mendapat keadaan baru yang sudah disaring.
    for (const [s, k] of klien) if (k.perangkat.lingkup === 'lihat') kirim(s, snapshotUntuk(k.perangkat, false));
    return { privat };
  });

  // ---- WebSocket ----

  const autentikasiWs = async (/** @type {any} */ req, /** @type {any} */ reply) => {
    const q = /** @type {Record<string, string>} */ (req.query);
    let pr = null;
    if (q.tiket) {
      const t = tiket.get(q.tiket);
      tiket.delete(q.tiket); // sekali pakai, berhasil atau tidak
      if (t && t.sampai >= jam().getTime()) pr = autentikasi.cariId(t.perangkatId);
    } else {
      pr = autentikasi.cariToken(ambilToken(req));
    }
    if (!pr) return reply.code(401).send({ galat: 'tidak terautentikasi' });
    req.perangkat = pr;
  };

  app.get('/ws', { websocket: true, preValidation: autentikasiWs }, (socket, req) => {
    const pr = /** @type {Perangkat} */ (/** @type {any} */ (req).perangkat);
    const q = /** @type {Record<string, string>} */ (req.query);
    const seqKini = penyimpanan.seqTerakhir();
    // Tanpa `sejak`, klien baru hanya menerima snapshot (riwayat diambil lewat REST bila perlu).
    const sejak = q.sejak === undefined ? seqKini : Number.parseInt(q.sejak, 10);
    const sah = Number.isInteger(sejak) && sejak >= 0 && sejak <= seqKini;
    const tertinggal = sah ? penyimpanan.sejak(sejak, batasReplay + 1) : [];
    const terpotong = !sah || tertinggal.length > batasReplay;

    // Semua dikirim dalam satu putaran sinkron, jadi tidak ada peristiwa baru yang menyela.
    kirim(socket, snapshotUntuk(pr, terpotong));
    if (!terpotong) for (const p of tertinggal) kirim(socket, saring(p, pr.lingkup, privat));
    klien.set(socket, { terlewat: 0, perangkat: pr });

    socket.on('pong', () => { const k = klien.get(socket); if (k) k.terlewat = 0; });
    socket.on('close', () => klien.delete(socket));
    socket.on('error', () => klien.delete(socket));
  });

  // ---- Pewaktu ----

  /** @type {ReturnType<typeof setInterval>[]} */
  const pewaktu = [];
  if (detakMs > 0) pewaktu.push(setInterval(() => {
    for (const [s, k] of klien) {
      // Perangkat yang dicabut dari luar (misalnya lewat CLI) ikut diputus di sini.
      if (k.terlewat >= 2 || !autentikasi.masihAktif(k.perangkat.id)) { s.terminate(); klien.delete(s); continue; }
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
    agen.tutup();
    await assiah?.tutup?.();
    for (const s of klien.keys()) s.terminate();
    await app.close();
    penyimpanan.tutup();
  }

  return { app, penyimpanan, autentikasi, agen, catat, siarkanStatus, tutup, keadaan: () => keadaan, jumlahKlien: () => klien.size };
}
