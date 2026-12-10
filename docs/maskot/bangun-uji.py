"""Membangun docs/maskot/uji-animasi.html: halaman uji animasi maskot.

Data pose (docs/maskot/aset/olah/<pose>.json) ditulis langsung di HTML; gambarnya dirujuk lewat tag <img> biasa yang
disembunyikan, lalu skrip memutarnya dari tag itu. Dengan begitu halaman tetap kecil dan tampil baik saat dibuka
langsung di peramban (file://) maupun di panel peramban aplikasi Claude (yang ikut menyalin gambar yang dirujuk,
tetapi menolak HTML berukuran besar dan tidak memuat berkas yang dipasang lewat JavaScript).

Jalankan dari akar proyek:
  python -I docs/maskot/bangun-uji.py
"""
import json
from pathlib import Path

AKAR = Path('docs/maskot')
OLAH = AKAR / 'aset' / 'olah'


def main():
    pose = {}
    for meta_path in sorted(OLAH.glob('*.json')):
        meta = json.loads(meta_path.read_text(encoding='utf-8'))
        meta['asli'] = f'aset/{meta["pose"]}.gif' if (AKAR / 'aset' / f'{meta["pose"]}.gif').exists() else None
        pose[meta['pose']] = meta
    if not pose:
        raise SystemExit('Belum ada pose di docs/maskot/aset/olah. Jalankan olah-klip.py dulu.')
    sumber = '<img id="src-diam" src="aset/olah/diam.png" alt="">' + ''.join(
        f'<img id="src-{p}-{b}" src="aset/olah/{p}-{b}.webp" alt="">' for p, m in pose.items()
        for b in (('ulang',) if m.get('jenis') == 'ulang' else ('masuk', 'ulang', 'keluar')))
    asli = ''.join(f'<div class="kartu"><div class="panggung"><img src="{m["asli"]}" alt="Klip asli {p}" height="420"></div><div class="judul">Klip asli: {p}</div></div>' for p, m in pose.items() if m['asli'])
    html = TEMPLAT.replace('/*DATA*/', 'const POSE = ' + json.dumps(pose) + ';').replace('<!--ASLI-->', asli).replace('<!--SUMBER-->', sumber)
    keluar = AKAR / 'uji-animasi.html'
    keluar.write_text(html, encoding='utf-8')
    print(f'Dibuat: {keluar} ({keluar.stat().st_size // 1024} KB, pose: {", ".join(pose)})')


