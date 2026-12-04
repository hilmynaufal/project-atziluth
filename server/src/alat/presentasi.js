// Alat presentasi untuk asisten (Assiah): menampilkan alamat web atau PDF layar penuh di laptop, menavigasi, dan menutupnya.
// Server tetap satu-satunya yang memvalidasi dan mencatat peristiwa; alat ini hanya memanggil `kendali` yang sama dengan rute REST.
// Menampilkan sesuatu di layar laptop selalu butuh persetujuan di HP; navigasi dan menutup tidak (sudah disetujui saat dibuka).
import { TOMBOL_PRESENTASI } from '../presentasi.js';

/** @typedef {import('../agen.js').AlatAgen} AlatAgen */
/** @typedef {import('../agen.js').HasilAlat} HasilAlat */
/**
 * @typedef {object} KendaliPresentasi
 * @property {() => string[]} daftar nama PDF yang tersedia
 * @property {(nama: string) => Promise<{ ok: true, total: number } | { ok: false, galat: string }>} bukaPdf
 * @property {(url: string) => Promise<{ ok: true, host: string } | { ok: false, galat: string }>} bukaUrl
 * @property {(tombol: string) => boolean} tombol  false bila tidak ada presentasi alamat web
 * @property {(halaman: number) => number | null} halaman  pindah ke halaman PDF; null bila tidak ada PDF yang tampil, selain itu halaman yang berlaku
 * @property {() => void} tutup
 * @property {() => { jenis: 'pdf' | 'url', berkas: string } | null} aktif
 * @property {() => boolean} layarTerhubung  true bila ada layar laptop (lihat) yang tersambung
 */

export const DEFINISI_PRESENTASI = {
  tampil: {
    type: 'function',
    function: {
      name: 'presentasikan',
      description: 'WAJIB dipakai bila pengguna meminta mempresentasikan, menampilkan, menayangkan, atau membuka sesuatu DI LAYAR atau LAPTOP (layar penuh). Menampilkan presentasi layar penuh di layar laptop pengguna. Isi SALAH SATU: url (alamat https situs publik tanpa login) atau berkas (nama PDF di folder presentasi). Butuh persetujuan pengguna di HP. Ini BUKAN browser terisolasi: untuk membaca atau berinteraksi dengan halaman, pakai buka_halaman.',
      parameters: { type: 'object', properties: { url: { type: 'string', description: 'Alamat https publik' }, berkas: { type: 'string', description: 'Nama berkas PDF, mis. rapat.pdf' } }, additionalProperties: false },
    },
  },
  tombol: {
    type: 'function',
    function: {
      name: 'tombol_presentasi',
      description: 'Menekan satu tombol navigasi pada presentasi alamat web yang sedang tampil (ArrowRight/ArrowLeft untuk slide berikutnya/sebelumnya, PageDown/PageUp, Home, End, Space). Untuk PDF, pakai halaman_presentasi.',
      parameters: { type: 'object', properties: { tombol: { type: 'string', enum: TOMBOL_PRESENTASI } }, required: ['tombol'], additionalProperties: false },
    },
  },
  halaman: {
    type: 'function',
    function: {
      name: 'halaman_presentasi',
      description: 'Pindah ke halaman tertentu pada presentasi PDF yang sedang tampil (nomor mulai dari 1).',
      parameters: { type: 'object', properties: { halaman: { type: 'integer', minimum: 1 } }, required: ['halaman'], additionalProperties: false },
    },
  },
  tutup: {
    type: 'function',
    function: { name: 'tutup_presentasi', description: 'Menutup presentasi yang sedang tampil di layar laptop.', parameters: { type: 'object', properties: {}, additionalProperties: false } },
  },
};


/** @param {unknown} v @param {number} maks */
const teks = (v, maks) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, maks);

