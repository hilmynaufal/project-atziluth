// Penyimpanan token untuk klien desktop: token datang dari preload Electron (window.atzOverlay),
// di peramban biasa memakai localStorage.
const KUNCI = 'atz.token';

/** @returns {import('./klien.js').Simpanan} */
export function buatSimpanan() {
  const dariPreload = /** @type {any} */ (globalThis).atzOverlay?.token;
  const lokal = (() => { try { return globalThis.localStorage; } catch { return null; } })();
  return {
    get: (k) => (k === KUNCI && dariPreload) ? String(dariPreload) : (lokal?.getItem(k) ?? null),
    set: (k, v) => { try { lokal?.setItem(k, v); } catch { /* diabaikan */ } },
    remove: (k) => { try { lokal?.removeItem(k); } catch { /* diabaikan */ } },
  };
}
