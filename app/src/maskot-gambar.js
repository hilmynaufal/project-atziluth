// Maskot gambar beranimasi (PERCOBAAN; keempat asisten memakai karakter yang sama). Gaya ketiga, chibi piksel, ada di maskot-chibi.js. Aset dari docs/maskot (olah-klip.py lalu ekspor-app.py) ada di
// /maskot/<tokoh>/: tiap pose punya potongan masuk (diam -> pose), ulang (bertahan, diputar terus), dan keluar (pose -> diam);
// idle hanya punya ulang. Gaya maskot (piksel atau gambar) dipilih per perangkat dan tersimpan di localStorage.
import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import htm from 'htm';

const html = htm.bind(h);

export const KUNCI_GAYA = 'atz.gayaMaskot';
const PERISTIWA_GAYA = 'atz:gaya-maskot';

/** @typedef {'piksel' | 'gambar' | 'chibi'} Gaya */

/** Nilai tak dikenal jatuh ke 'piksel' (bawaan). @param {unknown} v @returns {Gaya} */
export const gayaDari = (v) => (v === 'gambar' || v === 'chibi' ? v : 'piksel');

/** @returns {Gaya} */
export function ambilGaya() {
  try { return gayaDari(globalThis.localStorage?.getItem(KUNCI_GAYA)); } catch { return 'piksel'; }
}

/** @param {Gaya} g */
export function aturGaya(g) {
  try { globalThis.localStorage?.setItem(KUNCI_GAYA, g); } catch { /* diabaikan */ }
  globalThis.dispatchEvent?.(new CustomEvent(PERISTIWA_GAYA));
}

/** Gaya maskot terpilih di perangkat ini; ikut berubah bila diganti di halaman lain atau tab lain. */
export function useGayaMaskot() {
  const [g, setG] = useState(ambilGaya);
  useEffect(() => {
    const segar = () => setG(ambilGaya());
    globalThis.addEventListener?.(PERISTIWA_GAYA, segar);
    globalThis.addEventListener?.('storage', segar);
    return () => { globalThis.removeEventListener?.(PERISTIWA_GAYA, segar); globalThis.removeEventListener?.('storage', segar); };
  }, []);
  return g;
}

// Pose aplikasi yang belum punya klip memakai pose terdekat yang sudah ada.
const PENGGANTI = /** @type {Record<string, string>} */ ({ diam: 'idle', mengetik: 'berpikir', menunggu: 'idle', menyusun: 'berpikir', mendengar: 'idle', galat: 'idle', selesai: 'idle' });

/**
 * Pose aplikasi -> pose aset yang tersedia.
 * @param {string} pose
 * @param {Record<string, unknown>} tersedia  manifest.pose
 */
export function poseAset(pose, tersedia) {
  if (pose !== 'idle' && pose in tersedia) return pose;
  const g = PENGGANTI[pose] ?? 'idle';
  return g in tersedia ? g : 'idle';
}

/**
 * @typedef {{ durasiBingkai: number, pose: Record<string, { masuk?: number, ulang: number, keluar?: number }> }} Manifest
 */

/**
 * Mesin pergantian pose. Tanpa DOM: `putar(kunci)` dipanggil setiap potongan animasi harus mulai dari awal
 * (kunci seperti 'idle-ulang', 'berpikir-masuk'). Aturan supaya tidak meloncat:
 * - dari idle, pose baru menunggu putaran idle kembali ke bingkai pertama (sama dengan awal klip pose);
 * - dari pose, keluar menunggu akhir putaran ulang (bingkai mapan, sama dengan akhir potongan masuk);
 * - masuk dan keluar selalu dituntaskan; target yang berubah di tengahnya ditangani sesudahnya.
 * @param {{ manifest: Manifest, putar: (kunci: string) => void, sekarang?: () => number, tunda?: (fn: () => void, ms: number) => any, batal?: (id: any) => void }} o
 */
