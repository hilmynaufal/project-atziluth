// Alat tampilkan_rakit: membuka satu halaman Rakit di layar laptop, sudah masuk, tanpa login manual.
// Server Atziluth (bukan model) meminta tiket masuk sekali pakai ke Rakit lalu membukanya lewat presentasi alamat web.
// Tiket adalah kredensial: tidak pernah masuk ke model, hasil alat, atau pesan. Lihat docs/BRIEF-integrasi-pse-rakit.md §5.4.
/** @typedef {import('../agen.js').AlatAgen} AlatAgen */
/** @typedef {import('../agen.js').HasilAlat} HasilAlat */

const DEFINISI = {
  type: 'function',
  function: {
    name: 'tampilkan_rakit',
    description: 'Buka satu halaman Rakit (dashboard atau aplikasi) di layar laptop, sudah masuk tanpa sandi. Pakai alamat "tujuan" dari hasil rakit_cari (mis. /menu/sppg-ringkasan). Butuh persetujuan pengguna dan aplikasi layar laptop yang tersambung.',
    parameters: { type: 'object', properties: { tujuan: { type: 'string', description: 'Jalur halaman di Rakit dari rakit_cari, diawali "/"' }, layar: { type: 'string', description: 'Nama layar laptop tujuan, mis. "Laptop 2" (lihat daftar_layar). Kosongkan bila hanya ada satu layar; Rakit hanya bisa dibuka di layar yang menjangkaunya.' } }, required: ['tujuan'], additionalProperties: false },
  },
};

