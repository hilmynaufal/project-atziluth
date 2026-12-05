// Pilihan tampilan kerja di layar laptop (tanpa Electron, jadi bisa diuji): seberapa banyak yang tampil saat agen bekerja.
// maskot = hanya maskot di pojok; efek = ditambah cahaya tepi layar; takeover = layar diredupkan dan cahaya lebih kuat.

export const TAMPILAN = /** @type {Record<string, string>} */ ({ maskot: 'Maskot saja', efek: 'Efek tepi layar', takeover: 'Takeover penuh' });
export const INTENSITAS = /** @type {Record<string, { nama: string, nilai: number }>} */ ({ rendah: { nama: 'Rendah', nilai: 0.45 }, sedang: { nama: 'Sedang', nilai: 0.75 }, tinggi: { nama: 'Tinggi', nilai: 1 } });

export const SUDUT = /** @type {Record<string, string>} */ ({ 'kanan-bawah': 'Kanan bawah', 'kiri-bawah': 'Kiri bawah', 'kanan-atas': 'Kanan atas', 'kiri-atas': 'Kiri atas' });

/**
 * Memeriksa perubahan pilihan yang datang dari HP. Hanya tampilan, intensitas, suara, jeda otomatis, dan pojok yang boleh
 * diubah dari jauh; izin lihat layar, "tampak di rekaman", dan pintasan darurat sengaja hanya bisa diubah di laptop.
 * @param {any} masukan
 * @returns {{ ok: true, perubahan: { tampilan?: string, intensitas?: string, suara?: boolean, jedaOtomatis?: boolean, sudut?: string } } | { ok: false, galat: string }}
 */
export function terapkanAtur(masukan) {
  /** @type {Record<string, string | boolean>} */
  const p = {};
  const ada = (/** @type {string} */ k) => masukan?.[k] !== undefined && masukan?.[k] !== null;
  if (ada('tampilan')) { if (typeof masukan.tampilan !== 'string' || !Object.hasOwn(TAMPILAN, masukan.tampilan)) return { ok: false, galat: 'Mode tampilan tidak dikenal.' }; p.tampilan = masukan.tampilan; }
  if (ada('intensitas')) { if (typeof masukan.intensitas !== 'string' || !Object.hasOwn(INTENSITAS, masukan.intensitas)) return { ok: false, galat: 'Intensitas tidak dikenal.' }; p.intensitas = masukan.intensitas; }
  if (ada('sudut')) { if (typeof masukan.sudut !== 'string' || !Object.hasOwn(SUDUT, masukan.sudut)) return { ok: false, galat: 'Pojok layar tidak dikenal.' }; p.sudut = masukan.sudut; }
  for (const k of /** @type {const} */ (['suara', 'jedaOtomatis'])) {
    if (ada(k)) { if (typeof masukan[k] !== 'boolean') return { ok: false, galat: `${k} harus berupa true atau false.` }; p[k] = masukan[k]; }
  }
  if (Object.keys(p).length === 0) return { ok: false, galat: 'Tidak ada yang diubah.' };
  return { ok: true, perubahan: p };
}

/** Menormalkan pilihan dari berkas (bisa rusak atau lama) ke nilai yang sah. @param {any} simpan */
export function bacaTampilan(simpan) {
  const tampilan = typeof simpan?.tampilan === 'string' && Object.hasOwn(TAMPILAN, simpan.tampilan) ? simpan.tampilan : 'efek';
  const intensitas = typeof simpan?.intensitas === 'string' && Object.hasOwn(INTENSITAS, simpan.intensitas) ? simpan.intensitas : 'sedang';
  // suara halus: mati kecuali dinyalakan; jeda otomatis di layar penuh: nyala kecuali dimatikan
  return { tampilan, intensitas, suara: simpan?.suara === true, jedaOtomatis: simpan?.jedaOtomatis !== false };
}

/**
 * Opsi yang dikirim ke jendela tepi, dan apakah jendela itu boleh tampil sama sekali.
 * @param {{ tampilan: string, intensitas: string, suara?: boolean, jedaOtomatis?: boolean }} p
 * @param {boolean} dimatikanSementara  pintasan darurat
 * @param {boolean} [layarPenuh]  ada aplikasi layar penuh (film, presentasi, permainan); efek mengalah bila jeda otomatis menyala
 */
export function opsiTepi(p, dimatikanSementara, layarPenuh = false) {
  const mengalah = layarPenuh && p.jedaOtomatis !== false;
  return { boleh: p.tampilan !== 'maskot' && !dimatikanSementara && !mengalah, tampilan: p.tampilan, intensitas: INTENSITAS[p.intensitas]?.nilai ?? 0.75, suara: p.suara === true };
}
