// Pelaksana langkah alat pada halaman presentasi (alamat web) di jendela terkunci. HANYA melaksanakan: semua penilaian
// (kolom sensitif, tombol berisiko, izin) dilakukan server sebelum perintah sampai ke sini. Di sini tersisa pemeriksaan bentuk
// dan pemastian elemen benar-benar ada, terlihat, dan tidak tertutup. Memakai input sungguhan (mouse dan teks) lewat Electron,
// bukan memanggil handler halaman. Hanya butuh `wc` dengan executeJavaScript, sendInputEvent, insertText, focus, getURL.
import { pindaiElemen } from '@atziluth/bersama/halaman';

const POLA_REF = /^e\d{1,3}$/;
const MAKS_ELEMEN = 60;
const MAKS_KETIK = 500;

const galat = (/** @type {string} */ g) => ({ ok: /** @type {const} */ (false), galat: g });
const tidur = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** Mencari elemen bertanda ref, menggulirnya ke tengah, dan memastikan terlihat dan tidak tertutup. @param {string} ref */
const skripCari = (ref) => `(() => {
  const semua = document.querySelectorAll('[data-atz-ref="${ref}"]');
  if (semua.length !== 1) return { galat: 'Elemen itu sudah tidak ada. Panggil baca_layar lagi.' };
  const el = semua[0];
  if (el.disabled) return { galat: 'Elemen itu nonaktif.' };
  if (el.type === 'password') return { galat: 'Kolom sandi tidak boleh diisi.' };
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
  const atas = document.elementFromPoint(x, y);
  if (!atas || !(el === atas || el.contains(atas) || atas.contains(el))) return { galat: 'Elemen itu tertutup elemen lain atau di luar layar.' };
  return { x, y };
})()`;

const skripFokus = (/** @type {string} */ ref) => `(() => {
  const el = document.querySelector('[data-atz-ref="${ref}"]');
  if (!el || el.type === 'password') return false;
  el.focus();
  try {
    if (typeof el.select === 'function' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) el.select();
    else if (el.isContentEditable) { const g = window.getSelection(); const rg = document.createRange(); rg.selectNodeContents(el); g.removeAllRanges(); g.addRange(rg); }
  } catch { /* beberapa jenis input tidak bisa select(); teks tetap diketik di posisi kursor */ }
  return document.activeElement === el;
})()`;

/**
 * @param {{ executeJavaScript: (s: string) => Promise<any>, sendInputEvent: (e: any) => void, insertText: (t: string) => Promise<void> | void, focus: () => void, getURL: () => string }} wc
 * @param {unknown} perintah
 * @param {{ jeda?: number }} [opsi]
 * @returns {Promise<{ ok: true, data: any } | { ok: false, galat: string }>}
 */
export async function jalankanAlat(wc, perintah, { jeda = 350 } = {}) {
  const p = /** @type {any} */ (perintah);
  if (!p || typeof p !== 'object') return galat('Perintah tidak sah.');
  try {
    if (p.aksi === 'baca') {
      const h = await wc.executeJavaScript(`(${pindaiElemen.toString()})(${MAKS_ELEMEN})`);
      return { ok: true, data: { ...h, url: wc.getURL() } };
    }
    if (p.aksi === 'gulir') {
      const arah = p.arah === 'atas' ? -1 : 1;
      const jumlah = Number.isInteger(p.jumlah) ? Math.min(Math.max(p.jumlah, 1), 10) : 1;
      const h = await wc.executeJavaScript(`(() => { window.scrollBy({ top: ${arah} * Math.round(window.innerHeight * 0.85) * ${jumlah}, behavior: 'instant' }); return { y: Math.round(window.scrollY), tinggi: Math.round(document.documentElement.scrollHeight), vh: window.innerHeight }; })()`);
      await tidur(Math.min(jeda, 200));
      return { ok: true, data: h };
    }
    if (p.aksi === 'klik' || p.aksi === 'ketik') {
      if (!POLA_REF.test(String(p.ref))) return galat('Referensi tidak sah.');
      const c = await wc.executeJavaScript(skripCari(String(p.ref)));
      if (!c || c.galat) return galat(String(c?.galat ?? 'Elemen tidak ditemukan.'));
      wc.focus();
      if (p.aksi === 'klik') {
        wc.sendInputEvent({ type: 'mouseMove', x: c.x, y: c.y });
        wc.sendInputEvent({ type: 'mouseDown', x: c.x, y: c.y, button: 'left', clickCount: 1 });
        wc.sendInputEvent({ type: 'mouseUp', x: c.x, y: c.y, button: 'left', clickCount: 1 });
      } else {
        const teks = String(p.teks ?? '').replace(/\p{Cc}/gu, ' ');
        if (teks.length > MAKS_KETIK) return galat('Teks terlalu panjang.');
        if (!(await wc.executeJavaScript(skripFokus(String(p.ref))))) return galat('Kolom itu tidak bisa difokuskan.');
        if (teks) await wc.insertText(teks);
        else { wc.sendInputEvent({ type: 'keyDown', keyCode: 'Backspace' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Backspace' }); }
      }
      await tidur(jeda);
      return { ok: true, data: { url: wc.getURL(), titik: { x: c.x, y: c.y } } };
    }
    return galat('Aksi tidak dikenal.');
  } catch { return galat('Langkah gagal dijalankan di halaman.'); }
}
