// Mode pengembangan: Vite di :5173 meneruskan REST dan WebSocket ke server lokal di :4747,
// sehingga PWA dan API satu asal (tanpa CORS). Mode produksi: server menyajikan app/dist sendiri.
import { defineConfig } from 'vite';

const SERVER = `http://127.0.0.1:${process.env.ATZILUTH_PORT ?? 4747}`;
const jalurApi = ['/pairing', '/tiket', '/peristiwa', '/perintah', '/tugas', '/berhenti-darurat', '/saya', '/kesehatan', '/privat', '/perangkat'];

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      ...Object.fromEntries(jalurApi.map((j) => [j, { target: SERVER }])),
      '/ws': { target: SERVER, ws: true },
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
