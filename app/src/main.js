import { h, render } from 'preact';
import { buatKlien } from './klien.js';
import { App } from './ui.js';
import './gaya.css';
import './tema-chibi.css';
import { ambilTema, terapkanTema } from './tema.js';

terapkanTema(ambilTema());

const simpan = {
  get: (/** @type {string} */ k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (/** @type {string} */ k, /** @type {string} */ v) => { try { localStorage.setItem(k, v); } catch { /* penyimpanan dinonaktifkan */ } },
  remove: (/** @type {string} */ k) => { try { localStorage.removeItem(k); } catch { /* */ } },
};

const klien = buatKlien({ simpan });
klien.mulai();
render(h(App, { klien }), /** @type {HTMLElement} */ (document.getElementById('akar')));

// Service worker hanya di build produksi (butuh HTTPS atau localhost).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* PWA tetap jalan tanpa cache */ }); });
}
