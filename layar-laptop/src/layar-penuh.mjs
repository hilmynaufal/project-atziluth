// Mendeteksi aplikasi layar penuh (film, presentasi, permainan) supaya efek tepi layar mengalah (jeda otomatis).
// Windows: satu proses PowerShell kecil yang menanyakan SHQueryUserNotificationState tiap beberapa detik dan hanya
// mencetak saat nilainya berubah. Sistem lain: tidak mendeteksi apa pun (efek tetap jalan; ada pintasan darurat).
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

/**
 * Nilai QUERY_USER_NOTIFICATION_STATE yang berarti layar sedang dipakai penuh oleh sesuatu:
 * 2 = aplikasi layar penuh (video, slideshow), 3 = permainan Direct3D layar penuh, 4 = mode presentasi.
 * (1 = layar terkunci atau screensaver, 5 = normal, 6 = jam tenang, 7 = aplikasi Store.)
 * @param {number} kode
 */
export const layarDipakaiPenuh = (kode) => kode === 2 || kode === 3 || kode === 4;

const SKRIP = (/** @type {number} */ jedaMs) => `
Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public static class Q { [DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int s); }'
$terakhir = -1
while ($true) {
  $s = 0
  [void][Q]::SHQueryUserNotificationState([ref]$s)
  if ($s -ne $terakhir) { $terakhir = $s; [Console]::Out.WriteLine($s); [Console]::Out.Flush() }
  Start-Sleep -Milliseconds ${Math.max(500, Math.round(jedaMs))}
}`;

/**
 * Memantau layar penuh. `padaUbah(true)` saat sesuatu mengambil layar penuh, `padaUbah(false)` saat selesai atau pemantau berhenti.
 * @param {object} o
 * @param {(penuh: boolean) => void} o.padaUbah
 * @param {number} [o.jedaMs]
 * @param {string} [o.platform]
 * @param {typeof spawn} [o.mulaiProses]
 * @returns {{ henti: () => void, aktif: boolean }}
 */
export function pantauLayarPenuh({ padaUbah, jedaMs = 2000, platform = process.platform, mulaiProses = spawn }) {
  if (platform !== 'win32') return { henti() {}, aktif: false };
  let penuh = false;
  let berhenti = false;
  const atur = (/** @type {boolean} */ nilai) => { if (nilai !== penuh) { penuh = nilai; padaUbah(nilai); } };
  const proses = mulaiProses('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SKRIP(jedaMs), 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  const baris = createInterface({ input: /** @type {NodeJS.ReadableStream} */ (proses.stdout) });
  baris.on('line', (b) => { const n = Number.parseInt(b.trim(), 10); if (Number.isFinite(n)) atur(layarDipakaiPenuh(n)); });
  // Proses mati atau gagal jalan: jangan menahan efek selamanya.
  proses.on('error', () => atur(false));
  proses.on('exit', () => { if (!berhenti) atur(false); });
  return {
    get aktif() { return !berhenti; },
    henti() { berhenti = true; atur(false); baris.close(); try { proses.kill(); } catch { /* sudah mati */ } },
  };
}
