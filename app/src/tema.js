// Tema tampilan aplikasi HP: 'standar' (hijau-oranye bawaan) atau 'chibi' (krem, biru, dan emas seperti karakter chibi).
// Dipilih per perangkat dan disimpan di localStorage; dipasang sebagai data-tema di <html> supaya tema-chibi.css menimpa variabel warna.
import { useEffect, useState } from 'preact/hooks';

export const KUNCI_TEMA = 'atz.tema';
const PERISTIWA_TEMA = 'atz-tema';

/** Warna bilah alamat browser per tema dan mode terang atau gelap (meta theme-color). */
export const WARNA_BILAH = /** @type {const} */ ({
  standar: { terang: '#f3f6f1', gelap: '#0c120f' },
  chibi: { terang: '#f1e9d6', gelap: '#12151c' },
});

/** @typedef {'standar' | 'chibi'} Tema */

/** Nilai tersimpan -> tema yang sah (yang tak dikenal jatuh ke standar). @param {unknown} v @returns {Tema} */
export const temaDari = (v) => (v === 'chibi' ? 'chibi' : 'standar');

/** @returns {Tema} */
export function ambilTema() {
  try { return temaDari(globalThis.localStorage?.getItem(KUNCI_TEMA)); } catch { return 'standar'; }
}

/** Memasang tema ke dokumen: atribut data-tema dan warna bilah browser. @param {Tema} tema */
export function terapkanTema(tema) {
  const doc = globalThis.document;
  if (!doc) return;
  if (tema === 'standar') doc.documentElement.removeAttribute('data-tema'); else doc.documentElement.setAttribute('data-tema', tema);
  for (const m of doc.querySelectorAll('meta[name="theme-color"]')) {
    const gelap = (m.getAttribute('media') ?? '').includes('dark');
    m.setAttribute('content', WARNA_BILAH[tema][gelap ? 'gelap' : 'terang']);
  }
}

/** @param {Tema} tema */
export function aturTema(tema) {
  try { globalThis.localStorage?.setItem(KUNCI_TEMA, tema); } catch { /* penyimpanan dinonaktifkan */ }
  terapkanTema(tema);
  globalThis.dispatchEvent?.(new CustomEvent(PERISTIWA_TEMA));
}

/** Tema terpilih; ikut berubah bila diganti di tab lain. */
export function useTema() {
  const [t, setT] = useState(ambilTema);
  useEffect(() => {
    const segar = () => { const b = ambilTema(); terapkanTema(b); setT(b); };
    globalThis.addEventListener?.(PERISTIWA_TEMA, segar);
    globalThis.addEventListener?.('storage', segar);
    return () => { globalThis.removeEventListener?.(PERISTIWA_TEMA, segar); globalThis.removeEventListener?.('storage', segar); };
  }, []);
  return t;
}
