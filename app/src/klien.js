// Klien PWA tanpa DOM: pairing, tiket WebSocket, sambung ulang, keadaan (lewat reducer bersama),
// riwayat obrolan, dan perintah. Semua ketergantungan peramban (fetch, WebSocket, penyimpanan,
// pewaktu) bisa diganti, sehingga seluruh logika diuji terhadap server asli di Node.
import { keadaanAwal, terapkan } from '@atziluth/bersama/reducer';
import { JENIS_REKAP, susunRekap } from './rekap-logika.js';

/** Jeda sambung ulang (ms): 1, 2, 4, 8, 16, lalu 30 detik. */
export const JEDA_SAMBUNG = [1000, 2000, 4000, 8000, 16000, 30000];
/** Server mengirim sistem.status tiap 2 detik; peramban tidak melihat ping, jadi itu detak jantungnya. */
export const BATAS_SENYAP_MS = 7000;
const RIWAYAT_PERISTIWA = 300;
const BATAS_REKAP = 1500;

/**
 * @typedef {'pairing' | 'menyambung' | 'terhubung' | 'terputus'} Fase
 * @typedef {{ seq: number, a: string, d: 'pengguna' | 'asisten' | 'galat' | 'info' | 'alat' | 'gambar', teks: string, t: string, gambar?: string }} Pesan
 * @typedef {{ fase: Fase, keadaan: import('@atziluth/bersama/reducer').Keadaan, pesan: Pesan[], rekap: import('./rekap-logika.js').Rekap[], perangkat: { id: string, nama: string, lingkup: string } | null, galat: string | null }} StatusKlien
 * @typedef {{ get: (k: string) => string | null, set: (k: string, v: string) => void, remove: (k: string) => void }} Simpanan
 */

/**
 * @param {object} o
 * @param {Simpanan} o.simpan
 * @param {string} [o.basis]                 awalan alamat server; kosong = asal halaman ini
 * @param {typeof fetch} [o.fetchFn]
 * @param {typeof WebSocket} [o.SocketKelas]
 * @param {number[]} [o.jeda]
 * @param {number} [o.batasSenyapMs]
 * @param {() => string} [o.asalHalaman]     dipakai bila basis kosong
 */
