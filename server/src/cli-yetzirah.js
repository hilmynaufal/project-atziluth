// Diagnosa Yetzirah dari terminal: menerbitkan token pekerja untuk satu proyek Rakit, menjalankan runner yang sama
// dengan server (claude -p terkunci), menampilkan alat yang dilaporkan system/init dan hasil akhirnya, lalu mencabut token.
//   npm run yetzirah -w server -- <id-proyek> ["tugas"]
// Token tidak pernah dicetak. Memakai RAKIT_URL dan RAKIT_TOKEN dari .env seperti server.
import { buatYetzirah, cariClaude } from './yetzirah.js';
import { RAKIT_TOKEN, RAKIT_URL, YETZIRAH_ANGGARAN_USD, YETZIRAH_MODEL } from './konfigurasi.js';

const [idTeks, tugasArg] = process.argv.slice(2);
const proyek = Number(idTeks);
if (!Number.isInteger(proyek) || proyek <= 0) { console.error('Pakai: npm run yetzirah -w server -- <id-proyek> ["tugas"]'); process.exit(1); }
if (!RAKIT_URL || !RAKIT_TOKEN) { console.error('RAKIT_URL/RAKIT_TOKEN kosong di .env.'); process.exit(1); }
const jalur = cariClaude();
console.log(`claude: ${jalur ?? '(tidak ditemukan)'}`);

const auth = { Authorization: `Bearer ${RAKIT_TOKEN}` };
const r = await fetch(`${RAKIT_URL}/api/rakit/saya/proyek/${proyek}/pekerja`, { method: 'POST', headers: auth });
/** @type {any} */
const j = await r.json().catch(() => null);
if (!r.ok || !j?.data?.token) { console.error(`Token pekerja gagal: ${r.status} ${JSON.stringify(j)}`); process.exit(1); }
console.log(`token pekerja ${j.data.id} untuk proyek ${proyek} (mode data ${r.headers.get('x-mode-data')})`);

const y = buatYetzirah({ perintah: jalur ? [jalur] : undefined, model: YETZIRAH_MODEL, anggaranUsd: YETZIRAH_ANGGARAN_USD, diagnosa: (e) => console.log(`[init] model ${e.model}; alat: ${(e.tools ?? []).join(', ')}; mcp: ${JSON.stringify(e.mcp_servers)}`) });
try {
  const h = await y.jalankan({
    tugas: tugasArg ?? 'Panggil rakit_skema sekali, lalu selesai dan laporkan halaman yang ada sesuai skema JSON.',
    mcp: { url: j.data.mcp, token: j.data.token },
    padaLangkah: (l) => console.log(`[langkah] ${l}`),
  });
  console.log(h.ok ? `[hasil] ok, ${h.biayaUsd} USD, ${Math.round(h.durasiMs / 1000)} detik: ${JSON.stringify(h.hasil).slice(0, 600)}` : `[hasil] GAGAL: ${h.galat}`);
} finally {
  await fetch(`${RAKIT_URL}/api/rakit/saya/proyek/${proyek}/pekerja?token=${j.data.id}`, { method: 'DELETE', headers: auth }).catch(() => {});
  console.log('token pekerja dicabut');
}
