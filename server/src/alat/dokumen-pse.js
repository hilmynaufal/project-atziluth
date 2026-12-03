// Alat ambil_dokumen_pse: server Atziluth (bukan model) mengunduh berkas dokumen final dari PSE ke Kotak, supaya pengguna
// bisa mengunduhnya dari HP. Isi berkas tidak pernah dibaca dan tidak masuk ke model; model hanya melihat nama, ukuran,
// dan jenis. Lihat docs/BRIEF-integrasi-pse-rakit.md §5.3 (keputusan: manual book PDF diantarkan, tidak dibaca).
import { MAKS_UKURAN_KOTAK, simpanKotak } from '../kotak.js';
/** @typedef {import('../agen.js').AlatAgen} AlatAgen */
/** @typedef {import('../agen.js').HasilAlat} HasilAlat */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFINISI = {
  type: 'function',
  function: {
    name: 'ambil_dokumen_pse',
    description: 'Unduh berkas dokumen FINAL dari PSE (id dari pse_dokumen_cari, mis. manual book) ke Kotak, supaya pengguna bisa mengunduhnya dari tab Kotak di HP. Isi berkas tidak dibaca. Pakai bila pengguna meminta dokumennya atau berkasnya.',
    parameters: { type: 'object', properties: { id: { type: 'string', description: 'Id dokumen (UUID) dari pse_dokumen_cari' } }, required: ['id'], additionalProperties: false },
  },
};

/** Nama berkas dari Content-Disposition (bentuk sederhana filename="..."). @param {string | null} h */
function namaDariHeader(h) {
  const m = /filename="([^"]+)"/i.exec(h ?? '');
  return m?.[1] ?? null;
}

/**
 * @param {object} o
 * @param {string} o.url              alamat dasar PSE, mis. http://localhost:3100
 * @param {string} o.token            token pribadi bercakupan DOKUMEN_FINAL_BACA
 * @param {string} o.folderKotak
 * @param {string | null} [o.modeWajib]
 * @param {typeof fetch} [o.fetchFn]
 * @param {number} [o.batasMs]
 * @param {number} [o.batasByte]
 * @returns {AlatAgen}
 */
export function buatAlatDokumenPse({ url, token, folderKotak, modeWajib = null, fetchFn = globalThis.fetch, batasMs = 30_000, batasByte = MAKS_UKURAN_KOTAK }) {
  /** @param {unknown} argumen @param {AbortSignal} [sinyal] @returns {Promise<HasilAlat>} */
  async function ambil(argumen, sinyal) {
    const id = /** @type {any} */ (argumen)?.id;
    if (typeof id !== 'string' || !UUID.test(id)) return { ok: false, teks: 'Id dokumen harus UUID dari pse_dokumen_cari.', ringkas: 'Id tidak sah' };
    const batas = AbortSignal.timeout(batasMs);
    /** @type {Response} */
    let res;
    try {
      res = await fetchFn(`${url}/api/agent/v1/saya/dokumen/${id}/berkas`, { headers: { Authorization: `Bearer ${token}` }, signal: sinyal ? AbortSignal.any([sinyal, batas]) : batas });
    } catch {
      if (sinyal?.aborted) return { ok: false, teks: 'Dibatalkan.', ringkas: 'Dibatalkan' };
      return { ok: false, teks: batas.aborted ? 'PSE tidak menjawab tepat waktu.' : 'PSE tidak terjangkau.', ringkas: 'PSE gagal' };
    }
    const tolak = async (/** @type {HasilAlat} */ h) => { await res.body?.cancel().catch(() => {}); return h; };
    if (modeWajib && res.headers.get('x-mode-data') !== modeWajib) return tolak({ ok: false, teks: 'PSE tidak menyatakan data dummy, jadi berkas tidak diambil.', ringkas: 'Mode data tidak cocok' });
    if (res.status === 401) return tolak({ ok: false, teks: 'Token PSE ditolak.', ringkas: 'Token ditolak' });
    if (res.status === 403) return tolak({ ok: false, teks: 'Token PSE tidak mengizinkan mengunduh dokumen (perlu cakupan DOKUMEN_FINAL_BACA).', ringkas: 'Tidak diizinkan' });
    if (res.status === 404) return tolak({ ok: false, teks: 'Dokumen final berjenis berkas itu tidak ditemukan (mungkin bukan berkas, belum final, atau di luar hak).', ringkas: 'Tidak ditemukan' });
    if (!res.ok) return tolak({ ok: false, teks: `PSE menjawab status ${res.status}.`, ringkas: `Status ${res.status}` });
    const panjang = Number(res.headers.get('content-length') ?? '0');
    if (panjang > batasByte) return tolak({ ok: false, teks: `Berkas terlalu besar untuk Kotak (${Math.ceil(panjang / 1024 / 1024)} MB).`, ringkas: 'Terlalu besar' });

    // Baca dengan batas, tanpa mempercayai Content-Length.
    /** @type {Buffer[]} */
    const potongan = [];
    let total = 0;
    try {
      for await (const p of /** @type {any} */ (res.body ?? [])) {
        total += p.length;
        if (total > batasByte) return tolak({ ok: false, teks: 'Berkas terlalu besar untuk Kotak.', ringkas: 'Terlalu besar' });
        potongan.push(Buffer.from(p));
      }
    } catch {
      if (sinyal?.aborted) return { ok: false, teks: 'Dibatalkan.', ringkas: 'Dibatalkan' };
      return { ok: false, teks: 'Unduhan dari PSE terputus.', ringkas: 'Terputus' };
    }
    const jenis = (res.headers.get('content-type') ?? 'application/octet-stream').split(';')[0];
    const s = simpanKotak(folderKotak, namaDariHeader(res.headers.get('content-disposition')) ?? `dokumen-${id.slice(0, 8)}.pdf`, Buffer.concat(potongan));
    if (!s.ok) return { ok: false, teks: s.galat, ringkas: 'Gagal menyimpan' };
    return {
      ok: true,
      teks: `Berkas "${s.nama}" (${Math.ceil(total / 1024)} KB, ${jenis}) sudah ada di Kotak. Pengguna bisa mengunduhnya dari tab Kotak di HP. Isi berkas tidak dibaca.`,
      ringkas: 'Berkas disimpan ke Kotak',
    };
  }

  const tak = { ok: false, teks: 'Alat tidak dikenal.', ringkas: 'Alat tidak dikenal' };
  return {
    definisi: [DEFINISI],
    // Mengunduh ke Kotak tidak menimpa apa pun (nama bentrok diberi akhiran) dan isinya tidak keluar ke model: tanpa izin.
    perluIzin: () => false,
    rencana: () => ({ ok: false, hasil: tak }),
    ringkasPanggilan: () => 'Mengambil dokumen dari PSE',
    jalankan: (nama, argumen, sinyal) => (nama === 'ambil_dokumen_pse' ? ambil(argumen, sinyal) : tak),
  };
}