TEMPLAT = r'''<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Atziluth · Uji animasi maskot (aset gambar)</title>
<style>
  :root { --bg:#f3f6f1; --line:#e1e7de; --text:#14201a; --muted:#56635b; --card:#fff; --ink:#0f1813; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:400 14px/1.5 ui-sans-serif, system-ui, "Segoe UI", sans-serif; }
  .halaman { max-width:1320px; margin:0 auto; padding:28px 20px 72px; }
  h1 { font-size:30px; font-weight:300; margin:0 0 4px; } h2 { font-size:18px; margin:30px 0 10px; } .redup { color:var(--muted); }
  .kendali { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:16px 0; }
  button { font:inherit; font-weight:700; font-size:13px; border:1px solid var(--line); background:var(--card); color:var(--text); padding:8px 14px; border-radius:999px; cursor:pointer; }
  button.aktif { background:var(--ink); color:#fff; }
  .deret { display:flex; flex-wrap:wrap; gap:16px; align-items:flex-end; }
  .kartu { background:var(--card); border:1px solid var(--line); border-radius:20px; overflow:hidden; }
  .kartu .judul { padding:8px 14px; font-size:12px; font-weight:700; color:var(--muted); border-top:1px solid var(--line); }
  .panggung { display:grid; place-items:end center; padding:14px; }
  .kotak { background:repeating-conic-gradient(#e6e6e6 0 25%, #fff 0 50%) 0 0 / 16px 16px; }
  .gelap { background:#141d18; }
  .hijau { background:linear-gradient(180deg, #e8f1fb, #f7f2ea); }
  .panggung img { display:block; }
  .status { font-family:ui-monospace, Consolas, monospace; font-size:12px; color:var(--muted); }
</style>
</head>
<body>
<div class="halaman">
  <h1>Uji animasi maskot</h1>
  <p class="redup">Klip dari Gemini diolah oleh <code>olah-klip.py</code>: latar dihapus, dipotong seragam, lalu dipecah jadi <b>masuk</b> (diam → pose), <b>ulang</b> (bertahan, bolak-balik), dan <b>keluar</b> (pose → diam). Pilih pose untuk memulai, tekan lagi untuk kembali ke diam.</p>
  <div class="kendali"><span id="tombol"></span><button id="otomatis">Putar otomatis: nyala</button><span class="status" id="status">diam</span></div>
  <div class="deret" id="deret"></div>
  <h2>Ukuran tampil di aplikasi</h2>
  <div class="deret" id="kecil"></div>
  <h2>Klip asli</h2>
  <div class="deret"><!--ASLI--></div>
  <div id="sumber" hidden><!--SUMBER--></div>
</div>
<script>
/*DATA*/
const panggung = [['kotak', 'Latar kotak-kotak (cek transparansi)', 360], ['gelap', 'Latar gelap (cek tepi putih)', 360], ['hijau', 'Latar aplikasi', 360]];
const kecil = [['hijau', 'Mode Bicara 160px', 160], ['gelap', 'Overlay laptop 128px', 128], ['hijau', '96px', 96]];
const semua = [];
function kartu(wadah, [kelas, judul, tinggi]) {
  const k = document.createElement('div'); k.className = 'kartu';
  const p = document.createElement('div'); p.className = 'panggung ' + kelas;
  const img = document.createElement('img'); img.height = tinggi; img.alt = 'Maskot'; p.append(img);
  const j = document.createElement('div'); j.className = 'judul'; j.textContent = judul;
  k.append(p, j); wadah.append(k); semua.push(img);
}
panggung.forEach((c) => kartu(document.getElementById('deret'), c));
kecil.forEach((c) => kartu(document.getElementById('kecil'), c));

// Gambar diambil dari tag <img> tersembunyi. Tiap pemutaran memakai URL baru (blob, atau ?n= bila fetch ditolak
// seperti di Chrome untuk file://), supaya animasi WebP selalu mulai dari bingkai pertama.
const SUMBER = {};
async function siapkan() {
  for (const img of document.querySelectorAll('#sumber img')) {
    const kunci = img.id.slice(4);
    try { const r = await fetch(img.src); if (!r.ok) throw new Error(r.status); SUMBER[kunci] = { blob: await r.blob(), url: img.src }; }
    catch { SUMBER[kunci] = { blob: null, url: img.src }; }
  }
}
let n = 0, urlLama = null;
function pasang(kunci) {
  const s = SUMBER[kunci];
  const url = s.blob ? URL.createObjectURL(s.blob) : s.url.startsWith('data:') ? s.url : `${s.url}?n=${++n}`;
  semua.forEach((img) => { img.src = url; });
  if (urlLama) URL.revokeObjectURL(urlLama);
  urlLama = s.blob ? url : null;
}

let keadaan = 'diam', aktif = null, pewaktu = null, mulaiUlang = 0, otomatis = true;
const ms = (n) => n * POSE[aktif].durasiBingkai;
const status = (t) => { document.getElementById('status').textContent = t; };
function tandai() { document.querySelectorAll('#tombol button').forEach((b) => b.classList.toggle('aktif', b.dataset.p === aktif && keadaan !== 'diam')); }
// Saat diam, putar klip idle bila ada; bila tidak, gambar diam.
let mulaiIdle = 0;
function diam() { keadaan = 'diam'; const idle = !!SUMBER['idle-ulang']; mulaiIdle = performance.now(); status(idle ? 'diam (idle)' : 'diam'); pasang(idle ? 'idle-ulang' : 'diam'); tandai(); }
// Pose baru menunggu putaran idle kembali ke bingkai pertama (yang sama dengan awal klip pose), supaya tidak meloncat.
function mulai(p) {
  if (keadaan !== 'diam') return;
  aktif = p;
  const I = POSE.idle, putaran = SUMBER['idle-ulang'] && I ? I.ulang * I.durasiBingkai : 0;
  const sisa = putaran ? putaran - ((performance.now() - mulaiIdle) % putaran) : 0;
  keadaan = 'antre'; tandai(); status(`menunggu idle kembali ke awal… (${(sisa / 1000).toFixed(1)} detik)`);
  clearTimeout(pewaktu); pewaktu = setTimeout(() => masuk(p), sisa);
}
function masuk(p) {
  keadaan = 'masuk'; status(`masuk: diam → ${p}`); pasang(p + '-masuk'); tandai();
  clearTimeout(pewaktu);
  pewaktu = setTimeout(() => { keadaan = 'ulang'; mulaiUlang = performance.now(); status(`ulang: ${p}`); pasang(p + '-ulang'); if (otomatis) pewaktu = setTimeout(selesai, ms(POSE[p].ulang) * 2 - 30); }, ms(POSE[p].masuk));
}
function selesai() {
  if (keadaan === 'diam' || keadaan === 'keluar') return;
  // Masih menunggu idle: batalkan saja; idle terus berjalan tanpa diulang dari awal.
  if (keadaan === 'antre') { clearTimeout(pewaktu); keadaan = 'diam'; status('diam (idle)'); tandai(); return; }
  // Tunggu sampai putaran ulang kembali ke bingkai mapan (awal putaran), supaya keluar tidak meloncat.
  const putaran = ms(POSE[aktif].ulang), sisa = keadaan === 'ulang' ? putaran - ((performance.now() - mulaiUlang) % putaran) : ms(POSE[aktif].masuk);
  clearTimeout(pewaktu); status('menunggu akhir putaran…');
  pewaktu = setTimeout(() => { keadaan = 'keluar'; status(`keluar: ${aktif} → diam`); pasang(aktif + '-keluar'); pewaktu = setTimeout(() => { diam(); if (otomatis) pewaktu = setTimeout(() => mulai(aktif), 3500); }, ms(POSE[aktif].keluar)); }, sisa);
}
const POSE_AKSI = Object.keys(POSE).filter((p) => POSE[p].jenis !== 'ulang');
for (const p of POSE_AKSI) {
  const b = document.createElement('button'); b.textContent = p; b.dataset.p = p;
  b.onclick = () => (keadaan === 'diam' ? mulai(p) : selesai());
  document.getElementById('tombol').append(b, ' ');
}
document.getElementById('otomatis').onclick = (e) => { otomatis = !otomatis; e.target.textContent = 'Putar otomatis: ' + (otomatis ? 'nyala' : 'mati'); };
siapkan().then(() => { diam(); if (POSE_AKSI.length) setTimeout(() => mulai(POSE_AKSI[0]), 2500); });
</script>
</body>
</html>
'''

if __name__ == '__main__':
    main()
