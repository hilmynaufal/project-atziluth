// Konfigurasi bersama server dan CLI.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOST = '127.0.0.1'; // Jangan diubah ke 0.0.0.0. Akses dari HP lewat `tailscale serve`.
export const PORT = Number.parseInt(process.env.ATZILUTH_PORT ?? '4747', 10);
// Bawaan: <akar proyek>/data/atziluth.db, tidak bergantung pada folder tempat npm dijalankan.
export const BERKAS_DB = resolve(process.env.ATZILUTH_DB ?? fileURLToPath(new URL('../../data/atziluth.db', import.meta.url)));
// Origin tambahan yang boleh (pisahkan dengan koma), mis. https://laptop.tailnet.ts.net
export const ASAL_DIIZINKAN = (process.env.ATZILUTH_ASAL ?? '').split(',').map((s) => s.trim()).filter(Boolean);