/** @param {KendaliPresentasi} k @returns {AlatAgen} */
export function buatAlatPresentasi(k) {
  /** @param {string} t @param {string} r @returns {HasilAlat} */
  const gagal = (t, r) => ({ ok: false, teks: t, ringkas: r });

  /** @param {unknown} argumen */
  function sasaran(argumen) {
    const a = /** @type {any} */ (argumen) ?? {};
    const url = teks(a.url, 2000).trim();
    const berkas = teks(a.berkas, 200).trim();
    if (!!url === !!berkas) return null; // tepat satu
    return url ? { jenis: /** @type {const} */ ('url'), nilai: url } : { jenis: /** @type {const} */ ('pdf'), nilai: berkas };
  }

  /** @param {{ jenis: 'url' | 'pdf', nilai: string }} s @returns {Promise<HasilAlat>} */
  async function tampilkan(s) {
    if (!k.layarTerhubung()) return gagal('Aplikasi layar laptop tidak tersambung, jadi tidak ada layar untuk menampilkan. Minta pengguna menjalankannya (npm start -w layar-laptop).', 'Layar laptop tidak tersambung');
    if (s.jenis === 'url') {
      const h = await k.bukaUrl(s.nilai);
      return h.ok ? { ok: true, teks: `Presentasi ${h.host} tampil layar penuh di laptop. Pakai tombol_presentasi untuk berpindah slide dan tutup_presentasi untuk menutup.`, ringkas: `presentasi ${h.host}` } : gagal(`Tidak bisa ditampilkan: ${h.galat}`, 'Alamat ditolak');
    }
    const h = await k.bukaPdf(s.nilai);
    return h.ok ? { ok: true, teks: `PDF tampil layar penuh di laptop (${h.total} halaman). Pengguna bisa berpindah halaman dari HP; tutup_presentasi untuk menutup.`, ringkas: 'presentasi PDF' } : gagal(`Tidak bisa ditampilkan: ${h.galat} PDF yang tersedia: ${k.daftar().slice(0, 20).join(', ') || '(tidak ada)'}.`, 'Berkas ditolak');
  }

  return {
    definisi: [DEFINISI_PRESENTASI.tampil, DEFINISI_PRESENTASI.tombol, DEFINISI_PRESENTASI.halaman, DEFINISI_PRESENTASI.tutup],
    perluIzin: (nama) => nama === 'presentasikan',
    rencana(nama, argumen) {
      if (nama !== 'presentasikan') return { ok: false, hasil: gagal('Alat tidak dikenal atau tidak perlu izin.', 'Alat tidak dikenal') };
      const s = sasaran(argumen);
      if (!s) return { ok: false, hasil: gagal('Isi tepat satu: url atau berkas.', 'Argumen tidak sah') };
      let judul; let rinci;
      if (s.jenis === 'url') {
        let u; try { u = new URL(s.nilai); } catch { return { ok: false, hasil: gagal('Alamat tidak sah. Hanya https ke situs publik.', 'Alamat tidak sah') }; }
        if (u.protocol !== 'https:') return { ok: false, hasil: gagal('Hanya alamat https yang diizinkan.', 'Alamat tidak sah') };
        judul = `Tampilkan ${teks(u.hostname, 100)} layar penuh di laptop?`;
        rinci = `Halaman web tampil apa adanya di layar laptop (tanpa login Anda). Alamat lengkap: ${teks(u.href, 400)}`;
      } else {
        judul = `Tampilkan ${teks(s.nilai, 100)} layar penuh di laptop?`;
        rinci = 'Berkas PDF dari folder presentasi tampil di layar laptop.';
      }
      return { ok: true, izin: { risiko: 'sedang', judul, rinci, pratinjau: '' }, terapkan: () => tampilkan(s) };
    },
    ringkasPanggilan(nama) {
      if (nama === 'presentasikan') return 'Menampilkan presentasi';
      if (nama === 'tombol_presentasi') return 'Menekan tombol presentasi';
      if (nama === 'halaman_presentasi') return 'Pindah halaman presentasi';
      return 'Menutup presentasi';
    },
    async jalankan(nama, argumen) {
      if (nama === 'presentasikan') return gagal('Aksi ini butuh persetujuan pengguna.', 'Butuh persetujuan');
      if (nama === 'tombol_presentasi') {
        const t = teks(/** @type {any} */ (argumen)?.tombol, 20);
        if (!TOMBOL_PRESENTASI.includes(t)) return gagal('Tombol tidak diizinkan.', 'Tombol ditolak');
        return k.tombol(t) ? { ok: true, teks: `Tombol ${t} dikirim ke presentasi.`, ringkas: `tombol ${t}` } : gagal('Tidak ada presentasi alamat web yang sedang tampil.', 'Tidak ada presentasi');
      }
      if (nama === 'halaman_presentasi') {
        const n = Number(/** @type {any} */ (argumen)?.halaman);
        if (!Number.isInteger(n) || n < 1) return gagal('Nomor halaman harus bilangan bulat mulai dari 1.', 'Halaman tidak sah');
        const h = k.halaman(n);
        return h === null ? gagal('Tidak ada presentasi PDF yang sedang tampil.', 'Tidak ada presentasi') : { ok: true, teks: `Sekarang di halaman ${h}.`, ringkas: `halaman ${h}` };
      }
      if (nama === 'tutup_presentasi') {
        if (!k.aktif()) return { ok: true, teks: 'Tidak ada presentasi yang tampil.', ringkas: 'tidak ada presentasi' };
        k.tutup();
        return { ok: true, teks: 'Presentasi ditutup.', ringkas: 'presentasi ditutup' };
      }
      return gagal('Alat tidak dikenal.', 'Alat tidak dikenal');
    },
  };
}

/**
 * Menggabungkan dua kumpulan alat; panggilan diarahkan ke pemilik namanya.
 * @param {AlatAgen} dasar @param {AlatAgen} tambahan @returns {AlatAgen}
 */
export function gabungAlat(dasar, tambahan) {
  const namaTambahan = new Set(tambahan.definisi.map((d) => /** @type {any} */ (d).function.name));
  /** @param {string} nama */
  const milik = (nama) => (namaTambahan.has(nama) ? tambahan : dasar);
  return {
    definisi: [...dasar.definisi, ...tambahan.definisi],
    perluIzin: (nama, argumen) => milik(nama).perluIzin(nama, argumen),
    rencana: (nama, argumen) => milik(nama).rencana(nama, argumen),
    ringkasPanggilan: (nama, argumen) => milik(nama).ringkasPanggilan(nama, argumen),
    jalankan: (nama, argumen, sinyal, kabar) => milik(nama).jalankan(nama, argumen, sinyal, kabar),
  };
}
