// Aturan keamanan jendela presentasi alamat web (tanpa Electron, jadi bisa diuji).
// Halaman web di jendela ini TIDAK BOLEH menyentuh token, server Atziluth, atau jaringan lokal.
import net from 'node:net';

/** Nama tombol dari server -> kode tombol Electron untuk sendInputEvent. */
export const KODE_TOMBOL = /** @type {Record<string, string>} */ ({
  ArrowRight: 'Right', ArrowLeft: 'Left', ArrowUp: 'Up', ArrowDown: 'Down', PageDown: 'PageDown', PageUp: 'PageUp', Home: 'Home', End: 'End', Space: 'Space',
});

/** @param {string} ip */
function alamatPribadi(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const k = ip.toLowerCase();
    if (k === '::' || k === '::1') return true;
    if (k.startsWith('::ffff:')) return alamatPribadi(k.slice(7));
    return /^f[cd]/.test(k) || /^fe[89ab]/.test(k) || k.startsWith('ff');
  }
  return false;
}

/** Host yang mengarah ke mesin sendiri atau jaringan lokal. @param {string} host */
export function hostLokal(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan') || h.endsWith('.home.arpa') || h.endsWith('.ts.net')) return true;
  if (net.isIP(h)) return alamatPribadi(h);
  return !h.includes('.');
}

/** Alamat yang boleh dibuka sebagai presentasi: https publik tanpa kredensial dan port aneh. @param {unknown} masukan @returns {URL | null} */
export function urlPresentasiSah(masukan) {
  if (typeof masukan !== 'string' || masukan.length > 2000 || /[\u0000-\u001f\s]/.test(masukan)) return null;
  let u; try { u = new URL(masukan); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || hostLokal(u.hostname)) return null;
  return u;
}

const tanpaWww = (/** @type {string} */ h) => h.toLowerCase().replace(/^www\./, '');

/** Navigasi tingkat atas hanya ke host yang sama atau subdomainnya (www diabaikan). */
export function sekeluarga(/** @type {string} */ hostAwal, /** @type {string} */ hostTujuan) {
  const a = tanpaWww(hostAwal), t = tanpaWww(hostTujuan);
  return t === a || t.endsWith('.' + a);
}

/** Permintaan jaringan dari halaman presentasi yang harus dibatalkan: skema selain https/wss/data/blob dan tujuan lokal. */
export function blokirPermintaan(/** @type {string} */ alamat) {
  let u; try { u = new URL(alamat); } catch { return true; }
  if (u.protocol === 'data:' || u.protocol === 'blob:') return false;
  if (u.protocol !== 'https:' && u.protocol !== 'wss:') return true;
  return hostLokal(u.hostname);
}

/**
 * Memeriksa satu perintah penunjuk dari overlay (yang menerimanya dari server). Angka di luar batas atau bentuk aneh ditolak.
 * @param {unknown} d
 * @returns {{ aksi: 'gerak', dx: number, dy: number } | { aksi: 'klik', ganda: boolean } | { aksi: 'gulir', dy: number } | null}
 */
export function periksaPenunjuk(d) {
  const o = /** @type {any} */ (d);
  if (!o || typeof o !== 'object') return null;
  if (o.aksi === 'gerak') return Number.isFinite(o.dx) && Number.isFinite(o.dy) && Math.abs(o.dx) <= 1 && Math.abs(o.dy) <= 1 ? { aksi: 'gerak', dx: o.dx, dy: o.dy } : null;
  if (o.aksi === 'klik') return { aksi: 'klik', ganda: o.ganda === true };
  if (o.aksi === 'gulir') return Number.isFinite(o.dy) && Math.abs(o.dy) <= 1000 ? { aksi: 'gulir', dy: Math.round(o.dy) } : null;
  return null;
}

/** Menggeser posisi penunjuk (pecahan 0..1 dari lebar dan tinggi layar) dan menjaganya di dalam layar. @param {{ x: number, y: number }} p */
export function geserPenunjuk(p, /** @type {number} */ dx, /** @type {number} */ dy) {
  const jepit = (/** @type {number} */ v) => Math.min(1, Math.max(0, v));
  return { x: jepit(p.x + dx), y: jepit(p.y + dy) };
}
