// Membaca status laptop untuk peristiwa `sistem.status`.
import os from 'node:os';
import { statfsSync } from 'node:fs';

let cpuSebelum = jumlahCpu();

function jumlahCpu() {
  let nganggur = 0, total = 0;
  for (const c of os.cpus()) { for (const v of Object.values(c.times)) total += v; nganggur += c.times.idle; }
  return { nganggur, total };
}

/** Pemakaian CPU (%) sejak pemanggilan sebelumnya. */
function bacaCpu() {
  const kini = jumlahCpu();
  const dTotal = kini.total - cpuSebelum.total, dNganggur = kini.nganggur - cpuSebelum.nganggur;
  cpuSebelum = kini;
  return dTotal > 0 ? Math.round((1 - dNganggur / dTotal) * 100) : 0;
}

/** @returns {{ cpu: number, ram: number, disk: number, baterai: number | null, daring: boolean }} */
export function bacaStatusLaptop() {
  const ram = Math.round((1 - os.freemem() / os.totalmem()) * 100);
  let disk = 0;
  try { const s = statfsSync(process.cwd()); disk = Math.round((1 - s.bavail / s.blocks) * 100); } catch { /* biarkan 0 */ }
  // Baterai belum dibaca: Node tidak punya API bawaan untuk ini. Menyusul sebagai tugas terpisah.
  return { cpu: bacaCpu(), ram, disk, baterai: null, daring: true };
}
