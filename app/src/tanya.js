// Logika kartu pertanyaan (tanpa tampilan, jadi bisa diuji di Node): isian per butir menjadi jawaban
// { kode: nilai | nilai[] } untuk POST /izin/:id, dengan aturan yang sama dengan Rakit (lib/rakit/tanya.ts):
// butir wajib harus diisi, "Lainnya" hanya bila butir membolehkannya.

/** @typedef {import('@atziluth/bersama/reducer').ButirTanya} ButirTanya */
/** @typedef {{ pilih: string[], lain: string, teks: string }} Isian */

export const NILAI_LAIN = '__lain__';

/** @param {ButirTanya[]} butir @returns {Record<string, Isian>} */
export function isianAwal(butir) {
  return Object.fromEntries(butir.map((b) => [b.kode, { pilih: [], lain: '', teks: '' }]));
}

/**
 * Isian setelah pengguna mengetuk satu pilihan (tunggal: ganti; ganda: nyalakan/matikan).
 * @param {ButirTanya} b @param {Isian} isi @param {string} nilai @returns {Isian}
 */
export function ketuk(b, isi, nilai) {
  if (b.jenis === 'ganda') return { ...isi, pilih: isi.pilih.includes(nilai) ? isi.pilih.filter((x) => x !== nilai) : [...isi.pilih, nilai] };
  return { ...isi, pilih: [nilai] };
}

/**
 * @param {ButirTanya[]} butir @param {Record<string, Isian>} isian
 * @returns {{ ok: true, jawaban: Record<string, string | string[]> } | { ok: false, galat: string }}
 */
export function susunJawaban(butir, isian) {
  /** @type {Record<string, string | string[]>} */
  const jawaban = {};
  for (const b of butir) {
    const isi = isian[b.kode] ?? { pilih: [], lain: '', teks: '' };
    if (b.jenis === 'teks') {
      const t = isi.teks.trim();
      if (t) jawaban[b.kode] = t.slice(0, 2000);
      else if (b.wajib) return { ok: false, galat: `"${b.teks}" wajib dijawab.` };
      continue;
    }
    const lain = isi.lain.trim().slice(0, 200);
    const nilai = isi.pilih.flatMap((x) => (x === NILAI_LAIN ? (b.bolehLain && lain ? [lain] : []) : [x]));
    if (isi.pilih.includes(NILAI_LAIN) && b.bolehLain && !lain) return { ok: false, galat: `Isi pilihan "Lainnya" untuk "${b.teks}".` };
    if (!nilai.length) { if (b.wajib) return { ok: false, galat: `"${b.teks}" wajib dijawab.` }; continue; }
    jawaban[b.kode] = b.jenis === 'ganda' ? nilai : nilai[0];
  }
  return { ok: true, jawaban };
}
