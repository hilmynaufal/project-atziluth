// @ts-nocheck
// Mesin sprite maskot cewek anime piksel 64x64 (CALON pengganti kucing 32x32 di maskot.mjs; belum dipakai aplikasi).
// Tanpa dependensi dan tanpa DOM: mengembalikan grid warna, sama seperti maskot.mjs, jadi tinggal ditukar.
// Pratinjau: node docs/maskot/bangun-cewek.mjs lalu buka docs/maskot/cewek-anime.html.

export const N = 64;

// ---- Primitif ----
const mk = () => Array.from({ length: N }, () => Array(N).fill(null));
const inb = (x, y) => x >= 0 && x < N && y >= 0 && y < N;
const put = (g, x, y, m) => { x = Math.round(x); y = Math.round(y); if (inb(x, y)) g[y][x] = m; };
const rect = (g, x, y, w, h, m) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, m); };
const mrect = (g, x, y, w, h, m) => { rect(g, x, y, w, h, m); rect(g, N - x - w, y, w, h, m); };
const ell = (g, cx, cy, rx, ry, m, ymax = N) => {
  for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(N - 1, Math.ceil(cy + ry)); y++) {
    if (y > ymax) continue;
    for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(N - 1, Math.ceil(cx + rx)); x++) {
      const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) g[y][x] = m;
    }
  }
};
const poly = (g, pts, m) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = x + .5, py = y + .5; let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) ins = !ins;
    }
    if (ins) g[y][x] = m;
  }
};
const mir = (pts) => pts.map(([x, y]) => [N - x, y]);
const mpoly = (g, pts, m) => { poly(g, pts, m); poly(g, mir(pts), m); };
const ringG = (g, cx, cy, r1, r2, m, ymax = N) => {
  for (let y = 0; y <= Math.min(N - 1, ymax); y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + .5 - cx, y + .5 - cy);
    if (d >= r1 && d <= r2) g[y][x] = m;
  }
};
const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return hex(A.map((v, i) => v * (1 - t) + B[i] * t)); };
const darken = (h, a) => mix(h, '#000000', a);
const pal = (b, o = {}) => ({ b, l: mix(b, '#ffffff', .3), d: mix(b, '#000000', .28), ...o });

/** Mewarnai grid bahan: sisi bawah gelap, tepi atas/kiri terang, lalu garis tepi di luar bentuk. */
function paint(g, P) {
  const c = mk();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = g[y][x]; if (!m) continue;
    const p = P[m];
    if (p.flat) { c[y][x] = p.b; continue; }
    const s = (xx, yy) => inb(xx, yy) && g[yy][xx] === m;
    c[y][x] = !s(x, y + 1) ? p.d : (!s(x, y - 1) || !s(x - 1, y)) ? p.l : p.b;
  }
  const o = c.map((r) => r.slice());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (c[y][x]) continue;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const nx = x + dx, ny = y + dy;
      if (inb(nx, ny) && g[ny][nx]) { const p = P[g[ny][nx]]; o[y][x] = p.o || darken(p.d || p.b, .55); break; }
    }
  }
  return o;
}

// ---- Tokoh ----
const KULIT = '#ffe3d0', PUPIL = '#1b1530', LASH = '#2a1d33', BIBIR = '#b5524f', MULUT_DALAM = '#7a2a30', LIDAH = '#ff8a96', PIPI = '#ffa8b2';

