// Efek tepi layar laptop: dari keadaan agen menjadi satu keadaan visual dan warna cahayanya (tanpa DOM, bisa diuji di Node).
import { turunkanPose } from '@atziluth/bersama/reducer';
import { TOKOH } from '@atziluth/bersama/maskot';

export const WARNA_IZIN = '#f5c542';
export const WARNA_SELESAI = '#3fcb84';
export const WARNA_GALAT = '#f0605d';

/** @typedef {'siaga' | 'berpikir' | 'alat' | 'izin' | 'selesai' | 'galat'} KeadaanTepi */

/**
 * @param {import('@atziluth/bersama/reducer').Keadaan} keadaan
 * @param {number} sekarang
 * @param {boolean} terhubung  putus dari server: tidak ada efek (keadaan terakhir bisa basi)
 * @returns {{ kead: KeadaanTepi, warna: string, asisten: string }}
 */
export function keadaanTepi(keadaan, sekarang, terhubung) {
  // Selama Yetzirah bekerja di Rakit (ada sinyal kerja pada tugas ini), cahaya berwarna Yetzirah walau tugasnya milik asisten lain.
  const asisten = keadaan.kerja.length ? 'yet' : keadaan.tugas?.asisten && Object.hasOwn(TOKOH, keadaan.tugas.asisten) ? keadaan.tugas.asisten : 'atz';
  const aksen = TOKOH[/** @type {keyof typeof TOKOH} */ (asisten)].aksen;
  if (!terhubung) return { kead: 'siaga', warna: aksen, asisten };
  const pose = turunkanPose(keadaan, sekarang);
  if (pose === 'galat') return { kead: 'galat', warna: WARNA_GALAT, asisten };
  if (pose === 'selesai') return { kead: 'selesai', warna: WARNA_SELESAI, asisten };
  if (pose === 'menunggu') return { kead: 'izin', warna: WARNA_IZIN, asisten };
  if (pose === 'membaca' || pose === 'mengetik') return { kead: 'alat', warna: aksen, asisten };
  if (pose === 'berpikir') return { kead: 'berpikir', warna: aksen, asisten };
  return { kead: 'siaga', warna: aksen, asisten };
}