export function buatKlien({ simpan, basis = '', fetchFn = globalThis.fetch.bind(globalThis), SocketKelas = globalThis.WebSocket, jeda = JEDA_SAMBUNG, batasSenyapMs = BATAS_SENYAP_MS, asalHalaman = () => globalThis.location.origin }) {
  const KUNCI = 'atz.token';
  /** @type {StatusKlien} */
  let s = { fase: simpan.get(KUNCI) ? 'menyambung' : 'pairing', keadaan: keadaanAwal(), pesan: [], rekap: [], perangkat: null, galat: null };
  /** Peristiwa untuk rekap kerja (per seq, supaya riwayat yang datang belakangan tidak tertimpa peristiwa langsung). @type {Map<number, any>} */
  const peristiwaRekap = new Map();
  /** @type {Set<(s: StatusKlien) => void>} */
  const pendengar = new Set();
  /** Peristiwa sementara (tidak disimpan, tanpa seq) seperti penunjuk; tidak mengubah keadaan. @type {Set<(m: any) => void>} */
  const pendengarSementara = new Set();
  /** @type {WebSocket | null} */
  let ws = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let pewaktuUlang = null;
  /** @type {ReturnType<typeof setInterval> | null} */
  let pewaktuSenyap = null;
  let percobaan = 0;
  let berjalan = false;
  let ditutup = false;
  let terakhirPesan = 0;
  let punyaRiwayat = false;

  /** Layar laptop yang dikendalikan HP ini (id perangkat); kosong = otomatis (satu-satunya layar yang tersambung). */
  const KUNCI_LAYAR = 'atz.layar';
  /** @type {string | null} */
  let layarDipilih = simpan.get(KUNCI_LAYAR) || null;
  /** Menambahkan layar terpilih ke badan permintaan. @param {object} [b] */
  const denganLayar = (b) => (layarDipilih ? { ...(b ?? {}), layar: layarDipilih } : b);
  /** Query layar terpilih untuk permintaan GET. */
  const kueriLayar = () => (layarDipilih ? `?layar=${encodeURIComponent(layarDipilih)}` : '');

  const awal = () => basis || asalHalaman();
  const token = () => simpan.get(KUNCI);
  const auth = () => ({ Authorization: `Bearer ${token()}` });
  /** @param {Partial<StatusKlien>} p */
  function ubah(p) { s = { ...s, ...p }; for (const f of pendengar) f(s); }

  /**
   * Peristiwa yang tampil di obrolan: pesan, jejak alat, kegagalan tugas, dan penghentian (sebagai catatan).
   * @param {any} p
   * @returns {Pesan | null}
   */
  function jadiPesan(p) {
    if (typeof p?.seq !== 'number') return null;
    const t = p.t;
    const a = typeof p.asisten === 'string' ? p.asisten : 'atz';
    switch (p.jenis) {
      case 'pesan.pengguna': return { seq: p.seq, a, d: 'pengguna', teks: String(p.data?.teks ?? ''), t };
      case 'pesan.asisten': return { seq: p.seq, a, d: 'asisten', teks: String(p.data?.teks ?? ''), t };
      case 'tugas.gagal': return { seq: p.seq, a, d: 'galat', teks: String(p.data?.pesan ?? 'Tugas gagal.'), t };
      case 'alat.panggil': return { seq: p.seq, a, d: 'alat', teks: String(p.data?.ringkas ?? ''), t };
      case 'alat.hasil': return { seq: p.seq, a, d: 'alat', teks: '→ ' + String(p.data?.ringkas ?? (p.data?.ok ? 'selesai' : 'gagal')), t };
      case 'screenshot.baru': return typeof p.data?.id === 'string' && /^tk_[0-9a-f]{10}$/.test(p.data.id) ? { seq: p.seq, a, d: 'gambar', teks: String(p.data?.judul ?? 'Screenshot'), t, gambar: p.data.id } : null;
      case 'izin.minta': return { seq: p.seq, a, d: 'info', teks: (p.data?.pertanyaan ? 'Pertanyaan untukmu: ' : 'Menunggu persetujuanmu: ') + String(p.data?.judul ?? 'izin'), t };
      case 'izin.putus': return { seq: p.seq, a, d: 'alat', teks: '→ ' + ({ ya: 'Disetujui', tidak: 'Ditolak', kedaluwarsa: 'Kedaluwarsa' }[/** @type {string} */ (p.data?.keputusan)] ?? 'Diputuskan'), t };
      case 'tugas.dihentikan': return { seq: p.seq, a, d: 'info', teks: 'Tugas dihentikan.', t };
      default: return null;
    }
  }
  /** @param {any[]} baru @returns {import('./rekap-logika.js').Rekap[] | null} rekap baru bila ada yang berubah */
  function gabungRekap(baru) {
    let ubahan = false;
    for (const p of baru) if (typeof p?.seq === 'number' && JENIS_REKAP.has(p.jenis) && !peristiwaRekap.has(p.seq)) { peristiwaRekap.set(p.seq, p); ubahan = true; }
    if (!ubahan) return null;
    if (peristiwaRekap.size > BATAS_REKAP) for (const k of [...peristiwaRekap.keys()].sort((a, b) => a - b).slice(0, peristiwaRekap.size - BATAS_REKAP)) peristiwaRekap.delete(k);
    return susunRekap([...peristiwaRekap.values()].sort((a, b) => a.seq - b.seq));
  }

  /** @param {Pesan[]} baru */
  function gabungPesan(baru) {
    if (!baru.length) return;
    const peta = new Map(s.pesan.map((m) => [m.seq, m]));
    for (const m of baru) peta.set(m.seq, m);
    ubah({ pesan: [...peta.values()].sort((a, b) => a.seq - b.seq) });
  }

  async function muatRiwayat() {
    try {
      const sejak = Math.max(0, s.keadaan.seqTerakhir - RIWAYAT_PERISTIWA);
      const r = await fetchFn(`${awal()}/peristiwa?sejak=${sejak}&batas=${RIWAYAT_PERISTIWA}`, { headers: auth() });
      if (!r.ok) return;
      const { peristiwa } = /** @type {{ peristiwa: any[] }} */ (await r.json());
      gabungPesan(peristiwa.map(jadiPesan).filter((m) => m !== null));
      const rekap = gabungRekap(peristiwa);
      if (rekap) ubah({ rekap });
      punyaRiwayat = true;
    } catch { /* dicoba lagi pada sambungan berikutnya */ }
  }

  /** @param {any} m */
  function terimaPesan(m) {
    terakhirPesan = Date.now();
    if (m?.jenis === 'presentasi.penunjuk' || m?.jenis === 'presentasi.alat') { for (const f of pendengarSementara) f(m); return; }
    if (m?.jenis === 'keadaan.snapshot') {
      const { keadaan, seq, terpotong } = m.data;
      // Riwayat dimuat ulang bila server melewatkan peristiwa (terpotong) atau tampaknya dimulai dari awal
      // (seq server lebih kecil dari pesan yang kita punya, mis. DB diganti).
      const ulang = terpotong || seq < (s.pesan.at(-1)?.seq ?? 0);
      percobaan = 0;
      if (ulang) peristiwaRekap.clear();
      ubah({ keadaan, fase: 'terhubung', galat: null, ...(ulang ? { pesan: [], rekap: [] } : {}) });
      if (ulang || !punyaRiwayat) { punyaRiwayat = false; muatRiwayat(); }
      return;
    }
    const pesan = jadiPesan(m);
    if (pesan) gabungPesan([pesan]);
    const rekap = gabungRekap([m]);
    ubah({ keadaan: terapkan(s.keadaan, m), ...(rekap ? { rekap } : {}) });
  }

  function hentikanPantauan() { if (pewaktuSenyap) { clearInterval(pewaktuSenyap); pewaktuSenyap = null; } }

  function jadwalkanUlang() {
    if (ditutup || !token() || pewaktuUlang) return;
    const tunggu = jeda[Math.min(percobaan, jeda.length - 1)];
    percobaan++;
    pewaktuUlang = setTimeout(() => { pewaktuUlang = null; sambungkan(); }, tunggu);
  }

  function cabutLokal(/** @type {string | null} */ galat = null) {
    simpan.remove(KUNCI);
    try { ws?.close(); } catch { /* sudah tertutup */ }
    ws = null; hentikanPantauan();
    if (pewaktuUlang) { clearTimeout(pewaktuUlang); pewaktuUlang = null; }
    punyaRiwayat = false; percobaan = 0;
    peristiwaRekap.clear();
    ubah({ fase: 'pairing', keadaan: keadaanAwal(), pesan: [], rekap: [], perangkat: null, galat });
  }

  async function sambungkan() {
    if (ditutup || berjalan || !token() || (ws && ws.readyState <= 1)) return;
    berjalan = true;
    try {
      const r = await fetchFn(`${awal()}/tiket`, { method: 'POST', headers: auth() });
      if (r.status === 401) return cabutLokal('Perangkat ini sudah dicabut atau token tidak berlaku. Pasangkan ulang.');
      if (!r.ok) throw new Error('tiket ' + r.status);
      const { tiket } = /** @type {{ tiket: string }} */ (await r.json());
      if (ditutup || !token()) return;
      const u = new URL(awal());
      u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
      u.pathname = '/ws';
      u.search = new URLSearchParams({ tiket, ...(s.keadaan.seqTerakhir > 0 ? { sejak: String(s.keadaan.seqTerakhir) } : {}) }).toString();
      const soket = new SocketKelas(u.toString());
      ws = soket;
      terakhirPesan = Date.now();
      soket.onmessage = (e) => { try { terimaPesan(JSON.parse(String(e.data))); } catch { /* bingkai rusak: abaikan */ } };
      soket.onclose = () => {
        if (ws !== soket) return;
        ws = null; hentikanPantauan();
        if (!ditutup && token()) { ubah({ fase: s.fase === 'pairing' ? 'pairing' : 'terputus' }); jadwalkanUlang(); }
      };
      soket.onerror = () => { /* onclose menyusul */ };
      hentikanPantauan();
      pewaktuSenyap = setInterval(() => { if (Date.now() - terakhirPesan > batasSenyapMs) { try { soket.close(); } catch { /* */ } } }, Math.max(50, Math.floor(batasSenyapMs / 3)));
    } catch {
      if (!ditutup && token()) { ubah({ fase: 'terputus' }); jadwalkanUlang(); }
    } finally { berjalan = false; }
  }

  /** @param {string} jalur @param {object} [badan] */
  async function panggil(jalur, badan) {
    try {
      const r = await fetchFn(`${awal()}${jalur}`, { method: 'POST', headers: { ...auth(), ...(badan ? { 'content-type': 'application/json' } : {}) }, body: badan ? JSON.stringify(badan) : undefined });
      const isi = /** @type {any} */ (await r.json().catch(() => ({})));
      if (r.status === 401) { cabutLokal('Perangkat ini sudah dicabut. Pasangkan ulang.'); return { ok: false, galat: 'Tidak terautentikasi.' }; }
      return r.ok ? { ok: true, galat: null } : { ok: false, galat: String(isi.galat ?? `Gagal (${r.status}).`) };
    } catch { return { ok: false, galat: 'Laptop tidak terjangkau.' }; }
  }

  return {
    ambil: () => s,
    /** @param {(s: StatusKlien) => void} f */
    langganan(f) { pendengar.add(f); return () => pendengar.delete(f); },
    /** @param {(m: any) => void} f */
    sementara(f) { pendengarSementara.add(f); return () => pendengarSementara.delete(f); },

    /** Dipanggil saat aplikasi dibuka: menyambung bila sudah dipasangkan. */
    mulai() { ditutup = false; if (token()) { ubah({ fase: s.fase === 'terhubung' ? 'terhubung' : 'menyambung' }); sambungkan(); } },

    /** Sambung ulang segera (mis. saat jaringan kembali atau aplikasi dibuka lagi). */
    cobaLagi() { if (!token() || (ws && ws.readyState <= 1)) return; if (pewaktuUlang) { clearTimeout(pewaktuUlang); pewaktuUlang = null; } percobaan = 0; sambungkan(); },

    /** @param {string} kode @param {string} nama */
    async pasangkan(kode, nama) {
      try {
        const r = await fetchFn(`${awal()}/pairing`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kode, nama }) });
        const isi = /** @type {any} */ (await r.json().catch(() => ({})));
        if (!r.ok) { const g = String(isi.galat ?? `Gagal (${r.status}).`); ubah({ galat: g }); return { ok: false, galat: g }; }
        simpan.set(KUNCI, isi.token);
        ubah({ fase: 'menyambung', perangkat: isi.perangkat, galat: null });
        sambungkan();
        return { ok: true, galat: null };
      } catch { const g = 'Laptop tidak terjangkau. Pastikan Tailscale aktif di HP dan laptop.'; ubah({ galat: g }); return { ok: false, galat: g }; }
    },

    /** @param {string} teks @param {string} [asisten] */
    kirim: (teks, asisten = 'atz') => panggil('/perintah', { teks, asisten }),
    /** Menghentikan tugas yang sedang berjalan (atau semuanya bila tidak diketahui). */
    hentikan() { const id = s.keadaan.tugas?.id; return panggil(id && (s.keadaan.mode === 'jalan' || s.keadaan.mode === 'izin') ? `/tugas/${id}/hentikan` : '/berhenti-darurat'); },
    berhentiDarurat: () => panggil('/berhenti-darurat'),
    /**
     * Menyetujui atau menolak izin yang menunggu. Untuk pertanyaan: 'ya' membawa jawaban, 'tidak' = lewati.
     * @param {string} izinId @param {'ya' | 'tidak'} keputusan @param {Record<string, string | string[]>} [jawaban]
     */
    putuskanIzin: (izinId, keputusan, jawaban) => panggil(`/izin/${encodeURIComponent(izinId)}`, jawaban ? { keputusan, jawaban } : { keputusan }),

    /** Mengambil screenshot (butuh token, jadi lewat fetch, bukan <img src>). Hasilnya URL objek; panggil URL.revokeObjectURL bila selesai. @param {string} id */
    async ambilTangkapan(id) {
      try {
        const r = await fetchFn(`${awal()}/tangkapan/${encodeURIComponent(id)}.png`, { headers: auth() });
        if (!r.ok) return { ok: false, url: null, galat: r.status === 404 ? 'Screenshot sudah dihapus.' : `Gagal (${r.status}).` };
        return { ok: true, url: URL.createObjectURL(await r.blob()), galat: null };
      } catch { return { ok: false, url: null, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Daftar PDF di folder presentasi dan presentasi yang sedang terbuka (kendali). */
    async daftarPresentasi() {
      try {
        const r = await fetchFn(`${awal()}/presentasi${kueriLayar()}`, { headers: auth() });
        const isi = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, berkas: /** @type {{ nama: string, ukuran: number }[]} */ (Array.isArray(isi.berkas) ? isi.berkas : []), galat: null } : { ok: false, berkas: [], galat: String(isi.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, berkas: [], galat: 'Laptop tidak terjangkau.' }; }
    },
    /** @param {string} berkas */
    bukaPresentasi: (berkas) => panggil('/presentasi/buka', denganLayar({ berkas })),
    /** @param {{ arah: 'maju' | 'mundur' } | { halaman: number }} tujuan */
    pindahHalaman: (tujuan) => panggil('/presentasi/halaman', denganLayar(tujuan)),
    tutupPresentasi: () => panggil('/presentasi/tutup', denganLayar({})),
    /** Menampilkan alamat web (https publik) layar penuh di laptop. @param {string} url */
    bukaUrlPresentasi: (url) => panggil('/presentasi/url', denganLayar({ url })),
    /** Mengirim satu tombol navigasi ke presentasi alamat web. @param {string} tombol */
    tekanTombolPresentasi: (tombol) => panggil('/presentasi/tombol', denganLayar({ tombol })),
    /** Penunjuk: gerak relatif (pecahan lebar dan tinggi layar), klik, dan gulir (piksel). @param {{ aksi: 'gerak', dx: number, dy: number } | { aksi: 'klik', ganda?: boolean } | { aksi: 'gulir', dy: number }} p */
    penunjuk: (p) => panggil('/presentasi/penunjuk', denganLayar(p)),
    /** Melaporkan hasil satu langkah alat layar ke server. @param {{ id: string, ok: boolean, galat?: string, data?: unknown }} h */
    laporAlat: (h) => panggil('/presentasi/hasil', h),
    /** Isi PDF yang sedang terbuka (untuk layar presentasi di laptop). */
    async ambilBerkasPresentasi() {
      try {
        const r = await fetchFn(`${awal()}/presentasi/berkas${kueriLayar()}`, { headers: auth() });
        return r.ok ? { ok: true, data: new Uint8Array(await r.arrayBuffer()) } : { ok: false, data: null };
      } catch { return { ok: false, data: null }; }
    },
    /** Daftar berkas di Kotak (folder tukar HP dan laptop). */
    async kotakDaftar() {
      try {
        const r = await fetchFn(`${awal()}/kotak`, { headers: auth() });
        const isi = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, berkas: /** @type {{ nama: string, ukuran: number, diubah: string }[]} */ (Array.isArray(isi.berkas) ? isi.berkas : []), maks: Number(isi.maks) || 25 * 1024 * 1024, galat: null } : { ok: false, berkas: [], maks: 0, galat: String(isi.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, berkas: [], maks: 0, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Mengunggah satu berkas ke Kotak di laptop. @param {{ name: string, size: number }} berkas @param {Blob} isi */
    async kotakUnggah(berkas, isi) {
      try {
        const r = await fetchFn(`${awal()}/kotak`, { method: 'POST', headers: { ...auth(), 'content-type': 'application/octet-stream', 'x-nama-berkas': encodeURIComponent(berkas.name) }, body: isi });
        const j = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, nama: String(j.nama), galat: null } : { ok: false, nama: '', galat: r.status === 413 ? 'Berkas terlalu besar.' : String(j.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, nama: '', galat: 'Laptop tidak terjangkau atau berkas terlalu besar.' }; }
    },
    /** Mengambil isi satu berkas Kotak (butuh token, jadi lewat fetch). @param {string} nama */
    async kotakAmbil(nama) {
      try {
        const r = await fetchFn(`${awal()}/kotak/${encodeURIComponent(nama)}`, { headers: auth() });
        return r.ok ? { ok: true, blob: await r.blob(), galat: null } : { ok: false, blob: null, galat: r.status === 404 ? 'Berkas sudah tidak ada.' : `Gagal (${r.status}).` };
      } catch { return { ok: false, blob: null, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Memindahkan berkas Kotak ke .sampah di laptop. @param {string} nama */
    async kotakHapus(nama) {
      try {
        const r = await fetchFn(`${awal()}/kotak/${encodeURIComponent(nama)}`, { method: 'DELETE', headers: auth() });
        return r.ok ? { ok: true, galat: null } : { ok: false, galat: r.status === 404 ? 'Berkas sudah tidak ada.' : `Gagal (${r.status}).` };
      } catch { return { ok: false, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Menyalin teks ke clipboard laptop (lewat aplikasi layar laptop). @param {string} teks */
    klipTulis: (teks) => panggil('/klip/laptop', denganLayar({ teks })),
    /** Membaca teks clipboard laptop. */
    async klipBaca() {
      try {
        const r = await fetchFn(`${awal()}/klip/laptop${kueriLayar()}`, { headers: auth() });
        const j = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, teks: String(j.teks ?? ''), galat: null } : { ok: false, teks: '', galat: String(j.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, teks: '', galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Keadaan layar laptop: tersambung atau tidak, pilihan tampilan, dan keadaan kasar (tanpa isi layar). */
    async layarStatus() {
      try {
        const r = await fetchFn(`${awal()}/layar/status${kueriLayar()}`, { headers: auth() });
        const j = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, terhubung: j.terhubung === true, laptop: j.laptop ?? null, presentasi: j.presentasi ?? null, layar: j.layar ?? null, galat: null } : { ok: false, terhubung: false, laptop: null, presentasi: null, galat: String(j.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, terhubung: false, laptop: null, presentasi: null, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Mengubah tampilan di layar laptop: { tampilan, intensitas, suara, jedaOtomatis, sudut } (sebagian saja boleh). @param {Record<string, string | boolean>} p */
    async layarAtur(p) {
      try {
        const r = await fetchFn(`${awal()}/layar/atur`, { method: 'POST', headers: { ...auth(), 'content-type': 'application/json' }, body: JSON.stringify(denganLayar(p)) });
        const j = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, laptop: j.laptop ?? null, galat: null } : { ok: false, laptop: null, galat: String(j.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, laptop: null, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Satu screenshot layar utama laptop (hanya bila diizinkan di laptop). Gambar tidak disimpan di mana pun selain halaman ini. */
    async layarTangkap() {
      try {
        const r = await fetchFn(`${awal()}/layar/tangkap${kueriLayar()}`, { headers: auth() });
        if (r.ok) return { ok: true, blob: await r.blob(), galat: null };
        const j = /** @type {any} */ (await r.json().catch(() => ({})));
        return { ok: false, blob: null, galat: String(j.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, blob: null, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Layar laptop yang dipasangkan: nama, tersambung atau tidak, dan apa yang sedang tampil. */
    async daftarLayar() {
      try {
        const r = await fetchFn(`${awal()}/layar`, { headers: auth() });
        const j = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, layar: /** @type {{ id: string, nama: string, terhubung: boolean, presentasi: { jenis: string, host: string } | null }[]} */ (Array.isArray(j.layar) ? j.layar : []), galat: null } : { ok: false, layar: [], galat: String(j.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, layar: [], galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Layar yang sedang dikendalikan (id) atau null = otomatis. */
    layarTerpilih: () => layarDipilih,
    /** Memilih layar yang dikendalikan; null = otomatis. Tersimpan di HP ini. @param {string | null} id */
    pilihLayar(id) {
      layarDipilih = id || null;
      if (layarDipilih) simpan.set(KUNCI_LAYAR, layarDipilih); else simpan.remove(KUNCI_LAYAR);
      ubah({});
    },
    /** Mengganti nama layar laptop. @param {string} id @param {string} nama */
    async gantiNamaLayar(id, nama) {
      try {
        const r = await fetchFn(`${awal()}/perangkat/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { ...auth(), 'content-type': 'application/json' }, body: JSON.stringify({ nama }) });
        const j = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, nama: String(j.nama ?? nama), galat: null } : { ok: false, nama, galat: String(j.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, nama, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** Kunci publik VAPID untuk berlangganan push. */
    async ambilKunciPush() {
      try {
        const r = await fetchFn(`${awal()}/push/kunci`, { headers: auth() });
        const isi = /** @type {any} */ (await r.json().catch(() => ({})));
        return r.ok ? { ok: true, kunci: String(isi.kunci), galat: null } : { ok: false, galat: String(isi.galat ?? `Gagal (${r.status}).`) };
      } catch { return { ok: false, galat: 'Laptop tidak terjangkau.' }; }
    },
    /** @param {unknown} langganan hasil PushSubscription.toJSON() */
    daftarkanPush: (langganan) => panggil('/push/langganan', /** @type {object} */ (langganan)),
    /** @param {string} endpoint */
    batalkanPush: (endpoint) => panggil('/push/batal', { endpoint }),

    /** Melepas perangkat ini dari laptop (hanya di sisi HP; pencabutan di server lewat CLI atau REST). */
    keluar() { cabutLokal(null); },

    tutup() {
      ditutup = true; hentikanPantauan();
      if (pewaktuUlang) { clearTimeout(pewaktuUlang); pewaktuUlang = null; }
      try { ws?.close(); } catch { /* */ }
      ws = null;
    },
  };
}