/** Empat tokoh: warna rambut, mata, baju, dan gaya rambut berbeda supaya siluetnya mudah dibedakan. */
export const TOKOH_ANIME = {
  atz: { id: 'atz', nama: 'Atziluth', unsur: 'Api', aksen: '#e8541c', rambut: '#f0803a', iris: { d: '#7a2a10', b: '#e8541c', l: '#ffb36b' }, gaya: 'panjang', baju: '#2b3050', baju2: '#d8323a', aksesori: 'kacamataHitam' },
  ber: { id: 'ber', nama: 'Beriah', unsur: 'Air', aksen: '#3d7fb8', rambut: '#6aa0e0', iris: { d: '#183a70', b: '#3d7fb8', l: '#8fd0ff' }, gaya: 'bob', baju: '#8fb7e0', baju2: '#3d7fb8', aksesori: 'kacamata' },
  yet: { id: 'yet', nama: 'Yetzirah', unsur: 'Udara', aksen: '#9a7be0', rambut: '#a98af0', iris: { d: '#3b2278', b: '#7a5ad0', l: '#d6c4ff' }, gaya: 'kuncir2', baju: '#7a5ad0', baju2: '#5a3fb0', aksesori: 'headphone' },
  ass: { id: 'ass', nama: 'Assiah', unsur: 'Tanah', aksen: '#5aa33c', rambut: '#7cc25a', iris: { d: '#1e5a1e', b: '#4a9a3a', l: '#c4f08a' }, gaya: 'kuncir', baju: '#e58a2e', baju2: '#4a6fa0', aksesori: 'helm' },
};

// Tepi bawah poni (x, y) simetris terhadap x=32. Lancip di tengah, pendek di atas mata supaya alis terlihat.
const PONI = [[12, 34], [14, 30], [16, 24], [20, 20], [24, 21], [26, 26], [28, 22], [30, 28], [34, 28], [36, 22], [38, 26], [40, 21], [44, 20], [48, 24], [50, 30], [52, 34]];
function tepiPoni(x) {
  for (let i = 0; i < PONI.length - 1; i++) {
    const [x0, y0] = PONI[i], [x1, y1] = PONI[i + 1];
    if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return -1;
}

function rambutBelakang(g, t, f) {
  const w = f ? 1 : 0;
  if (t.gaya === 'panjang') {
    ell(g, 32, 25, 22, 19, 'hb');
    mpoly(g, [[10, 28], [10, 52], [13, 59], [22, 57], [22, 38]], 'hb');
  } else if (t.gaya === 'bob') {
    ell(g, 32, 26, 22, 20, 'hb');
    mpoly(g, [[10, 30], [10, 45], [16, 49], [22, 46], [22, 34]], 'hb');
  } else if (t.gaya === 'kuncir2') {
    ell(g, 32, 24, 21, 18, 'hb');
    mpoly(g, [[9, 30], [4, 40], [3 - w, 52], [6 - w, 61], [12 - w, 60], [14, 48], [14, 34]], 'hb');
  } else {
    ell(g, 32, 26, 21, 17, 'hb');
    poly(g, [[46, 16], [54, 16], [60, 26], [61, 40], [58 + w, 52], [54 + w, 59], [53 + w, 48], [53, 34], [50, 24]], 'hb');
    rect(g, 46, 17, 6, 5, 'ac');
  }
}

function poni(g, t) {
  // Topi poni: elips dipotong tepi bawah poni.
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x + .5 - 32) / 20.5, dy = (y + .5 - 21) / 16.5;
    if (dx * dx + dy * dy <= 1 && y + .5 < tepiPoni(x + .5)) g[y][x] = 'hf';
  }
  const lok = { panjang: [[11, 26], [11, 52], [14, 58], [20, 56], [19, 32], [17, 25]], bob: [[11, 26], [11, 45], [16, 49], [19, 45], [18, 30], [16, 24]], kuncir2: [[12, 26], [12, 42], [15, 46], [18, 40], [18, 30], [16, 24]], kuncir: [[12, 26], [12, 42], [15, 46], [18, 40], [18, 30], [16, 24]] }[t.gaya];
  mpoly(g, lok, 'hf');
}

