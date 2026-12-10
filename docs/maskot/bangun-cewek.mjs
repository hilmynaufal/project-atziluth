// Membangun docs/maskot/cewek-anime.html (berkas mandiri) dari bersama/maskot-anime.mjs.
// Jalankan: node docs/maskot/bangun-cewek.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const mesin = readFileSync(fileURLToPath(new URL('../../bersama/maskot-anime.mjs', import.meta.url)), 'utf8').replace(/^export /gm, '');

const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Atziluth · Maskot cewek anime (piksel 64×64)</title>
<style>
  :root { --bg:#f3f6f1; --line:#e1e7de; --text:#14201a; --muted:#56635b; --card:#fff; --ink:#0f1813; --stage:#eaf2e6; }
  body.gelap { --bg:#0c120f; --line:#24312a; --text:#e6efe9; --muted:#9fb0a5; --card:#141d18; --ink:#e6efe9; --stage:#0f1813; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:400 14px/1.5 ui-sans-serif, system-ui, "Segoe UI", sans-serif; }
  canvas { image-rendering:pixelated; image-rendering:crisp-edges; display:block; }
  canvas.halus { image-rendering:auto; }
  .halaman { max-width:1240px; margin:0 auto; padding:28px 20px 72px; }
  h1 { font-size:30px; font-weight:300; margin:0 0 4px; } h2 { font-size:18px; margin:34px 0 10px; }
  .redup { color:var(--muted); }
  .kendali { position:sticky; top:0; z-index:5; display:flex; flex-wrap:wrap; gap:10px 16px; align-items:center; padding:10px 20px; margin:16px -20px; background:color-mix(in srgb, var(--bg) 92%, transparent); backdrop-filter:blur(8px); }
  .seg { display:inline-flex; flex-wrap:wrap; background:var(--card); border:1px solid var(--line); border-radius:999px; padding:3px; }
  .seg button, .tombol { font:inherit; border:0; background:transparent; color:var(--muted); padding:6px 12px; border-radius:999px; font-weight:700; font-size:12.5px; cursor:pointer; }
  .seg button[aria-pressed="true"] { background:var(--ink); color:var(--bg); }
  .tombol { border:1px solid var(--line); background:var(--card); color:var(--text); }
  .keluarga { display:grid; grid-template-columns:repeat(auto-fit, minmax(250px, 1fr)); gap:14px; }
  .kartu { background:var(--card); border:1px solid var(--line); border-radius:22px; overflow:hidden; }
  .panggung { display:grid; place-items:center; padding:18px 0; background:radial-gradient(circle at 50% 40%, color-mix(in srgb, var(--aksen) 18%, var(--stage)), var(--stage)); }
  .panggung canvas { width:256px; height:256px; }
  .info { padding:12px 16px 16px; } .info b { font-size:17px; } .info small { display:block; color:var(--muted); }
  table { border-collapse:collapse; } td, th { padding:4px; text-align:center; font-size:12px; color:var(--muted); } td canvas { width:128px; height:128px; margin:auto; background:var(--stage); border-radius:12px; }
  .ukuran { display:flex; flex-wrap:wrap; gap:24px 36px; align-items:flex-end; background:var(--card); border:1px solid var(--line); border-radius:18px; padding:18px; }
  .ukuran div { text-align:center; font-size:11px; color:var(--muted); } .ukuran canvas { margin:0 auto 6px; }
  .gulir { overflow-x:auto; }
</style>
</head>
<body>
<div class="halaman">
  <h1>Maskot cewek anime · piksel 64×64</h1>
  <p class="redup">Calon pengganti kucing 32×32. Empat tokoh, tujuh pose, dua bingkai gerak, dan kedip. Gambar dibuat oleh kode, tanpa berkas gambar.</p>
  <div class="kendali">
    <span class="redup">Pose</span><div class="seg" id="pilihPose"></div>
    <button class="tombol" id="gerak" aria-pressed="true">Gerak: nyala</button>
    <button class="tombol" id="tema">Tema gelap</button>
  </div>
  <div class="keluarga" id="keluarga"></div>
  <h2>Semua pose (bingkai 1)</h2>
  <div class="gulir"><table id="matriks"></table></div>
  <h2>Ukuran sebenarnya di aplikasi <span class="redup" style="font-weight:400">(kiri: piksel tajam seperti sekarang, kanan: dihaluskan)</span></h2>
  <div class="ukuran" id="ukuran"></div>
</div>
<script>
${mesin}

const IDS = Object.keys(TOKOH_ANIME);
const POSE = ['diam','berpikir','membaca','mengetik','menunggu','galat','selesai'];
let pose = 'diam', tick = 0, gerak = true;
const lukis = (cv, g) => { const x = cv.getContext('2d'); x.clearRect(0, 0, N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (g[j][i]) { x.fillStyle = g[j][i]; x.fillRect(i, j, 1, 1); } };
const kanvas = (cls = '') => { const c = document.createElement('canvas'); c.width = N; c.height = N; if (cls) c.className = cls; return c; };
const bingkai = () => gerak ? tick % 2 : 0, kedip = () => gerak && tick % 7 === 6;

const pil = document.getElementById('pilihPose');
POSE.forEach((p) => { const b = document.createElement('button'); b.textContent = p; b.dataset.p = p; b.onclick = () => { pose = p; segar(); }; pil.append(b); });

const kel = document.getElementById('keluarga'), besar = {};
IDS.forEach((id) => { const t = TOKOH_ANIME[id], k = document.createElement('div'); k.className = 'kartu'; k.style.setProperty('--aksen', t.aksen);
  const cv = kanvas(); besar[id] = cv; const p = document.createElement('div'); p.className = 'panggung'; p.append(cv);
  const i = document.createElement('div'); i.className = 'info'; i.innerHTML = '<b style="color:' + t.aksen + '">' + t.nama + '</b><small>' + t.unsur + ' · ' + t.gaya + ' · ' + t.aksesori + '</small>'; k.append(p, i); kel.append(k); });

const mat = document.getElementById('matriks'), sel = {};
mat.innerHTML = '<tr><th></th>' + POSE.map((p) => '<th>' + p + '</th>').join('') + '</tr>';
IDS.forEach((id) => { const tr = document.createElement('tr'); tr.innerHTML = '<th style="color:' + TOKOH_ANIME[id].aksen + '">' + TOKOH_ANIME[id].nama + '</th>';
  POSE.forEach((p) => { const td = document.createElement('td'), cv = kanvas(); td.append(cv); tr.append(td); lukis(cv, gambarMaskotAnime(id, p, 0, false)); }); mat.append(tr); });

const uk = document.getElementById('ukuran'), kecil = [];
[24, 28, 44, 128, 160].forEach((s) => IDS.forEach((id) => { if (s > 44 && id !== 'atz' && id !== 'ber') return;
  for (const halus of [false, true]) { const d = document.createElement('div'), cv = kanvas(halus ? 'halus' : ''); cv.style.width = cv.style.height = s + 'px'; d.append(cv, s + 'px' + (halus ? ' halus' : '')); uk.append(d); kecil.push([cv, id]); } }));

function segar() {
  pil.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.p === pose));
  IDS.forEach((id) => lukis(besar[id], gambarMaskotAnime(id, pose, bingkai(), kedip())));
  kecil.forEach(([cv, id]) => lukis(cv, gambarMaskotAnime(id, pose, bingkai(), kedip())));
}
document.getElementById('gerak').onclick = (e) => { gerak = !gerak; e.target.textContent = 'Gerak: ' + (gerak ? 'nyala' : 'mati'); segar(); };
document.getElementById('tema').onclick = () => document.body.classList.toggle('gelap');
setInterval(() => { tick++; if (gerak) segar(); }, 450);
segar();
</script>
</body>
</html>
`;

writeFileSync(fileURLToPath(new URL('./cewek-anime.html', import.meta.url)), html);
console.log('Dibuat: docs/maskot/cewek-anime.html');
