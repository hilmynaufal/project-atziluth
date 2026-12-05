// Menyusun layar-kerja.html (berkas tunggal) dari src/templat.html + src/entri.js memakai esbuild (bawaan: dari peminjaman-alat; env ESBUILD untuk lokasi lain).
// Jalankan: node docs/prototipe/bangun.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const aku = dirname(fileURLToPath(import.meta.url));
const { build } = createRequire(import.meta.url)(process.env.ESBUILD ?? 'C:/Users/Hype/peminjaman-alat/node_modules/esbuild');
const r = await build({ entryPoints: [join(aku, 'src/entri.js')], bundle: true, format: 'iife', write: false, loader: { '.ts': 'ts' }, target: 'es2020' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync(join(aku, 'src/templat.html'), 'utf8').replace('/*__SKRIP__*/', () => js);
writeFileSync(join(aku, 'layar-kerja.html'), html);
console.log('layar-kerja.html', Math.round(html.length / 1024) + ' KB');