function badan(g, t, f, tahap) {
  if (tahap === 'bawah') {
    poly(g, [[13, 64], [16, 54], [24, 48.5], [40, 48.5], [48, 54], [51, 64]], 'o');
    if (t.id === 'yet') { ell(g, 32, 50, 12, 5, 'o2', 52); rect(g, 29, 53, 1, 7, 'w'); rect(g, 34, 53, 1, 7, 'w'); rect(g, 28, 59, 3, 2, 'w'); rect(g, 33, 59, 3, 2, 'w'); }
    if (t.id === 'ass') { rect(g, 23, 53, 18, 11, 'o2'); mrect(g, 22, 49, 4, 5, 'o2'); rect(g, 28, 57, 8, 4, 'o3'); }
  } else {
    if (t.id === 'atz') {
      poly(g, [[27, 48], [37, 48], [32, 57]], 'w');
      rect(g, 31, 50, 2, 2, 'tie'); poly(g, [[31, 52], [33, 52], [34, 60], [32, 62.5 + f], [30, 60]], 'tie');
    } else if (t.id === 'ber') {
      poly(g, [[26, 48], [38, 48], [36, 54], [32, 52], [28, 54]], 'w');
      poly(g, [[32, 52], [25, 50], [25, 56 + f]], 'ac'); poly(g, [[32, 52], [39, 50], [39, 56 + f]], 'ac'); rect(g, 31, 51, 2, 3, 'o2');
    }
  }
}

function aksesoriKepala(g, t) {
  if (t.aksesori === 'kacamataHitam') { rect(g, 15, 9, 12, 6, 'dk'); rect(g, 37, 9, 12, 6, 'dk'); rect(g, 27, 10, 10, 2, 'dk'); mrect(g, 11, 10, 4, 2, 'dk'); }
  else if (t.aksesori === 'headphone') { ringG(g, 32, 27, 22, 24.5, 'hp', 27); mrect(g, 5, 24, 7, 15, 'hp'); mrect(g, 5, 27, 3, 9, 'hp2'); }
  else if (t.aksesori === 'helm') { ell(g, 32, 20, 21, 13, 'hat', 19); rect(g, 10, 19, 44, 3, 'hat2'); rect(g, 29, 8, 6, 12, 'hat3'); }
}

function benda(g, pose, f) {
  if (pose === 'membaca') {
    rect(g, 17, 52, 30, 12, 'bk'); rect(g, 31, 52, 2, 12, 'bkd');
    ell(g, 16, 60, 3.6, 3.2, 's'); ell(g, 48, 60, 3.6, 3.2, 's');
  } else if (pose === 'mengetik') {
    poly(g, [[17, 53], [47, 53], [49, 64], [15, 64]], 'lp');
    ell(g, 20, 52 - f, 3.8, 3, 's'); ell(g, 44, 51 + f, 3.8, 3, 's');
  } else if (pose === 'berpikir') {
    poly(g, [[46, 64], [40, 53], [46, 52], [50, 64]], 'o'); ell(g, 41, 48.5, 3.6, 3.1, 's');
  } else if (pose === 'selesai') {
    const y = f ? 1 : 0;
    mpoly(g, [[14, 58], [19, 54], [13, 46 - y], [8, 49 - y]], 'o'); ell(g, 10.5, 46 - y, 3.6, 3.2, 's'); ell(g, N - 10.5, 46 - y, 3.6, 3.2, 's');
  }
}

