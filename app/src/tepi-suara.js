// Suara halus untuk efek tepi layar (opsional, mati bawaan): empat nada pendek yang disintesis WebAudio, tanpa berkas.
// Pelan (volume kecil) dan hanya pada perpindahan penting: mulai bekerja, butuh izin, selesai, galat.

/** @typedef {'mulai' | 'izin' | 'selesai' | 'galat'} Nada */

/** Urutan nada: [frekuensi Hz, mulai (detik), lama (detik), gelombang]. */
export const POLA = /** @type {Record<Nada, [number, number, number, OscillatorType][]>} */ ({
  mulai: [[660, 0, 0.09, 'sine']],
  izin: [[880, 0, 0.11, 'sine'], [1175, 0.13, 0.14, 'sine']],
  selesai: [[523, 0, 0.11, 'sine'], [659, 0.11, 0.11, 'sine'], [784, 0.22, 0.2, 'sine']],
  galat: [[247, 0, 0.14, 'triangle'], [185, 0.15, 0.2, 'triangle']],
});
const VOLUME = 0.05;

export function buatSuara() {
  /** @type {AudioContext | null} */ let ctx = null;
  let nyala = false;
  return {
    /** @param {boolean} b */
    nyalakan(b) { nyala = b; },
    /** @param {Nada | null} nama */
    main(nama) {
      if (!nyala || !nama) return;
      try {
        ctx ??= new AudioContext();
        const c = ctx;
        if (c.state === 'suspended') void c.resume();
        const t0 = c.currentTime + 0.02;
        for (const [f, mulai, lama, jenis] of POLA[nama]) {
          const o = c.createOscillator(), g = c.createGain();
          o.type = jenis; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t0 + mulai);
          g.gain.exponentialRampToValueAtTime(VOLUME, t0 + mulai + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + mulai + lama);
          o.connect(g).connect(c.destination);
          o.start(t0 + mulai); o.stop(t0 + mulai + lama + 0.02);
        }
      } catch { /* tanpa audio: efek visual tetap jalan */ }
    },
  };
}
