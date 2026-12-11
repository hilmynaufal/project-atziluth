// Mesin sprite maskot kucing piksel (32x32). Tanpa dependensi dan tanpa DOM: mengembalikan
// grid warna, sehingga PWA, overlay desktop, dan dashboard memakai gambar yang sama.
// Dipindahkan dari docs/maskot/set-pose.html (set pose empat kucing).

/** @typedef {import('./reducer.mjs').Pose} Pose */
/** @typedef {(string | null)[][]} Grid */

export const N = 32;
const INKC = '#1d1b3a';

/** @returns {any[][]} */
const mk = () => Array.from({ length: N }, () => /** @type {any[]} */ (Array(N).fill(null)));
const inb = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && x < N && y >= 0 && y < N;
const put = (/** @type {any} */ g, /** @type {number} */ x, /** @type {number} */ y, /** @type {any} */ m) => { x = Math.round(x); y = Math.round(y); if (inb(x, y)) g[y][x] = m; };
const rect = (/** @type {any} */ g, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {any} */ m) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, m); };
const ell = (/** @type {any} */ g, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {any} */ m) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry; if (dx * dx + dy * dy <= 1) g[y][x] = m; } };
const tri = (/** @type {any} */ g, /** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number[]} */ c, /** @type {any} */ m) => {
  const sg = (/** @type {number[]} */ p, /** @type {number[]} */ q, /** @type {number[]} */ r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = [x + .5, y + .5], d1 = sg(p, a, b), d2 = sg(p, b, c), d3 = sg(p, c, a);
    const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
    if (!(neg && pos)) g[y][x] = m;
  }
};
const fx = (/** @type {number[]} */ [x, y]) => [N - x, y];
const mput = (/** @type {any} */ g, /** @type {number} */ x, /** @type {number} */ y, /** @type {any} */ m) => { put(g, x, y, m); put(g, N - 1 - x, y, m); };
const mrect = (/** @type {any} */ g, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {any} */ m) => { rect(g, x, y, w, h, m); rect(g, N - x - w, y, w, h, m); };
const mtri = (/** @type {any} */ g, /** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number[]} */ c, /** @type {any} */ m) => { tri(g, a, b, c, m); tri(g, fx(a), fx(b), fx(c), m); };
const ring = (/** @type {any} */ g, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ r1, /** @type {number} */ r2, /** @type {any} */ m, ymax = N) => {
  for (let y = 0; y < N; y++) { if (y > ymax) continue; for (let x = 0; x < N; x++) { const d = Math.hypot(x + .5 - cx, y + .5 - cy); if (d >= r1 && d <= r2) g[y][x] = m; } }
};
const hx = (/** @type {string} */ h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (/** @type {number[]} */ a) => '#' + a.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const darken = (/** @type {string} */ h, /** @type {number} */ a) => hex(hx(h).map((v) => v * (1 - a)));
const mix = (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ t) => hex(hx(a).map((v, i) => v * (1 - t) + hx(b)[i] * t));

/** Mewarnai grid bahan menjadi warna: sisi bawah gelap, tepi atas/kiri terang, dan garis tepi. */
function paint(/** @type {any} */ g, /** @type {any} */ P) {
  const c = mk();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = g[y][x]; if (!m) continue;
    const p = P[m];
    if (p.flat) { c[y][x] = p.b; continue; }
    const s = (/** @type {number} */ xx, /** @type {number} */ yy) => inb(xx, yy) && g[yy][xx] === m;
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

const BAHAN = {
  i: { b: '#f6a6c8', l: '#ffc4de', d: '#d6809f' }, c: { b: '#ffd54a', l: '#fff08a', d: '#d9a010' }, ti: { b: '#d8323a', l: '#f06068', d: '#a01820' },
  bk: { b: '#2f6aa0', l: '#4a88c2', d: '#1f4570' }, y: { b: '#f2c230', l: '#ffe066', d: '#c08a12' }, tb: { b: '#8a5a2c', l: '#a87848', d: '#5a3a18' },
  v: { flat: true, b: '#1d1b3a', o: '#0e0d20' }, q: { b: '#4b3f99', l: '#6a5cc4', d: '#2f2870' },
};
const furPal = (/** @type {string} */ fur) => ({ h: { b: fur, l: mix(fur, '#ffffff', .3), d: mix(fur, '#000000', .25) }, p: { b: mix(fur, '#ffffff', .86), l: '#ffffff', d: mix(fur, '#ffffff', .62) }, ...BAHAN });
const cupBand = { pre(/** @type {any} */ g) { ring(g, 16, 14, 12.2, 14, 'q', 14); }, cups(/** @type {any} */ g) { mrect(g, 2, 12, 4, 8, 'q'); } };

/** @type {Record<string, any>} */
const GEAR = {
  direktur: { shades: true, post(/** @type {any} */ g) { mrect(g, 12, 22, 3, 2, 'p'); rect(g, 15, 23, 2, 2, 'ti'); rect(g, 14, 25, 4, 3, 'ti'); rect(g, 15, 28, 2, 1, 'ti'); } },
  kacamata: {
    post(/** @type {any} */ g) { rect(g, 11, 23, 10, 6, 'bk'); mrect(g, 8, 27, 5, 3, 'p'); },
    det(/** @type {any} */ c) {
      ring(c, 11.5, 15.5, 3.2, 4.4, '#f0c050'); ring(c, 20.5, 15.5, 3.2, 4.4, '#f0c050'); rect(c, 15, 15, 2, 1, '#f0c050'); mrect(c, 5, 15, 2, 1, '#f0c050');
      rect(c, 13, 24, 6, 1, '#ffd54a'); rect(c, 13, 26, 6, 1, '#9fc4ee');
    },
  },
  visorPhone: { visor: true, tanpaKumis: true, pre: cupBand.pre, post(/** @type {any} */ g) { rect(g, 7, 12, 18, 8, 'v'); cupBand.cups(g); } },
  helm: {
    post(/** @type {any} */ g) { rect(g, 11, 4, 10, 2, 'y'); rect(g, 9, 6, 14, 3, 'y'); rect(g, 4, 9, 24, 2, 'y'); rect(g, 9, 25, 14, 2, 'tb'); },
    det(/** @type {any} */ c) { rect(c, 15, 4, 2, 5, '#ffe066'); rect(c, 14, 7, 4, 2, '#fff6c0'); rect(c, 15, 25, 2, 2, '#ffd54a'); rect(c, 21, 22, 2, 3, '#c4ced6'); rect(c, 20, 20, 4, 2, '#c4ced6'); },
  },
};

const CY = '#7df9ff', HJ = '#7bf08a', OR = '#ffb030', MR = '#ff5a5a';

function mataKucing(/** @type {any} */ c, /** @type {string} */ pose, /** @type {boolean} */ b) {
  const I = INKC;
  if (pose === 'berpikir') { mrect(c, 10, 13, 3, 3, I); put(c, 12, 13, '#fff'); put(c, 21, 13, '#fff'); }
  else if (pose === 'membaca' || pose === 'mengetik') { mrect(c, 10, 15, 3, 3, I); put(c, 10, 15, '#fff'); put(c, 19, 15, '#fff'); }
  else if (pose === 'menunggu') { mrect(c, 10, 13, 3, 4, I); put(c, 10, 13, '#fff'); put(c, 19, 13, '#fff'); }
  else if (pose === 'galat') { [[10, 14], [12, 14], [11, 15], [10, 16], [12, 16]].forEach(([x, y]) => mput(c, x, y, I)); }
  else if (pose === 'selesai') { [[10, 15], [11, 14], [12, 15]].forEach(([x, y]) => mput(c, x, y, I)); }
  else if (b) mrect(c, 10, 15, 3, 1, I); else { mrect(c, 10, 14, 3, 3, I); put(c, 10, 14, '#fff'); put(c, 19, 14, '#fff'); }
}
function alis(/** @type {any} */ c, /** @type {string} */ pose, /** @type {string} */ col) {
  if (pose === 'berpikir') rect(c, 9, 12, 4, 1, col);
  else if (pose === 'menunggu') mrect(c, 9, 12, 4, 1, col);
  else if (pose === 'galat') [[9, 13], [10, 12], [11, 12], [12, 11]].forEach(([x, y]) => mput(c, x, y, col));
}
function mataShades(/** @type {any} */ c, /** @type {string} */ pose, /** @type {boolean} */ _b, /** @type {number} */ f) {
  mrect(c, 8, 13, 7, 4, '#101018'); rect(c, 15, 13, 2, 1, '#101018'); mrect(c, 6, 13, 2, 1, '#101018');
  const G = '#7080ff';
  if (pose === 'membaca' || pose === 'mengetik') mrect(c, 9, 16, 4, 1, '#9aa6ff');
  else if (pose === 'galat') [[9, 13], [10, 14], [11, 15], [12, 16]].forEach(([x, y]) => mput(c, x, y, '#e5e8ff'));
  else if (pose === 'selesai') { mput(c, 9, 14, '#fff'); mput(c, 12, 15, '#fff'); mput(c, 10, 16, G); }
  else if (pose === 'berpikir') { mput(c, 11, 14, G); mput(c, 12, 14, G); }
  else { mput(c, f ? 9 : 10, 14, G); mput(c, f ? 10 : 11, 15, G); }
}
function mataVisor(/** @type {any} */ c, /** @type {string} */ pose, /** @type {boolean} */ b, /** @type {number} */ f) {
  rect(c, 8, 13, 2, 1, '#3a3870');
  if (pose === 'berpikir') { rect(c, 11, 13, 3, 3, CY); rect(c, 20, 13, 3, 3, CY); }
  else if (pose === 'membaca') { rect(c, 9 + f, 15, 4, 2, CY); rect(c, 19 + f, 15, 4, 2, CY); }
  else if (pose === 'mengetik') { [[11, 14], [12, 15], [11, 16]].forEach(([x, y]) => put(c, x, y, HJ)); if (f) rect(c, 14, 16, 3, 1, HJ); }
  else if (pose === 'menunggu') mrect(c, 10, 13, 3, 4, OR);
  else if (pose === 'galat') [[10, 14], [12, 14], [11, 15], [10, 16], [12, 16]].forEach(([x, y]) => mput(c, x, y, MR));
  else if (pose === 'selesai') [[10, 15], [11, 14], [12, 15]].forEach(([x, y]) => mput(c, x, y, HJ));
  else if (b) mrect(c, 10, 15, 3, 1, CY); else mrect(c, 10, 14, 3, 3, CY);
}
function mulut(/** @type {any} */ c, /** @type {string} */ pose, /** @type {boolean} */ visor) {
  const M = visor ? '#4a3a80' : '#6a4a90', y0 = visor ? 21 : 19;
  if (!visor) rect(c, 14, 18, 4, 1, '#f6a6c8');
  if (pose === 'selesai') { rect(c, 14, y0, 4, 2, M); rect(c, 15, y0 + 1, 2, 1, '#f06a8a'); }
  else if (pose === 'galat') { put(c, 14, y0 + 1, M); put(c, 15, y0, M); put(c, 16, y0, M); put(c, 17, y0 + 1, M); }
  else if (pose === 'menunggu') rect(c, 15, y0, 2, 2, M);
  else if (pose === 'berpikir') rect(c, 15, y0, 3, 1, M);
  else if (visor) rect(c, 15, y0, 2, 1, M);
  else { mput(c, 14, y0, M); mput(c, 15, y0 + 1, M); }
}
function simbol(/** @type {any} */ c, /** @type {string} */ pose, /** @type {number} */ f) {
  if (pose === 'berpikir') { const k = '#8a968e'; rect(c, 27, 5, 2, 2, k); rect(c, 30, 5, 2, 2, f ? k : null); if (f) rect(c, 28, 2, 2, 2, k); }
  else if (pose === 'menunggu') { const k = f ? '#ffb030' : '#ff9a1e'; ['###', '..#', '.##', '...', '.#.'].forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') put(c, 28 + i, 2 + j, k); })); }
  else if (pose === 'galat') {
    ['.#.', '.#.', '.#.', '...', '.#.'].forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') put(c, 28 + i, 2 + j, '#e5383b'); }));
    rect(c, 3, 9 + f, 2, 3, '#6fc0ea'); put(c, 3, 8 + f, '#6fc0ea');
  }
  else if (pose === 'selesai') {
    [[27, 6], [28, 7], [29, 6], [30, 5], [31, 4]].forEach(([x, y]) => put(c, x, y, '#2fb344'));
    if (f) { put(c, 4, 6, '#ffd54a'); put(c, 28, 11, '#ffd54a'); } else { put(c, 5, 4, '#ffd54a'); put(c, 29, 12, '#ffd54a'); }
  }
}
function benda(/** @type {any} */ c, /** @type {string} */ pose, /** @type {number} */ f, /** @type {string} */ paw) {
  if (pose === 'membaca') { rect(c, 10, 23, 12, 6, '#fffbe8'); rect(c, 15, 23, 2, 6, '#e0c890'); [24, 26, 28].forEach((y) => { mrect(c, 11, y, 4, 1, '#c9b890'); }); mrect(c, 9, 27, 3, 2, paw); }
  else if (pose === 'mengetik') { rect(c, 10, 22, 12, 6, '#3a3f4a'); rect(c, 15, 24, 2, 2, '#c8d0d8'); rect(c, 8, 28, 16, 1, '#2a2e38'); rect(c, 9, 21 - f, 3, 2, paw); rect(c, 20, 20 + f, 3, 2, paw); }
}

function kucing(/** @type {string} */ fur, /** @type {any} */ gear, /** @type {number} */ f, /** @type {boolean} */ b, /** @type {string} */ pose) {
  const g = mk();
  if (gear.pre) gear.pre(g, f);
  mtri(g, [5, 10], [6, 2], [13, 9], 'h'); mtri(g, [8, 9], [7, 5], [11, 8], 'i');
  rect(g, 6, 9, 20, 14, 'h'); rect(g, 5, 11, 22, 10, 'h');
  rect(g, 9, 23, 14, 5, 'h'); ell(g, 16, 26, 4, 3, 'p'); mrect(g, 8, 27, 5, 3, 'p');
  rect(g, 23, 25, 6, 2, 'h'); rect(g, 27, 20 - f, 2, 7 + f, 'h'); rect(g, 27, 20 - f, 2, 2, 'p');
  ell(g, 16, 18, 8, 5, 'p');
  if (gear.post) gear.post(g, f);
  const P = furPal(fur), c = paint(g, P);
  if (gear.visor) mataVisor(c, pose, b, f);
  else { if (gear.shades) mataShades(c, pose, b, f); else mataKucing(c, pose, b); alis(c, pose, darken(fur, .6)); }
  mulut(c, pose, !!gear.visor);
  if (!gear.tanpaKumis) mrect(c, 2, 17, 3, 1, '#fffbf0');
  if (gear.det) gear.det(c, b, f);
  benda(c, pose, f, P.p.b);
  simbol(c, pose, f);
  return c;
}

/** Keempat tokoh. Hanya Atziluth yang aktif di Tahap 1; lainnya dipakai pratinjau. */
export const TOKOH = {
  atz: { id: 'atz', nama: 'Atziluth', unsur: 'Api', aksen: '#e8541c', fur: '#f09a4a', gear: GEAR.direktur },
  ber: { id: 'ber', nama: 'Beriah', unsur: 'Air', aksen: '#3d7fb8', fur: '#7aa8d8', gear: GEAR.kacamata },
  yet: { id: 'yet', nama: 'Yetzirah', unsur: 'Udara', aksen: '#9a7be0', fur: '#b79cf2', gear: GEAR.visorPhone },
  ass: { id: 'ass', nama: 'Assiah', unsur: 'Tanah', aksen: '#5aa33c', fur: '#8fc06a', gear: GEAR.helm },
};

/**
 * Satu bingkai maskot.
 * @param {keyof typeof TOKOH} id
 * @param {Pose} pose
 * @param {number} [bingkai]   0 atau 1: dua bingkai bergantian untuk gerak
 * @param {boolean} [kedip]
 * @returns {Grid}
 */
export function gambarMaskot(id, pose, bingkai = 0, kedip = false) {
  const t = TOKOH[id] ?? TOKOH.atz;
  return kucing(t.fur, t.gear, bingkai ? 1 : 0, kedip, pose === 'menyusun' ? 'berpikir' : pose === 'mendengar' ? 'menunggu' : pose);
}

/**
 * Menggambar grid ke canvas 2D (skala diatur lewat CSS dengan image-rendering: pixelated).
 * @param {{ clearRect: Function, fillRect: Function, fillStyle: any }} ctx
 * @param {Grid} g
 */
export function lukisKeCanvas(ctx, g) {
  ctx.clearRect(0, 0, N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const w = g[y][x]; if (w) { ctx.fillStyle = w; ctx.fillRect(x, y, 1, 1); } }
}
