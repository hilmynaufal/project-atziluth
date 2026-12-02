// Memuat kepribadian dari berkas teks. Berkas diperiksa setiap dipakai dan dibaca ulang hanya
// bila berubah, jadi kepribadian bisa disunting tanpa menyalakan ulang server.
import { readFileSync, statSync } from 'node:fs';

export const PERSONA_CADANGAN = 'Kamu adalah Atziluth, asisten pribadi. Jawab ringkas dalam bahasa Indonesia. Kemampuanmu hanya sebatas alat yang diberikan, jadi jangan mengaku sudah melakukan sesuatu di laptop yang tidak ada alatnya.';

/**
 * @param {string} jalur
 * @param {string} [cadangan]  dipakai bila berkas tidak ada atau kosong
 * @returns {() => string}
 */
export function buatPemuatPersona(jalur, cadangan = PERSONA_CADANGAN) {
  let cache = { mtime: -1, teks: cadangan };
  return function ambilPersona() {
    try {
      const mtime = statSync(jalur).mtimeMs;
      if (mtime !== cache.mtime) cache = { mtime, teks: readFileSync(jalur, 'utf8').trim() || cadangan };
    } catch {
      cache = { mtime: -1, teks: cadangan };
    }
    return cache.teks;
  };
}
