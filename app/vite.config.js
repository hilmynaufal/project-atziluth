// Mode pengembangan: Vite di :5173 meneruskan REST dan WebSocket ke server lokal di :4747,
// sehingga PWA dan API satu asal (tanpa CORS). Mode produksi: server menyajikan app/dist sendiri.
// Halaman: PWA (index.html), overlay maskot (overlay.html), efek tepi layar (tepi.html), dan presentasi, untuk klien Electron.
import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const SERVER = `http://127.0.0.1:${process.env.ATZILUTH_PORT ?? 4747}`;
const jalurApi = ['/pairing', '/tiket', '/peristiwa', '/perintah', '/tugas', '/berhenti-darurat', '/saya', '/kesehatan', '/privat', '/perangkat', '/presentasi', '/tangkapan'];

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      ...Object.fromEntries(jalurApi.map((j) => [j, { target: SERVER }])),
      '/ws': { target: SERVER, ws: true },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: { input: { index: resolve(import.meta.dirname, 'index.html'), overlay: resolve(import.meta.dirname, 'overlay.html'), tepi: resolve(import.meta.dirname, 'tepi.html'), presentasi: resolve(import.meta.dirname, 'layar-presentasi.html') } },
  },
});
