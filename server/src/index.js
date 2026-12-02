// Titik masuk server. Hanya mendengarkan 127.0.0.1; akses dari HP lewat `tailscale serve`.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { buatAplikasi } from './aplikasi.js';
import { ASAL_DIIZINKAN, BERKAS_DB, HOST, PORT } from './konfigurasi.js';

mkdirSync(dirname(BERKAS_DB), { recursive: true });

const server = await buatAplikasi({ berkasDb: BERKAS_DB, asalDiizinkan: ASAL_DIIZINKAN });
await server.app.listen({ host: HOST, port: PORT });
console.log(`Atziluth server berjalan di http://${HOST}:${PORT} · DB: ${BERKAS_DB}`);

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