// ---- Wajah (digambar langsung di grid warna) ----
function mata(c, cx, cy, sisi, K, iris) {
  const { rx, ry, lid, dx, dy } = K;
  const icx = cx + dx, icy = cy + dy, atas = {};
  for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++) for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
    const ex = (x + .5 - cx) / (rx + .8), ey = (y + .5 - cy) / (ry + .6);
    if (ex * ex + ey * ey > 1 || y + .5 < cy - ry + lid) continue;
    let w = '#fdfcff';
    const ix = (x + .5 - icx) / rx, iy = (y + .5 - icy) / ry;
    if (ix * ix + iy * iy <= 1) {
      const tt = (y + .5 - (icy - ry)) / (2 * ry);
      w = tt < .28 ? iris.d : tt < .7 ? iris.b : iris.l;
      const px = (x + .5 - icx) / (rx * .46), py = (y + .5 - (icy + .4)) / (ry * .5);
      if (px * px + py * py <= 1) w = PUPIL;
    }
    put(c, x, y, w); atas[x] = Math.min(atas[x] ?? 1e9, y);
  }
  const xs = Object.keys(atas).map(Number);
  for (const x of xs) { put(c, x, atas[x], LASH); put(c, x, atas[x] - 1, LASH); }
  const tepi = sisi < 0 ? Math.min(...xs) : Math.max(...xs), ya = atas[tepi] ?? Math.round(cy - ry);
  put(c, tepi + sisi, ya - 1, LASH); put(c, tepi + sisi * 2, ya - 2, LASH); put(c, tepi + sisi, ya, LASH);
  const yh = Math.max(Math.round(icy - ry + 2), Math.round(cy - ry + lid + 1));
  rect(c, Math.round(icx - 2.5), yh, 2, 2, '#ffffff'); put(c, Math.round(icx + 2), Math.round(icy + ry - 2), '#ffffff');
}
function mataTutup(c, cx, cy, gaya) {
  for (let d = -4; d <= 4; d++) {
    const k = Math.round((d / 4.5) ** 2 * 2);
    if (gaya === 'bahagia') { put(c, cx + d, cy - 1 + k, LASH); put(c, cx + d, cy + k, LASH); }
    else { put(c, cx + d, cy + 2 - k, LASH); put(c, cx + d, cy + 3 - k, LASH); }
  }
}
function mataX(c, cx, cy, sisi) {
  // sisi<0: '>' (mata kiri), sisi>0: '<' (mata kanan)
  for (let k = 0; k <= 4; k++) for (const yy of [cy - 4 + k, cy + 4 - k]) { const x = sisi < 0 ? cx - 3 + k : cx + 3 - k; put(c, x, yy, LASH); put(c, x - sisi, yy, LASH); }
}
function alis(c, cx, cy, sisi, jenis, col) {
  const y0 = cy - 9;
  for (let i = 0; i <= 6; i++) {
    const tt = i / 6, x = cx + sisi * (3.5 - i); // i=0 luar, i=6 dalam
    let y = y0;
    if (jenis === 'naik') y = y0 - 2 + (i === 0 || i === 6 ? 1 : 0);
    else if (jenis === 'cemas') y = y0 - Math.round(tt * 2);
    else if (jenis === 'pikir') y = sisi > 0 ? y0 - 3 + (i === 0 ? 1 : 0) : y0;
    else if (jenis === 'rendah') y = y0 + 1;
    put(c, x, y, col);
  }
}
function mulut(c, pose) {
  const M = BIBIR, px = (list, col = M) => list.forEach(([x, y]) => put(c, x, y, col));
  if (pose === 'selesai') {
    px([[29, 41], [30, 41], [31, 41], [32, 41], [33, 41], [34, 41], [35, 41], [29, 42], [35, 42], [30, 43], [34, 43], [31, 44], [32, 44], [33, 44]]);
    px([[30, 42], [31, 42], [32, 42], [33, 42], [34, 42], [31, 43], [32, 43], [33, 43]], MULUT_DALAM); px([[32, 43], [33, 43]], LIDAH);
  } else if (pose === 'menunggu') {
    px([[31, 41], [32, 41], [30, 42], [33, 42], [30, 43], [33, 43], [31, 44], [32, 44]]); px([[31, 42], [32, 42], [31, 43], [32, 43]], MULUT_DALAM);
  } else if (pose === 'galat') px([[29, 43], [30, 42], [31, 43], [32, 42], [33, 43], [34, 42], [35, 43]]);
  else if (pose === 'berpikir') px([[30, 43], [31, 43], [32, 43], [33, 42], [34, 41]]);
  else if (pose === 'membaca') px([[31, 43], [32, 43], [33, 43]]);
  else px([[30, 42], [31, 43], [32, 43], [33, 43], [34, 42]]);
}
function bmp(c, x, y, baris, col, s = 2) { baris.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') rect(c, x + i * s, y + j * s, s, s, col); })); }
function simbol(c, pose, f) {
  if (pose === 'berpikir') { const k = '#8a968e'; rect(c, 47, 9, 2, 2, k); rect(c, 52, 7, 3, 3, f ? k : null); if (f) rect(c, 58, 3, 4, 4, k); }
  else if (pose === 'menunggu') bmp(c, 54, 2, ['###', '..#', '.##', '...', '.#.'], f ? '#ffb030' : '#ff9a1e');
  else if (pose === 'galat') { bmp(c, 54, 2, ['.#.', '.#.', '.#.', '...', '.#.'], '#e5383b'); bmp(c, 50, 22 + f, ['.#.', '.#.', '###', '###', '.#.'], '#6fc0ea', 1); }
  else if (pose === 'selesai') {
    [[0, 4], [1, 5], [2, 6], [3, 5], [4, 4], [5, 3], [6, 2], [7, 1]].forEach(([i, j]) => rect(c, 48 + i * 1.5, 3 + j, 3, 3, '#2fb344'));
    if (f) { bmp(c, 5, 6, ['.#.', '###', '.#.'], '#ffd54a', 2); bmp(c, 58, 20, ['.#.', '###', '.#.'], '#ffd54a', 1); } else { bmp(c, 9, 10, ['.#.', '###', '.#.'], '#ffd54a', 2); bmp(c, 56, 22, ['.#.', '###', '.#.'], '#ffd54a', 1); }
  }
}

const POSE_MATA = {
  diam: { rx: 4.4, ry: 5.8, lid: 0, dx: 0, dy: 0, alis: 'normal' },
  berpikir: { rx: 4.4, ry: 5.8, lid: 0, dx: 1.5, dy: -2, alis: 'pikir' },
  membaca: { rx: 4.4, ry: 5.8, lid: 2.6, dx: 0, dy: 1.5, alis: 'rendah' },
  mengetik: { rx: 4.4, ry: 5.8, lid: 3.2, dx: 0, dy: 1.5, alis: 'rendah' },
  menunggu: { rx: 4.8, ry: 6.4, lid: 0, dx: 0, dy: -.5, alis: 'naik' },
};

function rakit(t, f, kedip, pose) {
  const g = mk();
  rambutBelakang(g, t, f);
  badan(g, t, f, 'bawah');
  rect(g, 29, 44, 6, 6, 's');
  badan(g, t, f, 'atas');
  ell(g, 32, 28, 17, 14, 's'); ell(g, 32, 33, 14, 14, 's');
  poni(g, t);
  if (t.id === 'ber') { put(g, 32, 5, 'hf'); put(g, 32, 4, 'hf'); put(g, f ? 31 : 33, 3, 'hf'); put(g, f ? 30 : 34, 2, 'hf'); }
  aksesoriKepala(g, t);
  benda(g, pose, f);

  const gelap = darken(t.rambut, .45);
  const P = {
    s: pal(KULIT, { l: '#fff1e6', d: '#f1bfa6', o: '#9a5c4c' }), hf: pal(t.rambut), hb: pal(darken(t.rambut, .16)),
    o: pal(t.baju), o2: pal(t.baju2), o3: pal(mix(t.baju2, '#ffffff', .18)), ac: pal(t.aksen), tie: pal('#d8323a'),
    w: pal('#f6f7fb', { l: '#ffffff', d: '#c8ccd8' }), dk: pal('#232540'), hp: pal('#3a2f80'), hp2: pal('#9a7be0'),
    hat: pal('#f2c230'), hat2: pal('#d9a010'), hat3: pal('#ffe066'), bk: pal('#fffbe8', { d: '#e0c890', o: '#7a6a40' }), bkd: pal('#c9b890'), lp: pal('#3a3f4a', { l: '#5a606c' }),
  };
  const c = paint(g, P);

  // Bayangan poni di dahi dan dagu di leher.
  for (let y = 1; y < N; y++) for (let x = 0; x < N; x++) if (g[y][x] === 's' && g[y - 1][x] === 'hf') c[y][x] = P.s.d;
  for (let y = 47; y <= 48; y++) for (let x = 29; x <= 34; x++) if (g[y][x] === 's') c[y][x] = P.s.d;
  // Kilau rambut melengkung di puncak kepala.
  for (let x = 18; x <= 46; x++) { const y = 12 + Math.round(((x - 32) / 14) ** 2 * 3); for (const yy of [y, y + 1]) if (g[yy]?.[x] === 'hf') c[yy][x] = mix(t.rambut, '#ffffff', .5); }

  // Mata, alis, mulut, pipi.
  const K = POSE_MATA[pose], CY = 32, kiri = 23, kanan = 41;
  const tutup = kedip && pose !== 'selesai' && pose !== 'galat';
  if (pose === 'selesai') { mataTutup(c, kiri, CY, 'bahagia'); mataTutup(c, kanan, CY, 'bahagia'); }
  else if (pose === 'galat') { mataX(c, kiri, CY, -1); mataX(c, kanan, CY, 1); }
  else if (tutup) { mataTutup(c, kiri, CY, 'tidur'); mataTutup(c, kanan, CY, 'tidur'); }
  else { mata(c, kiri, CY, -1, K, t.iris); mata(c, kanan, CY, 1, K, t.iris); }
  const ja = pose === 'selesai' ? 'naik' : pose === 'galat' ? 'cemas' : K.alis;
  alis(c, kiri, CY, -1, ja, gelap); alis(c, kanan, CY, 1, ja === 'pikir' ? 'pikir' : ja, gelap);
  put(c, 32, 39, '#e9a58f');
  const merona = pose === 'selesai' ? PIPI : mix(PIPI, KULIT, .35);
  for (const [bx] of [[21], [38]]) for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) if (g[39 + j]?.[bx + i] === 's') c[39 + j][bx + i] = merona;
  mulut(c, pose);

  // Aksesori di atas wajah.
  if (t.aksesori === 'kacamata') {
    const F = '#c08a28';
    for (const cx of [kiri, kanan]) for (let y = 22; y <= 44; y++) for (let x = cx - 10; x <= cx + 10; x++) {
      const d = Math.hypot(x + .5 - cx, y + .5 - 32.5);
      if (d < 6.9 && c[y][x] && g[y][x] !== 'hf') c[y][x] = mix(c[y][x], '#cfe8ff', .16);
      if (d >= 6.9 && d <= 8.1) c[y][x] = F;
    }
    rect(c, 29, 31, 6, 1, F); rect(c, 14, 31, 3, 1, F); rect(c, 47, 31, 3, 1, F);
  }
  if (t.aksesori === 'kacamataHitam') for (let i = 0; i < 4; i++) { put(c, 18 + i, 10 + (i >> 1), '#8fb0ff'); put(c, 40 + i, 10 + (i >> 1), '#8fb0ff'); }
  if (t.aksesori === 'helm') { rect(c, 29, 8, 1, 11, '#fff3b0'); rect(c, 31, 10, 2, 4, '#fff'); }
  if (t.id === 'ass') { put(c, 24, 54, '#f2c230'); put(c, 39, 54, '#f2c230'); }
  if (pose === 'membaca') { for (const y of [55, 57, 59, 61]) { rect(c, 19, y, 10, 1, '#c9b890'); rect(c, 35, y, 10, 1, '#c9b890'); } }
  if (pose === 'mengetik') { rect(c, 29, 57, 6, 3, '#c8d0d8'); put(c, 31, 58, '#fff'); put(c, 32, 58, '#fff'); }
  simbol(c, pose, f);
  return c;
}

/**
 * Satu bingkai maskot (kontrak sama dengan gambarMaskot di maskot.mjs, tetapi grid 64x64).
 * @param {'atz'|'ber'|'yet'|'ass'} id
 * @param {'diam'|'berpikir'|'membaca'|'mengetik'|'menunggu'|'menyusun'|'mendengar'|'galat'|'selesai'} pose
 * @param {number} [bingkai] 0 atau 1
 * @param {boolean} [kedip]
 */
export function gambarMaskotAnime(id, pose, bingkai = 0, kedip = false) {
  return rakit(TOKOH_ANIME[id] ?? TOKOH_ANIME.atz, bingkai ? 1 : 0, kedip, pose === 'menyusun' ? 'berpikir' : pose === 'mendengar' ? 'menunggu' : pose);
}
