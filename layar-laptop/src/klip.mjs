// Clipboard laptop untuk perintah dari HP (kendali). Hanya teks biasa, dibatasi panjangnya; tidak ada gambar atau berkas.
// Server yang menjamin perintah ini hanya datang dari perangkat kendali; di sini hanya pemeriksaan bentuk dan batas.
const MAKS = 20_000;

/**
 * @param {{ readText: () => string | Promise<string>, writeText: (t: string) => void | Promise<void> }} clipboard
 * @param {any} perintah
 * @returns {Promise<{ ok: true, data?: { teks: string } } | { ok: false, galat: string }>}
 */
export async function jalankanKlip(clipboard, perintah) {
  if (perintah?.aksi === 'klip_baca') return { ok: true, data: { teks: String((await clipboard.readText()) ?? '').slice(0, MAKS) } };
  if (perintah?.aksi === 'klip_tulis') {
    const teks = perintah.teks;
    if (typeof teks !== 'string' || teks.length === 0 || teks.length > MAKS) return { ok: false, galat: 'Teks clipboard tidak sah.' };
    await clipboard.writeText(teks);
    return { ok: true };
  }
  return { ok: false, galat: 'Perintah clipboard tidak dikenal.' };
}

export const adalahPerintahKlip = (/** @type {any} */ p) => p?.aksi === 'klip_baca' || p?.aksi === 'klip_tulis';
