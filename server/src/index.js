// Titik masuk server. Hanya mendengarkan 127.0.0.1; akses dari HP lewat `tailscale serve`.
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { buatAplikasi } from './aplikasi.js';
import { buatKlienOpenRouter } from './llm.js';
import { buatPemuatPersona } from './persona.js';
import { ASAL_DIIZINKAN, BERKAS_DB, BERKAS_PERSONA, DIREKTORI_APP, HOST, MODEL, OPENROUTER_API_KEY, OPENROUTER_BASE_URL, PORT } from './konfigurasi.js';

mkdirSync(dirname(BERKAS_DB), { recursive: true });

const kurang = [!OPENROUTER_API_KEY && 'OPENROUTER_API_KEY', !MODEL && 'ATZILUTH_MODEL'].filter(Boolean);
const llm = kurang.length ? null : buatKlienOpenRouter({ kunci: OPENROUTER_API_KEY, model: MODEL, baseUrl: OPENROUTER_BASE_URL });

const adaApp = existsSync(resolve(DIREKTORI_APP, 'index.html'));
const server = await buatAplikasi({ berkasDb: BERKAS_DB, asalDiizinkan: ASAL_DIIZINKAN, llm, ambilPersona: buatPemuatPersona(BERKAS_PERSONA), direktoriApp: adaApp ? DIREKTORI_APP : undefined });
await server.app.listen({ host: HOST, port: PORT });
console.log(`Atziluth server berjalan di http://${HOST}:${PORT} · DB: ${BERKAS_DB}`);
console.log(adaApp ? `Aplikasi HP: http://${HOST}:${PORT}/ (dari ${DIREKTORI_APP})` : 'Aplikasi HP belum dibangun (jalankan: npm run bangun). Hanya API yang aktif.');
if (adaApp && !ASAL_DIIZINKAN.length) console.log('Untuk akses dari HP, isi ATZILUTH_ASAL di .env dengan alamat HTTPS dari `tailscale serve` (mis. https://laptop.tailnet.ts.net).');
console.log(llm ? `LLM: OpenRouter · model ${MODEL}` : `LLM belum aktif (kurang: ${kurang.join(', ')}). Salin .env.example menjadi .env lalu isi. Perintah ke agen akan ditolak sampai itu beres.`);

// Pertama kali (belum ada perangkat dan belum ada kode berlaku): tampilkan kode pairing.
const { autentikasi } = server;
if (!autentikasi.adaPerangkatAktif() && !autentikasi.adaKodeAktif()) {
  const k = autentikasi.buatKode('kendali');
  console.log(`\nBelum ada perangkat terdaftar. Kode pairing (sekali pakai, berlaku 5 menit): ${k.kode}\n`);
} else if (!autentikasi.adaPerangkatAktif()) {
  console.log('\nBelum ada perangkat terdaftar. Buat kode baru: npm run perangkat -w server -- baru\n');
}

for (const sinyal of ['SIGINT', 'SIGTERM']) {
  process.on(sinyal, async () => { await server.tutup(); process.exit(0); });
}
