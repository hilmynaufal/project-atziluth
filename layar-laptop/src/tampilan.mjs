// Pilihan tampilan kerja di layar laptop (tanpa Electron, jadi bisa diuji): seberapa banyak yang tampil saat agen bekerja.
// maskot = hanya maskot di pojok; efek = ditambah cahaya tepi layar; takeover = layar diredupkan dan cahaya lebih kuat.

export const TAMPILAN = /** @type {Record<string, string>} */ ({ maskot: 'Maskot saja', efek: 'Efek tepi layar', takeover: 'Takeover penuh' });
export const INTENSITAS = /** @type {Record<string, { nama: string, nilai: number }>} */ ({ rendah: { nama: 'Rendah', nilai: 0.45 }, sedang: { nama: 'Sedang', nilai: 0.75 }, tinggi: { nama: 'Tinggi', nilai: 1 } });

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
