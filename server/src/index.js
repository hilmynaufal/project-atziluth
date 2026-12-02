// Titik masuk server. Tanpa autentikasi (T2), jadi hanya mendengarkan 127.0.0.1.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buatAplikasi } from './aplikasi.js';

const HOST = '127.0.0.1';
const PORT = Number.parseInt(process.env.ATZILUTH_PORT ?? '4747', 10);
// Bawaan: <akar proyek>/data/atziluth.db, tidak bergantung pada folder tempat npm dijalankan.
const berkasDb = resolve(process.env.ATZILUTH_DB ?? fileURLToPath(new URL('../../data/atziluth.db', import.meta.url)));
mkdirSync(dirname(berkasDb), { recursive: true });

const server = await buatAplikasi({ berkasDb });
await server.app.listen({ host: HOST, port: PORT });
console.log(`Atziluth server berjalan di http://${HOST}:${PORT} · DB: ${berkasDb}`);

for (const sinyal of ['SIGINT', 'SIGTERM']) {
  process.on(sinyal, async () => { await server.tutup(); process.exit(0); });
}