/** Jalur relatif yang aman di dalam Rakit: diawali "/", bukan "//", tanpa skema, spasi, atau karakter kendali. @param {unknown} t */
export function tujuanSah(t) {
  return typeof t === 'string' && t.length <= 200 && /^\/[A-Za-z0-9\-._~/%?=&#]*$/.test(t) && !t.startsWith('//') && !t.includes('/..') && !t.includes('\\');
}

/**
 * @param {object} o
 * @param {string} o.url            alamat dasar Rakit, mis. http://localhost:3200
 * @param {string} o.token          token pribadi Rakit (rkt_prb_...)
 * @param {string | null} [o.modeWajib]
 * @param {typeof fetch} [o.fetchFn]
 * @param {number} [o.batasMs]
 * @returns {(kendali: { bukaUrl: (url: string, layar?: string) => Promise<{ ok: true, host: string, layar?: string } | { ok: false, galat: string }>, layarTerhubung: () => boolean, daftarLayar?: () => import('../layar.js').InfoLayar[], pilih?: (sebut?: unknown) => import('../layar.js').HasilLayar }) => AlatAgen & { bukaHalaman: (tujuan: string, sinyal?: AbortSignal, layar?: string) => Promise<HasilAlat>, layarTerhubung: () => boolean }}
 */
export function buatAlatTampilkanRakit({ url, token, modeWajib = null, fetchFn = globalThis.fetch, batasMs = 15_000 }) {
  const asal = new URL(url).origin;
  return (kendali) => {
    /** @param {string} tujuan @param {AbortSignal} [sinyal] @param {string} [layar] id atau nama layar @returns {Promise<HasilAlat>} */
    async function buka(tujuan, sinyal, layar) {
      if (!kendali.layarTerhubung()) return { ok: false, teks: 'Aplikasi layar laptop tidak tersambung, jadi halaman tidak bisa ditampilkan.', ringkas: 'Layar tidak tersambung' };
      const batas = AbortSignal.timeout(batasMs);
      /** @type {Response} */
      let res;
      try {
        res = await fetchFn(`${asal}/api/rakit/saya/tiket`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ tujuan }),
          signal: sinyal ? AbortSignal.any([sinyal, batas]) : batas,
        });
      } catch {
        if (sinyal?.aborted) return { ok: false, teks: 'Dibatalkan.', ringkas: 'Dibatalkan' };
        return { ok: false, teks: 'Rakit tidak terjangkau.', ringkas: 'Rakit gagal' };
      }
      const tolak = async (/** @type {HasilAlat} */ h) => { await res.body?.cancel().catch(() => {}); return h; };
      if (modeWajib && res.headers.get('x-mode-data') !== modeWajib) return tolak({ ok: false, teks: 'Rakit tidak menyatakan data dummy, jadi halaman tidak dibuka.', ringkas: 'Mode data tidak cocok' });
      if (res.status === 401) return tolak({ ok: false, teks: 'Token Rakit ditolak.', ringkas: 'Token ditolak' });
      if (res.status === 404) return tolak({ ok: false, teks: 'Halaman itu tidak ditemukan di Rakit atau di luar hak akses.', ringkas: 'Tidak ditemukan' });
      if (!res.ok) return tolak({ ok: false, teks: `Rakit menjawab status ${res.status}.`, ringkas: `Status ${res.status}` });
      /** @type {any} */
      let j;
      try { j = await res.json(); } catch { return { ok: false, teks: 'Jawaban Rakit tidak sah.', ringkas: 'Jawaban tidak sah' }; }
      const alamat = j?.data?.url;
      // Alamat tiket harus di asal Rakit yang sama; selain itu tidak dibuka.
      let u; try { u = new URL(String(alamat)); } catch { u = null; }
      if (!u || u.origin !== asal) return { ok: false, teks: 'Rakit mengembalikan alamat di luar asalnya, jadi tidak dibuka.', ringkas: 'Alamat tidak sah' };
      const h = await kendali.bukaUrl(u.href, layar);
      if (!h.ok) return { ok: false, teks: `Layar laptop menolak: ${h.galat}`, ringkas: 'Gagal dibuka' };
      const banyak = (kendali.daftarLayar?.().length ?? 0) > 1;
      return { ok: true, teks: `Halaman Rakit ${tujuan} sudah dibuka di ${banyak && h.layar ? `layar "${h.layar}"` : 'layar laptop'} (masuk otomatis). Tekan Esc di laptop atau Tutup di HP untuk menutupnya.`, ringkas: 'Dibuka di layar laptop' };
    }

    const tak = { ok: false, teks: 'Alat tidak dikenal.', ringkas: 'Alat tidak dikenal' };
    /** @type {AlatAgen & { bukaHalaman: (tujuan: string, sinyal?: AbortSignal, layar?: string) => Promise<HasilAlat>, layarTerhubung: () => boolean }} */
    const alat = {
      // Dipakai alat lain yang sudah mendapat persetujuan pengguna dengan cara sendiri (mis. tawaran "tampilkan di laptop" setelah dashboard jadi).
      bukaHalaman: (tujuan, sinyal, layar) => (tujuanSah(tujuan) ? buka(tujuan, sinyal, layar) : Promise.resolve({ ok: false, teks: 'Tujuan tidak sah.', ringkas: 'Tujuan tidak sah' })),
      layarTerhubung: () => kendali.layarTerhubung(),
      definisi: [DEFINISI],
      // Membuka sesuatu di layar laptop (bisa sedang dilihat orang lain) selalu lewat persetujuan, seperti presentasi Assiah.
      perluIzin: (nama) => nama === 'tampilkan_rakit',
      rencana(nama, argumen) {
        if (nama !== 'tampilkan_rakit') return { ok: false, hasil: tak };
        const tujuan = /** @type {any} */ (argumen)?.tujuan;
        if (!tujuanSah(tujuan)) return { ok: false, hasil: { ok: false, teks: 'Tujuan harus jalur halaman Rakit dari rakit_cari, diawali "/".', ringkas: 'Tujuan tidak sah' } };
        // Layar yang disebut dikunci sekarang (id). Tanpa sebutan, server memilih satu-satunya layar yang bisa menjangkau Rakit.
        /** @type {{ id: string, nama: string } | null} */
        let layar = null;
        const sebut = /** @type {any} */ (argumen)?.layar;
        if (kendali.pilih && typeof sebut === 'string' && sebut.trim()) {
          const r = kendali.pilih(sebut);
          if (!r.ok) return { ok: false, hasil: { ok: false, teks: r.galat, ringkas: 'Layar tidak jelas' } };
          layar = { id: r.layar.id, nama: r.layar.nama };
        }
        const di = layar ? `layar "${layar.nama}"` : 'layar laptop';
        return {
          ok: true,
          izin: { risiko: 'rendah', judul: `Tampilkan halaman Rakit di ${di}?`, rinci: `Halaman ${tujuan} dibuka layar penuh di ${layar ? `layar "${layar.nama}"` : 'laptop'}, masuk otomatis sebagai akun Rakit Anda.`, pratinjau: '' },
          terapkan: (sinyal) => buka(tujuan, sinyal, layar?.id),
        };
      },
      ringkasPanggilan: () => 'Menampilkan halaman Rakit',
      jalankan: async () => ({ ok: false, teks: 'Alat ini butuh persetujuan pengguna.', ringkas: 'Butuh persetujuan' }),
    };
    return alat;
  };
}
