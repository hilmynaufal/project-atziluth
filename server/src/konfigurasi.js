// Konfigurasi bersama server dan CLI.
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dariAkar = (/** @type {string} */ jalur) => fileURLToPath(new URL(`../../${jalur}`, import.meta.url));

// Muat .env di akar proyek bila ada. Variabel lingkungan yang sudah ada tidak ditimpa.
try { process.loadEnvFile(dariAkar('.env')); }
catch (e) { if (/** @type {any} */ (e)?.code !== 'ENOENT') throw e; }

export const HOST = '127.0.0.1'; // Jangan diubah ke 0.0.0.0. Akses dari HP lewat `tailscale serve`.
export const PORT = Number.parseInt(process.env.ATZILUTH_PORT ?? '4747', 10);
// Bawaan: <akar proyek>/data/atziluth.db, tidak bergantung pada folder tempat npm dijalankan.
export const BERKAS_DB = resolve(process.env.ATZILUTH_DB ?? dariAkar('data/atziluth.db'));
// Origin tambahan yang boleh (pisahkan dengan koma), mis. https://laptop.tailnet.ts.net
export const ASAL_DIIZINKAN = (process.env.ATZILUTH_ASAL ?? '').split(',').map((s) => s.trim()).filter(Boolean);

// LLM (OpenRouter). Tidak ada model bawaan: model dan harganya berubah-ubah, jadi dipilih sendiri.
export const OPENROUTER_API_KEY = (process.env.OPENROUTER_API_KEY ?? '').trim();
export const MODEL = (process.env.ATZILUTH_MODEL ?? '').trim();
// Batas token keluaran per panggilan model. Menyusun halaman dashboard (HTML + JS di dalam satu tool call) butuh ruang
// beberapa ribu token; ini batas atas, bukan pemakaian. Batas waktu ikut diperpanjang untuk balasan panjang.
export const MAKS_TOKEN = Math.min(32_000, Math.max(256, Number.parseInt(process.env.ATZILUTH_MAKS_TOKEN ?? '8192', 10) || 8192));
export const LLM_TIMEOUT_MS = Math.min(600_000, Math.max(10_000, Number.parseInt(process.env.ATZILUTH_LLM_TIMEOUT_MS ?? '180000', 10) || 180_000));
// Opsional: alamat dasar lain (proksi, atau server tiruan saat uji). Kosong = OpenRouter resmi.
export const OPENROUTER_BASE_URL = (process.env.OPENROUTER_BASE_URL ?? '').trim() || undefined;
// Folder kerja: satu-satunya tempat Atziluth boleh membaca berkas. Bawaan: ~/ruang-atziluth (dibuat bila belum ada).
// ATZILUTH_RUANG= (kosong) mematikan alat berkas; Atziluth lalu hanya bercakap.
const ruangMentah = process.env.ATZILUTH_RUANG;
// Subjek VAPID untuk layanan push (mailto: atau https:). Bukan data pribadi; bawaannya alamat contoh.
export const PUSH_KONTAK = (process.env.ATZILUTH_PUSH_KONTAK ?? '').trim() || undefined;
// ATZILUTH_TULIS=tidak mematikan penulisan berkas (alat baca tetap aktif). Menulis selalu butuh persetujuan dari HP.
// Kunci Brave Search API untuk alat cari_web milik Beriah. Kosong = Beriah tanpa pencarian (hanya baca alamat).
export const BRAVE_API_KEY = (process.env.BRAVE_API_KEY ?? '').trim();
export const BERKAS_PERSONA_BERIAH = resolve(process.env.ATZILUTH_PERSONA_BERIAH ?? dariAkar('persona/beriah.md'));
// Assiah (pelaksana): browser terisolasi. ATZILUTH_BROWSER = jalur Edge/Chrome (kosong = cari otomatis),
// ATZILUTH_BROWSER_TAMPAK=ya menampilkan jendela browser, ATZILUTH_VISION=ya mengirim screenshot ke model
// (hanya bila model di ATZILUTH_MODEL mendukung gambar).
export const BROWSER_JALUR = (process.env.ATZILUTH_BROWSER ?? '').trim();
export const BROWSER_TAMPAK = /^(ya|1|true|on)$/i.test((process.env.ATZILUTH_BROWSER_TAMPAK ?? '').trim());
export const VISION = /^(ya|1|true|on)$/i.test((process.env.ATZILUTH_VISION ?? '').trim());
// Yetzirah (pembentuk) diajak bicara langsung dari HP (Y3): persona pengantar; pekerjaannya tetap claude -p.
export const BERKAS_PERSONA_YETZIRAH = resolve(process.env.ATZILUTH_PERSONA_YETZIRAH ?? dariAkar('persona/yetzirah.md'));
export const BERKAS_PERSONA_ASSIAH = resolve(process.env.ATZILUTH_PERSONA_ASSIAH ?? dariAkar('persona/assiah.md'));
export const FOLDER_TANGKAPAN = resolve(process.env.ATZILUTH_TANGKAPAN ?? join(dirname(BERKAS_DB), 'tangkapan'));
export const BOLEH_TULIS = !/^(tidak|0|false|off|mati)$/i.test((process.env.ATZILUTH_TULIS ?? '').trim());
export const RUANG_KERJA = ruangMentah === undefined ? join(homedir(), 'ruang-atziluth') : ruangMentah.trim() === '' ? null : resolve(ruangMentah.trim());
// Folder hasil build PWA (`npm run bangun`). Bila belum ada, server hanya menyajikan API.
export const DIREKTORI_APP = resolve(process.env.ATZILUTH_APP ?? dariAkar('app/dist'));
export const BERKAS_PERSONA = resolve(process.env.ATZILUTH_PERSONA ?? dariAkar('persona/atziluth.md'));
// Integrasi PSE (docs/BRIEF-integrasi-pse-rakit.md). PSE_URL = alamat dasar Panel (mis. http://localhost:3100 untuk PSE
// dummy), PSE_TOKEN = token pribadi pse_prb_. Keduanya kosong = integrasi mati.
// ATZILUTH_PSE_ALAT = daftar putih nama alat dipisah koma; kosong = semua alat hanya-baca.
// ATZILUTH_DATA = dummy (bawaan) | asli. Dengan dummy, server yang tidak menyatakan X-Mode-Data: dummy ditolak.
// Selama model berjalan di penyedia pihak ketiga, biarkan dummy.
export const PSE_URL = (process.env.PSE_URL ?? '').trim().replace(/\/+$/, '');
export const PSE_TOKEN = (process.env.PSE_TOKEN ?? '').trim();
export const PSE_ALAT = (process.env.ATZILUTH_PSE_ALAT ?? '').split(',').map((s) => s.trim()).filter(Boolean);
export const MODE_DATA = /^asli$/i.test((process.env.ATZILUTH_DATA ?? '').trim()) ? 'asli' : 'dummy';
// Integrasi Rakit (F2). RAKIT_URL = alamat dasar Rakit (mis. http://localhost:3200 untuk Rakit dummy), RAKIT_TOKEN = token
// pribadi rkt_prb_. Keduanya kosong = mati. ATZILUTH_RAKIT_ALAT = daftar putih (kosong = semua alat hanya-baca).
// RAKIT_URL sekaligus menjadi satu-satunya asal lokal yang boleh dipresentasikan di layar laptop (lihat juga
// ATZILUTH_ASAL_INTERNAL di aplikasi layar laptop).
export const RAKIT_URL = (process.env.RAKIT_URL ?? '').trim().replace(/\/+$/, '');
export const RAKIT_TOKEN = (process.env.RAKIT_TOKEN ?? '').trim();
export const RAKIT_ALAT = (process.env.ATZILUTH_RAKIT_ALAT ?? '').split(',').map((s) => s.trim()).filter(Boolean);
// Yetzirah (docs/BRIEF-yetzirah.md): pekerja pembentuk dengan Claude Code headless. YETZIRAH=mati mematikannya;
// YETZIRAH_CLAUDE = jalur claude.exe (kosong = dicari otomatis), YETZIRAH_MODEL (bawaan sonnet), YETZIRAH_ANGGARAN_USD
// (bawaan 1) per pekerjaan, YETZIRAH_BATAS_MENIT (bawaan 15).
export const YETZIRAH_AKTIF = !/^(mati|tidak|0|false|off)$/i.test((process.env.YETZIRAH ?? '').trim());
export const YETZIRAH_MODEL = (process.env.YETZIRAH_MODEL ?? '').trim() || 'sonnet';
export const YETZIRAH_ANGGARAN_USD = Math.min(20, Math.max(0.1, Number.parseFloat(process.env.YETZIRAH_ANGGARAN_USD ?? '1') || 1));
export const YETZIRAH_BATAS_MENIT = Math.min(60, Math.max(1, Number.parseInt(process.env.YETZIRAH_BATAS_MENIT ?? '15', 10) || 15));
