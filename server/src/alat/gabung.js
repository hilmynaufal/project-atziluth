// Menggabungkan beberapa kumpulan alat menjadi satu untuk agen. Tiap panggilan diteruskan ke pemilik namanya.
/** @typedef {import('../agen.js').AlatAgen} AlatAgen */

/** @param {...AlatAgen} daftar @returns {AlatAgen} */
export function gabungAlat(...daftar) {
  /** @type {Map<string, AlatAgen>} */
  const pemilik = new Map();
  for (const a of daftar) for (const d of a.definisi) pemilik.set(/** @type {any} */ (d).function.name, a);
  const tak = { ok: false, teks: 'Alat tidak dikenal.', ringkas: 'Alat tidak dikenal' };
  return {
    definisi: daftar.flatMap((a) => a.definisi),
    perluIzin: (nama, argumen) => pemilik.get(nama)?.perluIzin(nama, argumen) ?? false,
    rencana: (nama, argumen) => pemilik.get(nama)?.rencana(nama, argumen) ?? { ok: false, hasil: tak },
    ringkasPanggilan: (nama, argumen) => pemilik.get(nama)?.ringkasPanggilan(nama, argumen) ?? `Memanggil ${String(nama).slice(0, 40)}`,
    jalankan: (nama, argumen, sinyal, kabar) => pemilik.get(nama)?.jalankan(nama, argumen, sinyal, kabar) ?? tak,
  };
}
