// Lampiran pesan (tab Perintah): berkas diunggah ke Kotak lebih dulu, lalu namanya ikut di akhir pesan dengan penanda tetap
// supaya asisten tahu berkas mana yang dimaksud dan gelembung chat bisa menampilkannya sebagai chip. Murni, tanpa DOM.

export const MAKS_LAMPIRAN = 3;
const AWAL = '[Lampiran di Kotak: ';
const PEMISAH = ' | '; // tidak mungkin muncul di nama Kotak (lihat server/src/kotak.js)
const POLA = /\n*\[Lampiran di Kotak: ([^\]\n]+)\]$/;

/**
 * Teks yang dikirim ke server: teks pengguna lalu penanda lampiran. Pesan tanpa teks tetap sah bila ada lampiran.
 * @param {string} teks @param {string[]} lampiran nama berkas di Kotak
 */
export function gabungLampiran(teks, lampiran) {
  const t = teks.trim();
  const nama = [...new Set(lampiran.filter(Boolean))].slice(0, MAKS_LAMPIRAN);
  if (!nama.length) return t;
  return `${t || 'Saya melampirkan berkas.'}\n\n${AWAL}${nama.join(PEMISAH)}]`;
}

/**
 * Kebalikan gabungLampiran, untuk menampilkan pesan: teks tanpa penanda dan daftar nama lampiran.
 * @param {string} teks @returns {{ teks: string, lampiran: string[] }}
 */
export function pisahLampiran(teks) {
  const m = POLA.exec(String(teks ?? ''));
  if (!m) return { teks: String(teks ?? ''), lampiran: [] };
  return { teks: teks.slice(0, m.index).trimEnd(), lampiran: m[1].split(PEMISAH).map((s) => s.trim()).filter(Boolean) };
}

/** Ikon sederhana menurut ekstensi. @param {string} nama */
export function ikonLampiran(nama) {
  const e = nama.toLowerCase().split('.').pop() ?? '';
  if (['xlsx', 'xls', 'csv'].includes(e)) return '📊';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(e)) return '🖼';
  if (e === 'pdf') return '📄';
  return '📎';
}