export function buatMesin({ manifest, putar, sekarang = () => performance.now(), tunda = (fn, ms) => setTimeout(fn, ms), batal = (id) => clearTimeout(id) }) {
  const P = manifest.pose;
  const ms = (/** @type {number} */ n) => n * manifest.durasiBingkai;
  /** @type {'idle' | 'masuk' | 'ulang' | 'keluar'} */ let keadaan = 'idle';
  let aktif = 'idle', target = 'idle', mulai = 0, mati = false;
  /** @type {any} */ let pewaktu = null;

  const sisaPutaran = (/** @type {number} */ n) => { const putaran = ms(n); return putaran - ((sekarang() - mulai) % putaran); };
  const fase = (/** @type {typeof keadaan} */ k, /** @type {string} */ kunci) => { keadaan = k; mulai = sekarang(); putar(kunci); };
  const jadwal = (/** @type {number} */ t, /** @type {() => void} */ fn) => { if (pewaktu !== null) batal(pewaktu); pewaktu = tunda(() => { pewaktu = null; if (!mati) fn(); }, t); };

  function keIdle() { aktif = 'idle'; fase('idle', 'idle-ulang'); lanjut(); }
  function masuk(/** @type {string} */ p) {
    aktif = p; fase('masuk', p + '-masuk');
    jadwal(ms(P[p].masuk ?? 0), () => { fase('ulang', p + '-ulang'); lanjut(); });
  }
  function keluar() {
    const p = aktif; fase('keluar', p + '-keluar');
    jadwal(ms(P[p].keluar ?? 0), () => (target !== 'idle' ? masuk(target) : keIdle()));
  }
  function lanjut() {
    if (pewaktu !== null) { batal(pewaktu); pewaktu = null; }
    if (keadaan === 'idle' && target !== 'idle') jadwal(sisaPutaran(P.idle.ulang), () => masuk(target));
    else if (keadaan === 'ulang' && target !== aktif) jadwal(sisaPutaran(P[aktif].ulang), keluar);
  }

  return {
    mulai: keIdle,
    /** @param {string} p pose aset tujuan */
    tuju(p) { target = p in P ? p : 'idle'; if (keadaan === 'idle' || keadaan === 'ulang') lanjut(); },
    get keadaan() { return keadaan; },
    get aktif() { return aktif; },
    henti() { mati = true; if (pewaktu !== null) batal(pewaktu); pewaktu = null; },
  };
}

/** Aset dimuat sekali per tokoh lalu disimpan sebagai blob; tiap pemutaran memakai URL blob baru supaya animasi mulai dari awal. */
const cacheAset = /** @type {Map<string, Promise<{ manifest: Manifest, blob: Record<string, Blob> }>>} */ (new Map());
function muatAset(/** @type {string} */ basis) {
  let p = cacheAset.get(basis);
  if (!p) {
    p = (async () => {
      const r = await fetch(basis + 'manifest.json');
      if (!r.ok) throw new Error('manifest ' + r.status);
      const manifest = /** @type {Manifest} */ (await r.json());
      /** @type {Record<string, Blob>} */ const blob = {};
      await Promise.all(Object.entries(manifest.pose).flatMap(([pose, bagian]) => Object.keys(bagian).map(async (b) => {
        const a = await fetch(`${basis}${pose}-${b}.webp`);
        if (!a.ok) throw new Error(`${pose}-${b} ${a.status}`);
        blob[`${pose}-${b}`] = await a.blob();
      })));
      return { manifest, blob };
    })();
    p.catch(() => cacheAset.delete(basis)); // gagal: coba lagi lain kali
    cacheAset.set(basis, p);
  }
  return p;
}

const kurangGerak = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Maskot gambar. Sebelum aset termuat (atau bila gerak dikurangi, atau aset gagal dimuat) yang tampil gambar diam.
 * @param {{ pose: string, kelas?: string, label: string, tokoh?: string }} p
 */
export function MaskotGambar({ pose, kelas = '', label, tokoh = 'atz' }) {
  const basis = `/maskot/${tokoh}/`;
  const [url, setUrl] = useState(basis + 'diam.webp');
  const mesin = useRef(/** @type {{ m: ReturnType<typeof buatMesin>, manifest: Manifest } | null} */ (null));
  const poseKini = useRef(pose);
  poseKini.current = pose;
  const gerak = !kurangGerak();

  useEffect(() => {
    if (!gerak) return undefined;
    let hidup = true;
    /** @type {string | null} */ let lama = null;
    muatAset(basis).then(({ manifest, blob }) => {
      if (!hidup) return;
      const m = buatMesin({
        manifest,
        putar: (kunci) => {
          const b = blob[kunci]; if (!b) return;
          const u = URL.createObjectURL(b);
          setUrl(u);
          const l = lama; lama = u;
          if (l) setTimeout(() => URL.revokeObjectURL(l), 1000); // beri waktu gambar baru terpasang dulu
        },
      });
      mesin.current = { m, manifest };
      m.mulai();
      m.tuju(poseAset(poseKini.current, manifest.pose));
    }).catch(() => { /* tetap gambar diam */ });
    return () => { hidup = false; mesin.current?.m.henti(); mesin.current = null; if (lama) URL.revokeObjectURL(lama); };
  }, [basis, gerak]);

  useEffect(() => { const c = mesin.current; if (c) c.m.tuju(poseAset(pose, c.manifest.pose)); }, [pose]);

  return html`<img class=${'maskot-gambar ' + kelas} src=${url} alt=${label} draggable="false" />`;
}
